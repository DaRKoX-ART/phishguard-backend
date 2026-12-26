"""Export the reviewed Hebrew Markdown report and evidence charts with embedded fonts."""
from pathlib import Path
import re, json, html, sys
from reportlab.platypus import SimpleDocTemplate, Spacer, PageBreak, KeepTogether
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.graphics.shapes import Drawing, Line, String
from reportlab.graphics import renderSVG
import build_submission as base_theme
from build_submission import RTL as BaseRTL, table as base_table, architecture, er, box, arrow, WIDTH
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from bidi.algorithm import get_display
from analyze_university_survey import svg_chart

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'docs/university-assignment'
OUT=ROOT/'output/university-assignment';OUT.mkdir(parents=True,exist_ok=True)
CH=BASE/'charts';CH.mkdir(exist_ok=True)
pdfmetrics.registerFont(TTFont('PGBody','C:/Windows/Fonts/segoeui.ttf'))
pdfmetrics.registerFont(TTFont('PGBold','C:/Windows/Fonts/segoeuib.ttf'))
class RTL(BaseRTL):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,**kwargs)
        self.font='PGBold' if self.font=='Bold' else 'PGBody'
base_theme.RTL=RTL

def table(headers,rows,widths=None):
    if widths is None:
        if any('מורכבות' in h for h in headers):widths=[58,67,280,WIDTH-405]
        elif headers==['ID','כותרת','SP הצעת AI','SP שהצוות מאשר']:widths=[52,233,95,WIDTH-380]
        elif headers==['ID','סיכון','P×I','אישור']:widths=[52,273,65,WIDTH-390]
        elif headers==['ID ומיקום','בעיה וחומרה','טיפול ובדיקה','אישור אנושי']:widths=[130,155,145,WIDTH-430]
    column_widths=widths or [WIDTH/len(headers)]*len(headers)
    def wrap_identifiers(text,width):
        def split_word(match):
            word=match.group();parts=[];chunk=''
            for character in word:
                if chunk and pdfmetrics.stringWidth(get_display(chunk+character),'PGBody',10.5)>width-18:
                    parts.append(chunk);chunk=''
                chunk+=character
            if chunk:parts.append(chunk)
            return '\n'.join(parts)
        return re.sub(r'\S+',split_word,str(text))
    return base_table([wrap_identifiers(h,w) for h,w in zip(headers,column_widths)],
      [[wrap_identifiers(cell,w) for cell,w in zip(row,column_widths)] for row in rows],widths)
summary=json.loads((BASE/'evidence/verification-summary.json').read_text(encoding='utf8'))
(CH/'survey-pending.svg').write_text(svg_chart('תוצאות סקר - תבנית בלבד',[],True),encoding='utf8')
(CH/'burndown-pending.svg').write_text(svg_chart('Burndown - אין היסטוריית SP מאושרת',[],True),encoding='utf8')
(CH/'test-results.svg').write_text(svg_chart('בדיקות מקומיות - 26.12.2026',[('עברו',summary['tests']['pass']),('נכשלו',summary['tests']['fail'])]),encoding='utf8')

def component_diagram():
    d=Drawing(WIDTH,210)
    box(d,0,140,140,60,'React pages','Hostinger / browser')
    box(d,180,140,140,60,'api.ts','HTTP + memory-only token')
    box(d,355,140,140,60,'Express routes','auth + Zod')
    box(d,355,20,140,65,'Domain services','delivery / AI / render / stats')
    box(d,180,20,140,65,'db.ts','query + transaction')
    box(d,0,20,140,65,'Provider adapters','Resend / Gemini')
    arrow(d,140,170,180,170);arrow(d,320,170,355,170)
    arrow(d,425,140,425,85);arrow(d,355,50,320,50)
    arrow(d,355,75,70,110);arrow(d,70,110,70,85)
    renderSVG.drawToFile(d,str(CH/'components.svg'));return d

def authentication_diagram():
    d=Drawing(WIDTH,225)
    box(d,0,150,140,60,'Browser','POST /auth/login')
    box(d,175,150,145,60,'Express + bcrypt','Compare stored password hash')
    box(d,355,150,140,60,'Database','Current user + role')
    box(d,175,30,145,65,'JWT: HS256 / 30m','Memory only; reload signs out')
    box(d,355,30,140,65,'Each API request','JWT + role + auth_version')
    arrow(d,140,180,175,180);arrow(d,320,180,355,180)
    arrow(d,245,150,245,95);arrow(d,320,60,355,60)
    arrow(d,425,95,425,150)
    renderSVG.drawToFile(d,str(CH/'authentication-flow.svg'));return d

