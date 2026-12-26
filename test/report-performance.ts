// Synthetic disposable data only. No mail/SMS, production database or participant data.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import type {AddressInfo} from 'node:net';
process.env.NODE_ENV='test';process.env.DATABASE_URL=process.env.TEST_POSTGRES_URL ?? '';
const schema='reports_'+randomBytes(8).toString('hex');process.env.DATABASE_SCHEMA=schema;
const {initDb,query}=await import('../src/db.ts');
const {createApp}=await import('../src/app.ts');
const {signToken}=await import('../src/auth.ts');
const db=await initDb('memory://');const server=createApp().listen(0);
const base=`http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
const headers={Authorization:'Bearer '+signToken(1)};
try{
 await query("INSERT INTO users (name,email,password_hash,role) VALUES ('Benchmark','benchmark@example.test','unused','admin')");
 await query(`INSERT INTO templates (scenario,language,name,subject,sender_name,sender_email,body_html,landing_title)
   VALUES ('benchmark','en','Benchmark','Training','Training','training@example.test','<a href="{{link}}">Open</a>','Training')`);
 await query("INSERT INTO employees (name,email,department) SELECT 'Employee '||n,'employee'||n||'@example.test','Department '||n FROM generate_series(1,250) n");
 await query("INSERT INTO campaigns (name,template_id,delivery,status,launched_at) SELECT 'Campaign '||n,1,'inbox','running',now()-make_interval(days=>n) FROM generate_series(1,210) n");
 await query("INSERT INTO recipients (campaign_id,employee_id,template_id,token,sent_at,clicked_at) SELECT c.id,e.id,1,'synthetic-'||c.id||'-'||e.id,c.launched_at,CASE WHEN e.id%3=0 THEN c.launched_at END FROM campaigns c CROSS JOIN employees e");
 await query('ANALYZE recipients');
 const times:number[]=[];let jsonBytes=0;
 for(let i=0;i<5;i++){
   const start=performance.now();const response=await fetch(base+'/reports',{headers});assert.equal(response.status,200);
   const text=await response.text();const data=JSON.parse(text);times.push(performance.now()-start);jsonBytes=Buffer.byteLength(text);
   assert.equal(data.totals.sent,52_500);assert.equal(data.totals.clicked,17_430);
   assert.ok(data.campaigns.length<=200 && data.departments.length<=200 && data.risky.length<=10);
   assert.ok(data.improvement.mostImproved.length<=5 && data.improvement.worsening.length<=5);
   assert.ok(data.limits.truncated.includes('campaigns') && data.limits.truncated.includes('departments'));
 }
 const csvStart=performance.now();const csv=await fetch(base+'/reports/export.csv',{headers});assert.equal(csv.status,200);
 assert.equal(csv.headers.get('X-Report-Rows'),'52500');
 const lines=(await csv.text()).trim().split('\r\n');assert.equal(lines.length,52501);
 assert.equal(new Set(lines.slice(1)).size,52500,'keyset export contains no duplicated or missing recipient rows');
 const csvMs=performance.now()-csvStart;
 const plan=await query('EXPLAIN (ANALYZE, FORMAT JSON) SELECT id FROM recipients WHERE campaign_id=$1 ORDER BY id LIMIT 500',[1]);
 const ordered=[...times].sort((a,b)=>a-b);
 console.log(JSON.stringify({measured_at:new Date().toISOString(),database:process.env.TEST_POSTGRES_URL?'disposable PostgreSQL':'in-memory PGlite',platform:process.platform,node:process.version,
  synthetic_employees:250,synthetic_campaigns:210,synthetic_recipients:52500,runs_ms:times.map(n=>Math.round(n)),p50_ms:Math.round(ordered[2]),p95_ms:Math.round(ordered[4]),json_bytes:jsonBytes,csv_rows:52500,csv_ms:Math.round(csvMs),query_plan:plan,
  assertions:'passed',limitations:'Synthetic isolated benchmark; not a production SLA, email throughput test or proof of availability.'},null,2));
}finally{
 server.close();if(process.env.TEST_POSTGRES_URL)await query(`DROP SCHEMA "${schema}" CASCADE`);await db.close();
}
