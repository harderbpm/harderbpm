// Synthetic DOM test; run with linkedom available in NODE_PATH.
// No network or audio retrieval is performed.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { parseHTML } = require("linkedom");
const dir = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
const app = fs.readFileSync(path.join(dir, "app.js"), "utf8");
const stations = JSON.parse(fs.readFileSync(path.join(dir, "../stations.json"), "utf8"));
const settle = () => new Promise(resolve => setImmediate(resolve));
async function setup(statusOK,ranked=[]) {
  const { window, document } = parseHTML(html);
  const calls = [];
  let fail = false, warnings = ["Hardcore Radio"];
  const listenTimers=new Map(), posts=[];
  const clockSet=(fn,ms)=>{if(ms!==30000)return setTimeout(fn,ms);const id={};listenTimers.set(id,fn);return id;};
  const clockClear=id=>{if(listenTimers.has(id))listenTimers.delete(id);else clearTimeout(id);};
  const proto = Object.getPrototypeOf(document.getElementById("audio-player"));
  proto.load = function() {};
  proto.pause = function() {};
  proto.play = function() {
    if (fail) { fail = false; return Promise.reject(Error("Mock failure")); }
    this.dispatchEvent(new window.Event("playing"));
    return Promise.resolve();
  };
  const fetch = async (url,options) => {
    if(url.endsWith("/station-popularity")&&options?.method==="POST"){posts.push(JSON.parse(options.body));return {ok:true};}
    calls.push(url);
    if (url === "/V2/api/station-popularity") return {ok:true,json:async()=>({ranked})};
    if (url === "/stations.json") return { ok:true, json:async()=>stations };
    if (url === "/V2/api/station-status" && statusOK) return {ok:true,json:async()=>({reportedIssues:warnings})};
    throw Error("Mock unavailable");
  };
  vm.runInNewContext(app, { document, fetch, AbortController, AbortSignal, setTimeout:clockSet, clearTimeout:clockClear, console });
  await settle();
  return { document, window, calls, failNext:()=>{fail=true;}, setWarnings:next=>{warnings=next;},posts,listenTimers,completeListen(){for(const [id,fn] of [...listenTimers]){listenTimers.delete(id);fn();}} };
}
(async () => {
  const a = await setup(true);
  const d = a.document;
  const by = id => d.getElementById(id);
  const cards = () => [...d.querySelectorAll(".station-card")];
  const card = name => cards().find(c=>c.querySelector("h3").textContent === name);
  const state = () => by("player-state").textContent;
  assert.equal(cards().length,stations.length);
  assert.equal(by("player-button").disabled,true);
  assert.equal(cards().filter(c=>!c.hidden).length,6);
  assert.equal(cards().map(c=>c.querySelector('img.station-mascot')).filter(Boolean).length,stations.length);
  assert.equal(new Set(cards().map(c=>c.querySelector('img.station-mascot').getAttribute('src'))).size,15);
  for(const s of stations) {
    const img=card(s.name).querySelector('img.station-mascot');
    assert.equal(img.getAttribute('src'),'/V2/station-art/bumpy-'+String(s.bumpyArt).padStart(2,'0')+'.webp');
    assert.equal(img.getAttribute('alt'),'');
    assert.equal(card(s.name).querySelector('.station-initials'),null);
  }
  assert.equal(cards()[0].querySelector(".station-highlight-badge").textContent,"♫ Discover");
  assert.equal(cards()[1].querySelector(".station-highlight-badge").textContent,"✦ Featured");
  assert.equal(cards().filter(c=>c.classList.contains("station-highlight")).length,2);
  const more=d.querySelector(".station-more");more.click();assert.equal(cards().filter(c=>!c.hidden).length,stations.length);more.click();assert.equal(cards().filter(c=>!c.hidden).length,6);
  assert.equal(card("Hardcore Radio").querySelector(".station-status").textContent,"⚠ Reported issues");
  assert.equal(card("Hardcore Radio").querySelector(".station-status").hidden,false);
  assert.equal(card("Real Hardstyle Radio").querySelector(".station-status").hidden,true);
  const first = card("Hardcore Radio").querySelector("button");
  assert.equal(first.textContent,"Listen live");
  first.click();
  assert.equal(state(),"Playing on this device");
  const old = by("audio-player");
  card("Real Hardstyle Radio").querySelector("button").click();
  old.dispatchEvent(new a.window.Event("error"));
  assert.equal(by("player-station-name").textContent,"Real Hardstyle Radio");
  assert.equal(state(),"Playing on this device");
  by("audio-player").dispatchEvent(new a.window.Event("waiting"));
  assert.equal(state(),"Buffering…");
  by("player-button").click();
  assert.equal(state(),"Paused");
  a.failNext();
  by("player-button").click();
  await settle();
  assert.match(state(),/Could not start/);
  assert.ok(d.querySelector('a.genre-card[href="./genres/hardcore/"]'));
  assert.equal(cards().length,stations.length);
  by("mobile-menu-button").click();
  assert.equal(by("mobile-menu-button").getAttribute("aria-expanded"),"true");
  by("main-navigation").querySelector("a").click();
  assert.equal(by("mobile-menu-button").getAttribute("aria-expanded"),"false");
  assert.equal(d.querySelector('meta[name=robots]').getAttribute("content"),"noindex, nofollow");
  for (const el of d.querySelectorAll("[src],[href]")) {
    const value = el.getAttribute("src") || el.getAttribute("href");
    if (!value) continue;
    if (value.startsWith("#")) assert.ok(by(value.slice(1)),value);
    else assert.ok(fs.existsSync(value.startsWith("/")?path.resolve(dir,"..",value.slice(1).split(/[?#]/)[0]):path.resolve(dir,value.split(/[?#]/)[0])),value);
  }
  for(const match of fs.readFileSync(path.join(dir,"style.css"),"utf8").matchAll(/url\(["']?([^)"']+)["']?\)/g)) {
    assert.ok(fs.existsSync(path.resolve(dir,match[1])),match[1]);
  }
  const b = await setup(false);
  assert.ok([...b.document.querySelectorAll(".station-status")].every(x=>x.hidden));
  assert.equal(b.calls.length,3);
  assert.equal(a.calls.length,3);
  a.setWarnings(["Real Hardstyle Radio"]);
  d.dispatchEvent(new a.window.Event("harderbpm:report-received"));
  await settle();
  assert.equal(card("Hardcore Radio").querySelector(".station-status").hidden,true);
  assert.equal(card("Real Hardstyle Radio").querySelector(".station-status").hidden,false);
  assert.equal(a.calls.length,4);
  assert.ok(a.calls.every(url=>["/stations.json","/V2/api/station-status","/V2/api/station-popularity"].includes(url)));
  const c=await setup(true,["Frenchcore Radio","Real Hardstyle Radio"]);
  assert.equal(c.document.querySelector(".station-card h3").textContent,"Frenchcore Radio");
  assert.equal(c.document.querySelector(".station-highlight-badge").textContent,"★ Most played");
  const play=c.document.querySelector(".station-play-button");
  play.click();assert.equal(c.posts.length,0);assert.equal(c.listenTimers.size,1);
  c.document.getElementById("audio-player").dispatchEvent(new c.window.Event("waiting"));
  c.completeListen();assert.equal(c.posts.length,0);
  c.document.getElementById("audio-player").dispatchEvent(new c.window.Event("playing"));
  c.completeListen();assert.deepEqual(c.posts,[{station:"Frenchcore Radio"}]);
  c.document.getElementById("player-button").click();play.click();c.completeListen();
  assert.equal(c.posts.length,1);c.document.getElementById("player-button").click();
  console.log("PASS: files and anchors, catalogue, reported issues and unavailable endpoint, playback/pause/failure/late events (mocked), genre filter, menu.");
})().catch(error=>{console.error(error);process.exitCode=1;});
