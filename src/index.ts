import { randomBytes } from "node:crypto";
import { createApp } from "./app.ts";
import { hashPassword } from "./auth.ts";
import { config } from "./config.ts";
import { initDb, one, query } from "./db.ts";
import { runDueCampaigns } from "./delivery.ts";
import { seedTemplates } from "./seed.ts";

await initDb();
await seedTemplates();

if (!(await one("SELECT 1 FROM users LIMIT 1"))) {
  if (config.production && (!config.adminEmail || !config.adminPassword || config.adminPassword.length < 10)) {
    throw new Error("First start in production requires ADMIN_EMAIL and ADMIN_PASSWORD (10+ chars)");
  }
  const email = config.adminEmail || "admin@phishguard.local";
  const password = config.adminPassword || randomBytes(9).toString("base64url");
  await query("INSERT INTO users (email, name, password_hash, role) VALUES ($1,'Administrator',$2,'admin')", [email, await hashPassword(password)]);
  console.log(`Created first admin: ${email}`);
  if (!config.adminPassword) console.log(`Temporary password (shown once): ${password}`);
}

createApp().listen(config.port, () => console.log(`PhishGuard API on port ${config.port}`));

const tick = () => runDueCampaigns().catch((error) => console.error("scheduler", error));
tick();
setInterval(tick, 30_000);
