# CI/CD - ריצה אמיתית מאומתת ללא פריסה

> טיוטת AI שהכין OpenAI Codex לביקורת הסטודנטים. המלצות, אומדנים וחלוקת תפקידים אינם החלטות צוות מאושרות. תאריך הכנה: 26.12.2026.

קישור הריצה הנוכחית: https://github.com/DaRKoX-ART/phishguard-backend/actions/runs/51969169603. Commit הקוד: `d83b66bce222ba350b148afbbf4cfcbf415a27bc`. שלושת jobs הסתיימו בהצלחה. קישור סקירה: https://github.com/DaRKoX-ART/phishguard-backend/pull/2. ראיות CI קודמות נשמרות כהיסטוריה בלבד.

| Job | מה רץ | תוצאה |
| --- | --- | --- |
| verify | npm ci; typecheck; 64 tests + loaded-module coverage; npm audit | 64/64 עברו, דוח TAP נשמר |
| frontend | TypeScript + Vite build; Chromium security; npm audit | 3/3 בדיקות דפדפן עברו |
| postgres | PostgreSQL 17 זמני; rollback/concurrency/leases; benchmark | 5/5 בדיקות ו-52,500 שורות סינתטיות; schemas נמחקו |


ה-workflow נמצא ב-.github/workflows/backend-ci.yml. הוא דורש הרשאות contents:read בלבד, לא משתמש בסודות ספק ולא מכיל deployment job. דוח TAP עולה כ-artifact עם always גם אם בדיקה תיכשל. npm audit --audit-level=high חוסם מיזוג על ממצא מעל הסף. אין לטעון ש-npm audit הוא בדיקת חדירה.

ב-PR מריצים את שלושת jobs. בתיקיית השרת מריצים מקומית npm run typecheck ו-npm run test:coverage; ב-web npm run build. לבדיקת PostgreSQL בנפרד מגדירים TEST_POSTGRES_URL לשירות זמני בלבד ומריצים npm run test:postgres. הסקריפט יוצר schema עם שם אקראי ומסיר רק אותו. אין להשתמש ב-URL ייצור.

כיסוי מקומי של מודולים טעונים נשמר בנפרד. בדיקות תחרות ובדיקות אבטחה בדפדפן קיימות; E2E של האתר החי, Code Review אנושי והפעלת ייצור עדיין נדרשים. פריסה אוטומטית לא נעשתה.
