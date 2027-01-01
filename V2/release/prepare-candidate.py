#!/usr/bin/env python3
"""Materialize a noindex release candidate from a clean homepage-v2 checkout.
This script intentionally never enables indexing or modifies Cloudflare production.
Run only in an explicitly separated release-candidate checkout.
"""
from pathlib import Path
import re
from urllib.parse import urljoin,urlsplit
ROOT=Path(__file__).resolve().parents[2]
BASE='https://harderbpm.com/V2/'
HEAD='https://harderbpm.com/'
def candidate_home():
    html=(ROOT/'V2/index.html').read_text(encoding='utf-8')
    def rewrite(m):
        key,q,target=m.groups()
        if target.startswith(('#','https:','http:','mailto:','data:','/')):return m.group(0)
        url=urlsplit(urljoin(BASE,target))
        resolved=url.path+('?' + url.query if url.query else '')+('#'+url.fragment if url.fragment else '')
        return f'{key}={q}{resolved}{q}'
    html=re.sub(r'\b(href|src)=(["\'])([^"\']+)\2',rewrite,html)
    html=html.replace('</head>','  <link rel="canonical" href="'+HEAD+'">\n</head>',1)
    assert 'noindex, nofollow' in html and '/V2/app.js' in html and 'google-analytics.com' not in html
    return html
def main():
    (ROOT/'index.html').write_text(candidate_home(),encoding='utf-8')
    app=ROOT/'V2/app.js'
    js=app.read_text(encoding='utf-8')
    old="const allowed = u => u.origin === origin && /^"
    replacement="const allowed = u => u.origin === origin && (u.pathname==='/'||u.pathname==='/index.html'||/^"
    if old in js:
        js=js.replace(old,replacement,1).replace("$/"+".test(u.pathname);","$/.test(u.pathname));",1)
    assert "u.pathname==='/'" in js and "$/.test(u.pathname));" in js
    app.write_text(js,encoding='utf-8')
    (ROOT/'_redirects').write_text('/V2 / 302\n/V2/ / 302\n/V2/index.html / 302\n/privacy /V2/privacy 302\n/privacy.html /V2/privacy 302\n',encoding='utf-8')
    (ROOT/'404.html').write_text('''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>Page not found | HarderBPM</title><link rel="stylesheet" href="/V2/style.css"></head><body><main class="content-section"><h1>Page not found</h1><p>This page could not be found.</p><p><a class="detail-button" href="/">Back to HarderBPM →</a></p></main></body></html>\n''',encoding='utf-8')
    (ROOT/'robots.txt').write_text('User-agent: *\nDisallow: /\n',encoding='utf-8')
    (ROOT/'sitemap-main.xml').write_text('''<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<url><loc>https://harderbpm.com/</loc></url>
<url><loc>https://harderbpm.com/V2/privacy</loc></url>
</urlset>\n''',encoding='utf-8')
    (ROOT/'sitemap.xml').write_text('''<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
<sitemap><loc>https://harderbpm.com/sitemap-main.xml</loc></sitemap>
<sitemap><loc>https://harderbpm.com/V2/events/sitemap.xml</loc></sitemap>
<sitemap><loc>https://harderbpm.com/V2/genres/sitemap.xml</loc></sitemap>
</sitemapindex>\n''',encoding='utf-8')
    p=ROOT/'V2/privacy.html';s=p.read_text(encoding='utf-8')
    if 'rel="canonical"' not in s:s=s.replace('</head>','  <link rel="canonical" href="https://harderbpm.com/V2/privacy">\n</head>',1)
    p.write_text(s,encoding='utf-8')
    print('Noindex candidate created; production must remain unchanged.')
if __name__=='__main__':main()
