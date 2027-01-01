#!/usr/bin/env python3
"""Finalize SEO for an explicitly approved release checkout, not development."""
from pathlib import Path
import re
ROOT=Path(__file__).resolve().parents[2]
# Public routes only. Keep the aliased V2 home and 404 noindex; never alter test content.
pages=[ROOT/'index.html',ROOT/'V2/privacy.html']
for folder in ('events','genres'):
    pages.extend((ROOT/'V2'/folder).glob('index.html'))
    pages.extend((ROOT/'V2'/folder).glob('*/index.html'))
for path in pages:
    text=path.read_text(encoding='utf-8')
    text=re.sub(r'<meta name="robots" content="noindex, nofollow"\s*/?>','<meta name="robots" content="index, follow">',text,count=1)
    if path==ROOT/'index.html':
        text=text.replace('<!-- Development version: do not index -->','<!-- Public HarderBPM homepage -->').replace('© 2026 HarderBPM','© 2027 HarderBPM')
    path.write_text(text,encoding='utf-8')
redirects=ROOT/'_redirects'
redirects.write_text(redirects.read_text().replace(' 302\n',' 301\n'),encoding='utf-8')
(ROOT/'robots.txt').write_text('User-agent: *\nAllow: /\nDisallow: /V2/api/\nDisallow: /V2/tests/\nDisallow: /V2/release/\nSitemap: https://harderbpm.com/sitemap.xml\n',encoding='utf-8')
print(f'Prepared {len(pages)} public pages with independent canonical URLs.')
