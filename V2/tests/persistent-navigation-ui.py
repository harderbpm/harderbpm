"""Browser integration for persistent radio across V2 paths (mocked media, no external audio).
Run: CHROMIUM=/path/to/chromium python3 V2/tests/persistent-navigation-ui.py."""
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from threading import Thread
import os, shutil
from playwright.sync_api import sync_playwright, expect
ROOT = Path(__file__).resolve().parents[2]
MOCK = """
window.playCount=0;window.pauseCount=0;
Object.defineProperty(HTMLMediaElement.prototype,'src',{configurable:true,get(){return this.dataset.mockSrc||'';},set(value){this.dataset.mockSrc=value;}});
HTMLMediaElement.prototype.load=function(){};
HTMLMediaElement.prototype.pause=function(){window.pauseCount++;};
HTMLMediaElement.prototype.play=function(){window.playCount++;this.dispatchEvent(new Event('playing'));return Promise.resolve();};
"""
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(ROOT)))
Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/'
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM') or shutil.which('chromium'),args=['--no-sandbox'])
        for mobile in [False,True]:
            page=browser.new_page(viewport={'width':390 if mobile else 1280,'height':844},is_mobile=mobile,has_touch=mobile)
            unexpected=[];errors=[]
            def route(r):
                req=r.request
                if req.url==url+'V2/api/station-popularity':r.fulfill(json={'ranked':[]})
                elif req.url==url+'V2/api/station-status':r.fulfill(json={'reportedIssues':[]})
                elif req.url.startswith(url):r.continue_()
                else:unexpected.append(req.url);r.abort()
            page.route('**/*',route);page.add_init_script(MOCK)
            page.on('pageerror',lambda e: errors.append(str(e)))
            page.goto(url+'V2/')
            expect(page.locator('#station-picker-trigger')).to_be_visible()
            assert page.evaluate('window.playCount')==0
            page.locator('#station-picker-trigger').click()
            page.locator('#station-picker .station-picker-tile').first.click()
            expect(page.locator('#player-state')).to_have_text('Playing on this device')
            page.evaluate("window.originalAudio=document.getElementById('audio-player');window.originalPlayer=document.getElementById('radio-player');window.initialPause=window.pauseCount;")
            def same_connection():
                assert page.evaluate("window.originalAudio===document.getElementById('audio-player') && window.originalPlayer===document.getElementById('radio-player') && window.playCount===1 && window.initialPause===window.pauseCount")
                expect(page.locator('#player-state')).to_have_text('Playing on this device')
                expect(page.locator('#station-picker')).to_have_count(1)
                expect(page.locator('.report-dialog')).to_have_count(1)
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
            def main_nav(name):
                if mobile and page.locator('#mobile-menu-button').is_visible():page.locator('#mobile-menu-button').click()
                page.locator('#main-navigation').get_by_role('link',name=name,exact=True).click()
            main_nav('Events');expect(page.locator('#event-filter-disclosure summary')).to_be_visible()
            expect(page.locator('#event-filters')).to_be_hidden()
            page.locator('#event-filter-disclosure summary').click();expect(page.locator('#event-filters')).to_be_visible()
            expect(page.locator('.event-map').first).to_be_visible();same_connection()
            page.locator('#filter-search').fill('BLAK Festival Malaysia 2027')
            expect(page.locator('#results-count')).to_have_text('1 event found')
            page.locator('.calendar-card .card-actions a').first.click()
            expect(page.locator('.detail-main h1')).to_contain_text('BLAK Festival Malaysia')
            expect(page.locator('.detail-art .map-location-label')).to_have_text('Genting Highlands')
            same_connection()
            page.go_back()
            expect(page.locator('#results-count')).to_have_text('1 event found');same_connection()
            page.go_forward()
            expect(page.locator('.detail-main h1')).to_contain_text('BLAK Festival Malaysia');same_connection()
            main_nav('Home')
            expect(page.locator('#station-list .station-card.active')).to_have_count(1);same_connection()
            page.locator('.footer-links').get_by_role('link',name='Privacy & Cookies').click()
            expect(page.locator('.privacy-page')).to_be_visible();same_connection()
            page.locator('.privacy-back').first.click()
            expect(page.locator('#station-list .station-card.active')).to_have_count(1);same_connection()
            page.locator('#player-button').click();expect(page.locator('#player-state')).to_have_text('Paused')
            assert not unexpected,unexpected;assert not errors,errors
            page.close();print('PASS: persistent navigation', 'mobile' if mobile else 'desktop')
        browser.close()
finally:server.shutdown()
