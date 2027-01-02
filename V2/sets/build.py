#!/usr/bin/env python3
"""Build a static DJ set directory from source-verified metadata; never fetch media."""
from pathlib import Path
import importlib.util
import html
import json
import re
from datetime import date

BASE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("events_build", BASE.parent / "events" / "build.py")
calendar = importlib.util.module_from_spec(spec)
spec.loader.exec_module(calendar)
E = lambda s: html.escape(str(s), quote=True)

def validate(rows):
    if not isinstance(rows, list) or not rows:
        raise ValueError("Sets must be a non-empty array")
    ids = set()
    for r in rows:
        for field in ("id", "title", "event", "genre", "kind", "channel", "channelUrl", "published", "duration", "lastVerified"):
            if not isinstance(r.get(field), str) or not r[field].strip():
                raise ValueError(f"{field} is required")
        if not re.fullmatch(r"[A-Za-z0-9_-]{11}", r["id"]) or r["id"] in ids:
            raise ValueError("Duplicate or invalid YouTube video ID")
        ids.add(r["id"])
        if r["genre"] not in calendar.GENRES or not isinstance(r["tags"], list) or any(t not in calendar.GENRES for t in r["tags"]):
            raise ValueError("Unknown genre")
        if not isinstance(r["artists"], list) or not r["artists"] or not all(isinstance(a, str) and a.strip() for a in r["artists"]):
            raise ValueError("Missing performer names")
        if not re.fullmatch(r"https://www\.youtube\.com/@[A-Za-z0-9_.-]+", r["channelUrl"]):
            raise ValueError("Use official source channel URL")
        published, checked = date.fromisoformat(r["published"]), date.fromisoformat(r["lastVerified"])
        if published > checked or not re.fullmatch(r"(?:[1-9]\d?:)?[0-5]?\d:[0-5]\d", r["duration"]):
            raise ValueError("Invalid date or duration")
    return rows

def card(r):
    artists = " & ".join(r["artists"])
    watch = f'https://www.youtube.com/watch?v={r["id"]}'
    thumb = f'https://i.ytimg.com/vi/{r["id"]}/mqdefault.jpg'
    thumb_large = f'https://i.ytimg.com/vi/{r["id"]}/maxresdefault.jpg'
    uploaded = date.fromisoformat(r["published"])
    date_label = f"{uploaded.day} {uploaded.strftime('%b %Y')}"
    tags = "".join(f'<span class="sets-tag secondary">{E(t)}</span>' for t in r["tags"])
    return f'''<article class="sets-card" data-set-id="{E(r["id"])}" data-genre="{E(r["genre"])}" data-artists="{E(json.dumps(r["artists"],ensure_ascii=False))}" data-search="{E(" ".join([artists,r["title"],r["channel"],r["kind"], *r["tags"]]))}" data-published="{E(r["published"])}" data-artist-sort="{E(artists)}">
<a class="sets-art" href="{E(watch)}" target="_blank" rel="noopener noreferrer" aria-label="Watch {E(r["title"])} on YouTube (opens a new tab)"><span class="sets-art-fallback" aria-hidden="true">Preview unavailable</span><img src="{E(thumb)}" srcset="{E(thumb)} 320w, {E(thumb_large)} 1280w" sizes="(max-width:350px) 90vw, (max-width:700px) 46vw, (max-width:1100px) 45vw, 30vw" alt="" width="320" height="180" loading="lazy" decoding="async" crossorigin="anonymous" referrerpolicy="no-referrer"><div class="sets-art-overlay"><span class="sets-art-label">{E(r["kind"])}</span><span class="sets-watch-icon" aria-hidden="true">▶</span></div><span class="sets-duration">{E(r["duration"])}</span></a>
<div class="sets-card-content"><div class="sets-tags"><span class="sets-tag">{E(r["genre"])}</span>{tags}</div><h3>{E(artists)}</h3><p class="sets-event">{E(r["event"])}</p><p class="sets-meta">Uploaded <time datetime="{E(r["published"])}">{E(date_label)}</time> · {E(r["duration"])}</p><p class="sets-source">Source: <a href="{E(r["channelUrl"])}" target="_blank" rel="noopener noreferrer">{E(r["channel"])}</a></p><a class="sets-watch" href="{E(watch)}" target="_blank" rel="noopener noreferrer">Watch on YouTube <span aria-hidden="true">↗</span></a></div>
</article>'''

