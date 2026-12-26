// Start every test process in an isolated environment, including files with static imports.
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const serverRoot = fileURLToPath(new URL("../", import.meta.url));
const testEnv = { ...process.env, NODE_ENV: "test", DATABASE_URL: "" };
for (const key of Object.keys(testEnv)) {
  if (/^(RESEND_|GEMINI_|OPENAI_|SMTP_|TWILIO_|ADMIN_|JWT_SECRET$|RENDER_API_KEY$)/.test(key)) delete testEnv[key];
}
const files = readdirSync(new URL("./", import.meta.url)).filter(name => name.endsWith(".test.ts")).map(name => `test/${name}`);
const args = [...(process.argv.includes("--coverage") ? ["--experimental-test-coverage", "--test-reporter=tap"] : []), "--test", ...files];
const result = spawnSync(process.execPath, args, { cwd: serverRoot, env: testEnv, stdio: "inherit" });
if (result.error) { console.error("Cannot start isolated test runner"); process.exit(1); }
process.exit(result.status ?? 1);
