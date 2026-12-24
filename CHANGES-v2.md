# Funfolio v2 – what changed vs `d:\funfolio`

The original site in `d:\funfolio` is untouched. To roll back, keep using that folder. To adopt v2, use this folder.

## Round 1 – audit fixes
- Header, mobile menu and footer: added an **FAQ** link.
- **Clients strip** is hidden until real clients are added to `js/gallery-data.js` (no public "TODO" chips).
- **Footer socials**: unset Instagram / Facebook / Email are left out instead of showing "coming soon".
- Footer: **tap-to-call** link.
- New **How it works** section (3 steps, before the FAQ).
- New FAQ item **"How much does it cost?"** (quoted per event; `TODO` to add starting prices if wanted).
- Venue field now asks for **name, address and city**.

## Round 2 – performance (lag)
Measured on a 360 px phone with the CPU slowed 4x, scrolling the whole page. Long frames (over 50 ms) dropped from about 285 to between 2 and 13.
- `js/walker-rig.js`: on phones and weak devices the hero characters pause while the page is scrolling and pose at about 30 fps otherwise.
- `js/reveal.js`: the marquee "lean" no longer restyles the band every frame for the whole visit. It only runs while the band is on screen, and only when the value changes.
- `css/sections.css` and `index.html`: the marquee's ink edges are two static SVG strokes (`.marquee__edges`) instead of two `drop-shadow` filters that re-rendered on every frame.

## Round 2 – UX upgrades (`js/extras.js`, loaded when the browser is idle)
- **Phone booking dock**: a "Book your event" pill next to the WhatsApp button. It appears after the hero and hides over the booking form and the footer.
- **Live WhatsApp message preview** beside the booking form (desktop). It shows the exact message the form will open in WhatsApp, and updates as the visitor types.
- **How it works** cards rise in, and their numbers stamp down. A doodle underline is added under the heading.
- **Tap a hero character** and it hops with a few hearts.
- **Magnetic buttons** (mouse or trackpad only) on the main CTAs.
- **Brand-coloured browser surfaces**: text selection, caret, form accent colour and desktop scrollbar.

All motion respects `prefers-reduced-motion`. No new dependencies.

## Round 3 – phone scroll feel, hero tags, loader
**Phone scroll** (effects follow time, not the stop-start finger):
- Service photo parallax is off on touch screens (`js/service-photos.js`). The photos still drop in when they arrive.
- The scroll line glides over 1.1 s on touch instead of 0.6 s, so short flicks blend into one draw (`js/scroll-line.js`).
- The marquee runs at a steady speed on touch, with no speed-based lean (`js/reveal.js`).
- Test switch: open the site with `?smooth=1` to try Lenis touch smoothing (`syncTouch`) on a phone. It is off by default.

**Hero**:
- The headline is bigger: 135 px on a 1440 laptop (was about 99), still fitting a 320 px phone.
- The tags are now labels stuck onto the headline: dark pills, plus one lime and one pink. They use original fun copy: "Ink still wet", "Zero boring guests", "Smile included", "Made in front of you", "Glitter on demand". Phones and tablets show three, placed so no key word is hidden. They are decorative, so screen readers skip them.
- The Pan-India sticker moved down to clear the tags.

**Loader** (inline script in `index.html`):
- New sequence: the outline draws, then the purple logo swells in from the centre, then the eyes pop in and blink twice. Then the mark rises and "Funfolio" letters come up, and finally it squashes, stretches tall and shoots up off the screen.
- The heavy page boot now waits until after the blinks, so they don't stutter.
- Reduced motion still shows the finished logo with a quick fade. Skip intro still works.

## Round 4 – admin console (`/admin/`)
A password-protected console for running the business. Setup steps are in `SETUP-ADMIN.md`.

**Backend choice.** Supabase: a hosted Postgres database with logins, file storage and small server functions, free to start. The console and the site talk to it over plain `fetch`, so no new JavaScript library is added. Every rule about who may read or change what is enforced in the database (`supabase/schema.sql`, row-level security), not only in the screens.

**Pages**:
- **Dashboard**: new enquiries waiting, deals in discussion, this month's events and money, who to reply to first, upcoming events, payments due, and a conversion funnel.
- **Enquiries**: every website enquiry plus ones added by hand. Search, status filters (New, Contacted, Quoted, Confirmed, Lost), status change in place, and CSV export. Each enquiry opens a panel with:
  - WhatsApp and Call buttons;
  - quoted and final price, payments received, and amount still due;
  - the artists sent, with their fee and paid toggle, plus a warning if an artist is already booked that day;
  - all event details and internal notes.
- **Calendar**: a month view of confirmed events (filled) and ones still in discussion (outlined).
- **Artists**: each artist's skills, events done and coming up, amount earned and amount still owed. Each artist opens a panel with their full work history (which event, when, what they did, fee, paid or not).
- **Money**: a month view of booked, collected, spent and net amounts, plus a 6-month chart. It lists payments, expenses (paid artist fees are counted automatically) and what is still to collect.
- **Website**: upload gallery photos per service (resized to WebP automatically), reorder, hide or delete them, and manage clients, testimonials, contact and social links, and the price list.
- **Settings**: team and access, change password, Google Calendar status, CSV backups.

**Access control**. Three roles: Owner (everything), Manager (everything except team access) and Website editor (website content only). Add people by email in **Settings**.

**Google Calendar**. When an enquiry is confirmed, it syncs automatically to a shared Google Calendar. This needs the optional `supabase/functions/calendar-sync` function (setup step 6). A manual **Add to Google Calendar** button is always there.

**Demo mode**. With no Supabase values, the console runs on sample data kept in the browser, behind `DEMO_PASSWORD` in `admin/js/config.js`. That password only keeps casual visitors out of a demo. It is not security.

**Public site changes, active only once Supabase is connected in `js/config.js`**:
- The booking form asks for a WhatsApp number. Each enquiry is saved for the team as well as opening WhatsApp. A hidden spam-trap field keeps bots out.
- The form's small print, the note beside the form and the FAQ answer switch to wording that says enquiries are saved. When the site is not connected, the original "nothing is stored" wording stays, and it stays true.
- Photos, clients, testimonials and social links managed in the console appear on the site. Only `https` links are accepted, and if the database is slow (over 2.5 s) the site keeps its built-in content.

**Deploy**:
- `robots.txt` blocks `/admin/`.
- `/admin/*` is sent with `no-store` and `noindex` headers.
- Netlify blocks `/supabase/*`.
- A new `.vercelignore` keeps `tools/`, `supabase/`, the `.md` files and the test page off Vercel.
