"""Render actual remaining SP from the team's dated tracker, without invented history."""
from pathlib import Path
from collections import defaultdict
from datetime import date
import csv, sys, html

def build(source, destination):
    rows=list(csv.DictReader(Path(source).open(encoding='utf-8-sig')))
    if not rows:raise ValueError('No actual sprint data. Burndown remains pending.')
    grouped=defaultdict(dict)
    for row in rows:
        if not row.get('student_approval','').strip():raise ValueError('Every included row needs actual student approval.')
        day=date.fromisoformat(row['date']);points=float(row['agreed_remaining_sp'])
        if points<0:raise ValueError('Remaining SP cannot be negative.')
        key=(row['sprint'],day)
        if row['backlog_id'] in grouped[key]:raise ValueError('Duplicate item on the same day.')
        grouped[key][row['backlog_id']]=points
    destination=Path(destination);destination.mkdir(parents=True,exist_ok=True)
    for sprint in sorted({s for s,_ in grouped}):
        days=sorted(d for s,d in grouped if s==sprint)
        # Every observed date must explicitly contain the same tracked scope.
        scopes=[set(grouped[sprint,d]) for d in days]
        if any(scope!=scopes[0] for scope in scopes):raise ValueError('Scope differs between days: reconcile and document scope changes before plotting totals.')
        totals=[sum(grouped[sprint,d].values()) for d in days];peak=max(totals) or 1
        coords=[(90+i*760/max(len(days)-1,1),340-v/peak*240) for i,v in enumerate(totals)]
        content=['<svg xmlns="http://www.w3.org/2000/svg" width="960" height="440">','<rect width="960" height="440" fill="#f5f7fb"/>',f'<text x="900" y="45" text-anchor="end" font-family="Arial" font-size="24">Sprint {html.escape(sprint)} - actual remaining SP</text>','<path d="M80 80 V350 H900" fill="none" stroke="#65758b"/>',f'<polyline points="{" ".join(f"{x},{y}" for x,y in coords)}" fill="none" stroke="#246b86" stroke-width="3"/>']
        for (x,y),day,total in zip(coords,days,totals):content+=[f'<circle cx="{x}" cy="{y}" r="5" fill="#246b86"/>',f'<text x="{x}" y="{y-13}" text-anchor="middle" font-family="Arial">{total:g}</text>',f'<text x="{x}" y="385" text-anchor="middle" font-family="Arial" font-size="12">{day.isoformat()}</text>']
        content.append('</svg>');(destination/f'sprint-{sprint}-actual-burndown.svg').write_text('\n'.join(content),encoding='utf8')

if __name__=='__main__':
    if len(sys.argv)!=2:raise SystemExit('Usage: python tools/build_sprint_burndown.py actual-tracking.csv')
    try:build(sys.argv[1],Path(__file__).resolve().parents[1]/'docs/university-assignment/charts')
    except ValueError as e:raise SystemExit(str(e))
