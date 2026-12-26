import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Lang = "en" | "ar" | "he";
export const LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "English" },
  { code: "ar", label: "العربية" },
  { code: "he", label: "עברית" },
];

// key: [English, Arabic, Hebrew]
const dict = {
  duplicateTemplate: ["Duplicate as editable template", "إنشاء نسخة قابلة للتعديل", "שכפול לתבנית ניתנת לעריכה"],
  passwordChangedLogin: ["Password changed. Sign in again; previous sessions have been revoked.", "تم تغيير كلمة المرور وإلغاء الجلسات السابقة. سجّل الدخول مجدداً.", "הסיסמה שונתה וההתחברויות הקודמות בוטלו. יש להיכנס מחדש."],
  dashboard: ["Dashboard", "لوحة التحكم", "לוח בקרה"],
  assistant: ["PhishGuard AI", "مساعد PhishGuard", "PhishGuard AI"],
  campaigns: ["Campaigns", "الحملات", "קמפיינים"],
  templates: ["Templates", "القوالب", "תבניות"],
  employees: ["Employees", "الموظفون", "עובדים"],
  reports: ["Reports", "التقارير", "דוחות"],
  inbox: ["Training inbox", "صندوق التدريب", "תיבת אימון"],
  users: ["Users", "المستخدمون", "משתמשים"],
  settings: ["Settings", "الإعدادات", "הגדרות"],
  logout: ["Sign out", "تسجيل الخروج", "יציאה"],
  signIn: ["Sign in", "تسجيل الدخول", "כניסה"],
  tagline: ["Train employees against phishing using safe simulations.", "درّب الموظفين على مواجهة التصيّد بمحاكاة آمنة.", "הדרכת עובדים מפני פישינג באמצעות סימולציות בטוחות."],
  heroSub: ["Launch realistic, consent-based phishing simulations, track real behavior safely, and turn results into measurable security awareness.", "أطلق محاكاة تصيّد واقعية وقائمة على الموافقة، وتتبّع السلوك الحقيقي بأمان، وحوّل النتائج لوعي أمني قابل للقياس.", "הפעילו סימולציות פישינג ריאליסטיות המבוססות על הסכמה, עקבו אחר התנהגות אמיתית בבטחה, והפכו את התוצאות למודעות אבטחה מדידה."],
  email: ["Email", "البريد الإلكتروني", "דואר אלקטרוני"],
  password: ["Password", "كلمة المرور", "סיסמה"],
  name: ["Name", "الاسم", "שם"],
  role: ["Role", "الدور", "תפקיד"],
  jobTitle: ["Job title", "المسمّى الوظيفي", "תואר תפקיד"],
  department: ["Department", "القسم", "מחלקה"],
  language: ["Language", "اللغة", "שפה"],
  description: ["Description", "الوصف", "תיאור"],
  save: ["Save", "حفظ", "שמירה"],
  saved: ["Saved", "تم الحفظ", "נשמר"],
  cancel: ["Cancel", "إلغاء", "ביטול"],
  delete: ["Delete", "حذف", "מחיקה"],
  edit: ["Edit", "تعديل", "עריכה"],
  add: ["Add", "إضافة", "הוספה"],
  loading: ["Loading…", "جارٍ التحميل…", "טוען…"],
  empty: ["Nothing here yet.", "لا يوجد شيء بعد.", "אין כאן עדיין דבר."],
  confirmDelete: ["Delete permanently?", "حذف نهائي؟", "למחוק לצמיתות?"],
  search: ["Search", "بحث", "חיפוש"],
  all: ["All", "الكل", "הכול"],
  newCampaign: ["New campaign", "حملة جديدة", "קמפיין חדש"],
  campaignName: ["Campaign name", "اسم الحملة", "שם הקמפיין"],
  template: ["Template", "القالب", "תבנית"],
  delivery: ["Delivery", "طريقة الإرسال", "אופן המשלוח"],
  delivery_inbox: ["Training inbox", "صندوق التدريب", "תיבת אימון"],
  delivery_email: ["Real email (allowed domains only)", "بريد حقيقي (النطاقات المسموحة فقط)", "מייל אמיתי (דומיינים מורשים בלבד)"],
  delivery_sms: ["Real SMS (consenting employees only)", "رسالة SMS حقيقية (الموظفون الموافقون فقط)", "SMS אמיתי (רק עובדים שהסכימו)"],
  schedule: ["Schedule (optional)", "الجدولة (اختياري)", "תזמון (לא חובה)"],
  recipients: ["Recipients", "المستهدفون", "נמענים"],
  selected: ["selected", "محدد", "נבחרו"],
  status: ["Status", "الحالة", "סטטוס"],
  status_draft: ["Draft", "مسودة", "טיוטה"],
  status_scheduled: ["Scheduled", "مجدولة", "מתוזמן"],
  status_running: ["Running", "فعّالة", "פעיל"],
  status_completed: ["Completed", "منتهية", "הושלם"],
  launch: ["Launch now", "إطلاق الآن", "שיגור עכשיו"],
  complete: ["Complete campaign", "إنهاء الحملة", "סיום הקמפיין"],
  copyLink: ["Copy link", "نسخ الرابط", "העתקת קישור"],
  copied: ["Copied", "تم النسخ", "הועתק"],
  targets: ["Targets", "المستهدفون", "יעדים"],
  sent: ["Sent", "أُرسلت", "נשלחו"],
  opened: ["Opened", "فُتحت", "נפתחו"],
  clicked: ["Clicked", "ضغطوا", "לחצו"],
  submitted: ["Entered data", "أدخلوا بيانات", "הזינו נתונים"],
  reported: ["Reported", "أبلغوا", "דיווחו"],
  educated: ["Finished training", "أنهوا التوعية", "סיימו הדרכה"],
  failed: ["Failed", "فشل الإرسال", "נכשלו"],
  risk: ["Risk", "الخطورة", "סיכון"],
  level_low: ["Low", "منخفضة", "נמוך"],
  level_medium: ["Medium", "متوسطة", "בינוני"],
  level_high: ["High", "عالية", "גבוה"],
  level_critical: ["Critical", "حرجة", "קריטי"],
  funnel: ["Interaction funnel", "مسار التفاعل", "משפך האינטראקציה"],
  byDepartment: ["By department", "حسب القسم", "לפי מחלקה"],
  byTemplate: ["By template", "حسب القالب", "לפי תבנית"],
  trend: ["Click rate by campaign (%)", "نسبة الضغط لكل حملة (%)", "שיעור לחיצה לפי קמפיין (%)"],
  riskyUsers: ["Employees who need training", "موظفون يحتاجون تدريباً", "עובדים הזקוקים להדרכה"],
  overTime: ["Activity over time", "النشاط عبر الزمن", "פעילות לאורך זמן"],
  improvementTitle: ["Does training actually work?", "هل التدريب فعليًا بيأثر؟", "האם ההדרכה באמת עובדת?"],
  improvementHint: ["Compares each employee's click rate in their earlier simulations against their later ones (3+ campaigns needed).", "بيقارن نسبة ضغط كل موظف بأول الحملات مقابل آخرها (لازم 3 حملات فأكتر).", "משווה את שיעור הלחיצה של כל עובד בסימולציות המוקדמות שלו מול המאוחרות (נדרשים 3+ קמפיינים)."],
  mostImproved: ["Most improved", "الأكثر تحسنًا", "המשתפרים ביותר"],
  needsAttention: ["Needs attention", "يحتاج متابعة", "זקוק לתשומת לב"],
  noImprovementData: ["Not enough repeat campaigns yet to measure improvement.", "لسا ما في حملات متكررة كفاية لقياس التحسن.", "אין עדיין מספיק קמפיינים חוזרים כדי למדוד שיפור."],
  earlyRate: ["Early click rate", "نسبة الضغط بالبداية", "שיעור לחיצה מוקדם"],
  lateRate: ["Recent click rate", "نسبة الضغط الأخيرة", "שיעור לחיצה אחרון"],
  exportCsv: ["Export CSV", "تصدير CSV", "ייצוא CSV"],
  exportPdf: ["Export PDF", "تصدير PDF", "ייצוא PDF"],
  from: ["From date", "من تاريخ", "מתאריך"],
  to: ["To date", "إلى تاريخ", "עד תאריך"],
  employee: ["Employee", "الموظف", "עובד"],
  importCsv: ["Import CSV", "استيراد CSV", "ייבוא CSV"],
  csvHint: ["Columns: name, email, department, language (en/ar/he), role, phone (optional)", "الأعمدة: name, email, department, language (en/ar/he), role, phone (اختياري)", "עמודות: name, email, department, language (en/ar/he), role, phone (לא חובה)"],
  phone: ["Phone (international, e.g. +15551234567)", "الهاتف (دولي، مثال: +15551234567)", "טלפון (בינלאומי, למשל +15551234567)"],
  smsConsent: ["SMS training consent", "موافقة تدريب SMS", "הסכמה להדרכת SMS"],
  smsConsentOn: ["Consented", "موافق", "הסכים"],
  smsConsentOff: ["Give consent", "منح الموافقة", "מתן הסכמה"],
  smsConsentHint: ["Turning this on means this person has explicitly agreed to receive training SMS messages. Never enable it for someone who has not agreed.", "تفعيل هذا يعني إنه هاد الشخص وافق صراحة يستقبل رسائل SMS تدريبية. لا تفعّلها لمين ما وافق.", "הפעלת זה אומרת שהאדם הסכים במפורש לקבל הודעות SMS להדרכה. אין להפעיל עבור מי שלא הסכים."],
  needsPhone: ["Add a phone number first", "أضف رقم هاتف أولاً", "יש להוסיף מספר טלפון קודם"],
  imported: ["imported", "تم استيرادهم", "יובאו"],
  newTemplate: ["New template", "قالب جديد", "תבנית חדשה"],
  scenario: ["Scenario ID", "معرّف السيناريو", "מזהה תרחיש"],
  difficulty: ["Difficulty", "الصعوبة", "רמת קושי"],
  subject: ["Subject", "الموضوع", "נושא"],
  senderName: ["Sender name", "اسم المرسل", "שם השולח"],
  senderEmail: ["Displayed sender address", "عنوان المرسل المعروض", "כתובת השולח המוצגת"],
  message: ["Message", "نص الرسالة", "תוכן ההודעה"],
  visual: ["Visual", "مرئي", "חזותי"],
  insertLink: ["Insert training link", "إدراج رابط التدريب", "הוספת קישור אימון"],
  preview: ["Preview", "معاينة", "תצוגה מקדימה"],
  landingTitle: ["Landing page title", "عنوان صفحة الهبوط", "כותרת דף הנחיתה"],
  landingFields: ["Form fields (one per line)", "حقول النموذج (حقل في كل سطر)", "שדות הטופס (אחד בשורה)"],
  redFlags: ["Warning signs (one per line)", "علامات التحذير (علامة في كل سطر)", "סימני אזהרה (אחד בשורה)"],
  smsText: ["SMS text (optional, needed only for the SMS channel)", "نص الـSMS (اختياري، مطلوب فقط لقناة SMS)", "טקסט SMS (לא חובה, נדרש רק לערוץ SMS)"],
  chooseEmployee: ["Choose an employee mailbox", "اختر صندوق موظف", "בחירת תיבת עובד"],
  noMessages: ["No training messages.", "لا توجد رسائل تدريبية.", "אין הודעות אימון."],
  reportPhish: ["Report as phishing", "الإبلاغ كرسالة تصيّد", "דיווח כפישינג"],
  reportThanks: ["Reported. Well done.", "تم الإبلاغ. أحسنت.", "דווח. כל הכבוד."],
  currentPassword: ["Current password", "كلمة المرور الحالية", "סיסמה נוכחית"],
  newPassword: ["New password (10+ characters)", "كلمة المرور الجديدة (10 أحرف على الأقل)", "סיסמה חדשה (10 תווים לפחות)"],
  emailDelivery: ["Email delivery", "إرسال البريد", "משלוח מייל"],
  enabled: ["Enabled", "مفعّل", "פעיל"],
  disabled: ["Not configured", "غير مُعدّ", "לא מוגדר"],
  allowedDomains: ["Allowed domains", "النطاقات المسموحة", "דומיינים מורשים"],
  smsDelivery: ["SMS delivery", "إرسال SMS", "משלוח SMS"],
  continue: ["Continue", "متابعة", "המשך"],
  invalidLink: ["This link is not valid.", "هذا الرابط غير صالح.", "הקישור אינו תקף."],
  wasSimulation: ["This was a phishing simulation", "كانت هذه محاكاة تصيّد", "זו הייתה סימולציית פישינג"],
  noData: ["Nothing you typed was sent or stored. This is training, not a punishment.", "لم يُرسل أو يُحفظ أي شيء كتبته. هذا تدريب وليس عقاباً.", "דבר ממה שהקלדת לא נשלח ולא נשמר. זו הדרכה, לא ענישה."],
  signsMissed: ["Warning signs in this message", "علامات التحذير في هذه الرسالة", "סימני האזהרה בהודעה זו"],
  howToAvoid: ["Next time", "في المرة القادمة", "בפעם הבאה"],
  tip1: ["Open official sites yourself instead of using links in messages.", "افتح المواقع الرسمية بنفسك بدلاً من روابط الرسائل.", "פותחים אתרים רשמיים ישירות ולא דרך קישורים בהודעות."],
  tip2: ["Verify unexpected requests through a channel you already trust.", "تحقق من الطلبات المفاجئة عبر قناة تثق بها مسبقاً.", "מאמתים בקשות לא צפויות בערוץ מוכר ומהימן."],
  tip3: ["Report suspicious messages to the security team.", "أبلغ فريق الأمن عن الرسائل المشبوهة.", "מדווחים לצוות האבטחה על הודעות חשודות."],
  understood: ["I understand", "فهمت", "הבנתי"],
  thanks: ["Training completed. You can close this page.", "اكتملت التوعية. يمكنك إغلاق الصفحة.", "ההדרכה הושלמה. אפשר לסגור את הדף."],
} satisfies Record<string, [string, string, string]>;

export type Key = keyof typeof dict;
export const translate = (lang: Lang, key: Key) => dict[key][lang === "ar" ? 1 : lang === "he" ? 2 : 0];
export const dirOf = (lang: Lang): "ltr" | "rtl" => (lang === "en" ? "ltr" : "rtl");

const Context = createContext<{ lang: Lang; setLang: (l: Lang) => void; t: (k: Key) => string }>(null!);
export const useI18n = () => useContext(Context);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem("pg_lang") as Lang) || "en");
  useEffect(() => {
    localStorage.setItem("pg_lang", lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = dirOf(lang);
  }, [lang]);
  return <Context.Provider value={{ lang, setLang, t: (k) => translate(lang, k) }}>{children}</Context.Provider>;
}

export function LanguageSelect() {
  const { lang, setLang } = useI18n();
  return (
    <select className="input w-auto" aria-label="Language" value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
      {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
    </select>
  );
}
