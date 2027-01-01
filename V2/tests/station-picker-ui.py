"""Browser integration for the V2 station grid. Intercepts all external traffic,
mocks audio methods, and does not play or download music.
Run: CHROMIUM=/path/to/chromium python3 V2/tests/station-picker-ui.py
"""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
import json
import os
import shutil
from playwright.sync_api import sync_playwright, expect
ROOT = Path(__file__).resolve().parents[2]
STATIONS = json.loads((ROOT / "stations.json").read_text())
MOCK = """
window.playCount = 0; window.pauseCount = 0;
Object.defineProperty(HTMLMediaElement.prototype,'src',{configurable:true,get(){return this.dataset.mockSrc||'';},set(value){this.dataset.mockSrc=value;}});
HTMLMediaElement.prototype.load=function(){};
HTMLMediaElement.prototype.pause=function(){window.pauseCount++;};
HTMLMediaElement.prototype.play=function(){window.playCount++;this.dispatchEvent(new Event('playing'));return Promise.resolve();};
"""
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args): pass
server = ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/"
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"),args=["--no-sandbox"])
        for path in ["V2/","V2/events/","V2/events/airbeat-one-2027-de/"]:
            for mobile in [False, True]:
                page=browser.new_page(viewport={"width":390 if mobile else 1280,"height":844},is_mobile=mobile,has_touch=mobile)
                unexpected=[]; errors=[]
                def route(r):
                    req=r.request
                    if req.url==url+"V2/api/station-popularity": r.fulfill(json={"ranked":[]})
                    elif req.url==url+"V2/api/station-status": r.fulfill(json={"reportedIssues":[]})
                    elif req.url.startswith(url): r.continue_()
                    else: unexpected.append(req.url);r.abort()
                page.route("**/*",route)
                page.add_init_script(MOCK)
                page.on("pageerror",lambda e: errors.append(str(e)))
                page.goto(url+path)
                trigger=page.locator("#station-picker-trigger")
                expect(trigger).to_be_visible()
                expect(page.locator("#player-button")).to_be_disabled()
                assert page.evaluate("window.playCount")==0
                trigger.click()
                dlg=page.locator("#station-picker");expect(dlg).to_be_visible()
                expect(dlg.locator(".station-picker-tile")).to_have_count(len(STATIONS))
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                assert dlg.evaluate("(d) => d.scrollWidth <= d.clientWidth + 2")
                expect(dlg.locator(".station-picker-grid")).to_have_css("grid-template-columns", __import__("re").compile(r"^\d+(?:\.\d+)?px \d+(?:\.\d+)?px$"))
                if mobile and path=="V2/events/":page.screenshot(path="/tmp/hardbpm-picker-mobile.png")
                dlg.get_by_role("button",name="Hardstyle",exact=True).click()
                expect(dlg.locator(".station-picker-tile")).to_have_count(sum(s["genre"]=="Hardstyle" or "Hardstyle" in s.get("genres",[]) or bool(__import__("re").search(r"(?<![\w-])Hardstyle(?![\w-])",s.get("description",""),__import__("re").I)) for s in STATIONS))
                dlg.get_by_role("button",name="Real Hardstyle Radio",exact=False).click()
                expect(dlg).not_to_be_visible()
                assert page.evaluate("window.playCount")==1
                expect(page.locator("#player-station-name")).to_have_text("Real Hardstyle Radio")
                expect(page.locator("#player-station-genre")).to_have_text("Hardstyle")
                expect(page.locator("#player-state")).to_have_text("Playing on this device")
                report=page.locator("#radio-player .station-report")
                expect(report).to_have_attribute("data-report-station","Real Hardstyle Radio")
                report.click()
                feedback=page.locator(".report-dialog");expect(feedback).to_be_visible()
                expect(feedback.locator(".report-station")).to_have_text("Real Hardstyle Radio")
                feedback.get_by_role("button",name="Close report").click()
                assert page.evaluate("window.playCount")==1
                expect(page.locator("#player-button")).to_have_attribute("aria-label","Pause radio")
                pauses=page.evaluate("window.pauseCount")
                trigger.click()
                expect(dlg.get_by_role("button",name="Real Hardstyle Radio",exact=False)).to_have_attribute("aria-pressed","true")
                dlg.get_by_role("button",name="Real Hardstyle Radio",exact=False).click()
                assert page.evaluate("window.pauseCount")==pauses
                expect(page.locator("#player-state")).to_have_text("Playing on this device")
                trigger.click();page.keyboard.press("Escape");expect(dlg).not_to_be_visible();expect(trigger).to_be_focused()
                assert page.evaluate("window.pauseCount")==pauses
                trigger.click();dlg.get_by_role("button",name="Hardcore Radio",exact=False).click()
                expect(page.locator("#player-state")).to_have_text("Playing on this device")
                assert page.evaluate("window.playCount")==2
                expect(report).to_have_attribute("data-report-station","Hardcore Radio")
                page.locator("#player-button").click()
                expect(page.locator("#player-state")).to_have_text("Paused")
                trigger.click();dlg.get_by_role("button",name="Hardcore Radio",exact=False).click()
                expect(page.locator("#player-state")).to_have_text("Playing on this device")
                assert page.evaluate("window.playCount")==3
                page.locator("#player-button").click()
                expect(page.locator("#player-state")).to_have_text("Paused")
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                assert not unexpected,unexpected
                assert not errors,errors
                page.close()
                print("PASS:",path,"mobile" if mobile else "desktop")
        browser.close()
finally: server.shutdown()
