import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { api, download } from "../api";
import { dirOf, useI18n } from "../i18n";
import { useAuth } from "../auth";
import { ErrorBox, Field, Loading, MailFrame, Page, Stats, Table, useAction, useLoad } from "../ui";

export function CampaignList() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, error } = useLoad<any[]>("/campaigns", 10_000);
  return (
    <Page title={t("campaigns")} actions={user?.role === "admin" && <Link className="btn-primary" to="/campaigns/new">{t("newCampaign")}</Link>}>
      {!data ? <Loading error={error} /> : (
        <Table head={[t("campaignName"), t("template"), t("status"), t("targets"), t("clicked"), t("submitted")]}>
          {data.map((c) => (
            <tr key={c.id}>
              <td><Link className="text-gold hover:underline" to={`/campaigns/${c.id}`}>{c.name}</Link></td>
              <td>{c.template_name}</td>
              <td><span className="badge">{t(`status_${c.status}` as any)}</span></td>
              <td>{c.targets}</td><td>{c.clicked}</td><td>{c.submitted}</td>
            </tr>
          ))}
          {!data.length && <tr><td colSpan={6}>{t("empty")}</td></tr>}
        </Table>
      )}
    </Page>
  );
}

/** datetime-local needs local time without a zone. */
const toLocalInput = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function CampaignForm() {
  const location = useLocation();
  const { id } = useParams();
  const { t } = useI18n();
  const navigate = useNavigate();
  const templates = useLoad<any[]>("/templates");
  const employees = useLoad<any[]>("/employees");
  const server = useLoad<any>("/config");
  const existing = useLoad<any>(id ? `/campaigns/${id}` : null);
  const { error, busy, run } = useAction();
  const [form, setForm] = useState({ name: "", description: "", template_id: 0, delivery: "inbox", scheduled_at: "" });
  const [chosen, setChosen] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState("");
  const [preview, setPreview] = useState<{ html: string; language: "en" | "ar" | "he"; subject: string } | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [previewEmployee, setPreviewEmployee] = useState(0);
  useEffect(() => {
    const employeeId = chosen.has(previewEmployee) ? previewEmployee : [...chosen][0];
    if (!form.template_id || !employeeId) { setPreview(null); setPreviewError(""); return; }
    let current = true;
    setPreview(null); setPreviewError("");
    api(`/templates/${form.template_id}/preview`, "POST", { employee_id: employeeId })
      .then((data) => { if (current) setPreview(data); })
      .catch((e) => { if (current) setPreviewError(e.message); });
    return () => { current = false; };
  }, [form.template_id, chosen, previewEmployee]);

  useEffect(() => {
    const draft = (location.state as any)?.aiDraft;
    if (id || !draft || !employees.data || !templates.data) return;
    if (!templates.data.some((t) => t.id === draft.template_id)) return;
    setForm((f) => ({ ...f, name: draft.name, description: draft.description, template_id: draft.template_id }));
    setChosen(new Set(employees.data.filter((e) => !draft.department || e.department === draft.department).map((e) => e.id)));
  }, [location.state, employees.data, templates.data, id]);

  useEffect(() => {
    const c = existing.data;
    if (!c) return;
    setForm({ name: c.name, description: c.description, template_id: c.template_id, delivery: c.delivery, scheduled_at: toLocalInput(c.scheduled_at) });
    setChosen(new Set(c.recipients.map((r: any) => r.employee_id)));
  }, [existing.data]);

  if (!templates.data || !employees.data || (id && !existing.data)) return <Loading error={templates.error || employees.error || existing.error} />;

  const template = templates.data.find((x) => x.id === form.template_id);
  const departments = [...new Set(employees.data.map((e) => e.department))];
  const shown = employees.data.filter((e) => `${e.name} ${e.email} ${e.department}`.toLowerCase().includes(search.toLowerCase()));
  const toggle = (ids: number[], on: boolean) => {
    const next = new Set(chosen);
    ids.forEach((i) => (on ? next.add(i) : next.delete(i)));
    setChosen(next);
  };

  return (
    <Page title={id ? t("edit") : t("newCampaign")}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const body = { ...form, scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null, employee_ids: [...chosen] };
            const saved = await api(id ? `/campaigns/${id}` : "/campaigns", id ? "PUT" : "POST", body);
            navigate(`/campaigns/${saved.id}`);
          });
        }}
      >
        <div className="card grid gap-3 md:grid-cols-2">
          <Field label={t("campaignName")}><input className="input" required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label={t("description")}><input className="input" maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <Field label={t("template")}>
            <select className="input" required value={form.template_id || ""} onChange={(e) => setForm({ ...form, template_id: Number(e.target.value) })}>
              <option value="" disabled>—</option>
              {templates.data.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.language})</option>)}
            </select>
          </Field>
          <Field label={t("delivery")}>
            <select className="input" value={form.delivery} onChange={(e) => setForm({ ...form, delivery: e.target.value })}>
              <option value="inbox">{t("delivery_inbox")}</option>
              <option value="email" disabled={!server.data?.emailEnabled}>{t("delivery_email")}</option>
            </select>
          </Field>
          <Field label={t("schedule")}><input type="datetime-local" className="input" value={form.scheduled_at} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} /></Field>
        </div>

        {template && <div className="card space-y-3"><div className="flex flex-wrap items-center justify-between gap-2"><span className="label">{t("preview")}</span><select className="input w-auto" aria-label={t("recipients")} value={chosen.has(previewEmployee) ? previewEmployee : [...chosen][0] ?? 0} onChange={(e) => setPreviewEmployee(Number(e.target.value))}><option value={0} disabled>—</option>{employees.data.filter((e) => chosen.has(e.id)).map((e) => <option key={e.id} value={e.id}>{e.name} · {e.email}</option>)}</select></div>{preview && <p className="text-sm text-white/60">{preview.subject}</p>}<ErrorBox error={previewError} /><MailFrame dir={dirOf(preview?.language ?? template.language)} html={preview?.html ?? template.body_html} /></div>}

        <div className="card space-y-3">
          <h2 className="text-sm font-medium">{t("recipients")} · {chosen.size} {t("selected")}</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => toggle(employees.data!.map((e) => e.id), chosen.size < employees.data!.length)}>{t("all")}</button>
            {departments.map((d) => {
              const ids = employees.data!.filter((e) => e.department === d).map((e) => e.id);
              const on = ids.every((i) => chosen.has(i));
              return <button type="button" key={d} className={`btn ${on ? "border-gold text-gold" : ""}`} onClick={() => toggle(ids, !on)}>{d}</button>;
            })}
          </div>
          <input className="input" placeholder={t("search")} value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="max-h-64 overflow-y-auto">
            {shown.map((e) => (
              <label key={e.id} className="flex gap-2 py-1 text-sm">
                <input type="checkbox" checked={chosen.has(e.id)} onChange={(ev) => toggle([e.id], ev.target.checked)} />
                <span>{e.name}</span><span className="text-white/40">{e.email} · {e.department} · {e.language}</span>
              </label>
            ))}
            {!employees.data.length && <Link className="text-sm text-gold" to="/employees">{t("importCsv")}</Link>}
          </div>
        </div>

        <ErrorBox error={error} />
        <button className="btn-primary" disabled={busy || !chosen.size}>{t("save")}</button>
      </form>
    </Page>
  );
}

