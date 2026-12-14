import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import type { AddressInfo } from "node:net";
process.env.DATABASE_URL = "";
process.env.NODE_ENV = "test";
const { initDb, query } = await import("../src/db.ts");
const { createApp } = await import("../src/app.ts");
const { signToken } = await import("../src/auth.ts");
const { setAiTransport, runAi, aiRequest, geminiBody, geminiResponse } = await import("../src/ai.ts");
const { config } = await import("../src/config.ts");
const { HttpError } = await import("../src/http.ts");
let db: Awaited<ReturnType<typeof initDb>>;
let server: ReturnType<ReturnType<typeof createApp>["listen"]>;
let base: string;
let admin: string;
let employee: string;
const answer = { answer: "No messages have been sent. There is not enough evidence to rank departments.", suggestions: ["Start a baseline campaign."], template: null, campaign: null };
const envelope = (data: unknown) => ({ status: "completed", output: [{ content: [{ type: "output_text", text: JSON.stringify(data) }] }] });
before(async () => {
  db = await initDb("memory://");
  await query("INSERT INTO users (email,name,password_hash,role) VALUES ('admin@test.demo','Admin','unused','admin'),('employee@test.demo','Employee','unused','employee')");
  await query("INSERT INTO employees (name,email,department) VALUES ('Private Person','private@test.demo','Finance')");
  await query(`INSERT INTO templates (scenario,language,name,subject,sender_name,sender_email,body_html,landing_title)
    VALUES ('test-template','en','Test','Hello {{.FirstName}}','IT','it@test.demo','<a href="{{link}}">Open</a>','Sign in')`);
  admin = signToken(1); employee = signToken(2);
  server = createApp().listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  setAiTransport(async () => envelope(answer));
});
after(async () => { setAiTransport(); server.close(); await db.close(); });
const call = async (path: string, token?: string, body?: unknown) => {
  const res = await fetch(base + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: await res.json() };
};
const request = (extra: object = {}) => aiRequest.parse({ task: "analyse", language: "en", message: "What should we do next?", ...extra });

test("AI and aggregate data require a manager role", async () => {
  assert.equal((await call("/ai/status")).status, 401);
  assert.equal((await call("/ai/insights", employee)).status, 403);
  const snapshot = await call("/ai/insights", admin);
  assert.equal(snapshot.body.evidence, "no_sent_messages");
  assert.equal(snapshot.body.rates.click, null);
  assert.equal(snapshot.body.inventory.employees, 1);
});
test("AI uses aggregate evidence and structured output without employee identities", async () => {
  setAiTransport(async (body) => {
    const sent = JSON.stringify(body);
    assert.ok(!sent.includes("Private Person") && !sent.includes("private@test.demo"));
    assert.equal(body.store, false);
    assert.equal((body.text as any).format.strict, true);
    return envelope(answer);
  });
  const res = await call("/ai/assist", admin, request());
  assert.equal(res.status, 200);
  assert.equal(res.body.answer, answer.answer);
  assert.equal((await query("SELECT outcome FROM ai_activity"))[0].outcome, "completed");
});
test("AI never creates or launches campaigns from a suggestion", async () => {
  setAiTransport(async () => envelope({ ...answer, campaign: { name: "Proposed", description: "Baseline", template_id: 1, department: "Finance" } }));
  const result = await runAi(request({ task: "campaign" }), "admin");
  assert.equal(result.campaign?.template_id, 1);
  assert.equal((await query("SELECT count(*)::int AS n FROM campaigns"))[0].n, 0);
});
test("unknown campaign templates and departments are rejected", async () => {
  setAiTransport(async () => envelope({ ...answer, campaign: { name: "Proposed", description: "", template_id: 999, department: "Finance" } }));
  await assert.rejects(() => runAi(request({ task: "campaign" }), "admin"), /unavailable template/);
  setAiTransport(async () => envelope({ ...answer, campaign: { name: "Proposed", description: "", template_id: 1, department: "Invented" } }));
  await assert.rejects(() => runAi(request({ task: "campaign" }), "admin"), /unknown department/);
});
test("generated HTML is sanitised and links are restricted to the training placeholder", async () => {
  setAiTransport(async () => envelope({ ...answer, template: { name: "Draft", subject: "Draft", sender_name: "IT", difficulty: "medium", landing_title: "Sign in", red_flags: ["Unexpected request"], body_html: '<script>alert(1)</script><p onclick="x()" style="background:url(https://external.example/bg)">Hello {{.FirstName}}</p><img src="https://external.example/pixel"><a href="https://external.example">External</a><a href="{{link}}">Open</a>' } }));
  const result = await runAi(request({ task: "template" }), "admin");
  assert.ok(!result.template!.body_html.includes("script") && !result.template!.body_html.includes("onclick"));
  assert.ok(!result.template!.body_html.includes("external.example"));
  assert.equal((await query("SELECT count(*)::int AS n FROM templates"))[0].n, 1);
});
test("missing screenshot greeting is repaired in each language without duplicating existing greetings", async () => {
  const template = { name: "Draft", subject: "Draft", sender_name: "IT", difficulty: "medium", landing_title: "Training", red_flags: ["Unexpected link"], body_html: '<table><tr><td>Document shared</td></tr></table><a href="{{link}}">Open</a>' };
  for (const [language, greeting] of [["en", "Hello"], ["ar", "مرحبًا"], ["he", "שלום"]]) {
    setAiTransport(async () => envelope({ ...answer, template }));
    const result = await runAi(request({ task: "template", language }), "admin");
    assert.ok(result.template!.body_html.includes(`${greeting} {{.FirstName}}`));
    assert.ok(result.template!.body_html.includes("Document shared"));
    const { fillTemplate } = await import("../src/render.ts");
    assert.ok(fillTemplate(result.template!.body_html, { name: "Lina Test", department: "IT", link: "https://training.example" }).includes(`${greeting} Lina`));
  }
  for (const placeholder of ["{{.FirstName}}", "{{name}}", "{{ FirstName }}"]) {
    setAiTransport(async () => envelope({ ...answer, template: { ...template, body_html: `<p>Welcome ${placeholder}</p>${template.body_html}` } }));
    const result = await runAi(request({ task: "template" }), "admin");
    assert.ok(!result.template!.body_html.includes("Hello"));
    assert.equal(result.template!.body_html.match(/\{\{(?:\.FirstName|name)\}\}/g)?.length, 1);
  }
});

