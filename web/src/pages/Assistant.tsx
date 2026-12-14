import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { dirOf, useI18n } from "../i18n";
import { ErrorBox, Field, MailFrame, useLoad } from "../ui";

type Task = "ask" | "analyse" | "campaign" | "template" | "review" | "coach";
type Result = {
  answer: string; suggestions: string[]; model: string; generated_at: string; evidence: string;
  scope: "all campaigns" | { campaign_id: number };
  template: null | { name: string; subject: string; sender_name: string; difficulty: string; body_html: string; landing_title: string; red_flags: string[] };
  campaign: null | { name: string; description: string; template_id: number; department: string };
};
type Message = { role: "user" | "assistant"; content: string; result?: Result; image?: boolean };

export default function Assistant() {
  const { lang } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const text = (en: string, ar: string, he: string) => lang === "ar" ? ar : lang === "he" ? he : en;
  const status = useLoad<{ enabled: boolean; model: string; provider: string }>("/ai/status", 15000);
  const insights = useLoad<any>("/ai/insights", 15000);
  const templates = useLoad<any[]>("/templates");
  const campaigns = useLoad<any[]>("/campaigns");
  const [task, setTask] = useState<Task>("ask");
  const [input, setInput] = useState("");
  const [image, setImage] = useState("");
  const [imageName, setImageName] = useState("");
  const [imageMode,setImageMode]=useState<"reference"|"editable">("reference");
  const [templateId, setTemplateId] = useState(0);
  const [campaignId, setCampaignId] = useState(0);
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<Result["template"]>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [source, setSource] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pendingRequest = useRef<AbortController | null>(null);
  useEffect(() => () => pendingRequest.current?.abort(), []);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [messages, busy]);
  useEffect(() => {
    const state = location.state as { task?: Task; templateId?: number; campaignId?: number } | null;
    if (state?.task) setTask(state.task);
    if (state?.templateId) setTemplateId(state.templateId);
    if (state?.campaignId) setCampaignId(state.campaignId);
  }, [location.state]);

  const modes: { id: Task; icon: string; title: string; description: string; prompt: string }[] = [
    { id: "ask", icon: "✦", title: text("Ask anything", "اسأل المساعد", "שאלו הכול"), description: text("Your workspace, explained.", "إجابات مرتبطة بمشروعك.", "תשובות מתוך סביבת העבודה."), prompt: text("What should I focus on in my security awareness programme?", "شو أهم شيء أركز عليه حاليًا ببرنامج التوعية عندنا؟", "במה כדאי להתמקד כעת בתוכנית המודעות שלנו?") },
    { id: "analyse", icon: "↗", title: text("Read the results", "حلّل النتائج", "ניתוח תוצאות"), description: text("Find the signal in your data.", "افهم الأرقام وحدد الأولويات.", "מפיקים תובנות מהנתונים."), prompt: text("Analyse the available results. Separate measured facts from recommendations and identify gaps.", "حلّل النتائج المتاحة، فرّق بين الأرقام الفعلية والاقتراحات، وحدد النواقص والخطوة التالية.", "נתח את התוצאות, הבדל בין עובדות להמלצות והצע את הצעד הבא.") },
    { id: "campaign", icon: "◎", title: text("Plan a campaign", "خطّط لحملة", "תכנון קמפיין"), description: text("Turn insights into a next step.", "حوّل النتائج لخطة عملية.", "מתובנות לתוכנית פעולה."), prompt: text("Propose a campaign draft using an existing template. Explain your choice; do not launch it.", "اقترح مسودة حملة باستخدام قالب موجود، واشرح اختيارك بناءً على البيانات المتاحة.", "הצע טיוטת קמפיין מתבנית קיימת והסבר את הבחירה.") },
    { id: "template", icon: "▧", title: text("Create a template", "أنشئ قالبًا", "יצירת תבנית"), description: text("An idea or screenshot becomes an email.", "من فكرة أو صورة إلى إيميل.", "מרעיון או צילום להודעה."), prompt: text("Create a polished shared-document awareness email with a personalised greeting and useful red flags.", "أنشئ قالب إيميل احترافي لمحاكاة مشاركة مستند، مع تحية باسم الموظف وعلامات تحذير واضحة للمسؤول.", "צור הודעת תרגול מעוצבת לשיתוף מסמך, עם פנייה אישית וסימני אזהרה.") },
    { id: "review", icon: "◇", title: text("Review a template", "راجع قالبًا", "סקירת תבנית"), description: text("Better writing. A clearer lesson.", "حسّن الرسالة والهدف التدريبي.", "כתיבה טובה יותר והדרכה ברורה."), prompt: text("Review this template's writing, placeholders, realism and educational value. Suggest specific improvements.", "راجع القالب المختار: الصياغة، خانات الموظف، الواقعية والقيمة التعليمية. اقترح تحسينات محددة.", "בדוק את התבנית: ניסוח, שדות אישיים, אמינות וערך חינוכי. הצע שיפורים.") },
    { id: "coach", icon: "✧", title: text("Build a lesson", "جهّز توعية", "בניית הדרכה"), description: text("Help the lesson stick.", "شرح واضح وأسئلة تقيس الفهم.", "הסבר ברור ובדיקת הבנה."), prompt: text("Write a short awareness lesson about urgency and authority in phishing, with two comprehension questions and answers.", "جهّز توعية قصيرة عن استغلال الاستعجال وسلطة المدير بالتصيّد، مع سؤالين وإجاباتهم لفحص الفهم.", "כתוב הדרכה קצרה על דחיפות וסמכות בפישינג, עם שתי שאלות ותשובות.") },
  ];
  const mode = modes.find((m) => m.id === task)!;
  const send = async () => {
    if (busy || !input.trim() || !status.data?.enabled) return;
    if (task === "review" && !templateId) { setError(text("Choose a template to review.", "اختار قالبًا للمراجعة.", "בחרו תבנית לסקירה.")); return; }
    const prompt = input.trim();
    const previous = messages.slice(-8).map(({ role, content }) => ({ role, content: content.slice(0, 5000) }));
    setMessages((m) => [...m, { role: "user", content: prompt, image: Boolean(image) }]);
    setBusy(true); setError(""); setInput("");
    pendingRequest.current = new AbortController();
    try {
      const result = await api<Result>("/ai/assist", "POST", { task, message: prompt, language: lang, history: previous,
        ...(image ? { image,image_mode:imageMode } : {}), ...(templateId ? { template_id: templateId } : {}), ...(campaignId ? { campaign_id: campaignId } : {}) }, AbortSignal.any([pendingRequest.current.signal, AbortSignal.timeout(image ? 140_000 : 70_000)]));
      setMessages((m) => [...m, { role: "assistant", content: result.answer, result }]);
      setImage(""); setImageName(""); insights.reload();
    } catch (e) { setError((e as Error).message); setInput(prompt); }
    finally { setBusy(false); }
  };
  const attach = (file?: File) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 3_000_000) {
      setError(text("Choose a PNG, JPEG or WebP image up to 3 MB.", "اختار صورة PNG أو JPEG أو WebP بحجم لحد 3 MB.", "בחרו PNG, JPEG או WebP עד 3 MB.")); return;
    }
    const reader = new FileReader();
    reader.onload = () => { setImage(String(reader.result)); setImageName(file.name); setTask("template"); setError(""); setInput((current) => current || text("Recreate the email in this screenshot. Automatically extract and reuse the original company logo; closely match the layout, colours and typography.", "أعد بناء الإيميل الموجود بالصورة. استخرج شعار الشركة الأصلي تلقائيًا واستخدمه، وطابق ترتيب العناصر والألوان والخطوط قدر الإمكان.", "שחזר את ההודעה בצילום. חלץ והטמע אוטומטית את לוגו החברה המקורי והתאם את הפריסה, הצבעים והטיפוגרפיה.")); };
    reader.onerror = () => setError(text("Could not read this image.", "تعذّر قراءة الصورة.", "לא ניתן לקרוא את התמונה."));
    reader.readAsDataURL(file);
  };
  const saveTemplate = async () => {
    if (!draft || saving) return;
    setSaving(true); setSaveError("");
    try {
      const saved = await api("/templates", "POST", { ...draft, scenario: `ai-${crypto.randomUUID()}`, language: lang,
        sender_email: "training@organisation.example", sms_text: "", landing_fields: lang === "ar" ? ["البريد الوظيفي", "كلمة المرور"] : lang === "he" ? ["דואר ארגוני", "סיסמה"] : ["Work email", "Password"] });
      navigate(`/templates/${saved.id}`);
    } catch (e) { setSaveError((e as Error).message); }
    finally { setSaving(false); }
  };
  const s = insights.data;

  return (
    <div className="ai-workspace mx-auto max-w-[1500px] space-y-6">
      <header className="ai-hero">
        <div className="relative z-10 max-w-2xl">
          <div className="mb-5 flex items-center gap-2"><span className="ai-spark">✦</span><span className="text-xs font-semibold tracking-[.18em] text-gold">PHISHGUARD INTELLIGENCE</span></div>
          <h1 className="text-3xl font-semibold leading-tight tracking-tight md:text-5xl">{text("Clarity. Then action.", "افهم الصورة. وخُذ الخطوة.", "תמונה ברורה. צעד חכם.")}</h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-white/55 md:text-base">{text("Your awareness copilot. Understand results, shape better campaigns and turn every interaction into a lesson.", "مساعدك لبناء وعي أمني أفضل. افهم النتائج، صمّم حملات أذكى، وحوّل كل تفاعل لفرصة تعلّم.", "השותף שלכם למודעות אבטחה. הבינו תוצאות, תכננו קמפיינים והפכו כל אינטראקציה להזדמנות ללמידה.")}</p>
          <div className="mt-6 flex flex-wrap items-center gap-3 text-xs">
            <span className={`ai-status ${status.data?.enabled ? "is-ready" : ""}`}><span />{status.data?.enabled ? text("Provider configured", "إعدادات المزوّد محفوظة", "הספק מוגדר") : status.data ? text("AI connection required", "بانتظار ربط الذكاء الاصطناعي", "נדרש חיבור AI") : text("Checking connection…", "جاري فحص الاتصال…", "בודק חיבור…")}</span>
            <span className="text-xs text-violet">{status.data?.provider}</span><span className="text-white/35">{text("Live evidence · Human decisions", "بيانات فعلية · القرار إلك", "נתונים אמיתיים · החלטה אנושית")}</span>
          </div>
        </div>
        <div aria-hidden="true" className="ai-orbit"><div /><div /><span>✦</span></div>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_290px]">
        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            {modes.map((m) => <button key={m.id} className={`ai-mode ${task === m.id ? "is-selected" : ""}`} onClick={() => { setTask(m.id); setInput(m.prompt); }}>
              <span className="text-lg text-gold/90">{m.icon}</span><span><strong className="block text-sm font-medium">{m.title}</strong><span className="mt-1 hidden text-xs text-white/40 sm:block">{m.description}</span></span>
            </button>)}
          </div>

          <section className="ai-conversation" aria-label={text("AI conversation", "محادثة المساعد", "שיחת AI")}>
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div className="flex items-center gap-3"><span className="ai-spark">✦</span><div><h2 className="text-sm font-semibold">{text("Your thinking partner", "مساحة الأفكار والقرارات", "השותף לחשיבה")}</h2><p className="mt-0.5 text-xs text-white/35">{mode.title}</p></div></div>
              {busy ? <button className="text-xs text-white/50 hover:text-gold" onClick={() => pendingRequest.current?.abort()}>{text("Stop waiting", "إيقاف الانتظار", "הפסקת המתנה")}</button> : messages.length > 0 && <button className="text-xs text-white/40 hover:text-gold" onClick={() => { setMessages([]); setError(""); }}>{text("New conversation", "محادثة جديدة", "שיחה חדשה")}</button>}
            </div>
            <div className="ai-transcript" aria-live="polite" aria-busy={busy}>
              {!messages.length && <div className="px-4 py-10 text-center md:px-10"><div className="ai-welcome-icon">✦</div><h3 className="mt-5 text-xl font-medium">{text("What can we make better today?", "شو بدنا نطوّر اليوم؟", "מה נשפר היום?")}</h3><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-white/40">{text("Start with a question, explore your results, or build your next training campaign together.", "ابدأ بسؤال، استكشف نتائجك، أو جهّز حملة التوعية الجاية مع مساعدك.", "התחילו בשאלה, חקרו תוצאות או בנו יחד את קמפיין ההדרכה הבא.")}</p><div className="mt-7 flex flex-wrap justify-center gap-2">{modes.slice(1, 4).map((m) => <button className="ai-prompt" key={m.id} onClick={() => { setTask(m.id); setInput(m.prompt); }}>{m.title} ↗</button>)}</div></div>}
              {messages.map((m, i) => <article key={i} className={`ai-message ${m.role === "user" ? "from-user" : "from-assistant"}`}>
                <div className="mb-2 flex items-center gap-2 text-xs text-white/40"><span className={m.role === "assistant" ? "text-gold" : ""}>{m.role === "assistant" ? "✦ PhishGuard AI" : user?.name}</span>{m.image && <span>▧ {text("Image attached", "صورة مرفقة", "צורפה תמונה")}</span>}</div>
                <div className="whitespace-pre-wrap break-words text-sm leading-7">{m.content}</div>
                {m.result && <div className="mt-4 space-y-3">
                  {m.result.suggestions.length > 0 && <div className="rounded-xl border border-gold/10 bg-gold/[.03] p-3"><h4 className="mb-2 text-xs font-semibold text-gold">{text("Suggested next steps", "خطوات مقترحة", "צעדים מומלצים")}</h4><ul className="space-y-2 text-sm text-white/65">{m.result.suggestions.map((v, j) => <li className="flex gap-2" key={j}><span className="text-gold/60">↗</span><span>{v}</span></li>)}</ul></div>}
                  {m.result.template && user?.role === "admin" && <button className="btn-primary" onClick={() => { setDraft(m.result!.template); setSaveError(""); }}>{text("Review template draft", "راجع مسودة القالب", "סקירת טיוטת התבנית")} ↗</button>}
                  {m.result.campaign && user?.role === "admin" && <button className="btn-primary" onClick={() => navigate("/campaigns/new", { state: { aiDraft: m.result!.campaign } })}>{text("Open campaign draft", "افتح مسودة الحملة", "פתיחת טיוטת קמפיין")} ↗</button>}
                  <div className="flex flex-wrap gap-3 text-[11px] text-white/30"><span>{m.result.model}</span><span>{new Date(m.result.generated_at).toLocaleTimeString(lang)}</span><Link className="hover:text-gold" to={typeof m.result.scope === "object" ? `/campaigns/${m.result.scope.campaign_id}` : "/reports"}>{text("View source data", "عرض بيانات المصدر", "צפייה בנתוני המקור")} ↗</Link></div>
                </div>}
              </article>)}
              {busy && <div className="ai-message from-assistant"><div className="flex items-center gap-3 text-sm text-gold"><span className="ai-loading"><i /><i /><i /></span>{text("Connecting the dots…", "جاري تحليل السياق وتجهيز الإجابة…", "מנתח נתונים ומכין תשובה…")}</div></div>}
              <div ref={end} />
            </div>
            <div className="space-y-3 border-t border-line p-4">
              <div className="flex flex-wrap gap-2">
                <select className="input min-w-0 flex-1 text-xs" aria-label={text("Campaign context", "سياق الحملة", "הקשר קמפיין")} value={campaignId} onChange={(e) => setCampaignId(Number(e.target.value))}><option value={0}>{text("All campaigns", "كل الحملات", "כל הקמפיינים")}</option>{campaigns.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
                {(task === "review" || task === "coach") && <select className="input min-w-0 flex-1 text-xs" aria-label={text("Template context", "القالب المختار", "הקשר תבנית")} value={templateId} onChange={(e) => setTemplateId(Number(e.target.value))}><option value={0}>{text("Choose a template", "اختار قالبًا", "בחרו תבנית")}</option>{templates.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>}
              </div>
              {image && <div className="space-y-3 rounded-xl border border-violet-400/20 bg-violet-400/5 p-3"><div className="flex items-center gap-3"><img src={image} alt={text("Reference email", "الإيميل المرجعي", "הודעת המקור")} className="h-24 w-32 rounded object-contain bg-white" /><span className="flex-1 truncate text-xs text-white/55">{imageName}</span><button type="button" className="btn" disabled={busy} onClick={() => { setImage(""); setImageName(""); }}>{text("Remove", "إزالة", "הסרה")}</button></div><label className="block text-sm">{text("Screenshot output", "طريقة استخدام الصورة", "אופן שימוש בצילום")}<select className="input mt-2" value={imageMode} disabled={busy} onChange={e=>setImageMode(e.target.value as "reference"|"editable")}><option value="reference">{text("Match image — preserve original pixels", "مطابقة الصورة — نفس الخطوط والمسافات", "התאמה לתמונה — שימור הפיקסלים המקוריים")}</option><option value="editable">{text("Editable HTML — approximate reconstruction", "HTML قابل للتعديل — إعادة بناء تقريبية", "HTML ניתן לעריכה — שחזור בקירוב")}</option></select></label><p className="text-xs text-white/50">{imageMode==="reference"?text("The email panel is embedded as one original image. Its text cannot be edited; the whole image opens the training link. Personalisation appears in the subject. The full cropped panel is saved when approved: remove private information before uploading. Image-blocking email clients may show alternative text instead.","يُضمَّن الإيميل كصورة أصلية واحدة؛ النص داخلها غير قابل للتعديل، وكل الصورة تفتح رابط التدريب. اسم الموظف يظهر بعنوان الرسالة. الجزء المقصوص كاملًا ينحفظ عند الاعتماد: أخفِ المعلومات الشخصية قبل الرفع. برامج البريد التي تحجب الصور قد تعرض النص البديل.","ההודעה מוטמעת כתמונה מקורית אחת. הטקסט בה אינו ניתן לעריכה; התמונה כולה מקושרת להדרכה. ההתאמה האישית בנושא. התמונה החתוכה נשמרת באישור: הסירו מידע אישי מראש. לקוחות שחוסמים תמונות עשויים להציג טקסט חלופי."):text("Rebuilds editable text and extracts original graphics. Fonts and spacing may differ from the screenshot.","يعيد بناء نص قابل للتعديل ويقص الرسومات الأصلية. قد تختلف الخطوط والمسافات عن الصورة.","משחזר טקסט ניתן לעריכה וחותך גרפיקה מקורית. גופנים וריווח עשויים להשתנות.")}</p></div>}
              <ErrorBox error={error || status.error || insights.error} />
              {!status.data?.enabled && status.data && <div className="rounded-lg border border-violet/20 bg-violet/5 p-3 text-xs leading-6 text-white/60">{text("Connect your AI provider to start. Add GEMINI_API_KEY (or OPENAI_API_KEY) to server/.env and restart the API. Your live statistics remain available.", "لبدء المحادثة، أضف مفتاح المزوّد بملف server/.env وأعد تشغيل السيرفر. إحصائياتك الفعلية متاحة بالجانب.", "כדי להתחיל, הוסיפו מפתח ספק לקובץ server/.env והפעילו את השרת מחדש. הנתונים החיים עדיין זמינים.")}</div>}
              <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="ai-composer">
                <textarea className="w-full resize-none bg-transparent p-3 text-sm leading-6 outline-none" rows={3} maxLength={4000} value={input} onChange={(e) => setInput(e.target.value)} placeholder={text("Ask, explore, or describe what you want to create…", "اسأل، حلّل، أو احكي شو حابب تنشئ…", "שאלו, חקרו או תארו מה תרצו ליצור…")} aria-label={text("Message to AI", "رسالتك للمساعد", "הודעה למساعد")} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }} />
                <div className="flex items-center justify-between px-3 pb-3"><div><input type="file" className="hidden" ref={fileInput} accept="image/png,image/jpeg,image/webp" onChange={(e) => { attach(e.target.files?.[0]); e.target.value = ""; }} /><button type="button" className="ai-prompt" disabled={busy} onClick={() => fileInput.current?.click()}>▧ {text("Attach screenshot", "أرفق صورة إيميل", "צירוף צילום הודעה")}</button></div><button className="btn-primary !rounded-xl" disabled={busy || !input.trim() || !status.data?.enabled}>{busy ? text("Working…", "جاري العمل…", "עובד…") : text("Send", "إرسال", "שליחה")} <span aria-hidden="true">↗</span></button></div>
              </form>
              <p className="text-[11px] leading-5 text-white/30">{text("Aggregate results, your messages, selected template and attachments are sent to your configured AI provider. Remove personal information from screenshots. AI suggestions need your review.", "تُرسل النتائج المجمّعة ورسائلك والقالب المختار والمرفقات إلى مزوّد الذكاء الاصطناعي المختار. أخفِ المعلومات الشخصية من الصور. راجع اقتراحات المساعد قبل اعتمادها.", "תוצאות מצטברות, הודעות, תבנית נבחרת וקבצים נשלחים לספק ה-AI שנבחר. הסירו מידע אישי מצילומים ובדקו המלצות לפני אישור.")}</p>
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="ai-evidence"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">{text("Workspace pulse", "نبض مؤسستك", "תמונת מצב")}</h2><span className="ai-live-dot" /></div><p className="mt-2 text-xs leading-5 text-white/40">{text("Calculated from your actual workspace.", "أرقام محسوبة من بيانات النظام.", "מחושב מנתוני המערכת בפועל.")}</p><div className="mt-5 grid grid-cols-3 gap-2">{[[s?.inventory?.employees, text("Employees", "موظف", "עובדים")], [s?.inventory?.campaigns, text("Campaigns", "حملة", "קמפיינים")], [s?.inventory?.templates, text("Templates", "قالب", "תבניות")]].map(([value, label]) => <div key={label} className="rounded-xl bg-white/[.035] px-2 py-3 text-center"><div className="text-2xl font-semibold tracking-tight">{value ?? "—"}</div><div className="mt-1 text-[10px] text-white/35">{label}</div></div>)}</div>
            <div className="mt-5 space-y-4">{[[s?.rates?.click, text("Click rate", "نسبة النقر", "שיעור לחיצה"), "#ffde5a"], [s?.rates?.report, text("Report rate", "نسبة الإبلاغ", "שיעור דיווח"), "#a180f3"], [s?.rates?.education, text("Training completed", "إكمال التوعية", "השלמת הדרכה"), "#43c99a"]].map(([value, label, color]) => <div key={label}><div className="mb-2 flex justify-between text-xs"><span className="text-white/50">{label}</span><span>{value == null ? "—" : `${value}%`}</span></div><div className="h-1 overflow-hidden rounded-full bg-white/5"><div style={{ width: `${value ?? 0}%`, background: color }} className="h-full rounded-full transition-all" /></div></div>)}</div>
            <div className="mt-5 rounded-xl border border-line p-3 text-xs leading-6 text-white/45">{s?.evidence === "no_sent_messages" ? text("No sent campaigns yet. Create your first campaign to start collecting evidence.", "ما في رسائل مرسلة بعد. ابدأ بحملة لبناء نتائج فعلية.", "אין עדיין הודעות שנשלחו. התחילו בקמפיין ראשון לאיסוף נתונים.") : s?.evidence === "small_sample" ? text("Small sample. Treat patterns as preliminary observations.", "العينة صغيرة؛ اعتبر الأنماط مؤشرات أولية.", "מדגם קטן. יש להתייחס לדפוסים כממצאים ראשוניים.") : text("Observed activity, not proof that training caused a change.", "النتائج تصف التفاعل؛ لا تثبت وحدها سبب التحسّن.", "הנתונים מתארים פעילות ואינם מוכיחים סיבתיות.")}</div><Link className="mt-4 inline-block text-xs text-gold" to="/reports">{text("Explore reports", "استكشف التقارير", "לכל הדוחות")} ↗</Link>
          </section>
          <section className="ai-evidence"><span className="text-xl text-violet">◇</span><h2 className="mt-3 text-sm font-semibold">{text("You stay in control", "القرار النهائي إلك", "השליטה נשארת אצלכם")}</h2><p className="mt-2 text-xs leading-6 text-white/40">{text("The assistant proposes. You review, edit and decide. Campaigns are never launched by the AI.", "المساعد بيقترح، وإنت بتراجع وبتعدّل وبتقرر. إطلاق الحملات بيضل بإيدك.", "העוזר מציע, אתם בודקים ומחליטים. קמפיינים אינם מופעלים על ידי AI.")}</p></section>
        </aside>
      </div>

      {draft && <div className="ai-modal-backdrop" onClick={() => !saving && setDraft(null)}><section className="ai-modal" role="dialog" aria-modal="true" aria-label={text("Review template draft", "مراجعة مسودة القالب", "סקירת טיוטת תבנית")} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between"><div><span className="text-xs text-gold">AI TEMPLATE STUDIO</span><h2 className="mt-1 text-xl font-semibold">{text("Make it yours.", "راجعها وخليها على ذوقك.", "התאימו אותה אליכם.")}</h2></div><button autoFocus className="btn" disabled={saving} onClick={() => setDraft(null)}>{text("Close", "إغلاق", "סגירה")}</button></div>
        <div className="mt-5 grid gap-3 md:grid-cols-2"><Field label={text("Name", "الاسم", "שם")}><input className="input" maxLength={120} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field><Field label={text("Subject", "العنوان", "נושא")}><input className="input" maxLength={200} value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} /></Field></div>
        <div className="my-3 flex gap-2"><button className="btn" onClick={() => setSource(!source)}>{source ? text("Preview", "معاينة", "תצוגה") : "HTML"}</button><span className="self-center text-xs text-white/40">{text("Employee placeholders are filled at delivery.", "خانات الموظف تتعبّى عند الإرسال.", "השדות האישיים מתמלאים בעת השליחה.")}</span></div>
        {source ? <textarea className="input h-80 font-mono" dir="ltr" value={draft.body_html} onChange={(e) => setDraft({ ...draft, body_html: e.target.value })} /> : <MailFrame html={draft.body_html} dir={dirOf(lang)} />}
        <div className="mt-4 text-xs leading-6 text-white/55">{draft.red_flags.map((flag, i) => <p key={i}>◇ {flag}</p>)}</div><ErrorBox error={saveError} /><button className="btn-primary mt-5" disabled={saving || !draft.name.trim() || !draft.subject.trim()} onClick={() => void saveTemplate()}>{saving ? text("Saving…", "جاري الحفظ…", "שומר…") : text("Save to template library", "احفظ بمكتبة القوالب", "שמירה בספריית התבניות")}</button>
      </section></div>}
    </div>
  );
}
