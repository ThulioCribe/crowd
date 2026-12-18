// Syncs the clinic's Google Calendar into the signed-in patient's "Consultas".
//
// How it works: the clinic books an event in its Google Calendar and adds the
// patient's e-mail (the one used in the app) as a guest, or books it from the
// app's clinic Agenda tab (clinic-calendar function), which tags the event with
// the patient's app id (private extended property ritmoPatientId). When the patient
// opens the Consultas tab, the app calls this function, which reads the
// calendar with a Google service account and copies the events where that
// patient is a guest into public.appointments (source = 'clinic').
// The calendar itself is read from Google at most every 5 minutes (calendar_cache).
//
// Secrets (Supabase > Edge Functions > Secrets):
//   GOOGLE_SERVICE_ACCOUNT_JSON  the service account key file (JSON), whole
//   GOOGLE_CALENDAR_ID           the clinic calendar id (shared with the service account)
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const SA_JSON = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON');
const CALENDAR_ID = Deno.env.get('GOOGLE_CALENDAR_ID');

const EXAM_WORDS = ['exame', 'eletro', 'ecg', 'eco', 'ergom', 'holter', 'mapa', 'cateter', 'cintilo', 'sangue', 'laborat', 'tomografia', 'ressonância', 'angio'];

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function b64url(data: ArrayBuffer | string) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function googleAccessToken(sa: { client_email: string; private_key: string }) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/calendar.readonly',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${b64url(sig)}`,
    }),
  });
  if (!res.ok) throw new Error(`google token ${res.status}`);
  return (await res.json()).access_token as string;
}

type GEvent = {
  id: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  start?: { dateTime?: string; date?: string };
  attendees?: { email?: string; responseStatus?: string }[];
  hangoutLink?: string;
  conferenceData?: { entryPoints?: { entryPointType?: string; uri?: string }[] };
  meetUrl?: string;
  extendedProperties?: { private?: Record<string, string> };
  // Tags set by clinic-calendar when the event was booked from the app.
  ritmo?: { patientId?: string; title?: string; kind?: string; notes?: string; online?: boolean; meetUrl?: string };
};

const stripHtml = (s?: string) =>
  s ? s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim().slice(0, 1000) || null : null;

const CACHE_MS = 5 * 60 * 1000;

// Google Meet link of an online appointment, if any (only meet.google.com links are kept).
function meetLink(e: GEvent): string | undefined {
  const uri = e.hangoutLink ?? e.conferenceData?.entryPoints?.find((p) => p.entryPointType === 'video')?.uri;
  return uri && uri.startsWith('https://meet.google.com/') ? uri : undefined;
}

