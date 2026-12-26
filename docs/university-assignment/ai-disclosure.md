# נספח חובה - שימוש ב-AI

<!-- current-review-start -->
## עדכון טכני נוכחי — כל חמשת הממצאים טופלו

64/64 בדיקות Backend עברו; כיסוי מודולים טעונים: 92.44% שורות, 80.05% ענפים, 84.05% פונקציות. בנוסף עברו 3 בדיקות דפדפן ו-5 בדיקות PostgreSQL. שלושת jobs עברו ב-CI: https://github.com/DaRKoX-ART/phishguard-backend/actions/runs/51969169603. Commit קוד מאומת: d83b66bce222ba350b148afbbf4cfcbf415a27bc.

CR06: תור DB עם leases, תוכן קפוא ו-idempotency; CR08: receipt ואירועי מסירה חתומים; CR10: token בזיכרון, CSP ו-DOMPurify; CR11: בדיקות תחרות אמיתיות; CR12: דוחות מוגבלים ו-CSV זורם. כל 12 הממצאים קיבלו טיפול בענף הסקירה. אין ממצא מבין החמישה שנותר ללא מימוש.

נותרו תנאי הפעלה וקבלה: סקירה אנושית, פריסת אותה גרסה ללקוח ולשרת, הגדרת webhook secret ואימות אירוע מסירה אמיתי, ובחירת אירוח רציף אם נדרשת עבודה ללא שינה. לא בוצעה פריסה ולא הוצאו הוצאות. אין טענה ל-100% אבטחה, מסירה או זמינות. הסקר, Poker והחלטות סטודנטים עדיין דורשים השתתפות אמיתית.

המסמך technical-review-closure-he.md מסכם מימוש, ראיות ומגבלות. production-activation-he.md מכיל הוראות הפעלה. מספרים ישנים וקישורי CI קודמים בפרקים מתארים מדידות היסטוריות; העדכון הנוכחי גובר עליהם.
<!-- current-review-end -->


> טיוטת AI שהכין OpenAI Codex לביקורת הסטודנטים. המלצות, אומדנים וחלוקת תפקידים אינם החלטות צוות מאושרות. תאריך הכנה: 26.12.2026.

זהו גילוי נאות של העבודה הנוכחית ב-Codex ושל גבולות המידע על עבודה קודמת. אין טענה ש״לא השתמשנו ב-AI״. החלטת קבלה/דחייה אנושית נשארת לא מלאה עד שהצוות ממלא אותה. טבלת PDF הרשמית דורשת גם מה דחיתם ולמה, ולכן שדות אלה אינם מומצאים.

