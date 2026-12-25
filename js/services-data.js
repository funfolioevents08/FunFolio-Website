// services-data.js – the service categories, in one place. Used by the website, the review page and the admin console.
//
// These are the built-in defaults. The admin console (Website → Categories) can rename, reorder, hide, remove or
// add categories; that list is saved in the database as settings key "public.services" and replaces this one.
//   key    never changes once created: enquiries, photos and artists' skills point at it
//   name   full name (website headings, WhatsApp message)      label  shorter name (booking form, moving strip, console)
//   short  name on the gallery tab                              blurb  the sentence in the speech bubble
//   icon   an id from the icon sprite in index.html             slug   its page in /services/ (built-in ones only)
//   shown  on the website or not                                removed  taken off the list; kept so old enquiries still show a name

export const DEFAULT_SERVICES = [
  { key: 'caricature', name: 'Live Caricature Art', label: 'Live Caricature', short: 'Caricature', icon: 'icon-caricature', slug: 'live-caricature-artist',
    blurb: 'Guests get a fun, exaggerated portrait drawn in minutes while they watch.' },
  { key: 'doodle', name: 'Live Doodle Art', label: 'Live Doodle Art', short: 'Doodle', icon: 'icon-doodle', slug: 'live-doodle-art',
    blurb: 'Quirky hand-drawn doodles personalised for each guest or couple.' },
  { key: 'copperplate', name: 'Copper Plate Calligraphy', label: 'Copper Plate Calligraphy', short: 'Copper Plate', icon: 'icon-copperplate', slug: 'copper-plate-calligraphy',
    blurb: 'Elegant, classic lettering for names, invitations and keepsakes.' },
  { key: 'calligraphy', name: 'Live Calligraphy', label: 'Live Calligraphy', short: 'Calligraphy', icon: 'icon-calligraphy', slug: 'live-calligraphy',
    blurb: 'Names and wishes written in beautiful script on the spot.' },
  { key: 'glitter', name: 'Live Glitter and Gem Bar', label: 'Glitter & Gem Bar', short: 'Glitter + Gem', icon: 'icon-glitter', slug: 'glitter-and-gem-bar',
    blurb: 'Sparkling glitter and gem art for faces, with safe, skin-friendly materials.' }, // TODO: client to confirm safety wording
  { key: 'painting', name: 'Live Wedding Paintings', label: 'Live Wedding Paintings', short: 'Wedding', icon: 'icon-painting', slug: 'live-wedding-painting',
    blurb: 'An artist paints the ceremony or couple live, a one-of-a-kind keepsake.' },
].map((s) => ({ ...s, shown: true, removed: false }));

/** Icons a category can use (symbols in index.html). */
export const ICONS = {
  'icon-caricature': 'Portrait', 'icon-doodle': 'Doodle', 'icon-copperplate': 'Nib', 'icon-calligraphy': 'Script', 'icon-glitter': 'Glitter', 'icon-painting': 'Easel',
  'icon-camera': 'Camera', 'icon-gift': 'Gift', 'icon-balloon': 'Balloon', 'icon-star': 'Star',
};
export const KEY_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Turn a saved list into a clean one. Anything unusable falls back to the defaults; built-in categories
 *  missing from the saved list count as removed, so their names are never lost. */
export function normaliseServices(saved) {
  if (!Array.isArray(saved) || !saved.length) return DEFAULT_SERVICES.map((s) => ({ ...s }));
  const out = [], seen = new Set();
  for (const s of saved) {
    if (!s || !KEY_RE.test(s.key || '') || seen.has(s.key)) continue;
    const base = DEFAULT_SERVICES.find((d) => d.key === s.key);
    const name = text(s.name, 60) || base?.name;
    if (!name) continue;
    seen.add(s.key);
    out.push({
      key: s.key, name, label: text(s.label, 40) || name, short: text(s.short, 24) || text(s.label, 24) || name.slice(0, 24),
      blurb: text(s.blurb, 300) || base?.blurb || '', icon: ICONS[s.icon] ? s.icon : base?.icon || 'icon-star',
      slug: base?.slug || '', page: Boolean(base || s.page === true), shown: s.shown !== false && s.removed !== true, removed: s.removed === true,
    });
  }
  if (!out.length) return DEFAULT_SERVICES.map((s) => ({ ...s }));
  for (const d of DEFAULT_SERVICES) if (!seen.has(d.key)) out.push({ ...d, page: true, shown: false, removed: true });
  return out;
}

export const shownServices = (list) => list.filter((s) => s.shown && !s.removed);
/** Address of a category's own page, or '' when it has none. */
export const servicePath = (s) => (s.slug ? `/services/${s.slug}` : s.page ? `/services/details?s=${encodeURIComponent(s.key)}` : '');