def complete_erd():
    d=Drawing(WIDTH,480)
    base=er();base.transform=(1,0,0,1,0,180);d.add(base)
    # A language-specific recipient template is a second FK, independent of the base campaign template.
    d.add(Line(325,420,340,420,strokeColor=colors.HexColor('#263f67'),strokeWidth=1))
    d.add(Line(340,420,340,210,strokeColor=colors.HexColor('#263f67'),strokeWidth=1))
    arrow(d,340,210,355,210)
    box(d,5,20,140,60,'MAIL_CONTENT','Frozen HTML / sender / URLs')
    box(d,185,20,140,60,'MAIL_JOBS','Lease / attempts / receipt')
    box(d,355,20,135,60,'MAIL_EVENTS','Signed event metadata only')
    arrow(d,145,50,185,50,'1:N')
    for x1,y1,x2,y2 in [(255,280,255,140),(255,140,75,140),(423,180,423,110),(423,110,255,110),(185,420,160,420),(160,420,160,100),(160,100,75,100)]:
        d.add(Line(x1,y1,x2,y2,strokeColor=colors.HexColor('#263f67'),strokeWidth=1))
    arrow(d,75,140,75,80);arrow(d,255,110,255,80)
    d.add(Line(325,50,355,50,strokeColor=colors.HexColor('#148a94'),strokeDashArray=[3,3],strokeWidth=1))
    d.add(String(WIDTH/2,4,'Events match jobs by provider_message_id (logical link; no FK).',textAnchor='middle',fontName='Helvetica',fontSize=8,fillColor=colors.HexColor('#65758b')))
    renderSVG.drawToFile(d,str(CH/'data-model.svg'));return d

def footer(c,d):
    c.setStrokeColor(colors.HexColor('#d9e3ec'));c.line(50,43,A4[0]-50,43)
    c.setFont('PGBold',8.5);c.setFillColor(colors.HexColor('#127d89'))
    c.drawString(50,29,'PHISHGUARD')
    c.setFont('PGBody',8);c.setFillColor(colors.HexColor('#65758b'))
    c.drawCentredString(A4[0]/2,29,'AI-assisted draft / 26.12.2026')
    c.drawRightString(A4[0]-50,29,f'{d.page:02}')
    if d.page>1:
        c.setFont('PGBody',8);c.drawRightString(A4[0]-50,A4[1]-31,get_display('המשימה המרכזת - תוכנית פיתוח ואיכות'))
        c.setStrokeColor(colors.HexColor('#d9e3ec'));c.line(50,A4[1]-40,A4[0]-50,A4[1]-40)

def report_cover(c,d):
    w,h=A4
    c.setFillColor(colors.HexColor('#10253d'));c.rect(0,260,w,h-260,fill=1,stroke=0)
    c.setFillColor(colors.HexColor('#148a94'));c.rect(w-15,260,15,h-260,fill=1,stroke=0)
    c.setStrokeColor(colors.HexColor('#2a4965'))
    for k in range(5):c.roundRect(-85-k*25,450-k*25,330+k*50,330+k*50,25,stroke=1,fill=0)
    c.setFont('PGBold',12);c.setFillColor(colors.HexColor('#73d4d5'));c.drawRightString(w-55,h-75,'PHISHGUARD')
    c.setFont('PGBody',12);c.setFillColor(colors.HexColor('#c7d6e5'));c.drawRightString(w-55,h-110,get_display('מתודולוגיות פיתוח תוכנה'))
    for y,text,size in [(h-195,'המשימה המרכזת',31),(h-245,'בניית תוכנית פיתוח',27),(h-289,'ואיכות אג׳ילית',27),(h-347,'לפרויקט Phish-Guard',20)]:
        c.setFont('PGBold',size);c.setFillColor(colors.white);c.drawRightString(w-55,y,get_display(text))
    c.setFillColor(colors.HexColor('#73d4d5'));c.rect(w-165,355,110,4,fill=1,stroke=0)
    c.setFont('PGBody',11);c.setFillColor(colors.HexColor('#d7e3ed'));c.drawRightString(w-55,318,get_display('תכנון מבוסס קוד קיים וראיות בדיקה'))
    c.setFillColor(colors.HexColor('#10253d'));c.setFont('PGBold',15);c.drawRightString(w-55,218,get_display('מוחמד דרויש ודיאנה חבוס'))
    c.setFont('PGBody',11);c.setFillColor(colors.HexColor('#5c7085'))
    for y,text in [(184,'שמות המגישים ומנחה הפרויקט לפי מסמכי המקור'),(160,'מנחה הפרויקט: רגא שאמא'),(119,'26.12.2026'),(87,'טיוטה בסיוע AI, לביקורת ולאישור הסטודנטים')]:c.drawRightString(w-55,y,get_display(text))

