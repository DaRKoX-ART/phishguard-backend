# נספח חובה - שימוש ב-AI

<!-- current-review-start -->
## עדכון גרסת הסקירה הנוכחית

עדכון זה גובר על המספרים ההיסטוריים בפרקים ובקישורי CI קודמים. בריצה המקומית הנוכחית: 54/54 בדיקות עברו, ללא כישלונות. כיסוי מודולי Backend טעונים: 91.97% שורות, 80.12% ענפים, 83.56% פונקציות. Typecheck ובניית Frontend עברו. ראיות: evidence/backend-tests.tap, backend-typecheck-current.txt, frontend-build-current.txt.

תוקנו בענף הסקירה CR05 (ביטול sessions בשינוי סיסמה), CR07 (הגנת תבנית בשימוש ושכפול לעריכה), CR09 (מניעת מחיקת עובד המשנה היסטוריית קמפיין). יחד עם CR01–CR04 יש שבעה ממצאים שטופלו. נוספו מיגרציות DB; לא הופעלו בייצור.

חמישה ממצאים נותרו פתוחים: CR06 תור משלוח עמיד ומניעת כפילות לאחר crash; CR08 מזהה ספק ו-webhook מסירה חתום; CR10 החלטת session/CSP ובדיקת דפדפן; CR11 מבחן תחרות PostgreSQL ייעודי; CR12 מדידת דוחות בנפח גדול. אין טענה שהמערכת מוכנה לכל חברה או שכל חוב טכני נפתר.

הטופס student-team-workbook-he.html מאפשר רישום פגישה אמיתית, אומדנים עצמאיים, דיון והחלטות והורדת JSON מקומי. אין תשובות, קולות או אישורים ממולאים. הסקר, בדיקות המשתמשים, סקירת אדם, תובנה מהכיתה ואישור החלטות עדיין דורשים השתתפות אמיתית. הוראות המעבר לייצור ב-review-release-checklist-he.md.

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
