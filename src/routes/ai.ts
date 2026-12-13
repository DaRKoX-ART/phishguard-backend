import { Router, json } from "express";
import { rateLimit } from "express-rate-limit";
import { aiEnabled, aiRequest, aiSnapshot, runAi } from "../ai.ts";
import { auth } from "../auth.ts";
import { config } from "../config.ts";
import { query } from "../db.ts";
import { parse } from "../http.ts";

const router = Router();
router.use("/ai", auth("admin", "hr"));
router.get("/ai/status", (_req, res) => res.json({ enabled: aiEnabled(), model: config.aiModel, provider: config.aiProvider === "gemini" ? "Google Gemini" : "OpenAI", external_data: "aggregate results, selected template, conversation and optional image" }));
router.get("/ai/insights", async (_req, res) => res.json(await aiSnapshot()));
router.get("/ai/activity", async (_req, res) => res.json(await query("SELECT id,task,model,outcome,duration_ms,created_at FROM ai_activity ORDER BY id DESC LIMIT 20")));
router.post("/ai/assist", json({ limit: "5mb" }), rateLimit({
  windowMs: 60_000, limit: 10,
  keyGenerator: (_req, res) => String(res.locals.user.id),
  message: { error: "Too many AI requests. Please wait a minute." },
}), async (req, res) => {
  const body = parse(aiRequest, req.body);
  const started = Date.now();
  let outcome = "error";
  let result;
  try {
    result = await runAi(body, res.locals.user.role);
    outcome = "completed";
  } finally {
    await query("INSERT INTO ai_activity (user_id,task,model,outcome,duration_ms) VALUES ($1,$2,$3,$4,$5)",
      [res.locals.user.id, body.task, config.aiModel, outcome, Date.now() - started]);
  }
  res.json(result);
});
export default router;
