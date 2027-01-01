#!/usr/bin/env python3
"""Generate static V2 genre pages from the shared event, station and release catalogues."""
import argparse
from datetime import date
import importlib.util
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlencode

BASE = Path(__file__).resolve().parent
ROOT = BASE.parents[1]
spec = importlib.util.spec_from_file_location("harderbpm_events_build", BASE.parent / "events" / "build.py")
calendar = importlib.util.module_from_spec(spec)
spec.loader.exec_module(calendar)
E = calendar.E
CANONICAL = "https://harderbpm.com/V2/genres/"
LIMIT_EVENTS, LIMIT_RELEASES = 6, 6
INTRO = {
    "Hardstyle": "Melodic energy, driving rhythms and powerful kicks.",
    "Rawstyle": "Heavy kicks, darker sounds and unrelenting energy.",
    "Euphoric Hardstyle": "Big melodies and uplifting hardstyle intensity.",
    "Hardstyle Classics": "Rediscover the sounds that shaped hardstyle.",
    "Hardcore": "Raw kicks, hard beats and relentless energy.",
    "Mainstream Hardcore": "Hardcore energy with an unmistakable dancefloor focus.",
    "Early Hardcore": "Explore the roots and early sounds of hardcore.",
    "Millennium Hardcore": "Hardcore sounds from the millennium era and their legacy.",
    "Uptempo": "High-energy, rapid-fire hardcore kicks.",
    "Frenchcore": "Melodic ideas meet fast, powerful hardcore rhythms.",
    "Terror": "Extreme energy at the intense edge of hardcore.",
    "Speedcore": "Explore the exceptionally fast side of hardcore.",
    "Industrial Hardcore": "Dark, mechanical textures and heavy hardcore percussion.",
    "Crossbreed": "Explore the intersection of hardcore and drum & bass influences.",
    "Hard Dance": "Explore a broad spectrum of harder dancefloor sounds.",
    "Hard Techno": "Driving, intense techno rhythms and hard dancefloor energy.",
    "Other Harder Styles": "Discover harder sounds beyond a single genre label.",
}
assert set(INTRO) == set(calendar.GENRES)

def slug(genre):
    return re.sub(r"[^a-z0-9]+", "-", genre.lower()).strip("-")

def matches_station(station, genre):
    if station.get("genre") == genre:
        return True
    # Match the entire genre as a declared catalogue tag, not a substring or inferred subgenre.
    tags = station.get("genres") or []
    if isinstance(tags, list) and genre in tags:
        return True
    desc = station.get("description", "")
    return isinstance(desc, str) and bool(re.search(r"(?<![\w-])"+re.escape(genre)+r"(?![\w-])", desc, re.I))

def release_validate(data):
    if not isinstance(data,list):
        raise ValueError("releases.json must be an array")
    ids=set()
    for item in data:
        if not isinstance(item,dict):
            raise ValueError("release must be an object")
        label=item.get("title","untitled")
        try:
            for field in ("id","title","date","officialUrl","sourceUrl","lastVerified"):
                if not isinstance(item.get(field),str) or not item[field].strip():
                    raise ValueError(field+" is required")
            if not calendar.SLUG.fullmatch(item["id"]) or item["id"] in ids:
                raise ValueError("id must be a unique lowercase slug")
            ids.add(item["id"])
            calendar.parse_date(item["date"])
            calendar.parse_date(item["lastVerified"])
            if not calendar.safe_url(item["officialUrl"]) or not calendar.safe_url(item["sourceUrl"]):
                raise ValueError("officialUrl and sourceUrl must be HTTP(S)")
            genres=item.get("genres")
            if not isinstance(genres,list) or not genres or any(g not in INTRO for g in genres) or len(set(genres))!=len(genres):
                raise ValueError("genres must be a nonempty array of unique supported labels")
            artists=item.get("artists")
            if not isinstance(artists,list) or not artists or any(not isinstance(a,str) or not a.strip() for a in artists):
                raise ValueError("artists must be a nonempty array of names")
            if item.get("label") is not None and not isinstance(item["label"],str):
                raise ValueError("label must be text or null")
        except (ValueError,TypeError) as error:
            raise ValueError(f"{label}: {error}") from error
    return data

def active_events(events, genre, today):
    return sorted([e for e in events if genre in e["genres"] and
                   e["eventStatus"] in ("Upcoming","Sold Out") and
                   calendar.parse_date(e.get("endDate") or e["startDate"]) >= today],
                  key=lambda e:(e["startDate"],e["name"].casefold(),e["id"]))

def recent_releases(releases, genre, today):
    return sorted((r for r in releases if genre in r["genres"] and calendar.parse_date(r["date"]) <= today),
                  key=lambda r:(r["date"],r["title"].casefold(),r["id"]),reverse=True)

