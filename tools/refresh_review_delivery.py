"""Refresh current review evidence without rewriting historical CI results or human records."""
from pathlib import Path
import csv, io, json, re

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'docs/university-assignment'
tap=(BASE/'evidence/backend-tests.tap').read_text(encoding='utf-8-sig')
nums={k:int(re.search(r'^# '+k+r' (\d+)',tap,re.M).group(1)) for k in ['tests','pass','fail']}
if nums['fail']:raise RuntimeError('Tests failed; do not label this revision verified')
cov=list(map(float,re.search(r'^# all files\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)\s*\|\s*([\d.]+)',tap,re.M).groups()))
updates={
 'CR05':('תוקן בענף סקירה; לא נפרס','auth_version ב-DB וב-JWT; שינוי סיסמה מבטל את כל הטוקנים הישנים. שתי התחברויות ישנות נדחו, סיסמה ישנה נדחתה, התחברות חדשה ומשתמש אחר נשארו תקינים.'),
 'CR07':('תוקן בענף סקירה; לא נפרס','עריכת תבנית משויכת נחסמת ב-409 בתוך עסקה עם נעילה. נוסף כפתור שכפול; יצירה ועריכה של עותק חדש נבדקו.'),
 'CR09':('תוקן בענף סקירה; לא נפרס','FK עם RESTRICT מגן על recipients. מחיקה בשימוש מחזירה 409 והעובד נשמר; עובד ללא היסטוריה ניתן למחיקה.'),
}
review=(BASE/'code-review.md').read_text(encoding='utf8')
rows=list(csv.DictReader((BASE/'code-review-findings.csv').open(encoding='utf-8-sig')))
for row in rows:
 if row['ID'] in updates:
  status,test=updates[row['ID']]
  row['Implemented fix / status']=status
  row['Tests']=test
  source={'CR05':'src/routes/auth.ts','CR07':'src/routes/templates.ts','CR09':'src/schema.sql'}[row['ID']]
  needle={'CR05':'auth_version = auth_version + 1','CR07':'router.put','CR09':'ON DELETE RESTRICT'}[row['ID']]
  row['Line']=next(str(i) for i,s in enumerate((ROOT/source).read_text(encoding='utf8').splitlines(),1) if needle in s)
  key=row['ID']
  section=re.search(r'### '+key+r' - .*?(?=\n### |\n## |\Z)',review,re.S)
  if section:
   block=section.group()
   block=re.sub(r'תיקון/מצב: .*?\n', 'תיקון/מצב: '+status+'.\n',block)
   block=re.sub(r'תוצאות: .*?\n', 'תוצאות: '+test+'\n',block)
   block=re.sub(r'מיקום: .*?\n', 'מיקום: '+row['File']+':'+row['Line']+'.\n',block)
   block=block.replace('בעיה:','בעיה שנמצאה לפני התיקון:')
   review=review[:section.start()]+block+review[section.end():]
(BASE/'code-review.md').write_text(review,encoding='utf8')
with (BASE/'code-review-findings.csv').open('w',encoding='utf8',newline='') as f:
 writer=csv.DictWriter(f,fieldnames=list(rows[0]));writer.writeheader();writer.writerows(rows)
summary=json.loads((BASE/'evidence/verification-summary.json').read_text(encoding='utf-8-sig'))
summary['tests']=nums
summary['coverage_loaded_backend_modules']=dict(zip(['lines','branches','functions'],cov))
summary['current_review_fixes']=['CR01','CR02','CR03','CR04','CR05','CR07','CR09']
summary['remaining_findings']=['CR06','CR08','CR10','CR11','CR12']
summary['production_deployment']='not performed'
(BASE/'evidence/verification-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf8')
note=f'''<!-- current-review-start -->
## עדכון גרסת הסקירה הנוכחית

עדכון זה גובר על המספרים ההיסטוריים בפרקים ובקישורי CI קודמים. בריצה המקומית הנוכחית: {nums['pass']}/{nums['tests']} בדיקות עברו, ללא כישלונות. כיסוי מודולי Backend טעונים: {cov[0]}% שורות, {cov[1]}% ענפים, {cov[2]}% פונקציות. Typecheck ובניית Frontend עברו. ראיות: evidence/backend-tests.tap, backend-typecheck-current.txt, frontend-build-current.txt.

תוקנו בענף הסקירה CR05 (ביטול sessions בשינוי סיסמה), CR07 (הגנת תבנית בשימוש ושכפול לעריכה), CR09 (מניעת מחיקת עובד המשנה היסטוריית קמפיין). יחד עם CR01–CR04 יש שבעה ממצאים שטופלו. נוספו מיגרציות DB; לא הופעלו בייצור.

חמישה ממצאים נותרו פתוחים: CR06 תור משלוח עמיד ומניעת כפילות לאחר crash; CR08 מזהה ספק ו-webhook מסירה חתום; CR10 החלטת session/CSP ובדיקת דפדפן; CR11 מבחן תחרות PostgreSQL ייעודי; CR12 מדידת דוחות בנפח גדול. אין טענה שהמערכת מוכנה לכל חברה או שכל חוב טכני נפתר.

הטופס student-team-workbook-he.html מאפשר רישום פגישה אמיתית, אומדנים עצמאיים, דיון והחלטות והורדת JSON מקומי. אין תשובות, קולות או אישורים ממולאים. הסקר, בדיקות המשתמשים, סקירת אדם, תובנה מהכיתה ואישור החלטות עדיין דורשים השתתפות אמיתית. הוראות המעבר לייצור ב-review-release-checklist-he.md.

<!-- current-review-end -->

'''
for name in ['final-report-he.md','student-review-and-approval-he.md','test-results.md','quality-dashboard.md','submission-checklist.md','human-input-required.md','ai-disclosure.md','START-HERE.md','presentation-partner-handover-ar.md']:
 p=BASE/name;text=p.read_text(encoding='utf8')
 text=re.sub(r'<!-- current-review-start -->.*?<!-- current-review-end -->\s*','',text,flags=re.S)
 first,sep,rest=text.partition('\n')
 p.write_text(first+'\n\n'+note+rest,encoding='utf8')
