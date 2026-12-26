import assert from "node:assert/strict";
import { test } from "node:test";
import { recipientAllowed } from "../src/mailer.ts";
import { cleanHtml, fillTemplate, fillText } from "../src/render.ts";
import { isPhone } from "../src/sms.ts";
import { csvCell, riskLevel, riskScore } from "../src/stats.ts";

test("email table colours and dimensions survive sanitising while executable attributes do not", () => {
  const html=cleanHtml('<table width="540" cellpadding="0" cellspacing="0" bgcolor="#ffffff" onclick="alert(1)"><tr><td height="75" bgcolor="#1e2026" valign="middle"><a href="{{link}}" onmouseover="steal()">Open</a></td></tr></table>');
  for(const value of ['width="540"','cellpadding="0"','cellspacing="0"','bgcolor="#ffffff"','bgcolor="#1e2026"','height="75"','valign="middle"'])assert.ok(html.includes(value));
  assert.ok(!html.includes("onclick")&&!html.includes("onmouseover"));
});

test("risk score rises with clicks and submissions and falls with reports", () => {
  assert.equal(riskScore({ sent: 0, clicked: 0, submitted: 0, reported: 0 }), 0);
  assert.equal(riskScore({ sent: 2, clicked: 1, submitted: 0, reported: 0 }), 25);
  assert.equal(riskScore({ sent: 1, clicked: 1, submitted: 1, reported: 0 }), 100);
  assert.equal(riskScore({ sent: 1, clicked: 0, submitted: 0, reported: 1 }), 0);
  assert.equal(riskLevel(100), "critical");
  assert.equal(riskLevel(0), "low");
});

test("email is limited to exact allowed domains", () => {
  const allowed = ["company.demo"];
  assert.ok(recipientAllowed("a@Company.Demo", allowed));
  assert.ok(!recipientAllowed("a@evil-company.demo", allowed));
  assert.ok(!recipientAllowed("a@company.demo.evil.com", allowed));
  assert.ok(!recipientAllowed("a@company.demo", []));
});

test("an individually allowed test inbox does not allow its whole public email domain",()=>{
 assert.ok(recipientAllowed("Owner@Public.Example",[],["owner@public.example"]));
 assert.ok(!recipientAllowed("someoneelse@public.example",[],["owner@public.example"]));
});

test("template values are escaped and scripts are removed", () => {
  assert.equal(fillTemplate("{{name}}", { name: "<b>", department: "", link: "" }), "&lt;b&gt;");
  const cleaned = cleanHtml('<p onclick="x()">hi</p><script>x()</script><a href="javascript:x()">a</a><a href="{{link}}">b</a>');
  assert.ok(!cleaned.includes("onclick") && !cleaned.includes("script"));
  assert.ok(cleaned.includes('href="{{link}}"'));
});

test("CSV cells cannot start a spreadsheet formula", () => {
  assert.equal(csvCell("=1+1"), "\"'=1+1\"");
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell(null), '""');
});

test("archive placeholders use each recipient's own name, email and organisation", () => {
  const template = '{{.FirstName}}|{{.LastName}}|{{.Email}}|{{company_name}}|{{name}}|{{department}}|{{.URL}}';
  const values = { name: '  Lina Abu Ali  ', email: 'lina@company.demo', department: 'R&D', link: 'https://training.test/l/one' };
  assert.equal(fillTemplate(template, values), 'Lina|Abu Ali|lina@company.demo|company.demo|  Lina Abu Ali  |R&amp;D|https://training.test/l/one');
  assert.equal(fillTemplate('{{.FirstName}} {{.LastName}} {{.Email}}', { ...values, name: 'Omar', email: 'omar@other.demo' }), 'Omar  omar@other.demo');
  assert.equal(fillTemplate('{{.FirstName}}', { ...values, name: '<script>' }), '&lt;script&gt;');
  assert.equal(fillText('{{.Email}} {{company_name}}', { ...values, company: 'Example & Co' }), 'lina@company.demo Example & Co');
});

test("embedded email logos survive sanitising while active data content is removed", () => {
  assert.ok(cleanHtml('<img src="data:image/png;base64,aGVsbG8=" onerror="alert(1)">').includes('src="data:image/png;base64,aGVsbG8="'));
  assert.ok(!cleanHtml('<img src="data:image/svg+xml;base64,PHN2Zz4=" onerror="alert(1)">').includes("src="));
  assert.ok(!cleanHtml('<a href="data:text/html;base64,aGVsbG8=">Open</a>').includes("href="));
});

test("SMS text is filled without HTML-escaping", () => {
  assert.equal(fillText("Hi {{name}} ({{department}}): {{link}}", { name: "R&D Dana", department: "R&D", link: "x" }), "Hi R&D Dana (R&D): x");
  assert.equal(fillText("line1\nline2\t{{link}}", { name: "", department: "", link: "x" }), "line1 line2 x");
});

test("only a plausible international phone number passes", () => {
  assert.ok(isPhone("+15551234567"));
  assert.ok(!isPhone("0501234567"));
  assert.ok(!isPhone("+1555"));
  assert.ok(!isPhone("not a phone"));
});
