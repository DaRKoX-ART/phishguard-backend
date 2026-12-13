import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { dirOf, LANGS, useI18n } from "../i18n";
import { useAuth } from "../auth";
import { ErrorBox, Field, Loading, MailFrame, Page, Table, useAction, useLoad } from "../ui";

export function TemplateList() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, error } = useLoad<any[]>("/templates");
  const [language, setLanguage] = useState("");
  const admin = user?.role === "admin";
  const navigate = useNavigate();
  return (
    <Page title={t("templates")} actions={<>
      <select className="input w-auto" value={language} onChange={(e) => setLanguage(e.target.value)}>
        <option value="">{t("all")}</option>
        {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
      </select>
      {admin && <Link className="btn-primary" to="/templates/new">{t("newTemplate")}</Link>}
    </>}>
      {!data ? <Loading error={error} /> : (
        <Table head={[t("name"), t("subject"), t("language"), t("difficulty")]}>
          {data.filter((x) => !language || x.language === language).map((x) => (
            <tr key={x.id}>
              <td>{admin ? <Link className="text-gold hover:underline" to={`/templates/${x.id}`}>{x.name}</Link> : x.name}<button className="ms-3 text-xs text-violet hover:text-gold" onClick={() => navigate("/assistant", { state: { task: "review", templateId: x.id } })} aria-label={`AI: ${x.name}`}>✦ AI</button></td>
              <td dir={dirOf(x.language)}>{x.subject}</td><td>{x.language}</td><td><span className="badge">{x.difficulty}</span></td>
            </tr>
          ))}
        </Table>
      )}
    </Page>
  );
}

const blank = {
  scenario: "", language: "en", name: "", difficulty: "medium", subject: "", sender_name: "", sender_email: "",
  body_html: '<p>Hello {{name}},</p><p>…</p><p><a href="{{link}}">Open</a></p>',
  landing_title: "", landing_fields: "Work email\nPassword", red_flags: "", sms_text: "",
};
const lines = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean);

const TOOLS: [string, string, string?][] = [
  ["B", "bold"], ["I", "italic"], ["U", "underline"], ["H", "formatBlock", "h2"], ["¶", "formatBlock", "p"], ["•", "insertUnorderedList"],
];

/** Minimal visual editor. The server sanitises the HTML again when it is saved. */
function Editor({ value, onChange, dir }: { value: string; onChange: (html: string) => void; dir: "ltr" | "rtl" }) {
  const { t } = useI18n();
  const [source, setSource] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Parsed in an inert document so event handlers in pasted source never run.
    const doc = new DOMParser().parseFromString(value, "text/html");
    doc.querySelectorAll("script,iframe,object,embed,style,link,meta").forEach((n) => n.remove());
    doc.querySelectorAll("*").forEach((n) => [...n.attributes].forEach((a) => {
      if (a.name.startsWith("on") || a.value.trim().toLowerCase().startsWith("javascript:")) n.removeAttribute(a.name);
    }));
    if (!source && ref.current && document.activeElement !== ref.current) ref.current.innerHTML = doc.body.innerHTML;
  }, [value, source]);

  const changed = () => onChange(ref.current!.innerHTML.replace(/%7B%7Blink%7D%7D/gi, "{{link}}"));
  const command = (name: string, argument?: string) => {
    ref.current!.focus();
    document.execCommand(name, false, argument);
    changed();
  };

  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-1">
        {!source && TOOLS.map(([label, name, argument]) => (
          <button type="button" key={label} className="btn" onMouseDown={(e) => e.preventDefault()} onClick={() => command(name, argument)}>{label}</button>
        ))}
        {!source && <button type="button" className="btn" onMouseDown={(e) => e.preventDefault()} onClick={() => command("insertHTML", `<a href="{{link}}">${t("insertLink")}</a>`)}>{t("insertLink")}</button>}
        <button type="button" className="btn ms-auto" onClick={() => setSource(!source)}>{source ? t("visual") : "HTML"}</button>
      </div>
      {source ? (
        <textarea className="input h-56 font-mono" dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <div ref={ref} dir={dir} contentEditable suppressContentEditableWarning onInput={changed}
          className="min-h-56 rounded-lg border border-line bg-white p-3 text-black [&_a]:text-blue-700 [&_a]:underline [&_h2]:text-xl [&_h2]:font-bold [&_ul]:list-disc [&_ul]:ps-6" />
      )}
    </div>
  );
}

