const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {parseHTML}=require('linkedom');
const source=fs.readFileSync(path.join(__dirname,'../radio-preference.js'),'utf8');
const KEY='harderbpm-v2-last-station', TTL=90*24*60*60*1000;
const stations=[{name:'Hardcore Radio'},{name:'Real Hardstyle Radio'}];
function boot(initial,blocked=false,alreadySelected=null) {
 const {window,document}=parseHTML('<html><body><dialog id="station-picker"><div class="station-picker-filters"></div></dialog></body></html>');
 const data=new Map(initial?[[KEY,JSON.stringify(initial)]]:[]); let writes=0, restores=0, selected=alreadySelected, callback;
 const api={getStations:()=>stations,getSelected:()=>selected,selectWithoutPlayback:s=>{selected=s;restores++},onSelectionChange:cb=>{callback=cb},onReady:cb=>cb(api)};
 const ctx={document,Date,JSON,Number,console,HarderBPMRadio:api,localStorage:{
    getItem:k=>data.get(k)||null,setItem:(k,v)=>{if(blocked)throw Error('disabled');writes++;data.set(k,v)},removeItem:k=>data.delete(k)
 }};
 vm.runInNewContext(source,ctx);
 const checkbox=document.getElementById('remember-station');
 const toggle=enabled=>{checkbox.checked=enabled;checkbox.dispatchEvent(new window.Event('change'))};
 const choose=s=>{selected=s;callback(s)};
 return {data,checkbox,toggle,choose,get selected(){return selected},get writes(){return writes},get restores(){return restores},document};
}
const off=boot(null);assert.equal(off.checkbox.checked,false);off.choose(stations[0]);assert.equal(off.writes,0);assert.equal(off.data.size,0);
off.toggle(true);assert.equal(JSON.parse(off.data.get(KEY)).station,'Hardcore Radio');assert.equal(off.writes,1);
off.choose(stations[1]);assert.equal(JSON.parse(off.data.get(KEY)).station,'Real Hardstyle Radio');assert.equal(off.writes,2);
const saved=JSON.parse(off.data.get(KEY));const again=boot(saved);assert.equal(again.checkbox.checked,true);assert.equal(again.selected.name,'Real Hardstyle Radio');assert.equal(again.restores,1);assert.equal(again.writes,0);
again.toggle(false);assert.equal(again.data.size,0);again.choose(stations[0]);assert.equal(again.data.size,0);
const expired=boot({version:1,station:stations[0].name,expiresAt:Date.now()-1});assert.equal(expired.checkbox.checked,false);assert.equal(expired.restores,0);assert.equal(expired.data.size,0);
const missing=boot({version:1,station:'Removed station',expiresAt:Date.now()+TTL-100});assert.equal(missing.checkbox.checked,false);assert.equal(missing.data.size,0);
const concurrent=boot(saved,false,stations[0]);assert.equal(concurrent.selected.name,'Hardcore Radio');assert.equal(concurrent.restores,0);
const failed=boot(null,true);failed.toggle(true);assert.equal(failed.checkbox.checked,false);assert.match(failed.document.querySelector('.station-memory-note').textContent,/cannot save/);
console.log('PASS: opt-in, no storage without choice, station selection, restoration without audio, 90-day expiry, disable, unavailable storage.');
