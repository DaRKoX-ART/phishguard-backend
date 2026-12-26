# ביקורת מצב הפרויקט - קיים, חלקי וחסר

> טיוטת AI שהכין OpenAI Codex לביקורת הסטודנטים. המלצות, אומדנים וחלוקת תפקידים אינם החלטות צוות מאושרות. תאריך הכנה: 26.12.2026.

| תחום | מצב מאומת | ראיה / גבול |
| --- | --- | --- |
| Frontend | React/TS, מסכי עובדים, קמפיינים, תבניות, AI, דוחות והגדרות | web/src/pages; build מקומי עבר |
| Backend ו-API | Express/TS עם Zod, JWT ו-RBAC | server/src/app.ts, routes; 52 בדיקות |
| DB | PostgreSQL ייצור; PGlite מקומי; 6 טבלאות מרכזיות | schema.sql; עסקה חדשה נבדקה ב-PGlite |
| ארגונים וחברות | התקנה לארגון יחיד בלבד | אין tenant_id, signup או isolated org API |
| עובדים | CRUD/CSV ושפות | employees.ts; אין אנונימיזציה מלאה של directory |
| קמפיינים | טיוטה, תזמון, הפעלה, סיום ונמענים אישיים | campaigns.ts; אין durable outbox |
| Email | Resend ו-SMTP בקוד; קבלת דוא״ל אמיתית אושרה בשיחה קודמת | hosted-mail-test.json; אינו full live campaign evidence |
| SMS | הושבת לפי בקשת המשתמש | email-only-live.json; קוד היסטורי נשאר אופציונלי |
| Templates | HTML עריך, sanitation, preview, שמות אישיים | templates.ts/render.ts; אין גרסאות immutable |
| AI | Gemini text/vision, adapters ופעילות metadata | ai.ts/tests; אין הבטחת דיוק חזותי 100% |
| דוחות | CSV וסינון, risk ומגמות | reports.ts; PDF באמצעות print, לא renderer שרת |
| פרטיות | אין שמירת ערכי טופס מדומה | Recipient.tsx/tracking.ts; יש PII של directory |
| בדיקות | יחידה + API integration; כיסוי Backend נמדד | אין frontend browser automation או tenant tests |
| CI | קיים workflow ושמורה ראיה היסטורית | הרחבת כיסוי/audit מקומית; אין להמציא ריצה מרוחקת חדשה |
| Hosting | Hostinger / Render / Neon לפי ראיות פריסה קודמות | צילום מצב 16.12 אינו בדיקת live חדשה ב-26.12 |
| אקדמיה | מקורות ישנים וטפסי הגשה; חבילה חדשה נכתבה | סקר, Poker, אישורים ו-human review עוד נדרשים |


## צילום מצב היסטורי ולא מדידה חיה חדשה

הראיה current-project-audit.json מ-16.12.2026 מתעדת 6 עובדים, 46 תבניות, קמפיין פנימי אחד ו-0 קמפייני email. 45 תבניות באנגלית ואחת בערבית, ללא עברית. עשר כותרות מתחילות ברכת שם. אין לשנות נתוני ייצור כדי לייפות מדדי הגשה. אין להציג ארבעה recipients שנשלחו לתיבה פנימית כארבע הודעות Gmail.

## פעולה מומלצת לפי סדר

להשלים סקירת תיקונים ו-CI; לאשר MVP לארגון יחיד; לאסוף משוב והערכות אמיתיות; לאמת תרחיש מלא עם מידע סינתטי; להחליט אמינות תור ותבניות; להשלים אסמכתאות ושדות אנושיים בדוח. ממצאים טכניים מפורטים ב-code-review.md.


## עדכון ראיה מרוחקת מאומתת - 26.12.2026

ריצת GitHub Actions עברה בשלושה jobs: verify, frontend, postgres. 52 בדיקות רגילות עברו ובנפרד בדיקת pg.Pool אחת עברה על PostgreSQL 17 מבודד. קבלת החלטה וסקירת אדם עדיין ממתינות. קישור: https://github.com/DaRKoX-ART/phishguard-backend/actions/runs/51963171319. Commit קוד: 775de07ce86d9da3879747ff8eac561952d3084e. Draft PR: https://github.com/DaRKoX-ART/phishguard-backend/pull/2. אין merge או deployment. תוצאות גולמיות ב-evidence/ci-51963171319.
