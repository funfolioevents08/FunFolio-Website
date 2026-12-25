# Funfolio Events website

Marketing and booking site for **Funfolio Events** (live art stalls at events, India-wide).
Static site: plain HTML, CSS and vanilla JS (ES modules) with GSAP, ScrollTrigger and Lenis (vendored in `js/vendor/`). No framework, no build step, no backend. Google Analytics loads only after its ID is saved in the console.

## Run it locally

```bash
python -m http.server 5173      # or: npx serve .
# open http://127.0.0.1:5173/
```

Open it through a local server, not by double-clicking `index.html` (browsers block ES modules on `file://`).

## What to edit

| What | Where |
|---|---|
| WhatsApp number, booking message template, Instagram / Facebook / email, testimonials | `js/config.js` |
| Gallery photos, videos, client names and logos | `js/gallery-data.js` (instructions at the top of the file) |
| Founder photo | `assets/founder/` and the founder section in `index.html` |
| Any text, category, FAQ, page or the WhatsApp number, without code | Admin console → **Website** (see `SETUP-ADMIN.md`, "Website text and categories"). Values saved there win over the files in this table |
| FAQ answers | the `#faq` section in `index.html` (HTML comments marked `TODO client` need confirming) |
| Content still needed from the client | `TODO-CONTENT.md` |

Hero characters are generated art: edit `tools/rig.py` and run `python tools/rig.py` (Python 3; the script lettering is already baked into `tools/script-lettering.json`).

## How the booking form works (important)

The form **opens a WhatsApp chat with the message already typed in**. It cannot send a message silently:
the visitor must still tap **Send** in WhatsApp. The page says so next to the form and in the FAQ.

- The message is built in `js/booking-message.js` from the template in `js/config.js`, URL-encoded, and opened as `https://wa.me/918860136503?text=...` in a new tab. If the browser blocks the popup, a "tap here" link is shown.
- Empty optional lines are left out, the date is formatted `DD Mon YYYY`, and the message is capped at 1500 characters.
- Test it: `node tools/test-booking.mjs` (several combinations, Hindi and emoji names, `&`, `#`, `%`, line breaks, very long notes).
- "Book this" buttons (services and lightbox) and `?service=caricature,glitter` in the URL pre-select services.

## Testimonials

The section is hidden (`data-live="false"`) until `TESTIMONIALS` in `js/config.js` has real quotes. Never add invented quotes.
To check the layout only, open `/?preview=testimonials` (shows cards clearly labelled "PLACEHOLDER").

## Deploy (free)

**Netlify:** drag the project folder onto https://app.netlify.com/drop, or connect the repo. `netlify.toml` publishes the root and hides `tools/`, `_preview/`, `*.md` and test pages.
**Vercel:** `vercel deploy` from the project root. `vercel.json` sets headers and caching, `.vercelignore` keeps working files out.

After you have a domain:
1. Add `<link rel="canonical" href="https://YOUR-DOMAIN/">` in `index.html`.
2. Make `og:image` / `twitter:image` absolute (`https://YOUR-DOMAIN/assets/og-image.png`) and add `og:url`.
3. Add `sameAs` links to the JSON-LD block once Instagram / Facebook exist.
4. Add a `Sitemap:` line to `robots.txt`.

## Quality checks (last run, local server, Lighthouse mobile defaults)

Performance 90 · Accessibility 97 → fixed the contrast items found · Best practices 100 · SEO 100. CLS 0.
Re-run: `npx lighthouse http://127.0.0.1:5173/index.html --only-categories=performance,accessibility,seo,best-practices`.

## Accessibility and motion

- Keyboard: skip link, visible focus rings, arrow-key tabs and FAQ, focus-trapped lightbox, labelled form fields with inline errors.
- `prefers-reduced-motion`: no scroll-drawn animation, parallax, sway, custom cursor, loader animation or marquee movement; the gallery becomes a plain grid.
- Only `transform`, `opacity`, `clip-path` and `stroke-dashoffset` are animated (the FAQ uses a grid-rows height transition, as the plan asks).

## Rules this project follows

All artwork is original SVG. No invented testimonials, client names, handles, emails, stats or certifications (placeholders are marked `TODO`). No third-party scripts except Google Analytics, which is off until an ID is saved. Files in `assets/gallery/`, `assets/founder/` and `assets/clients/` are only ever added to with optimised copies.
