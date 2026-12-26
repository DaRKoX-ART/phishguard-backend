# התקנה, בדיקות והפרדת סביבות

> טיוטת AI שהכין OpenAI Codex לביקורת הסטודנטים. המלצות, אומדנים וחלוקת תפקידים אינם החלטות צוות מאושרות. תאריך הכנה: 26.12.2026.

## התקנה מקומית בטוחה

Node 24 ומעלה. בעותק המקומי הנוכחי: תיקיית server היא שורש השרת ותיקיית web היא הלקוח. ב-repo המשוחרר שורש ה-repo הוא השרת, ו-web בתוכו.

```powershell
cd phishguard-v2/server
npm ci
npm run typecheck
npm run test:coverage
# להרצה מקומית: העתיקו .env.example ל-.env וערכו מקומית בלבד
npm run dev
```

```powershell
cd phishguard-v2/web
npm ci
npm run dev
# build למסירה
npm run build
```

לבדיקות אין צורך ב-.env, מפתחות או DB חיצוני. הבדיקות מגדירות NODE_ENV=test ו-DATABASE_URL ריק ומשתמשות ב-PGlite memory; קובץ .env מקומי אינו נטען כעת במצב test. יש להשתמש בהזרקות provider מדומות הקיימות בבדיקות. אין להפעיל קמפיין חיצוני במהלך בדיקות.

להדגמה ידנית: סביבת dev חדשה עם DATA_DIR נפרד, DATABASE_URL ריק, MAIL_PROVIDER ללא מפתח ספק, ו-ALLOWED_RECIPIENT_DOMAINS ריק. לבחור delivery=inbox בלבד. סיסמת admin ראשונה מוגדרת מקומית או נוצרת פעם אחת בקונסול המקומי; אין לצלם או לפרסם אותה. לא להשתמש בנתוני ייצור.

## פריסה קיימת

Hostinger מגיש web/dist; Render מפעיל npm start; Neon מחזיק נתונים. סודות נמצאים ב-env של Render וב-.env המקומי המוחרג, ולא בתיק ההגשה. אין להעתיק DATABASE_URL ללקוח או למצגת. SMS_ENABLED=false בפריסה הקודמת. פריסת שינויים חדשים אינה אוטומטית במסגרת משימה זו, בהתאם לתנאי המשתמש.

## קישורים

- אתר: https://phish-guard.tech
- API health: https://phishguard-api-n793.onrender.com/api/health
- מאגר: https://github.com/DaRKoX-ART/phishguard-backend
- Draft PR קיים: https://github.com/DaRKoX-ART/phishguard-backend/pull/1
- מסמך ארכיטקטורה: architecture.md
- API: api-reference.md
- לוח ניהול: https://github.com/DaRKoX-ART/phishguard-backend/issues ; ספרינטים: https://github.com/DaRKoX-ART/phishguard-backend/milestones .

אין להציג פרטי התחברות למנחה בצילום או בדוח. health בודק DB ברגע הבקשה ואינו מוכיח זמינות לאורך זמן.
