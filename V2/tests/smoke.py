"""Run from the repo root: python3 V2/tests/smoke.py (requires playwright + Chromium).
Every external request is intercepted; no radio audio is retrieved.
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
Object.defineProperty(HTMLMediaElement.prototype, 'src', {
  configurable: true, get() { return this.dataset.mockSrc || '' },
  set(value) { this.dataset.mockSrc = value }
});
HTMLMediaElement.prototype.load = function() {};
HTMLMediaElement.prototype.pause = function() {};
HTMLMediaElement.prototype.play = function() {
  if (window.failNextPlayback) {
    window.failNextPlayback = false;
    return Promise.reject(new Error('synthetic playback failure'));
  }
  this.dispatchEvent(new Event('playing'));
  return Promise.resolve();
};
"""
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT)))
Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_port}/"
def setup(page, monitor_ok=True):
    page.add_init_script(MOCK)
    def route(request):
        url = request.request.url
        if url == URL+"V2/api/station-popularity":
            request.fulfill(json={"ranked":[]})
        elif url == URL+"V2/api/station-status":
            if monitor_ok:
                request.fulfill(json={"reportedIssues":["Hardcore Radio"]})
            else:
                request.fulfill(status=503,json={"available":False})
        elif url.startswith(URL):
            request.continue_()
        else:
            request.abort()
    page.route("**/*", route)
    page.goto(URL+"V2/")
    expect(page.locator(".station-card")).to_have_count(len(STATIONS))
    expect(page.locator(".station-card:visible")).to_have_count(6)

try:
    with sync_playwright() as p:
        executable = os.environ.get("CHROMIUM") or shutil.which("chromium")
        browser = p.chromium.launch(executable_path=executable, args=["--no-sandbox"])
        page = browser.new_page(viewport={"width":1280,"height":850})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        setup(page)
        expect(page.locator("meta[name=robots]")).to_have_attribute("content","noindex, nofollow")
        assert page.locator("header img").evaluate("img => img.complete && img.naturalWidth > 0")
        expect(page.locator("#player-button")).to_be_disabled()
        card = page.locator(".station-card").filter(has_text="Hardcore Radio")
        expect(card.locator(".station-status")).to_have_text("⚠ Reported issues")
        expect(card.locator(".station-play-button")).to_have_text("Listen live")
        card.locator(".station-play-button").click()
        expect(page.locator("#player-station-name")).to_have_text("Hardcore Radio")
        expect(page.locator("#player-state")).to_have_text("Playing on this device")
        page.evaluate("window.oldAudio = document.querySelector('#audio-player')")
        page.locator(".station-card").filter(has_text="Real Hardstyle Radio").locator(".station-play-button").click()
        expect(page.locator("#player-station-name")).to_have_text("Real Hardstyle Radio")
        page.evaluate("oldAudio.dispatchEvent(new Event('error'))")
        expect(page.locator("#player-state")).to_have_text("Playing on this device")
        page.evaluate("document.querySelector('#audio-player').dispatchEvent(new Event('waiting'))")
        expect(page.locator("#player-state")).to_have_text("Buffering…")
        page.locator("#player-button").click()
        expect(page.locator("#player-state")).to_have_text("Paused")
        page.evaluate("window.failNextPlayback=true")
        page.locator("#player-button").click()
        expect(page.locator("#player-state")).to_have_text("Could not start stream. Try again.")
        page.locator('a.genre-card[href="./genres/hardcore/"]').click()
        expect(page.locator(".station-card")).to_have_count(sum(s["genre"]=="Hardcore" or "Hardcore" in s.get("genres",[]) or bool(__import__("re").search(r"(?<![\w-])Hardcore(?![\w-])",s.get("description",""),__import__("re").I)) for s in STATIONS))
        expect(page.locator("[data-current-genre]")).to_have_attribute("data-current-genre","Hardcore")
        page.locator("#main-navigation a").filter(has_text="Home").click()
        expect(page.locator(".station-card")).to_have_count(len(STATIONS))
        assert not errors, errors
        mobile = browser.new_page(viewport={"width":390,"height":844}, is_mobile=True,has_touch=True)
        setup(mobile, monitor_ok=False)
        expect(mobile.locator(".station-status").first).to_be_hidden()
        expect(mobile.locator(".station-card:visible")).to_have_count(6)
        mobile.locator(".station-more").click()
        expect(mobile.locator(".station-card:visible")).to_have_count(len(STATIONS))
        mobile.locator(".station-more").click()
        expect(mobile.locator(".station-card:visible")).to_have_count(6)
        tops=mobile.locator(".station-card:visible .station-play-button").evaluate_all("(els)=>els.map(e=>e.getBoundingClientRect().top)")
        assert all(abs(tops[i]-tops[i+1])<1 for i in [0,2,4]),tops
        expect(mobile.locator("#mobile-menu-button")).to_be_visible()
        mobile.locator("#mobile-menu-button").click()
        expect(mobile.locator("#main-navigation")).to_be_visible()
        mobile.locator("#main-navigation a").filter(has_text="Genres").click()
        expect(mobile.locator("#mobile-menu-button")).to_have_attribute("aria-expanded","false")
        assert mobile.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
        browser.close()
        print("PASS: desktop/mobile, station data, reported issues and unavailable endpoint, synthetic playback, pause, failure, late events, genre filter, menu, no external audio.")
finally:
    server.shutdown()
