"""Desktop/mobile UI test; mock API responses, no real stream/audio requests."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import os
import shutil
from threading import Thread
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[2]
MOCK = """
Object.defineProperty(HTMLMediaElement.prototype,'src',{configurable:true,get(){return this.dataset.mockSrc||'';},set(value){this.dataset.mockSrc=value;}});
HTMLMediaElement.prototype.load=function(){};
HTMLMediaElement.prototype.pause=function(){};
HTMLMediaElement.prototype.play=function(){this.dispatchEvent(new Event('playing'));return Promise.resolve();};
"""
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(("127.0.0.1",0),partial(Quiet,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
url=f"http://127.0.0.1:{server.server_port}/"
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM") or shutil.which("chromium"),args=["--no-sandbox"])
        for path,mobile in [("V2/",False),("V2/events/",True),("V2/events/airbeat-one-2027-de/",True)]:
            page=browser.new_page(viewport={"width":390 if mobile else 1200,"height":800},is_mobile=mobile,has_touch=mobile)
            requests=[]; errors=[]; outcomes=[503,201]
            def route(r):
                if r.request.url==url+"V2/api/stream-report":
                    requests.append(r.request.post_data_json);status=outcomes.pop(0)
                    r.fulfill(status=status,json={"received":status==201})
                elif r.request.url.startswith(url):r.continue_()
                else:r.abort()
            page.route("**/*",route)
            page.add_init_script(MOCK)
            page.on("pageerror",lambda e: errors.append(str(e)))
            page.goto(url+path)
            if path=="V2/":
                card=page.locator(".station-card").filter(has_text="Hardcore Radio")
                card.get_by_role("button",name="Report a problem").click()
            else:
                page.locator("#station-picker-trigger").click()
                page.locator("#station-picker").get_by_role("button",name="Hardcore Radio",exact=False).click()
                page.locator(".radio-player").get_by_role("button",name="Report a problem").click()
            dialog=page.locator(".report-dialog");expect(dialog).to_be_visible()
            expect(dialog.locator(".report-station")).to_have_text("Hardcore Radio")
            send=dialog.get_by_role("button",name="Send report")
            send.click();expect(dialog.get_by_role("status")).to_contain_text("choose at least one");assert not requests
            dialog.get_by_label("No sound").check();dialog.get_by_label("Poor or distorted sound").check()
            if mobile and path=="V2/events/":page.screenshot(path="/tmp/harderbpm-report-mobile.png")
            send.click();expect(dialog.get_by_role("status")).to_contain_text("Your report was not sent")
            send.click();expect(dialog.get_by_role("status")).to_contain_text("Your report has been received")
            assert requests[0]==requests[1]
            assert requests[0]["station"]=="Hardcore Radio" and requests[0]["issues"]==["no_sound","poor_sound"]
            dialog.get_by_role("button",name="Close",exact=True).click();expect(dialog).not_to_be_visible()
            assert not errors,errors
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
            page.close()
        browser.close()
        print("PASS: homepage, event list and detail; mobile/desktop modal, selection, blocked delivery, retry, receipt; no stream fetched.")
finally:server.shutdown()
