"""Build the Hebrew project handover PDFs with the bundled Python runtime."""
from pathlib import Path
import sys, json
sys.path.insert(0, str(Path.home() / 'AppData/Local/Temp/phishguard-document-deps'))
from bidi.algorithm import get_display
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import SimpleDocTemplate, Flowable, Spacer, Table, TableStyle, PageBreak, KeepTogether
from reportlab.graphics.shapes import Drawing, Rect, Line, String, Polygon
from reportlab.graphics import renderSVG

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output/pdf'
OUT.mkdir(parents=True, exist_ok=True)
DIAGRAMS = ROOT / 'docs/diagrams'
DIAGRAMS.mkdir(exist_ok=True)
pdfmetrics.registerFont(TTFont('Body', 'C:/Windows/Fonts/times.ttf'))
pdfmetrics.registerFont(TTFont('Bold', 'C:/Windows/Fonts/timesbd.ttf'))
INK = colors.HexColor('#17233b')
MUTED = colors.HexColor('#5b687b')
BLUE = colors.HexColor('#263f67')
PALE = colors.HexColor('#edf2f8')
GOLD = colors.HexColor('#b28a25')
WIDTH = A4[0] - 100

class RTL(Flowable):
    def __init__(self, text, size=12, bold=False, color=INK, after=6):
        super().__init__(); self.text=text; self.size=size; self.font='Bold' if bold else 'Body'; self.color=color; self.after=after
    def wrap(self, width, height):
        self.width=width; self.lines=[]
        for paragraph in self.text.split('\n'):
            line=''
            for word in paragraph.split():
                trial=(line+' '+word).strip()
                if line and pdfmetrics.stringWidth(get_display(trial),self.font,self.size)>width:
                    self.lines.append(line); line=word
                else: line=trial
            self.lines.append(line)
        self.height=len(self.lines)*self.size*1.4+self.after
        return width,self.height
    def draw(self):
        self.canv.setFont(self.font,self.size); self.canv.setFillColor(self.color)
        y=self.height-self.size*1.1
        for line in self.lines:
            self.canv.drawRightString(self.width,y,get_display(line)); y-=self.size*1.4

def p(text):return RTL(text)
def h(text):return RTL(text,16,True,BLUE,10)
def bullet(text):return p('• '+text)
def title(text,sub):return [RTL('PHISHGUARD',11,True,GOLD),Spacer(1,10),RTL(text,24,True,INK,14),RTL(sub,11,False,MUTED),Spacer(1,16)]
def table(headers, rows, widths=None):
    data=[[RTL(x,10.5,True,colors.white,0) for x in reversed(headers)]]
    data += [[RTL(str(x),10.5,False,INK,0) for x in reversed(row)] for row in rows]
    t=Table(data,colWidths=list(reversed(widths)) if widths else [WIDTH/len(headers)]*len(headers),hAlign='RIGHT',repeatRows=1)
    t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),BLUE),('VALIGN',(0,0),(-1,-1),'TOP'),('LEFTPADDING',(0,0),(-1,-1),8),('RIGHTPADDING',(0,0),(-1,-1),8),('TOPPADDING',(0,0),(-1,-1),8),('BOTTOMPADDING',(0,0),(-1,-1),8),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,PALE]),('GRID',(0,0),(-1,-1),.4,colors.HexColor('#d4dce7'))]))
    return t

def box(d,x,y,w,hh,label,sub=''):
    d.add(Rect(x,y,w,hh,rx=9,fillColor=PALE,strokeColor=colors.HexColor('#afbdd0'),strokeWidth=1))
    lines=label.split('\n')
    for i,line in enumerate(lines):d.add(String(x+w/2,y+hh/2+8-i*14,line,fontName='Helvetica-Bold',fontSize=10,fillColor=INK,textAnchor='middle'))
    if sub:d.add(String(x+w/2,y+10,sub,fontName='Helvetica',fontSize=8,fillColor=MUTED,textAnchor='middle'))
def arrow(d,x1,y1,x2,y2,label=''):
    d.add(Line(x1,y1,x2,y2,strokeColor=BLUE,strokeWidth=1.2))
    if abs(x2-x1)>abs(y2-y1):
        s=1 if x2>x1 else -1;points=[x2,y2,x2-6*s,y2+3,x2-6*s,y2-3]
    else:
        s=1 if y2>y1 else -1;points=[x2,y2,x2-3,y2-6*s,x2+3,y2-6*s]
    d.add(Polygon(points,fillColor=BLUE,strokeColor=BLUE))
    if label:d.add(String((x1+x2)/2+4,(y1+y2)/2+5,label,fontName='Helvetica',fontSize=8,fillColor=MUTED))