def plain(s):
    s=re.sub(r'\[([^\]]+)\]\([^)]*\)',r'\1',s)
    return s.replace('**','').replace('`','').replace('–','-').replace('—','-').replace('‑','-')

def markdown_flow(text):
    flow=[];lines=text.splitlines();i=0;in_code=False;block=[]
    while i<len(lines):
        s=lines[i].strip()
        if s.startswith('<!--'):
            i+=1;continue
        if s.startswith('```'):
            if not in_code:in_code=True;block=[]
            else:
                in_code=False
                src='\n'.join(block)
                if 'flowchart LR' in src:
                    d=architecture();renderSVG.drawToFile(d,str(CH/'architecture.svg'));flow.append(d)
                elif 'erDiagram' in src:flow.append(complete_erd())
                elif 'sequenceDiagram' in src:
                    flow += [authentication_diagram(),RTL('הסיסמה נבדקת בעת login. בכל בקשה מוגנת מאומתים JWT, תפקיד ו-auth_version נוכחי. בענף הסקירה שינוי סיסמה מבטל טוקנים קודמים; המיגרציה טרם נפרסה בייצור.',11)]
                elif 'flowchart TD' in src:
                    flow += [component_diagram()]
                else:
                    for l in block:flow.append(RTL(l,9,after=2))
            i+=1;continue
        if in_code:block.append(s);i+=1;continue
        if not s:i+=1;continue
        if s.startswith('|'):
            rows=[]
            while i<len(lines) and lines[i].strip().startswith('|'):
                cells=[plain(v.strip()) for v in lines[i].strip().strip('|').split('|')]
                if not all(re.fullmatch(r'[-: ]+',v) for v in cells):rows.append(cells)
                i+=1
            if rows:
                # Wide audit tables are represented as readable records rather than tiny cells.
                if len(rows[0])>4:
                    for row in rows[1:]:
                        flow.append(RTL(' - '.join(f'{h}: {v}' for h,v in zip(rows[0],row)),10,after=8))
                else:flow += [table(rows[0],rows[1:]),Spacer(1,9)]
            continue
        if s.startswith('# '):
            heading=RTL(plain(s[2:]),23,True,after=18);heading.is_heading=True
            flow += [heading,Spacer(1,10)]
        elif s.startswith('## '):
            if s=='## תוכן עניינים':flow.append(PageBreak())
            heading=RTL(plain(s[3:]),17,True,after=10);heading.is_heading=True
            flow += [Spacer(1,12),heading]
        elif s.startswith('### '):
            heading=RTL(plain(s[4:]),13,True,after=8);heading.is_heading=True
            flow += [Spacer(1,6),heading]
        else:flow.append(RTL(plain(s.lstrip('> ')),11,after=6))
        i+=1
    grouped=[];j=0
    while j<len(flow):
        if getattr(flow[j],'is_heading',False):
            group=[flow[j]];j+=1
            while j<len(flow) and not isinstance(flow[j],PageBreak):
                group.append(flow[j]);j+=1
                if not getattr(group[-1],'is_heading',False) and not isinstance(group[-1],Spacer):break
            grouped.append(KeepTogether(group))
        else:grouped.append(flow[j]);j+=1
    return grouped

source=(BASE/'final-report-he.md').read_text(encoding='utf8')
pdf=OUT/'PhishGuard_University_Assignment_HE.pdf'
report_body=source.split('\n',1)[1]
body_flow=markdown_flow(report_body)
if isinstance(body_flow[0],PageBreak):body_flow.pop(0)
SimpleDocTemplate(str(pdf),title='PhishGuard - University Assignment',author='PhishGuard team / AI-assisted draft',pagesize=A4,rightMargin=50,leftMargin=50,topMargin=57,bottomMargin=58).build([Spacer(1,650),PageBreak()]+body_flow,onFirstPage=report_cover,onLaterPages=footer)
SimpleDocTemplate(str(OUT/'MVP_Proposal_HE.pdf'),title='PhishGuard - Proposed MVP',author='AI-assisted draft for student approval',pagesize=A4,rightMargin=50,leftMargin=50,topMargin=45,bottomMargin=50).build(markdown_flow((BASE/'mvp.md').read_text(encoding='utf8')),onFirstPage=footer,onLaterPages=footer)
mermaid='\n\n'.join(re.findall(r'```mermaid\n(.*?)```',(BASE/'architecture.md').read_text(encoding='utf8'),re.S))
(CH/'architecture-source.mmd').write_text(mermaid,encoding='utf8')

