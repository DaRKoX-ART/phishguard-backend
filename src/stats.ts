/** Aggregate columns over a recipients table aliased "r". */
export const counts = `
  COUNT(r.id)::int AS targets,
  COUNT(r.sent_at)::int AS sent,
  COUNT(r.opened_at)::int AS opened,
  COUNT(r.clicked_at)::int AS clicked,
  COUNT(r.submitted_at)::int AS submitted,
  COUNT(r.educated_at)::int AS educated,
  COUNT(r.reported_at)::int AS reported,
  COUNT(r.error)::int AS failed`;

/** 0-100. Clicking and entering data raise the score, reporting a message lowers it. */
export function riskScore(row: { sent: number; clicked: number; submitted: number; reported: number }): number {
  if (!row.sent) return 0;
  const score = (row.clicked * 50 + row.submitted * 50 - row.reported * 25) / row.sent;
  return Math.max(0, Math.min(100, Math.round(score)));
}

export const riskLevel = (score: number) => (score >= 60 ? "critical" : score >= 35 ? "high" : score >= 15 ? "medium" : "low");

/** Quotes a CSV cell and neutralises spreadsheet formulas. */
export function csvCell(value: unknown): string {
  let text = value instanceof Date ? value.toISOString() : String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}
