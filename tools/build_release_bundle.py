"""Create reviewable deployment archives without secrets, databases or automatic deployment."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import argparse, hashlib, json

ROOT=Path(__file__).resolve().parents[1]
SERVER=ROOT/'server' if (ROOT/'server/src').exists() else ROOT
OUT=ROOT/'output/release';OUT.mkdir(parents=True,exist_ok=True)
ci=json.loads((ROOT/'docs/university-assignment/evidence/github-ci-tech-current.json').read_text(encoding='utf-8-sig'))
if ci.get('conclusion')!='success':raise RuntimeError('A successful technical CI run is required')
parser=argparse.ArgumentParser()
parser.add_argument('--web-dist',type=Path,help='Optional verified build directory; avoids shipping old local preview pages')
args=parser.parse_args()
dist=args.web_dist or ROOT/'web/dist'
if not (dist/'.htaccess').exists() or 'Content-Security-Policy' not in (dist/'index.html').read_text(encoding='utf8'):
 raise RuntimeError('Build the production frontend with CSP first')
secret_values=[]
if (SERVER/'.env').exists():
 for line in (SERVER/'.env').read_text(encoding='utf-8-sig').splitlines():
  if '=' in line and not line.lstrip().startswith('#'):
   key,value=line.split('=',1);value=value.strip().strip('"').strip("'")
   if any(term in key.upper() for term in ['KEY','PASS','SECRET','TOKEN','DATABASE_URL']) and len(value)>=12:secret_values.append(value.encode())
def package(name,items):
 manifest=[]
 with ZipFile(OUT/name,'w',ZIP_DEFLATED) as archive:
  for source,target in items:
   data=source.read_bytes()
   if source.name=='.env' or source.suffix in ['.db','.sqlite'] or any(value in data for value in secret_values):raise RuntimeError('Secret or database inclusion blocked')
   manifest.append({'path':target,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()});archive.writestr(target,data)
  archive.writestr('release-manifest.json',json.dumps({'verified_code_commit':ci['headSha'],'ci':ci['url'],'deployment':'not performed','human_review':'pending','files':manifest},ensure_ascii=False,indent=2))
 with ZipFile(OUT/name) as archive:
  if archive.testzip():raise RuntimeError('Archive integrity failed')
 return {'file':name,'bytes':(OUT/name).stat().st_size,'sha256':hashlib.sha256((OUT/name).read_bytes()).hexdigest(),'files':len(items)}
front=package('hostinger-public-html.zip',[(p,p.relative_to(dist).as_posix()) for p in dist.rglob('*') if p.is_file()])
backend=[(SERVER/n,n) for n in ['package.json','package-lock.json','tsconfig.json']]
for folder in ['src','test']:
 backend += [(p,p.relative_to(SERVER).as_posix()) for p in (SERVER/folder).rglob('*') if p.is_file()]
backend += [(ROOT/'docs/university-assignment/production-activation-he.md','production-activation-he.md'),(ROOT/'docs/university-assignment/technical-review-closure-he.md','technical-review-closure-he.md')]
back=package('render-backend-source.zip',backend)
(OUT/'release-summary.json').write_text(json.dumps({'verified_code_commit':ci['headSha'],'archives':[front,back],'credential_scan':'passed','deployment':'not performed','human_review':'pending'},indent=2),encoding='utf8')
print(json.dumps({'archives':[front,back],'credential_scan':'passed','deployment':'not performed'}))
