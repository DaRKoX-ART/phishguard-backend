# דשבורד איכות והתקדמות מבוסס ראיות

> טיוטת AI שהכין OpenAI Codex לביקורת הסטודנטים. המלצות, אומדנים וחלוקת תפקידים אינם החלטות צוות מאושרות. תאריך הכנה: 26.12.2026.

| מדד | ערך | גבול |
| --- | --- | --- |
| Tests discovered / executed | 52 | Node tests מקומיים |
| Passed / failed | 52 / 0 | לא קמפיינים אמיתיים |
| כיסוי שורות / ענפים / פונקציות | 91.35% / 80.03% / 82.59% | מודולי Backend טעונים בלבד |
| Backend typecheck / Frontend build | עבר / עבר | תוצאות מקומיות ב-evidence |
| npm audit Backend / Frontend | 0 / 0 | snapshot תלויות בלבד |
| ממצאי review מקומיים שתוקנו | 4 | CR01–CR04 |
| ממצאים/פערים פתוחים | 8 | ממצאי review, לא incidents בייצור |
| חומרת ממצאים פתוחים | {"קריטית": 0, "גבוהה": 2, "בינונית": 5, "נמוכה": 1} | הערכה הנדסית, כולל פערי ארכיטקטורה ובדיקות |
| CI לגרסה החדשה | עבר ב-GitHub Actions | שלושת jobs עברו ב-26.12.2026, עם ראיה מרוחקת |
| התקדמות ספרינט / velocity | לא מדיד | אין baseline SP ותאריכי צוות |
| Survey / usability | ממתין | אין תגובות מומצאות |
| Burndown | תבנית ריקה | אין נקודות היסטוריות מומצאות |

תרשימי איכות אמת ותבניות תרשימי סקר/burndown נמצאים ב-charts. תבניות מציגות ״ממתין לנתונים״ ללא קו ביצוע. אין צבירת Done אקדמי על בסיס עצם יצירת המסמכים.


## עדכון ראיה מרוחקת מאומתת - 26.12.2026

ריצת GitHub Actions עברה בשלושה jobs: verify, frontend, postgres. 52 בדיקות רגילות עברו ובנפרד בדיקת pg.Pool אחת עברה על PostgreSQL 17 מבודד. קבלת החלטה וסקירת אדם עדיין ממתינות. קישור: https://github.com/DaRKoX-ART/phishguard-backend/actions/runs/51963171319. Commit קוד: 775de07ce86d9da3879747ff8eac561952d3084e. Draft PR: https://github.com/DaRKoX-ART/phishguard-backend/pull/2. אין merge או deployment. תוצאות גולמיות ב-evidence/ci-51963171319.