| כלי | שלב | מטרה | מיקום | מה הוצע/נוצר | מה הצוות דחה/שינה | למה | מצב סקירה |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OpenAI Codex | ביקורת מקורות | מיפוי PDF רשמי, מקורות קיימים ו-Git | original-materials.md; evidence | טיוטת AI נוצרה; קבצי מקור נשמרו | ממתין החלטת סטודנטים | ממתין | ממתין סקירה |
| OpenAI Codex | מוצר | חזון, 5 סיפורים, MVP, INVEST ו-backlog | product-vision.md; five-user-stories.md; product-backlog.csv | הצעות בלבד, לא מקור אנושי ראשון | ממתין | ממתין | ממתין |
| OpenAI Codex | תכנון | 3 ספרינטים, Poker, תפקידים וסיכונים | sprint-1.md–sprint-3.md; planning-poker.md; risk-register.csv | אומדנים והכרעות לא סופיים | ממתין | ממתין | ממתין |
| OpenAI Codex | מחקר משתמשים | שאלון, תבניות ניתוח ובדיקת שימושיות | user-survey.md; user-testing.md; tools/analyze_university_survey.py | לא נוצרו משתתפים או תשובות | ממתין | ממתין | ממתין |
| OpenAI Codex | קוד T03 | עסקה אטומית ו-row lock בקמפיינים | server/src/db.ts; routes/campaigns.ts; transactions.test.ts | תיקון מקומי שעבר בדיקות | ממתין סקירה אנושית | ממתין | ממתין |
| OpenAI Codex | קוד T06/T18 | תאריכים, גבול סיסמה בבתים ובידוד .env | routes/reports.ts; routes/auth.ts; config.ts; api.test.ts | תיקונים מקומיים; 52/52 עברו | ממתין | ממתין | ממתין |
| OpenAI Codex | QA/CI T09 | הרצות, מדידת כיסוי, בדיקת תלויות ו-workflow | evidence; package.json; .github/workflows/backend-ci.yml | תוצאות מקומיות אמיתיות; remote חדש לא נטען | ממתין | ממתין | ממתין |
| OpenAI Codex | הגשה T15 | דוח עברי, מסמך אישורים, מצגת ומעקב דרישות | final-report-he.md; student-review-and-approval-he.md; presentation-he.md | טיוטות לעריכת הצוות; שותפה ביקשה לערוך מצגת | ממתין | ממתין | ממתין |
| OpenAI Codex | עיצוב והכנה להצגה | עיצוב עברי מודרני ומדריך הסבר בערבית | tools/export_university_report.py; student-explanation-guide-ar.md | עיצוב וקובץ הסבר הוכנו בעקבות בקשת המשתמש | ממתין לביקורת הצוות | ממתין | ממתין |
| AI בהיסטוריה הקודמת | פיתוח קודם | קיימים שינויים מתועדים ב-AI, תבניות ופריסה | docs/AI_DESIGN.md; git-history.txt; שיחת הפרויקט | אין יומן מלא שמוכיח כל prompt היסטורי | נדרשת השלמת הצוות לכלים קודמים | לפי שימוש בפועל | לא הומצא |


השתמשנו ב-Codex לקריאת קוד ומסמכי פרויקט וליצירת תיקונים ותיעוד. לא הוזנו תשובות מזוהות של משתתפים, ולא נוצרו תשובות מלאכותיות. אין לפרסם סודות שנמצאו בסביבת העבודה. קוד AI חייב סימון ai-assisted ב-commit או PR וסקירה אנושית לפי עמוד 1 של המשימה.


## עדכון ראיה מרוחקת מאומתת - 26.12.2026

ריצת GitHub Actions עברה בשלושה jobs: verify, frontend, postgres. 52 בדיקות רגילות עברו ובנפרד בדיקת pg.Pool אחת עברה על PostgreSQL 17 מבודד. קבלת החלטה וסקירת אדם עדיין ממתינות. קישור: https://github.com/DaRKoX-ART/phishguard-backend/actions/runs/51963171319. Commit קוד: 775de07ce86d9da3879747ff8eac561952d3084e. Draft PR: https://github.com/DaRKoX-ART/phishguard-backend/pull/2. אין merge או deployment. תוצאות גולמיות ב-evidence/ci-51963171319.


עדכון מימוש: 32 ישויות נוצרו ואומתו ב-GitHub Issues עם sub-issues ו-Milestones. הקישורים ב-product-backlog.csv וב-management-board.md. כל מצב open וכל הסכמת צוות ממתינה.

## השלמת חמשת הממצאים בעזרת Codex

Codex מימש outbox וחתימות בעזרת ספריית Svix קיימת, token בזיכרון ו-CSP/DOMPurify, בדיקות תחרות ו-SQL aggregation/CSV streaming. ההחלטה לא לבצע SMTP retry לא ודאי ולא להשתמש ב-third-party cookies מתועדת כחלופה הנדסית. נפסלה הבטחה ל-exactly-once מעבר לחלון הספק ול-100% אבטחה. הבדיקות אוטומטיות; אין לייחס אותן ל-Code Review אנושי. כל בחירת הסטודנטים עדיין פתוחה.
