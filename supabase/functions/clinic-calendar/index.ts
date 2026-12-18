// Clinic Google Calendar for the Agenda tab of the clinic area (doctor and
// secretary, after two-step verification).
//
//   { action: 'list', from: 'YYYY-MM-DD', days: 1..31 }
//       every event of the clinic calendar in that window (busy times)
//   { action: 'patients' }
//       the clinic's patients in the app (to choose whom to book)
//   { action: 'create', patientId, date: 'YYYY-MM-DD', time: 'HH:MM', minutes, kind, title?, notes?, online?, meetUrl?, force? }
//       books the patient: creates the event in Google Calendar, copies it to
//       the patient's Consultas right away and sends the patient a notice.
//       Online without meetUrl: asks Google for a Meet link; if Google refuses
//       (it may for a service account), books it anyway and says meetMissing.
//   { action: 'move', appointmentId, date, time, minutes?, force? }
//       reschedules a clinic appointment (Google Calendar and the patient's app)
//   { action: 'cancel', appointmentId }
//       removes it from Google Calendar and from the patient's app
//
// A service account cannot invite guests on a personal Google account, so the
// event carries the patient's app id in its private extended properties
// (ritmoPatientId); sync-clinic-calendar matches it as well as guest e-mails.
// Booking needs the calendar shared with the service account with permission
// "Fazer alterações nos eventos" (reading only needs "Ver todos os detalhes").
//
// Secrets: GOOGLE_SERVICE_ACCOUNT_JSON, GOOGLE_CALENDAR_ID (same as the sync).
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SA_JSON = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON');
const CALENDAR_ID = Deno.env.get('GOOGLE_CALENDAR_ID');
const TZ = 'America/Sao_Paulo';
const OFFSET = '-03:00'; // Brazil has had no daylight saving time since 2019.

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function b64url(data: ArrayBuffer | string) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function googleAccessToken(scope: string) {
  const sa = JSON.parse(SA_JSON!) as { client_email: string; private_key: string };
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iss: sa.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claims}.${b64url(sig)}` }),
  });
  if (!res.ok) throw new Error(`google token ${res.status}`);
  return (await res.json()).access_token as string;
}

const eventsUrl = () => `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CALENDAR_ID!)}/events`;

type GEvent = {
  id: string;
  status?: string;
  summary?: string;
  hangoutLink?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
  attendees?: { email?: string }[];
  extendedProperties?: { private?: Record<string, string> };
};

// Events of the clinic calendar between two instants (cancelled ones left out).
async function listEvents(timeMin: string, timeMax: string): Promise<GEvent[]> {
  const token = await googleAccessToken('https://www.googleapis.com/auth/calendar.readonly');
  const out: GEvent[] = [];
  let pageToken: string | undefined;
  do {
    const url = new URL(eventsUrl());
    url.search = new URLSearchParams({ timeMin, timeMax, singleEvents: 'true', orderBy: 'startTime', maxResults: '2500', ...(pageToken ? { pageToken } : {}) }).toString();
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`google calendar ${res.status}`);
    const body = await res.json();
    out.push(...((body.items ?? []) as GEvent[]).filter((e) => e.status !== 'cancelled'));
    pageToken = body.nextPageToken;
  } while (pageToken);
  return out;
}

const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00${OFFSET}`));
const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const LENGTHS = [15, 20, 30, 40, 45, 60, 90, 120];
const whenText = (d: Date) => d.toLocaleString('pt-BR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const httpsUrl = (s: unknown) => (typeof s === 'string' && /^https:\/\/[^\s]{4,300}$/.test(s.trim()) ? s.trim() : '');
const text = (s: unknown, max: number) => (typeof s === 'string' ? s.trim().slice(0, max) : '');

function startOf(e: GEvent) {
  return e.start?.dateTime ?? `${e.start?.date}T00:00:00${OFFSET}`;
}
function endOf(e: GEvent) {
  return e.end?.dateTime ?? `${e.end?.date ?? e.start?.date}T00:00:00${OFFSET}`;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!SA_JSON || !CALENDAR_ID) return json({ error: 'not_configured' }, 200);

  const authHeader = req.headers.get('Authorization') ?? '';
  const userClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false }, global: { headers: { Authorization: authHeader } } });
  const { data: ok, error: okError } = await userClient.rpc('clinic_session_ok');
  if (okError || ok !== true) return json({ error: 'forbidden' }, 403);
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request' }, 400);
  }

  try {
    if (body.action === 'patients') {
      const { data, error } = await admin.from('profiles').select('id, full_name, email, phone').eq('role', 'patient').order('full_name');
      if (error) throw error;
      return json({ patients: data ?? [] });
    }

    if (body.action === 'list') {
      if (!isDate(body.from)) return json({ error: 'bad_request' }, 400);
      const days = Math.min(Math.max(Number(body.days) || 1, 1), 31);
      const timeMin = new Date(`${body.from}T00:00:00${OFFSET}`);
      const timeMax = new Date(timeMin.getTime() + days * 86400000);
      const events = await listEvents(timeMin.toISOString(), timeMax.toISOString());
      const ids = [...new Set(events.map((e) => e.extendedProperties?.private?.ritmoPatientId).filter(Boolean))] as string[];
      const names = new Map<string, string>();
      if (ids.length) {
        const { data } = await admin.from('profiles').select('id, full_name').in('id', ids);
        for (const p of data ?? []) names.set(p.id, p.full_name ?? '');
      }
      return json({
        events: events.map((e) => {
          const pid = e.extendedProperties?.private?.ritmoPatientId;
          return {
            id: e.id,
            title: e.summary?.trim() || '(sem título)',
            start: new Date(startOf(e)).toISOString(),
            end: new Date(endOf(e)).toISOString(),
            allDay: !e.start?.dateTime,
            patientName: pid ? names.get(pid) ?? null : null,
            fromApp: Boolean(pid),
          };
        }),
      });
    }

    if (body.action === 'create') {
      const minutes = Number(body.minutes);
      const kind = body.kind === 'exame' ? 'exame' : 'consulta';
      if (typeof body.patientId !== 'string' || !isDate(body.date) || !isTime(body.time) || !LENGTHS.includes(minutes)) {
        return json({ error: 'bad_request' }, 400);
      }
      const start = new Date(`${body.date}T${body.time}:00${OFFSET}`);
      if (start.getTime() < Date.now() - 5 * 60000) return json({ error: 'past' }, 400);
      const end = new Date(start.getTime() + minutes * 60000);

      const { data: patient } = await admin.from('profiles').select('id, full_name, email, phone, role').eq('id', body.patientId).maybeSingle();
      if (!patient || patient.role !== 'patient') return json({ error: 'patient_not_found' }, 404);

      // Refuse an overlapping booking unless the user confirmed it.
      if (body.force !== true) {
        const clash = (await listEvents(start.toISOString(), end.toISOString())).filter((e) => e.start?.dateTime);
        if (clash.length) return json({ error: 'busy', with: clash.map((e) => e.summary?.trim() || '(sem título)') }, 409);
      }

      const title = text(body.title, 80) || (kind === 'exame' ? 'Exame' : 'Consulta');
      const notes = text(body.notes, 500);
      const online = body.online === true;
      const givenUrl = online ? httpsUrl(body.meetUrl) : '';
      if (online && body.meetUrl && !givenUrl) return json({ error: 'bad_link' }, 400);
      const name = patient.full_name?.trim() || patient.email || 'Paciente';
      const token = await googleAccessToken('https://www.googleapis.com/auth/calendar.events');
      const base = {
        summary: `${title}${online ? ' (online)' : ''} · ${name}`,
        description: [
          `Marcado pelo app Ritmo.`,
          `Paciente: ${name}`,
          patient.phone ? `Telefone: ${patient.phone}` : '',
          patient.email ? `E-mail: ${patient.email}` : '',
          online ? `Consulta online${givenUrl ? `: ${givenUrl}` : ''}` : 'Consulta presencial',
          notes ? `\n${notes}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        ...(online ? { location: givenUrl || 'Consulta online' } : {}),
        start: { dateTime: `${body.date}T${body.time}:00${OFFSET}`, timeZone: TZ },
        end: { dateTime: end.toISOString(), timeZone: TZ },
        extendedProperties: {
          private: {
            ritmoPatientId: patient.id,
            ritmoTitle: title,
            ritmoKind: kind,
            ...(notes ? { ritmoNotes: notes } : {}),
            ...(online ? { ritmoOnline: '1' } : {}),
            ...(givenUrl ? { ritmoMeetUrl: givenUrl } : {}),
          },
        },
      };
      const create = (withMeet: boolean) =>
        fetch(withMeet ? `${eventsUrl()}?conferenceDataVersion=1` : eventsUrl(), {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(
            withMeet ? { ...base, conferenceData: { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: 'hangoutsMeet' } } } } : base,
          ),
        });
      const askMeet = online && !givenUrl;
      let res = await create(askMeet);
      let meetMissing = false;
      if (askMeet && res.status === 400) {
        // Google may refuse to create Meet links for a service account: book without it.
        console.error('clinic-calendar meet', await res.text());
        meetMissing = true;
        res = await create(false);
      }
      if (res.status === 403 || res.status === 404) {
        console.error('clinic-calendar create', res.status, await res.text());
        return json({ error: 'no_write_permission' }, 200);
      }
      if (!res.ok) throw new Error(`google create ${res.status}`);
      const event = (await res.json()) as GEvent;
      const meetUrl = givenUrl || (event.hangoutLink?.startsWith('https://meet.google.com/') ? event.hangoutLink : '');
      if (askMeet && !meetUrl) meetMissing = true;

      // Show it in the patient's Consultas and in the clinic agenda right away.
      const { error: apptError } = await admin.from('appointments').upsert(
        {
          user_id: patient.id,
          source: 'clinic',
          external_id: `gcal:${event.id}:${patient.id}`,
          kind,
          title,
          scheduled_at: start.toISOString(),
          notes: notes || null,
          location: online ? 'Consulta online' : null,
          meet_url: meetUrl || null,
        },
        { onConflict: 'external_id' },
      );
      if (apptError) console.error('clinic-calendar appointment', apptError);
      // The next sync reads the calendar again instead of a copy without this event.
      await admin.from('calendar_cache').update({ fetched_at: new Date(0).toISOString() }).eq('id', 1);

      const when = whenText(start);
      await admin.from('push_outbox').insert({
        audience: 'patient',
        patient_id: patient.id,
        kind: 'consulta_marcada',
        title: kind === 'exame' ? 'Exame marcado' : online ? 'Consulta online marcada' : 'Consulta marcada',
        body: `${title}${online ? ' online' : ''}: ${when}. Toque para ver e confirmar.`,
        url: '/agenda',
      });

      return json({ ok: true, eventId: event.id, meetUrl: meetUrl || null, meetMissing });
    }

    if (body.action === 'move' || body.action === 'cancel') {
      if (typeof body.appointmentId !== 'string') return json({ error: 'bad_request' }, 400);
      const { data: appt } = await admin
        .from('appointments')
        .select('id, user_id, external_id, title, kind, scheduled_at')
        .eq('id', body.appointmentId)
        .eq('source', 'clinic')
        .maybeSingle();
      const eventId = appt?.external_id?.match(/^gcal:(.+):[0-9a-f-]{36}$/)?.[1];
      if (!appt || !eventId) return json({ error: 'not_found' }, 404);
      const token = await googleAccessToken('https://www.googleapis.com/auth/calendar.events');
      const eventUrl = `${eventsUrl()}/${encodeURIComponent(eventId)}`;
      const noun = appt.kind === 'exame' ? 'Exame' : 'Consulta';

      if (body.action === 'cancel') {
        const res = await fetch(eventUrl, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } });
        if (res.status === 403) return json({ error: 'no_write_permission' }, 200);
        // 404/410: already gone from Google Calendar, remove it from the app anyway.
        if (!res.ok && res.status !== 404 && res.status !== 410) throw new Error(`google delete ${res.status}`);
        await admin.from('appointments').delete().like('external_id', `gcal:${eventId}:%`);
        await admin.from('calendar_cache').update({ fetched_at: new Date(0).toISOString() }).eq('id', 1);
        await admin.from('push_outbox').insert({
          audience: 'patient',
          patient_id: appt.user_id,
          kind: 'consulta_desmarcada',
          title: `${noun} desmarcada`,
          body: `${appt.title} de ${whenText(new Date(appt.scheduled_at))} foi desmarcada pelo consultório. Em caso de dúvida, fale com a secretária.`,
          url: '/agenda',
        });
        return json({ ok: true });
      }

      if (!isDate(body.date) || !isTime(body.time)) return json({ error: 'bad_request' }, 400);
      const start = new Date(`${body.date}T${body.time}:00${OFFSET}`);
      if (start.getTime() < Date.now() - 5 * 60000) return json({ error: 'past' }, 400);
      const current = await fetch(eventUrl, { headers: { Authorization: `Bearer ${token}` } });
      if (current.status === 403) return json({ error: 'no_write_permission' }, 200);
      if (current.status === 404 || current.status === 410) return json({ error: 'not_found' }, 404);
      if (!current.ok) throw new Error(`google get ${current.status}`);
      const ev = (await current.json()) as GEvent;
      // Keep the length the event had unless another one was chosen.
      const oldLength = ev.start?.dateTime && ev.end?.dateTime ? (Date.parse(ev.end.dateTime) - Date.parse(ev.start.dateTime)) / 60000 : 30;
      const minutes = LENGTHS.includes(Number(body.minutes)) ? Number(body.minutes) : Math.min(Math.max(oldLength, 15), 240);
      const end = new Date(start.getTime() + minutes * 60000);

      if (body.force !== true) {
        const clash = (await listEvents(start.toISOString(), end.toISOString())).filter((e) => e.start?.dateTime && e.id !== eventId);
        if (clash.length) return json({ error: 'busy', with: clash.map((e) => e.summary?.trim() || '(sem título)') }, 409);
      }

      const res = await fetch(eventUrl, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ start: { dateTime: `${body.date}T${body.time}:00${OFFSET}`, timeZone: TZ }, end: { dateTime: end.toISOString(), timeZone: TZ } }),
      });
      if (res.status === 403) return json({ error: 'no_write_permission' }, 200);
      if (!res.ok) throw new Error(`google patch ${res.status}`);

      // A new time asks the patient to confirm again (guard_clinic_appointments clears the answer).
      await admin.from('appointments').update({ scheduled_at: start.toISOString() }).like('external_id', `gcal:${eventId}:%`);
      await admin.from('calendar_cache').update({ fetched_at: new Date(0).toISOString() }).eq('id', 1);
      await admin.from('push_outbox').insert({
        audience: 'patient',
        patient_id: appt.user_id,
        kind: 'consulta_remarcada',
        title: `${noun} remarcada`,
        body: `${appt.title}: novo horário ${whenText(start)}. Toque para ver e confirmar.`,
        url: '/agenda',
      });
      return json({ ok: true });
    }

    return json({ error: 'bad_request' }, 400);
  } catch (e) {
    console.error('clinic-calendar', e);
    return json({ error: 'failed' }, 502);
  }
});