def architecture():
    d=Drawing(WIDTH,330)
    box(d,165,255,165,60,'Manager / HR / Employee','Browser over HTTPS')
    box(d,165,155,165,65,'React + TypeScript','Hostinger static hosting')
    box(d,165,45,165,65,'Node.js 24 / Express','Render API + scheduler')
    box(d,0,45,135,65,'PostgreSQL','Schema: phishguard_v2')
    box(d,365,165,125,65,'Gemini AI','Structured text + vision')
    box(d,365,45,125,65,'Mail provider','HTTPS API or SMTP')
    arrow(d,245,255,245,220,'HTTPS');arrow(d,245,155,245,110,'REST + JWT')
    arrow(d,165,75,135,75,'SQL');arrow(d,330,80,365,80,'Send')
    arrow(d,330,100,365,175,'AI context')
    renderSVG.drawToFile(d,str(DIAGRAMS/'architecture.svg'))
    return d

def er():
    d=Drawing(WIDTH,300)
    box(d,5,210,140,65,'USERS','id, email, role, password_hash')
    box(d,185,210,140,65,'TEMPLATES','scenario, language, body_html')
    box(d,355,210,135,65,'EMPLOYEES','name, email, department')
    box(d,185,100,140,65,'CAMPAIGNS','template_id, status, delivery')
    box(d,355,0,135,65,'RECIPIENTS','token, event timestamps')
    box(d,5,100,140,65,'AI_ACTIVITY','user_id, task, outcome')
    arrow(d,75,210,75,165,'1:N');arrow(d,255,210,255,165,'1:N')
    arrow(d,325,120,380,65,'1:N');arrow(d,423,210,423,65,'1:N')
    renderSVG.drawToFile(d,str(DIAGRAMS/'data-model.svg'))
    return d

def gantt():
    d=Drawing(WIDTH,165)
    labels=['13-19 Dec','20-26 Dec','27 Dec-9 Jan','10-23 Jan','24 Jan-6 Feb']
    start=110;step=75
    for i,label in enumerate(labels):d.add(String(start+i*step+step/2,145,label,fontName='Helvetica',fontSize=8,textAnchor='middle',fillColor=MUTED))
    rows=['Deployment','Spec / tests','Evaluation / video','Final report','Defence rehearsal']
    for j,label in enumerate(rows):
        y=115-j*25;d.add(String(3,y+5,label,fontName='Helvetica',fontSize=8,fillColor=INK))
        for i in range(5):d.add(Rect(start+i*step,y,step-4,17,fillColor=PALE,strokeColor=None))
        d.add(Rect(start+j*step,y,step-4,17,fillColor=BLUE if j%2==0 else GOLD,strokeColor=None))
    renderSVG.drawToFile(d,str(DIAGRAMS/'sprint-gantt.svg'));return d

def footer(c,doc):
    c.setStrokeColor(colors.HexColor('#d4dce7'));c.line(50,43,A4[0]-50,43)
    c.setFont('Body',9);c.setFillColor(MUTED)
    c.drawString(50,29,'PhishGuard | 13.12.2026');c.drawRightString(A4[0]-50,29,get_display(f'עמוד {doc.page}'))
def build(name,story):
    doc=SimpleDocTemplate(str(OUT/name),pagesize=A4,leftMargin=50,rightMargin=50,topMargin=45,bottomMargin=60,title=name.replace('_',' '),author='PhishGuard project team')
    doc.build(story,onFirstPage=footer,onLaterPages=footer)

