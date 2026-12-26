import { randomUUID } from "node:crypto";
import { config } from "./config.ts";
import { query, transaction, type Db } from "./db.ts";
import { HttpError } from "./http.ts";
import { MailDeliveryError, sendMail } from "./mailer.ts";
import { fillTemplate, fillText } from "./render.ts";

type Reminder = Record<string, { subject: string; body: (link: string) => string }>;

/** Shared immutable template + small per-recipient context keep retries byte-identical. */
export async function enqueueMail(campaignId: number, reminder?: Reminder, afterSeconds = 0) {
  const kind = reminder ? "reminder" : "campaign";
  await transaction(async (run) => {
    const candidates = await run(`SELECT DISTINCT t.id, t.subject, t.sender_name, t.body_html, t.language
      FROM recipients r JOIN campaigns c ON c.id=r.campaign_id JOIN templates t ON t.id=r.template_id
      WHERE c.id=$1 AND c.delivery='email' AND c.status ${reminder ? "IN ('running','completed')" : "='running'"}
      AND r.error IS NULL AND ${reminder ? "r.sent_at IS NOT NULL AND r.reminder_sent_at IS NULL AND r.clicked_at IS NULL AND r.sent_at <= now()-make_interval(secs=>$2)" : "r.sent_at IS NULL"}`,
      reminder ? [campaignId, afterSeconds] : [campaignId]);
    for (const t of candidates) {
      const text = reminder?.[t.language] ?? reminder?.en;
      await run(`INSERT INTO mail_content (campaign_id,template_id,kind,provider,from_address,app_url,api_url,subject,from_name,html,language)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (campaign_id,template_id,kind) DO NOTHING`,
        [campaignId,t.id,kind,config.mailProvider,config.smtpFrom,config.appUrl,config.apiUrl,text?.subject ?? t.subject,text ? "PhishGuard" : t.sender_name,text ? text.body("{{link}}") : t.body_html,t.language]);
    }
    await run(`INSERT INTO mail_jobs (recipient_id,content_id,kind,context,idempotency_key)
      SELECT r.id,m.id,$2,jsonb_build_object('name',e.name,'email',e.email,'department',e.department,'token',r.token),
        'pg-' || r.token || '-' || $2
      FROM recipients r JOIN employees e ON e.id=r.employee_id JOIN mail_content m ON m.campaign_id=r.campaign_id AND m.template_id=r.template_id AND m.kind=$2
      WHERE r.campaign_id=$1 AND r.error IS NULL AND ${reminder ? "r.sent_at IS NOT NULL AND r.reminder_sent_at IS NULL AND r.clicked_at IS NULL AND r.sent_at <= now()-make_interval(secs=>$3)" : "r.sent_at IS NULL"}
      ${reminder ? "AND NOT EXISTS (SELECT 1 FROM mail_jobs original WHERE original.recipient_id=r.id AND original.kind='campaign' AND original.provider_status IN ('bounced','failed','suppressed','complained'))" : ''}
      ON CONFLICT (recipient_id,kind) DO NOTHING`, reminder ? [campaignId,kind,afterSeconds] : [campaignId,kind]);
  });
}

/** Also called after receipt persistence, so an early webhook is never lost. No raw webhook PII is kept. */
export async function reconcileMailEvents(run: Db["query"], messageId: string) {
  await run(`UPDATE mail_jobs SET provider_status=event.status,provider_event_at=event.occurred_at
    FROM (SELECT split_part(event_type,'.',2) AS status,occurred_at FROM mail_events WHERE provider_message_id=$1
      ORDER BY occurred_at DESC, CASE event_type WHEN 'email.complained' THEN 5 WHEN 'email.bounced' THEN 4 WHEN 'email.failed' THEN 3 WHEN 'email.delivered' THEN 2 ELSE 1 END DESC LIMIT 1) event
    WHERE mail_jobs.provider_message_id=$1 AND (provider_event_at IS NULL OR provider_event_at <= event.occurred_at)`,[messageId]);
}

