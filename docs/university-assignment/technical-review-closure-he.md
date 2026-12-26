# השלמת חמשת הממצאים הטכניים

טיוטת Codex בסיוע AI, לסקירה אנושית. זהו תיעוד קוד שנבדק בענף מועמד; אין בו אישור פריסה או הצהרה ל-100% אבטחה.

| ממצא | מימוש | הוכחה | מגבלה שנותרה |
| --- | --- | --- | --- |
| CR06 — אמינות משלוח | mail_content מקפיא תוכן ושולח פעם לתבנית; mail_jobs מקפיא הקשר אישי ומקצה lease אטומי. מפתח idempotency קבוע לכל נמען וסוג הודעה | בדיקות שני workers, crash אחרי קבלת ספק, payload זהה, expiry, מיצוי retry ותזכורת אחרי click/bounce | Resend שומר מפתחות 24 שעות; המערכת מפסיקה retry אוטומטי אחרי 23 שעות או חמישה ניסיונות. SMTP לא ודאי עובר ל-review. אין הבטחת exactly-once בלתי מוגבלת |
| CR08 — מצב מסירה | נשמר provider_message_id. נתיב raw JSON מאומת ב-Svix, עם timestamp ו-dedup לפי svix-id; אירועים מוקדמים משויכים אחרי receipt | זיוף, replay ישן, כפילות, סדר אירועים הפוך ו-webhook לפני DB commit | עדיין צריך להגדיר secret ואירוע אמיתי בפריסה. delivered פירושו קבלת שרת הדואר המקבל; לא הבטחה לתיבת Inbox או לקריאה |
| CR10 — חשיפת session | token בזיכרון בלבד, ניקוי storage ישן, 30 דקות גם לטוקנים ישנים. CSP ו-DOMPurify, preview ב-sandbox | שלוש בדיקות Chromium עברו; הזרקת script ו-handler נחסמה, חיבור זר נחסם, רענון ניתק, HTML ולוגו נשמרו | XSS בזמן ריצה אינו נעלם לחלוטין. אין HttpOnly cookie. נבחרה חלופה שאינה נשענת על third-party cookies בין שתי ההספקות |
| CR11 — תחרות PostgreSQL | בדיקות נעילה מבוקרות ל-edit לפני launch ול-launch לפני PUT אמיתי; שני workers על תור משותף | 5 בדיקות PostgreSQL 17 עברו ב-CI עם DB מבודד | זו אינה מדידת מספר בלתי מוגבל של instances או SLA |
| CR12 — דוחות גדולים | חישוב מגמות וסיכון ב-SQL, עד 200 קבוצות ו-365 ימים עם הודעת truncation; totals מלאים. CSV ב-keyset של 500 עם snapshot ו-backpressure, cap של 100,000 | 52,500 שורות סינתטיות על PostgreSQL; p50=184ms, p95=214ms בחמש ריצות; CSV מלא ללא כפילויות/חסרים | הבדיקה ב-CI מבודד. יש למדוד מחדש על Neon/Render עם נתונים מורשים לפני קביעת קיבולת שירות |

64 בדיקות Backend, שלוש בדיקות Chromium וחמש בדיקות PostgreSQL עברו. כל שלושת jobs ב-[CI של commit הקוד](https://github.com/DaRKoX-ART/phishguard-backend/actions/runs/51969169603) עברו. כיסוי ה-Backend מודד מודולים שנטענו, ולא את כל המוצר. לא נשלחו הודעות אמת במהלך הבדיקות.

מקורות: [Resend idempotency](https://resend.com/docs/dashboard/emails/idempotency-keys), [אימות webhook](https://resend.com/docs/webhooks/verify-webhooks-requests), [סוגי אירועים](https://resend.com/docs/webhooks/event-types), [OWASP CSP](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html).

## פרטיות

תור המשלוח כולל snapshot של שם, דוא״ל, מחלקה, token וקישור שנחוצים למשלוח שנבחר. זו שמירת מידע אישי של directory; אין לטעון שלא נשמר מידע אישי. mail_events אינו שומר את גוף ה-webhook המלא, כותרת הדוא״ל או כתובות הנמענים. המערכת ממשיכה לא לשמור ולא לשלוח ערכים שהוקלדו בטופס התרגול. יש לקבוע מדיניות retention ארגונית לפני שימוש בחברה.

## קבלה והפעלה

הקוד זמין ב-PR #2; אישור Code Review אנושי עדיין פתוח. תנאי הפעלה, הגדרת secret, בדיקת מסירה ושרת שאינו נרדם מתוארים ב-production-activation-he.md. אין מסמך זה מאשר שינוי תוכנית בתשלום, הפעלת SMS או פריסה אוטומטית.
