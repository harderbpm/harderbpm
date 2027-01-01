// HarderBPM: keep anonymous report rows for at most approximately 90 days.
// Daily cleanup uses an 89-day cutoff to allow for scheduling delay.
export default {
  async fetch() { return new Response('Not found', {status:404}); },
  async scheduled(controller, env, ctx) {
    const result = await env.STREAM_REPORTS.prepare("DELETE FROM stream_reports WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-89 days')").run();
    console.info('HarderBPM report retention cleanup', {deleted: result.meta.changes});
  }
};
