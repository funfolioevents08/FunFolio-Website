// invite-user – Supabase Edge Function (Deno).
// The owner adds a person by email from Settings → Team and access. This function:
//   1. checks the caller is an OWNER (signed-in, listed in public.admins with role "owner");
//   2. creates the login: an invite email (they set their own password), or a password the owner types;
//   3. gives them a role in public.admins (owner / manager / editor / artist);
//   4. for role "artist": links the login to an artist record (existing one, or creates a new one).
// It needs the service-role key (provided automatically as SUPABASE_SERVICE_ROLE_KEY), which is why this
// runs on the server and never in the browser.
//
// POST { email, role, artist_id?, artist?: { name, phone, city }, password?, redirect_to? }

export {}; // marks this file as a module so its names do not clash with other functions in the editor

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

class Fail extends Error { constructor(public msg: string, public status = 400) { super(msg); } }

const svcHeaders = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' };

async function rest(path: string, init: RequestInit = {}) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...svcHeaders, Prefer: 'return=representation', ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`db ${r.status}: ${await r.text()}`);
  const text = await r.text(); // "return=minimal" answers have no body
  return text ? JSON.parse(text) : null;
}

async function callerOwner(authHeader: string | null) {
  if (!authHeader) return null;
  const u = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SERVICE_KEY, Authorization: authHeader } });
  if (!u.ok) return null;
  const { id } = await u.json();
  const rows = await rest(`admins?select=user_id&user_id=eq.${id}&role=eq.owner`);
  return Array.isArray(rows) && rows.length ? (id as string) : null;
}

type AuthUser = { id: string; email: string; last_sign_in_at?: string | null };
async function findUserByEmail(email: string): Promise<AuthUser | null> {
  for (let page = 1; page <= 20; page++) {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users?page=${page}&per_page=200`, { headers: svcHeaders });
    if (!r.ok) throw new Error(`auth ${r.status}: ${await r.text()}`);
    const { users = [] } = await r.json();
    const hit = users.find((u: { email?: string }) => (u.email || '').toLowerCase() === email);
    if (hit) return hit as AuthUser;
    if (users.length < 200) return null;
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ ok: false, error: 'POST only.' }, 405);
  try {
    const callerId = await callerOwner(req.headers.get('Authorization'));
    if (!callerId) throw new Fail('Only an owner can add people.', 403);

    const b = await req.json().catch(() => ({}));
    const email = String(b.email || '').trim().toLowerCase();
    const role = String(b.role || '');
    const password = b.password ? String(b.password) : '';
    if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Fail('Enter a valid email address.');
    if (!['owner', 'manager', 'editor', 'artist'].includes(role)) throw new Fail('Unknown role.');
    if (password && password.length < 10) throw new Fail('A password must be at least 10 characters.');

    let artistId: string | null = null;
    let newArtist: { name: string; phone: string | null; city: string | null } | null = null;
    if (role === 'artist') {
      if (b.artist_id) {
        const rows = await rest(`artists?select=id,user_id&id=eq.${encodeURIComponent(String(b.artist_id))}`);
        if (!rows.length) throw new Fail('That artist no longer exists.');
        artistId = rows[0].id;
      } else {
        const name = String(b.artist?.name || '').trim();
        if (!name) throw new Fail('Enter the artist’s name.');
        newArtist = { name: name.slice(0, 120), phone: String(b.artist?.phone || '').trim() || null, city: String(b.artist?.city || '').trim() || null };
      }
    }

    // Check everything that can fail BEFORE creating a login or sending an email,
    // so a refused request leaves no half-made account behind.
    const existing = await findUserByEmail(email);
    if (existing) {
      const prev = await rest(`admins?select=role&user_id=eq.${existing.id}`);
      const prevRole = prev[0]?.role as string | undefined;
      if (existing.id === callerId && role !== 'owner') throw new Fail('You cannot change your own role.', 409);
      if (role === 'artist' && prevRole && prevRole !== 'artist') throw new Fail(`${email} is already on the team as ${prevRole}. Change their role in the list instead.`, 409);
    }
    if (artistId) {
      const a = (await rest(`artists?select=user_id&id=eq.${artistId}`))[0];
      if (a?.user_id && a.user_id !== existing?.id) throw new Fail('That artist already has a different login.', 409);
      if (existing) {
        const own = await rest(`artists?select=id,name&user_id=eq.${existing.id}`);
        if (own.length && own[0].id !== artistId) throw new Fail(`${email} is already linked to the artist "${own[0].name}".`, 409);
      }
    }

    // Find or create the login.
    let userId: string;
    let status: 'invited' | 'created' | 'existing' | 'resent';
    if (existing) {
      userId = existing.id; status = 'existing';
      // never signed in (invite not used yet) and no password typed: send them a fresh link to set a password
      if (!existing.last_sign_in_at && !password) {
        const redirect = typeof b.redirect_to === 'string' && /^https?:\/\//.test(b.redirect_to) ? `?redirect_to=${encodeURIComponent(b.redirect_to)}` : '';
        const r = await fetch(`${SUPABASE_URL}/auth/v1/recover${redirect}`, { method: 'POST', headers: svcHeaders, body: JSON.stringify({ email }) });
        if (r.ok) status = 'resent';
      }
    } else if (password) {
      const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, { method: 'POST', headers: svcHeaders, body: JSON.stringify({ email, password, email_confirm: true }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Fail(d.msg || d.message || 'Could not create the login.');
      userId = d.id; status = 'created';
    } else {
      const redirect = typeof b.redirect_to === 'string' && /^https?:\/\//.test(b.redirect_to) ? `?redirect_to=${encodeURIComponent(b.redirect_to)}` : '';
      const r = await fetch(`${SUPABASE_URL}/auth/v1/invite${redirect}`, { method: 'POST', headers: svcHeaders, body: JSON.stringify({ email }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Fail(d.msg || d.message || 'Could not send the invite email. You can set a password yourself instead.');
      userId = d.id; status = 'invited';
    }

    // Link to an artist record (one login per artist).
    if (role === 'artist') {
      if (artistId) {
        await rest(`artists?id=eq.${artistId}`, { method: 'PATCH', body: JSON.stringify({ user_id: userId, email }) });
      } else {
        // already linked (e.g. an earlier attempt got this far)? keep that record instead of creating a second one
        const taken = await rest(`artists?select=id&user_id=eq.${userId}`);
        if (!taken.length) await rest('artists', { method: 'POST', body: JSON.stringify({ ...newArtist, email, user_id: userId, active: true, skills: [] }) });
      }
    }

    await rest('admins?on_conflict=user_id', {
      method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ user_id: userId, email, role }),
    });

    const message = status === 'invited' ? `Invite email sent to ${email}. They open the link and choose a password.`
      : status === 'created' ? `Login created for ${email}. Share the password you typed with them privately.`
      : status === 'resent' ? `${email} had not set a password yet. A fresh link was emailed and their access is updated.`
      : `${email} already had a login. Access updated.`;
    return json({ ok: true, status, message });
  } catch (e) {
    if (e instanceof Fail) return json({ ok: false, error: e.msg }, e.status);
    console.error(e);
    return json({ ok: false, error: 'Something went wrong on the server. Check the function logs in Supabase.' }, 500);
  }
});
