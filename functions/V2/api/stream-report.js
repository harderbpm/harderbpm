import stations from '../../../stations.json';
const validStations = new Set(stations.map(station => station.name));
const issueLabels = Object.freeze({
  no_sound:'Geen geluid', not_starting:'Stream start niet',
  poor_sound:'Slecht of vervormd geluid', buffering:'Bufferen of onderbrekingen',
  wrong_station:'Verkeerde zender of stream', other:'Ander probleem'
});
const validIssues = new Set(Object.keys(issueLabels));
const emailPattern = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;
const mailReady = env => typeof env.CF_EMAIL_ACCOUNT_ID === 'string' &&
  /^[a-f0-9]{32}$/i.test(env.CF_EMAIL_ACCOUNT_ID) &&
  typeof env.CF_EMAIL_API_TOKEN === 'string' && env.CF_EMAIL_API_TOKEN.length > 10 &&
  typeof env.REPORT_EMAIL_FROM === 'string' && emailPattern.test(env.REPORT_EMAIL_FROM) &&
  typeof env.REPORT_EMAIL_TO === 'string' && emailPattern.test(env.REPORT_EMAIL_TO);

// The recipient comes only from server configuration. No visitor-supplied address or text.
async function notifyOwner(env, report) {
  const claimed = await env.STREAM_REPORTS.prepare(`INSERT OR IGNORE INTO stream_report_notifications
    (report_id,email_status,attempted_at) VALUES (?,'sending',strftime('%Y-%m-%dT%H:%M:%fZ','now'))`)
    .bind(report.id).run();
  if (claimed.meta.changes !== 1) return; // identical/concurrent requests never send twice
  let status = 'unknown', messageId = null, diagnostic = 'format';
  try {
    const labels = JSON.parse(report.issues).map(code=>issueLabels[code]).filter(Boolean);
    const formattedTime = new Intl.DateTimeFormat('nl-NL',{
      timeZone:'Europe/Amsterdam',dateStyle:'long',timeStyle:'short'
    }).format(new Date(report.created_at));
    const text = [
      'Er is een probleem gemeld via HarderBPM.',
      '', 'Station: '+report.station, 'Probleem: '+labels.join('; '),
      'Gemeld op: '+formattedTime+' (Nederlandse tijd)',
      'UTC: '+report.created_at, 'Melding-ID: '+report.id,
      '', 'Dit is een anonieme bezoekersmelding, geen automatisch bevestigde storing.'
    ].join('\n');
    diagnostic = 'fetch';
    const response = await fetch(
      'https://api.cloudflare.com/client/v4/accounts/'+env.CF_EMAIL_ACCOUNT_ID+'/email/sending/send',
      {method:'POST',headers:{Authorization:'Bearer '+env.CF_EMAIL_API_TOKEN,'Content-Type':'application/json'},
       body:JSON.stringify({to:env.REPORT_EMAIL_TO,from:env.REPORT_EMAIL_FROM,
         subject:'[HarderBPM] Streamprobleem: '+report.station,text}),
       // Manual refuses redirects without requiring the newer Workers redirect:error flag.
       redirect:'manual',signal:AbortSignal.timeout(7000)}
    );
    diagnostic = 'http_' + response.status;
    const result=await response.json().catch(()=>null);
    const code = result?.errors?.[0]?.code;
    if (Number.isInteger(code)) diagnostic += '_code_' + code;
    const includes=values=>Array.isArray(values)&&values.some(v=>typeof v==='string'&&v.toLowerCase()===env.REPORT_EMAIL_TO.toLowerCase());
    if(response.ok && result?.success===true && result.result) {
      messageId=typeof result.result.message_id==='string'?result.result.message_id.slice(0,512):null;
      if(includes(result.result.delivered)||includes(result.result.queued))status='accepted';
      else if(includes(result.result.permanent_bounces)||includes(result.result.suppressed_recipients))status='failed';
    } else if(response.status>=400 && response.status<500 && result?.success===false)status='failed';
  }catch(error){ /* Only store safe error classes, never payloads, recipient or tokens. */
    diagnostic += '_' + (['TypeError','RangeError','TimeoutError','AbortError','Error'].includes(error?.name) ? error.name : 'OtherError');
  }
  await env.STREAM_REPORTS.prepare('UPDATE stream_report_notifications SET email_status=?, provider_message_id=?, diagnostic_code=? WHERE report_id=?')
    .bind(status,messageId,diagnostic,report.id).run();
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const reply = (status, body) => new Response(JSON.stringify(body), {status, headers: {
  'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
}});
export async function onRequest({request, env}) {
  if (request.method !== 'POST') return reply(405,{received:false});
  if (request.headers.get('Origin') !== new URL(request.url).origin) return reply(403,{received:false});
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '')) return reply(415,{received:false});
  if (!env.STREAM_REPORTS || !mailReady(env)) return reply(503,{received:false});
  try {
    let chunks=[], total=0;
    const reader=request.body?.getReader();
    if (!reader) return reply(400,{received:false});
    for (;;) {
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>1024){await reader.cancel();return reply(413,{received:false});}
      chunks.push(value);
    }
    const bytes=new Uint8Array(total);let offset=0;
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    let data;
    try{data=JSON.parse(new TextDecoder().decode(bytes));}catch{return reply(400,{received:false});}
    if (!data || typeof data !== 'object' || Object.keys(data).length !== 3 ||
        !validStations.has(data.station) || typeof data.id !== 'string' || !UUID.test(data.id) ||
        !Array.isArray(data.issues) || data.issues.length<1 || data.issues.length>6 ||
        new Set(data.issues).size!==data.issues.length || data.issues.some(issue=>!validIssues.has(issue))) return reply(400,{received:false});
    const id=data.id.toLowerCase(), station=data.station, issues=JSON.stringify([...data.issues].sort());
    const lookup=()=>env.STREAM_REPORTS.prepare('SELECT id, station, issues, created_at FROM stream_reports WHERE id=?').bind(id).first();
    const prior=await lookup();
    if(prior) {
      if(prior.station!==station || prior.issues!==issues) return reply(409,{received:false});
      try { await notifyOwner(env,prior); } catch { /* report is already durably stored */ }
      return reply(200,{received:true});
    }
    // Atomic per-station and global caps protect the owner's mailbox without collecting IPs.
    const result=await env.STREAM_REPORTS.prepare(`INSERT OR IGNORE INTO stream_reports(id,station,issues,created_at)
      SELECT ?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE (SELECT COUNT(*) FROM stream_reports WHERE station=? AND created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 hour'))<10
      AND (SELECT COUNT(*) FROM stream_reports WHERE created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 hour'))<50`)
      .bind(id,station,issues,station).run();
    const stored=await lookup();
    if(!stored)return reply(429,{received:false});
    if(stored.station!==station || stored.issues!==issues)return reply(409,{received:false});
    // A report receipt confirms storage, not inbox delivery. Email status remains privately
    // recorded in D1; a provider failure does not erase the report or misstate delivery.
    try { await notifyOwner(env,stored); } catch { /* owner can reconcile missing notification rows */ }
    return reply(result.meta.changes===1?201:200,{received:true});
  }catch{return reply(503,{received:false});}
}
