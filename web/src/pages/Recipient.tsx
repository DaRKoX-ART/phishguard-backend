// What a recipient sees after following a training link. Shown in the recipient's language, not the app's.
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { dirOf, translate, type Key } from "../i18n";
import { useLoad } from "../ui";

const Shell = ({ dir, children }: { dir: "ltr" | "rtl"; children: React.ReactNode }) => (
  <div dir={dir} className="flex min-h-screen items-center justify-center bg-slate-100 p-4 text-slate-900">
    <div className="w-full max-w-md rounded-xl bg-white p-6 shadow">{children}</div>
  </div>
);

function useRecipient() {
  const { token } = useParams();
  const { data, error } = useLoad<any>(`/t/${token}`);
  const lang = data?.language ?? "en";
  return { token, data, error, dir: dirOf(lang), t: (key: Key) => translate(lang, key) };
}

export function Landing() {
  const { token, data, error, dir, t } = useRecipient();
  const navigate = useNavigate();

  // Recorded from script, so mail scanners that only fetch the page are not counted as clicks.
  useEffect(() => { api(`/t/${token}/click`, "POST").catch(() => {}); }, [token]);

  if (!data) return <Shell dir={dir}><p>{error ? t("invalidLink") : t("loading")}</p></Shell>;
  return (
    <Shell dir={dir}>
      <h1 className="mb-1 text-xl font-bold">{data.landing_title}</h1>
      <p className="mb-4 text-sm text-slate-500">{data.sender_name}</p>
      <form
        autoComplete="off"
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          // Typed values are never read or sent: only the fact that the form was submitted.
          e.currentTarget.reset();
          await api(`/t/${token}/submit`, "POST").catch(() => {});
          navigate(`/a/${token}`);
        }}
      >
        {data.landing_fields.map((label: string) => (
          <label key={label} className="block text-sm">
            {label}
            <input className="mt-1 w-full rounded border border-slate-300 px-3 py-2" required autoComplete="new-password"
              type={/pass|code|كلمة|رمز|סיסמה|קוד/i.test(label) ? "password" : "text"} />
          </label>
        ))}
        <button className="w-full cursor-pointer rounded bg-slate-900 py-2 font-medium text-white">{t("continue")}</button>
      </form>
    </Shell>
  );
}

export function Awareness() {
  const { token, data, error, dir, t } = useRecipient();
  const [done, setDone] = useState(false);
  if (!data) return <Shell dir={dir}><p>{error ? t("invalidLink") : t("loading")}</p></Shell>;
  return (
    <Shell dir={dir}>
      <h1 className="mb-2 text-xl font-bold text-amber-700">{t("wasSimulation")}</h1>
      <p className="mb-4 text-sm">{t("noData")}</p>
      <p className="mb-4 rounded bg-slate-100 p-3 text-sm">
        <strong>{data.subject}</strong><br />{data.sender_name} &lt;<bdi>{data.sender_email}</bdi>&gt;
      </p>
      <h2 className="font-semibold">{t("signsMissed")}</h2>
      <ul className="mb-4 list-disc ps-5 text-sm">{data.red_flags.map((f: string) => <li key={f}>{f}</li>)}</ul>
      <h2 className="font-semibold">{t("howToAvoid")}</h2>
      <ul className="mb-4 list-disc ps-5 text-sm">{(["tip1", "tip2", "tip3"] as const).map((k) => <li key={k}>{t(k)}</li>)}</ul>
      {done ? <p className="text-sm text-green-700">{t("thanks")}</p> : (
        <button className="w-full cursor-pointer rounded bg-green-700 py-2 font-medium text-white"
          onClick={() => api(`/t/${token}/educated`, "POST").then(() => setDone(true)).catch(() => {})}>
          {t("understood")}
        </button>
      )}
    </Shell>
  );
}
