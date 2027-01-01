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
async function setup(statusOK) {
  const { window, document } = parseHTML(html);
  const calls = [];
  let fail = false, warnings = ["Hardcore Radio"];
  const proto = Object.getPrototypeOf(document.getElementById("audio-player"));
  proto.load = function() {};
  proto.pause = function() {};
  proto.play = function() {
    if (fail) { fail = false; return Promise.reject(Error("Mock failure")); }
    this.dispatchEvent(new window.Event("playing"));
    return Promise.resolve();
  };
  const fetch = async url => {
    calls.push(url);
    if (url === "/stations.json") return { ok:true, json:async()=>stations };
    if (url === "/V2/api/station-status" && statusOK) return {ok:true,json:async()=>({reportedIssues:warnings})};
    throw Error("Mock unavailable");
  };
  vm.runInNewContext(app, { document, fetch, AbortController, AbortSignal, setTimeout, clearTimeout, console });
  await settle();
  return { document, window, calls, failNext:()=>{fail=true;}, setWarnings:next=>{warnings=next;} };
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
    else assert.ok(fs.existsSync(path.resolve(dir,value.split(/[?#]/)[0])),value);
  }
  for(const match of fs.readFileSync(path.join(dir,"style.css"),"utf8").matchAll(/url\(["']?([^)"']+)["']?\)/g)) {
    assert.ok(fs.existsSync(path.resolve(dir,match[1])),match[1]);
  }
  const b = await setup(false);
  assert.ok([...b.document.querySelectorAll(".station-status")].every(x=>x.hidden));
  assert.equal(b.calls.length,2);
  assert.equal(a.calls.length,2);
  a.setWarnings(["Real Hardstyle Radio"]);
  d.dispatchEvent(new a.window.Event("harderbpm:report-received"));
  await settle();
  assert.equal(card("Hardcore Radio").querySelector(".station-status").hidden,true);
  assert.equal(card("Real Hardstyle Radio").querySelector(".station-status").hidden,false);
  assert.equal(a.calls.length,3);
  assert.ok(a.calls.every(url=>["/stations.json","/V2/api/station-status"].includes(url)));
  console.log("PASS: files and anchors, catalogue, reported issues and unavailable endpoint, playback/pause/failure/late events (mocked), genre filter, menu.");
})().catch(error=>{console.error(error);process.exitCode=1;});
