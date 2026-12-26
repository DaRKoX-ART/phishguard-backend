# הפעלת גרסת המועמד בייצור

טיוטת AI לתהליך נבדק ומבוקר. הגרסה נבדקה ב-CI ולא נפרסה במסגרת סגירת הממצאים. המשימה המקורית ביקשה לא לפרוס אוטומטית; אישור סקירה ופריסה אמיתי נותר תנאי.

## לפני פריסה

1. לבצע Code Review אנושי של PR #2, עם דגש על mailQueue.ts, mailWebhook.ts, auth.ts, reports.ts, api.ts ו-.htaccess.
2. לזהות commit קוד שנבדק: d83b66bce222ba350b148afbbf4cfcbf415a27bc, ולבדוק שכל CI של הקוד המיועד עבר. מסמכי ראיות אינם תחליף ל-green checks על קוד שונה.
3. לגבות את Neon ולבצע שחזור בסביבת בדיקה לפי מדיניות הארגון. אין כאן טענה שבוצע שחזור ייצור. הטבלאות החדשות הן mail_content, mail_jobs ו-mail_events; אין בהוספתן מחיקת שדות טופס או directory.
4. לשמור את הגדרות SMS_ENABLED=false, allowlist של דומיינים וכתובות מורשים, APP_URL ו-API_URL. לא להרחיב allowlist לכל gmail.com.
5. לוודא שהשרת נשאר פעיל אם דורשים משלוח מתוזמן רציף. ב-[Render Free](https://render.com/docs/free) שרת עלול להירדם אחרי 15 דקות ללא תנועה; תור DB נשמר, אך לא מתקדם בזמן שינה. אין לשנות מסלול בתשלום בלי אישור.

## רישום webhook ב-Resend

1. אחרי פריסת הנתיב, ליצור webhook ב-Resend לכתובת https://phishguard-api-n793.onrender.com/api/webhooks/resend .
2. לבחור email.delivered, email.bounced, email.complained, email.failed, email.delivery_delayed ו-email.suppressed.
3. להעתיק את Signing Secret ישירות אל משתנה RESEND_WEBHOOK_SECRET ב-Render. לא לשים אותו ב-Git, בקובץ config.js, ב-Hostinger או במסמך. מפתח API לשליחה אינו Signing Secret.
4. API משתמש בגוף הגולמי ובספריית Svix; אין להוסיף proxy שמפרק/מסדר מחדש את JSON לפני האימות.
5. לבדוק ב-Settings שהגדרת delivery_events קיימת. בדיקת מוכנות בודקת קיום הגדרה בלבד; הוכחת אירוע מחייבת webhook אמיתי.

## פריסת זוג גרסאות מתאים

Backend ב-Render מותקן מתוך ענף שאושר; build הוא npm ci ו-start הוא npm start. גרסת Node נדרשת 24 ומעלה. initDb מפעיל את schema; יש לבדוק ש-health מצליח ואת migration logs בלי להדפיס credentials.

Frontend ב-Hostinger נבנה בתיקיית web. חבילת hostinger-public-html.zip מכילה את תוכן dist, לרבות .htaccess ו-config.js. לשמור עותק הגרסה הקיימת ולפרוס את התוכן לשורש public_html לפי מבנה האתר. אין להעלות server/.env, src של השרת, DB או node_modules. לוודא שהשרת והלקוח שייכים לאותה גרסה.

חבילת ה-Frontend המוכנה נלקחה מבניית ענף הסקירה המאומת, ולא מתיקיות archive-preview/restored-preview מקומיות שנשמרו להיסטוריה. דפי preview ישנים אינם חלק מחבילת ההפצה. הכלי build_release_bundle.py מקבל --web-dist לבחירת בנייה מאומתת בלי למחוק תיעוד מקומי.

ב-HTTPS באתר לבדוק שהתגובה כוללת Content-Security-Policy, X-Content-Type-Options ו-Referrer-Policy. קיים גם CSP meta בבנייה כ-fallback. אם API עובר לדומיין אחר, לעדכן יחד את security-policy.ts, .htaccess ו-config.js ולבדוק שוב לפני פריסה.

## בדיקות קבלה אחרי הפריסה

- התחברות, מעבר מסכי SPA, רענון שמנתק ושינוי סיסמה שמבטל token קודם.
- תבנית עריכה, שכפול תבנית בשימוש, RTL בשלוש השפות ו-preview עם תמונות.
- DevTools: submit מתעד אירוע ללא ערכי השדות; בדיקת DB מאמתת directory/events ולא ערכי טופס.
- ליצור רק בהסכמה מפורשת קמפיין בדיקה ניטרלי לכתובת בדיקה מורשית. לבדוק queued → accepted; לאשר provider_message_id, webhook חתום ומצב delivered או סיבת bounce. לא להציג accepted כהוכחה לתיבת Inbox.
- לבדוק Settings → תור משלוח. review פירושו קבלה לא ודאית: לבדוק את לוח המזווד לפני קמפיין חלופי. אין retry עיוור אחרי חלון הספק.
- לבדוק דוח וסינון, הודעת truncation כשצריך וייצוא CSV מלא. דוח של מעל 100,000 שורות דורש סינון נוסף.
- לבצע smoke test אחרי פריסה ולנטר שגיאות, זמני תגובה, quota ותור. לתעד תאריך, commit, בודק ותוצאה אמיתית.

## rollback

להחזיר זוג גרסאות לקוח/שרת קודם אם יש regression. לא למחוק טבלאות תור עם משלוחים שנקלטו אצל ספק, לא למחוק receipts, ולא להפעיל retry גורף. להשאיר מידע אבחוני עד reconciliation. בחזרה לגרסה שאין בה worker, התור נשמר אך אינו מתקדם.

אין כאן חתימת סקירה, אירוע מסירה חיה, שדרוג אירוח או אישור סטודנטים מומצא.
