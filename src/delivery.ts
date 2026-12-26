import { config } from "./config.ts";
import { one, query } from "./db.ts";
import { sendMail } from "./mailer.ts";
import { fillTemplate, fillText } from "./render.ts";
import { sendSms } from "./sms.ts";
import { enqueueMail, processMailJobs } from "./mailQueue.ts";

const inFlight = new Set<number>();

/**
 * Only clicking a link redirects someone to the awareness page, so an employee who correctly
 * ignored the simulation never sees the red flags unless we tell them. One reminder, once.
 */
const REMINDER: Record<string, { subject: string; body: (link: string) => string; sms: (link: string) => string }> = {
  en: {
    subject: "Well done — here's what gave it away",
    body: (link) => `<p>You recently received a phishing-awareness simulation and did not click the link. Well done.</p><p>See what the warning signs were, so you can spot them even faster next time: <a href="${link}">${link}</a></p>`,
    sms: (link) => `Well done, you avoided a phishing simulation. See what gave it away: ${link}`,
  },
  ar: {
    subject: "أحسنت — هاي العلامات اللي كانت تدلّ عليها",
    body: (link) => `<p>وصلتك رسالة محاكاة تدريبية للتصيّد وما ضغطت على رابطها. أحسنت.</p><p>شوف علامات التحذير عشان تلاحظها أسرع المرة الجاية: <a href="${link}">${link}</a></p>`,
    sms: (link) => `أحسنت، تفاديت محاكاة تصيّد تدريبية. شوف العلامات: ${link}`,
  },
  he: {
    subject: "כל הכבוד — הנה הסימנים שהסגירו את זה",
    body: (link) => `<p>קיבלת לאחרונה סימולציית תרגול פישינג ולא לחצת על הקישור. כל הכבוד.</p><p>הנה סימני האזהרה, כדי שתזהה אותם מהר יותר בפעם הבאה: <a href="${link}">${link}</a></p>`,
    sms: (link) => `כל הכבוד, נמנעת מסימולציית פישינג. לסימנים: ${link}`,
  },
};

/** Sends the one-time awareness reminder to anyone who received a real message and never clicked it. */
export async function sendReminders(afterSeconds = config.reminderAfterSeconds): Promise<number> {
  const pending = await query(
    `SELECT r.id, r.token, r.campaign_id, e.email, e.phone, e.language, c.delivery
       FROM recipients r JOIN employees e ON e.id = r.employee_id JOIN campaigns c ON c.id = r.campaign_id
      WHERE r.sent_at IS NOT NULL AND r.reminder_sent_at IS NULL AND r.clicked_at IS NULL AND r.error IS NULL
        AND NOT EXISTS (SELECT 1 FROM mail_jobs j WHERE j.recipient_id=r.id AND j.kind='campaign' AND j.provider_status IN ('bounced','failed','suppressed','complained'))
        AND c.delivery IN ('email', 'sms') AND c.status IN ('running', 'completed')
        AND r.sent_at <= now() - make_interval(secs => $1)`,
    [afterSeconds],
  );
  let accepted = 0;
  for (const id of new Set(pending.filter(r=>r.delivery==='email').map(r=>r.campaign_id))) {
    await enqueueMail(id,REMINDER,afterSeconds);
    accepted += await processMailJobs(id,'reminder');
  }
  for (const r of pending.filter(r=>r.delivery==='sms')) {
    const link = `${config.appUrl}/a/${r.token}`;
    const text = REMINDER[r.language] ?? REMINDER.en;
    try {
      if (r.delivery === "sms") await sendSms({ to: r.phone, text: text.sms(link) });
      else await sendMail({ to: r.email, fromName: "PhishGuard", subject: text.subject, html: text.body(link) });
      await query("UPDATE recipients SET reminder_sent_at = now() WHERE id = $1", [r.id]);
      accepted++;
    } catch {
      // Left for the next tick to retry; sent_at/error on the original message are untouched.
    }
  }
  return accepted;
}

/** Delivers every not-yet-sent recipient of a running campaign. Safe to call again: it resumes. */
export async function deliver(campaignId: number): Promise<void> {
  if (inFlight.has(campaignId)) return;
  inFlight.add(campaignId);
  try {
    const campaign = await one("SELECT delivery FROM campaigns WHERE id = $1 AND status = 'running'", [campaignId]);
    if (!campaign) return;
    if (campaign.delivery === 'email') {
      await enqueueMail(campaignId);
      await processMailJobs(campaignId,'campaign');
      return;
    }
    if (campaign.delivery === "inbox") {
      await query("UPDATE recipients SET sent_at = now() WHERE campaign_id = $1 AND sent_at IS NULL", [campaignId]);
      return;
    }
    const link = (token: string) => `${config.appUrl}/l/${token}`;
    const send =
      campaign.delivery === "sms"
        ? async (r: any) => sendSms({ to: r.phone, text: fillText(r.sms_text, { name: r.name, email: r.email, department: r.department, link: link(r.token) }) })
        : async (r: any) => {
            const values = { name: r.name, email: r.email, department: r.department, link: link(r.token) };
            const body = fillTemplate(r.body_html, values);
            const dir = r.language === "en" ? "ltr" : "rtl";
            const pixel = `<img src="${config.apiUrl}/api/t/${r.token}/pixel.gif" width="1" height="1" alt="">`;
            await sendMail({ to: r.email, fromName: r.sender_name, subject: fillText(r.subject, values), html: `<div dir="${dir}">${body}</div>${pixel}` });
          };
    const columns =
      campaign.delivery === "sms"
        ? "r.id, r.token, e.phone, e.email, e.name, e.department, t.sms_text"
        : "r.id, r.token, e.email, e.name, e.department, t.subject, t.sender_name, t.body_html, t.language";
    const pending = await query(
      `SELECT ${columns} FROM recipients r JOIN employees e ON e.id = r.employee_id JOIN templates t ON t.id = r.template_id
        WHERE r.campaign_id = $1 AND r.sent_at IS NULL AND r.error IS NULL`,
      [campaignId],
    );
    for (let i = 0; i < pending.length; i += 5) {
      await Promise.all(pending.slice(i, i + 5).map(async (r) => {
        try {
          await send(r);
          await query("UPDATE recipients SET sent_at = now() WHERE id = $1", [r.id]);
        } catch (error) {
          await query("UPDATE recipients SET error = $2 WHERE id = $1", [r.id, String((error as Error).message).slice(0, 300)]);
        }
      }));
    }
  } finally {
    inFlight.delete(campaignId);
  }
}

/** Claims a draft or scheduled campaign so it can only be launched once. */
export async function launch(campaignId: number): Promise<boolean> {
  const claimed = await one(
    "UPDATE campaigns SET status = 'running', launched_at = now() WHERE id = $1 AND status IN ('draft','scheduled') RETURNING id",
    [campaignId],
  );
  return Boolean(claimed);
}

export async function runDueCampaigns(): Promise<void> {
  const due = await query("SELECT id FROM campaigns WHERE status = 'scheduled' AND scheduled_at <= now()");
  for (const { id } of due) await launch(id);
  const unfinished = await query(
    `SELECT DISTINCT c.id FROM campaigns c JOIN recipients r ON r.campaign_id = c.id
      WHERE c.status = 'running' AND r.sent_at IS NULL AND r.error IS NULL`,
  );
  for (const { id } of unfinished) await deliver(id);
  await processMailJobs();
  await sendReminders();
}
