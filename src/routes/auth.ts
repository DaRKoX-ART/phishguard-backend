import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { auth, checkPassword, hashPassword, signToken } from "../auth.ts";
import { one, query } from "../db.ts";
import { HttpError, idParam, parse } from "../http.ts";

const router = Router();
const password = z.string().min(10, "at least 10 characters").max(72)
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "at most 72 UTF-8 bytes");
const email = z.email().max(200).transform((v) => v.toLowerCase());
const role = z.enum(["admin", "hr", "employee"]);

const loginLimit = rateLimit({ windowMs: 15 * 60_000, limit: 10, skipSuccessfulRequests: true, message: { error: "Too many attempts, try again later" } });

router.post("/auth/login", loginLimit, async (req, res) => {
  const body = parse(z.object({ email: z.string().max(200), password: z.string().max(200) }), req.body);
  const user = await one("SELECT * FROM users WHERE email = $1", [body.email.trim().toLowerCase()]);
  if (!user || !(await checkPassword(body.password, user.password_hash))) throw new HttpError(401, "Invalid email or password");
  res.json({ token: signToken(user.id, user.auth_version), user: { id: user.id, email: user.email, name: user.name, role: user.role } });
});

router.get("/auth/me", auth(), (_req, res) => { res.json(res.locals.user); });

router.post("/auth/password", auth(), async (req, res) => {
  const body = parse(z.object({ current: z.string().max(200), next: password }), req.body);
  const user = await one("SELECT password_hash FROM users WHERE id = $1", [res.locals.user.id]);
  if (!(await checkPassword(body.current, user.password_hash))) throw new HttpError(400, "Current password is wrong");
  await query("UPDATE users SET password_hash = $2, auth_version = auth_version + 1 WHERE id = $1", [res.locals.user.id, await hashPassword(body.next)]);
  res.status(204).end();
});

router.get("/users", auth("admin"), async (_req, res) => {
  res.json(await query("SELECT id, email, name, role, created_at FROM users ORDER BY id"));
});

router.post("/users", auth("admin"), async (req, res) => {
  const body = parse(z.object({ email, name: z.string().trim().min(1).max(100), password, role }), req.body);
  const user = await one(
    "INSERT INTO users (email, name, password_hash, role) VALUES ($1,$2,$3,$4) ON CONFLICT (email) DO NOTHING RETURNING id, email, name, role",
    [body.email, body.name, await hashPassword(body.password), body.role],
  );
  if (!user) throw new HttpError(409, "A user with this email already exists");
  // Employee accounts are matched to the employee directory by email.
  if (body.role === "employee") {
    await query("INSERT INTO employees (email, name) VALUES ($1,$2) ON CONFLICT (email) DO NOTHING", [body.email, body.name]);
  }
  res.status(201).json(user);
});

router.delete("/users/:id", auth("admin"), async (req, res) => {
  const id = idParam(req);
  if (id === res.locals.user.id) throw new HttpError(400, "You cannot delete your own account");
  await query("DELETE FROM users WHERE id = $1", [id]);
  res.status(204).end();
});

export default router;
