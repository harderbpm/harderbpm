#!/usr/bin/env python3
"""Synthetic static build validation; no network, no audio."""
import json
from datetime import date
from xml.etree import ElementTree as ET
import unittest
from html.parser import HTMLParser
from pathlib import Path
import build

class Parser(HTMLParser):
    def __init__(self,body):
        super().__init__();self.ids=[];self.hrefs=[];self.metas=[];self.cards=[];self.feed(body)
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if "id" in a:self.ids.append(a["id"])
        if "href" in a:self.hrefs.append(a["href"])
        if tag=="meta":self.metas.append(a)
        if "data-event-id" in a:self.cards.append(a)

class Calendar(unittest.TestCase):
    def setUp(self):
        self.c=build.load_countries()
        self.today=date(2027,3,15)
        self.e={"id":"synthetic-test-2027","name":"Synthetic & Test </script>","startDate":"2027-03-31","endDate":"2027-04-02","startTime":"19:30",
                "city":"Berlin","country":"DE","genres":["Uptempo","Hardcore"],"type":"Festival","eventStatus":"Upcoming","ticketStatus":"Unknown",
                "sourceUrl":"https://example.com/test","lastVerified":"2026-12-31","description":"Example </script>","lineUp":["Synthetic artist"]}
    def test_build(self):
        events=build.validate([self.e],self.c)
        out=build.output_files(events,self.c,self.today)
        self.assertEqual(len(out),3)
        p=Parser(out["index.html"])
        self.assertEqual(len(p.cards),1)
        self.assertEqual(json.loads(p.cards[0]["data-genres"]),["Uptempo","Hardcore"])
        self.assertEqual(p.cards[0]["data-end"],"2027-04-02")
        self.assertEqual(p.cards[0]["data-continent"],"Europe")
        self.assertEqual(len(p.ids),len(set(p.ids)))
        self.assertIn({"name":"robots","content":"noindex, nofollow"},p.metas)
        detail=out[self.e["id"]+"/index.html"]
        self.assertIn("2027-03-31T19:30",detail)
        self.assertIn("Synthetic &amp; Test &lt;/script&gt;",detail)
        self.assertIn(r"\u003c/script\u003e",detail)
        self.assertIn("https://example.com/test",detail)
        self.assertIn(build.CANONICAL+self.e["id"]+"/",detail)
        self.assertEqual(len(ET.fromstring(out["sitemap.xml"])),2)
    def test_required_and_duplicate(self):
        for changed in [{"startDate":"2027-02-29"},{"sourceUrl":"javascript:alert(1)"},{"endDate":"2027-01-01"},{"genres":["Not allowed"]},{"artwork":"https://example.com/a.png"},{"id":"../unsafe"}]:
            with self.subTest(changed=changed),self.assertRaises(ValueError):
                build.validate([dict(self.e,**changed)],self.c)
        with self.assertRaises(ValueError):build.validate([self.e,dict(self.e)],self.c)
        with self.assertRaises(ValueError):build.validate([self.e,dict(self.e,id="alternate")],self.c)
    def test_archive(self):
        self.assertFalse(build.past(self.e,self.today))
        self.assertTrue(build.past(self.e,date(2027,4,3)))
        self.assertEqual(build.effective_status(self.e,date(2027,4,3)),"Past")
        self.assertEqual(build.effective_status(dict(self.e,eventStatus="Cancelled"),date(2027,4,3)),"Cancelled")
        self.assertFalse(build.past(dict(self.e,eventStatus="Postponed"),date(2027,4,3)))
    def test_featured_rotation(self):
        data=build.validate(json.loads((build.BASE/"events.json").read_text()),self.c)
        expected=[(date(2027,1,1),"blak-festival-malaysia-2027"),(date(2027,1,30),"blak-festival-malaysia-2027"),
                  (date(2027,1,31),"wasteland-orlando-2027"),(date(2027,2,6),"wasteland-orlando-2027"),
                  (date(2027,2,7),"reverze-2027"),(date(2027,6,27),"defqon-1-2027"),(date(2027,6,28),None)]
        for today,expected_id in expected:
            with self.subTest(today=today):
                pick=build.featured_event(data,today)
                self.assertEqual(pick["id"] if pick else None,expected_id)
                html=build.index_page(data,self.c,today)
                cards=Parser(html).cards
                self.assertEqual(len(cards),len(data))
                self.assertEqual(len({c["data-event-id"] for c in cards}),len(data))
                highlights=[c["data-event-id"] for c in cards if "featured-spotlight" in c["class"]]
                self.assertEqual(highlights,[expected_id] if expected_id else [])
                self.assertIn('<details class="filter-disclosure" id="event-filter-disclosure">',html)
        cancelled=[dict(e,eventStatus="Cancelled") if e["id"]=="blak-festival-malaysia-2027" else e for e in data]
        self.assertEqual(build.featured_event(cancelled,date(2027,1,1))["id"],"wasteland-orlando-2027")
    def test_real_sources(self):
        data=json.loads((build.BASE/"events.json").read_text())
        self.assertEqual(len(build.validate(data,self.c)),len(data))
        outputs=build.output_files(data,self.c,self.today)
        self.assertEqual(len(outputs),len(data)+2)

if __name__=="__main__":unittest.main()
