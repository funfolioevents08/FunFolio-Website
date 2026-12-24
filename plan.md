# Funfolio Events – Website Build Plan

> Read this whole file and `CLAUDE.md` before writing any code. Build in the phases below, one phase at a time. Stop at the end of each phase, show what was built, and wait for approval.

---

## 1. Project summary

**Client:** Funfolio Events – live activity stalls at events (weddings, birthdays, corporate, kids' parties).
**Founder:** Vanshika Singla, Founder and Artist.
**Coverage:** Pan-India.
**Goal of the site:** (1) show the work through photo galleries, (2) tell the founder's story, (3) let visitors fill a booking form that opens WhatsApp with a pre-filled message to the team.

**Visual direction:** playful and colourful at the top level, more refined and elegant in the galleries and wedding content. Lots of original hand-drawn doodle line art (the business is art). Scroll-driven motion using GSAP.

**Inspiration (structure and feel only):** a studio site with a self-drawing logo loader, a pill nav, a tilted scrolling marquee band, a word-by-word scroll reveal paragraph, a hand-drawn line guiding the visitor down the page, stacked testimonial cards, an accordion FAQ and a huge footer wordmark. **Do NOT copy that site's artwork, copy, name or branding. Everything here is original to Funfolio.**

---

## 2. Decisions already made (do not re-ask)

| Topic | Decision |
|---|---|
| Stack | Plain HTML + CSS + vanilla JS (ES modules), GSAP + ScrollTrigger, Lenis smooth scroll. No framework. No build step needed (use CDN or npm + Vite only if you prefer; keep it deployable as static files). |
| Language | English only |
| Prices | Not shown. "Quote on request". |
| Booking | Form → opens WhatsApp with pre-filled summary. Number: **+91 88601 36503** |
| Form fields | Name, service(s) (multi-select), event date, venue details, **State** (not city), event timing, expected guest count |
| Galleries | One tab per service + lightbox |
| Illustration | Lots of original SVG doodles and sketchy line art |
| Hosting | Free static host (Netlify or Vercel). No domain yet. |
| Extra sections | Testimonials, FAQ, Events and clients we've done |
| Mobile | Fully responsive from the start |

---

## 3. Brand tokens

Colours are taken from the real logo file (`assets/logo.png`).

```css
:root {
  --purple:       #5813F8;  /* primary brand */
  --purple-deep:  #3A0BB0;  /* hover, shadows, dark sections */
  --purple-tint:  #EDE6FF;  /* soft backgrounds */
  --lime:         #C1FF72;  /* bright accent (the logo's eyes) */
  --ink:          #2E2E2E;  /* text and pupils */
  --cream:        #FBF7F0;  /* page background */
  --white:        #FFFFFF;
}
```

- Page background: `--cream`. Dark/feature sections: `--purple`. Highlights, buttons, doodles: `--lime`.
- Check text contrast (WCAG AA): never put lime text on cream. Lime is for fills, doodles and text on purple.
- Optional second accent (a soft pink `#FF8FC7`) may be used sparingly in doodles only. Keep it easy to remove.

**Fonts (free, Google Fonts) – self-host or link:**
- Headlines: **Anton** (heavy condensed, uppercase) – or **Bebas Neue** as fallback.
- Body and UI: **DM Sans** (or Inter).
- Optional handwritten accent for small captions: **Caveat**.
- Use `font-display: swap`. Use `clamp()` for fluid type.

**Shape language:** scalloped / wavy circle from the logo (12 lobes) is the brand motif. Reuse it for stickers, badges, button hover bursts and section dividers.

---

## 4. File structure

```
funfolio/
├─ plan.md
├─ CLAUDE.md
├─ index.html
├─ css/
│  ├─ base.css          (reset, tokens, type)
│  ├─ components.css    (pills, buttons, cards, form)
│  └─ sections.css      (per-section layout)
├─ js/
│  ├─ main.js           (init, Lenis, GSAP register)
│  ├─ loader.js         (intro animation)
│  ├─ nav.js
│  ├─ reveal.js         (scroll reveals, word-by-word text)
│  ├─ gallery.js        (tabs + lightbox)
│  ├─ booking.js        (form + WhatsApp link)
│  └─ faq.js
├─ assets/
│  ├─ logo.png          (provided, 425×425)
│  ├─ logo.svg          (TO CREATE – traced, see §6)
│  ├─ logo-outline-ref.png (earlier plain purple shape, reference only)
│  ├─ founder/          (founder photo – client supplies)
│  ├─ gallery/
│  │   ├─ caricature/
│  │   ├─ doodle/
│  │   ├─ copperplate/
│  │   ├─ live-calligraphy/
│  │   ├─ glitter-gem/
│  │   └─ wedding-painting/
│  ├─ clients/          (client/event logos – client supplies)
│  └─ doodles/          (original SVG doodles you create)
└─ README.md            (how to edit content and deploy)
```

Images the client has not supplied yet: use clearly named placeholders (`placeholder-1.jpg` etc.) and keep a `TODO-CONTENT.md` list of what is still needed.

---

## 5. Page structure

1. **Intro loader** (see §6)
2. **Header** – fixed, pill nav
3. **Hero**
4. **Marquee band**
5. **Founder and story**
6. **Services** (six)
7. **Galleries**
8. **Events and clients we've done**
9. **Testimonials**
10. **FAQ**
11. **Booking form → WhatsApp**
12. **Footer**
13. Floating **"Chat on WhatsApp"** button (all pages, bottom-right)

---

## 6. Intro loader (most important detail – get this exactly right)

**Reference logo:** `assets/logo.png` – a purple (#5813F8) scalloped circle (12 lobes) with two lime (#C1FF72) circular eyes and dark (#2E2E2E) tilted-ellipse pupils looking up and to the right. 425×425 px.

**Step 0 – create `assets/logo.svg`:**
- Trace the outer scalloped outline from `logo.png` (e.g. `potrace` after thresholding, or rebuild the 12-lobe path by hand with smooth arcs). Result must be a clean closed SVG `<path>`.
- Rebuild the face as SVG shapes, measured from the PNG (425×425 viewBox): left eye circle ≈ centre (133,167) r≈76; right eye circle ≈ centre (291,167) r≈76; each pupil a dark ellipse ≈ 24×40 rotated about −15°, placed near the upper-right inside each eye. Verify by overlaying the SVG on the PNG and adjust.
- Provide two layers in the SVG: `#logo-outline` (path only) and `#logo-fill` (fill + eyes + pupils).

**Animation sequence (total ≈ 3.2 s, skippable):**
1. Cream background (`--cream`). Nothing else on screen.
2. **Outline draws itself** using stroke-dasharray / stroke-dashoffset on the scalloped path. Stroke colour `--purple`, `stroke-linecap: round`, `stroke-linejoin: round`, no fill. Duration ≈ 1.2 s, `power2.inOut`.
   - **Stroke width must match the "W" in the reference loader:** measured at **13 px on a 1918 px-wide viewport (≈ 0.68 vw)**, on a glyph about 140 px tall. Set it as `stroke-width: clamp(8px, 0.68vw, 14px)` and use `vector-effect: non-scaling-stroke` so the line does not get thicker or thinner when the SVG scales. On mobile keep it visibly bold (min 8px).
3. Brief hold (0.15 s), then the whole logo **moves slightly up** (≈ 6–8 vh) with `power3.out`, 0.5 s.
4. At the end of that move, the **purple fill and the face appear together instantly** (no fade – a snap or a 0.08 s pop with tiny scale overshoot is fine). The outline and fill must align perfectly.
5. **"Funfolio" appears** under the logo (Anton, `--ink`, large). Animate letter by letter (stagger 0.04 s) rising from a mask. 0.6 s.
6. Hold 0.5 s. Then the loader **lifts away** (translateY −100% or a circular clip-path wipe in `--purple`) revealing the hero. Duration 0.8 s.
7. The logo shrinks into the header position as the site's nav logo (optional but nice – use GSAP Flip if it stays clean).

**Rules:**
- Show the loader once per session (`sessionStorage`). On repeat visits skip straight to the site.
- Provide a small "Skip" control and respect `prefers-reduced-motion` (show a quick fade instead of the draw).
- Lock scroll during the loader. Never block content if JS fails (use a `<noscript>` rule to hide the loader).

---

## 7. Section specs

### 7.1 Header
- Fixed top. Left: pill buttons `Services`, `Gallery`, `About`. Centre: logo + "Funfolio". Right: black pill button "Book Now" with a lime circular arrow chip that rotates on hover.
- Hide on scroll down, show on scroll up. On mobile: logo left, menu button right opening a full-screen purple menu with big links.

### 7.2 Hero
- Large uppercase headline (Anton) in `--ink` with a few words in `--purple`. Draft: **"LIVE ART THAT MAKES YOUR EVENT UNFORGETTABLE."** (keep short, 2–3 lines).
- Floating tilted pill tags around the headline: `Caricatures`, `Doodles`, `Calligraphy`, `Glitter + Gems`, `Wedding Paintings`. Tags gently bob and respond to mouse parallax (desktop only).
- Original doodles: stars, squiggles, sparkles, a loose hand-drawn arrow pointing to "Book Now".
- Primary CTA "Book Your Event" (scrolls to form) and secondary "See our work".
- A sticker badge (scalloped shape) reading "Pan-India" that slowly rotates.

### 7.3 Marquee band
- Tilted (−3°) full-width purple band with looping text: `LIVE CARICATURE • LIVE DOODLE ART • COPPER PLATE CALLIGRAPHY • LIVE CALLIGRAPHY • GLITTER + GEM BAR • LIVE WEDDING PAINTINGS •`. Lime bullet separators. Speed reacts slightly to scroll velocity.

### 7.4 Founder and story
- Label "MEET THE FOUNDER". Photo of Vanshika Singla inside a scalloped mask, with a hand-drawn lime outline offset behind it.
- Name, role (Founder and Artist), and the story paragraph with the word-by-word scroll reveal (words go from 25% opacity to full as you scroll).
- Pill tags that pop in on certain words (e.g. "Artist", "Storyteller", "Event lover").
- **Draft story (client will edit):**
  > Funfolio began with a simple idea: events are more memorable when guests get to take something home that was made just for them. Vanshika Singla started as an artist who loved sketching people's faces and quirks, and soon realised nothing lights up a party like seeing yourself turned into art in minutes. What began at friends' celebrations grew into a team of artists bringing live caricatures, doodles, calligraphy, glitter and gem makeovers and wedding paintings to events across India. Every stall is built around one belief: art is better when it happens in front of you, with a smile.

### 7.5 Services (six)
Cards in a staggered grid; each card reveals on scroll and has a doodle icon, title, one short description, and a "Book this" button that scrolls to the form and pre-selects the service.

| # | Service | Draft description |
|---|---|---|
| 1 | Live Caricature Art | Guests get a fun, exaggerated portrait drawn in minutes while they watch. |
| 2 | Live Doodle Art | Quirky hand-drawn doodles personalised for each guest or couple. |
| 3 | Copper Plate Calligraphy | Elegant, classic lettering for names, invitations and keepsakes. |
| 4 | Live Calligraphy | Names and wishes written in beautiful script on the spot. |
| 5 | Live Glitter and Gem Bar | Sparkling glitter and gem art for faces, with safe, skin-friendly materials. |
| 6 | Live Wedding Paintings | An artist paints the ceremony or couple live, a one-of-a-kind keepsake. |

Do not claim certifications, safety standards or years of experience unless the client confirms. Mark unconfirmed facts with a TODO.

Optional: a hand-drawn lime line (SVG, `stroke-dashoffset` driven by scroll) that winds down the page connecting the six service cards, so it feels like a guided path.

### 7.6 Galleries
- Section title "SEE IT LIVE". Tabs (pills) for the six services, sticky on mobile.
- Masonry or uniform grid per tab. Lazy-load images, use `loading="lazy"`, `srcset` and WebP.
- **Lightbox:** click opens a large view with next/prev, close, keyboard arrows, swipe on touch, focus trap, and alt text. Show the service name and a "Book this service" link inside.
- Services with only 2–3 photos (Doodle, Copper Plate, Wedding Painting) must still look good: use larger tiles and a friendly "More coming soon" tile. Do not stretch low-res images.

### 7.7 Events and clients we've done
- Logo/name strip with infinite horizontal scroll, grayscale to colour on hover. Plus a count-up stat row only if the client gives real numbers (otherwise omit). Placeholder items clearly marked in code.

### 7.8 Testimonials
- Stacked cards on a purple panel that shuffle or swipe. **Use obviously marked placeholder content until the client provides real quotes. Never publish invented testimonials.** Keep the section behind a `data-live="false"` flag so it can be hidden until real ones exist.

### 7.9 FAQ
Accordion with smooth height animation. Draft Q&As (client to confirm answers):
1. How far in advance should we book?
2. How long does a stall run and how many guests can the artists cover?
3. What space and setup do you need at the venue?
4. Do you travel outside my city or state?
5. Can we combine more than one service at an event?
6. What happens after I send my enquiry?
7. Are the glitter and gem materials skin-safe? *(client to confirm wording)*

Keep answers short, friendly, and marked TODO where facts need confirming.

### 7.10 Booking form → WhatsApp (core feature)

**Fields (all required except guest count and notes):**
- Name (text)
- Service(s) – multi-select chips for the six services (at least one)
- Event date (date input, no past dates)
- Event timing (start time and end time, or a free text such as "7 PM – 11 PM")
- Venue details (textarea: venue name and address)
- State (dropdown of Indian states and UTs)
- Expected guest count (number, optional)
- Extra notes (textarea, optional)

**Behaviour:**
- Validate on submit with inline, friendly errors. No page reload.
- Build the message, URL-encode it, and open: `https://wa.me/918860136503?text=<encoded message>` in a new tab (use `window.open`, with a fallback link button if the popup is blocked).
- On mobile this opens the WhatsApp app with the message ready to send.
- After submit show a thank-you state: "WhatsApp should open with your details. Just tap Send! If it didn't open, tap here."
- Pre-select a service when the user arrives from a service card's "Book this" button (`?service=` or a JS event).

**Message template:**
```
Hi Funfolio team! 👋 I'd like to enquire about booking.

*Name:* {name}
*Service(s):* {service1}, {service2}
*Event date:* {date}
*Timing:* {timing}
*Venue:* {venue}
*State:* {state}
*Expected guests:* {guests}
*Notes:* {notes}

Please share availability and a quote. Thank you!
```
Omit lines for empty optional fields. Format the date as `DD Mon YYYY`. Keep the whole message under ~1500 characters.

**Config:** keep the WhatsApp number and message template in one constants file (`js/config.js`) so the client can change them easily.

**Honesty note:** this opens a pre-filled chat. It cannot send a message silently. The visitor must tap Send. Say this in the README so expectations are clear.

### 7.11 Footer
- Full `--purple` background with faint doodle pattern, large wordmark "Funfolio" in cream, nav links, contact block.
- Links: **Instagram, Facebook, WhatsApp, Email**. Client has NOT supplied handles yet: put them in `js/config.js` and leave `TODO` placeholders. Do not invent handles or an email address.
- Line "Handmade by humans" is acceptable as flavour copy. Copyright line: © 2026 Funfolio Events.

### 7.12 Floating WhatsApp button
- Round lime button with WhatsApp icon, bottom-right, opens `https://wa.me/918860136503` with a short generic greeting. Hide while the loader runs.

---

## 8. Motion guidelines

- GSAP + ScrollTrigger for all scroll animation. Lenis for smooth scroll (sync with ScrollTrigger via `lenis.on('scroll', ScrollTrigger.update)`).
- Typical durations 0.5–0.9 s, eases `power2.out` / `power3.out`. Stagger lists by 0.06–0.1 s.
- Animate only `transform` and `opacity`. No layout-thrashing properties.
- Respect `prefers-reduced-motion`: disable parallax, marquee speed-up and heavy reveals.
- Kill and recreate ScrollTriggers on resize via `ScrollTrigger.matchMedia` for mobile/desktop differences.

---

## 9. Quality bar

- **Performance:** Lighthouse mobile Performance ≥ 85. Compress and resize all gallery images (WebP, max ~1600 px wide, thumbnails ~600 px). Lazy-load below the fold. Preload the logo and the two fonts used above the fold.
- **Accessibility:** semantic landmarks, alt text on every image, visible focus states, form labels, 4.5:1 text contrast, keyboard-operable tabs, accordion and lightbox.
- **SEO:** title, meta description, Open Graph image (use the logo on purple), `lang="en"`, JSON-LD LocalBusiness (without invented address or phone beyond the WhatsApp number).
- **Responsive:** test at 360, 390, 768, 1024, 1440, 1920 px.
- **Browsers:** latest Chrome, Safari (iOS too), Firefox, Edge.
- **No console errors.** No layout shift from images (set width/height or aspect-ratio).

---

## 10. Build phases

### Phase 1 – Foundation, intro and top of the page
**Build:** project scaffold, tokens, fonts, `logo.svg` tracing (§6 step 0), intro loader (§6), header, hero, marquee band, founder and story, footer (without final social links), floating WhatsApp button.
**Done when:**
- Loader plays exactly as §6, stroke width matches spec, fill and face snap in aligned, "Funfolio" appears, loader exits cleanly, runs once per session, skippable, reduced-motion safe.
- Header, hero, marquee, founder and footer look good at all breakpoints.
- No console errors.
**Then stop and show the result.**

### Phase 2 – Services and proof
**Build:** services section with "Book this" pre-selection hook, gallery tabs with lightbox, events and clients strip, optional scroll-driven doodle line.
**Done when:** all six galleries work with the supplied photos (placeholders where missing), lightbox is keyboard and swipe friendly, sparse galleries still look intentional.

### Phase 3 – Conversion, polish and launch
**Build:** booking form with validation and WhatsApp redirect, testimonials (flagged), FAQ, final footer links, SEO and Open Graph, performance pass, accessibility pass, README, deployment config.
**Done when:** the form produces the correct WhatsApp link with all fields (test several combinations including special characters and Hindi text in names), Lighthouse targets met, site deploys to a free Netlify or Vercel URL.

---

## 11. Content still needed from the client (keep as `TODO-CONTENT.md`)

- [ ] High-res logo (SVG if available). A 425 px PNG is provided; tracing is acceptable for now.
- [ ] Vanshika's photo (`assets/founder/`).
- [ ] Gallery photos, one folder per service. Plenty exist for caricature, calligraphy and glitter and gem art. Only 2–3 each for doodle art, copper plate calligraphy and wedding paintings.
- [ ] Instagram handle, Facebook link, email address.
- [ ] List of events and clients (names and logos).
- [ ] Real testimonials (optional for launch).
- [ ] Confirmation of draft story, service descriptions and FAQ answers.
- [ ] Preferred accent colour confirmation (default: lime from the logo).

---

## 12. Guardrails

- Do not copy artwork, characters, text, fonts or branding from any inspiration site. Draw original SVG doodles.
- Do not invent testimonials, client names, social handles, email addresses, certifications, years in business or statistics.
- Do not add tracking, analytics or third-party scripts without asking.
- Keep everything static and free to host. No backend.
- Ask before adding dependencies beyond GSAP, ScrollTrigger and Lenis.
