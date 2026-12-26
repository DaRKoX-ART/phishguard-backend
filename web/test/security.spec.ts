import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {securityPolicy} from '../security-policy';
const user={id:1,name:'Reviewer',email:'reviewer@example.test',role:'admin'};
const logo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII=';
const template={id:1,name:'Security fixture',scenario:'security-fixture',language:'en',difficulty:'easy',subject:'Hello {{name}}',sender_name:'Training',sender_email:'training@example.test',landing_title:'Training',landing_fields:[],red_flags:[],sms_text:null,
 body_html:`<table style="background:#fff"><tr><td><img alt="Original logo" src="${logo}"><p>Hello {{name}}</p><a href="{{link}}">Training link</a><img src="/missing.png" onerror="window.editorXss=true"><svg onload="window.editorXss=true"></svg><script>window.editorXss=true</script><iframe srcdoc="<script>parent.editorXss=true</script>"></iframe></td></tr></table>`};
test.beforeEach(async({page})=>{
 await page.route('**/config.js',r=>r.fulfill({contentType:'application/javascript',body:'window.__PG_API__="https://phishguard-api-n793.onrender.com";'}));
 await page.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
 await page.route('https://fonts.gstatic.com/**',r=>r.abort());
 await page.route('https://phishguard-api-n793.onrender.com/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  const result=path.endsWith('/auth/login')?{token:'test-bearer-not-a-real-token',user}:path.endsWith('/templates')?[template]:path.endsWith('/auth/me')?user:path.endsWith('/reports')?{totals:{targets:0,sent:0,opened:0,clicked:0,submitted:0,educated:0,reported:0,failed:0,risk:0,level:'low'},departments:[],templates:[],campaigns:[],risky:[],timeline:[],improvement:{mostImproved:[],worsening:[]}}:[];
  return r.fulfill({json:result,headers:{'Access-Control-Allow-Origin':'http://127.0.0.1:4173','Access-Control-Allow-Headers':'Authorization,Content-Type'}});
 });
});
async function login(page:any){await page.goto('/login');await page.getByLabel('Email',{exact:true}).fill(user.email);await page.getByLabel('Password',{exact:true}).fill('test-password-only');await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page).toHaveURL(/dashboard/);}

test('production CSP matches Apache, blocks injected script and disallowed connections',async({page})=>{
 const response=await page.goto('/login');expect(response!.headers()['content-security-policy']).toBe(securityPolicy);
 const apache=readFileSync(new URL('../public/.htaccess',import.meta.url),'utf8');expect(apache).toContain('Header always set Content-Security-Policy "'+securityPolicy+'"');
 await page.evaluate(()=>{const script=document.createElement('script');script.textContent='window.injectedScriptRan=true';document.body.append(script);const image=document.createElement('img');image.setAttribute('onerror','window.injectedHandlerRan=true');image.src='/missing-csp.png';document.body.append(image);});
 let externalRequest=false;await page.route('https://untrusted.example/**',r=>{externalRequest=true;return r.fulfill({body:'unexpected'});});
 const blocked=await page.evaluate(async()=>{try{await fetch('https://untrusted.example/collect');return false;}catch{return true;}});
 expect(blocked).toBe(true);expect(externalRequest).toBe(false);
 await expect.poll(()=>page.evaluate(()=>Boolean((window as any).injectedScriptRan||(window as any).injectedHandlerRan))).toBe(false);
});

test('bearer stays in memory and refresh clears authentication and legacy storage',async({page})=>{
 await page.addInitScript(()=>{sessionStorage.setItem('pg_token','legacy-token');localStorage.setItem('pg_token','legacy-token');});
 await login(page);
 expect(await page.evaluate(()=>[sessionStorage.getItem('pg_token'),localStorage.getItem('pg_token')])).toEqual([null,null]);
 await page.reload();await expect(page).toHaveURL(/login/);
 expect(await page.evaluate(()=>[sessionStorage.getItem('pg_token'),localStorage.getItem('pg_token')])).toEqual([null,null]);
});

test('editable template strips active markup while preserving logo, layout and placeholders',async({page})=>{
 await login(page);await page.getByRole('link',{name:'Templates',exact:true}).click();await page.getByRole('link',{name:'Security fixture',exact:true}).click();
 const editor=page.locator('[contenteditable="true"]');await expect(editor).toContainText('Hello {{name}}');
 await expect(editor.locator('table')).toHaveCount(1);await expect(editor.locator('img[alt="Original logo"]')).toHaveAttribute('src',logo);
 expect(await editor.locator('script,iframe,svg,[onerror],[onload]').count()).toBe(0);
 expect(await page.evaluate(()=>Boolean((window as any).editorXss))).toBe(false);
 const frame=page.getByTitle('message');await expect(frame).toHaveAttribute('sandbox','');
 await page.screenshot({path:'test-results/template-security.png',fullPage:true});
});