// Reads the clinic calendar from Google, or reuses the copy read in the last
// few minutes (only the fields the app needs, attendees as lowercase e-mails).
// deno-lint-ignore no-explicit-any
async function clinicEvents(admin: any, timeMin: string): Promise<GEvent[]> {
  const { data: cached } = await admin.from('calendar_cache').select('fetched_at, events').eq('id', 1).maybeSingle();
  if (cached && Date.now() - new Date(cached.fetched_at).getTime() < CACHE_MS) return cached.events as GEvent[];

  const token = await googleAccessToken(JSON.parse(SA_JSON!));
  const timeMax = new Date(Date.now() + 365 * 86400000).toISOString();
  const events: GEvent[] = [];
  let pageToken: string | undefined;
  do {
    const url = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CALENDAR_ID!)}/events`);
    url.search = new URLSearchParams({
      timeMin,
      timeMax,
      singleEvents: 'true',
      showDeleted: 'true',
      maxResults: '2500',
      ...(pageToken ? { pageToken } : {}),
    }).toString();
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`google calendar ${res.status}`);
    const body = await res.json();
    for (const e of (body.items ?? []) as GEvent[]) {
      events.push({
        id: e.id,
        status: e.status,
        summary: e.summary,
        description: e.description,
        location: e.location,
        start: e.start,
        attendees: (e.attendees ?? []).map((a) => ({ email: a.email?.toLowerCase() })),
        meetUrl: meetLink(e),
        ritmo: e.extendedProperties?.private?.ritmoPatientId
          ? {
              patientId: e.extendedProperties.private.ritmoPatientId,
              title: e.extendedProperties.private.ritmoTitle,
              kind: e.extendedProperties.private.ritmoKind,
              notes: e.extendedProperties.private.ritmoNotes,
              online: e.extendedProperties.private.ritmoOnline === '1',
              // A link typed in the app (Meet, Zoom...); https only.
              meetUrl: e.extendedProperties.private.ritmoMeetUrl?.startsWith('https://') ? e.extendedProperties.private.ritmoMeetUrl : undefined,
            }
          : undefined,
      });
    }
    pageToken = body.nextPageToken;
  } while (pageToken);

  await admin.from('calendar_cache').upsert({ id: 1, fetched_at: new Date().toISOString(), events });
  return events;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  if (!SA_JSON || !CALENDAR_ID) return json({ configured: false, synced: 0 });

  // Identify the caller from their own session token.
  const authHeader = req.headers.get('Authorization') ?? '';
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const { data: userData, error: userError } = await admin.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''));
  const user = userData?.user;
  if (userError || !user?.email) return json({ error: 'unauthorized' }, 401);
  const email = user.email.toLowerCase();

  try {
    const timeMin = new Date(Date.now() - 2 * 86400000).toISOString();
    const events = await clinicEvents(admin, timeMin);

    const mine = events.filter((e) => e.ritmo?.patientId === user.id || e.attendees?.some((a) => a.email?.toLowerCase() === email));
    const active = mine.filter((e) => e.status !== 'cancelled' && (e.start?.dateTime || e.start?.date));
    const externalId = (e: GEvent) => `gcal:${e.id}:${user.id}`;

    if (active.length) {
      const rows = active.map((e) => {
        // Booked from the app: the summary also has the patient's name, so use the tags.
        const title = e.ritmo?.title?.trim() || e.summary?.trim() || 'Consulta';
        const lower = title.toLowerCase();
        const kind = e.ritmo?.kind === 'exame' || e.ritmo?.kind === 'consulta' ? e.ritmo.kind : EXAM_WORDS.some((w) => lower.includes(w)) ? 'exame' : 'consulta';
        const start = e.start!.dateTime ?? `${e.start!.date}T09:00:00-03:00`;
        return {
          user_id: user.id,
          source: 'clinic',
          external_id: externalId(e),
          kind,
          title,
          scheduled_at: new Date(start).toISOString(),
          location: e.ritmo?.online ? 'Consulta online' : e.location?.trim() || null,
          // The description of an app booking has the patient's contact for the clinic.
          notes: e.ritmo ? e.ritmo.notes?.trim() || null : stripHtml(e.description),
          meet_url: e.meetUrl ?? e.ritmo?.meetUrl ?? null,
        };
      });
      const { error } = await admin.from('appointments').upsert(rows, { onConflict: 'external_id', ignoreDuplicates: false });
      if (error) throw error;
    }

    // Remove clinic appointments in the window that were cancelled or no longer list the patient.
    const keep = new Set(active.map(externalId));
    const { data: existing } = await admin
      .from('appointments')
      .select('id, external_id')
      .eq('user_id', user.id)
      .eq('source', 'clinic')
      .gte('scheduled_at', timeMin);
    const stale = (existing ?? []).filter((r) => !keep.has(r.external_id)).map((r) => r.id);
    if (stale.length) await admin.from('appointments').delete().in('id', stale);

    return json({ configured: true, synced: active.length, removed: stale.length });
  } catch (e) {
    console.error('sync-clinic-calendar', e);
    return json({ configured: true, error: 'sync failed' }, 502);
  }
});
