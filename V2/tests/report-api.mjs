import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
const root=new URL('../../',import.meta.url);
const stations=JSON.parse(fs.readFileSync(new URL('stations.json',root),'utf8'));
const source=fs.readFileSync(new URL('functions/V2/api/stream-report.js',root),'utf8').replace("import stations from '../../../stations.json';","const stations="+JSON.stringify(stations)+";");
const {onRequest}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const db=new DatabaseSync(':memory:');
db.exec(fs.readFileSync(new URL('V2/stream-reports-schema.sql',root),'utf8'));
const D1={prepare(sql){return{bind(...params){return {first:async()=>db.prepare(sql).get(...params),run:async()=>({meta:{changes:Number(db.prepare(sql).run(...params).changes)}})}}}}};
const url='https://homepage-v2.harderbpm.pages.dev/V2/api/stream-report';
const payload={station:'Hardcore Radio',issues:['no_sound','poor_sound'],id:randomUUID()};
const config={STREAM_REPORTS:D1,CF_EMAIL_ACCOUNT_ID:'0'.repeat(32),CF_EMAIL_API_TOKEN:'test-token-not-a-secret',REPORT_EMAIL_FROM:'reports@example.invalid',REPORT_EMAIL_TO:'owner@example.invalid'};
let mailMode='queued', mails=[];
const originalFetch=globalThis.fetch;
globalThis.fetch=async (target,options)=>{
  assert.equal(target,'https://api.cloudflare.com/client/v4/accounts/'+'0'.repeat(32)+'/email/sending/send');
  assert.equal(options.headers.Authorization,'Bearer test-token-not-a-secret');
  assert.equal(options.redirect,'manual');
  const message=JSON.parse(options.body);mails.push(message);
  assert.equal(message.to,config.REPORT_EMAIL_TO);assert.equal(message.from,config.REPORT_EMAIL_FROM);
  assert.equal(Object.keys(message).sort().join(','),'from,subject,text,to');
  if(mailMode==='timeout')throw Error('Network failed');
  if(mailMode==='rejected')return Response.json({success:false,errors:[{code:10204}]},{status:403});
  if(mailMode==='suppressed')return Response.json({success:true,result:{message_id:'test-suppressed',delivered:[],queued:[],suppressed_recipients:[message.to]}});
  return Response.json({success:true,result:{message_id:'test-message-'+mails.length,delivered:[],queued:[message.to],permanent_bounces:[],suppressed_recipients:[]}});
};
const send=(data=payload,opts={})=>onRequest({env:opts.noDb?{}:opts.noEmail?{STREAM_REPORTS:D1}:config,request:new Request(url,{method:'POST',headers:{Origin:opts.origin||new URL(url).origin,'Content-Type':'application/json'},body:JSON.stringify(data)})});
const row=id=>db.prepare('SELECT * FROM stream_report_notifications WHERE report_id=?').get(id);
try {
  assert.equal((await send(payload,{noDb:true})).status,503);
  assert.equal((await send(payload,{noEmail:true})).status,503);
  assert.equal((await send(payload,{origin:'https://other.invalid'})).status,403);
  assert.equal((await send({...payload,station:'Not a station'})).status,400);
  assert.equal((await send({...payload,issues:['fake']})).status,400);
  assert.equal((await send({...payload,issues:[]})).status,400);
  assert.equal((await send({...payload,to:'unwanted@example.invalid'})).status,400);
  assert.equal((await send({...payload,extra:'a'.repeat(2048)})).status,413);
  assert.equal(mails.length,0);
  let response=await send();assert.equal(response.status,201);assert.deepEqual(await response.json(),{received:true});
  assert.equal(mails.length,1);assert.match(mails[0].subject,/Hardcore Radio/);
  assert.match(mails[0].text,/Geen geluid/);assert.match(mails[0].text,/Slecht of vervormd geluid/);
  assert.match(mails[0].text,new RegExp(payload.id));assert.match(mails[0].text,/Nederlandse tijd/);
  assert.equal(row(payload.id).email_status,'accepted');
  assert.equal(row(payload.id).diagnostic_code,'http_200');
  assert.equal((await send()).status,200);assert.equal(mails.length,1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM stream_reports').get().n,1);
  assert.deepEqual(JSON.parse(db.prepare('SELECT issues FROM stream_reports').get().issues),['no_sound','poor_sound']);
  assert.equal((await send({...payload,issues:['buffering']})).status,409);
  const same={...payload,id:randomUUID()};await Promise.all([send(same),send(same),send(same)]);
  assert.equal(mails.length,2);
  for(const [mode,expected] of [['rejected','failed'],['timeout','unknown'],['suppressed','failed']]){
    mailMode=mode;const report={...payload,id:randomUUID()};assert.equal((await send(report)).status,201);
    assert.equal(row(report.id).email_status,expected);const count=mails.length;
    assert.equal((await send(report)).status,200);assert.equal(mails.length,count);
  }
  mailMode='queued';
  for(let i=0;i<5;i++)assert.equal((await send({...payload,id:randomUUID()})).status,201);
  assert.equal((await send({...payload,id:randomUUID()})).status,429);
  assert.equal((await send({...payload,id:randomUUID(),station:'Hardstyle FM'})).status,201);
  for(const station of stations.filter(s=>!['Hardcore Radio','Hardstyle FM'].includes(s.name)).slice(0,3)){
    for(let i=0;i<10;i++)assert.equal((await send({...payload,id:randomUUID(),station:station.name})).status,201);
  }
  for(let i=0;i<9;i++)assert.equal((await send({...payload,id:randomUUID(),station:'Hardstyle FM'})).status,201);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM stream_reports').get().n,50);
  assert.equal((await send({...payload,id:randomUUID(),station:stations.find(s=>!mails.some(mail=>mail.subject.endsWith(s.name))).name})).status,429);
  assert.equal(mails.length,50);
  console.log('PASS: durable report and fixed-recipient email payload, exactly one attempt per ID (including concurrent requests), provider rejection/unknown/suppression recorded, no false delivery claim, missing bindings, input/origin checks and abuse caps. No real email sent.');
} finally {globalThis.fetch=originalFetch;}
