#!/usr/bin/env python3
"""Build a static, English HarderBPM calendar from events.json using Python stdlib only.

Development pages always emit noindex; canonical URLs intentionally point to the
eventual /V2/events/ production paths. Do not copy to main or enable indexing
until publication has been approved. Run from any working directory.
"""
from collections import Counter, defaultdict
from datetime import date, datetime
from html import escape
import argparse
import json
from pathlib import Path
import re
import sys
import subprocess
import unicodedata
from urllib.parse import urlparse
from xml.sax.saxutils import escape as xml_escape

BASE = Path(__file__).resolve().parent
CANONICAL = "https://harderbpm.com/V2/events/"
GENRES = ("Hardstyle", "Rawstyle", "Euphoric Hardstyle", "Hardstyle Classics",
          "Hardcore", "Mainstream Hardcore", "Early Hardcore", "Millennium Hardcore",
          "Uptempo", "Frenchcore", "Terror", "Speedcore", "Industrial Hardcore",
          "Crossbreed", "Hard Dance", "Hard Techno", "Other Harder Styles")
TYPES = ("Festival", "Indoor event", "Outdoor event", "Club event")
STATUSES = ("Upcoming", "Sold Out", "Postponed", "Cancelled", "Past")
TICKET_STATUSES = ("On sale", "Sold Out", "Not on sale", "Unknown")
SLUG = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*")
COUNTRIES = {}
def load_countries(path=BASE/"countries.json"):
    countries = {}
    for continent, records in json.loads(path.read_text(encoding="utf-8")).items():
        for record in records.split("|"):
            code, name = record.split(" ", 1)
            if code in countries:
                raise ValueError(f"Duplicate country code {code}")
            countries[code] = (name, continent)
    return countries

def E(value):
    return escape(str(value if value is not None else ""), quote=True)

def parse_date(value):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError("date must be YYYY-MM-DD")
    return date.fromisoformat(value)

def safe_url(v):
    if not isinstance(v, str) or any(ord(c) < 33 for c in v):
        return False
    parsed = urlparse(v)
    return parsed.scheme in ("https", "http") and bool(parsed.hostname) and not parsed.username and not parsed.password

def normalized(text):
    return re.sub(r"[\W_]+", "", unicodedata.normalize("NFKC", text).casefold())