def build(rows):
    rows = validate(rows)
    genres = list(dict.fromkeys(r["genre"] for r in rows))
    artists = sorted({a for r in rows for a in r["artists"]}, key=str.casefold)
    chips = '<button type="button" class="sets-genre-button active" data-set-filter="" aria-pressed="true">All genres</button>' + "".join(f'<button type="button" class="sets-genre-button" data-set-filter="{E(g)}" aria-pressed="false">{E(g)}</button>' for g in genres)
    opts = '<option value="">All DJs</option>'+"".join(f'<option value="{E(a)}">{E(a)}</option>' for a in artists)
    groups = []
    for g in genres:
        subset = sorted([r for r in rows if r["genre"] == g], key=lambda r:r["published"], reverse=True)
        groups.append(f'''<section class="sets-group" data-set-group="{E(g)}"><div class="sets-group-heading"><h2>{E(g)} <span class="sets-group-count">({len(subset)})</span></h2><a href="/V2/genres/{E(g.lower().replace(" ","-"))}/">Explore {E(g)} →</a></div><div class="sets-grid">{''.join(card(r) for r in subset)}</div></section>''')
    header = calendar.header("../../", active="sets").replace("</nav>", '<a class="nav-link active" aria-current="page" href="/V2/sets/">Sets</a></nav>', 1)
    footer = calendar.footer("../../").replace('<a href="../../V2/privacy.html">', '<a href="/V2/sets/">Sets</a><a href="../../V2/privacy.html">', 1)
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>DJ Sets &amp; Live Mixes | HarderBPM</title><meta name="description" content="Discover recent Hardcore and Hardstyle DJ sets from official channels. Filter by genre and find your favourite DJs.">
<link rel="canonical" href="https://harderbpm.com/V2/sets/"><link rel="icon" href="/favicon-32x32.png">
<link rel="stylesheet" href="/V2/style.css"><link rel="stylesheet" href="/V2/events/events.css"><link rel="stylesheet" href="/V2/sets/sets.css"></head>
<body>{header}
<main class="sets-page"><section class="calendar-hero sets-hero"><div class="calendar-hero-inner"><p class="eyebrow">Harder styles • Live sets &amp; mixes</p><h1>DJ Sets<span>.</span></h1><p>Discover recent sets from your favourite DJs and relive the energy of the hardest stages.</p></div></section>
<div class="sets-shell">
<section class="sets-toolbar" aria-label="Filter DJ sets"><div class="sets-genre-buttons" role="group" aria-label="Genre">{chips}</div><div class="sets-controls"><label>Search DJs or sets<input type="search" id="sets-search" placeholder="e.g. Brennan Heart" autocomplete="off"></label><label>DJ<select id="sets-artist">{opts}</select></label><label>Sort by<select id="sets-sort"><option value="latest">Latest uploads</option><option value="artist">DJ name (A–Z)</option></select></label><button type="button" id="sets-reset">Reset filters</button></div></section>
<div class="sets-summary"><p id="sets-count" role="status" aria-live="polite">{len(rows)} sets found</p><p>Selected recent uploads · Official source links</p></div>
<noscript><p class="sets-note">Enable JavaScript to filter sets. All source links work without JavaScript.</p></noscript>
<div id="sets-empty" class="sets-empty" hidden><h2>No sets found</h2><p>Try a different DJ or reset your filters.</p><button type="button" id="sets-empty-reset">Reset filters</button></div>
{''.join(groups)}
<p class="sets-note">Original video thumbnails are served by YouTube. Sets open on the original YouTube channel in a new tab. Video and music are not hosted by HarderBPM. See our <a href="/V2/privacy.html">Privacy &amp; Cookies</a> notice.</p>
</div></main>{footer}
</body></html>'''

if __name__ == "__main__":
    rows = json.loads((BASE/"sets.json").read_text())
    (BASE/"index.html").write_text(build(rows), encoding="utf-8")
    print(f"Built {len(rows)} DJ sets")
