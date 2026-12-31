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
