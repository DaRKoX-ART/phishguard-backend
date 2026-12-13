import { useState } from "react";
import { api } from "../api";
import { parseCsv } from "../csv";
import { LANGS, useI18n } from "../i18n";
import { useAuth } from "../auth";
import { ErrorBox, Field, Loading, Page, Table, useAction, useLoad } from "../ui";

const blankEmployee = { name: "", email: "", department: "", language: "en", job_title: "", phone: "" };

export function Employees() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, error, reload } = useLoad<any[]>("/employees");
  const action = useAction();
  const [form, setForm] = useState<any>(blankEmployee);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<{ imported: number; errors: { row: number; error: string }[] }>();
  const admin = user?.role === "admin";

  const importFile = (file?: File) => file && action.run(async () => {
    setResult(await api("/employees/import", "POST", { rows: parseCsv(await file.text()) }));
    reload();
  });
  const field = (key: string, label: string, props: object = {}) => (
    <Field label={label}><input className="input" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} /></Field>
  );
  const toggleSms = (emp: any) => action.run(async () => {
    await api(`/employees/${emp.id}/sms-consent`, "POST", { consent: !emp.sms_consent });
    reload();
  });

  return (
    <Page title={t("employees")} actions={admin && (
      <label className="btn" title={t("csvHint")}>
        {t("importCsv")}
        <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
    )}>
      {admin && (
        <form className="card grid items-end gap-3 sm:grid-cols-3 lg:grid-cols-6" onSubmit={(e) => {
          e.preventDefault();
          action.run(async () => {
            await api(form.id ? `/employees/${form.id}` : "/employees", form.id ? "PUT" : "POST", form);
            setForm(blankEmployee);
            reload();
          });
        }}>
          {field("name", t("name"), { required: true })}
          {field("email", t("email"), { required: true, type: "email" })}
          {field("department", t("department"))}
          {field("job_title", t("jobTitle"))}
          {field("phone", t("phone"), { type: "tel" })}
          <Field label={t("language")}>
            <select className="input" value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })}>
              {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </Field>
          <div className="flex gap-2">
            <button className="btn-primary" disabled={action.busy}>{form.id ? t("save") : t("add")}</button>
            {form.id && <button type="button" className="btn" onClick={() => setForm(blankEmployee)}>{t("cancel")}</button>}
          </div>
        </form>
      )}
      {admin && <p className="text-xs text-white/40">{t("csvHint")}</p>}
      {result && (
        <div className="card text-sm">
          {result.imported} {t("imported")}
          {result.errors.slice(0, 10).map((e) => <div key={e.row} className="text-bad">#{e.row}: {e.error}</div>)}
        </div>
      )}
      <ErrorBox error={action.error} />
      <input className="input" placeholder={t("search")} value={search} onChange={(e) => setSearch(e.target.value)} />
      {!data ? <Loading error={error} /> : (
        <Table head={[t("name"), t("email"), t("department"), t("jobTitle"), t("language"), t("smsConsent"), ""]}>
          {data.filter((e) => `${e.name} ${e.email} ${e.department}`.toLowerCase().includes(search.toLowerCase())).map((e) => (
            <tr key={e.id}>
              <td>{e.name}</td><td>{e.email}</td><td>{e.department}</td><td>{e.job_title}</td><td>{e.language}</td>
              <td>
                {admin ? (
                  <button
                    className={`btn ${e.sms_consent ? "border-gold text-gold" : ""}`}
                    disabled={action.busy || (!e.sms_consent && !e.phone)}
                    title={!e.phone ? t("needsPhone") : t("smsConsentHint")}
                    onClick={() => toggleSms(e)}
                  >
                    {e.sms_consent ? t("smsConsentOn") : t("smsConsentOff")}
                  </button>
                ) : (
                  <span className="badge">{e.sms_consent ? t("smsConsentOn") : "—"}</span>
                )}
              </td>
              <td className="whitespace-nowrap">
                {admin && <>
                  <button className="btn me-2" onClick={() => setForm(e)}>{t("edit")}</button>
                  <button className="btn-danger" onClick={() => confirm(t("confirmDelete")) && action.run(async () => { await api(`/employees/${e.id}`, "DELETE"); reload(); })}>{t("delete")}</button>
                </>}
              </td>
            </tr>
          ))}
          {!data.length && <tr><td colSpan={7}>{t("empty")}</td></tr>}
        </Table>
      )}
    </Page>
  );
}

const blankUser = { name: "", email: "", password: "", role: "hr" };

export function Users() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, error, reload } = useLoad<any[]>("/users");
  const action = useAction();
  const [form, setForm] = useState(blankUser);
  const field = (key: keyof typeof blankUser, label: string, props: object = {}) => (
    <Field label={label}><input className="input" required value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} /></Field>
  );
  return (
    <Page title={t("users")}>
      <form className="card grid items-end gap-3 sm:grid-cols-3 lg:grid-cols-5" onSubmit={(e) => {
        e.preventDefault();
        action.run(async () => { await api("/users", "POST", form); setForm(blankUser); reload(); });
      }}>
        {field("name", t("name"))}
        {field("email", t("email"), { type: "email", autoComplete: "off" })}
        {field("password", t("newPassword"), { type: "password", minLength: 10, autoComplete: "new-password" })}
        <Field label={t("role")}>
          <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="admin">Admin</option><option value="hr">HR</option><option value="employee">Employee</option>
          </select>
        </Field>
        <button className="btn-primary" disabled={action.busy}>{t("add")}</button>
      </form>
      <ErrorBox error={action.error} />
      {!data ? <Loading error={error} /> : (
        <Table head={[t("name"), t("email"), t("role"), ""]}>
          {data.map((u) => (
            <tr key={u.id}>
              <td>{u.name}</td><td>{u.email}</td><td><span className="badge">{u.role}</span></td>
              <td>{u.id !== user?.id && <button className="btn-danger" onClick={() => confirm(t("confirmDelete")) && action.run(async () => { await api(`/users/${u.id}`, "DELETE"); reload(); })}>{t("delete")}</button>}</td>
            </tr>
          ))}
        </Table>
      )}
    </Page>
  );
}
