import express, { type Request, type Response } from "express";
import cors from "cors";
import { eq, desc } from "drizzle-orm";
import { campaigns, employees, events } from "./db/schema.js";

// db is a Drizzle instance (postgres-js in prod, PGlite in tests) — same query API.
export function createApp(db: any) {
  const app = express();
  app.use(cors()); // allow the static site (phish-guard.tech) + localhost to call the API
  app.use(express.json({ limit: "5mb" }));

  app.get("/health", (_req: Request, res: Response) => res.json({ ok: true }));

  // Normalize one incoming campaign object from the frontend
  const norm = (c: any) => ({
    id: String(c.id),
    name: c.name ?? "Untitled",
    department: c.department ?? null,
    language: c.language ?? null,
    description: c.description ?? null,
    templateId: c.templateId ?? null,
    status: c.status ?? "active",
    createdAt: c.createdAt ? new Date(c.createdAt) : new Date(),
  });

  // Save (upsert) one or many campaign reports
  async function saveCampaigns(list: any[]) {
    for (const raw of list) {
      if (!raw || raw.id == null) continue;
      const c = norm(raw);
      await db.insert(campaigns).values(c).onConflictDoUpdate({
        target: campaigns.id,
        set: {
          name: c.name, department: c.department, language: c.language,
          description: c.description, templateId: c.templateId, status: c.status,
        },
      });
      // Replace employees + events for this campaign (idempotent sync)
      await db.delete(employees).where(eq(employees.campaignId, c.id));
      const emps = Array.isArray(raw.employees) ? raw.employees : [];
      if (emps.length) {
        await db.insert(employees).values(emps.map((e: any) => ({
          id: String(e.id), campaignId: c.id, name: e.name ?? "",
          email: e.email ?? null, department: e.department ?? null,
          language: e.language ?? null, role: e.role ?? null,
        })));
      }
      await db.delete(events).where(eq(events.campaignId, c.id));
      const evs = Array.isArray(raw.events) ? raw.events : [];
      if (evs.length) {
        await db.insert(events).values(evs.map((ev: any) => ({
          campaignId: c.id, employeeId: ev.employeeId ?? null,
          type: ev.type ?? "unknown", templateId: ev.templateId ?? null,
          timestamp: ev.timestamp ? new Date(ev.timestamp) : new Date(),
        })));
      }
    }
  }

  // POST /api/campaigns — body: a campaign object OR an array of them
  app.post("/api/campaigns", async (req: Request, res: Response) => {
    try {
      const body = req.body;
      const list = Array.isArray(body) ? body : [body];
      await saveCampaigns(list);
      res.json({ ok: true, saved: list.length });
    } catch (e: any) {
      console.error("save error", e);
      res.status(500).json({ ok: false, error: String(e?.message || e) });
    }
  });

  // Append a single tracked event to a campaign report
  app.post("/api/campaigns/:id/events", async (req: Request, res: Response) => {
    try {
      const ev = req.body || {};
      await db.insert(events).values({
        campaignId: req.params.id, employeeId: ev.employeeId ?? null,
        type: ev.type ?? "unknown", templateId: ev.templateId ?? null,
        timestamp: ev.timestamp ? new Date(ev.timestamp) : new Date(),
      });
      res.json({ ok: true });
    } catch (e: any) {
      res.status(500).json({ ok: false, error: String(e?.message || e) });
    }
  });

  // GET /api/campaigns — all reports with employees + events
  app.get("/api/campaigns", async (_req: Request, res: Response) => {
    try {
      const cs = await db.select().from(campaigns).orderBy(desc(campaigns.createdAt));
      const out = [];
      for (const c of cs) {
        const emps = await db.select().from(employees).where(eq(employees.campaignId, c.id));
        const evs = await db.select().from(events).where(eq(events.campaignId, c.id));
        out.push({ ...c, employees: emps, events: evs });
      }
      res.json(out);
    } catch (e: any) {
      res.status(500).json({ ok: false, error: String(e?.message || e) });
    }
  });

  // DELETE /api/campaigns/:id — remove a campaign report (campaign + employees + events)
  app.delete("/api/campaigns/:id", async (req: Request, res: Response) => {
    try {
      const id = req.params.id;
      await db.delete(events).where(eq(events.campaignId, id));
      await db.delete(employees).where(eq(employees.campaignId, id));
      await db.delete(campaigns).where(eq(campaigns.id, id));
      res.json({ ok: true, deleted: id });
    } catch (e: any) {
      res.status(500).json({ ok: false, error: String(e?.message || e) });
    }
  });

  // GET /api/campaigns/:id — one full report
  app.get("/api/campaigns/:id", async (req: Request, res: Response) => {
    try {
      const [c] = await db.select().from(campaigns).where(eq(campaigns.id, req.params.id));
      if (!c) return res.status(404).json({ ok: false, error: "not found" });
      const emps = await db.select().from(employees).where(eq(employees.campaignId, c.id));
      const evs = await db.select().from(events).where(eq(events.campaignId, c.id));
      res.json({ ...c, employees: emps, events: evs });
    } catch (e: any) {
      res.status(500).json({ ok: false, error: String(e?.message || e) });
    }
  });

  return app;
}