def planning():
    s=title('תכנון ספרינטים ותוכנית עבודה','סמסטר א׳ תשפ״ז | פיתוח Backend, אפיון, תכן ובדיקות עד ההגנה')
    s += [h('1. מטרת התוכנית וגבולותיה'),p('להשלים מערכת ארגונית לסימולציות פישינג ותוכנית הגשה המבוססת על ראיות. שלבי הסמסטר הראשון כבר הוגשו ונבדקו; אין בתוכנית זו שינוי בציונים או אישור לביצוע היסטורי. התאריכים להלן הם תכנון להמשך, לא דיווח על שעות שבוצעו.'),
          p('היקף המוצר: מוסד אחד בכל התקנה. מנהל המוסד מנהל עובדים וקמפיינים, HR צופה בדוחות, והעובדים מקבלים קישור אישי ללא צורך בחשבון. חשבון Employee נשאר אפשרות לתיבת ההדרכה.'),
          h('2. מצב בסיס מאומת'),table(['רכיב','מצב וראיה'],[
              ['Backend ומסד נתונים','API, הרשאות, קמפיינים, דוחות ומעקב קיימים; בדיקות שרת אוטומטיות.'],
              ['Frontend','React תלת־לשוני, RTL/LTR, בניית production תקינה.'],
              ['AI','Gemini מחובר ונבדק בפניות אמיתיות; הצעות נשמרות רק לאחר סקירה.'],
              ['שליחת דוא״ל','מימוש SMTP ו-Resend API קיים; ספק אמיתי ואימות תיבת קבלה טרם הושלמו.'],
              ['נגישות באינטרנט','הדומיין הקיים מגיב; פריסת הגרסה החדשה דורשת גישה ל-Hostinger ול-Render.'],
          ],[120,WIDTH-120]),Spacer(1,12),p('הצהרת סטטוס: אין במסמך התחייבות לזמינות 100%, למסירה של כל הודעה או להשלמת חתימות. סגירת משימה מחייבת עמידה בתנאי הקבלה שלה.'),PageBreak()]
    s+=title('Product Backlog','תעדוף העבודה שנותרה, על בסיס הקוד ודרישות ההגשה')
    s+=[table(['מזהה ועדיפות','סיפור משתמש','תנאי קבלה'],[
        ['PB-01 | P0','כמנהל, ארצה לשלוח הודעת אימות אמיתית.','ספק ודומיין מאומתים; המערכת מציגה קבלה אצל הספק והנמען מאשר הגעה.'],
        ['PB-02 | P0','כמפעיל, ארצה לפרוס Backend יציב.','Node 24, PostgreSQL חיצוני, HTTPS, health check וגישה מאומתת.'],
        ['PB-03 | P0','כמנהל, ארצה להשתמש באתר הציבורי החדש.','נכסי Frontend חדשים, API_URL תקין ורענון כתובת פנימית ללא שגיאת 404.'],
        ['PB-04 | P0','כצוות, נרצה להגן על נתוני הגרסה הישנה.','גיבוי או סכמת DB נפרדת; אין מחיקת טבלאות ישנות.'],
        ['PB-05 | P1','כמנהל, ארצה הצעות AI מבוססות נתונים.','בדיקות עם מדגם סינתטי, בדיקת שפה, פלט מובנה ומזהים קיימים.'],
        ['PB-06 | P1','כצוות, נרצה Spec & Design תואם מימוש.','דרישות, תרשימים, API, בדיקות ומגבלות מתועדים ומבוקרים.'],
        ['PB-07 | P1','כצוות, נרצה סרטון הגנה קצר.','כניסה, CSV, קמפיין, אינטראקציה, הדרכה, דוח ו-AI.'],
        ['PB-08 | P1','כצוות, נרצה הגשה רשמית.','קישור קוד, דוח התקדמות, דוח סופי, פרטי הצוות, חתימות ועותקים לפי המחלקה.'],
    ],[82,174,WIDTH-256]),Spacer(1,12),p('הערכות זמן ואחריות מפורטות יעודכנו בישיבת הצוות. בעל האחריות לכל משימה ייקבע בין שני חברי הצוות; שמות ותאריכי חתימה אינם מומצאים במסמך.'),PageBreak()]
    s+=title('לוח ספרינטים','תכנון 13.12.2026 עד פברואר 2027; ההגנה לפי מועד המחלקה')
    s+=[gantt(),Spacer(1,12),table(['ספרינט ותקופה','מטרה ותוצר','תנאי יציאה'],[
      ['S1 | 13-19.12','קישור חשבונות, ספק דוא״ל ופריסה.','Frontend ו-API באינטרנט, DB קבוע ואימות הודעת בדיקה.'],
      ['S2 | 20-26.12','תכן, בדיקות והשלמת פערים.','מסמך תכן, UML, תוצאות בדיקות וסקירת קבלה.'],
      ['S3 | 27.12-9.1','הערכת AI וסרטון פעולה.','מקרי בדיקה מתועדים, סרטון וקישור קוד.'],
      ['S4 | 10-23.1','דוח סופי ואריזת חומרי ההגשה.','דוח שעבר סקירת הצוות והמנחה; פרטי צוות וחתימות.'],
      ['S5 | 24.1-6.2','חזרה, גיבוי והקפאת גרסה.','תסריט הגנה, שחזור מגיבוי ובדיקת פריסה חוזרת.'],
    ],[103,185,WIDTH-288]),PageBreak()]
    s+=title('ניהול איכות וסיכונים','Definition of Done, סקירה ורטרוספקטיבה')
    s+=[h('Definition of Done'),bullet('קוד נבדק מול תנאי הקבלה, ללא סודות במאגר וללא שינוי בלתי־מתועד בנתוני הייצור.'),bullet('בדיקות רלוונטיות עוברות; בדיקת build מצליחה; זרימת המשתמש נבדקת בדפדפן.'),bullet('תיעוד API, תרשימים והוראות הפעלה מעודכנים בהתאם לשינוי.'),bullet('הצלחה חיצונית, כגון מסירת דוא״ל, מסומנת רק לאחר בדיקה אצל הספק ובתיבת הנמען.'),
        h('טקסי עבודה'),p('בתחילת ספרינט: בחירת יעד ומשימות. במהלך העבודה: עדכון קצר על התקדמות וחסמים. בסיום: הצגת תוצר עובד, סקירת תנאי קבלה ורטרוספקטיבה עם שיפור אחד ליישום בספרינט הבא.'),
        table(['סיכון','השפעה','מענה'],[
          ['מגבלות אירוח חינמי','שינה של השירות ודחיית תזמון.','בחירת מסלול מתאים והצגת המגבלה עד לאימות.'],
          ['דוא״ל חסום או נכנס לספאם','לא ניתן להוכיח הגעה.','אימות דומיין, SPF/DKIM, הודעת בדיקה ובדיקת תיבה.'],
          ['תשובת AI שגויה','המלצה לא מבוססת.','נתוני SQL כמקור, פלט מאומת וסקירה אנושית.'],
          ['חוסר גישה לחשבונות','עיכוב פריסה.','גישה של בעל החשבון לפני חלון השחרור; בלי שיתוף סיסמאות בצ׳אט.'],
        ],[105,166,WIDTH-271]),Spacer(1,12),p('אבני הדרך המחייבות: דוח Backend וקוד/סרטון; Spec & Design; דוח סופי בינואר; הגנה בפברואר. נוסח המחלקה ותיאום עם המנחה גוברים על תכנון פנימי זה.')]
    build('01_Sprint_Planning_HE.pdf',s)

