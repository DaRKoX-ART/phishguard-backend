"""Create reviewable proposed backlog issues; never invent estimates, assignees or completion."""
from pathlib import Path
import csv, json, subprocess, sys

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'docs/university-assignment'
REPO='DaRKoX-ART/phishguard-backend'
def api(path,method='GET',data=None):
    args=['gh','api',path,'--method',method,'-H','Accept: application/vnd.github+json']
    if data is not None:args+=['--input','-']
    r=subprocess.run(args,input=json.dumps(data,ensure_ascii=False) if data is not None else None,text=True,encoding='utf8',capture_output=True)
    if r.returncode:raise RuntimeError(f'GitHub request failed for {path}: {r.stderr}')
    return json.loads(r.stdout) if r.stdout.strip() else None

rows=list(csv.DictReader((BASE/'product-backlog.csv').open(encoding='utf-8-sig')))
labels={r['name'] for r in api(f'repos/{REPO}/labels?per_page=100')}
needed={'feature','bug','tech-debt','spike','frontend','backend','infrastructure','testing','sprint-1','sprint-2','sprint-3','ai-assisted'}
for label in sorted(needed-labels):api(f'repos/{REPO}/labels','POST',{'name':label,'color':'246B86','description':'Academic backlog proposal; review and approval pending'})
milestones={r['title']:r['number'] for r in api(f'repos/{REPO}/milestones?state=all&per_page=100')}
for i in range(1,4):
    title=f'University Sprint {i} - proposed'
    if title not in milestones:
        milestones[title]=api(f'repos/{REPO}/milestones','POST',{'title':title,'description':'Proposed completion sprint for the existing system. No fabricated start/end dates, velocity or team approval.'})['number']
existing={r['title']:r for r in api(f'repos/{REPO}/issues?state=all&per_page=100') if 'pull_request' not in r}
mapping={}
for row in rows:
    id=row['ID'];title=f"[{id}] {row['Title']}"
    parent=mapping.get(row['Parent ID'])
    body=f"""## AI-assisted proposal / טיוטה לאישור הסטודנטים

Backlog ID: **{id}**. Type: {row['Type']}. Parent: {parent['url'] if parent else row['Parent ID'] or 'none'}.

{row['Description']}

### Acceptance criteria

{row['Acceptance criteria']}

### Repository evidence and current status

{row['Source files']}

Verified implementation status: {row['Verified implementation status']}. This describes existing code or local fixes, not a completed team sprint. The issue stays open until human review and acceptance.

Priority proposal: {row['Priority proposal']}. Dependencies: {row['Dependencies'] or 'none specified'}.

### Estimation and ownership

AI suggested SP: {row['AI suggested SP'] or 'not estimated at Epic level'}. Team agreed SP: **pending**. Assignee: **pending**. Human approval: **pending**.

Do not add parent Story Points to child task estimates. No real Planning Poker or user survey has been fabricated.

Related review: https://github.com/{REPO}/pull/2 (T03/T06/T09/T18). University documents: docs/university-assignment/ on branch codex/university-quality-review.
"""
    item=existing.get(title)
    if item is None:
        payload={'title':title,'body':body,'labels':sorted(set(row['Labels'].split(';'))&needed|{'ai-assisted'})}
        if row['Sprint proposal'] in ['1','2','3']:payload['milestone']=milestones[f"University Sprint {row['Sprint proposal']} - proposed"]
        item=api(f'repos/{REPO}/issues','POST',payload)
    mapping[id]={'number':item['number'],'database_id':item['id'],'url':item['html_url'],'parent':row['Parent ID'],'state':item['state']}
    (BASE/'evidence/github-backlog-map.json').write_text(json.dumps(mapping,ensure_ascii=False,indent=2),encoding='utf8')
    print(f'{id}: #{item["number"]}',flush=True)
for id,item in mapping.items():
    if item['parent']:
        parent=mapping[item['parent']]
        current=api(f'repos/{REPO}/issues/{parent["number"]}/sub_issues?per_page=100')
        if not any(r['id']==item['database_id'] for r in current):
            api(f'repos/{REPO}/issues/{parent["number"]}/sub_issues','POST',{'sub_issue_id':item['database_id']})
        confirmed=api(f'repos/{REPO}/issues/{item["number"]}/parent')
        if confirmed['number']!=parent['number']:raise RuntimeError('Parent mismatch')
        item['native_parent_verified']=True
(BASE/'evidence/github-backlog-map.json').write_text(json.dumps(mapping,ensure_ascii=False,indent=2),encoding='utf8')
print(f'Created/verified {len(mapping)} open proposals with real parent links.',flush=True)
