# Content still needed

- [ ] High-res logo (SVG if available). `assets/logo.svg` is traced from the 425 px PNG for now.
- [ ] Vanshika photo -> assets/founder/ (square-ish crop works best; it sits in the scalloped mask). Placeholder in `index.html` founder section.
- [ ] Gallery photos per service -> assets/gallery/<service>/
- [ ] Instagram, Facebook, email -> `js/config.js` `SOCIAL` (footer shows "coming soon" until filled)
- [ ] Events and clients list + logos
- [ ] Real testimonials (optional)
- [ ] Confirm draft story (founder section), hero subline, service text, FAQ answers
- [ ] Confirm accent colour (default: lime from the logo) and the optional pink doodle accent `#FF8FC7`

## Phase 2 – gallery and clients (client to supply)
- **Gallery photos** for each of the six tabs. Add optimised WebP copies (about 1600px wide, plus about 600px thumbnails) to `assets/gallery/<service>/` and list them in `js/gallery-data.js` (instructions at the top of that file). Until then each tab shows clearly marked "TODO photo" tiles.
- **Client / event names and logos** for the strip. Add them to `CLIENTS` in `js/gallery-data.js`. Until then the strip shows 8 dashed "Client name N · TODO" chips. No names are invented.
- **Real numbers** (events done, guests, cities) if the client wants a count-up stat row. It is deliberately omitted for now.
- **Optional time-lapse videos:** add `video: { webm, mp4 }` and `poster` to a photo entry in `js/gallery-data.js` (files in `assets/gallery/<service>/videos/`). They play muted on hover (desktop) or when in view (mobile), and are not loaded until needed.

## Phase 3 – to confirm / supply
- **FAQ answers** (in `index.html`, `#faq`): lead time, stall duration and guests per artist, space and power needs, travel terms, skin-safety wording. Each has a `TODO client` comment; the current copy makes no factual claims.
- **Real testimonials**: collect them with the review links (admin → Reviews, see SETUP-ADMIN.md "Client reviews"). Approved reviews appear automatically. The section stays hidden until the first one is approved.
- **Domain**: canonical URL, absolute `og:image` / `og:url`, JSON-LD `sameAs`, sitemap line (see README).
