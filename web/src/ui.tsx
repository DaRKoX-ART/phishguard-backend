import { useCallback, useEffect, useState, type ReactNode } from "react";
import { api } from "./api";
import { useI18n, type Key } from "./i18n";

/** Loads a GET endpoint, optionally refreshing so dashboards stay live. */
export function useLoad<T = any>(path: string | null, refreshMs = 0) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!path) return;
    let current = true;
    const load = () =>
      api<T>(path).then(
        (d) => { if (current) { setData(d); setError(""); } },
        (e) => { if (current) setError(e.message); },
      );
    load();
    const timer = refreshMs ? setInterval(load, refreshMs) : undefined;
    return () => { current = false; clearInterval(timer); };
  }, [path, refreshMs, version]);
  return { data, error, reload: useCallback(() => setVersion((v) => v + 1), []) };
}

/** Runs a mutation and keeps its error and busy state. */
export function useAction() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try { await action(); return true; }
    catch (e) { setError((e as Error).message); return false; }
    finally { setBusy(false); }
  };
  return { error, busy, run };
}

export const ErrorBox = ({ error }: { error?: string }) =>
  error ? <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 p-3 text-sm text-bad">{error}</p> : null;

export function Page({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">{title}</h1>
        <div className="no-print flex flex-wrap gap-2">{actions}</div>
      </div>
      {children}
    </div>
  );
}

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block"><span className="label">{label}</span>{children}</label>
);

export const Table = ({ head, children }: { head: ReactNode[]; children: ReactNode }) => (
  <div className="card overflow-x-auto p-0">
    <table className="table"><thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table>
  </div>
);

export const Loading = ({ error }: { error?: string }) => {
  const { t } = useI18n();
  return error ? <ErrorBox error={error} /> : <p className="text-sm text-white/50">{t("loading")}</p>;
};

const STATS: Key[] = ["sent", "opened", "clicked", "submitted", "reported", "educated"];

export function Stats({ totals }: { totals: Record<string, number> }) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {STATS.map((key) => (
        <div key={key} className="card">
          <div className="text-xs text-white/50">{t(key)}</div>
          <div className="text-2xl font-semibold">{totals[key] ?? 0}</div>
          {key !== "sent" && totals.sent > 0 && <div className="text-xs text-white/40">{Math.round(((totals[key] ?? 0) / totals.sent) * 100)}%</div>}
        </div>
      ))}
    </div>
  );
}

const LEVEL = { low: "text-ok", medium: "text-gold", high: "text-bad", critical: "text-bad border-bad" } as const;
export function Risk({ risk, level }: { risk: number; level: keyof typeof LEVEL }) {
  const { t } = useI18n();
  return <span className={`badge ${LEVEL[level]}`}>{t(`level_${level}`)} · {risk}</span>;
}

/** Shows message HTML with scripts disabled. Only a deliberate click may navigate the page. */
export function MailFrame({ html, dir, interactive = false }: { html: string; dir: "ltr" | "rtl"; interactive?: boolean }) {
  const doc = `<!doctype html><html dir="${dir}"><head><base target="_top"><style>body{font-family:Arial,sans-serif;margin:16px;color:#111}</style></head><body>${html}</body></html>`;
  return (
    <iframe
      title="message"
      className="h-72 w-full rounded-lg bg-white"
      sandbox={interactive ? "allow-top-navigation-by-user-activation" : ""}
      srcDoc={doc}
    />
  );
}
