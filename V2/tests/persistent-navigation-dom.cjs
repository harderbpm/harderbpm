/* Integration against actual static V2 documents and all relevant page scripts with mocked
   network/history/audio. No external stream is fetched, decoded or played. Requires linkedom. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {parseHTML,DOMParser}=require('linkedom');
const root=path.join(__dirname,'../..');
const src=name=>fs.readFileSync(path.join(root,name),'utf8');
const stations=JSON.parse(src('stations.json'));
const matchingStations=genre=>stations.filter(s=>s.genre===genre||s.genres?.includes(genre)||new RegExp('(^|[^\\w-])'+genre+'(?=$|[^\\w-])','i').test(s.description||'')).map(s=>s.name);
const origin='https://test.invalid';
const wait=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r));};
function fileFor(u) {
  let name=u.pathname.slice(1);
  if(name.endsWith('/'))name+='index.html';
  if(name==='V2/privacy')name+=' .html'.replace(' ','');
  return name;
}
async function setup(route, storage=new Map(), base=origin, viewport=1280) {
  const origin=base;
  let locationURL=new URL(route,origin), idx=0, stack=[{url:locationURL.href,state:null}], currentScript=null;
  const {document,window}=parseHTML(src(fileFor(locationURL)));
  const stats={play:0,pause:0,requests:[],scripts:[],intervals:new Set(),nextInterval:0};
  const media=Object.getPrototypeOf(document.createElement('audio'));
  media.load=function(){};
  media.pause=function(){stats.pause++;};
  media.play=function(){stats.play++;this.dispatchEvent(new window.Event('playing'));return Promise.resolve();};
  window.HTMLElement.prototype.getBoundingClientRect=()=>({height:100,left:0,right:300,top:0,bottom:100});
  window.HTMLElement.prototype.showModal=function(){this.open=true;this.setAttribute('open','');};
  window.HTMLElement.prototype.close=function(){this.open=false;this.removeAttribute('open');this.dispatchEvent(new window.Event('close'));};
  // Give linkedom HTMLSelectElement the selection API used by real browsers.
  const sp=Object.getPrototypeOf(document.createElement('select'));
  Object.defineProperty(sp,'value',{configurable:true,get(){return this._value??this.querySelector('option[selected]')?.getAttribute('value')??this.querySelector('option')?.getAttribute('value')??'';},set(v){this._value=String(v);}});
  if (!Object.getOwnPropertyDescriptor(sp,'options')) Object.defineProperty(sp,'options',{get(){return [...this.querySelectorAll('option')];}});
  Object.defineProperty(document,'currentScript',{get(){return currentScript;}});
  Object.defineProperty(document,'readyState',{value:'complete'});
  const loc={get href(){return locationURL.href;},get origin(){return locationURL.origin;},get pathname(){return locationURL.pathname;},get search(){return locationURL.search;},get hash(){return locationURL.hash;}};
  const globalListeners=new Map();
  function addEventListener(name,fn){if(!globalListeners.has(name))globalListeners.set(name,[]);globalListeners.get(name).push(fn);}
  function emit(name,event){globalListeners.get(name)?.forEach(fn=>fn(event));}
  function setLocation(url) {locationURL=new URL(url,locationURL);}
  const history={
    get state(){return stack[idx].state;},
    replaceState(state,_,url){setLocation(url);stack[idx]={url:locationURL.href,state};},
    pushState(state,_,url){setLocation(url);stack.splice(idx+1);stack.push({url:locationURL.href,state});idx++;},
    back(){if(idx>0){idx--;setLocation(stack[idx].url);emit('popstate',{state:stack[idx].state});}},
    forward(){if(idx+1<stack.length){idx++;setLocation(stack[idx].url);emit('popstate',{state:stack[idx].state});}}
  };
  const globals={document,location:loc,history,innerWidth:viewport,DOMParser,URL,URLSearchParams,Event:window.Event,AbortSignal,AbortController,MutationObserver:window.MutationObserver,
    queueMicrotask,setTimeout,clearTimeout,console,addEventListener,requestAnimationFrame:fn=>fn(),scrollTo(){},scrollX:0,scrollY:0,
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    setInterval(fn){const id=++stats.nextInterval;stats.intervals.add(id);return id;},clearInterval(id){stats.intervals.delete(id);},
    fetch:async addr=>{
      const u=new URL(String(addr),locationURL);stats.requests.push(u.href);
      if(u.pathname==='/V2/api/station-popularity')return {ok:true,json:async()=>({ranked:[]})};
      if(u.pathname==='/V2/api/station-status')return {ok:true,json:async()=>({reportedIssues:[]})};
      assert.equal(u.origin,origin,'Unexpected external request: '+u.href);
      if(u.pathname==='/stations.json')return {ok:true,json:async()=>stations};
      if(u.pathname.endsWith('.json'))return {ok:true,json:async()=>JSON.parse(src(fileFor(u)))};
      const name=fileFor(u);
      if(!fs.existsSync(path.join(root,name)))return {ok:false,status:404};
      return {ok:true,url:u.origin+u.pathname+u.search,text:async()=>src(name)};
    }
  };
  const ctx=vm.createContext(globals);
  function script(name) {
    stats.scripts.push(name);
    currentScript={src:origin+'/'+name};
    vm.runInContext(src(name),ctx,{filename:name});
    currentScript=null;
  }
  const append=document.head.append.bind(document.head);
  document.head.append=function(...nodes){
    append(...nodes);
    for(const node of nodes) {
      if(node.tagName==='SCRIPT' && node.src) {
        const name=new URL(node.src,locationURL).pathname.slice(1);
        setImmediate(()=>{
          if(name==='V2/radio-preference.js'&&!fs.existsSync(path.join(root,name))){node.onerror?.();return;}
          if(name==='V2/report.js'){node.onload?.();return;} // Modal separately covered; no submission.
          script(name);node.onload?.();
        });
      }
      if(node.tagName==='LINK' && node.rel==='stylesheet')setImmediate(()=>node.onload?.());
    }
  };
  if(route.startsWith('/V2/events/')||route.startsWith('/V2/genres/')) {
    if(route==='/V2/events/')script('V2/events/calendar.js');
    script('V2/events/radio.js');
  } else {script('V2/station-picker.js');script('V2/app.js');}
  await wait();
  return {document,window,history,ctx,stats,loc,resize(width){ctx.innerWidth=width;emit('resize',{});},link(selector){const a=document.querySelector(selector);assert.ok(a,selector);const e=new window.Event('click',{bubbles:true,cancelable:true});a.dispatchEvent(e);return e;},async wait(){await wait();}};
}
async function startPlaying(t) {
  assert.equal(t.stats.play,0);
  assert.ok(t.document.getElementById('player-button').disabled);
  t.document.getElementById('station-picker-trigger').click();
  t.document.querySelector('.station-picker-tile').click();await t.wait();
  assert.equal(t.stats.play,1);
  const a=t.document.getElementById('audio-player');
  const player=t.document.getElementById('radio-player'), pause=t.stats.pause;
  const selected=t.ctx.HarderBPMRadio.getSelected();
  return ()=> {
    assert.equal(t.document.getElementById('audio-player'),a,'audio connection node must survive navigation');
    assert.equal(t.document.getElementById('radio-player'),player,'player shell must survive navigation');
    assert.equal(t.stats.play,1,'no restart or replay on navigation');
    assert.equal(t.stats.pause,pause,'no pause on navigation');
    assert.equal(t.ctx.HarderBPMRadio.getSelected(),selected);
    assert.equal(t.document.getElementById('player-state').textContent,'Playing on this device');
    assert.equal(t.document.querySelectorAll('#station-picker').length,1);
    assert.equal(t.document.querySelector('#player-report').dataset.reportStation,selected.name);
  };
}
(async()=>{
  const t=await setup('/V2/'), keep=await startPlaying(t);
  const d=t.document;
  assert.equal(t.link('.main-navigation a[href="./events/"]').defaultPrevented,true);
  await t.wait();keep();
  assert.equal(t.loc.pathname,'/V2/events/');
  assert.match(d.title,/Events 2027/);
  assert.equal(d.querySelectorAll('.calendar-card').length,146);
  assert.equal(d.querySelectorAll('.event-map').length,146);
  assert.equal(t.stats.intervals.size,2);
  const search=d.querySelector('#filter-search');search.value='BLAK Festival Malaysia 2027';search.dispatchEvent(new t.window.Event('input',{bubbles:true}));
  await t.wait();
  assert.equal(d.querySelector('#results-count').textContent,'1 event found');
  assert.match(t.loc.search,/q=BLAK/);
  assert.equal(d.querySelectorAll('.event-map').length,1);
  assert.equal(t.link('.calendar-card .card-actions a').defaultPrevented,true);
  await t.wait();keep();
  assert.match(t.loc.pathname,/blak-festival-malaysia-2027/);
  assert.match(d.title,/BLAK Festival Malaysia/);
  assert.match(d.querySelector('link[rel=canonical]').getAttribute('href'),/blak-festival-malaysia-2027/);
  assert.equal(d.querySelector('.detail-art .map-location-label').textContent,'Genting Highlands');
  assert.equal(t.stats.intervals.size,1);
  const external=d.querySelector('.detail-links a[target=_blank]');
  if(external){const ev=new t.window.Event('click',{bubbles:true,cancelable:true});external.dispatchEvent(ev);assert.equal(ev.defaultPrevented,false);}
  t.history.back();await t.wait();keep();
  assert.equal(t.loc.pathname,'/V2/events/');
  assert.equal(d.querySelector('#results-count').textContent,'1 event found');
  assert.equal(d.querySelectorAll('.event-map').length,1);
  assert.equal(t.stats.intervals.size,2);
  t.history.forward();await t.wait();keep();assert.match(t.loc.pathname,/blak-festival-malaysia-2027/);
  t.link('.main-navigation a');await t.wait();keep();
  assert.equal(t.loc.pathname,'/V2/');
  assert.equal(d.querySelectorAll('.station-card').length,stations.length);
  assert.equal(d.querySelector('.station-card.active .station-play-button').textContent,'Pause');
  assert.equal(t.stats.intervals.size,1);
  t.link('.footer-links a[href$="privacy.html"]');await t.wait();keep();
  assert.match(t.loc.pathname,/privacy/);
  assert.match(d.title,/Privacy/);
  assert.equal(d.body.className,'privacy-body');
  t.link('.privacy-back');await t.wait();keep();assert.equal(t.loc.pathname,'/V2/');
  // Same-route navigation and anchor navigation should not start a new document.
  const brand=d.querySelector('.brand');brand.setAttribute('href',locHref(t));
  assert.equal(t.link('.brand').defaultPrevented,true);keep();
  assert.equal(t.stats.scripts.filter(s=>s==='V2/events/calendar.js').length,1);
  assert.equal(t.stats.scripts.filter(s=>s==='V2/events/maps.js').length,1);

  const direct=await setup('/V2/events/airbeat-one-2027-de/'), still=await startPlaying(direct);
  direct.link('.detail-back');await direct.wait();still();
  assert.equal(direct.loc.pathname,'/V2/events/');
  direct.link('.main-navigation a');await direct.wait();still();assert.equal(direct.loc.pathname,'/V2/');
  const g=await setup('/V2/'), playing=await startPlaying(g);
  g.link('.main-navigation a[href="./genres/"]');await g.wait();playing();
  assert.equal(g.loc.pathname,'/V2/genres/');
  assert.equal(g.document.querySelectorAll('.genre-directory-card').length,17);
  g.link('.genre-directory-card[href$="/hardcore/"]');await g.wait();playing();
  assert.equal(g.loc.pathname,'/V2/genres/hardcore/');
  assert.deepEqual([...g.document.querySelectorAll('.station-card h3')].map(e=>e.textContent).sort(),matchingStations('Hardcore').sort());
  const genreCards=[...g.document.querySelectorAll('.calendar-card')];
  assert.ok(genreCards.length>0&&genreCards.length<=6);
  assert.ok(genreCards.every(c=>JSON.parse(c.dataset.genres).includes('Hardcore')));
  assert.equal(g.document.querySelectorAll('.event-map').length,genreCards.length);
  const releases=[...g.document.querySelectorAll('.release-card')];
  assert.equal(g.document.querySelectorAll('.genre-section[aria-labelledby="releases-heading"] > .release-grid .release-card').length,Math.min(6,releases.length));
  assert.ok(!g.document.querySelector('.release-more')?.hasAttribute('open'));
  assert.ok(releases.length>0&&releases.every(c=>JSON.parse(c.dataset.releaseGenres).includes('Hardcore')));
  g.link('.calendar-card .card-actions a');await g.wait();playing();
  assert.ok(g.document.querySelector('.event-detail'));
  g.history.back();await g.wait();playing();assert.equal(g.loc.pathname,'/V2/genres/hardcore/');
  g.link('.genre-chips a[href$="/rawstyle/"]');await g.wait();playing();
  assert.deepEqual([...g.document.querySelectorAll('.station-card h3')].map(e=>e.textContent).sort(),matchingStations('Rawstyle').sort());
  assert.ok(matchingStations('Rawstyle').length>0);
  g.history.back();await g.wait();playing();
  g.history.forward();await g.wait();playing();
  const dg=await setup('/V2/genres/hardcore/');assert.equal(dg.document.querySelectorAll('.station-card').length,matchingStations('Hardcore').length);
  assert.equal(dg.stats.play,0);
  const directPlaying=await startPlaying(dg);
  dg.link('.genre-back');await dg.wait();directPlaying();assert.equal(dg.loc.pathname,'/V2/genres/');
  console.log('PASS: genre directory, exact station/event/release matching, Bumpy maps, direct boot, persisted player and history.');
  const priv=await setup('/V2/privacy.html');assert.ok(priv.document.getElementById('radio-player'));
  assert.ok(priv.ctx.HarderBPMRadio.getStations().length);
  assert.equal(priv.stats.play,0);
  assert.ok(priv.ctx.HarderBPMRadio.selectWithoutPlayback(stations[0]));
  assert.equal(priv.stats.play,0);
  assert.equal(priv.document.getElementById('player-state').textContent,'Ready to play');
  const stored=new Map(), first=await setup('/V2/',stored);
  const preference=first.document.getElementById('remember-station');assert.ok(preference);
  assert.equal(preference.checked,false);assert.equal(stored.size,0);
  first.document.getElementById('station-picker-trigger').click();
  preference.checked=true;preference.dispatchEvent(new first.window.Event('change',{bubbles:true}));
  first.document.querySelector('.station-picker-tile').click();await first.wait();
  assert.equal(first.stats.play,1);const saved=JSON.parse(stored.get('harderbpm-v2-last-station'));
  assert.equal(saved.station,stations[0].name);
  const returning=await setup('/V2/events/',stored);
  assert.equal(returning.ctx.HarderBPMRadio.getSelected().name,stations[0].name);
  assert.equal(returning.stats.play,0);assert.equal(returning.document.getElementById('player-state').textContent,'Ready to play');
  assert.equal(returning.document.getElementById('player-button').disabled,false);
  assert.equal(returning.document.getElementById('remember-station').checked,true);
  returning.document.getElementById('player-button').click();await returning.wait();assert.equal(returning.stats.play,1);
  const disable=returning.document.getElementById('remember-station');disable.checked=false;disable.dispatchEvent(new returning.window.Event('change',{bubbles:true}));assert.equal(stored.size,0);
  console.log('PASS: device preference end-to-end through actual controller, no autoplay after a fresh page visit.');
  console.log('PASS: persistent audio/selection across home, filtered events, detail, history back/forward, privacy; direct event and privacy entry, same-route navigation, no external audio.');
  // Preview-only advertising: exact host, six positions, zero provider/network actions.
  const PREVIEW='https://homepage-v2.harderbpm.pages.dev', PROD='https://harderbpm.com';
  const slots=(t)=>[...t.document.querySelectorAll('main [data-ad-slot]')];
  const ids=(t)=>slots(t).map(el=>el.dataset.adSlot);
  const radioVisible=(t)=>[...t.document.querySelectorAll('#station-list .station-card')].filter(el=>!el.hidden).length;
  const assertsNoInteractiveAd=(t)=>{
    assert.ok(slots(t).every(el=>el.dataset.adMode==='preview'&&!el.querySelector('a,button,iframe,script,img')));
    assert.equal(t.document.querySelectorAll('#radio-player [data-ad-slot], footer [data-ad-slot]').length,0);
    assert.ok(t.stats.requests.every(u=>new URL(u).origin===new URL(t.loc.href).origin));
  };
  const ap=await setup('/V2/',new Map(),PREVIEW);
  assert.deepEqual(ids(ap),['home-radio','home-premium']);
  assert.equal(radioVisible(ap),5);
  assert.equal(ap.document.querySelector('.station-more').textContent,'Show more ('+(stations.length-5)+')');
  assert.equal(ap.document.querySelector('#station-list').children[5].dataset.adSlot,'home-radio');
  assert.equal(ap.document.querySelector('[data-ad-slot="home-premium"]').nextElementSibling.id,'upcoming-events');
  assert.equal(ap.document.querySelectorAll('.station-card').length,stations.length);
  assert.equal(ap.document.querySelectorAll('.station-highlight').length,2);
  assertsNoInteractiveAd(ap);
  ap.document.querySelector('.station-more').click();
  assert.equal(radioVisible(ap),stations.length);assert.equal(ids(ap).filter(x=>x==='home-radio').length,1);
  ap.document.querySelector('.station-more').click();assert.equal(radioVisible(ap),5);
  const apPlaying=await startPlaying(ap);
  ap.resize(390);apPlaying();assert.equal(radioVisible(ap),4);
  assert.equal(ap.document.querySelector('#station-list').children[4].dataset.adSlot,'home-radio');
  assert.equal(ap.document.querySelector('.station-more').textContent,'Show more ('+(stations.length-4)+')');
  ap.resize(1280);apPlaying();assert.equal(radioVisible(ap),5);
  ap.link('.main-navigation a[href="./events/"]');await ap.wait();apPlaying();
  assert.deepEqual(ids(ap),['events-calendar']);
  const calOrder=()=>[...ap.document.querySelectorAll('#upcoming-groups .calendar-card, #upcoming-groups [data-ad-slot]')];
  assert.equal(calOrder()[6].dataset.adSlot,'events-calendar');
  assert.equal(ap.document.querySelectorAll('.calendar-card').length,146);
  assert.equal(ap.document.querySelectorAll('#featured-section [data-ad-slot],#past-section [data-ad-slot]').length,0);
  const adSearch=ap.document.querySelector('#filter-search');
  adSearch.value='BLAK Festival Malaysia 2027';adSearch.dispatchEvent(new ap.window.Event('input',{bubbles:true}));await ap.wait();
  assert.equal(ids(ap).length,0);assert.equal(ap.document.querySelector('#results-count').textContent,'1 event found');
  adSearch.value='';adSearch.dispatchEvent(new ap.window.Event('input',{bubbles:true}));await ap.wait();
  assert.deepEqual(ids(ap),['events-calendar']);assert.equal(calOrder()[6].dataset.adSlot,'events-calendar');
  ap.link('#featured-groups .card-actions a');await ap.wait();apPlaying();
  assert.deepEqual(ids(ap),['event-detail']);
  assert.ok(ap.document.querySelector('[data-ad-slot="event-detail"]').previousElementSibling.classList.contains('detail-main'));
  assert.ok(ap.document.querySelector('[data-ad-slot="event-detail"]').nextElementSibling.classList.contains('related'));
  ap.link('.main-navigation a[href$="/genres/"]');await ap.wait();apPlaying();
  assert.deepEqual(ids(ap),['genres-directory']);
  assert.equal(ap.document.querySelector('.genre-directory').children[6].dataset.adSlot,'genres-directory');
  assert.equal(ap.document.querySelectorAll('.genre-directory-card').length,17);
  ap.link('.genre-directory-card[href$="/hardcore/"]');await ap.wait();apPlaying();
  assert.deepEqual(ids(ap),['genre-detail']);
  assert.equal(ap.document.querySelector('[data-ad-slot="genre-detail"]').nextElementSibling.getAttribute('aria-labelledby'),'releases-heading');
  assert.equal(radioVisible(ap),6);
  assert.equal(ap.document.querySelectorAll('#station-list [data-ad-slot]').length,0);
  assertsNoInteractiveAd(ap);
  ap.link('.calendar-footer a[href$="privacy.html"]');await ap.wait();apPlaying();assert.equal(ids(ap).length,0);
  const mobileAd=await setup('/V2/',new Map(),PREVIEW,390);assert.equal(radioVisible(mobileAd),4);
  for (const [route,expected] of [
    ['/V2/events/','events-calendar'], ['/V2/events/blak-festival-malaysia-2027/','event-detail'],
    ['/V2/genres/','genres-directory'], ['/V2/genres/hardcore/','genre-detail']
  ]) {
    const direct=await setup(route,new Map(),PREVIEW);
    assert.deepEqual(ids(direct),[expected]);assertsNoInteractiveAd(direct);
  }
  for(const route of ['/V2/?ads-preview=1','/V2/events/','/V2/events/blak-festival-malaysia-2027/','/V2/genres/','/V2/genres/hardcore/','/V2/privacy.html']){
    const publicPage=await setup(route,new Map(),PROD,390);
    assert.equal(ids(publicPage).length,0,route);
    if(route.startsWith('/V2/?')) assert.equal(radioVisible(publicPage),6);
  }
  console.log('PASS: six approved preview placements, desktop/mobile counts, expand, filter, direct and partial navigation, unchanged audio, production disabled and no ad requests.');
  const allGenres=await setup('/V2/',new Map(),PREVIEW);
  const genreKeep=await startPlaying(allGenres);
  const homeLinks=[...allGenres.document.querySelectorAll('a.genre-card')].map(e=>({path:e.getAttribute('href'),label:e.querySelector('h3').textContent}));
  assert.equal(homeLinks.length,17);
  for(const link of homeLinks){
    allGenres.link('a.genre-card[href$="'+link.path.slice(1)+'"]');await allGenres.wait();genreKeep();
    const main=allGenres.document.querySelector('.genre-detail');
    assert.ok(main,link.path);
    const genre=main.dataset.currentGenre;
    assert.equal(genre.toUpperCase(),link.label);
    assert.deepEqual([...allGenres.document.querySelectorAll('.station-card h3')].map(e=>e.textContent).sort(),matchingStations(genre).sort());
    assert.equal(allGenres.document.querySelectorAll('.genre-switcher .genre-chips a').length,17);
    assert.equal(allGenres.document.querySelector('.genre-switcher a[aria-current="page"]').textContent,genre);
    const evCards=[...allGenres.document.querySelectorAll('.genre-event-grid .calendar-card')];
    assert.ok(evCards.every(e=>JSON.parse(e.dataset.genres).includes(genre)));
    const relCards=[...allGenres.document.querySelectorAll('.release-card')];
    assert.ok(relCards.length>=1&&relCards.every(e=>JSON.parse(e.dataset.releaseGenres).includes(genre)));
    if(genre==='Hard Techno')assert.equal(evCards.length,3);
    if(genre==='Crossbreed')assert.ok(allGenres.document.querySelector('.genre-radio-guide a'));
    if(genre==='Hardstyle Classics'||genre==='Millennium Hardcore'){
      assert.ok(allGenres.document.querySelectorAll('.station-card').length>=1);
      assert.ok(allGenres.document.querySelector('.station-genre-note a'));
    }
    allGenres.history.back();await allGenres.wait();genreKeep();assert.ok(allGenres.document.querySelector('#page-content'));
  }
  console.log('PASS: every homepage genre link, genre switcher, matching catalogue per genre, source-backed gap repairs, persistent audio.');
  const sets=await setup('/V2/',new Map(),PREVIEW), setsKeep=await startPlaying(sets);
  sets.link('.main-navigation a[href="./sets/"]');await sets.wait();setsKeep();
  assert.equal(sets.loc.pathname,'/V2/sets/');
  const sd=sets.document, by=id=>sd.getElementById(id);
  const visible=()=>[...sd.querySelectorAll('.sets-card')].filter(c=>!c.hidden);
  function input(id,value,type='input'){const field=by(id);field.value=value;field.dispatchEvent(new sets.window.Event(type,{bubbles:true}));}
  assert.equal(visible().length,12);
  assert.equal(sd.querySelectorAll('[data-set-group="Hardcore"] .sets-card').length,6);
  assert.equal(sd.querySelectorAll('[data-set-group="Hardstyle"] .sets-card').length,6);
  assert.equal(sd.querySelectorAll('iframe,video,.sets-page audio').length,0);
  assert.ok([...sd.querySelectorAll('.sets-watch')].every(a=>a.href.startsWith('https://www.youtube.com/watch?v=')&&a.target==='_blank'));
  assert.equal(sd.querySelectorAll('.sets-art img').length,12);
  for(const img of sd.querySelectorAll('.sets-art img')) {
    const id=img.closest('.sets-card').dataset.setId;
    assert.equal(img.getAttribute('src'),'https://i.ytimg.com/vi/'+id+'/mqdefault.jpg');
    assert.match(img.getAttribute('srcset'),new RegExp('https://i.ytimg.com/vi/'+id+'/maxresdefault.jpg'));
    assert.equal(img.getAttribute('crossorigin'),'anonymous');
    assert.equal(img.getAttribute('referrerpolicy'),'no-referrer');
    assert.equal(img.getAttribute('loading'),'lazy');
  }
  sd.querySelector('[data-set-filter="Hardcore"]').click();
  assert.equal(visible().length,6);assert.ok(visible().every(c=>c.dataset.genre==='Hardcore'));
  input('sets-search','unexist');assert.equal(visible().length,1);assert.equal(by('sets-count').textContent,'1 set found');
  assert.match(sets.loc.search,/genre=Hardcore/);
  input('sets-artist','Drokz','change');assert.equal(visible().length,0);assert.equal(by('sets-empty').hidden,false);
  by('sets-empty-reset').click();assert.equal(visible().length,12);assert.equal(sets.loc.search,'');
  input('sets-artist','Brennan Heart','change');assert.equal(visible().length,1);
  assert.match(visible()[0].textContent,/Brennan Heart/);
  by('sets-reset').click();input('sets-sort','artist','change');
  assert.equal(sd.querySelector('[data-set-group="Hardcore"] .sets-card').dataset.artistSort,'Art of Fighters & Unexist');
  input('sets-search','vertile');assert.equal(visible().length,1);
  sets.link('.main-navigation a[href$="/events/"]');await sets.wait();setsKeep();
  assert.ok(sd.querySelector('.main-navigation a[href$="/sets/"]'));
  sets.history.back();await sets.wait();setsKeep();assert.equal(visible().length,1);assert.match(visible()[0].textContent,/Vertile/);
  const directSets=await setup('/V2/sets/?genre=Hardcore&dj=Drokz',new Map(),PREVIEW);
  assert.equal(directSets.document.querySelector('#sets-count').textContent,'1 set found');
  assert.equal([...directSets.document.querySelectorAll('.sets-card')].filter(c=>!c.hidden)[0].dataset.setId,'YcEzM2JuHAQ');
  assert.ok(sets.stats.requests.every(u=>new URL(u).origin===PREVIEW),'No video/analytics fetch from YouTube');
  console.log('PASS: Sets 12 cards, combined genre/DJ/search, reset, sort, URL, navigation/back, mocked persistent radio, original thumbnails, no video/audio requests.');



})().catch(err=>{console.error(err);process.exitCode=1;});
function locHref(t){return t.loc.href;}