# HTML companion is editable and has the complete text. Tables remain real HTML tables.
def md_html(text):
    out=[];in_code=False;in_table=False;mermaid=False;diagram_lines=[]
    for raw in text.splitlines():
        line=raw.strip()
        if line.startswith('<!--'):continue
        if line.startswith('```'):
            if in_code:
                if mermaid:
                    code='\n'.join(diagram_lines)
                    filename='architecture.svg' if 'flowchart LR' in code else 'components.svg' if 'flowchart TD' in code else 'data-model.svg' if 'erDiagram' in code else 'authentication-flow.svg'
                    svg=(CH/filename).read_text(encoding='utf8');svg=svg[svg.index('<svg'):]
                    out.append('<figure>'+svg+'</figure>')
                else:out.append('</pre>')
                in_code=False
            else:
                mermaid='mermaid' in line;diagram_lines=[]
                if not mermaid:out.append('<pre dir="ltr">')
                in_code=True
            continue
        if in_code:
            if mermaid:diagram_lines.append(raw)
            else:out.append(html.escape(raw))
            continue
        if line.startswith('|'):
            if not in_table:out.append('<table>');in_table=True
            cells=[s.strip() for s in line.strip('|').split('|')]
            if not all(re.fullmatch('[-: ]+',s) for s in cells):out.append('<tr>'+''.join('<td>'+html.escape(plain(s))+'</td>' for s in cells)+'</tr>')
            continue
        if in_table:out.append('</table>');in_table=False
        if not line:continue
        m=re.match(r'^(#{1,3}) (.*)',line)
        if m:out.append(f'<h{len(m[1])}>{html.escape(plain(m[2]))}</h{len(m[1])}>')
        else:out.append('<p>'+html.escape(plain(line.lstrip('> ')))+'</p>')
    if in_table:out.append('</table>')
    return '\n'.join(out)
style='body{font-family:"Segoe UI",Arial,sans-serif;background:#edf2f7;color:#172b43;margin:0}main{max-width:1050px;margin:32px auto;background:white;padding:64px;line-height:1.85;box-shadow:0 16px 60px #18324914;border-radius:18px}h1{background:linear-gradient(125deg,#10253d,#234662);color:white;padding:48px 38px;border-radius:12px;font-size:34px;line-height:1.5;margin:0 0 34px}h2{color:#17374f;border-right:5px solid #148a94;padding-right:16px;margin-top:45px;font-size:25px}h3{color:#205773;margin-top:27px;font-size:20px}table{border-collapse:collapse;width:100%;font-size:14px;margin:24px 0;table-layout:fixed}td{border-bottom:1px solid #dce5ed;padding:13px 11px;vertical-align:top;overflow-wrap:anywhere}tr:nth-child(2n){background:#f0f5f9}tr:first-child{background:#16364f;color:white;font-weight:600}pre{overflow:auto;background:#f0f5f9;padding:20px;border-radius:10px;font-size:13px}a{color:#127d89}img{max-width:100%}p{margin:14px 0}@media print{main{padding:0;margin:0;box-shadow:none}body{background:white}h1{background:#10253d;-webkit-print-color-adjust:exact}h2,h3{break-after:avoid}tr{break-inside:avoid}}'
(OUT/'final-report-he.html').write_text('<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><title>PhishGuard - המשימה המרכזת</title><style>'+style+'</style><main>'+md_html(source)+'</main></html>',encoding='utf8')
for name in ['student-review-and-approval-he','human-code-review-checklist','presentation-he','student-explanation-guide-ar']:
    lang='ar' if name.endswith('-ar') else 'he'
    (OUT/(name+'.html')).write_text(f'<!doctype html><html lang="{lang}" dir="rtl"><meta charset="utf-8"><style>'+style+'</style><main>'+md_html((BASE/(name+'.md')).read_text(encoding='utf8'))+'</main></html>',encoding='utf8')
print(str(pdf))