export function CampaignDetail() {
  const { id } = useParams();
  const { t } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: c, error, reload } = useLoad<any>(`/campaigns/${id}`, 5000);
  const action = useAction();
  const [copied, setCopied] = useState(0);
  if (!c) return <Loading error={error} />;

  const admin = user?.role === "admin";
  const notStarted = c.status === "draft" || c.status === "scheduled";
  const post = (what: string) => action.run(async () => { await api(`/campaigns/${c.id}/${what}`, "POST"); reload(); });
  const copy = async (recipient: any) => {
    await navigator.clipboard.writeText(`${location.origin}/l/${recipient.token}`);
    setCopied(recipient.id);
  };
  const time = (value?: string) => (value ? new Date(value).toLocaleString() : "—");

  return (
    <Page
      title={c.name}
      actions={<>
        <Link className="btn text-violet" to="/assistant" state={{ task: "analyse", campaignId: c.id }}>✦ AI</Link>
        {admin && notStarted && <button className="btn-primary" disabled={action.busy} onClick={() => post("launch")}>{t("launch")}</button>}
        {admin && notStarted && <Link className="btn" to={`/campaigns/${c.id}/edit`}>{t("edit")}</Link>}
        {admin && c.status === "running" && <button className="btn" disabled={action.busy} onClick={() => post("complete")}>{t("complete")}</button>}
        <button className="btn" onClick={() => action.run(() => download(`/reports/export.csv?campaign=${c.id}`, `campaign-${c.id}.csv`))}>{t("exportCsv")}</button>
        {admin && <button className="btn-danger" onClick={() => confirm(t("confirmDelete")) && action.run(async () => { await api(`/campaigns/${c.id}`, "DELETE"); navigate("/campaigns"); })}>{t("delete")}</button>}
      </>}
    >
      <div className="flex flex-wrap gap-2 text-sm text-white/60">
        <span className="badge">{t(`status_${c.status}` as any)}</span>
        <span>{c.template_name}</span>
        <span>· {t(`delivery_${c.delivery}` as any)}</span>
        {c.scheduled_at && c.status === "scheduled" && <span>· {time(c.scheduled_at)}</span>}
        {c.failed > 0 && <span className="text-bad">· {t("failed")}: {c.failed}</span>}
      </div>
      {c.description && <p className="text-sm">{c.description}</p>}
      <ErrorBox error={action.error} />
      <Stats totals={c} />
      <Table head={[t("name"), t("department"), t("sent"), t("opened"), t("clicked"), t("submitted"), t("reported"), ""]}>
        {c.recipients.map((r: any) => (
          <tr key={r.id}>
            <td>{r.name}<div className="text-xs text-white/40">{r.email}</div></td>
            <td>{r.department}</td>
              <td className={r.error ? "text-bad" : ""} title={r.error ?? r.delivery_note ?? ""}>{r.error ? t("failed") : time(r.sent_at)}{r.delivery_state && <div className="mt-1 text-xs text-white/60">{t(`mailState_${r.provider_status ?? r.delivery_state}` as any)}</div>}</td>
            <td>{time(r.opened_at)}</td><td>{time(r.clicked_at)}</td><td>{time(r.submitted_at)}</td><td>{time(r.reported_at)}</td>
            <td>{r.token && c.status === "running" && <button className="btn" onClick={() => copy(r)}>{copied === r.id ? t("copied") : t("copyLink")}</button>}</td>
          </tr>
        ))}
      </Table>
    </Page>
  );
}
