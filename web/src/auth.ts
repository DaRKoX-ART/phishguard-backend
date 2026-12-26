import { createContext, useContext } from "react";

export type Role = "admin" | "hr" | "employee";
export interface User { id: number; name: string; email: string; role: Role }

export const AuthContext = createContext<{ user: User | null; setUser: (u: User | null) => void }>(null!);
export const useAuth = () => useContext(AuthContext);
