// calendar-sync – Supabase Edge Function (Deno).
// Keeps Google Calendar in step with confirmed deals: POST { lead_id } from the admin console.
//   • lead status "won" with an event date  → create or update an all-day event
//   • anything else (or lead deleted)        → delete the event if one exists
// Auth: the caller must be a signed-in admin (checked against public.admins).
// Google: a service account that has "Make changes to events" on the target calendar (see SETUP-ADMIN.md).
//
// Secrets (Supabase → Edge Functions → Secrets):
//   GOOGLE_SERVICE_ACCOUNT_JSON  the full JSON key file of the service account
//   GOOGLE_CALENDAR_ID           e.g. yourname@gmail.com (the calendar shared with the service account)
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.

export {}; // marks this file as a module so its names do not clash with other functions in the editor

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CAL_ID = Deno.env.get('GOOGLE_CALENDAR_ID') ?? '';
const SA_JSON = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON') ?? '';

const SERVICE_LABELS: Record<string, string> = {
  caricature: 'Live Caricature', doodle: 'Live Doodle Art', copperplate: 'Copper Plate Calligraphy',
  calligraphy: 'Live Calligraphy', glitter: 'Glitter & Gem Bar', painting: 'Live Wedding Painting',
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// ---------- Supabase REST with the service role (bypasses RLS: only after the admin check) ----------
async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) },
  });
  if (!r.ok) throw new Error(`db ${r.status}: ${await r.text()}`);
  return r.status === 204 ? null : r.json();
}

async function callerIsAdmin(authHeader: string | null) {
  if (!authHeader) return false;
  const u = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_KEY, Authorization: authHeader } });
  if (!u.ok) return false;
  const { id } = await u.json();
  const rows = await rest(`admins?select=user_id&user_id=eq.${id}&role=in.(owner,manager)`);
  return Array.isArray(rows) && rows.length > 0;
}

// ---------- Google OAuth for a service account (RS256 JWT → access token) ----------
const b64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = ''; bytes.forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

async function googleToken() {
  const sa = JSON.parse(SA_JSON);
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email, scope: 'https://www.googleapis.com/auth/calendar.events',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
  }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claim}`));
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${header}.${claim}.${b64url(sig)}` }),
  });
  if (!r.ok) throw new Error(`google auth ${r.status}: ${await r.text()}`);
  return (await r.json()).access_token as string;
}

const calUrl = (eventId = '') =>
  `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(CAL_ID)}/events${eventId ? '/' + encodeURIComponent(eventId) : ''}`;

function eventBody(lead: Record<string, any>) {
  const services = (lead.services || []).map((s: string) => SERVICE_LABELS[s] || s).join(' + ') || 'Live art';
  const next = new Date(lead.event_date + 'T00:00:00Z'); next.setUTCDate(next.getUTCDate() + 1);
  const lines = [
    `Client: ${lead.name}${lead.phone ? ' · ' + lead.phone : ''}`,
    lead.timing ? `Timing: ${lead.timing}` : '',
    lead.venue ? `Venue: ${lead.venue}${lead.state ? ', ' + lead.state : ''}` : '',
    lead.guests ? `Guests: ${lead.guests}` : '',
    lead.final_amount != null ? `Deal: ₹${lead.final_amount}` : '',
    lead.notes ? `Notes: ${lead.notes}` : '',
  ].filter(Boolean);
  return {
    summary: `Funfolio · ${services} · ${lead.name}`,
    location: [lead.venue, lead.state].filter(Boolean).join(', '),
    description: lines.join('\n') + '\n\nSynced from the Funfolio admin console.',
    start: { date: lead.event_date },
    end: { date: next.toISOString().slice(0, 10) },
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    if (!CAL_ID || !SA_JSON) return json({ ok: false, error: 'Calendar is not configured (missing secrets).' }, 400);
    if (!(await callerIsAdmin(req.headers.get('Authorization')))) return json({ ok: false, error: 'Not allowed.' }, 403);
    const { lead_id, event_id: orphan } = await req.json();
    const token = await googleToken();
    const g = (url: string, init: RequestInit = {}) => fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });

    const rows = lead_id ? await rest(`leads?select=*&id=eq.${lead_id}`) : [];
    const lead = rows?.[0];

    // Lead gone (deleted in the console): remove its event if the console passed the id.
    if (!lead) {
      if (orphan) await g(calUrl(orphan), { method: 'DELETE' });
      return json({ ok: true, action: 'deleted' });
    }

    const shouldExist = lead.status === 'won' && lead.event_date;
    if (!shouldExist) {
      if (lead.calendar_event_id) {
        await g(calUrl(lead.calendar_event_id), { method: 'DELETE' });
        await rest(`leads?id=eq.${lead.id}`, { method: 'PATCH', body: JSON.stringify({ calendar_event_id: null }) });
      }
      return json({ ok: true, action: 'removed' });
    }

    const body = JSON.stringify(eventBody(lead));
    let r = lead.calendar_event_id ? await g(calUrl(lead.calendar_event_id), { method: 'PUT', body }) : null;
    if (!r || r.status === 404 || r.status === 410) r = await g(calUrl(), { method: 'POST', body }); // (re)create
    if (!r.ok) throw new Error(`calendar ${r.status}: ${await r.text()}`);
    const ev = await r.json();
    if (ev.id !== lead.calendar_event_id) {
      await rest(`leads?id=eq.${lead.id}`, { method: 'PATCH', body: JSON.stringify({ calendar_event_id: ev.id }) });
    }
    return json({ ok: true, action: 'synced', event_id: ev.id, link: ev.htmlLink });
  } catch (e) {
    return json({ ok: false, error: String((e as Error).message || e) }, 500);
  }
});
