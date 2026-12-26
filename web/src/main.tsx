import { Component, StrictMode, Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import { api, session } from "./api";
import { AuthContext, useAuth, type Role, type User } from "./auth";
import { I18nProvider, LanguageSelect, useI18n, type Key } from "./i18n";
import "./index.css";
import { CampaignDetail, CampaignForm, CampaignList } from "./pages/Campaigns";
import Inbox from "./pages/Inbox";
import { Employees, Users } from "./pages/People";
import { Awareness, Landing } from "./pages/Recipient";
import Settings from "./pages/Settings";
import { TemplateEditor, TemplateList } from "./pages/Templates";
import { ErrorBox, Field, useAction } from "./ui";

const Dashboard = lazy(() => import("./pages/Reports").then((m) => ({ default: m.Dashboard })));
const Reports = lazy(() => import("./pages/Reports").then((m) => ({ default: m.Reports })));
const Assistant = lazy(() => import("./pages/Assistant"));

class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    const lang = document.documentElement.lang;
    return <div role="alert" className="card mx-auto mt-12 max-w-lg space-y-4"><span className="text-2xl text-gold">◇</span><h1 className="text-xl font-semibold">{lang === "ar" ? "تعذّر تحميل الصفحة" : lang === "he" ? "לא ניתן לטעון את הדף" : "This page could not load"}</h1><p className="text-sm text-white/50">{lang === "ar" ? "جرّب تحديث الصفحة لتحميل أحدث نسخة." : lang === "he" ? "רעננו כדי לטעון את הגרסה העדכנית." : "Refresh to load the latest version."}</p><button className="btn-primary" onClick={() => window.location.reload()}>{lang === "ar" ? "تحديث الصفحة" : lang === "he" ? "רענון" : "Refresh page"}</button></div>;
  }
}


const NAV: { to: string; key: Key; roles: Role[] }[] = [
  { to: "/dashboard", key: "dashboard", roles: ["admin", "hr"] },
  { to: "/assistant", key: "assistant", roles: ["admin", "hr"] },
  { to: "/campaigns", key: "campaigns", roles: ["admin", "hr"] },
  { to: "/templates", key: "templates", roles: ["admin", "hr"] },
  { to: "/employees", key: "employees", roles: ["admin", "hr"] },
  { to: "/reports", key: "reports", roles: ["admin", "hr"] },
  { to: "/inbox", key: "inbox", roles: ["admin", "employee"] },
  { to: "/users", key: "users", roles: ["admin"] },
  { to: "/settings", key: "settings", roles: ["admin", "hr", "employee"] },
];

const home = (role: Role) => (role === "employee" ? "/inbox" : "/dashboard");

/** Hides pages from other roles. The server enforces the same rules on every request. */
function Private({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, setUser } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <Navigate to={home(user.role)} replace />;
  const signOut = () => { session.set(null); setUser(null); navigate("/login"); };
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <nav className="flex flex-wrap items-center gap-1 border-line bg-surface/40 p-3 backdrop-blur-sm md:w-56 md:flex-col md:items-stretch md:border-e">
        <div className="mb-1 flex items-center gap-2 px-1 py-2">
          <span className="brand-mark">P</span>
          <span className="text-lg font-bold tracking-tight text-gold">PhishGuard</span>
        </div>
        {NAV.filter((n) => n.roles.includes(user.role)).map((n) => (
          <NavLink key={n.to} to={n.to} className={({ isActive }) => `rounded-lg px-3 py-2 text-sm transition-colors ${isActive ? "bg-gold/10 font-medium text-gold shadow-[inset_2px_0_0_0_var(--color-gold)]" : "text-white/70 hover:bg-white/5"}`}>
            {n.key === "assistant" && <span className="me-2 text-gold">✦</span>}{t(n.key)}
          </NavLink>
        ))}
        <div className="flex flex-wrap items-center gap-2 md:mt-auto md:flex-col md:items-stretch">
          <LanguageSelect />
          <div className="px-1 text-xs text-white/40">{user.name} · {user.role}</div>
          <button className="btn" onClick={signOut}>{t("logout")}</button>
        </div>
      </nav>
      <main className="min-w-0 flex-1 p-4 md:p-6"><PageBoundary key={location.pathname}><Suspense fallback={<p className="p-6 text-white/50">PhishGuard…</p>}>{children}</Suspense></PageBoundary></main>
      {user.role !== "employee" && location.pathname !== "/assistant" && <NavLink to="/assistant" className="ai-dock" aria-label={t("assistant")}><span>✦</span><span>{t("assistant")}</span><span aria-hidden="true">↗</span></NavLink>}
    </div>
  );
}

