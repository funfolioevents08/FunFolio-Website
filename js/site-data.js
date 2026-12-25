// site-data.js – optional link to the admin console's database (Supabase).
// With SUPABASE_URL empty (js/config.js) every function here is a no-op and the site stays fully static.
// Reads only published rows, which the database allows the public to see. Never blocks the page:
// if the database is slow or down, the site keeps its built-in content.

import { SUPABASE_URL, SUPABASE_ANON_KEY, SOCIAL, TESTIMONIALS } from './config.js';
import { GALLERY, CLIENTS } from './gallery-data.js';
import { fromRows } from './site-content.js';

export const LIVE = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
const headers = () => ({ apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` });

/** GET a REST path with a hard timeout. Resolves to null on any failure. */
async function get(path, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: headers(), signal: ctl.signal });
    return r.ok ? await r.json() : null;
  } catch { return null; } finally { clearTimeout(t); }
}

// Only allow links/images we expect: https, or our own Supabase storage. Keeps a bad value from becoming a script URL.
const safeUrl = (u) => typeof u === 'string' && /^https:\/\//i.test(u.trim()) ? u.trim() : '';
const safeEmail = (e) => typeof e === 'string' && /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(e.trim()) ? e.trim() : '';

/** Console settings as { content, services, pages, socials }, or null when they cannot be read. */
export async function fetchSettings(names, ms = 2500) {
  const rows = await get(`settings?select=key,value&key=in.(${names.map((n) => `public.${n}`).join(',')})`, ms);
  // a key without a row was never edited: say so with null, so an old cached copy does not survive
  return Array.isArray(rows) ? { ...Object.fromEntries(names.map((n) => [n, null])), ...fromRows(rows) } : null;
}

/** Everything the home page needs from the database, in one parallel round. Resolves to null when not connected. */
export async function fetchSite(ms = 4000) {
  if (!LIVE) return null;
  const [photos, clients, quotes, settings] = await Promise.all([
    get('gallery_photos?select=service,src,thumb,alt,w,h&published=eq.true&order=sort.asc,created_at.asc', ms),
    get('clients?select=name,logo&published=eq.true&order=sort.asc', ms),
    get('testimonials?select=*&published=eq.true&order=sort.asc', ms), // * so it keeps working before/after reviews.sql adds "verified"
    fetchSettings(['content', 'services', 'socials'], ms),
  ]);
  return { photos, clients, quotes, settings };
}

let merged = false;
/**
 * Merge published photos, clients, testimonials and social links into the in-memory data the gallery, clients strip,
 * testimonials and footer read. Runs once. Returns true if social links changed (footer needs a refresh).
 */
export function mergeSite(site) {
  if (!site || merged) return false;
  merged = true;
  const { photos, clients, quotes } = site;

  if (Array.isArray(photos) && photos.length) {
    for (const cat of GALLERY) {
      const mine = photos.filter((p) => p.service === cat.service && safeUrl(p.src))
        .map((p) => ({ src: safeUrl(p.src), thumb: safeUrl(p.thumb) || safeUrl(p.src), alt: p.alt || '', w: p.w, h: p.h }));
      if (mine.length) cat.photos = [...cat.photos, ...mine];
    }
  }
  if (Array.isArray(clients) && clients.length) {
    CLIENTS.push(...clients.filter((c) => c.name).map((c) => ({ name: c.name, ...(safeUrl(c.logo) ? { logo: safeUrl(c.logo) } : {}) })));
  }
  if (Array.isArray(quotes) && quotes.length) {
    TESTIMONIALS.push(...quotes.filter((q) => q.quote && q.name).map((q) => ({ quote: q.quote, name: q.name, event: q.event || '', verified: q.verified === true })));
  }
  let socialChanged = false;
  const s = site.settings?.socials;
  if (s && typeof s === 'object') {
    const next = { instagram: safeUrl(s.instagram), facebook: safeUrl(s.facebook), email: safeEmail(s.email) };
    for (const k of Object.keys(next)) if (next[k] && next[k] !== SOCIAL[k]) { SOCIAL[k] = next[k]; socialChanged = true; }
  }
  return socialChanged;
}

/**
 * Save a booking-form enquiry so it shows up in the admin console.
 * Fire-and-forget with keepalive: it still completes while WhatsApp opens in another tab.
 * The database only accepts new website enquiries from the public (no prices, notes or status).
 */
/** Saves the enquiry. Resolves true when saved (or not connected), false when it could not be saved. */
export async function saveEnquiry(v) {
  if (!LIVE) return true;
  const body = {
    source: 'website', status: 'new',
    name: v.name.slice(0, 120), phone: v.phone.slice(0, 30) || null,
    services: v.services, event_date: v.date || null,
    timing: v.timing.slice(0, 80) || null, venue: (v.venue + (v.maps ? `\nMap: ${v.maps}` : '')).slice(0, 400) || null, // no separate DB column: the link rides along in venue
    state: v.state || null, guests: v.guests ? Number(v.guests) : null, notes: v.notes.slice(0, 1000) || null,
  };
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/leads`, {
      method: 'POST', keepalive: true,
      headers: { ...headers(), 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(body),
    });
    return r.ok;
  } catch { return false; } // never block the WhatsApp hand-off
}
