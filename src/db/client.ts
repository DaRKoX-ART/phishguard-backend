import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { CREATE_SQL } from "../schema-sql.js";

// Production DB client: standard PostgreSQL via DATABASE_URL (Neon / Render / Supabase / local)
export function makeDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  // ssl required by most managed Postgres (Neon/Render); harmless locally if sslmode set in URL
  const client = postgres(url, { max: 5 });
  const db = drizzle(client);
  return { db, client };
}

export async function ensureSchema(client: any) {
  await client.unsafe(CREATE_SQL);
}