function Login() {
  const { user, setUser } = useAuth();
  const { t } = useI18n();
  const { error, busy, run } = useAction();
  const [form, setForm] = useState({ email: "", password: "" });
  if (user) return <Navigate to={home(user.role)} replace />;
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden border-line p-10 lg:flex lg:border-e">
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-gold/10 via-transparent to-violet/10" />
        <div className="flex items-center gap-2">
          <span className="brand-mark">P</span>
          <span className="text-lg font-bold tracking-tight text-gold">PhishGuard</span>
        </div>
        <div className="max-w-md space-y-3">
          <h2 className="text-3xl font-bold leading-tight">{t("tagline")}</h2>
          <p className="text-sm text-white/50">{t("heroSub")}</p>
        </div>
        <p className="text-xs text-white/30">© {new Date().getFullYear()} PhishGuard</p>
      </div>
      <div className="flex items-center justify-center p-4">
        <form
          className="card w-full max-w-sm space-y-4 p-6"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const res = await api<{ token: string; user: User }>("/auth/login", "POST", form);
              session.set(res.token);
              setUser(res.user);
            });
          }}
        >
          <div className="space-y-1 lg:hidden">
            <div className="flex items-center gap-2"><span className="brand-mark">P</span><h1 className="text-2xl font-bold text-gold">PhishGuard</h1></div>
            <p className="text-sm text-white/50">{t("tagline")}</p>
          </div>
          <h2 className="hidden text-lg font-semibold lg:block">{t("signIn")}</h2>
          <ErrorBox error={error} />
          <p className="text-xs text-white/60">{t('sessionPrivacy')}</p>
          {new URLSearchParams(location.search).get("reason") === "password-changed" && <p role="status" className="text-sm text-gold">{t("passwordChangedLogin")}</p>}
          <Field label={t("email")}><input className="input" type="email" autoComplete="username" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label={t("password")}><input className="input" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
          <button className="btn-primary w-full" disabled={busy}>{t("signIn")}</button>
          <LanguageSelect />
        </form>
      </div>
    </div>
  );
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!session.get() || location.pathname.startsWith("/l/") || location.pathname.startsWith("/a/"));
  useEffect(() => {
    if (!ready) api<User>("/auth/me").then(setUser).catch(() => {}).finally(() => setReady(true));
  }, [ready]);
  if (!ready) return <p className="p-6 text-white/50">PhishGuard…</p>;
  const page = (element: ReactNode, ...roles: Role[]) => <Private roles={roles}>{element}</Private>;
  return (
    <AuthContext.Provider value={{ user, setUser }}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/l/:token" element={<Landing />} />
        <Route path="/a/:token" element={<Awareness />} />
        <Route path="/dashboard" element={page(<Dashboard />, "admin", "hr")} />
        <Route path="/assistant" element={page(<Assistant />, "admin", "hr")} />
        <Route path="/reports" element={page(<Reports />, "admin", "hr")} />
        <Route path="/campaigns" element={page(<CampaignList />, "admin", "hr")} />
        <Route path="/campaigns/new" element={page(<CampaignForm />, "admin")} />
        <Route path="/campaigns/:id" element={page(<CampaignDetail />, "admin", "hr")} />
        <Route path="/campaigns/:id/edit" element={page(<CampaignForm />, "admin")} />
        <Route path="/templates" element={page(<TemplateList />, "admin", "hr")} />
        <Route path="/templates/:id" element={page(<TemplateEditor />, "admin")} />
        <Route path="/employees" element={page(<Employees />, "admin", "hr")} />
        <Route path="/users" element={page(<Users />, "admin")} />
        <Route path="/inbox" element={page(<Inbox />, "admin", "employee")} />
        <Route path="/settings" element={page(<Settings />, "admin", "hr", "employee")} />
        <Route path="*" element={<Navigate to={user ? home(user.role) : "/login"} replace />} />
      </Routes>
    </AuthContext.Provider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <I18nProvider><BrowserRouter><App /></BrowserRouter></I18nProvider>
  </StrictMode>,
);
