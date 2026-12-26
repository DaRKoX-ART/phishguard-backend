# תיעוד API לשחזור ולסקירה

> טיוטת AI שהכין OpenAI Codex לביקורת הסטודנטים. המלצות, אומדנים וחלוקת תפקידים אינם החלטות צוות מאושרות. תאריך הכנה: 26.12.2026.

Base URL מקומי: `http://localhost:4000/api`. Base URL ייצור: `https://phishguard-api-n793.onrender.com/api`. כל המזהים חיוביים. בקשות שינוי JSON; שגיאה מחזירה `{error: string}`. נדרשת כותרת Authorization: Bearer עבור מסלולי ניהול. זו סקירת חוזים מרכזיים; סכמות השדות המלאות נמצאות ב-server/src/routes.

| שיטה | נתיב | הרשאה | חוזה וחריגים |
| --- | --- | --- | --- |
| POST | /auth/login | ציבורי + rate limit | email,password; מחזיר token,user; 401/429 |
| GET / POST | /employees | Admin/HR לקריאה; Admin לשינוי | directory וייבוא /employees/import; שגיאות שורה |
| GET / POST / PUT / DELETE | /templates | Admin/HR לקריאה; Admin לשינוי | HTML מסונן, lang ו-placeholder; 400/409 |
| POST | /templates/:id/preview | Admin/HR | employee_id; HTML אישי ללא אירוע |
| GET / POST / PUT / DELETE | /campaigns | Admin/HR לקריאה; Admin לשינוי | שם, תבנית, delivery, employee_ids; 400/409 |
| POST | /campaigns/:id/launch /complete | Admin | מעבר מצב; 409 למעבר לא תקין |
| GET | /reports /reports/export.csv | Admin/HR | campaign,department,employee,from,to; 400 לטווח הפוך |
| GET | /inbox | Admin/Employee | Admin בוחר employee; עובד לפי email |
| GET / POST | /t/:token /t/:token/:stage | token תרגול | אירועים ללא ערכי שדות; 404 לקישור לא תקין |
| POST | /ai/assist | Admin/HR | task ושיחה ותמונה בהתאם ל-Zod; 400/503; אין הפעלה |
| GET | /operations/readiness | Admin | דוח מוכנות ללא secrets |
| GET | /health | ציבורי | status/database; אינו SLA |
