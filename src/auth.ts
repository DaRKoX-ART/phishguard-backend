import type { NextFunction, Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { config } from "./config.ts";
import { one } from "./db.ts";
import { HttpError } from "./http.ts";

export type Role = "admin" | "hr" | "employee";
export interface User { id: number; email: string; name: string; role: Role }

export const hashPassword = (password: string) => bcrypt.hash(password, 12);
export const checkPassword = (password: string, hash: string) => bcrypt.compare(password, hash);
export const signToken = (userId: number, authVersion = 0) => jwt.sign({ sub: String(userId), av: authVersion }, config.jwtSecret, { expiresIn: "30m" });

/** Requires a valid token and, if roles are given, one of them. The user is re-read so role changes apply at once. */
export function auth(...roles: Role[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = (req.headers.authorization ?? "").replace(/^Bearer /, "");
    let userId: number;
    let authVersion: number;
    try {
      const claims = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"], maxAge: '30m' }) as jwt.JwtPayload;
      userId = Number(claims.sub);
      // Legacy tokens remain valid only until that account's first password change.
      authVersion = claims.av ?? 0;
      if (!Number.isSafeInteger(userId) || userId <= 0 || !Number.isSafeInteger(authVersion) || authVersion < 0) throw new Error("Invalid claims");
    } catch {
      throw new HttpError(401, "Not authenticated");
    }
    const stored = await one<User & { auth_version: number }>("SELECT id, email, name, role, auth_version FROM users WHERE id = $1", [userId]);
    if (!stored || stored.auth_version !== authVersion) throw new HttpError(401, "Not authenticated");
    const { auth_version: _version, ...user } = stored;
    if (roles.length && !roles.includes(user.role)) throw new HttpError(403, "Not allowed");
    res.locals.user = user;
    next();
  };
}
