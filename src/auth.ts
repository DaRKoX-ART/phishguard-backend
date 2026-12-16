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
export const signToken = (userId: number) => jwt.sign({ sub: String(userId) }, config.jwtSecret, { expiresIn: "8h" });

/** Requires a valid token and, if roles are given, one of them. The user is re-read so role changes apply at once. */
export function auth(...roles: Role[]) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = (req.headers.authorization ?? "").replace(/^Bearer /, "");
    let userId: number;
    try {
      userId = Number((jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] }) as jwt.JwtPayload).sub);
    } catch {
      throw new HttpError(401, "Not authenticated");
    }
    const user = await one<User>("SELECT id, email, name, role FROM users WHERE id = $1", [userId]);
    if (!user) throw new HttpError(401, "Not authenticated");
    if (roles.length && !roles.includes(user.role)) throw new HttpError(403, "Not allowed");
    res.locals.user = user;
    next();
  };
}
