import stations from '../../../stations.json';
const validStations = new Set(stations.map(station => station.name));
// Three synthetic setup submissions, never count them as real visitor reports.
const setupTests = [
  '54ae94b9-059d-42eb-9de6-de5a0c3d15ea',
  'f28a969a-0ba6-4cd3-9f07-ad6569bcf7de',
  'f4e51978-bb68-4439-bf2c-fdf1d60b99b1'
];
const reply = (status, body) => new Response(JSON.stringify(body), {status, headers:{
  'Content-Type':'application/json; charset=utf-8',
  'Cache-Control':status===200?'public, max-age=30':'no-store',
  'X-Content-Type-Options':'nosniff'
}});
export async function onRequest({request,env}) {
  if(request.method!=='GET')return reply(405,{available:false});
  if(!env.STREAM_REPORTS)return reply(503,{available:false});
  try {
    // At most 50 submissions/hour are accepted by the existing report API.
    // The existing time index restricts reads to the rolling window.
    const {results}=await env.STREAM_REPORTS.prepare(`SELECT station
      FROM stream_reports WHERE created_at > strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 hour')
      AND created_at <= strftime('%Y-%m-%dT%H:%M:%fZ','now')
      AND id NOT IN (?,?,?) GROUP BY station HAVING COUNT(*) >= 3`)
      .bind(...setupTests).all();
    // Only public catalogue names and an aggregate warning are exposed.
    return reply(200,{reportedIssues:results.map(row=>row.station).filter(name=>validStations.has(name))});
  }catch{return reply(503,{available:false});}
}
