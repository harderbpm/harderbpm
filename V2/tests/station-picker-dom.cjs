// Local synthetic DOM: no network or external radio audio, including playback tests.
// npm install --prefix /tmp/hardbpm-picker-deps --cache /tmp/hardbpm-picker-cache --no-save linkedom
// NODE_PATH=/tmp/hardbpm-picker-deps/node_modules node V2/tests/station-picker-dom.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {parseHTML} = require('linkedom');
const root = path.join(__dirname, '../..');
const stationData = JSON.parse(fs.readFileSync(path.join(root, 'stations.json'), 'utf8'));
const source = name => fs.readFileSync(path.join(root, 'V2', name), 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

async function setup(relative) {
  const {window, document} = parseHTML(source(relative));
  const stats = {play:0, pause:0, calls:[], failNext:false};
  const audioProto = Object.getPrototypeOf(document.createElement('audio'));
  audioProto.load = function() {};
  audioProto.pause = function() { stats.pause++; };
  audioProto.play = function() {
    stats.play++;
    if (stats.failNext) {
      stats.failNext = false;
      return Promise.reject(Error("synthetic playback failure"));
    }
    this.dispatchEvent(new window.Event('playing'));
    return Promise.resolve();
  };
  window.HTMLElement.prototype.getBoundingClientRect = () => ({height:100, left:0, right:300, top:0, bottom:100});
  window.HTMLElement.prototype.showModal = function(){ this.open = true; this.setAttribute('open',''); };
  window.HTMLElement.prototype.close = function(){
    this.open = false; this.removeAttribute('open');
    this.dispatchEvent(new window.Event('close'));
  };
  const globals = {document, fetch: async url => {
    stats.calls.push(url);
    if (url.endsWith('/station-popularity')) return {ok:true,json:async()=>({ranked:[]})};
    if (url.endsWith('stations.json')) return {ok:true,json:async()=>stationData};
    if (url.endsWith('/V2/api/station-status')) return {ok:true,json:async()=>({
      reportedIssues:["Hardcore Radio"]
    })};
    throw Error('unexpected network request: '+url);
  }, AbortController, AbortSignal, setTimeout, clearTimeout, URL, console};
  // Linkedom does not implement full HTMLSelectElement selection behavior.
  const select = document.getElementById('radio-select');
  if (select) {
    Object.defineProperty(select,'value',{get(){return this._value || '';},set(value){this._value=value;}});
    Object.defineProperty(document,'currentScript',{value:{src:'https://test.invalid/V2/events/radio.js'}});
    const append = document.head.append.bind(document.head);
    document.head.append = function(node) {
      append(node);
      if (node.tagName === 'SCRIPT') {
        if(node.src.endsWith('/station-picker.js')) vm.runInContext(source('station-picker.js'),ctx);
        if(node.src.endsWith('/app.js')) vm.runInContext(source('app.js'),ctx);
        setImmediate(()=>node.onload());
      }
    };
  }
  const ctx=vm.createContext(globals);
  if (!select) vm.runInContext(source('station-picker.js'),ctx);
  vm.runInContext(source(select?'events/radio.js':'app.js'),ctx);
  for(let i=0;i<6;i++)await settle();
  return {document,window,stats};
}

async function test(relative){
  const {document, stats} = await setup(relative);
  const by = id => document.getElementById(id);
  const trigger = by('station-picker-trigger'), picker = by('station-picker'), player = by('player-button');
  const tiles = () => [...picker.querySelectorAll('.station-picker-tile')];
  const tile = name => tiles().find(t=>t.querySelector('.station-picker-name').textContent===name);
  const state = () => by('player-state').textContent;
  const report = () => by('radio-player').querySelector('.station-report');
  assert.ok(trigger, relative);
  assert.equal(stats.play,0);
  assert.ok(player.disabled);
  trigger.click();
  assert.ok(picker.open);
  assert.equal(tiles().length,stationData.length);
  assert.equal(tile('Hardcore Radio').querySelector('.station-picker-warning')?.textContent,'⚠ Reported issues');
  assert.equal(tile('Real Hardstyle Radio').querySelector('.station-picker-warning'),null);
  assert.equal(trigger.getAttribute('aria-expanded'),'true');
  picker.querySelector('[data-picker-genre="Hardstyle"]').click();
  assert.deepEqual(tiles().map(t=>t.querySelector('.station-picker-name').textContent),stationData.filter(s=>s.genre==='Hardstyle'||s.genres?.includes('Hardstyle')||/(^|[^\w-])Hardstyle(?=$|[^\w-])/i.test(s.description||'')).map(s=>s.name));
  const search=picker.querySelector('.station-picker-search');
  search.value='real hardstyle'; search.dispatchEvent(new document.defaultView.Event('input'));
  assert.deepEqual(tiles().map(t=>t.querySelector('.station-picker-name').textContent),['Real Hardstyle Radio']);
  search.value='not-a-real-station';search.dispatchEvent(new document.defaultView.Event('input'));assert.equal(tiles().length,0);
  search.value=''; search.dispatchEvent(new document.defaultView.Event('input'));
  tile('Real Hardstyle Radio').click();
  assert.equal(picker.open,false);
  assert.equal(stats.play,1);
  assert.equal(by('player-station-name').textContent,'Real Hardstyle Radio');
  assert.equal(by('player-station-genre').textContent,'Hardstyle');
  assert.equal(state(),'Playing on this device');
  assert.equal(report().dataset.reportStation,'Real Hardstyle Radio');
  assert.ok(!report().disabled);
  assert.equal(player.getAttribute('aria-label'),'Pause radio');
  const active = by('audio-player');
  const pauses = stats.pause;
  trigger.click();
  assert.equal(tile('Real Hardstyle Radio').getAttribute('aria-pressed'),'true');
  assert.equal(tiles().length,stationData.length);
  tile('Real Hardstyle Radio').click();
  assert.equal(stats.play,1);
  assert.equal(stats.pause,pauses);
  assert.equal(by('audio-player'),active);
  assert.equal(state(),'Playing on this device');
  trigger.click();
  picker.querySelector('.station-picker-close').click();
  assert.equal(stats.pause,pauses);
  assert.equal(state(),'Playing on this device');
  trigger.click();
  tile('Hardcore Radio').click();
  assert.equal(stats.play,2);
  assert.ok(stats.pause>pauses);
  assert.equal(state(),'Playing on this device');
  assert.equal(report().dataset.reportStation,'Hardcore Radio');
  assert.equal(by('radio-player').querySelector('.player-reported-issues').hidden,false);
  assert.equal(by('player-station-name').textContent,'Hardcore Radio');
  player.click();
  assert.equal(state(),'Paused');
  assert.equal(player.getAttribute('aria-label'),'Play radio');
  trigger.click();
  tile('Hardcore Radio').click();
  assert.equal(stats.play,3);
  assert.equal(state(),'Playing on this device');
  // Verify a rejected play leaves an actionable error and selecting the same
  // station retries without requiring an extra Play click.
  stats.failNext=true;
  trigger.click();
  tile('Real Hardstyle Radio').click();
  await settle();
  assert.equal(stats.play,4);
  assert.match(state(),/Could not (?:start|play) stream/);
  assert.equal(report().dataset.reportStation,'Real Hardstyle Radio');
  trigger.click();
  tile('Real Hardstyle Radio').click();
  assert.equal(stats.play,5);
  assert.equal(state(),'Playing on this device');
  player.click();
  assert.equal(state(),'Paused');
  assert.ok(stats.calls.every(url=>url.endsWith('stations.json')||url.endsWith('/V2/api/station-status')||url.endsWith('/station-popularity')));
  console.log('PASS:',relative,'all stations, filter, click to play, preserve active station, switch, restart paused/failed station, close, report target, no streams fetched.');
}

(async () => {
  for(const name of ['index.html','events/index.html','events/airbeat-one-2027-de/index.html','privacy.html'])await test(name);
})().catch(err=>{console.error(err);process.exitCode=1;});
