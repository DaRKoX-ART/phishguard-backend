import { Router, raw } from "express";
import { rateLimit } from "express-rate-limit";
import { Webhook } from "svix";
import { z } from "zod";
import { config } from "../config.ts";
import { transaction } from "../db.ts";
import { HttpError } from "../http.ts";
import { reconcileMailEvents } from "../mailQueue.ts";

const router = Router();
const event = z.object({type:z.string().max(80),created_at:z.iso.datetime({offset:true}),data:z.object({email_id:z.string().min(1).max(200)})});
const handled = new Set(['email.delivered','email.bounced','email.complained','email.failed','email.delivery_delayed','email.suppressed']);
router.post('/webhooks/resend',rateLimit({windowMs:60_000,limit:600}),raw({type:'application/json',limit:'128kb'}),async (req,res)=>{
  if (!config.resendWebhookSecret) throw new HttpError(503,'Email webhook is not configured');
  if (!Buffer.isBuffer(req.body)) throw new HttpError(400,'Expected raw JSON body');
  const eventId=req.get('svix-id');
  if (!eventId || eventId.length>200) throw new HttpError(400,'Invalid webhook');
  let verified: unknown;
  try {
    new Webhook(config.resendWebhookSecret).verify(req.body.toString('utf8'),{
      'svix-id':eventId,'svix-timestamp':req.get('svix-timestamp') ?? '', 'svix-signature':req.get('svix-signature') ?? '',
    });
    verified=JSON.parse(req.body.toString('utf8'));
  } catch { throw new HttpError(400,'Invalid webhook'); }
  const parsed=event.safeParse(verified);
  if (!parsed.success) throw new HttpError(400,'Invalid webhook payload');
  const body=parsed.data;
  if (!handled.has(body.type)) { res.json({status:'ignored'});return; }
  await transaction(async run=>{
    await run('INSERT INTO mail_events (event_id,provider_message_id,event_type,occurred_at) VALUES ($1,$2,$3,$4) ON CONFLICT (event_id) DO NOTHING',[eventId,body.data.email_id,body.type,body.created_at]);
    await reconcileMailEvents(run,body.data.email_id);
  });
  res.json({status:'recorded'});
});
export default router;