def design():
    s=title('ארכיטקטורת המערכת ותכן','PhishGuard | מסמך טכני לסקירת הצוות והמנחה')
    s+=[p('PhishGuard היא מערכת הדרכה ארגונית: מנהל יוצר קמפיין, בוחר עובדים ותבנית, שולח הודעות אישיות, מקבל אירועי אינטראקציה ומציג הדרכה ודוחות. המערכת אינה שומרת את הערכים שמוזנים בטופס הסימולציה.'),h('1. ארכיטקטורת פריסה'),architecture(),Spacer(1,10),p('Hostinger מגיש את אפליקציית ה-SPA. Render מפעיל API ומתזמן. נתוני אירועים נשמרים ב-PostgreSQL חיצוני; PGlite המקומי מיועד לפיתוח. Gemini מקבל הקשר מצומצם לצורך המלצות ותבניות. ספק דוא״ל נבחר במשתני הסביבה.'),p('בהתקנה קיימת משתמשים בסכמה phishguard_v2 כדי לא להתנגש בטבלאות ה-Backend הקודם. הפרדת הסכמה אינה גיבוי ואינה מערכת multi-tenant.'),PageBreak()]
    s+=title('מודל נתונים ורכיבים','מסד נתונים יחסי והפרדת אחריות')
    s+=[er(),Spacer(1,8),table(['רכיב','אחריות'],[
      ['auth.ts','אימות JWT, hash לסיסמאות ואכיפת Admin/HR/Employee.'],
      ['routes/campaigns.ts','אימות תבנית ועובדים, טיוטה, תזמון, הפעלה וסיום.'],
      ['delivery.ts / mailer.ts','שליחה, קישור אישי, תמונות inline, תזכורות ושגיאות.'],
      ['routes/tracking.ts','רישום פתיחה, לחיצה, הגשה, דיווח והשלמת הדרכה.'],
      ['routes/reports.ts','אגרגציה, דירוג סיכון, מגמות ו-CSV.'],
      ['ai.ts / routes/ai.ts','הקשר מצומצם, ספק AI, אימות JSON, סקירה והצעות בלבד.'],
    ],[150,WIDTH-150]),PageBreak()]
    s+=title('אבטחה וחוזי API','הרשאות, פרטיות ופעולות מפורשות')
    s+=[table(['קבוצת API','הרשאה והתנהגות'],[
      ['/auth/login, /auth/me','כניסה וקריאת המשתמש המאומת; JWT בתוקף מוגבל.'],
      ['/employees, /templates, /campaigns','Admin מנהל; HR קורא. כל שינוי נבדק בשרת.'],
      ['/templates/:id/preview','תצוגה אישית לנמען נבחר ללא רישום אירוע מעקב.'],
      ['/reports, /reports/export.csv','Admin/HR; נתונים מחושבים בשרת וייצוא.'],
      ['/t/:token/...','אירועי נמען באמצעות אסימון אקראי אישי, בלי חשבון מנהל.'],
      ['/ai/assist, /ai/insights','Admin/HR בלבד; הגבלת קצב, אימות פלט והצעות ללא הפעלה.'],
      ['/mail/verify, /mail/test','Admin בלבד; בדיקת ספק ושליחת הודעת אימות לנמען מורשה.'],
      ['/operations/readiness','Admin בלבד; מציג הגדרות חסרות ולא הבטחה לזמינות או למסירה.'],
    ],[173,WIDTH-173]),Spacer(1,14),h('בקרות עיקריות'),bullet('bcrypt לסיסמאות, JWT, CORS ו-Helmet; מפתחות ספק נשמרים רק בשרת.'),bullet('HTML עובר ניקוי ומוצג ב-iframe מוגבל; ערכי נמען עוברים escaping.'),bullet('תמונות מוטמעות מומרות לצירופי CID בזמן שליחה כדי לתמוך בלקוחות דוא״ל.'),bullet('ה-AI אינו מריץ SQL ואינו שולח או מוחק. מנהל סוקר ושומר כל הצעה במפורש.'),bullet('הקשר אוטומטי ל-AI אינו מכיל שמות עובדים, כתובותיהם או אסימוני נמענים. המשתמש אחראי להסרת מידע אישי מהטקסט ומהצילום שצירף.'),PageBreak()]
    s+=title('בדיקות, מדדים ומגבלות','ראיות מקומיות אינן תחליף לבדיקת קבלה חיצונית')
    s+=[table(['תחום','ראיות ומגבלות'],[
      ['בדיקות אוטומטיות','תרחישי API, הרשאות, התאמה אישית, דוחות, AI ודוא״ל. קובצי הפלט נמצאים ב-docs/verification.'],
      ['בדיקת קיבולת','1000 נמענים בבסיס נתונים זמני ובתיבת אימון; לא בדיקת SMTP מקבילית.'],
      ['AI חי','קריאות Gemini אמיתיות עם נתונים סינתטיים; נרשמו גם כישלון ספק וניסיון חוזר מוצלח.'],
      ['דפדפן','נבדקו כניסה, שיחה, יצירת תבנית ושמירה, והעברת הצעת קמפיין לטופס.'],
      ['פריסה ושליחה אמיתית','דורשות אימות חשבונות, DNS, ספק ושליחת הודעת בדיקה. אין הצהרה שהושלמו.'],
    ],[125,WIDTH-125]),Spacer(1,14),h('מדידת התנהגות'),p('Sent מציין שהשליחה התקבלה אצל מנגנון השליחה, לא בהכרח הגעה לתיבת הדואר. Open תלוי בטעינת תמונה ועלול להיות מושפע מסורקים ומנגנוני פרטיות. לחיצה והשלמת הדרכה מוצגות כאירועים נצפים. מגמת שינוי אינה הוכחה סיבתית ליעילות ההדרכה.'),
      h('גבולות תפעול'),p('המערכת מיועדת למוסד אחד בכל התקנה. המתזמן פועל בתוך תהליך ה-API, ולכן שינה או נפילה עלולות לדחות שליחה. שירות חינמי אינו מבטיח זמינות רציפה. נדרשות בדיקות גיבוי, שחזור וניטור בפריסה הנבחרת.'),
      h('חומרי תכן נלווים'),p('תרשימים וקטוריים: docs/diagrams. תרשימי Mermaid נוספים, תרחיש רצף ומודל מחלקות: docs/AI_DESIGN.md ו-docs/DESIGN.md. שמות קבצים אלה הם הפניות לחומר מקומי בחבילת ההגשה.')]
    build('02_System_Architecture_HE.pdf',s)

