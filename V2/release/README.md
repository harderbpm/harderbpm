# HarderBPM staged release workflow

- **Production**: Cloudflare Pages project harderbpm continues to use GitHub main. Do not switch production to the development branch, change DNS, or push to main until the site owner explicitly approves the particular release. A production deployment is a fixed tested commit.
- **Development**: homepage-v2 remains the ongoing independently deployed development preview. Its /V2/ entry stays noindex, with separate preview D1 and mail configuration. The weekly event maintenance task continues to target this branch.
- **Release candidate**: create a fresh branch at the tested development SHA and execute python V2/release/prepare-candidate.py. This copies V2 into the actual root homepage, preserving the existing /V2/events/, /V2/genres/, assets, and /V2/api/ URLs. Exact temporary redirects preserve older home/privacy links. It permits / in the persistent radio navigation controller and supplies a real 404, canonical root, privacy canonical, sitemap index, and blocking robots.txt. All candidate HTML remains noindex; candidate remains preview-only.

## Before the first public release

1. Confirm legal operator identity and public privacy contact with the site owner. Finalize the actual privacy notice (no preview wording) and retention: 90 days proposed; arrange deletion of report records and corresponding notification records/inbox copies, document host logging and actual rights process. No advertising or optional analytics without separate suitable consent and approval. The aggregate play counter does not use a persistent user ID or cookies.
2. Keep the existing production Pages branch main. Create a separate EU production D1 database and run V2/stream-reports-schema.sql; configure Production binding STREAM_REPORTS, separately from preview. Configure the fixed verified report sender/destination, account ID and narrowly scoped Email Sending API token as a secret in Production. Confirm free tier/no payment method or upgrade. Do not copy preview data or expose credentials.
3. On the candidate, test all main routes, 404, existing direct links, reports and fixed-recipient email in preview, persistent player across root/event/genre/privacy, six-card expansion, event filters, release links, map assets, and API responses. Synthetic test mail/counter data should never count as actual popularity or issue reports. Check indexable production canonicals and sitemap, but keep the test branch noindex.
4. Only once the site owner approves the release: create a production promotion commit from the tested candidate, set exact root/privacy redirect aliases to permanent (301), set production HTML and robots.txt to indexable (leave unique canonicals; omit inaccessible private paths from sitemap), then update main with an expected-head/non-forced update. Confirm actual custom-domain production deployment, root HTTP 200, direct page routes, actual 404, real APIs and a clearly marked report end-to-end. Use no optional tracking; the old root GA tag is not included in the replacement homepage. Never assume preview success proves production bindings. Cloudflare branch previews automatically send noindex; do not remove explicit markup while developing.
5. For future releases, generate a fresh candidate from the current development branch using this script and retain release-only changes. Merge/promotion commit parents should preserve both the current main and the approved development revision, never rewrite history. User can keep developing without changing the live version.

## Rollback

Before release record the current production commit and verified Pages deployment ID. The previously confirmed baseline is main 5e4c30cf4207f90d9c22f79e00d60186a33a8950, with its last successful production deployment (verify the deployment ID in the dashboard before promotion). If launch has a regression, roll back to the prior successful deployment in Cloudflare, then use an ordinary Git revert/promotion commit preserving history. Do not force reset main. Data remains separate and can be preserved.

Documentation:
- https://developers.cloudflare.com/pages/configuration/serving-pages/
- https://developers.cloudflare.com/pages/configuration/redirects/
- https://developers.cloudflare.com/pages/functions/bindings/
- https://developers.cloudflare.com/pages/configuration/rollbacks/

## 2027-01-01 genre release (owner approved)
This release selects the genre enhancements from development commit `c2e430373572c35d0bdac242aab674c856f8a673` without any of the advertising changes. Explicitly exclude the advertisement inventory/preview JavaScript, CSS, calendar hook, test fixtures and advertising configuration. Production keeps six visible radio cards; the separate `homepage-v2` branch retains its six advertisement mock positions. The live privacy policy, public routing, robots/sitemap and production database/email functions remain unchanged. The production root and all 17 genre pages are tested separately before publishing.
