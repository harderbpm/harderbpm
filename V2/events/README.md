# HarderBPM worldwide events calendar (V2 development)

Project `harderbpm/harderbpm`, development branch `homepage-v2` only. No changes to the production branch.

## Updating the database
1. Add/update confirmed announcements in `V2/events/events.json`. Every record must carry a verifiable source URL and verification date. Use stable IDs: never rename an ID when an event changes venue/date/status. Keep cancelled/postponed/past entries for archives; never erase their URLs.
2. Run `python3 V2/events/build.py --check` to validate and render in memory.
3. Run `python3 V2/events/build.py` to rebuild `index.html`, individual `<id>/index.html` files, and `sitemap.xml`, plus the genre directory and detail pages in `V2/genres/`. Commit source data and generated files together in one development commit. Run tests `python3 V2/events/test_build.py` and `node --check V2/events/calendar.js`, `node --check V2/events/radio.js`. Preview with `python3 -m http.server 8000`, then `http://localhost:8000/V2/events/`.

## Record schema
```json
{
  "id": "stable-event-slug-2027",
  "name": "Confirmed event name",
  "startDate": "2027-01-01",
  "endDate": null,
  "startTime": null,
  "venue": null,
  "city": null,
  "country": "NL",
  "genres": ["Hardcore"],
  "type": null,
  "description": null,
  "artwork": null,
  "artworkPermission": null,
  "lineUp": [],
  "organizer": null,
  "officialWebsite": null,
  "ticketUrl": null,
  "ticketStatus": "Unknown",
  "eventStatus": "Upcoming",
  "sourceUrl": "https://example.com/official-event-listing",
  "sourceUrls": [],
  "lastVerified": "2026-12-31",
  "featured": false,
  "sponsored": false
}
```
Illustrative schema only, not a real event. Never use example data in the live calendar. Required: id (lowercase slug), name, startDate, country (ISO2), genres, eventStatus, sourceUrl, lastVerified. Optional blanks/null values are permitted for unannounced details. Dates are local calendar dates; start time, if known, is local HH:MM; it is not guessed or converted. End date is not inferred as verified if absent; for filtering we use start date as effective end until official end date is provided.

Allowed genres: Hardstyle, Rawstyle, Euphoric Hardstyle, Hardstyle Classics, Hardcore, Mainstream Hardcore, Early Hardcore, Millennium Hardcore, Uptempo, Frenchcore, Terror, Speedcore, Industrial Hardcore, Crossbreed, Hard Dance, Hard Techno (existing HarderBPM genre), Other Harder Styles. Multi-genre entries supported. Allowed types: Festival, Indoor event, Outdoor event, Club event. Event status: Upcoming, Sold Out, Postponed, Cancelled, Past. Ticket status: On sale, Sold Out, Not on sale, Unknown. Do not equate event and ticket status. Country labels and continents come from countries.json; transcontinental countries are classified for simple single-continent filtering; refine by city in a future schema if needed.

Artwork only when expressly permitted: set artworkPermission to evidence of permission, then use an authorized URL or local artwork/name.ext. Otherwise use original CSS title illustration; generic artwork isn't an official event poster. Never fabricate or copy line-ups/descriptions. Source multiple announcements via sourceUrls. Set featured only as deliberate editorial selection candidates. Exactly one featured event is shown: the earliest still-current candidate (Upcoming or Sold Out, through its end date). The remaining candidates stay in Upcoming Events. When it ends or is cancelled/postponed, the next candidate rotates in automatically; once the queue is empty the section hides. Filters hide the spotlight if it does not match rather than promote a different event. Only use sponsored for actual paid promotion (visible label and sponsored link rel); it does not automatically replace the editorial spotlight. No sponsored listings by default. The filters are collapsed initially; the summary opens the panel and indicates the number of active filters.

## Preview and publication
- Public preview URL on this branch: https://homepage-v2.harderbpm.pages.dev/V2/events/
- The shared V2 player retains its audio node across home, calendar, event and genre detail, and privacy navigation. Playback remains user-initiated on a new document.
- Preview generates `noindex,nofollow` and production-intended canonical URLs; robots tags aren't access controls. Sitemap exists at `V2/events/sitemap.xml` for later integration; **do not submit to search engines or modify root sitemap/robots** until release approval. If V2 is moved to a different production route, change the canonical base before release and configure redirects for established URLs. Remove noindex only after approval and verify actual public canonical paths, sitemap submission, structured data and artwork rights.
- Client-side local date determines archive view on load; weekly regeneration refreshes static content. Postponed events remain visible until status is confirmed. Cancelled badges retained when archived. The calendar does not invent time zones or end times; explicit source records and user confirmation needed. Search and filters combine; query links preserve selections and canonical is unfiltered.
- Event cards use 3 columns desktop, 2 tablet and 1 mobile; original black/yellow theme and existing brand assets. Generic placeholders render safely without external artwork.

## Event map artwork

The V2 calendar now supports local black/yellow country outlines and reviewed approximate city pins. See `maps/README.md` for sources, fallback behavior, and weekly location/country updates. Run `python3 V2/events/maps/update.py --check` each time new events are added.
