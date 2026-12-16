import { useState } from "react";
import { api } from "../api";
import { LanguageSelect, useI18n } from "../i18n";
import { useAuth } from "../auth";
import { ErrorBox, Field, Page, useAction, useLoad } from "../ui";

export default function Settings() {
  const { t, lang } = useI18n();
  const text = (en: string, ar: string, he: string) => lang === "ar" ? ar : lang === "he" ? he : en;
  const { user } = useAuth();
  const server = useLoad<any>(user?.role === "admin" ? "/config" : null);
  const action = useAction();
  const [form, setForm] = useState({ current: "", next: "" });
  const [saved, setSaved] = useState(false);
  const readiness = useLoad<any>(user?.role === "admin" ? "/operations/readiness" : null);
  const deliveryAction = useAction();
  const [recipient, setRecipient] = useState(user?.email ?? "");
  const [deliveryResult, setDeliveryResult] = useState("");
  const employees = useLoad<{id:number; name:string; phone:string|null; sms_consent:boolean}[]>(user?.role === "admin" ? "/employees" : null);
  const smsAction = useAction();
  const [smsEmployee, setSmsEmployee] = useState("");
  const [smsResult, setSmsResult] = useState("");
  const labels: Record<string, string> = {
    database: text("Database connection", "اتصال قاعدة البيانات", "חיבור מסד נתונים"),
    persistent_database: text("Hosted database", "قاعدة بيانات للاستضافة", "מסד נתונים לאירוח"),
    public_website: text("Website HTTPS", "رابط الموقع الآمن", "כתובת האתר המאובטחת"),
    public_api: text("API HTTPS", "رابط الخادم الآمن", "כתובת השרת המאובטחת"),
    mail_provider: text("Email provider", "مزوّد البريد", "ספק דוא״ל"),
    sms_provider: text("SMS provider", "مزوّد رسائل SMS", "ספק SMS"),
    sms_campaigns: text("Custom SMS campaigns", "حملات SMS المخصّصة", "קמפיינים עם SMS מותאם"),
    recipient_domains: text("Allowed recipients", "المستلمون المسموحون", "נמענים מורשים"),
    sender: text("Sender address", "عنوان الإرسال", "כתובת השולח"),
    ai: text("AI configuration", "إعداد الذكاء الاصطناعي", "הגדרות AI"),
  };

  return (
    <Page title={t("settings")}>
      <div className="card max-w-md space-y-2"><span className="label">{t("language")}</span><LanguageSelect /></div>
      <form className="card max-w-md space-y-3" onSubmit={(e) => {
        e.preventDefault();
        setSaved(false);
        action.run(async () => { await api("/auth/password", "POST", form); setForm({ current: "", next: "" }); setSaved(true); });
      }}>
        <Field label={t("currentPassword")}><input className="input" type="password" required autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} /></Field>
        <Field label={t("newPassword")}><input className="input" type="password" required minLength={10} autoComplete="new-password" value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} /></Field>
        <ErrorBox error={action.error} />
        {saved && <p className="text-sm text-ok">{t("saved")}</p>}
        <button className="btn-primary" disabled={action.busy}>{t("save")}</button>
      </form>
      {server.data && (
        <div className="card max-w-md space-y-1 text-sm">
          <div>{t("emailDelivery")}: <span className={server.data.emailEnabled ? "text-ok" : "text-gold"}>{server.data.emailEnabled ? t("enabled") : t("disabled")}</span></div>
          <div>{t("allowedDomains")}: <bdi>{server.data.allowedDomains.join(", ") || "—"}</bdi></div>
          <div>{t("smsDelivery")}: <span className={server.data.smsEnabled ? "text-ok" : "text-gold"}>{server.data.smsEnabled ? t("enabled") : t("disabled")}</span></div>
        </div>
      )}
      {user?.role === "admin" && <div className="mt-6 grid gap-5 xl:grid-cols-2">
        <section className="card space-y-4"><div><span className="text-xs tracking-widest text-gold">DELIVERY CONTROL</span><h2 className="mt-2 text-lg font-semibold">{text("Connect. Verify. Send.", "اربط البريد. افحصه. وابدأ.", "חיבור. אימות. שליחה.")}</h2><p className="mt-2 text-sm leading-6 text-white/45">{text("Email is sent by your organisation's configured provider. Employees receive a personal link and do not need a platform account.", "الرسائل بتطلع من بريد المؤسسة المضبوط على السيرفر. كل موظف بستقبل رابطًا شخصيًا، بدون حساب بالموقع.", "הודעות נשלחות מספק הדוא״ל שהוגדר למוסד. כל עובד מקבל קישור אישי ואינו צריך חשבון באתר.")}</p></div>
          <div className="rounded-xl border border-line p-3 text-sm"><span className="text-white/40">{text("Provider", "المزوّد", "ספק")}: </span>{server.data?.mailProvider ?? "—"}<br /><span className="text-white/40">{text("Sender", "المرسل", "שולח")}: </span><bdi>{server.data?.from ?? "—"}</bdi></div>
          <button className="btn" disabled={deliveryAction.busy || !server.data?.emailEnabled} onClick={() => deliveryAction.run(async () => { setDeliveryResult(""); const result = await api<{connection:string}>("/mail/verify", "POST", {}); setDeliveryResult(result.connection === "verified" ? text("Provider connection verified. Confirm inbox delivery with a test email.", "نجح فحص الاتصال بالمزوّد. ابعث رسالة تحقق لتتأكد من الوصول.", "החיבור לספק אומת. שלחו הודעת בדיקה לאימות הקבלה.") : text("This key cannot inspect domains. Verify the domain in Resend, then send a test email to confirm delivery.", "صلاحية المفتاح للإرسال فقط؛ ما بنقدر نفحص النطاق فيه. تأكد من النطاق في Resend وابعث رسالة تحقق.", "המפתח אינו מורשה לבדוק דומיינים. בדקו את הדומיין ב־Resend ושלחו הודעת בדיקה.")); })}>{text("Verify connection", "افحص اتصال البريد", "בדיקת חיבור דוא״ל")}</button>
          <form className="space-y-3 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); deliveryAction.run(async () => { setDeliveryResult(""); await api("/mail/test", "POST", { to: recipient }); setDeliveryResult(text("The provider accepted the test message. Check the recipient inbox and spam folder to confirm receipt.", "المزوّد قبل رسالة التحقق. افتح بريد المستلم ومجلد السبام للتأكد من وصولها.", "הספק קיבל את הודעת הבדיקה. בדקו בתיבת הנמען ובדואר זבל כדי לאשר קבלה.")); }); }}>
            <Field label={text("Your verification inbox", "بريد استقبال رسالة التحقق", "תיבת הקבלה לבדיקת שליחה")}><input className="input" type="email" required value={recipient} onChange={(e) => setRecipient(e.target.value)} /></Field>
            <button className="btn-primary" disabled={deliveryAction.busy || !server.data?.emailEnabled}>{text("Send verification email", "إرسال رسالة تحقق", "שליחת הודעת בדיקה")}</button>
          </form><ErrorBox error={deliveryAction.error} />{deliveryResult && <p role="status" className="rounded-xl border border-ok/30 bg-ok/5 p-3 text-sm leading-6 text-ok">{deliveryResult}</p>}
        </section>
        <section className="card space-y-4">
          <h2 className="text-lg font-semibold">{text("SMS delivery test", "فحص إرسال SMS", "בדיקת שליחת SMS")}</h2>
          <p className="text-sm leading-6 text-white/45">{text("Select an employee with a valid phone and recorded SMS consent. This sends one clearly labelled verification message.", "اختار موظف عنده رقم وموافقة مسجّلة على SMS. رح تنبعت رسالة تحقق واحدة وواضحة.", "בחרו עובד עם מספר תקין והסכמה מתועדת ל־SMS. תישלח הודעת בדיקה אחת ומסומנת.")}</p>
          {server.data?.smsMode === "trial" && <p className="rounded-xl border border-gold/30 bg-gold/5 p-3 text-sm leading-6 text-gold">{text("Twilio trial: this test sends a fixed Twilio example. Custom text and campaign links require upgrading Twilio and configuring a dedicated sender.", "حساب Twilio تجريبي: الفحص بيرسل مثالًا جاهزًا من Twilio. نصوص الحملات وروابطها المخصّصة تحتاج ترقية Twilio وربط رقم إرسال مملوك.", "חשבון Twilio ניסיוני: הבדיקה שולחת דוגמה קבועה של Twilio. טקסט וקישורי קמפיין מותאמים דורשים שדרוג ומספר שליחה ייעודי.")}</p>}
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); smsAction.run(async () => { setSmsResult(""); await api("/sms/test", "POST", { employeeId: Number(smsEmployee) }); setSmsResult(text("The provider accepted the SMS. Confirm receipt on the phone; acceptance is not delivery.", "المزوّد قبل رسالة SMS. تأكد من وصولها على الهاتف؛ قبولها مش تأكيد وصول.", "הספק קיבל את ה־SMS. יש לאשר קבלה בטלפון; קבלה אצל הספק אינה מסירה.")); }); }}>
            <Field label={text("Consenting recipient", "المستلم الموافق", "נמען שהסכים")}><select className="input" required value={smsEmployee} onChange={(e) => setSmsEmployee(e.target.value)}><option value="">{text("Select employee", "اختار موظف", "בחירת עובד")}</option>{employees.data?.filter(e => e.phone && e.sms_consent).map(e => <option key={e.id} value={e.id}>{e.name} · {e.phone}</option>)}</select></Field>
            <button className="btn-primary" disabled={smsAction.busy || !server.data?.smsConfigured || !smsEmployee}>{text("Send verification SMS", "إرسال SMS للتحقق", "שליחת SMS לבדיקה")}</button>
          </form>
          {!server.data?.smsConfigured && <p className="text-sm text-gold">{text("Configure Twilio on the server to enable SMS.", "اربط Twilio على الخادم لتفعيل SMS.", "יש להגדיר Twilio בשרת כדי להפעיל SMS.")}</p>}
          <ErrorBox error={employees.error || smsAction.error} />{smsResult && <p role="status" className="text-sm text-ok">{smsResult}</p>}
        </section>
        <section className="card"><span className="text-xs tracking-widest text-violet">SYSTEM READINESS</span><h2 className="mt-2 text-lg font-semibold">{text("Ready for your organisation", "جاهزية تشغيل المؤسسة", "מוכנות להפעלה בארגון")}</h2><p className="my-3 text-xs leading-6 text-white/40">{text("Configuration checks show what still needs setup. They do not prove inbox delivery or uninterrupted availability.", "الفحوصات بتوضح الإعدادات الناقصة؛ ما بتثبت لحالها وصول البريد أو استمرارية الخدمة.", "בדיקות ההגדרות מציגות מה חסר; הן אינן מוכיחות קבלת דוא״ל או זמינות רציפה.")}</p><ErrorBox error={readiness.error} />
          <div className="divide-y divide-line">{readiness.data?.checks.map((check: any) => <div key={check.key} className="flex items-start gap-3 py-3"><span className={check.ready ? "text-ok" : "text-gold"}>{check.ready ? "✓" : "◇"}</span><div className="min-w-0"><h3 className="text-sm">{labels[check.key]}</h3><p className="mt-1 break-words text-xs text-white/35" dir="auto">{check.detail}</p></div></div>)}</div>
        </section>
      </div>}
    </Page>
  );
}