def guide():
    s=title('מדריך שימוש, הפעלה וניפוק גרסה','מה עושה המערכת וכיצד מוודאים שהיא עובדת')
    s+=[h('1. מי משתמש במערכת?'),table(['תפקיד','אופן שימוש'],[
      ['Admin - מנהל המוסד','מנהל עובדים, תבניות, קמפיינים, משתמשים והגדרות.'],
      ['HR - הנהלה/משאבי אנוש','צופה בתוצאות ובמגמות; אינו מפעיל קמפיינים.'],
      ['עובד יעד','מקבל דוא״ל וקישור אישי, עובר סימולציה והדרכה; אינו חייב חשבון באתר.'],
    ],[150,WIDTH-150]),Spacer(1,15),h('2. תהליך עבודה מלא'),bullet('המנהל מתחבר באמצעות כתובת החשבון וסיסמה.'),bullet('מוסיף עובדים ידנית או מייבא CSV עם name, email, department, language. ניתן להוסיף job_title ו-phone.'),bullet('בוחר תבנית ובודק תצוגה מקדימה עבור עובד נבחר. השם, האימייל והקישור מותאמים בזמן שליחה.'),bullet('בונה קמפיין, בוחר נמענים, ערוץ ותזמון; סוקר את ההגדרות ושומר.'),bullet('מפעיל במפורש את הקמפיין. עובד מקבל קישור אישי ומגיע לדף ההדרכה אחרי האינטראקציה.'),bullet('המנהל ו-HR עוקבים בדוחות אחר אירועים, סיכון, השלמת הדרכה ומגמות.'),p('תיבת האימון היא ערוץ מקומי חלופי לבדיקת התהליך. היא אינה הוכחה להגעת דוא״ל אמיתי.'),PageBreak()]
    s+=title('חיבור ובדיקת דוא״ל','הבדל בין הגדרה, קבלת ספק והגעה לתיבה')
    s+=[h('3. הכנה חד־פעמית של מפעיל המערכת'),bullet('קובעים כתובת שולח בבעלות המוסד, כגון training@phish-guard.tech. הכתובת בדוגמה אינה הוכחה שתיבה או דומיין כבר אומתו אצל ספק השליחה.'),bullet('מגדירים ספק API כגון Resend, או SMTP של מוסד עם פורט נתמך באירוח. סודות נשמרים במשתני הסביבה של השרת בלבד.'),bullet('מאמתים את דומיין השליחה ורשומות DNS לפי ספק הדוא״ל. אין להחליף או למחוק רשומות MX/SPF קיימות ללא בדיקה.'),bullet('מגדירים את רשימת דומייני הנמענים המורשים עבור הארגון המשתתף.'),h('4. בדיקת קבלה מתוך Settings'),bullet('פותחים את לוח הגדרות השליחה ובודקים שהמזוהה כספק וכשולח נכון.'),bullet('לוחצים Verify connection. הצלחה מאמתת חיבור/דומיין לפי הספק, לא הגעה לתיבה.'),bullet('מזינים כתובת בדיקה שהנמען מצפה לקבל בה הודעה ולוחצים Send verification email.'),bullet('בודקים את תיבת הנמען ואת תיקיית הספאם, ורושמים מועד קבלה ולקוח דוא״ל.'),bullet('בודקים את תצוגת הלוגו, הכפתור והטקסט. רק אז מפעילים קמפיין מורשה קטן.'),
       h('טיפול בכשל'),p('מפתח או דומיין לא תקינים מחייבים תיקון בצד הספק. קבלת HTTP 429 מחייבת המתנה ובדיקת מכסה. הגבלת רשת מחייבת ערוץ API או מסלול אירוח מתאים. אין לסמן כשל כשליחה מוצלחת.'),PageBreak()]
    s+=title('הפעלת העוזר החכם','שאלות, תבניות, תמונות ותכנון קמפיינים')
    s+=[h('5. שימוש ב-PhishGuard AI'),bullet('שואלים שאלה, מנתחים תוצאות, בוחרים תבנית לסקירה או מבקשים תוכן הדרכה.'),bullet('ליצירת תבנית אפשר לתאר תרחיש או לצרף צילום PNG/JPEG/WebP עד 3 MB לאחר הסרת מידע אישי.'),bullet('התשובה עשויה לכלול טיוטת תבנית או הצעת קמפיין. בודקים, עורכים ושומרים באמצעות הפעולה המפורשת.'),bullet('הצעת קמפיין פותחת את טופס הקמפיין עם בחירות מוצעות. היא אינה מפעילה שליחה.'),bullet('אפשר לעצור את ההמתנה לבקשה איטית. עצירת המתנה בדפדפן אינה בהכרח מבטלת עיבוד שכבר התחיל אצל הספק.'),
      h('מה נשלח לספק AI?'),p('נתונים מצומצמים כגון ספירות, מחלקות וקטלוג תבניות; היסטוריית השיחה, טקסט התבנית שנבחרה והצילום שצורף. הקשר אוטומטי אינו כולל שמות עובדים, כתובותיהם או אסימוני המעקב שלהם. מידע אישי שהוקלד ידנית עדיין עשוי להישלח.'),
      h('בדיקת תשובה'),p('משווים מספרים לדוחות ולנתוני המקור. כשאין פעילות, מצפים מהעוזר לציין שאין די ראיות. בודקים שכל קישור בתבנית הוא קישור אימון ושאין מידע אישי בצילום או בפלט. אין להסתמך על הסבר AI כהוכחה סטטיסטית או להבטיח דיוק מוחלט.'),
      h('תפקיד המנהל'),p('המנהל נשאר אחראי לאישור הנמענים, הסקירה והתזמון. מילוי סיסמה בטופס הסימולציה מתועד כאירוע בלבד; ערך הסיסמה אינו נשלח או נשמר.'),PageBreak()]
    s+=title('פריסה, בדיקות מסירה והגשה','Hostinger + Render + PostgreSQL חיצוני')
    s+=[h('6. פריסת Backend'),bullet('פורסים את קוד השרת במאגר GitHub המקושר ל-Render עם Node 24. פקודות: npm ci --omit=dev ולאחר מכן npm start.'),bullet('מגדירים NODE_ENV, DATABASE_URL, DATABASE_SCHEMA, JWT_SECRET, ADMIN_EMAIL ו-ADMIN_PASSWORD. מגדירים APP_URL ו-API_URL ככתובות HTTPS הנכונות.'),bullet('מעתיקים מפתחות Gemini וספק הדוא״ל למשתני סביבה סודיים. אינם מועלים למאגר או לחבילת Frontend.'),bullet('מאמתים /api/health, כניסה, שמירה וקריאה חוזרת של נתונים אחרי restart. אין להשתמש במסד מקומי ארעי כבסיס הייצור.'),
      h('7. פריסת Frontend'),bullet('מעדכנים web/public/config.js לכתובת ה-API הנכונה, מריצים npm run build ומעלים את תוכן dist ל-public_html.'),bullet('שומרים גיבוי לגרסה הקודמת. כוללים .htaccess ובודקים כניסה ישירה לנתיב כגון /assistant ללא 404.'),
      h('8. תנאי קבלה לפני הצגה'),p('אתר ציבורי ו-API ב-HTTPS; DB נשמר; הרשאות תקינות; מפתחות אינם חשופים; הודעת בדיקה הגיעה; קישורי עובד ועמוד הדרכה עובדים; דוחות מתעדכנים; AI נבדק; קיים גיבוי ואפשרות חזרה לגרסה קודמת.'),
      h('9. מסמכי ההגשה'),p('מצרפים Sprint Planning, ארכיטקטורה ותכן, קוד ובדיקות, סרטון, דוח Backend ודוח סופי. הצוות משלים פרטים, חתימות והעתקים לפי דרישות המחלקה. מסמכים אלה אינם אישור של מנחה ואינם מחליפים תבנית מחלקתית מחייבת.')]
    build('03_Operation_and_Deployment_HE.pdf',s)

