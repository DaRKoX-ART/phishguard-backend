# אסטרטגיית בדיקות לפי הפירמידה

> טיוטת AI שהכין OpenAI Codex לביקורת הסטודנטים. המלצות, אומדנים וחלוקת תפקידים אינם החלטות צוות מאושרות. תאריך הכנה: 26.12.2026.

## יחידה

Node built-in test runner עם assert. מקרי חישוב risk, escaping, placeholders, CSV, JSON ספק, חיתוך תמונה ומדידות layout. יתרון: בדיקות דטרמיניסטיות בלי ספק חיצוני. הקבצים unit.test.ts, imageAssets.test.ts ו-measuredLayout.test.ts הם דוגמאות קיימות.

## אינטגרציה

Express אמיתי על port אקראי מול PGlite memory. בדיקות login, הרשאות, CSV, CRUD, תזמון, תזכורת, התאמה אישית, דוחות ושרשרת אירועים. provider overrides תופסים דוא״ל/SMS במקום לשלוח. בדיקת transactions.test.ts החדשה מכשילה החלפת נמענים אחרי שינוי ושני inserts ומוודאת rollback לשם ולטוקן המקוריים, וכן commit מוצלח. זו בדיקת PGlite; בנוסף נוספה בדיקת pg.Pool ל-rollback/commit ועברה ב-CI עם PostgreSQL 17. מבחן race ייעודי עדיין חסר.

## מערכת ו-E2E

קיים תרחיש API מלא, אך אין כרגע אוטומציית דפדפן מקיפה. תוכנית בדיקת המשתמשים וההדגמה משלימה בדיקת UI אנושית. אין להציג בדיקת API כ-E2E דפדפן. בדיקות נגישות, דפדפנים, cold start, תור רב-instance ושחזור גיבוי טרם אומתו בחבילה הנוכחית.

## בידוד חברות ואבטחה

אין מודל multi-tenant. יש בדיקות roles ובעלות תיבת עובד, ולא בדיקות בידוד חברות מומצאות. אם יאושר SaaS בעתיד, tenant_id, בעלות משאבים ו-tests של cross-tenant יהיו תנאי מקדים לשחרור. בדיקות תלויות npm audit הן snapshot בלבד. תוקנו validation של סיסמה בבתים, טווח תאריכים ובידוד .env בבדיקות.

## הרצה ורגרסיה

`npm run typecheck`, `npm run test:coverage` בשרת; `npm run build` ב-web; `npm audit --json` בשניהם. דוח TAP וכיסוי נשמרים ב-evidence. יש לקרוא את קוד היציאה; הודעת HttpError לוגית בתסריט כשל צפוי אינה כשלעצמה כישלון בדיקה. אין ספקים חיים במהלך ההרצה ואין נתוני לקוחות.