def page(root,title,desc,canonical,body):
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>{E(title)}</title><meta name="description" content="{E(desc)}">
<link rel="canonical" href="{E(canonical)}"><link rel="icon" href="{root}favicon-32x32.png">
<link rel="stylesheet" href="{root}V2/style.css"><link rel="stylesheet" href="{root}V2/events/events.css"><link rel="stylesheet" href="{root}V2/genres/genres.css"></head>
<body>{calendar.header(root,active="genres")}{body}{calendar.footer(root)}</body></html>
'''

def hero(root, name, desc, back=False):
    prev=f'<a class="genre-back" href="{root}V2/genres/">← All genres</a>' if back else ''
    return f'''<section class="calendar-hero genre-hero"><div class="calendar-hero-inner">{prev}
<p class="eyebrow">HarderBPM • Find your sound</p><h1>{E(name)}</h1><p>{E(desc)}</p></div></section>'''

def index_page(events,stations,releases,today):
    root="../../"
    cards=[]
    for genre in calendar.GENRES:
        count_st=sum(matches_station(s,genre) for s in stations)
        count_ev=len(active_events(events,genre,today))
        count_rel=len(recent_releases(releases,genre,today))
        cards.append(f'''<a class="genre-directory-card" href="{slug(genre)}/">
<span class="genre-directory-tag">HARDER STYLES</span><h2>{E(genre)}</h2><p>{E(INTRO[genre])}</p>
<div class="genre-directory-stats"><span>{count_st} station{"s" if count_st!=1 else ""}</span><span>{count_ev} upcoming event{"s" if count_ev!=1 else ""}</span><span>{count_rel} release{"s" if count_rel!=1 else ""}</span></div>
<span class="genre-directory-cta">Explore →</span></a>''')
    body=f'''<main class="genre-page genre-index">{hero(root,"Genres","Explore the harder styles. Find your live radio, upcoming events and recent releases in one place.")}
<div class="genre-shell"><section class="genre-directory" aria-label="All genres">{''.join(cards)}</section></div></main>'''
    return page(root,"Harder Styles Genres | HarderBPM","Discover 17 harder styles genres, live radio stations, upcoming events and releases on HarderBPM.",CANONICAL,body)

def release_card(release):
    # No artwork, preview clips, embedded players, lyrics or audio: metadata and original source links only.
    artist=", ".join(release["artists"])
    label=f'<span class="release-label">{E(release["label"])}</span>' if release.get("label") else ''
    official=calendar.external_link(release["officialUrl"],"Release details ↗","release-primary")
    source=calendar.external_link(release["sourceUrl"],"Source ↗","release-source") if release["sourceUrl"]!=release["officialUrl"] else ''
    return f'''<article class="release-card" data-release-id="{E(release['id'])}" data-release-genres="{E(json.dumps(release['genres']))}">
<div class="release-mark" aria-hidden="true">♫</div><div class="release-content"><time datetime="{E(release['date'])}">{E(calendar.parse_date(release['date']).strftime('%d %B %Y'))}</time>
<h3>{E(release['title'])}</h3><p class="release-artist">{E(artist)}</p>{label}<div class="event-badges">{''.join(f'<span class="event-badge">{E(g)}</span>' for g in release['genres'])}</div>
<div class="release-actions">{official}{source}</div></div></article>'''

def bumpy_art_number(station):
    number=station.get("bumpyArt")
    if type(number) is int and 1 <= number <= 15:
        return number
    hash_value=0
    for character in station["name"]:
        hash_value=(hash_value*31+ord(character)) & 0xffffffff
    return hash_value%15+1

def detail_page(genre,events,stations,releases,countries,today):
    root="../../../"
    matched=[s for s in stations if matches_station(s,genre)]
    station_fallback="".join(f'''<article class="station-card"><div class="station-artwork"><img class="station-mascot" src="{root}V2/station-art/bumpy-{bumpy_art_number(s):02d}.webp" width="300" height="334" alt="" loading="lazy" decoding="async"></div><h3>{E(s["name"])}</h3><p class="station-genre">{E(s["genre"])}</p><p>Enable JavaScript to listen.</p></article>''' for s in matched)
    if not station_fallback:
        station_fallback=f'<p class="genre-empty">No verified {E(genre)} radio stations in our catalogue yet.</p>'
    upcoming=active_events(events,genre,today)
    event_cards="".join(calendar.card(event,countries,today,root,filters=True).replace("<h4>","<h3>").replace("</h4>","</h3>") for event in upcoming[:LIMIT_EVENTS])
    if not event_cards:
        event_cards=f'<p class="genre-empty">No confirmed upcoming {E(genre)} events in the calendar yet. Check back for new announcements.</p>'
    all_events=any(genre in event["genres"] for event in events)
    query=f'?{urlencode({"genre":genre,"year":""})}'
    calendar_link=f'<a class="section-link" href="{root}V2/events/{E(query)}">All {E(genre)} events →</a>' if all_events else f'<a class="section-link" href="{root}V2/events/">Explore all events →</a>'
    recent=recent_releases(releases,genre,today)
    release_cards="".join(release_card(r) for r in recent[:LIMIT_RELEASES])
    extra_releases = ""
    if len(recent) > LIMIT_RELEASES:
        extra_releases = f'<details class="release-more"><summary class="catalogue-more"><span class="more-open">Show more ({len(recent)-LIMIT_RELEASES})</span><span class="more-close">Show less</span></summary><div class="release-grid">{"".join(release_card(r) for r in recent[LIMIT_RELEASES:])}</div></details>'
    if not release_cards:
        release_cards=f'<p class="genre-empty">No verified recent {E(genre)} releases listed yet. Check back for future additions.</p>'
    related=[g for g in calendar.GENRES if g != genre]
    genre_nav="".join(f'<a href="../{slug(g)}/">{E(g)}</a>' for g in related)
    desc=f"{INTRO[genre]} Find {genre} radio, confirmed upcoming events and recent releases."
    switch_links="".join(f'<a href="../{slug(g)}/"'+(' aria-current="page"' if g==genre else '')+f'>{E(g)}</a>' for g in calendar.GENRES)
    switcher=f'<details class="genre-switcher"><summary>Switch genre <span aria-hidden="true">⌄</span></summary><nav class="genre-chips" aria-label="Switch genre">{switch_links}</nav></details>'
    radio_guide=""
    if genre=="Crossbreed" and not matched:
        radio_guide='<aside class="genre-radio-guide"><strong>Scheduled radio</strong><p>Kaaosradio lists crossbreed among its Saturday hardcore and breakcore programming. The station plays different genres on other days; this is not a dedicated 24/7 crossbreed stream.</p><a href="https://www.kaaosradio.fi/mainpage_ng.php" target="_blank" rel="noopener noreferrer">Official programme schedule ↗</a></aside>'
    body=f'''<main class="genre-page genre-detail" data-current-genre="{E(genre)}">{hero(root,genre,desc,True)}
