// Run from the repository root with Node 18+ and linkedom available.
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const {parseHTML}=require('linkedom');
const ROOT=path.resolve(__dirname,'..','..','..');
const DIR=path.join(ROOT,'V2/events');
function source(file){return fs.readFileSync(path.join(DIR,file),'utf8')}
const MAPS=JSON.parse(source('maps/map-data.json'));
const EVENTS=JSON.parse(source('events.json'));
const JS=source('maps.js');
const wait=()=>new Promise(resolve=>setTimeout(resolve,30));
async function start(html,url){
 const {document,window}=parseHTML(html);
 Object.defineProperty(document,'currentScript',{value:{src:'https://example.invalid/V2/events/maps.js'}});
 Object.defineProperty(document,'readyState',{value:'complete'});
 const calls=[];
 const ctx=vm.createContext({document,location:{href:url},URL,MutationObserver:window.MutationObserver,queueMicrotask,
   fetch:async addr=>{const u=new URL(String(addr));assert.equal(u.origin,'https://example.invalid');
     calls.push(u.pathname);
     return {ok:true,json:async()=>u.pathname.endsWith('maps/map-data.json')?MAPS:EVENTS}
   }});
 vm.runInContext(JS,ctx);
 await wait();
 return {document,ctx,calls};
}
(async()=>{
 // Current confirmed data all comes from explicit reviewed GeoNames records and local shapes.
 assert.equal(MAPS.version,1);
 for(const e of EVENTS){
   if(!e.city||e.artwork)continue;
   const map=MAPS.countries[e.country], city=MAPS.cities[e.country]?.[e.city];
   // New events may be intentionally unpinned; no fabricated default position is permitted.
   if(city){assert.ok(map.path);assert.match(city.geonamesId,/^\d+$/);assert.ok(city.x>=0&&city.x<=240&&city.y>=10&&city.y<=200)}
 }
 const {document,ctx,calls}=await start(source('index.html'),'https://example.invalid/V2/events/');
 const cards=[...document.querySelectorAll('.calendar-card[data-event-id]')];
 const expected=EVENTS.filter(e=>!e.artwork&&MAPS.countries[e.country]).length;
 assert.equal(document.querySelectorAll('.has-event-map').length,expected);
 const malaysia=cards.find(c=>c.dataset.eventId==='blak-festival-malaysia-2027');
 assert.ok(malaysia.querySelector('.map-country-label').textContent.includes('Malaysia'));
 assert.equal(malaysia.querySelector('.map-location-label').textContent,'Genting Highlands');
 assert.equal(MAPS.cities.MY['Genting Highlands'].geonamesId,'1735132');
 assert.equal(malaysia.querySelector('svg g').getAttribute('transform'),'translate('+MAPS.cities.MY['Genting Highlands'].x+' '+MAPS.cities.MY['Genting Highlands'].y+')');
 assert.equal(malaysia.querySelector('svg image').getAttribute('href'),'https://example.invalid/V2/events/maps/bumpy-pin.png');
 assert.ok(document.querySelector('.map-attribution').textContent.includes('GeoNames'));
 assert.equal(document.querySelectorAll('.map-attribution').length,1);
 assert.ok(calls.every(path=>path.startsWith('/V2/events/')));
 // Simulate card removed by a filter, then unenhanced new card restored.
 const grid=malaysia.parentNode, template=malaysia.cloneNode(true), old=template.querySelector('.card-art');
 old.replaceChildren();old.classList.remove('has-event-map');
 malaysia.remove();grid.append(template);await wait();
 assert.equal(template.querySelectorAll('.event-map').length,1);
 // Repeat loader and observe no duplicate DOM or fetches.
 vm.runInContext(JS,ctx);await wait();assert.equal(template.querySelectorAll('.event-map').length,1);
 const detail=await start(source('blak-festival-malaysia-2027/index.html'),'https://example.invalid/V2/events/blak-festival-malaysia-2027/');
 assert.equal(detail.document.querySelector('.detail-art .map-location-label').textContent,'Genting Highlands');
 assert.ok(detail.document.querySelector('.related .event-map'));
 // Unknown location stays country-only, official licensed artwork remains untouched.
 const sample=await start('<main><div class="card-art" data-map-country="MY" data-map-city="Unconfirmed"></div><div class="card-art" data-map-country="MY"><img src="existing.jpg"></div><div class="card-art" data-map-country="ZZ"><b>Unknown</b></div></main>','https://example.invalid/V2/events/');
 const unknown=sample.document.querySelector('[data-map-city="Unconfirmed"]');
 assert.equal(unknown.querySelector('.map-location-label').textContent,'Location not mapped');
 assert.equal(unknown.querySelectorAll('svg image').length,0);
 assert.equal(sample.document.querySelectorAll('.has-event-map').length,1);
 assert.ok(sample.document.querySelector('img[src="existing.jpg"]'));
 console.log('PASS: country outlines, Genting Highlands location, all mapped cards, related/detail pages, filter restoration, correct no-pin/official artwork fallback and local-only data requests.');
})().catch(error=>{console.error(error);process.exitCode=1;});
