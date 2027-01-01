# Stream report retention worker

Separate scheduled Cloudflare Worker: `harderbpm-report-retention`.

- Production D1 binding: `STREAM_REPORTS` → `harderbpm-stream-reports-production`.
- Preview binding: separate preview D1, never the production database.
- Cron: `15 2 * * *` (daily at 02:15 UTC).
- The 89-day cutoff accounts for up to one day between scheduled runs. Only old anonymous reports and their notification-status records (via the foreign-key cascade) are removed. Listening totals and Gmail messages are untouched.
- HTTP requests return 404. Scheduled handler logs the count of removed records.
- This file documents the separate Worker; publishing Pages does not deploy this Worker. Do not copy production binding IDs or secrets into the repository.

The owner explicitly approved the limited retention policy on 2027-01-01. The Worker version 2b7a06ae and daily trigger were saved in the Cloudflare dashboard. A local SQLite test verified that newer reports, their notification records and play totals remain intact. The first regular scheduled execution is due 2027-01-02 at 02:15 UTC.