export function TemplateEditor() {
  const { id } = useParams();
  const isNew = id === "new";
  const { t } = useI18n();
  const navigate = useNavigate();
  const { data, error: loadError } = useLoad<any[]>("/templates");
  const { error, busy, run } = useAction();
  const [form, setForm] = useState<typeof blank | null>(isNew ? blank : null);

  useEffect(() => {
    const found = data?.find((x) => x.id === Number(id));
    if (found) setForm({ ...found, landing_fields: found.landing_fields.join("\n"), red_flags: found.red_flags.join("\n"), sms_text: found.sms_text ?? "" });
  }, [data, id]);

  if (!form) return <Loading error={loadError} />;
  const set = (key: keyof typeof blank, value: string) => setForm({ ...form, [key]: value });
  const input = (key: keyof typeof blank, label: string, props: object = {}) => (
    <Field label={label}><input className="input" required value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} /></Field>
  );
  const dir = dirOf(form.language as any);

  return (
    <Page
      title={isNew ? t("newTemplate") : form.name}
      actions={!isNew && <button className="btn-danger" onClick={() => confirm(t("confirmDelete")) && run(async () => { await api(`/templates/${id}`, "DELETE"); navigate("/templates"); })}>{t("delete")}</button>}
    >
      <form className="space-y-4" onSubmit={(e) => {
        e.preventDefault();
        run(async () => {
          const body = { ...form, landing_fields: lines(form.landing_fields), red_flags: lines(form.red_flags), sms_text: form.sms_text.trim() || null };
          await api(isNew ? "/templates" : `/templates/${id}`, isNew ? "POST" : "PUT", body);
          navigate("/templates");
        });
      }}>
        <div className="card grid gap-3 md:grid-cols-2">
          {input("name", t("name"))}
          {input("scenario", t("scenario"), { pattern: "[a-z0-9\\-]{2,60}", placeholder: "my-scenario" })}
          <Field label={t("language")}>
            <select className="input" value={form.language} onChange={(e) => set("language", e.target.value)}>
              {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </Field>
          <Field label={t("difficulty")}>
            <select className="input" value={form.difficulty} onChange={(e) => set("difficulty", e.target.value)}>
              {["easy", "medium", "hard"].map((d) => <option key={d}>{d}</option>)}
            </select>
          </Field>
          {input("subject", t("subject"), { dir })}
          {input("sender_name", t("senderName"), { dir })}
          {input("sender_email", t("senderEmail"), { dir: "ltr" })}
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="card"><span className="label">{t("message")}</span><Editor value={form.body_html} dir={dir} onChange={(html) => setForm((f) => ({ ...f!, body_html: html }))} /></div>
          <div className="card"><span className="label">{t("preview")}</span><MailFrame dir={dir} html={form.body_html.replace(/\{\{name\}\}/g, "Dana")} /></div>
        </div>
        <div className="card grid gap-3 md:grid-cols-2">
          {input("landing_title", t("landingTitle"), { dir })}
          <div />
          <Field label={t("landingFields")}><textarea className="input h-28" dir={dir} value={form.landing_fields} onChange={(e) => set("landing_fields", e.target.value)} /></Field>
          <Field label={t("redFlags")}><textarea className="input h-28" dir={dir} value={form.red_flags} onChange={(e) => set("red_flags", e.target.value)} /></Field>
        </div>
        <div className="card">
          <Field label={t("smsText")}>
            <textarea className="input h-20" dir={dir} maxLength={320} value={form.sms_text} onChange={(e) => set("sms_text", e.target.value)} />
          </Field>
          <p className="text-xs text-white/40">{form.sms_text.length}/320</p>
        </div>
        <ErrorBox error={error} />
        <button className="btn-primary" disabled={busy}>{t("save")}</button>
      </form>
    </Page>
  );
}
