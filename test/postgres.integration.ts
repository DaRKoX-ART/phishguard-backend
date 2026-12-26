// Dedicated CI-only PostgreSQL adapter regression; never uses DATABASE_URL from a local .env.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import type {AddressInfo} from 'node:net';

if (!process.env.TEST_POSTGRES_URL) throw new Error("Set TEST_POSTGRES_URL to a disposable PostgreSQL test service");
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = process.env.TEST_POSTGRES_URL;
const schema = `quality_${randomBytes(10).toString("hex")}`;
process.env.DATABASE_SCHEMA = schema;
const { initDb, query, transaction } = await import("../src/db.ts");
const {launch}=await import('../src/delivery.ts');
const {enqueueMail,processMailJobs}=await import('../src/mailQueue.ts');
const {setSender}=await import('../src/mailer.ts');
const {createApp}=await import('../src/app.ts');
const {signToken}=await import('../src/auth.ts');
const {config}=await import('../src/config.ts');

test("PostgreSQL transactions, edit/launch races and multi-worker mail leases", async (t) => {
  const db = await initDb();
  let server:ReturnType<ReturnType<typeof createApp>['listen']>|undefined;
  try {
    await t.test('pool transaction rollback and client release',async()=>{
    await query("CREATE TABLE transaction_probe (id INTEGER PRIMARY KEY, label TEXT NOT NULL)");
    await query("INSERT INTO transaction_probe VALUES (1,'original')");
    await assert.rejects(transaction(async (run) => {
      await run("UPDATE transaction_probe SET label='changed' WHERE id=1");
      await run("INSERT INTO transaction_probe VALUES (2,'temporary')");
      await run("INSERT INTO transaction_probe VALUES (1,'constraint failure')");
    }));
    assert.deepEqual(await query("SELECT * FROM transaction_probe ORDER BY id"), [{id:1,label:"original"}]);
    await transaction(async (run) => { await run("UPDATE transaction_probe SET label='committed' WHERE id=1"); });
    assert.equal((await query("SELECT label FROM transaction_probe WHERE id=1"))[0].label,"committed");
    });
    await query("INSERT INTO users (name,email,password_hash,role) VALUES ('CI Admin','ci@example.test','unused','admin')");
    const [template]=await query(`INSERT INTO templates (scenario,language,name,subject,sender_name,sender_email,body_html,landing_title)
      VALUES ('concurrency','en','Concurrency','Training','Training','training@example.test','<a href="{{link}}">Open</a>','Training') RETURNING id`);
    const employees=await query("INSERT INTO employees (name,email) VALUES ('One','one@example.test'),('Two','two@example.test') RETURNING id");
    async function fixture(){
      const [c]=await query("INSERT INTO campaigns (name,template_id,delivery) VALUES ('Before edit',$1,'inbox') RETURNING id",[template.id]);
      for(const e of employees)await query("INSERT INTO recipients (campaign_id,employee_id,template_id,token) VALUES ($1,$2,$3,$4)",[c.id,e.id,template.id,`original-${c.id}-${e.id}`]);return c.id;
    }
    async function waitForLock(fragment:string){
      for(let i=0;i<100;i++){
        if((await query("SELECT 1 FROM pg_stat_activity WHERE wait_event_type='Lock' AND query LIKE $1",['%'+fragment+'%'])).length)return;
        await new Promise(r=>setTimeout(r,20));
      }throw new Error('Expected competing operation to wait on the PostgreSQL row lock');
    }
    await t.test('launch waits for an editing transaction and uses its committed recipients',async()=>{
      const id=await fixture();let ready!:()=>void;let release!:()=>void;
      const locked=new Promise<void>(r=>ready=r),continueEdit=new Promise<void>(r=>release=r);
      const editing=transaction(async run=>{await run('SELECT id FROM campaigns WHERE id=$1 FOR UPDATE',[id]);ready();await continueEdit;await run("UPDATE campaigns SET name='Edited before launch' WHERE id=$1",[id]);await run("UPDATE recipients SET token='edited-'||id WHERE campaign_id=$1",[id]);});
      await locked;const launching=launch(id);
      try{await waitForLock("UPDATE campaigns SET status = 'running'");}finally{release();}
      await editing;assert.equal(await launching,true);assert.equal(await launch(id),false);
      assert.equal((await query('SELECT name,status FROM campaigns WHERE id=$1',[id]))[0].name,'Edited before launch');
      assert.ok((await query('SELECT token FROM recipients WHERE campaign_id=$1',[id])).every(r=>r.token.startsWith('edited-')));
    });
    server=createApp().listen(0);const base=`http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    await t.test('actual edit API waits for launch and rejects without replacing tokens',async()=>{
      const id=await fixture();const before=await query('SELECT id,token FROM recipients WHERE campaign_id=$1 ORDER BY id',[id]);
      let ready!:()=>void;let release!:()=>void;const locked=new Promise<void>(r=>ready=r),continueLaunch=new Promise<void>(r=>release=r);
      const launching=transaction(async run=>{await run("UPDATE campaigns SET status='running',launched_at=now() WHERE id=$1",[id]);ready();await continueLaunch;});
      await locked;const editing=fetch(base+`/campaigns/${id}`,{method:'PUT',headers:{Authorization:'Bearer '+signToken(1),'Content-Type':'application/json'},body:JSON.stringify({name:'Must not overwrite',template_id:template.id,delivery:'inbox',employee_ids:employees.map(e=>e.id)})});
      try{await waitForLock('SELECT status FROM campaigns WHERE id=$1 FOR UPDATE');}finally{release();}
      await launching;const response=await editing;assert.equal(response.status,409);await response.text();
      assert.deepEqual(await query('SELECT id,token FROM recipients WHERE campaign_id=$1 ORDER BY id',[id]),before);
    });
    await t.test('two PostgreSQL workers do not send the same durable mail job twice',async()=>{
      const id=await fixture();await query("UPDATE campaigns SET delivery='email',status='running',launched_at=now() WHERE id=$1",[id]);
      config.mailProvider='resend';config.allowedDomains=['example.test'];
      const sent:string[]=[];setSender(async mail=>{sent.push(mail.idempotencyKey!);await new Promise(r=>setTimeout(r,25));return {id:mail.idempotencyKey};});
      await enqueueMail(id);await Promise.all([processMailJobs(id),processMailJobs(id)]);
      assert.equal(sent.length,2);assert.equal(new Set(sent).size,2);
      assert.ok((await query('SELECT state,attempts FROM mail_jobs')).every(j=>j.state==='accepted' && j.attempts===1));
    });
  } finally {
    server?.close();setSender(undefined);
    // schema is generated locally above from a fixed prefix and cryptographic hex, never user input.
    await query(`DROP SCHEMA "${schema}" CASCADE`);
    await db.close();
  }
});
