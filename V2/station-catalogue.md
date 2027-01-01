# V2 station directory: link verification

Checked: 2027-01-01, UTC+01:00. New stations were sourced from the broadcaster's official website or the station's official hosting-platform page. The catalogue links directly to the original broadcaster; HarderBPM does not proxy, record or host the audio. The listed source URLs are maintained with the station data.

`lastVerified` and `linkVerification: https-audio-head` mean the public HTTPS stream endpoint responded successfully to an HTTP HEAD request with an audio MIME type on that date (secure redirects allowed). This is a technical endpoint check, not an assertion that the stream contains audible music or continuously works. No audio was downloaded or listened to for these checks. Most new streams are MP3; Radio Record is AAC. The station picker also searches station names, genres and known country names; tags match across genre pages. Historical link checks are catalogue metadata only. V2 shows a reported-issues warning from recent visitor reports, not a technical monitor status.

Initial test results:
- 21 new stations: all HTTPS 200 with audio MIME and matching station metadata or source (20 MP3, 1 AAC).
- 6 existing stations: HTTPS 200 with audio MIME: Real Hardstyle Radio, Hardstyle FM, sunshine live – Schranz, Frenchcore Radio, Bluecore, Krach Keller.
- Hardcore Radio: HEAD 403; the current stream monitor reports online, but connection and audible playback are not verified. No official usable alternate found.
- SkellyWays Radio: HEAD 503; no confirmed alternate. Both original stations remain in the catalogue; problem reporting is available.

Candidates with unsuccessful or unverifiable links, including additional sunshine live channels, several Zeno stations and the former StarCore channel, were not added. No broadcaster logos or audio files were copied.

For maintenance, only add or update stations using supported official names/genres, stable original HTTPS links and source URLs. Do not equate 403 or policy-blocked checks with proven broadcaster outage. After changes, run `python V2/genres/build.py --today YYYY-MM-DD`, `node V2/tests/report-api.mjs`, and the synthetic radio navigation/picker tests. Keep production unchanged until release approval.

## Bumpy card artwork

The owner supplied the original 15-tile HarderBPM mascot sheet. The tiles are used as decorative station card images, not broadcaster logos. All 15 are distributed in a seeded random order over the 29 stations; `bumpyArt` is a fixed 1–15 assignment in the catalogue. Images are served locally as individual WebP assets and lazy loaded. A station added without an assigned number receives a stable name-based fallback. No stream URL or station metadata is changed by artwork assignment.