def validate(data, countries):
    if not isinstance(data, list):
        raise ValueError("events.json must be an array")
    ids, identities = set(), set()
    for i, record in enumerate(data):
        if not isinstance(record, dict):
            raise ValueError(f"Row {i+1}: must be an object")
        label = record.get("name", f"row {i+1}")
        try:
            for field in ("id", "name", "startDate", "country", "sourceUrl", "lastVerified"):
                if not isinstance(record.get(field), str) or not record[field].strip():
                    raise ValueError(f"{field} required")
            if not SLUG.fullmatch(record["id"]) or record["id"] in {"index","sitemap","artwork","tests"}:
                raise ValueError("id must be a unique SEO-friendly slug")
            if record["id"] in ids:
                raise ValueError("duplicate id")
            ids.add(record["id"])
            start = parse_date(record["startDate"])
            end = parse_date(record.get("endDate") or record["startDate"])
            if end < start:
                raise ValueError("endDate precedes startDate")
            parse_date(record["lastVerified"])
            if record["country"] not in countries:
                raise ValueError("country must be a supported uppercase ISO2 code")
            key = (normalized(record["name"]), record["startDate"], record["country"], normalized(record.get("city") or ""))
            if key in identities:
                raise ValueError("duplicate name/date/country/city")
            identities.add(key)
            genres = record.get("genres")
            if not isinstance(genres, list) or not genres or len(set(genres)) != len(genres) or any(x not in GENRES for x in genres):
                raise ValueError(f"genres must be a nonempty array of different allowed genres: {genres}")
            if record.get("type") and record["type"] not in TYPES:
                raise ValueError("unknown event type")
            if record.get("eventStatus") not in STATUSES:
                raise ValueError("unknown/missing eventStatus")
            if record.get("ticketStatus") and record["ticketStatus"] not in TICKET_STATUSES:
                raise ValueError("unknown ticketStatus")
            if record.get("startTime") and (not isinstance(record["startTime"], str) or not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", record["startTime"])):
                raise ValueError("startTime must be local HH:MM")
            for field in ("sourceUrl", "officialWebsite", "ticketUrl"):
                if record.get(field) and not safe_url(record[field]):
                    raise ValueError(f"{field} must be a safe HTTP(S) URL")
            extra = record.get("sourceUrls") or []
            if not isinstance(extra, list) or any(not safe_url(x) for x in extra):
                raise ValueError("sourceUrls must contain safe HTTP(S) URLs")
            for field in ("venue", "city", "description", "organizer"):
                if record.get(field) is not None and not isinstance(record[field], str):
                    raise ValueError(f"{field} must be a string or null")
            for field in ("featured","sponsored"):
                if record.get(field) is not None and not isinstance(record[field], bool):
                    raise ValueError(f"{field} must be boolean")
            line_up = record.get("lineUp") or []
            if not isinstance(line_up, list) or any(not isinstance(x,str) or not x.strip() for x in line_up):
                raise ValueError("lineUp must be an array of names")
            if record.get("artwork"):
                if not record.get("artworkPermission"):
                    raise ValueError("artwork requires explicit artworkPermission")
                art = record["artwork"]
                if not safe_url(art) and not (isinstance(art,str) and re.fullmatch(r"artwork/[a-zA-Z0-9_.-]+\.(png|jpe?g|webp|svg|avif)", art)):
                    raise ValueError("artwork must be safe URL or events/artwork file")
        except (ValueError, TypeError) as e:
            raise ValueError(f"{label}: {e}") from e
    return data

def flag(code):
    return "".join(chr(127397+ord(c)) for c in code)

def display_date(event):
    a = parse_date(event["startDate"])
    b = parse_date(event["endDate"]) if event.get("endDate") else None
    fmt = lambda d: f"{d.day} {d.strftime('%B')} {d.year}"
    if b and b != a:
        if a.year==b.year and a.month==b.month:
            return f"{a.day}–{b.day} {b.strftime('%B')} {b.year}"
        return f"{fmt(a)} – {fmt(b)}"
    return fmt(a)

def effective_status(event, today):
    if event["eventStatus"] in ("Cancelled", "Postponed"):
        return event["eventStatus"]
    if parse_date(event.get("endDate") or event["startDate"]) < today:
        return "Past"
    return event["eventStatus"]

def past(event,today):
    return event["eventStatus"] == "Past" or (event["eventStatus"] != "Postponed" and parse_date(event.get("endDate") or event["startDate"]) < today)

def location(event,countries):
    return ", ".join(filter(None,[event.get("city"),countries[event["country"]][0]]))

def external_link(url,label,css="",sponsored=False):
    if not url:return ""
    rel = "noopener noreferrer" + (" sponsored" if sponsored else "")
    return f'<a class="{E(css)}" href="{E(url)}" target="_blank" rel="{rel}">{E(label)}</a>'

def header(root, active="events"):
    return f'''
<header class="site-header"><div class="header-container">
<a class="brand" href="{root}V2/"><img src="{root}harderbpm-logo.png" alt="HarderBPM"></a>
<nav class="main-navigation" id="main-navigation" aria-label="Main navigation">
<a class="nav-link" href="{root}V2/">Home</a><a class="nav-link{" active" if active=="genres" else ""}"{" aria-current='page'" if active=="genres" else ""} href="{root}V2/genres/">Genres</a><a class="nav-link{" active" if active=="events" else ""}"{" aria-current='page'" if active=="events" else ""} href="{root}V2/events/">Events</a>
</nav><button class="mobile-menu-button" id="mobile-menu-button" type="button" aria-label="Open menu" aria-controls="main-navigation" aria-expanded="false">☰</button>
</div></header>'''

def footer(root):
    return f'''
<footer class="site-footer calendar-footer"><div class="footer-container"><p>One place. The hardest sounds.</p>
<div class="footer-links"><a href="{root}V2/">Home</a><a href="{root}V2/genres/">Genres</a><a href="{root}V2/events/">Events</a><a href="{root}V2/privacy.html">Privacy &amp; Cookies</a></div>
<p class="copyright">HarderBPM • Worldwide harder styles radio &amp; events</p></div></footer>
<div class="radio-player calendar-player" id="radio-player"><div class="player-container"><div class="player-station">
<div class="player-artwork" id="player-artwork">BPM</div><div class="player-station-info"><label class="player-label" for="radio-select">RADIO PLAYER</label>
<select id="radio-select" aria-label="Radio station" class="radio-select" data-stations="{root}stations.json" disabled><option value="">Select a station</option></select><span id="player-state" aria-live="polite">Loading stations…</span></div></div>
<div class="player-controls"><button id="player-button" class="player-play-button" type="button" disabled aria-label="Play radio">▶</button></div>
<div class="player-volume"><label for="volume-slider">Volume</label><input id="volume-slider" type="range" min="0" max="1" step=".01" value=".5"></div></div></div>
<audio id="audio-player" preload="none"></audio>
<script src="{root}V2/events/radio.js" defer></script>'''

def page(title,desc,canonical,root,body,structured=None,index=False):
    data = ""
    if structured:
        # Keep HTML-sensitive characters out of script data, preventing script injection.
        serialized = json.dumps(structured,ensure_ascii=False,separators=(",",":")).replace("<","\\u003c").replace(">","\\u003e").replace("&","\\u0026")
        data = f'<script type="application/ld+json">{serialized}</script>'
    script = f'<script src="{root}V2/events/calendar.js" defer></script>' if index else ""
    return f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>{E(title)}</title><meta name="description" content="{E(desc)}">
<link rel="canonical" href="{E(canonical)}"><link rel="icon" href="{root}favicon-32x32.png">
<link rel="stylesheet" href="{root}V2/style.css"><link rel="stylesheet" href="{root}V2/events/events.css">{data}</head>
<body>{header(root)}{body}{footer(root)}{script}<script src="{root}V2/events/maps.js" defer></script></body></html>
'''

def artwork(event,root):
    art=event.get("artwork")
    image=""
    if art:
        url=art if safe_url(art) else root+"V2/events/"+art
        image=f'<img src="{E(url)}" alt="{E(event["name"])} official artwork" loading="lazy" decoding="async" width="320" height="180">'
    return f'<div class="card-art" data-map-country="{E(event["country"])}" data-map-city="{E(event.get("city") or "")}"><b>{E(event["name"])}</b>{image}</div>'

def badges(event):
    return "".join(f'<span class="event-badge">{E(g)}</span>' for g in event["genres"])

def card(event, countries, today, root="../../", filters=True, spotlight=False):
    status=effective_status(event,today)
    name=event["name"]; url=root+"V2/events/"+event["id"]+"/"
    d = {"event-id":event["id"],"start":event["startDate"],"end":event.get("endDate") or event["startDate"],
         "name":name,"country":event["country"],"continent":countries[event["country"]][1],
         "genres":json.dumps(event["genres"],ensure_ascii=False),"type":event.get("type") or "",
         "status":event["eventStatus"],"featured":str(bool(event.get("featured"))).lower(),"sponsored":str(bool(event.get("sponsored"))).lower(),
         "search":" ".join(filter(None,[name,event.get("city"),event.get("venue")]))}
    attrs="".join(f' data-{k}="{E(v)}"' for k,v in d.items()) if filters else ""
    sponsored='<span class="sponsored-tag">Sponsored</span>' if event.get("sponsored") else ''
    ticket="" if status in ("Cancelled","Past") else external_link(event.get("ticketUrl"),"Tickets","tickets",bool(event.get("sponsored")))
    return f'''<article class="calendar-card{" featured-spotlight" if spotlight else ""}"{attrs}>{artwork(event,root)}<div class="calendar-card-content">
<h4><a href="{E(url)}">{E(name)}</a></h4>
<p><span class="symbol" aria-hidden="true">▦</span><time datetime="{E(event["startDate"])}">{E(display_date(event))}</time></p>
<p><span aria-hidden="true">{flag(event["country"])}</span> {E(location(event,countries))}</p>
<div class="event-badges">{badges(event)}</div><span class="event-status {E(status.lower().replace(" ","-"))}">{E(status)}</span>{sponsored}
<div class="card-actions"><a href="{E(url)}">Event Details →</a>{ticket}</div></div></article>'''

def options(values, default=""):
    return "".join(f'<option value="{E(v)}"{" selected" if str(v)==str(default) else ""}>{E(label)}</option>' for v,label in values)

def grouped_html(events,countries,today,root):
    groups=defaultdict(list)
    for event in events:
        groups[event["startDate"][:7]].append(event)
    chunks=[]
    for month, rows in groups.items():
        name=datetime.strptime(month,"%Y-%m").strftime("%B %Y")
        chunks.append(f'<div class="month-group"><h3>{E(name)} <span>({len(rows)})</span></h3><div class="calendar-grid">'+
                      "".join(card(x,countries,today,root) for x in rows)+"</div></div>")
    return "".join(chunks)

def featured_event(events,today):
    """The earliest still-current editorial pick, independent of filters or sort."""
    return min((e for e in events if e.get("featured") and not past(e,today)
                and e["eventStatus"] in ("Upcoming","Sold Out")),
               key=lambda e:(e["startDate"],e["name"].casefold(),e["id"]),default=None)

def index_page(events,countries,today):
    root="../../"
    years=sorted({2027}|{y for e in events for y in range(int(e["startDate"][:4]),int((e.get("endDate") or e["startDate"])[:4])+1)})
    default_year = today.year if today.year in years else next((year for year in years if year >= today.year), years[-1])
    available_countries=sorted({s["country"] for s in events},key=lambda c:countries[c][0])
    available_genres=list(GENRES)
    # Include the documented list of event types and continents; unrepresented choices correctly return no matches.
    select_rows=[
        ("genre","Genre", [("","All genres")]+[(x,x) for x in available_genres],""),
        ("country","Country",[("","All countries")]+[(x,countries[x][0]) for x in available_countries],""),
        ("continent","Continent",[("","All continents")]+[(x,x) for x in ("Europe","North America","South America","Asia","Oceania","Africa")],""),
        ("month","Month",[("","All months")]+[(str(i),date(2027,i,1).strftime("%B")) for i in range(1,13)],""),
        ("year","Year",[("","All years")]+[(str(y),str(y)) for y in years],str(default_year)),
        ("type","Event type",[("","All events")]+[(x,x) for x in TYPES],""),
        ("sort","Sort by",[("date","Date"),("name","Event name")],"date")]
    selects="".join(f'<label>{E(label)}<select id="filter-{key}" name="{key}">{options(vals,default)}</select></label>' for key,label,vals,default in select_rows)
    selected=sorted(events,key=lambda e:(e["startDate"],e["name"].casefold()))
    spotlight=featured_event(selected,today)
    groups={
        "featured":[spotlight] if spotlight else [],
        "upcoming":[e for e in selected if not past(e,today) and e is not spotlight],
        "past":[e for e in selected if past(e,today)]}
    sections="".join(f'<section class="calendar-group" id="{key}-section"{" hidden" if not rows else ""}><h2>{labels}</h2><div id="{key}-groups">{card(rows[0],countries,today,root,spotlight=True) if key=="featured" and rows else grouped_html(rows,countries,today,root)}</div></section>'
                     for key,labels,rows in [("featured","Featured Event",groups["featured"]),("upcoming","Upcoming Events",groups["upcoming"]),("past","Past Events",groups["past"])])
    description="Discover confirmed hardstyle, rawstyle, hardcore, uptempo and other harder styles events worldwide. Filter festivals and club events by genre, country, month and year."
    content=f'''<main>
<section class="calendar-hero"><div class="calendar-hero-inner"><p class="eyebrow">Harder styles events • Worldwide</p><h1>Events</h1><p>Hardstyle, hardcore, rawstyle, uptempo, frenchcore and the harder styles. One global calendar.</p></div></section>
<div class="calendar-shell"><details class="filter-disclosure" id="event-filter-disclosure"><summary class="filter-toggle"><span class="filter-toggle-icon" aria-hidden="true">☷</span><span>Filter Events</span><span id="filter-active-count" class="filter-active-count" hidden></span><span class="filter-chevron" aria-hidden="true">⌄</span></summary>
<form class="filters" id="event-filters" aria-label="Filter events"><label>Search<input type="search" id="filter-search" name="q" placeholder="Event, city or venue"></label>{selects}<button type="button" class="reset" id="reset-filters">Reset Filters ↻</button></form></details>
<div class="calendar-results"><p id="results-count" role="status">{len(events)} confirmed events</p><p>Confirmed announcements only • Updated regularly</p></div>
<div class="empty-state" id="empty-results"{" hidden" if events else ""}>No events found. Try changing your filters or check back for future announcements.</div>
{sections}<noscript><p class="calendar-disclaimer">Filters require JavaScript. All confirmed events are shown above.</p></noscript>
<p class="calendar-disclaimer">Events and ticket availability can change. Check the linked official source before booking or travelling. This is an independently maintained calendar; listed events are not endorsements. Sponsored placements, if added, will be clearly labelled.</p>
</div></main>'''
    return page(f"Harder Styles Events {default_year} | Worldwide Calendar | HarderBPM",description,CANONICAL,root,content,index=True)

def event_schema(event,countries,today):
    start=event["startDate"]+("T"+event["startTime"] if event.get("startTime") else "")
    status=event["eventStatus"]
    result={"@context":"https://schema.org","@type":"Event","name":event["name"],"startDate":start,
            "url":CANONICAL+event["id"]+"/",
            "eventStatus":"https://schema.org/"+{"Cancelled":"EventCancelled","Postponed":"EventPostponed"}.get(status,"EventScheduled"),
            "eventAttendanceMode":"https://schema.org/OfflineEventAttendanceMode"}
    if event.get("endDate"):result["endDate"]=event["endDate"]
    if event.get("city") or event.get("venue"):
        place={"@type":"Place","name":event.get("venue") or event.get("city")}
        addr={"@type":"PostalAddress","addressCountry":event["country"]}
        if event.get("city"):addr["addressLocality"]=event["city"]
        place["address"]=addr;result["location"]=place
    if event.get("description"):result["description"]=event["description"]
    if event.get("organizer"):
        result["organizer"]={"@type":"Organization","name":event["organizer"]}
        if event.get("officialWebsite"):result["organizer"]["url"]=event["officialWebsite"]
    if event.get("artwork"):
        result["image"]=[event["artwork"] if safe_url(event["artwork"]) else CANONICAL+event["artwork"]]
    if event.get("lineUp"):result["performer"]=[{"@type":"PerformingGroup","name":x} for x in event["lineUp"]]
    if event.get("ticketUrl"):
        offer={"@type":"Offer","url":event["ticketUrl"]}
        availability={"On sale":"InStock","Sold Out":"SoldOut"}.get(event.get("ticketStatus"))
        if status=="Sold Out":availability="SoldOut"
        if availability:offer["availability"]="https://schema.org/"+availability
        if status!="Cancelled" and not past(event,today):result["offers"]=offer
    return result

def related_events(event,events):
    start=parse_date(event["startDate"])
    def score(other):
        same=len(set(event["genres"])&set(other["genres"]))
        country=event["country"]==other["country"]
        gap=abs((parse_date(other["startDate"])-start).days)
        return (-(same*3+country*2),gap,other["name"].casefold())
    plausible=[x for x in events if x["id"]!=event["id"] and (set(event["genres"])&set(x["genres"]) or x["country"]==event["country"])]
    return sorted(plausible,key=score)[:3]

def detail_page(event,events,countries,today):
    root="../../../"
    status=effective_status(event,today)
    country,continent=countries[event["country"]]
    gen=", ".join(event["genres"])
    metadata=[("Date",display_date(event)),("Start time (local)",event.get("startTime")),("Venue",event.get("venue")),("City",event.get("city")),
              ("Country",flag(event["country"])+" "+country),("Continent",continent),("Event type",event.get("type")),("Organizer",event.get("organizer")),
              ("Event status",status),("Ticket status",event.get("ticketStatus")),("Last verified",event["lastVerified"])]
    details="".join(f'<dt>{E(k)}</dt><dd>{E(v or "To be announced")}</dd>' for k,v in metadata)
    desc=event.get("description") or "Further event information has not yet been confirmed. Check the official source for updates."
    links=external_link(event.get("officialWebsite"),"Official website","detail-button secondary")+(
        "" if status in ("Cancelled","Past") else external_link(event.get("ticketUrl"),"Tickets","detail-button",bool(event.get("sponsored"))))
    sources=list(dict.fromkeys([event["sourceUrl"]]+(event.get("sourceUrls") or [])))
    links+="".join(external_link(x,"Verified source"+(f" {i+1}" if len(sources)>1 else ""),"detail-button secondary") for i,x in enumerate(sources))
    lineup="<ul class=\"detail-lineup\">"+"".join("<li>"+E(p)+"</li>" for p in event["lineUp"])+"</ul>" if event.get("lineUp") else "<p>Line-up not yet confirmed.</p>"
    sponsored='<span class="sponsored-tag">Sponsored</span>' if event.get("sponsored") else ""
    related=related_events(event,events)
    related_section=f'<section class="related calendar-heading"><h2>Related Events</h2><div class="calendar-grid">'+ "".join(card(x,countries,today,root,False) for x in related)+"</div></section>" if related else ""
    genre_links=" · ".join(f'<a href="{root}V2/genres/{g.lower().replace(" ","-")}/">{E(g)}</a>' for g in event["genres"])
    body=f'''<main class="event-detail"><a class="detail-back" href="{root}V2/events/">← All events</a>
<div class="detail-art">{artwork(event,root)}</div><article class="detail-main"><div class="event-badges">{badges(event)}</div><h1>{E(event["name"])}</h1>
<span class="event-status {E(status.lower().replace(" ","-"))}">{E(status)}</span> {sponsored}
<dl class="detail-meta">{details}</dl><h2>About the event</h2><p>{E(desc)}</p><h2>Line-up</h2>{lineup}<div class="detail-links">{links}</div>
<p class="calendar-disclaimer">Explore HarderBPM radio genres: {genre_links}. Dates, ticket availability and line-ups can change; confirm with the organizer before travel.</p></article>{related_section}</main>'''
    title=f"{event['name']} {event['startDate'][:4]} – {country} | HarderBPM"
    seo_desc=f"{event['name']} • {display_date(event)} • {location(event,countries)}. {gen} event details, verified sources, line-up and ticket information on HarderBPM."
    return page(title,seo_desc,CANONICAL+event["id"]+"/",root,body,event_schema(event,countries,today))

def sitemap(events):
    urls=[(CANONICAL,max((x["lastVerified"] for x in events),default=""))]+[(CANONICAL+x["id"]+"/",x["lastVerified"]) for x in events]
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+"".join(
        f"  <url><loc>{xml_escape(url)}</loc>"+(f"<lastmod>{xml_escape(last)}</lastmod>" if last else "")+"</url>\n" for url,last in urls)+"</urlset>\n"

def output_files(events,countries,today):
    out={"index.html":index_page(events,countries,today),"sitemap.xml":sitemap(events)}
    for event in events:out[event["id"]+"/index.html"]=detail_page(event,events,countries,today)
    return out

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data",type=Path,default=BASE/"events.json")
    parser.add_argument("--output",type=Path,default=BASE)
    parser.add_argument("--today",type=parse_date,default=date.today())
    parser.add_argument("--check",action="store_true",help="Validate database and render in memory only")
    args=parser.parse_args()
    countries=load_countries()
    events=validate(json.loads(args.data.read_text(encoding="utf-8")),countries)
    out=output_files(events,countries,args.today)
    if not args.check:
        # Never delete previous URLs: keep the original ID on rescheduling/cancellation.
        for rel,content in out.items():
            dest=args.output/rel;dest.parent.mkdir(parents=True,exist_ok=True)
            dest.write_text(content,encoding="utf-8")
    if args.output.resolve()==BASE.resolve() and args.data.resolve()==(BASE/"events.json").resolve():
        genres=BASE.parent/"genres"/"build.py"
        if genres.exists():
            command=[sys.executable,str(genres),"--today",args.today.isoformat()]+(["--check"] if args.check else [])
            subprocess.run(command,check=True)
    print(f"Validated {len(events)} events; rendered {len(out)} pages/files"+(" (check only)" if args.check else ""))
    print("By month:",dict(sorted(Counter(e["startDate"][:7] for e in events).items())))
    print("By country:",dict(sorted(Counter(e["country"] for e in events).items())))
    print("By genre:", dict(sorted(Counter(g for e in events for g in e["genres"]).items())))

if __name__=="__main__":
    try:main()
    except (ValueError,OSError,json.JSONDecodeError) as error:sys.exit(str(error))
