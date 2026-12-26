// No recipient: verify connection only. With recipient: send one explicit, non-simulation test.
import { sendMail, verifyMail } from "./mailer.ts";
try {
  console.log(await verifyMail());
  const to = process.argv[2];
  if (to) {
    await sendMail({ to, fromName: "PhishGuard", subject: "PhishGuard — delivery verification", html: "<p>This is a requested delivery check, not a phishing simulation. Confirm receipt in your inbox.</p>" });
    console.log("The provider accepted the test message. Confirm receipt in the recipient inbox.");
  } else console.log("Connection check only; no message was sent.");
} catch (error) {
  console.error((error as Error).message); process.exitCode = 1;
}
