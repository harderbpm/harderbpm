/* Shared-page radio UI. Playback is user initiated only. No stream is fetched at page load. */
(() => {
 const byId=id=>document.getElementById(id), select=byId('radio-select'), button=byId('player-button'), nav=byId('main-navigation'),menu=byId('mobile-menu-button'), volume=byId('volume-slider');
 if(menu&&nav){const close=()=>{nav.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.setAttribute('aria-label','Open menu')};menu.addEventListener('click',()=>{if(nav.classList.contains('open'))close();else{nav.classList.add('open');menu.setAttribute('aria-expanded','true');menu.setAttribute('aria-label','Close menu')}});nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',close));document.addEventListener('keydown',e=>{if(e.key==='Escape')close()})}
 if(!select)return;let stations=[],active=null,state='idle';
 const report=document.createElement('button');report.type='button';report.className='station-report';report.textContent='⚑ Report a problem';report.disabled=true;report.dataset.reportStation='';byId('player-state').after(report);
 const shared=document.createElement('script');shared.src=new URL('../report.js',document.currentScript.src).href;document.head.append(shared);
 const update=(s,msg)=>{state=s;byId('player-state').textContent=msg;button.textContent=['playing','buffering','connecting'].includes(s)?'❚❚':'▶';button.setAttribute('aria-label',['playing','buffering','connecting'].includes(s)?'Pause radio':'Play radio')};
 const dispose=()=>{if(!active)return;const old=active;active=null;clearTimeout(old.timer);old.controller.abort();old.audio.pause();old.audio.removeAttribute('src');old.audio.load()};
 const choose=()=>{dispose();const station=select.value===''?null:stations[Number(select.value)];report.disabled=!station;report.dataset.reportStation=station?.name||'';byId('player-artwork').textContent=station?.shortName||'BPM';button.disabled=select.value===''||!station;update('idle',button.disabled?'Choose a station':'Ready to play')};
 select.addEventListener('change',choose);
 button.addEventListener('click',()=>{
   if(['playing','connecting','buffering'].includes(state)){dispose();update('paused','Paused');return}
   const station=select.value===''?null:stations[Number(select.value)];if(!station)return;
   dispose();const old=byId('audio-player'),audio=old.cloneNode(false);audio.removeAttribute('src');old.replaceWith(audio);audio.volume=Number(volume.value);audio.muted=false;const controller=new AbortController();const attempt={audio,controller,timer:null};active=attempt;
   const current=()=>active===attempt;const on=(e,fn)=>audio.addEventListener(e,()=>{if(current())fn()},{signal:controller.signal});
   const fail=()=>{if(current()){dispose();update('error','Could not play stream. Try again.')}};
   on('playing',()=>{clearTimeout(attempt.timer);update('playing','Playing on this device')});on('waiting',()=>update('buffering','Buffering…'));on('stalled',()=>update('buffering','Waiting for stream…'));on('error',fail);on('ended',()=>{dispose();update('paused','Stream ended')});
   update('connecting','Connecting…');attempt.timer=setTimeout(fail,15000);
   try{audio.src=station.stream;Promise.resolve(audio.play()).catch(fail)}catch(_){fail()}
 });
 volume.addEventListener('input',()=>{if(active)active.audio.volume=Number(volume.value)});
 fetch(select.dataset.stations,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error('Station data unavailable');return r.json()}).then(data=>{stations=data.filter(s=>typeof s.name==='string'&&typeof s.stream==='string'&&s.stream.startsWith('https://'));for(const [i,s] of stations.entries()){const o=document.createElement('option');o.value=String(i);o.textContent=s.name;select.append(o)}select.disabled=false;update('idle','Choose a station')}).catch(()=>update('error','Station list unavailable'));
})();
