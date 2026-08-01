import "dotenv/config";
import { makeDb, ensureSchema } from "./db/client.js";
import { createApp } from "./app.js";

const port = Number(process.env.PORT) || 3000;

async function main() {
  const { db, client } = makeDb();
  await ensureSchema(client);          // create tables on first run (no separate migration needed)
  const app = createApp(db);
  app.listen(port, () => console.log(`PhishGuard backend listening on :${port}`));
}

main().catch((e) => {
  console.error("Fatal startup error:", e);
  process.exit(1);
});
