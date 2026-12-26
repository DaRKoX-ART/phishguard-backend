import assert from 'node:assert/strict';
import {before,after,beforeEach,test} from 'node:test';
import type {AddressInfo} from 'node:net';
import {Webhook} from 'svix';
process.env.NODE_ENV='test';process.env.DATABASE_URL='';
const {config}=await import('../src/config.ts');
const {initDb,query}=await import('../src/db.ts');
const {enqueueMail,processMailJobs}=await import('../src/mailQueue.ts');
const {setSender,setMailHttp,MailDeliveryError}=await import('../src/mailer.ts');
const {createApp}=await import('../src/app.ts');
const {signToken}=await import('../src/auth.ts');
let db:Awaited<ReturnType<typeof initDb>>;
let server:ReturnType<ReturnType<typeof createApp>['listen']>;
let base:string;
let campaign:number;
before(async()=>{
  db=await initDb('memory://');
  config.mailProvider='resend';config.resendKey='test-only';config.allowedDomains=['company.demo'];
  config.resendWebhookSecret='whsec_'+Buffer.from('test-only-webhook-secret-32-bytes!').toString('base64');
  await query("INSERT INTO users (name,email,password_hash,role) VALUES ('Admin','admin@company.demo','unused','admin')");
  server=createApp().listen(0);base=`http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
after(async()=>{setSender(undefined);setMailHttp();server.close();await db.close();});
beforeEach(async()=>{
  await query('DELETE FROM campaigns');await query('DELETE FROM mail_events');await query('DELETE FROM employees');await query('DELETE FROM templates');
  const [t]=await query(`INSERT INTO templates (scenario,language,name,subject,sender_name,sender_email,body_html,landing_title)
    VALUES ('queue','en','Queue','Hello {{name}}','Training','training@company.demo','<p>{{name}}</p><a href="{{link}}">Open</a>','Training') RETURNING id`);
  const [c]=await query("INSERT INTO campaigns (name,template_id,delivery,status,launched_at) VALUES ('Queue',$1,'email','running',now()) RETURNING id",[t.id]);campaign=c.id;
  for(let i=0;i<2;i++){
    const [e]=await query("INSERT INTO employees (name,email) VALUES ($1,$2) RETURNING id",['Original '+i,`q${i}@company.demo`]);
    await query("INSERT INTO recipients (campaign_id,employee_id,template_id,token) VALUES ($1,$2,$3,$4)",[campaign,e.id,t.id,'token-'+campaign+'-'+i]);
  }
  setSender(async()=>({id:'receipt'}));
});

test('durable queue snapshots content, deduplicates enqueue and claims jobs across workers',async()=>{
  await enqueueMail(campaign);await enqueueMail(campaign);
  await query("UPDATE employees SET name='Changed after enqueue'");
  const sent:string[]=[];
  setSender(async mail=>{sent.push(mail.idempotencyKey!);assert.match(mail.html,/Original/);assert.ok(!mail.html.includes('Changed after enqueue'));await new Promise(r=>setTimeout(r,10));return {id:mail.idempotencyKey};});
  await Promise.all([processMailJobs(campaign),processMailJobs(campaign)]);
  assert.equal(sent.length,2);assert.equal(new Set(sent).size,2);
  assert.deepEqual((await query('SELECT state,attempts FROM mail_jobs ORDER BY id')).map(j=>[j.state,j.attempts]),[['accepted',1],['accepted',1]]);
  assert.equal((await query('SELECT count(*)::int AS n FROM mail_content'))[0].n,1,'large HTML is shared once per template, not copied per employee');
  await enqueueMail(campaign);assert.equal(await processMailJobs(campaign),0);
});

test('Resend retry uses the exact same payload and key and persists the returned provider ID',async()=>{
  await enqueueMail(campaign);
  await query('DELETE FROM mail_jobs WHERE id<>(SELECT min(id) FROM mail_jobs)');
  const calls:any[]=[];
  setSender(async mail=>{calls.push({...mail});if(calls.length===1) throw new MailDeliveryError(429,'temporary rate limit',true,false);return {id:'resend-retried'};});
  assert.equal(await processMailJobs(campaign),0);
  assert.equal((await query('SELECT state FROM mail_jobs'))[0].state,'retry');
  await query("UPDATE employees SET name='New name',email='new'||id||'@company.demo'");
  await query("UPDATE mail_jobs SET next_attempt_at=now()-interval '1 second'");
  assert.equal(await processMailJobs(campaign),1);
  assert.deepEqual(calls[1],calls[0]);
  assert.equal((await query('SELECT provider_message_id FROM mail_jobs'))[0].provider_message_id,'resend-retried');
});

test('provider-accepted crash recovery reuses idempotency instead of issuing a new message',async()=>{
  await enqueueMail(campaign);await query('DELETE FROM mail_jobs WHERE id<>(SELECT min(id) FROM mail_jobs)');
  const accepted=new Map<string,string>();let networkCalls=0;
  setSender(undefined);
  setMailHttp(async (_url,init)=>{networkCalls++;const key=(init!.headers as Record<string,string>)['Idempotency-Key'];assert.ok(key);if(!accepted.has(key))accepted.set(key,'resend-one-message');return Response.json({id:accepted.get(key)});});
  const [j]=await query('SELECT * FROM mail_jobs');
  // Simulated crash after provider acceptance, before recording its receipt.
  accepted.set(j.idempotency_key,'resend-one-message');
  await query("UPDATE mail_jobs SET state='sending',attempts=1,first_attempt_at=now(),lease_until=now()-interval '1 second'");
  assert.equal(await processMailJobs(campaign),1);
  assert.equal(networkCalls,1);assert.equal(accepted.size,1);
});

test('expired deduplication windows and uncertain SMTP sends stop for review without a resend',async()=>{
  await enqueueMail(campaign);let sends=0;setSender(async()=>{sends++;});
  await query("UPDATE mail_jobs SET state='sending',attempts=1,first_attempt_at=now()-interval '25 hours',lease_until=now()-interval '1 second'");
  await processMailJobs(campaign);assert.equal(sends,0);
  assert.ok((await query('SELECT state FROM mail_jobs')).every(j=>j.state==='review'));
  await query("UPDATE mail_content SET provider='smtp'");
  await query("UPDATE mail_jobs SET state='pending',attempts=0,first_attempt_at=NULL");
  setSender(async()=>{sends++;throw new MailDeliveryError(502,'SMTP uncertain',false,true);});
  await processMailJobs(campaign);assert.equal(sends,2);
  await processMailJobs(campaign);assert.equal(sends,2);
  assert.ok((await query('SELECT state FROM mail_jobs')).every(j=>j.state==='review'));
});

test('definitive provider rejection marks failure once and never schedules a blind retry',async()=>{
  await enqueueMail(campaign);let sends=0;
  setSender(async()=>{sends++;throw new MailDeliveryError(403,'Provider rejected configured sender',false,false);});
  await processMailJobs(campaign);assert.equal(sends,2);
  assert.ok((await query('SELECT state FROM mail_jobs')).every(j=>j.state==='failed'));
  assert.ok((await query('SELECT error FROM recipients')).every(r=>r.error==='Provider rejected configured sender'));
  await enqueueMail(campaign);await processMailJobs(campaign);assert.equal(sends,2);
});

test('exhausted ambiguous retries and overdue retry jobs require review',async()=>{
  await enqueueMail(campaign);let sends=0;
  await query("UPDATE mail_jobs SET attempts=4,first_attempt_at=now()");
  setSender(async()=>{sends++;throw new MailDeliveryError(502,'Acceptance unknown',true,true);});
  await processMailJobs(campaign);assert.equal(sends,2);
  assert.ok((await query('SELECT state,attempts FROM mail_jobs')).every(j=>j.state==='review'&&j.attempts===5));
  await query("UPDATE mail_jobs SET state='retry',attempts=1,first_attempt_at=now()-interval '25 hours'");
  await processMailJobs(campaign);assert.equal(sends,2);
  assert.ok((await query('SELECT state FROM mail_jobs')).every(j=>j.state==='review'));
});

test('a late click or bounce cancels queued awareness reminders before sending',async()=>{
  await enqueueMail(campaign);await processMailJobs(campaign);
  await enqueueMail(campaign,{en:{subject:'Awareness',body:link=>`<a href="${link}">Training</a>`}});
  const recipients=await query('SELECT id FROM recipients ORDER BY id');
  await query('UPDATE recipients SET clicked_at=now() WHERE id=$1',[recipients[0].id]);
  await query("UPDATE mail_jobs SET provider_status='bounced' WHERE recipient_id=$1 AND kind='campaign'",[recipients[1].id]);
  let sends=0;setSender(async()=>{sends++;});await processMailJobs(campaign,'reminder');assert.equal(sends,0);
  assert.ok((await query("SELECT state FROM mail_jobs WHERE kind='reminder'")).every(j=>j.state==='cancelled'));
});

async function hook(type:string,messageId:string,id:string,occurredAt:string,valid=true,ageSeconds=0){
  const payload=JSON.stringify({type,created_at:occurredAt,data:{email_id:messageId,to:['not-stored@company.demo'],subject:'not retained'}});
  const date=new Date(Date.now()-ageSeconds*1000);
  return fetch(base+'/webhooks/resend',{method:'POST',headers:{'Content-Type':'application/json','svix-id':id,'svix-timestamp':String(Math.floor(date.getTime()/1000)),'svix-signature':valid?new Webhook(config.resendWebhookSecret).sign(id,date,payload):'v1,invalid'},body:payload});
}
test('signed raw webhooks reject forgeries and stale requests and deduplicate out-of-order events',async()=>{
  await enqueueMail(campaign);setSender(async mail=>({id:mail.idempotencyKey}));await processMailJobs(campaign);
  const [j]=await query('SELECT * FROM mail_jobs ORDER BY id');const now=new Date().toISOString();
  assert.equal((await hook('email.delivered',j.provider_message_id,'forged',now,false)).status,400);
  assert.equal((await hook('email.delivered',j.provider_message_id,'stale',now,true,600)).status,400);
  assert.equal((await hook('email.delivered',j.provider_message_id,'valid',now)).status,200);
  assert.equal((await hook('email.delivered',j.provider_message_id,'valid',now)).status,200);
  assert.equal((await query('SELECT count(*)::int AS n FROM mail_events'))[0].n,1);
  await hook('email.delivery_delayed',j.provider_message_id,'older',new Date(Date.now()-60000).toISOString());
  assert.equal((await query('SELECT provider_status FROM mail_jobs WHERE id=$1',[j.id]))[0].provider_status,'delivered');
  await hook('email.bounced',j.provider_message_id,'bounce',new Date(Date.now()+1000).toISOString());
  assert.equal((await query('SELECT provider_status FROM mail_jobs WHERE id=$1',[j.id]))[0].provider_status,'bounced');
  const eventRows=JSON.stringify(await query('SELECT * FROM mail_events'));assert.ok(!eventRows.includes('not-stored'));assert.ok(!eventRows.includes('not retained'));
});

test('a webhook arriving before receipt persistence is reconciled when the worker commits',async()=>{
  await enqueueMail(campaign);
  setSender(async mail=>{const id='early-'+mail.idempotencyKey;assert.equal((await hook('email.delivered',id,id,new Date().toISOString())).status,200);return {id};});
  await processMailJobs(campaign);
  assert.ok((await query('SELECT provider_status FROM mail_jobs')).every(j=>j.provider_status==='delivered'));
  const denied=await fetch(base+'/operations/mail-queue');assert.equal(denied.status,401);
  const allowed=await fetch(base+'/operations/mail-queue',{headers:{Authorization:'Bearer '+signToken(1)}});assert.equal(allowed.status,200);
  const body=JSON.stringify(await allowed.json());assert.ok(!body.includes('token-'));assert.ok(!body.includes(config.resendWebhookSecret));
});