<div class="genre-shell">
{switcher}
<section class="genre-section" aria-labelledby="radio-heading">
<div class="section-heading"><div><p class="eyebrow">Listen live</p><h2 id="radio-heading">{E(genre)} radio stations</h2></div><a class="section-link" href="{root}V2/#live-radio">All stations →</a></div>
<p class="genre-copy">Stations are matched by the genre named in our radio catalogue. The shared player continues when you explore another page.</p>
<div class="station-grid" id="station-list" data-station-genre="{E(genre)}">{station_fallback}</div>{radio_guide}</section>
<section class="genre-section" aria-labelledby="events-heading">
<div class="section-heading"><div><p class="eyebrow">Worldwide calendar</p><h2 id="events-heading">Upcoming {E(genre)} events</h2></div>{calendar_link}</div>
<p class="genre-copy">Confirmed events tagged {E(genre)}. Showing {min(len(upcoming),LIMIT_EVENTS)} of {len(upcoming)} upcoming events. Verify dates and tickets with the organiser.</p>
<div class="calendar-grid genre-event-grid">{event_cards}</div></section>
<section class="genre-section" aria-labelledby="releases-heading">
<div class="section-heading"><div><p class="eyebrow">Discover music</p><h2 id="releases-heading">Recent {E(genre)} releases</h2></div></div>
<p class="genre-copy">Verified metadata only • {len(recent)} released tracks and records. External links lead to the verified release listing; music is not hosted here.</p>
<div class="release-grid">{release_cards}</div>{extra_releases}</section>
<section class="genre-section genre-more" aria-labelledby="more-heading"><div class="section-heading"><h2 id="more-heading">Explore more genres</h2><a class="section-link" href="../">All genres →</a></div><nav class="genre-chips" aria-label="Other genres">{genre_nav}</nav></section>
</div></main>'''
    return page(root,f"{genre} Radio, Events & Releases | HarderBPM",desc,CANONICAL+slug(genre)+"/",body)

def output_files(events,stations,releases,countries,today):
    out={"index.html":index_page(events,stations,releases,today)}
    for genre in calendar.GENRES:
        out[slug(genre)+"/index.html"]=detail_page(genre,events,stations,releases,countries,today)
    urls=[CANONICAL]+[CANONICAL+slug(g)+"/" for g in calendar.GENRES]
    out["sitemap.xml"]='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+"".join(f"  <url><loc>{u}</loc></url>\n" for u in urls)+"</urlset>\n"
    return out

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--today",type=calendar.parse_date,default=date.today())
    parser.add_argument("--check",action="store_true")
    parser.add_argument("--output",type=Path,default=BASE)
    args=parser.parse_args()
    countries=calendar.load_countries()
    events=calendar.validate(json.loads((BASE.parent/"events"/"events.json").read_text(encoding="utf-8")),countries)
    stations=json.loads((ROOT/"stations.json").read_text(encoding="utf-8"))
    releases=release_validate(json.loads((BASE/"releases.json").read_text(encoding="utf-8")))
    out=output_files(events,stations,releases,countries,args.today)
    if not args.check:
        for rel,content in out.items():
            dest=args.output/rel;dest.parent.mkdir(parents=True,exist_ok=True);dest.write_text(content,encoding="utf-8")
    print(f"Validated {len(events)} events, {len(stations)} stations and {len(releases)} release records; rendered {len(out)-1} genre pages and sitemap"+(" (check only)" if args.check else ""))

if __name__=="__main__":
    try:main()
    except (ValueError,OSError,json.JSONDecodeError) as error:sys.exit(str(error))
