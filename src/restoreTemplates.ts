import { readFileSync } from "node:fs";
import { initDb, query } from "./db.ts";
import { cleanHtml } from "./render.ts";

/** Restore original email designs without replacing existing templates or admin edits. */
export async function restoreTemplates() {
  const templates = [
    ...JSON.parse(readFileSync(new URL("./archive-templates.json", import.meta.url), "utf8")),
  ];
  let added = 0;
  for (const t of templates) {
    const rows = await query(
      `INSERT INTO templates (scenario, language, name, difficulty, subject, sender_name, sender_email, body_html, landing_title, landing_fields, red_flags)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (scenario, language) DO NOTHING RETURNING id`,
      [t.scenario, t.language, t.name, t.difficulty, t.subject, t.sender_name, t.sender_email,
        cleanHtml(t.body_html), t.landing_title, JSON.stringify(t.landing_fields), JSON.stringify(t.red_flags)],
    );
    added += rows.length;
  }
  return added;
}

if (import.meta.main) {
  const db = await initDb();
  try {
    console.log(`Restored ${await restoreTemplates()} original templates.`);
  } finally {
    await db.close();
  }
}