/** Atomic DB leases work across processes. Resend retries stop before its 24h deduplication window. */
export async function processMailJobs(campaignId?: number, kind?: string, limit = 20): Promise<number> {
  await query(`UPDATE mail_jobs j SET state=CASE WHEN m.provider='resend' AND j.first_attempt_at>now()-interval '23 hours' AND j.attempts<5 THEN 'retry' ELSE 'review' END,
      next_attempt_at=now(),lease_until=NULL,last_error='Worker lease expired; acceptance must be reconciled'
    FROM mail_content m WHERE m.id=j.content_id AND j.state='sending' AND j.lease_until<now()`);
  await query(`UPDATE mail_jobs SET state='review',last_error='Retry safety window expired; inspect provider before any resend'
    WHERE state='retry' AND first_attempt_at <= now()-interval '23 hours'`);
  let accepted = 0;
  for (let i=0; i<Math.min(limit,100); i++) {
    const lease = randomUUID();
    const [job] = await query(`WITH due AS (
      SELECT j.id FROM mail_jobs j JOIN mail_content m ON m.id=j.content_id JOIN campaigns c ON c.id=m.campaign_id
      WHERE j.state IN ('pending','retry') AND j.next_attempt_at<=now() AND j.attempts<5
        AND ($1::int IS NULL OR m.campaign_id=$1) AND ($2::text IS NULL OR j.kind=$2)
        AND (c.status='running' OR (j.kind='reminder' AND c.status='completed'))
      ORDER BY j.id FOR UPDATE OF j,c SKIP LOCKED LIMIT 1
    ) UPDATE mail_jobs j SET state='sending',attempts=attempts+1,first_attempt_at=COALESCE(first_attempt_at,now()),lease_until=now()+interval '2 minutes',lease_token=$3
      FROM due WHERE j.id=due.id RETURNING j.*`,[campaignId ?? null,kind ?? null,lease]);
    if (!job) break;
    const [content] = await query("SELECT * FROM mail_content WHERE id=$1",[job.content_id]);
    const [recipient] = await query("SELECT clicked_at, EXISTS (SELECT 1 FROM mail_jobs WHERE recipient_id=recipients.id AND kind='campaign' AND provider_status IN ('bounced','failed','suppressed','complained')) AS blocked FROM recipients WHERE id=$1",[job.recipient_id]);
    if (job.kind==='reminder' && (recipient?.clicked_at || recipient?.blocked)) {
      await query("UPDATE mail_jobs SET state='cancelled',lease_until=NULL WHERE id=$1 AND lease_token=$2",[job.id,lease]);
      continue;
    }
    const context = job.context;
    const link = `${content.app_url}/${job.kind==='reminder' ? 'a' : 'l'}/${context.token}`;
    const values = {...context,link};
    const pixel = job.kind==='campaign' ? `<img src="${content.api_url}/api/t/${context.token}/pixel.gif" width="1" height="1" alt="">` : '';
    try {
      const receipt = await sendMail({to:context.email,fromName:content.from_name,fromAddress:content.from_address,provider:content.provider,
        subject:fillText(content.subject,values),html:`<div dir="${content.language==='en' ? 'ltr' : 'rtl'}">${fillTemplate(content.html,values)}</div>${pixel}`,idempotencyKey:job.idempotency_key});
      await transaction(async run => {
        const saved = await run("UPDATE mail_jobs SET state='accepted',provider_message_id=$3,lease_until=NULL,last_error=NULL WHERE id=$1 AND lease_token=$2 RETURNING id",[job.id,lease,receipt?.id ?? null]);
        if (!saved.length) return;
        await run(`UPDATE recipients SET ${job.kind==='reminder' ? 'reminder_sent_at' : 'sent_at'}=COALESCE(${job.kind==='reminder' ? 'reminder_sent_at' : 'sent_at'},now()),error=NULL WHERE id=$1`,[job.recipient_id]);
        if (receipt?.id) await reconcileMailEvents(run,receipt.id);
        accepted++;
      });
    } catch (error) {
      const known = error instanceof MailDeliveryError;
      const retryable = known ? error.retryable : !(error instanceof HttpError);
      const ambiguous = known ? error.ambiguous : !(error instanceof HttpError);
      const retry = content.provider==='resend' && retryable && job.attempts<5;
      const state = retry ? 'retry' : ambiguous ? 'review' : 'failed';
      const message = known || error instanceof HttpError ? (error as Error).message.slice(0,300) : 'Delivery persistence failed; provider acceptance requires reconciliation';
      await transaction(async run => {
        const saved = await run("UPDATE mail_jobs SET state=$3,next_attempt_at=now()+make_interval(secs=>$4),lease_until=NULL,last_error=$5 WHERE id=$1 AND lease_token=$2 AND state='sending' RETURNING id",[job.id,lease,state,Math.min(1800,30*2**(job.attempts-1)),message]);
        if (saved.length && state==='failed' && job.kind==='campaign') await run("UPDATE recipients SET error=$2 WHERE id=$1",[job.recipient_id,message]);
      });
    }
  }
  return accepted;
}
