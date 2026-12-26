import { useState } from "react";
import { api } from "../api";
import { dirOf, useI18n } from "../i18n";
import { useAuth } from "../auth";
import { ErrorBox, Field, Loading, MailFrame, Page, useAction, useLoad } from "../ui";

export default function Inbox() {
  const { t } = useI18n();
  const { user } = useAuth();
  const admin = user?.role === "admin";
  const [employee, setEmployee] = useState("");
  const [open, setOpen] = useState("");
  const employees = useLoad<any[]>(admin ? "/employees" : null);
  const { data, error, reload } = useLoad<any>(admin ? (employee ? `/inbox?employee=${employee}` : null) : "/inbox", 5000);
  const action = useAction();
  const message = data?.messages.find((m: any) => m.token === open);

  const select = (token: string) => {
    setOpen(token);
    action.run(async () => { await api(`/t/${token}/open`, "POST"); reload(); });
  };

  return (
    <Page title={t("inbox")}>
      {admin && (
        <Field label={t("chooseEmployee")}>
          <select className="input" value={employee} onChange={(e) => { setEmployee(e.target.value); setOpen(""); }}>
            <option value="" disabled>—</option>
            {employees.data?.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.email})</option>)}
          </select>
        </Field>
      )}
      <ErrorBox error={action.error} />
      {(!admin || employee) && (!data ? <Loading error={error} /> : !data.messages.length ? <p className="text-white/50">{t("noMessages")}</p> : (
        <div className="grid gap-4 lg:grid-cols-[20rem_1fr]">
          <div className="card divide-y divide-line p-0">
            {data.messages.map((m: any) => (
              <button key={m.token} onClick={() => select(m.token)} dir={dirOf(m.language)}
                className={`block w-full cursor-pointer p-3 text-start text-sm ${open === m.token ? "bg-gold/10" : ""} ${m.opened_at ? "text-white/60" : "font-semibold"}`}>
                <div>{m.sender_name}</div>
                <div className="truncate">{m.subject}</div>
                <div className="text-xs text-white/40">{new Date(m.sent_at).toLocaleString()}</div>
              </button>
            ))}
          </div>
          {message && (
            <div className="card space-y-3">
              <div dir={dirOf(message.language)}>
                <h2 className="font-semibold">{message.subject}</h2>
                <p className="text-sm text-white/50">{message.sender_name} &lt;<bdi>{message.sender_email}</bdi>&gt;</p>
              </div>
              <MailFrame interactive dir={dirOf(message.language)} html={message.html} />
              {message.reported_at ? <p className="text-sm text-ok">{t("reportThanks")}</p> : (
                <button className="btn" disabled={action.busy} onClick={() => action.run(async () => { await api(`/t/${message.token}/report`, "POST"); reload(); })}>{t("reportPhish")}</button>
              )}
            </div>
          )}
        </div>
      ))}
    </Page>
  );
}