test("provider refusal, invalid JSON and incomplete answers have actionable errors", async () => {
  setAiTransport(async () => ({ status: "completed", output: [{ content: [{ type: "refusal" }] }] }));
  await assert.rejects(() => runAi(request(), "admin"), /could not help/);
  setAiTransport(async () => ({ status: "incomplete" }));
  await assert.rejects(() => runAi(request(), "admin"), /incomplete/);
  setAiTransport(async () => ({ status: "completed", output: [{ content: [{ type: "output_text", text: "invalid" }] }] }));
  await assert.rejects(() => runAi(request(), "admin"), /invalid answer/);
});
test("unconfigured AI is explicitly unavailable rather than a simulated response", async () => {
  const key = config.aiKey;
  config.aiKey = ""; setAiTransport();
  try { await assert.rejects(() => runAi(request(), "admin"), /not connected/); }
  finally { config.aiKey = key; setAiTransport(async () => envelope(answer)); }
});
test("image and request validation reject unsupported payloads", () => {
  assert.equal(aiRequest.safeParse({ task: "ask", message: "" }).success, false);
  assert.equal(aiRequest.safeParse({ task: "ask", message: "Hi", image: "https://external.example/image.png" }).success, false);
  assert.equal(aiRequest.safeParse({ task: "ask", message: "Hi", image: "data:image/svg+xml;base64,PHN2Zz4=" }).success, false);
});

test("original logo bytes survive generation without accepting model image URLs", async () => {
  const logo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aXioAAAAASUVORK5CYII=";
  const template = { name: "Original logo", subject: "Training", sender_name: "Training", difficulty: "easy", landing_title: "Training", red_flags: ["Unexpected link"], body_html: '<div>{{original_logo}}</div><img src="https://untrusted.example/logo.png"><p>Hello {{.FirstName}}</p><a href="{{link}}">Review</a>' };
  setAiTransport(async (body) => {
    assert.ok(!JSON.stringify(body).includes(logo), "cropped asset does not need model processing");
    return envelope({ ...answer, template });
  });
  for (const html of [template.body_html, template.body_html.replace("{{original_logo}}", ""), template.body_html.replace('<div>{{original_logo}}</div>', '<div style="color:{{original_logo}}">Header</div>')]) {
    setAiTransport(async () => envelope({ ...answer, template: { ...template, body_html: html } }));
    const result = await runAi(request({ task: "template", logo }), "admin");
    assert.ok(result.template?.body_html.includes(logo));
    assert.ok(!result.template?.body_html.includes("untrusted.example"));
    assert.equal(result.template?.body_html.match(/<img\b/g)?.length, 1);
    assert.ok(!result.template?.body_html.includes("{{original_logo}}"));
  }
  assert.equal(aiRequest.safeParse({ task: "template", message: "Create", logo: "data:image/svg+xml;base64,PHN2Zz4=" }).success, false);
});

