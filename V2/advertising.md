# HarderBPM ad inventory (development preview)

Six positions approved on 2027-01-01. The shared module at the start of `V2/app.js` is the central inventory and renderer. It renders **inert layout placeholders only** on the exact `homepage-v2.harderbpm.pages.dev` host or local development (localhost/127.0.0.1). On every other host, including production, all six slots are absent, all six normal radio cards remain visible, and there is no advertising or tracking code. There is no query-string bypass. No generated HTML needs editing, so event and genre rebuilds retain the positions.

| ID | Placement | Preview use |
|---|---|---|
| home-radio | Sixth grid slot (5 stations) on desktop; full-width after 4 stations on mobile | Responsive display rectangle; 300×250 illustration. Only on the unfiltered homepage when at least six stations exist. Show more reveals every station, excluding ad from counts. |
| home-premium | Between homepage genre directory and upcoming events | Optional direct-sponsor banner; reserved and separately controlled. Keep disabled initially when serving actual ads. |
| events-calendar | After the sixth matching upcoming event card | Responsive full-row banner; omitted when six or fewer matching upcoming events; unaffected by featured/past cards. |
| genres-directory | After six genre cards | Responsive full-row banner, preserving every category. |
| genre-detail | After upcoming genre events, before recent releases | One responsive banner; omitted on nearly empty pages. |
| event-detail | After complete event information and before related events | Responsive banner; skipped if no related events. |

All slots may later be managed through one configuration with AdSense or a direct banner **as mutually exclusive providers for each slot**. No actual provider integration is included: no Google script/client or slot IDs, external images, cookies, metrics, affiliate links, impression refresh, click handlers or paid placements. Do not copy preview labels into actual creative. Do not reuse the calendar's preview refresh behavior for live provider requests; a live provider must not be re-requested every minute on the calendar's timer.

Before enabling actual paid placements: verify publisher account/site approval and applicable consent/CMP requirements, obtain Tessa's explicit release approval, add only the approved provider, handle unfilled slots by hiding them (restore normal station count), maintain accurate privacy notice and separate clear advertising labels, avoid overlap with navigation/tickets/playing controls, and keep disabled the optional home sponsor unless deliberately activated. Never identify an editorial Featured Event or station as paid without clear disclosure. Affiliate ticket links are a separate future opt-in integration.

Do not deploy or merge into the live branch until the owner approves. Use the existing homepage-v2 preview to review this design.
