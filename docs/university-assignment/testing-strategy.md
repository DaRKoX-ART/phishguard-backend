# אסטרטגיית בדיקות לפי הפירמידה

> טיוטת AI שהכין OpenAI Codex לביקורת הסטודנטים. המלצות, אומדנים וחלוקת תפקידים אינם החלטות צוות מאושרות. תאריך הכנה: 26.12.2026.

## יחידה

Node built-in test runner עם assert. מקרי חישוב risk, escaping, placeholders, CSV, JSON ספק, חיתוך תמונה ומדידות layout. יתרון: בדיקות דטרמיניסטיות בלי ספק חיצוני. הקבצים unit.test.ts, imageAssets.test.ts ו-measuredLayout.test.ts הם דוגמאות קיימות.

## אינטגרציה

Express אמיתי על port אקראי מול PGlite memory. בדיקות login, הרשאות, CSV, CRUD, תזמון, תזכורת, התאמה אישית, דוחות ושרשרת אירועים. provider overrides תופסים דוא״ל/SMS במקום לשלוח. נבדקו rollback/commit, outbox, crash/retry ו-webhook חתום. ב-PostgreSQL 17 נבדקו edit/launch בשני סדרים, PUT אמיתי שממתין לנעילה ושני workers שמשתפים תור. חמש בדיקות PostgreSQL עברו ב-CI, כולל suite.

## מערכת ו-E2E

קיים תרחיש API מלא ושלוש בדיקות Chromium לחסימת script/connect, session בזיכרון ו-HTML עריך ללא רכיבים פעילים. תעבורת API בבדיקות הדפדפן מדומה במפורש; אלו אינן בדיקות מול השרת החי. תוכנית בדיקת המשתמשים וההדגמה משלימה בדיקת UI אנושית. נגישות מקיפה, דפדפנים נוספים, cold start ושחזור גיבוי עדיין דורשים בדיקה. benchmark נפרד בדק דוחות ו-CSV על 52,500 שורות סינתטיות ב-PostgreSQL.

## בידוד חברות ואבטחה

אין מודל multi-tenant. יש בדיקות roles ובעלות תיבת עובד, ולא בדיקות בידוד חברות מומצאות. אם יאושר SaaS בעתיד, tenant_id, בעלות משאבים ו-tests של cross-tenant יהיו תנאי מקדים לשחרור. בדיקות תלויות npm audit הן snapshot בלבד. תוקנו validation של סיסמה בבתים, טווח תאריכים ובידוד .env בבדיקות.

## הרצה ורגרסיה

`npm run typecheck`, `npm run test:coverage` בשרת; `npm run build` ב-web; `npm audit --json` בשניהם. דוח TAP וכיסוי נשמרים ב-evidence. יש לקרוא את קוד היציאה; הודעת HttpError לוגית בתסריט כשל צפוי אינה כשלעצמה כישלון בדיקה. אין ספקים חיים במהלך ההרצה ואין נתוני לקוחות.
