"""Verify every actual generated genre page against the catalogue and its local links."""
import json
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
import unittest
from urllib.parse import urlparse
import build

class Page(HTMLParser):
    def __init__(self,text):
        super().__init__()
        self.tags=[]
        self.feed(text)
    def handle_starttag(self,tag,attrs):
        self.tags.append((tag,dict(attrs)))

class TestGenres(unittest.TestCase):
    def test_exact_match(self):
        self.assertTrue(build.matches_station({'genre':'Uptempo','description':'Hardcore & Uptempo'},'Hardcore'))
        self.assertFalse(build.matches_station({'genre':'Uptempo','description':'Hardcore-ish music'},'Hardcore'))
        self.assertFalse(build.matches_station({'genre':'Hardstyle'},'Rawstyle'))
        self.assertTrue(build.matches_station({'genre':'Hardstyle','genres':['Rawstyle']},'Rawstyle'))
    def test_catalogue_and_pages(self):
        stations=json.loads((build.ROOT/'stations.json').read_text())
        countries=build.calendar.load_countries()
        events=build.calendar.validate(json.loads((build.BASE.parent/'events'/'events.json').read_text()),countries)
        releases=build.release_validate(json.loads((build.BASE/'releases.json').read_text()))
        today=date(2027,1,1)
        files=build.output_files(events,stations,releases,countries,today)
        self.assertEqual(len(files),19)
        self.assertEqual(len({s['bumpyArt'] for s in stations}),15)
        for genre in build.calendar.GENRES:
            p=build.BASE/build.slug(genre)/'index.html'
            page=Page(files[build.slug(genre)+'/index.html'])
            events_shown=[a['data-event-id'] for t,a in page.tags if 'data-event-id' in a]
            self.assertEqual(events_shown,[e['id'] for e in build.active_events(events,genre,today)[:6]])
            releases_shown=[a['data-release-id'] for t,a in page.tags if 'data-release-id' in a]
            self.assertEqual(releases_shown,[e['id'] for e in build.recent_releases(releases,genre,today)])
            self.assertEqual(sum(t=='details' and a.get('class')=='release-more' for t,a in page.tags),int(len(releases_shown)>6))
            artwork=[a['src'] for t,a in page.tags if t=='img' and a.get('class')=='station-mascot']
            self.assertEqual(artwork,[f"../../../V2/station-art/bumpy-{build.bumpy_art_number(s):02d}.webp" for s in stations if build.matches_station(s,genre)])
            self.assertIn(('meta',{'name':'robots','content':'noindex, nofollow'}),page.tags)
            self.assertIn(('link',{'rel':'canonical','href':build.CANONICAL+build.slug(genre)+'/'}),page.tags)
            for tag,a in page.tags:
                h=a.get('href') or a.get('src')
                if not h:continue
                u=urlparse(h)
                if u.scheme or not u.path:continue
                dest=(p.parent/u.path).resolve()
                self.assertTrue(dest.exists(),f'{genre}: {h}')
    def test_release_validation(self):
        with self.assertRaises(ValueError):build.release_validate([{'title':'invalid'}])
        self.assertEqual(build.release_validate([]),[])
if __name__=='__main__': unittest.main()
