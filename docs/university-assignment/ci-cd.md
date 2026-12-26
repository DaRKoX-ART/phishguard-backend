# CI/CD - ריצה אמיתית מאומתת ללא פריסה

> טיוטת AI שהכין OpenAI Codex לביקורת הסטודנטים. המלצות, אומדנים וחלוקת תפקידים אינם החלטות צוות מאושרות. תאריך הכנה: 26.12.2026.

קישור הריצה: https://github.com/DaRKoX-ART/phishguard-backend/actions/runs/51963171319. Commit הקוד: `775de07ce86d9da3879747ff8eac561952d3084e`. הריצה הסתיימה בהצלחה ב-26.12.2026. קישור סקירה: https://github.com/DaRKoX-ART/phishguard-backend/pull/2.

| Job | מה רץ | תוצאה |
| --- | --- | --- |
| verify | npm ci; typecheck; 52 tests + loaded-module coverage; npm audit | הצלחה, דוח TAP נשמר |
| frontend | npm ci; TypeScript + Vite build; npm audit | הצלחה |
| postgres | PostgreSQL 17 זמני; npm ci; test:postgres | בדיקת rollback/commit אחת עברה, schema סינתטי נמחק |


ה-workflow נמצא ב-.github/workflows/backend-ci.yml. הוא דורש הרשאות contents:read בלבד, לא משתמש בסודות ספק ולא מכיל deployment job. דוח TAP עולה כ-artifact עם always גם אם בדיקה תיכשל. npm audit --audit-level=high חוסם מיזוג על ממצא מעל הסף. אין לטעון ש-npm audit הוא בדיקת חדירה.

ב-PR מריצים את שלושת jobs. בתיקיית השרת מריצים מקומית npm run typecheck ו-npm run test:coverage; ב-web npm run build. לבדיקת PostgreSQL בנפרד מגדירים TEST_POSTGRES_URL לשירות זמני בלבד ומריצים npm run test:postgres. הסקריפט יוצר schema עם שם אקראי ומסיר רק אותו. אין להשתמש ב-URL ייצור.

כיסוי מקומי של מודולים טעונים נשמר בנפרד, ואין סף כיסוי מאולץ שהוצג כעבר. PostgreSQL concurrency ו-E2E דפדפן נשארו תחומי הרחבה. Human Code Review עדיין נדרש. פריסה אוטומטית לא נעשתה.
