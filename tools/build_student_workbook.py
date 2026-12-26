"""Build a local team worksheet. Never supplies votes or student decisions."""
from pathlib import Path
import csv, html, re

ROOT = Path(__file__).resolve().parents[1]
BASE = ROOT/'docs/university-assignment'
OUT = ROOT/'output/university-assignment'
OUT.mkdir(parents=True, exist_ok=True)
style = '''body{background:#edf2f7;color:#183249;font:17px/1.8 "Segoe UI",Arial}main{max-width:980px;margin:35px auto;padding:45px;background:white;border-radius:20px;box-shadow:0 15px 60px #18324918}h1{background:#123249;color:white;border-radius:14px;padding:35px}h2{color:#087c86}fieldset{border:1px solid #d7e4ed;border-radius:12px;margin:24px 0;padding:22px}legend{font-weight:700}label{display:block;margin:12px 0}input,select,textarea{font:inherit;padding:9px;border:1px solid #9cb2c2;border-radius:7px;max-width:100%}textarea{width:95%;min-height:85px}button{background:#087c86;color:white;border:0;padding:14px 24px;border-radius:9px;font:inherit;cursor:pointer}@media print{button{display:none}main{margin:0;padding:15px;box-shadow:none}fieldset{break-inside:avoid}}'''
body = '''<p>טיוטת AI להכנה בלבד. הטופס אינו הוכחה שהתקיים דיון. ממלאים בפגישה אמיתית בלבד. אין שמירה אוטומטית ואין שליחה לרשת; הורידו תיעוד בסיום.</p><form id="workshop"><label>תאריך פגישה <input name="meeting_date" type="date" required></label><label>משתתפים בפועל <input name="participants" required></label><h2>Planning Poker</h2><p>כל משתתף נותן הערכה עצמאית לפני חשיפת הצעת AI. דנים בפערים ומחליטים יחד. סדר פיבונאצ׳י: 1, 2, 3, 5, 8, 13, 21. בהיעדר הסכמה משאירים ריק.</p>'''
rows = list(csv.DictReader((BASE/'planning-poker.csv').open(encoding='utf-8-sig')))
for row in rows:
    key = row['ID']
    body += '<fieldset><legend>'+key+' — '+html.escape(row['Title'])+'</legend>'
    for person, label in [('mohamad','מוחמד'),('diana','דיאנה')]:
        body += f'<label>הערכת {label} <select name="{key}_{person}"><option value="">טרם הוערך</option>'+''.join(f'<option>{n}</option>' for n in [1,2,3,5,8,13,21])+'</select></label>'
    body += '<details><summary>הצעת AI — לפתוח רק אחרי ההערכות העצמאיות</summary><p>'+html.escape(row['AI suggestion'])+' SP — '+html.escape(row['Complexity effort uncertainty'])+'</p></details>'
    body += f'<label>פערים, דיון והסכמה בפועל <textarea name="{key}_discussion"></textarea></label><label>SP מוסכם <select name="{key}_agreed"><option value="">אין הסכמה מתועדת</option>'+''.join(f'<option>{n}</option>' for n in [1,2,3,5,8,13,21])+'</select></label></fieldset>'
body += '<h2>החלטות ואישור</h2>'
master = (BASE/'student-review-and-approval-he.md').read_text(encoding='utf8')
for match in re.finditer(r'## (D\d+) - המלצה\s+(.+?)(?=\n## |\Z)', master, re.S):
    key, text = match.groups()
    body += '<fieldset><legend>'+key+'</legend><p>'+html.escape(text.split('\n\n')[0])+'</p>'
    body += f'<label>החלטה <select name="{key}_decision"><option value="">טרם נדון</option><option>מאושר</option><option>מאושר בשינוי</option><option>נדחה</option></select></label><label>נימוק עצמאי, חלופה ושינוי <textarea name="{key}_reason"></textarea></label><label>מי השתתף בהחלטה <input name="{key}_reviewers"></label></fieldset>'
body += '''<label>תובנה אמיתית מהכיתה והחלטה שהיא שינתה <textarea name="classroom_insight"></textarea></label><label><input type="checkbox" name="actual_participation" required> התיעוד משקף פגישה אמיתית.</label><button>הורדת תיעוד הפגישה</button><p role="status" id="status"></p></form>'''
js = '''document.getElementById('workshop').onsubmit=e=>{e.preventDefault();const data=Object.fromEntries(new FormData(e.target));const result={source:'manually entered; participation not independently verified',recorded_at:new Date().toISOString(),data};const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='student-meeting-record.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);document.getElementById('status').textContent='הקובץ הורד. יש לבדוק אותו ולצרף ראיה אמיתית לפי הנחיות המרצה.'}'''
(OUT/'student-team-workbook-he.html').write_text('<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PhishGuard — מפגש צוות</title><style>'+style+'</style><main><h1>PhishGuard — מפגש צוות ואישור</h1>'+body+'</main><script>'+js+'</script></html>',encoding='utf8')
print('Built local workbook with blank votes and decisions; no participation generated.')
