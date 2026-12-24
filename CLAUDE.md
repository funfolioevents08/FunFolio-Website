# CLAUDE.md – Funfolio Events website

Project: marketing and booking website for **Funfolio Events** (live activity stalls at events, India-wide).
**The full spec is in `plan.md`. Read it first. This file only holds standing rules.**

## How to work
- Build **one phase at a time** (Phase 1 → 2 → 3 in `plan.md` §10). Stop at the end of each phase, summarise what changed, and wait for approval.
- Before coding Phase 1, create `assets/logo.svg` from `assets/logo.png` (plan §6 step 0) and show me an overlay check against the PNG.
- Prefer small, readable files. Comment non-obvious animation timing.
- After each phase run the site locally (e.g. `npx serve .`), check desktop and mobile widths, and report any console errors.

## Stack and constraints
- Static site: HTML, CSS, vanilla JS (ES modules). GSAP, ScrollTrigger, Lenis only. No framework, no backend.
- All business constants (WhatsApp number, message template, social links) live in `js/config.js`.
- WhatsApp number: `918860136503` (link format `https://wa.me/918860136503?text=...`).
- Animate `transform` and `opacity` only. Respect `prefers-reduced-motion`.

## Brand
- Purple `#5813F8`, lime `#C1FF72`, ink `#2E2E2E`, cream `#FBF7F0`. Fonts: Anton (headlines), DM Sans (body).
- Intro loader stroke width = 13px at 1918px viewport (≈0.68vw), `vector-effect: non-scaling-stroke`. Details in plan §6.

## Hard rules
1. Never copy artwork, text or branding from any inspiration site. All doodles are original SVG.
2. Never invent testimonials, client names, social handles, emails, stats or certifications. Use clearly marked `TODO` placeholders.
3. No analytics or third-party scripts without asking.
4. Ask before adding any dependency beyond GSAP, ScrollTrigger and Lenis.
5. The booking form only opens a pre-filled WhatsApp chat. It cannot send silently. Never claim otherwise in copy.
6. Do not edit files in `assets/gallery/`, `assets/founder/` or `assets/clients/` except to add optimised copies.

## Definition of done (every phase)
No console errors · responsive at 360 / 768 / 1440 px · keyboard accessible · images lazy-loaded with alt text · matches `plan.md` section specs.
