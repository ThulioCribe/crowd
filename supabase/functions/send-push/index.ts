// Sends the clinic's queued push notifications (public.push_outbox) through
// the Expo push service.
//
// The app calls this right after posting a notice, answering a request,
// sending a document or editing a care plan, and after a patient saves
// something the clinic must know (very high pressure, chest pain or fainting,
// a new request). Database triggers already wrote
// the message, so the request carries no content: a caller can only make the
// queue go out sooner, never choose what is sent or to whom.
//
// No secret is needed. If "enhanced push security" is turned on in the Expo
// dashboard, add the access token as the secret EXPO_ACCESS_TOKEN.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const EXPO_ACCESS_TOKEN = Deno.env.get('EXPO_ACCESS_TOKEN');
const EXPO_SEND = 'https://exp.host/--/api/v2/push/send';
// Android channels, created by the app (src/lib/push.ts).
const PATIENT_CHANNEL = 'clinic-messages';
const STAFF_CHANNEL = 'clinic-alerts';

type Audience = 'patient' | 'doctors' | 'staff';
type Outbox = { id: number; audience: Audience; patient_id: string | null; title: string; body: string; url: string };
type Ticket = { status: 'ok' | 'error'; id?: string; message?: string; details?: { error?: string } };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  // Only signed-in users may trigger a run (the gateway verifies the JWT).
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: user } = await admin.auth.getUser(jwt);
  if (!user?.user) return json({ error: 'unauthorized' }, 401);

  const { data: items, error } = await admin.rpc('claim_push_outbox', { p_limit: 200 });
  if (error) return json({ error: error.message }, 500);
  // Rows written before the audience column existed are patient messages.
  const outbox = ((items ?? []) as Outbox[]).map((o) => ({ ...o, audience: o.audience ?? 'patient' }));
  if (!outbox.length) return json({ sent: 0 });

  // Who receives each message:
  //   patient: that patient (patient_id), or every patient when patient_id is null
  //   doctors / staff: the clinic team; patient_id is only who the message is about
  const tokensByUser = new Map<string, string[]>();
  const add = (rows: { token: string; user_id: string }[] | null) => {
    for (const r of rows ?? []) tokensByUser.set(r.user_id, [...(tokensByUser.get(r.user_id) ?? []), r.token]);
  };
  const tokensOf = async (userIds: string[]) => {
    for (let i = 0; i < userIds.length; i += 500) {
      add((await admin.from('push_tokens').select('token, user_id').in('user_id', userIds.slice(i, i + 500))).data);
    }
  };
  const idsWithRole = async (roles: string[]) =>
    ((await admin.from('profiles').select('id').in('role', roles)).data ?? []).map((p) => p.id as string);

  const forPatients = outbox.filter((o) => o.audience === 'patient');
  const allPatients = forPatients.some((o) => o.patient_id === null) ? await idsWithRole(['patient']) : [];
  const doctors = outbox.some((o) => o.audience !== 'patient') ? await idsWithRole(['doctor']) : [];
  const secretaries = outbox.some((o) => o.audience === 'staff') ? await idsWithRole(['secretary']) : [];
  const named = forPatients.map((o) => o.patient_id).filter((x): x is string => !!x);
  await tokensOf([...new Set([...allPatients, ...named, ...doctors, ...secretaries])]);

  const recipients = (o: Outbox): string[] => {
    if (o.audience === 'doctors') return doctors;
    if (o.audience === 'staff') return [...doctors, ...secretaries];
    return o.patient_id ? [o.patient_id] : allPatients;
  };

  const messages: { outboxId: number; token: string; payload: Record<string, unknown> }[] = [];
  for (const o of outbox) {
    const channelId = o.audience === 'patient' ? PATIENT_CHANNEL : STAFF_CHANNEL;
    const tokens = [...new Set(recipients(o).flatMap((u) => tokensByUser.get(u) ?? []))];
    for (const token of tokens) {
      messages.push({
        outboxId: o.id,
        token,
        payload: { to: token, title: o.title, body: o.body, data: { url: o.url }, sound: 'default', channelId, priority: 'high' },
      });
    }
  }

  const failed = new Set<number>();
  const deadTokens = new Set<string>();
  let sent = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    try {
      const res = await fetch(EXPO_SEND, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(EXPO_ACCESS_TOKEN ? { Authorization: `Bearer ${EXPO_ACCESS_TOKEN}` } : {}),
        },
        body: JSON.stringify(batch.map((m) => m.payload)),
      });
      if (!res.ok) throw new Error(`expo ${res.status}`);
      const tickets = ((await res.json()).data ?? []) as Ticket[];
      tickets.forEach((t, j) => {
        if (t.status === 'ok') sent++;
        else if (t.details?.error === 'DeviceNotRegistered') deadTokens.add(batch[j].token);
      });
    } catch (e) {
      console.error('[send-push] batch failed', e);
      batch.forEach((m) => failed.add(m.outboxId));
    }
  }

  if (deadTokens.size) await admin.from('push_tokens').delete().in('token', [...deadTokens]);

  // Failed batches stay claimed and are retried by a later run after 10 minutes.
  const done = outbox.filter((o) => !failed.has(o.id));
  for (const o of done) {
    const count = messages.filter((m) => m.outboxId === o.id).length;
    await admin.from('push_outbox').update({ sent_at: new Date().toISOString(), result: `${count} aparelho(s)` }).eq('id', o.id);
  }
  return json({ sent, messages: messages.length, outbox: outbox.length, retry: failed.size });
});