test("screenshot input is forwarded as vision content and template context is bounded", async () => {
  setAiTransport(async (body) => {
    const input = body.input as any[];
    assert.ok(input.at(-1).content.some((part: any) => part.type === "input_image" && part.image_url.startsWith("data:image/png;base64,")));
    assert.ok(input.at(-1).content[0].text.includes("selected_template"));
    return envelope(answer);
  });
  const result = await runAi(request({ task: "review", template_id: 1, image: "data:image/png;base64,iVBORw0KGgo=" }), "admin");
  assert.equal(result.answer, answer.answer);
});

test("screenshot templates automatically embed a cropped logo without a manual logo field", async () => {
  const sharp = (await import("sharp")).default;
  const png = await sharp({ create: { width: 100, height: 100, channels: 3, background: "#3156aa" } }).png().toBuffer();
  let calls=0;
  setAiTransport(async (body) => {
    calls++;
    if((body.text as any).format.name === "screenshot_measurements")return envelope({email_bounds:{left:0,top:0,right:800,bottom:1000},logo_bounds:{left:100,top:100,right:500,bottom:300},logo_text:"NORTHSTAR",body_font_px:13,heading_font_px:20,page_background:"#eeeeee",email_background:"#ffffff",layout_notes:"Flat 80px panel"});
    const input=(body.input as any[]).at(-1).content;
    const measured=JSON.parse(input[0].text);
    assert.equal(measured.reference_measurements.width_px,80);
    assert.equal(input[1].detail,"high");
    return envelope({ ...answer, template: { name: "Auto", subject: "Auto", sender_name: "Training", difficulty: "easy", landing_title: "Training", red_flags: ["Unexpected request"], logo_bounds: {left:0,top:0,right:1000,bottom:1000}, logo_text:"wrong",logo_width:500, body_html: '<table><tr><td style="height:10px;overflow:hidden">{{original_logo}}<span>NORTHSTAR</span></td></tr></table><p>NORTHSTAR</p><a href="{{link}}">Open</a>' } });
  });
  const result = await runAi(request({task:"template",image_mode:"reference",image:`data:image/png;base64,${png.toString("base64")}`}),"admin");
  const src = /src="(data:image\/png;base64,[^"]+)"/.exec(result.template!.body_html)![1];
  const metadata = await sharp(Buffer.from(src.split(",")[1],"base64")).metadata();
  assert.equal(calls,2);
  assert.equal(metadata.width,50);assert.equal(metadata.height,30);
  assert.ok(result.template!.body_html.includes("{{.FirstName}}"));
  assert.ok(!result.template!.body_html.includes("{{original_logo}}"));
  assert.equal(result.template!.body_html.match(/NORTHSTAR/g)?.length,1,"only the footer/body company reference remains");
  assert.ok(result.template!.body_html.includes('width="50"'));
  assert.ok(result.template!.body_html.includes('width:80px'));
  assert.ok(!result.template!.body_html.includes('overflow:hidden'));
});

test("safe provider failures reach the UI and are recorded as failures", async () => {
  setAiTransport(async () => { throw new HttpError(503, "AI key rejected. Update the server configuration."); });
  const result = await call("/ai/assist", admin, request());
  assert.equal(result.status, 503);
  assert.match(result.body.error, /AI key rejected/);
  const activity = await query("SELECT outcome FROM ai_activity ORDER BY id DESC LIMIT 1");
  assert.equal(activity[0].outcome, "error");
});

test("Gemini adapter preserves instruction priority, role history, JSON constraints and inline images", () => {
  const body = geminiBody({ instructions: "System instructions", input: [{ role: "assistant", content: "Previous answer" }, { role: "user", content: [{ type: "input_text", text: "Question" }, { type: "input_image", image_url: "data:image/png;base64,aGVsbG8=" }] }], text: { format: { schema: { type: "object" } } }, max_output_tokens: 2000 });
  assert.equal(body.systemInstruction.parts[0].text, "System instructions");
  assert.equal(body.contents[0].role, "model");
  assert.deepEqual(body.contents[1].parts[1], { inlineData: { mimeType: "image/png", data: "aGVsbG8=" } });
  assert.equal(body.generationConfig.responseMimeType, "application/json");
  const raw = { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "internal", thought: true }, { text: '{"answer":"Hello"}' }] } }] };
  assert.equal(geminiResponse(raw).output[0].content[0].text, '{"answer":"Hello"}');
  assert.equal(geminiResponse({ candidates: [{ finishReason: "MAX_TOKENS" }] }).status, "incomplete");
  assert.equal(geminiResponse({ promptFeedback: { blockReason: "SAFETY" } }).output[0].content[0].type, "refusal");
});