def backend_report():
    s=title('דוח התקדמות Backend','תוכן מקצועי לסקירה ולהעברה לתבנית המחלקה | 13.12.2026')
    s+=[h('מטרת האיטרציה ותוצרים'),p('להשלים את שרשרת העבודה של מערכת הדרכה ארגונית, לחבר שירותי דוא״ל ו-AI ולהכין פריסה ניתנת לבדיקה. המימוש מפריד בין UI, ניתוב API, אימות, מסד נתונים, שליחה, מעקב וניתוח.'),
       table(['דרישה','תוצר במימוש'],[
        ['RF-01 / RF-04','ניהול קמפיינים, תזמון, טיוטה, הפעלה וסיום; מתזמן בתוך תהליך השרת.'],
        ['RF-02 / RF-03','ייבוא עובדים ב-CSV, עורך תבניות, 45 תבניות ארכיון והתאמה אישית לנמען.'],
        ['RF-05 / RF-06','אסימון אישי ורישום אינטראקציות; דף נחיתה והדרכה ללא שמירת ערכי סיסמה.'],
        ['RF-07 / RF-09','דשבורד, סינון, דוחות, מגמות וייצוא CSV; PDF באמצעות הדפסת דפדפן.'],
        ['RF-08','Admin / HR / Employee עם אכיפה בשרת ובדיקות הרשאה.'],
        ['הרחבות','Gemini לטקסט ולתמונה, הצעות קמפיין, בדיקת ספק דוא״ל ובדיקת מוכנות.'],
       ],[115,WIDTH-115]),Spacer(1,15),h('קוד, בדיקות וראיות'),p('הכנת השחרור נמצאת ב-GitHub במאגר DaRKoX-ART/phishguard-backend, בענף codex/graduation-release. בקשת השינוי היא PR #1. הכנת ענף ו-CI אינה אישור שהגרסה כבר פרוסה בייצור.'),p('הרצה מקומית נקייה של קוד השחרור עברה בדיקת טיפוסים ו-35 בדיקות. בדיקת npm ci לא דיווחה על פגיעויות בזמן ההתקנה. בדיקת 1000 נמענים כיסתה תיבת אימון בלבד. דוחות המקור נמצאים ב-docs/verification.'),PageBreak()]
    s+=title('הערכת התוצאה והשלמות להגשה','ממצאים, טיפול בתקלות ותנאי קבלה חיצוניים')
    s+=[h('בעיות שנפתרו'),bullet('שמות ומאפייני עובדים שלא הוחלפו בתבניות הארכיון חוברו לנתוני הנמען בזמן שליחה ובתצוגה מקדימה.'),bullet('מפתח Gemini שנשלח קודם לכתובת ספק אחרת הועבר למתאם הספק הנכון; נוספו בדיקות פלט ושגיאות.'),bullet('תמונות Base64 בתבניות מומרות לצירופי CID עבור שליחה אמיתית; נוספו בדיקות תוכן.'),bullet('הפרדת סכמה מאפשרת הכנת Backend חדש בלי להתנגש במודל הנתונים של הגרסה הישנה.'),bullet('נוספו בדיקות פלט מובנה, הרשאות, מזהים לא קיימים, תמונות, מוכנות ושליחת אימות.'),
       h('מה נשאר לאימות'),p('כניסה לחשבונות האירוח, פריסת הקוד בפועל, משתני סביבה סודיים, אימות דומיין שליחה ואישור הגעת הודעה לנמען. יש להשלים סרטון, פרטי צוות וחתימות לפי תבנית המחלקה. אין בדוח זה אישור לזמינות רציפה או למסירת כל הודעה.'),
       h('רשימת קבלה לצוות'),bullet('לתעד כתובות HTTPS, מזהה deploy, commit, סכמה וגיבוי.'),bullet('לאמת כניסה, CSV, קמפיין, הדרכה, דוחות, הרשאות ו-AI באתר הציבורי.'),bullet('לצרף קישור קוד, סרטון וראיות בדיקה ולסקור מול מסמך הייזום.'),Spacer(1,18),p('פרטי הסטודנטים: __________________________________________'),Spacer(1,10),p('שם המנחה ואישורו: _______________________________________'),Spacer(1,10),p('תאריך סקירה וחתימות: ______________________________________')]
    build('04_Backend_Progress_HE.pdf',s)

if __name__ == '__main__':
    planning(); design(); guide(); backend_report()
    from pypdf import PdfReader
    for path in OUT.glob('*.pdf'):
        print(f'{path.name}: {len(PdfReader(path).pages)} pages')
