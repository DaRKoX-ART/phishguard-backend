"""Analyze an actual, anonymous local survey CSV. Never fills missing responses."""
import csv, json, sys, html, statistics
from pathlib import Path

def svg_chart(title, values, pending=False):
    title=html.escape(title)
    body=['<svg xmlns="http://www.w3.org/2000/svg" width="960" height="460" viewBox="0 0 960 460">',
          '<rect width="960" height="460" fill="#f5f7fb"/>',
          f'<text x="900" y="50" text-anchor="end" font-family="Arial" font-size="25" fill="#17233b">{title}</text>']
    if pending:
        body.append('<text x="480" y="225" text-anchor="middle" font-family="Arial" font-size="24" fill="#65758b">ממתין לנתונים אמיתיים</text>')
    else:
        maximum=max([v for _,v in values],default=1) or 1
        for i,(label,value) in enumerate(values):
            x=100+i*150;h=value/maximum*240
            body += [f'<rect x="{x}" y="{340-h}" width="85" height="{h}" fill="#246b86"/>',
                     f'<text x="{x+42}" y="{325-h}" text-anchor="middle" font-family="Arial" font-size="19">{value}</text>',
                     f'<text x="{x+42}" y="380" text-anchor="middle" font-family="Arial" font-size="18">{html.escape(str(label))}</text>']
    body.append('</svg>');return '\n'.join(body)

def analyze(path,out):
    rows=list(csv.DictReader(path.open(encoding='utf-8-sig')))
    if not rows:
        raise ValueError('No real responses: results remain pending. No chart of fictional data was generated.')
    # Raw answers, identities, free text and row-level data are deliberately not copied into the output.
    accepted=[r for r in rows if r.get('consent','').strip().lower() in ['yes','true','1','כן']]
    if not accepted:raise ValueError('No explicitly consenting responses. Analysis remains pending.')
    out.mkdir(parents=True,exist_ok=True)
    summary={'source':'actual locally supplied anonymous CSV','consenting_n':len(accepted),'questions':{}}
    for question in ['q04','q05','q06','q07','q08','q10','q12']:
        values=[]
        for r in accepted:
            v=r.get(question,'').strip()
            if v in ['1','2','3','4','5']:values.append(int(v))
        counts={str(i):values.count(i) for i in range(1,6)}
        valid=len(values)
        summary['questions'][question]={'valid_n':valid,'missing_or_not_applicable':len(accepted)-valid,
              'counts':counts,'percent':{k:round(v/valid*100,2) if valid else None for k,v in counts.items()},
              'median':statistics.median(values) if valid else None}
        (out/f'{question}-counts.svg').write_text(svg_chart(f'{question}: valid N={valid}',list(counts.items()),pending=not valid),encoding='utf8')
    (out/'survey-summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),encoding='utf8')
    print('Aggregate analysis generated. No raw responses or free-text answers copied.')

if __name__=='__main__':
    if len(sys.argv)!=2:raise SystemExit('Usage: python tools/analyze_university_survey.py anonymous-responses.csv')
    try:analyze(Path(sys.argv[1]),Path(__file__).resolve().parents[1]/'docs/university-assignment/survey-results')
    except ValueError as e:raise SystemExit(str(e))
