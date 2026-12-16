import { readFileSync } from "node:fs";
import { config } from "./config.ts";

export interface Db {
  query<T = any>(sql: string, params?: unknown[]): Promise<T[]>;
  close(): Promise<void>;
}

let db: Db;

/** PostgreSQL when DATABASE_URL is set, otherwise embedded PostgreSQL (PGlite) for development and tests. */
export async function initDb(dataDir: string | undefined = config.dataDir): Promise<Db> {
  const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
  if (config.databaseUrl) {
    const { default: pg } = await import("pg");
    if (!/^[a-z_][a-z0-9_]{0,62}$/.test(config.databaseSchema)) throw new Error("DATABASE_SCHEMA must be a lowercase PostgreSQL identifier");
    const pool = new pg.Pool({ connectionString: config.databaseUrl, options: `-c search_path=${config.databaseSchema}`, connectionTimeoutMillis: 15000 });
    await pool.query(`CREATE SCHEMA IF NOT EXISTS "${config.databaseSchema}"`);
    await pool.query(schema);
    db = {
      query: async (sql, params) => (await pool.query(sql, params as any[])).rows,
      close: () => pool.end(),
    };
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    const lite = new PGlite(dataDir);
    await lite.exec(schema);
    db = {
      query: async (sql, params) => (await lite.query(sql, params as any[])).rows as any,
      close: () => lite.close(),
    };
  }
  return db;
}

export const query = <T = any>(sql: string, params?: unknown[]) => db.query<T>(sql, params);
export const one = async <T = any>(sql: string, params?: unknown[]): Promise<T | undefined> =>
  (await db.query<T>(sql, params))[0];
