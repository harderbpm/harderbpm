import stations from '../../../stations.json';
const valid = new Set(stations.map(station => station.name));
const response = (status, body, cache='no-store') => new Response(JSON.stringify(body),{status,headers:{
  'Content-Type':'application/json; charset=utf-8','Cache-Control':cache,'X-Content-Type-Options':'nosniff'
}});
export async function onRequest({request,env}) {
  if(!['GET','POST'].includes(request.method))return response(405,{available:false});
  if(!env.STREAM_REPORTS)return response(503,{available:false});
  try {
    if(request.method==='GET'){
      const {results}=await env.STREAM_REPORTS.prepare('SELECT station FROM station_play_totals WHERE plays>=3 ORDER BY plays DESC,station ASC').all();
      return response(200,{ranked:results.map(row=>row.station).filter(name=>valid.has(name))},'public, max-age=300');
    }
    if(request.headers.get('Origin')!==new URL(request.url).origin)return response(403,{counted:false});
    if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))return response(415,{counted:false});
    const reader=request.body?.getReader();
    if(!reader)return response(400,{counted:false});
    let size=0;const chunks=[];
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>256){await reader.cancel();return response(413,{counted:false});}chunks.push(value);}
    const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    let data;try{data=JSON.parse(new TextDecoder().decode(bytes));}catch{return response(400,{counted:false});}
    if(!data||Object.keys(data).length!==1||!valid.has(data.station))return response(400,{counted:false});
    // One aggregate row per catalogue station; no visitor IDs, IPs, cookies or event history.
    // Atomic daily cap per station keeps write usage bounded on the free tier.
    const result=await env.STREAM_REPORTS.prepare(`INSERT INTO station_play_totals(station,plays,day,day_plays)
      VALUES (?,1,date('now'),1)
      ON CONFLICT(station) DO UPDATE SET plays=plays+1, day=date('now'),
      day_plays=CASE WHEN day=date('now') THEN day_plays+1 ELSE 1 END
      WHERE day<>date('now') OR day_plays<1000`).bind(data.station).run();
    return response(result.meta.changes===1?200:429,{counted:result.meta.changes===1});
  }catch{return response(503,{available:false});}
}
