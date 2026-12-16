import { one } from "./db.ts";
import { restoreTemplates } from "./restoreTemplates.ts";

/** Seed only the user-supplied archive; preserve later admin edits and deletions. */
export async function seedTemplates(): Promise<void> {
  if (await one("SELECT 1 FROM templates LIMIT 1")) return;
  await restoreTemplates();
}