slides=json.loads((BASE/'presentation-data.json').read_text(encoding='utf8'))
slides[9]=['בדיקות ו-CI',f'{nums["pass"]} בדיקות מקומיות עברו',f'{nums["tests"]} הורצו, {nums["pass"]} עברו, 0 נכשלו\nכיסוי מודולי Backend טעונים: {cov[0]}% שורות\nTypeScript ובניית Frontend עברו','ריצת CI ישנה של 52 בדיקות היא ראיה היסטורית בלבד. השינויים הנוכחיים נמצאים בענף סקירה ולא בייצור. סקירה אנושית עדיין נדרשת.','evidence/backend-tests.tap; code-review.md']
slides[7][3]=slides[7][3].replace('תור עמיד וביטול JWT נשארו פתוחים.','ביטול JWT, הגנת תבניות והיסטוריית עובדים תוקנו בענף סקירה. תור עמיד עדיין פתוח.')
(BASE/'presentation-data.json').write_text(json.dumps(slides,ensure_ascii=False,indent=2),encoding='utf8')
presentation='# PhishGuard — מצגת לעריכת הצוות\n\nטיוטת AI. אין אישור צוות או תוצאות סקר מומצאות.\n\n'
for i,(title,subtitle,body,notes,evidence) in enumerate(slides,1):
 presentation+=f'## שקופית {i}: {title}\n\n{subtitle}\n\n{body}\n\nהערות דובר: {notes}\n\nראיות: {evidence}\n\n'
(BASE/'presentation-he.md').write_text(presentation.rstrip()+'\n',encoding='utf8')
replacements={
 'פתוח; דורש מדיניות ומיגרציה':updates['CR05'][0],
 'לא תוקן; אין טענה שביטול sessions נבדק':updates['CR05'][1],
 'פתוח; T17':updates['CR07'][0],
 'מחיקה בשימוש מוגנת; עריכה בשימוש אינה מוגנת':updates['CR07'][1],
 'פתוח; החלטת Product':updates['CR09'][0],
 'FK נבדק במודל; תרחיש מדיניות ארגונית לא יושם':updates['CR09'][1],
 '| ממצאי review מקומיים שתוקנו | 4 | CR01–CR04 |':'| ממצאי review מקומיים שתוקנו | 7 | CR01–CR05, CR07, CR09 |',
 '| ממצאים/פערים פתוחים | 8 |':'| ממצאים/פערים פתוחים | 5 |',
 '{"קריטית": 0, "גבוהה": 2, "בינונית": 5, "נמוכה": 1}':'{"קריטית": 0, "גבוהה": 1, "בינונית": 3, "נמוכה": 1}',
 'להחליט בנפרד session revocation ו-template snapshots':'לסקור ולאשר session revocation וחסימת תבניות בשימוש',
 'תור עמיד וביטול JWT נשארו פתוחים.':'ביטול JWT תוקן בענף סקירה; תור עמיד עדיין פתוח.',
}
for path in BASE.glob('*.md'):
 text=path.read_text(encoding='utf8')
 for before,after in replacements.items():text=text.replace(before,after)
 path.write_text(text.rstrip()+'\n',encoding='utf8')
print(json.dumps({'tests':nums,'coverage':cov,'fixed_findings':7,'open_findings':5,'human_approval':'pending'}))
