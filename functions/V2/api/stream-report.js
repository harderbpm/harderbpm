import stations from '../../../stations.json';
const validStations = new Set(stations.map(station => station.name));
const validIssues = new Set(['no_sound','not_starting','poor_sound','buffering','wrong_station','other']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const reply = (status, body) => new Response(JSON.stringify(body), {status, headers: {
  'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
}});
export async function onRequest({request, env}) {
  if (request.method !== 'POST') return reply(405,{received:false});
  if (request.headers.get('Origin') !== new URL(request.url).origin) return reply(403,{received:false});
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '')) return reply(415,{received:false});
  if (!env.STREAM_REPORTS) return reply(503,{received:false});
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
    const prior=await env.STREAM_REPORTS.prepare('SELECT station, issues FROM stream_reports WHERE id=?').bind(id).first();
    if(prior) return prior.station===station && prior.issues===issues ? reply(200,{received:true}) : reply(409,{received:false});
    // Per-station cap is atomic and limits abuse without collecting visitor IP or identifiers.
    const result=await env.STREAM_REPORTS.prepare(`INSERT OR IGNORE INTO stream_reports(id,station,issues,created_at)
      SELECT ?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE (SELECT COUNT(*) FROM stream_reports WHERE station=? AND created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 hour'))<50`)
      .bind(id,station,issues,station).run();
    if(result.meta.changes===0){
      const duplicate=await env.STREAM_REPORTS.prepare('SELECT station, issues FROM stream_reports WHERE id=?').bind(id).first();
      return duplicate?.station===station && duplicate.issues===issues ? reply(200,{received:true}) : reply(429,{received:false});
    }
    return reply(201,{received:true});
  }catch{return reply(503,{received:false});}
}
