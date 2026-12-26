"""Package academic outputs, editable sources and review patches without secrets or databases."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from datetime import datetime, timezone
import hashlib, json

ROOT=Path(__file__).resolve().parents[1]
BASE=ROOT/'docs/university-assignment'
OUT=ROOT/'output/university-assignment';OUT.mkdir(parents=True,exist_ok=True)
secrets=[]
SERVER=ROOT/'server' if (ROOT/'server/src').exists() else ROOT
env=SERVER/'.env'
if env.exists():
 for line in env.read_text(encoding='utf-8-sig').splitlines():
  if '=' in line and not line.lstrip().startswith('#'):
   key,value=line.split('=',1);value=value.strip().strip('"').strip("'")
   if any(word in key.upper() for word in ['KEY','PASS','SECRET','TOKEN','DATABASE_URL']) and len(value)>=12:secrets.append(value.encode())

docs=[(p,'docs/university-assignment/'+p.relative_to(BASE).as_posix()) for p in BASE.rglob('*') if p.is_file()]
exports=[(p,'exports/'+p.name) for p in OUT.iterdir() if p.suffix in ['.pdf','.html']]
tools=[(ROOT/'tools'/n,'tools/'+n) for n in ['build_university_assignment.py','export_university_report.py','analyze_university_survey.py','build_sprint_burndown.py','sync_university_backlog.py','package_university_assignment.py','build_submission.py','requirements-academic.txt','refresh_review_delivery.py','build_student_workbook.py','finalize_technical_review.py','build_release_bundle.py']]
code_names=['src/config.ts','src/db.ts','src/auth.ts','src/schema.sql','src/routes/auth.ts','src/routes/employees.ts','src/routes/templates.ts','src/routes/reports.ts','src/routes/campaigns.ts','test/api.test.ts','test/transactions.test.ts','test/postgres.integration.ts','test/run-tests.mjs','package.json']
code_names += ['src/app.ts','src/delivery.ts','src/mailer.ts','src/mailQueue.ts','src/routes/mailWebhook.ts','src/routes/operations.ts','test/mail-queue.test.ts','test/report-performance.ts','package-lock.json']
code=[(SERVER/n,'review-code/server/'+n) for n in code_names]
code += [(ROOT/'web'/n,'review-code/web/'+n) for n in ['src/i18n.tsx','src/main.tsx','src/pages/Settings.tsx','src/pages/Templates.tsx']]
code += [(ROOT/'web'/n,'review-code/web/'+n) for n in ['src/api.ts','src/pages/Campaigns.tsx','src/pages/Reports.tsx','public/.htaccess','security-policy.ts','vite.config.ts','playwright.config.ts','test/security.spec.ts','package.json','package-lock.json']]
code += [(ROOT/'.github/workflows/backend-ci.yml','review-code/.github/workflows/backend-ci.yml')]

def package(name,items):
 entries=[]
 for path,arc in items:
  if not path.exists():raise RuntimeError('Missing expected package input: '+str(path))
  data=path.read_bytes()
  if path.name=='.env' or any(s in data for s in secrets):raise RuntimeError('Credential scan failed; package stopped')
  entries.append({'path':arc,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()})
 manifest={'built_at_utc':datetime.now(timezone.utc).isoformat(),'ai_assisted':True,'human_approval':'pending','credential_scan':'passed','files':entries,'production_deployment':'not performed','raw_survey_responses':'not included'}
 target=OUT/name
 with ZipFile(target,'w',ZIP_DEFLATED) as z:
  for path,arc in items:z.write(path,arc)
  z.writestr('package-manifest.json',json.dumps(manifest,ensure_ascii=False,indent=2))
 with ZipFile(target) as z:
  if z.testzip() is not None:raise RuntimeError('ZIP integrity check failed')
 return {'file':name,'bytes':target.stat().st_size,'sha256':hashlib.sha256(target.read_bytes()).hexdigest(),'entries':len(entries)}

full=package('PhishGuard_University_Assignment_Pack.zip',docs+exports+tools+code)
partner_names=['presentation-he.md','presentation-data.json','presentation-partner-handover-ar.md','mvp.md','architecture.md','test-results.md','human-input-required.md','student-explanation-guide-ar.md']
partner=[(BASE/n,n) for n in partner_names]
partner += [(OUT/'presentation-he.html','presentation-he.html')]
partner += [(p,'diagrams/'+p.name) for p in (BASE/'charts').glob('*.svg')]
partner += [(OUT/'PhishGuard_University_Assignment_HE.pdf','report/PhishGuard_University_Assignment_HE.pdf')]
small=package('PhishGuard_Partner_Presentation_Pack.zip',partner)
(OUT/'package-summary.json').write_text(json.dumps({'packages':[full,small],'credential_scan':'passed','zip_integrity':'passed'},indent=2),encoding='utf8')
print(json.dumps({'packages':[full,small],'credential_scan':'passed','zip_integrity':'passed'},ensure_ascii=False))
