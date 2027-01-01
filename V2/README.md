# HarderBPM V2 (development only)

This folder is the next version of the HarderBPM homepage. It builds on the original November 2026 HTML and CSS. Project: `harderbpm/harderbpm`. Development branch: `homepage-v2`.

## Files
- `index.html`: homepage with live radio, genres, event placeholders and persistent player.
- `style.css`: existing yellow/black V2 layout, responsive styles and player states.
- `app.js`: station cards, genre filter, mobile navigation, basic player and optional monitor.
- `../stations.json`: shared station data from this repository's branch; no duplicate station catalogue.
- `../privacy.html` and existing root brand assets: reused without changing their content.
- `tests/smoke.py`: local browser smoke test with simulated status and media events, no live stream audio.

- `tests/dom-smoke.cjs`: synthetic DOM test (Node.js and linkedom; no network/audio).

## Development
From the repository root, run `python3 -m http.server 8000` and open `http://localhost:8000/V2/`.
For the DOM test, install linkedom in a temporary directory, then run `NODE_PATH=/path/to/temp/node_modules node V2/tests/dom-smoke.cjs`. For visual/browser checks use `python3 V2/tests/smoke.py` with Playwright and a working Chromium.

The V2 page intentionally has no analytics tag, and keeps its noindex/nofollow setting. Noindex is not a security or access control mechanism. Events are placeholders, not actual listings.
The monitor reports its own observations; an absent or failed response remains unknown, and a manual player attempt is separate from the monitor. Playing means the browser reported playback, not independently verified audible sound.

## Safety and release
- Work only on `homepage-v2` and in `V2/` unless an explicit new instruction changes the scope.
- Do not change the root production homepage, `main`, station data, Cloudflare configuration, DNS or the separate Wat Zit Erin repository as part of this V2 work.
- No deployment to production or merge without approval. Confirm Cloudflare preview access and production branch before using a hosted test URL.
- Before a release: validate desktop/mobile UI, station playback states with mocks, real listening with authorized material if available, accessibility, privacy/cookie consent, and final event and genre content.

## Anonymous stream reports (V2)

The player (including calendar overview and detail pages) and homepage station
cards expose **Report a problem**. The modal supports multiple known issues.
Selecting a station tile starts its stream immediately; opening the picker,
changing its filters, or reporting does not start a stream. Reselecting a
currently playing station keeps it running. Only a confirmed server
response shows a receipt. No personal details, free text, IP addresses, or
cookies are stored by the report application. Hosting request logs are separate.

The same-origin Pages Function is limited to `/V2/api/stream-report` by
`_routes.json`. It validates stations from the canonical catalogue, issue keys,
UUID idempotency, origin and body length, and caps each station at 50 reports/hour.
It returns 503 until the D1 storage is ready. No public read or write credentials
are shipped to the browser. The root production player and main branch are
untouched.

### One-time preview setup (Cloudflare owner)
1. In Cloudflare, create a **D1 SQL database** named `harderbpm-stream-reports-preview`.
2. Run `V2/stream-reports-schema.sql` in that database's console.
3. In Workers & Pages → harderbpm → Settings → Bindings, **Preview** environment,
   add a D1 binding named `STREAM_REPORTS` pointing to the preview database.
   Redeploy the homepage-v2 preview. Do not configure production or change DNS.
4. Send a test report from V2 and confirm a row in the D1 console:
   `SELECT station, issues, created_at FROM stream_reports ORDER BY created_at DESC LIMIT 50;`.
   Delete test rows before release. Reports are anonymous and have unverified
   listener observations, not necessarily independently confirmed outages.
5. Before publication, create a separate production database and binding only
   after approval, verify retention (recommended 90 days), monitor abuse, and
   update the privacy notice. A periodic report summary can be added later.

## Continuous radio navigation

V2 keeps one radio controller and the actual live audio element mounted for normal internal links
between home, event overview/results, event details and privacy. The page header, main content,
footer, title and page metadata update without reloading the document. Back/forward uses browser
history and restores filters from the URL; maps and page handlers are re-mounted without starting
a new stream. Original static URLs and normal hrefs remain crawlable and usable without JS. External
links, modified clicks, browser reloads and opening a separate tab intentionally keep normal browser
behavior; a full document reload or external navigation cannot preserve a live radio connection.

The player only starts a stream after an explicit visitor action (station tile, native station
selection or Play). The shared controller exposes `HarderBPMRadio.onReady`, `getStations`,
`getSelected`, `onSelectionChange`, and `selectWithoutPlayback` for the optional local
last-station module. Page navigation never calls the latter or starts playback.

Tests: existing `V2/tests/dom-smoke.cjs`, `V2/tests/station-picker-dom.cjs`,
`V2/events/maps/test.cjs` and `V2/tests/persistent-navigation-dom.cjs` with linkedom in NODE_PATH;
the mobile/desktop `V2/tests/persistent-navigation-ui.py` requires Playwright and a browser.
All tests stub audio and avoid fetching actual radio content.
