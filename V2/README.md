# HarderBPM V2 (development only)

This folder is the next version of the HarderBPM homepage. It builds on the original November 2026 HTML and CSS. Project: `harderbpm/harderbpm`. Development branch: `homepage-v2`.

## Files
- `index.html`: homepage with live radio, genres, event placeholders and persistent player.
- `style.css`: existing yellow/black V2 layout, responsive styles and player states.
- `app.js`: station cards, genre filter, mobile navigation, persistent player and report-driven warnings.
- `../stations.json`: shared station data from this repository's branch; no duplicate station catalogue.
- `../privacy.html` and existing root brand assets: reused without changing their content.
- `tests/smoke.py`: local browser smoke test with simulated status and media events, no live stream audio.

- `tests/dom-smoke.cjs`: synthetic DOM test (Node.js and linkedom; no network/audio).

## Development
From the repository root, run `python3 -m http.server 8000` and open `http://localhost:8000/V2/`.
For the DOM test, install linkedom in a temporary directory, then run `NODE_PATH=/path/to/temp/node_modules node V2/tests/dom-smoke.cjs`. For visual/browser checks use `python3 V2/tests/smoke.py` with Playwright and a working Chromium.

The V2 page intentionally has no analytics tag, and keeps its noindex/nofollow setting. Noindex is not a security or access control mechanism. Events are placeholders, not actual listings.
Stations are available to try by default. V2 no longer requests the automatic online/offline monitor. A warning appears only when three stored visitor reports for the same station fall within a rolling hour. This is not a verified outage. Playing means the browser reported playback, not independently verified audible sound.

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

The same-origin Pages Functions are limited to `/V2/api/stream-report` and `/V2/api/station-status` by
`_routes.json`. It validates stations from the canonical catalogue, issue keys,
UUID idempotency, origin and body length, and caps each station at 10 reports/hour
and all stations together at 50/hour to reduce mailbox abuse. It returns 503
until D1 storage AND the email configuration are available. No recipient is
accepted from a visitor; only the configured operator mailbox receives mail.
No public credentials are shipped to the browser or committed to this repo.
The root production player and main branch are untouched.

After a report is stored, the Function makes one Cloudflare Email Service REST
request with the station, all chosen issues, server timestamp in Dutch time
and report ID. The email subject starts with [HarderBPM] Streamprobleem.
The report and notification status are stored separately and retries/concurrent
requests with the same report ID cannot send duplicates. A report receipt
confirms D1 storage only; it does not claim email delivery. Provider acceptance,
failure and uncertain outcomes are recorded in the private D1 notification table.
The provider can still reject or bounce a queued message later; check Activity logs.
No automatic retries after ambiguous email responses.

### Reported issues

The read-only status endpoint aggregates stored reports directly from D1 (not email delivery), using the existing time index and a rolling one-hour window. At three or more distinct submission IDs for one station, the homepage, genre cards, station picker and current player show **Reported issues**. No normal online/offline label is shown, and playback is never blocked. Warnings clear when fewer than three recent reports remain. The three known setup-test submissions are excluded; no personal records, timestamps, IDs or email data are returned. The browser refreshes on entry, after submitting, on returning to the tab, and every five minutes while visible. No new service, scheduled stream checker, or paid feature is required. An unavailable status API does not prevent playback. Three distinct IDs need not mean three distinct people.

### One-time preview setup (Cloudflare owner)

1. Create a **D1 SQL database** named `harderbpm-stream-reports-preview`, and run
   `V2/stream-reports-schema.sql` in its console (safe to apply to an existing
   report database; it creates the separate notification table).
2. In Workers & Pages → harderbpm → Settings → Bindings, **Preview** environment,
   add a D1 binding named `STREAM_REPORTS` pointing to the preview database.
3. In Cloudflare Compute → Email Service, add and verify the owner's chosen
   destination Gmail in Destination Addresses. Sending to verified addresses
   is available on Cloudflare Workers Free. Configure an authorised sending
   domain (e.g. a separate reporting subdomain; do not alter any existing mail
   or site DNS records without owner approval). Finish domain verification.
   See [Cloudflare setup](https://developers.cloudflare.com/email-service/get-started/send-emails/)
   and [verified destinations](https://developers.cloudflare.com/email-service/configuration/destination-addresses/).
4. Create an account-scoped Cloudflare API token with only Email Sending: Edit.
   Under Workers & Pages → harderbpm → Settings → Variables and Secrets,
   **Preview** environment, configure:
   - `CF_EMAIL_ACCOUNT_ID` — the account ID
   - `CF_EMAIL_API_TOKEN` — encrypted secret; never paste it into chat, source code,
     repository files, or client-side variables
   - `REPORT_EMAIL_FROM` — authorised sender on the onboarded sending domain
   - `REPORT_EMAIL_TO` — verified owner Gmail, preferably stored as a secret
   Pages Functions use the [Cloudflare Email Sending REST API](https://developers.cloudflare.com/email-service/api/send-emails/rest-api/).
   Only deploy to preview; production bindings and DNS remain unchanged.
5. Redeploy homepage-v2. Send one marked test report from V2, confirm the
   actual email is in the designated Gmail inbox (including spam, if necessary)
   AND the D1 row shows accepted. Ensure a repeat of the same ID does not send
   again. No configuration or inbox delivery can be considered verified before
   these checks. Delete test rows before release, including email test copies
   only if the owner asks. Query the private D1 console:
   ```sql
   SELECT r.station, r.issues, r.created_at, n.email_status, n.provider_message_id
   FROM stream_reports r LEFT JOIN stream_report_notifications n ON n.report_id=r.id
   ORDER BY r.created_at DESC LIMIT 50;
   ```
   Missing/failed/unknown/stuck notifications should be reviewed against the
   Email Sending Activity log before any resend to avoid duplicates.
6. Before publication, create separate production bindings only after approval,
   verify retention (recommended 90 days; inbox copies also need a retention
   policy), monitor abuse, and finalise the privacy notice.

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

Existing report databases created before the diagnostic-code update require the one-time migration `ALTER TABLE stream_report_notifications ADD COLUMN diagnostic_code TEXT;` before deploying this version. Safe error categories and HTTP status/provider numeric codes only are retained, never tokens or error payloads.

## Six-card catalogue and anonymous popular stations

Homepage and genre stations initially show six cards (three columns on larger screens, two on mobile); Show more/less changes visibility without changing playback. Genre releases keep all verified records and expose remaining cards through native disclosure. Two station highlights are editorial Featured and the highest ranked station in the current selection; until a station has at least three eligible plays, the first card is honestly labelled Discover. The ranking is lifetime qualified starts since this counter was enabled, not unique listeners or listening hours. A start counts after 30 seconds of uninterrupted browser-reported playback with nonzero volume, at most once per station in the current page session. Only the station name is submitted; no persistent client identifier or listening history is stored. The separate read/write `/V2/api/station-popularity` endpoint shares the preview D1 binding, serves only qualifying ranked catalogue names, and increments one aggregate row per station. The atomic 1,000 per station/day cap and five-minute browser GET cache bound routine use; no paid service or third-party analytics required. Public unauthenticated counters remain approximate. Apply the `station_play_totals` table in `stream-reports-schema.sql` before deployment, including separate production binding at future approved launch.
