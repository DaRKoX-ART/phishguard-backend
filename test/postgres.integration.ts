// Dedicated CI-only PostgreSQL adapter regression; never uses DATABASE_URL from a local .env.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";

if (!process.env.TEST_POSTGRES_URL) throw new Error("Set TEST_POSTGRES_URL to a disposable PostgreSQL test service");
process.env.NODE_ENV = "test";
process.env.DATABASE_URL = process.env.TEST_POSTGRES_URL;
const schema = `quality_${randomBytes(10).toString("hex")}`;
process.env.DATABASE_SCHEMA = schema;
const { initDb, query, transaction } = await import("../src/db.ts");

test("PostgreSQL pool transaction rolls back all mutations and releases the client", async () => {
  const db = await initDb();
  try {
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
  } finally {
    // schema is generated locally above from a fixed prefix and cryptographic hex, never user input.
    await query(`DROP SCHEMA "${schema}" CASCADE`);
    await db.close();
  }
});
