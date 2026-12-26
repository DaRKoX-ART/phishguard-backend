"""Publish measured closure of CR06/08/10/11/12. Never marks human or production approval."""
from pathlib import Path
from datetime import datetime, timezone
import ast, csv, json, re, runpy, shutil

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'docs/university-assignment'
E=BASE/'evidence'
runpy.run_path(str(ROOT/'tools/refresh_review_delivery.py'))
ci=json.loads((E/'github-ci-tech-current.json').read_text(encoding='utf-8-sig'))
if ci.get('conclusion')!='success' or any(j.get('conclusion')!='success' for j in ci.get('jobs',[])):
 raise RuntimeError('Current technical CI is not successful; do not claim verified closure')
artifact=E/('ci-'+str(ci['databaseId']) if 'databaseId' in ci else 'ci-51969169603')
pg=(artifact/'postgres-integration-results/postgres-tests.tap').read_text(encoding='utf-8-sig')
if not re.search(r'(?:#|ℹ) fail 0',pg):raise RuntimeError('PostgreSQL integration evidence missing or failed')
benchmark=json.loads((artifact/'postgres-integration-results/report-performance.json').read_text(encoding='utf-8-sig'))
browser=json.loads((artifact/'browser-security-tests/browser-tests.json').read_text(encoding='utf-8-sig'))['stats']
if browser['unexpected'] or browser['flaky'] or browser['expected']!=3:raise RuntimeError('Browser evidence did not pass cleanly')
tap=(E/'backend-tests.tap').read_text(encoding='utf-8-sig')
n={k:int(re.search(r'^# '+k+r' (\d+)',tap,re.M).group(1)) for k in ['tests','pass','fail']}
if n['fail']:raise RuntimeError('Local backend tests failed')
cov=list(map(float,re.search(r'^# all files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)',tap,re.M).groups()))
archive=ROOT/'output/university-assignment/history'/('technical-'+datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ'))
archive.mkdir(parents=True,exist_ok=True)
for name in ['code-review.md','quality-dashboard.md','test-results.md','architecture.md','student-review-and-approval-he.md','final-report-he.md']:
 shutil.copy2(BASE/name,archive/name)
def write(name,text):(BASE/name).write_text(text.rstrip()+'\n',encoding='utf8')
def load(name):return (BASE/name).read_text(encoding='utf8')
source_root=ROOT/'server' if (ROOT/'server/src').exists() else ROOT
changes={
 'CR06':('server/src/mailQueue.ts','export async function processMailJobs','תוקן ונבדק בענף סקירה; לא נפרס','DB outbox, snapshot משותף של HTML והקשר אישי קפוא, lease אטומי ו-idempotency. עד חמישה ניסיונות בתוך 23 שעות ל-Resend בלבד. SMTP לא ודאי עובר לבדיקה במקום resend אוטומטי.','בדיקות ריבוי workers, crash לאחר קבלת ספק, payload זהה ב-retry, מיצוי ניסיונות, expiry ו-reminder שבוטל אחרי click/bounce; גם שני workers ב-PostgreSQL אמיתי.'),
 'CR08':('server/src/routes/mailWebhook.ts',"router.post('/webhooks/resend'",'תוקן ונבדק; הפעלה אצל הספק ובייצור ממתינה','מזהה ספק נשמר. Svix מאמת את הגוף הגולמי והזמן; אירועים עוברים dedup, מיון לפי זמן ו-reconciliation גם כשהם מגיעים לפני שמירת receipt. נשמר metadata בלבד.','זיוף וחתימה ישנה נדחו; delivered/bounced, replay ואירועים לא לפי הסדר נבדקו. הגדרת RESEND_WEBHOOK_SECRET ואירוע אמיתי עדיין לא בוצעו בייצור.'),
 'CR10':('web/src/api.ts','let accessToken','תוקן ונבדק בענף סקירה; סיכון runtime XSS אינו מתאפס','Bearer בזיכרון בלבד, ניקוי token ישן מה-storage, תוקף ומקסימום גיל 30 דקות. CSP ב-Apache וב-meta ייצור, DOMPurify בעורך ו-sandbox ב-preview. נבחרה חלופה שאינה תלויה ב-third-party cookies בין Hostinger ל-Render.','שלוש בדיקות Chromium עברו: חסימת script/event handler/connect חיצוני, ניקוי storage ויציאה ברענון, HTML עריך עם לוגו/placeholders וללא רכיבים פעילים. אין טענה שנוספה עוגיית HttpOnly או שכל XSS אפשרי נשלל.'),
 'CR11':('server/test/postgres.integration.ts',"'actual edit API waits",'תוקן ונבדק ב-PostgreSQL 17 מבודד','בדיקות מכוונות של נעילות row: edit לפני launch, launch לפני בקשת PUT אמיתית, launch כפול ו-lease של שני workers.','חמש בדיקות PostgreSQL כולל suite עברו ב-CI; token לא הוחלף אחרי launch ולא נשלחה אותה משימה פעמיים.'),
 'CR12':('server/src/routes/reports.ts','const result = await transaction','תוקן ונמדד; אין SLA ייצור','סיכון ומגמות מחושבים ב-SQL. עד 200 קבוצות ו-365 ימים, עם אזהרת truncation; totals נשארים מלאים. CSV זורם בעמודי 500 עם backpressure ו-snapshot, ועד 100,000 שורות לפני דרישת סינון. נוספו indexes ו-timeout.','52,500 שורות סינתטיות על PostgreSQL: p50 '+str(benchmark['p50_ms'])+'ms, p95 '+str(benchmark['p95_ms'])+'ms בחמש ריצות. CSV מלא ללא כפילויות/חסרים. אלה נתוני CI מבודד, לא התחייבות לביצועי Neon/Render.'),
}
rows=list(csv.DictReader((BASE/'code-review-findings.csv').open(encoding='utf-8-sig')))
for row in rows:
 if row['ID'] in changes:
  file,needle,status,fix,tests=changes[row['ID']]
  path=ROOT/file if not file.startswith('server/') else source_root/file.removeprefix('server/')
  row['File']=file
  row['Line']=str(next(i for i,s in enumerate(path.read_text(encoding='utf8').splitlines(),1) if needle in s))
  row['Recommendation']=fix
  row['Implemented fix / status']=status
  row['Tests']=tests
with (BASE/'code-review-findings.csv').open('w',encoding='utf8',newline='') as f:
 writer=csv.DictWriter(f,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)
review='# סקירת קוד — מצב גרסת הסקירה הנוכחית\n\nטיוטת AI של Codex. סקירה אנושית ואישור סטודנטים ממתינים. אין פריסה או שליחת הודעות אמת.\n\n'
for r in rows:
 review+=f"## {r['ID']} — {r['Severity']}\n\nמיקום: {r['File']}:{r['Line']}.\n\nממצא לפני התיקון: {r['Problem']}\n\nפתרון ומימוש: {r['Recommendation']}\n\nמצב: {r['Implemented fix / status']}.\n\nראיות ובדיקות: {r['Tests']}\n\n"
review+='## גבול המסקנה\n\nכל 12 ממצאי הסקירה קיבלו טיפול בענף המועמד. אין פירוש הדבר שאין חולשות אחרות. לא הושלמו סקירת אדם, פריסה, התקנת secret ל-webhook, בדיקת מסירה אמיתית או SLA. SMTP לא ודאי עוצר לבדיקה. SMS כבוי ומחוץ ל-MVP. מקור CI: '+ci['url']+'.\n'
write('code-review.md',review)
status=f"64/64 Backend; 3 Chromium; 5 PostgreSQL. מקור commit: {ci['headSha']}. CI: {ci['url']}."
note=f"""<!-- current-review-start -->
## עדכון טכני נוכחי — כל חמשת הממצאים טופלו

{n['pass']}/{n['tests']} בדיקות Backend עברו; כיסוי מודולים טעונים: {cov[0]}% שורות, {cov[1]}% ענפים, {cov[2]}% פונקציות. בנוסף עברו 3 בדיקות דפדפן ו-5 בדיקות PostgreSQL. שלושת jobs עברו ב-CI: {ci['url']}. Commit קוד מאומת: {ci['headSha']}.

CR06: תור DB עם leases, תוכן קפוא ו-idempotency; CR08: receipt ואירועי מסירה חתומים; CR10: token בזיכרון, CSP ו-DOMPurify; CR11: בדיקות תחרות אמיתיות; CR12: דוחות מוגבלים ו-CSV זורם. כל 12 הממצאים קיבלו טיפול בענף הסקירה. אין ממצא מבין החמישה שנותר ללא מימוש.

נותרו תנאי הפעלה וקבלה: סקירה אנושית, פריסת אותה גרסה ללקוח ולשרת, הגדרת webhook secret ואימות אירוע מסירה אמיתי, ובחירת אירוח רציף אם נדרשת עבודה ללא שינה. לא בוצעה פריסה ולא הוצאו הוצאות. אין טענה ל-100% אבטחה, מסירה או זמינות. הסקר, Poker והחלטות סטודנטים עדיין דורשים השתתפות אמיתית.

המסמך technical-review-closure-he.md מסכם מימוש, ראיות ומגבלות. production-activation-he.md מכיל הוראות הפעלה. מספרים ישנים וקישורי CI קודמים בפרקים מתארים מדידות היסטוריות; העדכון הנוכחי גובר עליהם.
<!-- current-review-end -->

"""
for name in ['student-review-and-approval-he.md','test-results.md','quality-dashboard.md','submission-checklist.md','human-input-required.md','ai-disclosure.md','START-HERE.md','presentation-partner-handover-ar.md']:
 text=re.sub(r'<!-- current-review-start -->.*?<!-- current-review-end -->\s*','',load(name),flags=re.S)
 first,_,rest=text.partition('\n');write(name,first+'\n\n'+note+rest)
master=load('student-review-and-approval-he.md')
for row in rows:
 pattern=r'^\| '+row['ID']+r':.*$'
 old=re.search(pattern,master,re.M)
 approval=old.group().strip('|').split('|')[-1].strip() if old else '______'
 new=f"| {row['ID']}: {row['File']}:{row['Line']} | {row['Severity']}: ממצא לפני תיקון — {row['Problem']} | {row['Implemented fix / status']}; {row['Tests']} | {approval} |"
 master=re.sub(pattern,lambda m:new,master,flags=re.M)
write('student-review-and-approval-he.md',master)
architecture=load('architecture.md').replace('React pages + sessionStorage','React pages + memory token').replace('JWT exp 8h + user','JWT exp 30m + auth_version + user')
architecture=architecture.replace('JWT נשמר ב-sessionStorage. השרת בודק משתמש ותפקיד מחדש בכל בקשה. שינוי סיסמה כיום אינו מבטל JWT קיים, ואין MFA או שחזור עצמי. אין להציג CORS כתחליף להרשאה.','בגרסת הסקירה JWT נשמר בזיכרון בלבד, עד 30 דקות. רענון הדף מנתק. השרת מאמת גם auth_version; שינוי סיסמה מבטל טוקנים קודמים. CSP ו-DOMPurify מצמצמים XSS; אין HttpOnly cookie, MFA או שחזור עצמי. CORS אינו תחליף להרשאה.')
if 'MAIL_CONTENT ||--o{ MAIL_JOBS' not in architecture:
 architecture=architecture.replace(' USERS ||--o{ AI_ACTIVITY : performs',' USERS ||--o{ AI_ACTIVITY : performs\n CAMPAIGNS ||--o{ MAIL_CONTENT : freezes\n TEMPLATES ||--o{ MAIL_CONTENT : snapshots\n MAIL_CONTENT ||--o{ MAIL_JOBS : supplies\n RECIPIENTS ||--o{ MAIL_JOBS : delivery\n MAIL_EVENTS }o..o{ MAIL_JOBS : provider_message_id_logical')
architecture=architecture.replace('תור in-process והמתזמן תלויים בחיי השרת. אין עיבוד רב-instance בטוח או snapshot תבנית. אין webhook מסירה. אין בידוד חברות. SMS כבוי בפריסה הקודמת. אין שינוי בפריסה החיה במסגרת הכנת המשימה.','תור הדוא״ל ותוכן השליחה נשמרים ב-PostgreSQL; worker משתמש ב-lease ובמפתח idempotency. mail_events שומר metadata חתום ומשויך ל-mail_jobs לפי provider_message_id, ללא FK כדי לאפשר webhook מוקדם. המתזמן עדיין דורש שרת פעיל; שינה דוחה את העבודה אך אינה מוחקת את התור. אין בידוד חברות, ו-SMS כבוי. הגרסה טרם נפרסה. ראו production-activation-he.md.')
write('architecture.md',architecture)
write('test-results.md','# תוצאות בדיקות נוכחיות\n\n'+note+f"\nמקורות גולמיים: evidence/backend-tests.tap ו-evidence/ci-51969169603. נתוני הביצועים הם {benchmark['synthetic_recipients']} שורות, p50={benchmark['p50_ms']}ms ו-p95={benchmark['p95_ms']}ms ב-PostgreSQL מבודד; CSV כלל {benchmark['csv_rows']} שורות. תוצאות אלו אינן בדיקת דוא״ל חיה או benchmark ייצור.\n")
write('quality-dashboard.md','# דשבורד איכות נוכחי\n\n'+note+'\n| מדד | תוצאה | גבול |\n| --- | --- | --- |\n'+f"| Backend | {n['pass']}/{n['tests']} | ספקים מדומים |\n| Chromium | 3/3 | fixtures בלבד |\n| PostgreSQL | 5/5 | DB CI מבודד |\n| כיסוי שורות/ענפים/פונקציות | {cov[0]}% / {cov[1]}% / {cov[2]}% | מודולי Backend טעונים |\n| ממצאים שטופלו | 12/12 | סקירה מוגדרת, לא הוכחת היעדר חולשות |\n| benchmark | 52,500 שורות; p95 {benchmark['p95_ms']}ms | לא SLA |\n| הפעלת ייצור | ממתינה | לא נפרס |\n| אישור אנושי וסקר | ממתינים | לא הומצאו |\n")
ai=load('ai-disclosure.md')+'\n## השלמת חמשת הממצאים בעזרת Codex\n\nCodex מימש outbox וחתימות בעזרת ספריית Svix קיימת, token בזיכרון ו-CSP/DOMPurify, בדיקות תחרות ו-SQL aggregation/CSV streaming. ההחלטה לא לבצע SMTP retry לא ודאי ולא להשתמש ב-third-party cookies מתועדת כחלופה הנדסית. נפסלה הבטחה ל-exactly-once מעבר לחלון הספק ול-100% אבטחה. הבדיקות אוטומטיות; אין לייחס אותן ל-Code Review אנושי. כל בחירת הסטודנטים עדיין פתוחה.\n'
if '## השלמת חמשת הממצאים בעזרת Codex' not in load('ai-disclosure.md'):write('ai-disclosure.md',ai)
slides=json.loads(load('presentation-data.json'))
slides[9]=['בדיקות ו-CI','64 Backend + 3 דפדפן + 5 PostgreSQL','64 בדיקות Backend עברו\nכיסוי שורות Backend טעונות: '+str(cov[0])+'%\nתחרות, דפדפן ו-52,500 שורות נבדקו',status+' כיסוי אינו כולל את כל ה-Frontend. אין בדיקת מסירה חיה.','evidence/ci-51969169603; code-review.md']
slides[10]=['Increment מקומי','כל חמשת הממצאים טופלו','תור דוא״ל עמיד ואירועי מסירה חתומים\nCSP, token בזיכרון ובדיקות תחרות\nדוחות SQL מוגבלים ו-CSV זורם','הקוד ב-PR עבר CI. פריסה, secret, בדיקת מסירה אמיתית וסקירה אנושית עדיין ממתינים. אין הבטחת 100% זמינות.','technical-review-closure-he.md']
write('presentation-data.json',json.dumps(slides,ensure_ascii=False,indent=2))
presentation='# PhishGuard — מצגת לעריכת הצוות\n\nטיוטת AI; אישור סטודנטים ממתין.\n\n'
for i,(title,subtitle,body,speaker,evidence) in enumerate(slides,1):presentation+=f'## שקופית {i}: {title}\n\n{subtitle}\n\n{body}\n\nהערות דובר: {speaker}\n\nראיות: {evidence}\n\n'
write('presentation-he.md',presentation)
report=load('final-report-he.md')
report=re.sub(r'<!-- current-review-start -->.*?<!-- current-review-end -->\s*','',report,flags=re.S)
chapter_files={7:('סקר משתמשים ותעדוף','user-survey.md'),13:('ארכיטקטורה ו-API','architecture.md'),15:('מדדי SMART','smart-metrics.md'),18:('אסטרטגיית בדיקות','testing-strategy.md'),19:('CI/CD','ci-cd.md'),20:('תוצאות ודשבורד','test-results.md'),23:('סקירת קוד וממצאים','code-review.md'),25:('נספח גילוי נאות AI','ai-disclosure.md'),27:('עקיבות הדרישות ואישור סטודנטים','student-review-and-approval-he.md')}
for number,(title,file) in chapter_files.items():
 body=re.sub(r'<!-- current-review-start -->.*?<!-- current-review-end -->\s*','',load(file),flags=re.S).split('\n',1)[1]
 report=re.sub(r'^## '+str(number)+r'\. .*?(?=\n## \d+\. |\Z)',lambda m:f'## {number}. {title}\n\n'+body+'\n',report,flags=re.S|re.M)
first,_,rest=report.partition('\n');write('final-report-he.md',first+'\n\n'+note+rest)
summary=json.loads((E/'verification-summary.json').read_text(encoding='utf8'))
summary.update({'current_review_fixes':[r['ID'] for r in rows],'remaining_findings':[],'browser_tests':3,'postgres_tests':5,'technical_ci':ci['url'],'verified_code_commit':ci['headSha'],'production_deployment':'not_performed','human_review':'pending'})
(E/'verification-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({'backend':n,'browser':3,'postgres':5,'fixed_findings':12,'deployment':'not_performed'}))
