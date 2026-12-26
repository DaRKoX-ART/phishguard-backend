import assert from "node:assert/strict";
import { test } from "node:test";

process.env.DATABASE_URL = "";
process.env.NODE_ENV = "test";
const { initDb, query, transaction } = await import("../src/db.ts");

test("failed recipient replacement rolls back the campaign and preserves its original tokens", async () => {
  const db = await initDb("memory://");
  try {
    const [employee] = await query("INSERT INTO employees(name,email) VALUES ('Synthetic','synthetic@example.test') RETURNING id");
    const [template] = await query(`INSERT INTO templates(scenario,language,name,subject,sender_name,sender_email,body_html,landing_title)
      VALUES ('atomic-test','en','Synthetic','Test','Training','training@example.test','{{link}}','Training') RETURNING id`);
    const [campaign] = await query("INSERT INTO campaigns(name,template_id,delivery) VALUES ('Original',$1,'inbox') RETURNING id", [template.id]);
    await query("INSERT INTO recipients(campaign_id,employee_id,template_id,token) VALUES ($1,$2,$3,'original-token')", [campaign.id,employee.id,template.id]);
    await assert.rejects(transaction(async (run) => {
      await run("UPDATE campaigns SET name='Changed' WHERE id=$1", [campaign.id]);
      await run("DELETE FROM recipients WHERE campaign_id=$1", [campaign.id]);
      await run("INSERT INTO recipients(campaign_id,employee_id,template_id,token) VALUES ($1,$2,$3,'replacement-token')", [campaign.id,employee.id,template.id]);
      await run("INSERT INTO recipients(campaign_id,employee_id,template_id,token) VALUES ($1,$2,$3,'duplicate-employee')", [campaign.id,employee.id,template.id]);
    }));
    assert.equal((await query("SELECT name FROM campaigns WHERE id=$1", [campaign.id]))[0].name, "Original");
    assert.deepEqual((await query("SELECT token FROM recipients WHERE campaign_id=$1", [campaign.id])).map(r=>r.token), ["original-token"]);
    await transaction(async (run) => { await run("UPDATE campaigns SET name='Committed' WHERE id=$1", [campaign.id]); });
    assert.equal((await query("SELECT name FROM campaigns WHERE id=$1", [campaign.id]))[0].name, "Committed");
  } finally { await db.close(); }
});
