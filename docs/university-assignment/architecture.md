# ארכיטקטורה בפועל, רכיבים, ERD וזרימות

> טיוטת AI שהכין OpenAI Codex לביקורת הסטודנטים. המלצות, אומדנים וחלוקת תפקידים אינם החלטות צוות מאושרות. תאריך הכנה: 26.12.2026.

## פריסה ורכיבים

Frontend סטטי ב-Hostinger: https://phish-guard.tech. Backend ב-Render: https://phishguard-api-n793.onrender.com. DB מנוהל ב-Neon, PostgreSQL בסכמת phishguard_v2. כתובת התחברות מלאה ומפתחות אינם מופיעים במסמך.

```mermaid
flowchart LR
 B[Browser: Admin / HR / Employee] -->|HTTPS| F[Hostinger: React + Vite]
 F -->|REST + Bearer JWT| A[Render: Express API]
 A --> D[(Neon PostgreSQL)]
 A -->|HTTPS send| R[Resend]
 A -->|aggregate context / authorized image| G[Google Gemini]
 S[In-process scheduler: 30 seconds] --> A
 T[Test runner] --> P[(PGlite memory)]
```

```mermaid
flowchart TD
 UI[React pages + memory token] --> HTTP[api.ts request wrapper]
 HTTP --> ROUTES[Express routes + auth + Zod]
 ROUTES --> DOMAIN[delivery / render / stats / ai]
 ROUTES --> DB[db.ts query + transaction]
 DOMAIN --> DB
 DOMAIN --> ADAPTER[mailer / SMS dormant / AI transport]
```

## ERD

```mermaid
erDiagram
 TEMPLATES ||--o{ CAMPAIGNS : base_template
 TEMPLATES ||--o{ RECIPIENTS : language_variant
 CAMPAIGNS ||--o{ RECIPIENTS : contains
 EMPLOYEES ||--o{ RECIPIENTS : targeted
 USERS ||--o{ AI_ACTIVITY : performs
 CAMPAIGNS ||--o{ MAIL_CONTENT : freezes
 TEMPLATES ||--o{ MAIL_CONTENT : snapshots
 MAIL_CONTENT ||--o{ MAIL_JOBS : supplies
 RECIPIENTS ||--o{ MAIL_JOBS : delivery
 MAIL_EVENTS }o..o{ MAIL_JOBS : provider_message_id_logical
```

users שומר id, email, name, password_hash, role. employees שומר שם, דוא״ל, מחלקה, שפה ופרטי קשר אופציונליים. templates שומר HTML, נושא ונתוני הדרכה. campaigns שומר תבנית, ערוץ ומצב. recipients שומר FK, token ייחודי וחותמות זמן. ai_activity שומר metadata של משימה ותוצאה. אין טבלת חברות ו-tenant_id. בדיקות בידוד חברות אינן חלות על המודל הנוכחי ואין לטעון שעברו.

## זרימת אימות והרשאה

```mermaid
sequenceDiagram
 participant U as Browser
 participant A as Express
 participant D as Database
 U->>A: POST /auth/login (credentials)
 A->>D: user by normalized email
 A->>A: bcrypt compare
 A-->>U: JWT exp 30m + auth_version + user
 U->>A: Authorization Bearer JWT
 A->>A: verify HS256
 A->>D: reload current role
 A-->>U: allow or 401/403
```

בגרסת הסקירה JWT נשמר בזיכרון בלבד, עד 30 דקות. רענון הדף מנתק. השרת מאמת גם auth_version; שינוי סיסמה מבטל טוקנים קודמים. CSP ו-DOMPurify מצמצמים XSS; אין HttpOnly cookie, MFA או שחזור עצמי. CORS אינו תחליף להרשאה.

| קבוצה | Admin | HR | Employee / public token |
| --- | --- | --- | --- |
| עובדים, תבניות, קמפיינים | קריאה/כתיבה | קריאה | ללא ניהול |
| משתמשים והגדרות תפעול | מותר | אסור | אסור |
| דוחות ו-AI | מותר | מותר | אסור |
| תיבת הדרכה | בחירת עובד | אסור | תיבה אישית לפי email |
| אירועי תרגול ציבוריים | קישור אישי | קישור אישי | token אקראי ייעודי; אין סמכות ניהול |


## זרימת נתונים ופרטיות

מנהל בוחר עובדים ותבנית. השרת מייצר token ייחודי לכל עובד, ושומר קמפיין ונמענים בעסקה אטומית בגרסה המקומית החדשה. עובד מקבל גרסת שפה אם קיימת, אחרת תבנית בסיס. mailer משתמש בשולח האמיתי מה-config וב-allowlist. לאחר קבלת ספק נרשם sent_at. הלקוח מתעד אירועים ומאפס את הטופס בלי לשלוח ערכי שדות. השרת מתעלם מערכי גוף לאירוע submit. שמות עובדים ודוא״ל כן נשמרים. AI מקבל נתונים מצרפיים, שיחה, תבנית נבחרת ותמונה אופציונלית, ולכן יש להימנע מתוכן מזהה בצילום.

## גבולות

תור הדוא״ל ותוכן השליחה נשמרים ב-PostgreSQL; worker משתמש ב-lease ובמפתח idempotency. mail_events שומר metadata חתום ומשויך ל-mail_jobs לפי provider_message_id, ללא FK כדי לאפשר webhook מוקדם. המתזמן עדיין דורש שרת פעיל; שינה דוחה את העבודה אך אינה מוחקת את התור. אין בידוד חברות, ו-SMS כבוי. הגרסה טרם נפרסה. ראו production-activation-he.md.
