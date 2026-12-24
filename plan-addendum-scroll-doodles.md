# Addendum: the scroll-driven doodle line (Phase 1.5)

> Read after `plan.md`. This **overrides** plan.md §7.2 (hero doodles) and §7.5 (the "optional" scroll line). The scroll doodle system is NOT optional. It is the signature feature of the site. Build it now as **Phase 1.5**, before Phase 2.

## Why this exists
Phase 1 used small static doodles (stars, one squiggle, sticker). The reference site feels alive because a single big, thick, hand-drawn line runs through the whole page and **draws itself as the visitor scrolls**, with illustrated characters and icons sitting on or beside it. We want the same *behaviour*, with 100% original Funfolio artwork.

## 1. One continuous line for the whole page
- One SVG overlay, `position: absolute; inset: 0; width: 100%; height: <document height>; pointer-events: none; z-index` below text, above backgrounds. It spans from the hero to the footer.
- The path is a long, loopy, hand-drawn-looking curve (smooth cubic Béziers with a few big loop-the-loops, like a ribbon). Colour `--purple`. Stroke width **thick, 14–18px desktop, 8–10px mobile**, `stroke-linecap: round`, `vector-effect: non-scaling-stroke`.
- **Two layers:** a pale "ghost" path underneath (`--purple-tint`, same shape, always fully visible, shows the route ahead) and the bold path on top that **draws progressively with scroll**.
- Drive the bold path with GSAP ScrollTrigger scrubbing `stroke-dashoffset` (or `drawSVG` equivalent) from the top of the hero to the bottom of the page: `scrub: 0.6` so it feels smooth, not locked.
- A small **lead dot/mascot** sits at the tip of the drawn line and moves with it (use `getPointAtLength`).
- The path is **generated from anchor elements**, not hard-coded to pixel positions: place invisible anchors (`data-path-anchor`) at hero left, hero right, marquee, founder, each of the six service cards, gallery, booking and footer. Build the path through those anchors with Catmull-Rom → Bézier smoothing plus loop flourishes between sections. **Rebuild the path on resize and after images load** (debounced), and keep the draw progress on the same ratio.
- Mobile: simpler path (fewer loops, hugging one side), same draw-on-scroll.

## 2. Hero (replace Phase 1 version)
- Enormous looping line enters from the left and right edges and curls around the headline (large, 40–60% of viewport height, partly cropped by the viewport edge).
- **Original illustrated characters** walk/pose along the bottom of the hero: a caricature artist with a big pencil, a calligrapher with a long pen, a glitter-and-gem artist with a sparkling brush, a painter with an easel, and the Funfolio blob mascot (use the logo). Style: bold black or ink outline, flat purple / lime / pink fills, slightly wobbly hand-drawn line, a small paper-texture grain. Make them as clean SVG groups with separate limbs so they can animate.
- On scroll, characters **parallax and walk off** at different speeds (translateX plus a gentle bob). They must not simply sit there.
- Headline tags keep floating, but increase scale and overlap the headline slightly like stickers.
- Remove the current small star / squiggle clutter. Fewer, bigger, bolder shapes.

## 3. Marquee band
- Keep, but make it **curve** (slight arc, not only a tilt) and let the band pass *over* the line (line goes under it, then re-emerges).
- Scroll velocity makes the marquee speed up and lean a few degrees (`skewX` / rotation from `ScrollTrigger` velocity).

## 4. Services (replaces "coming in Phase 2" placeholder, build now with the line)
- The bold line winds down the section like a road. **Each of the six services sits on a loop or bend** of the line: big uppercase service name, an original **icon sticker** (SVG: pencil + face, doodle star, copper-plate nib, brush pen, glitter jar, paint palette), and a small speech-bubble card with the description, slightly rotated.
- As the drawing tip reaches each service, that service **pops in** (scale from 0.8, rotate −4°→0, stagger the bubble 0.15s after the title) and the icon does a tiny wiggle.
- "Book this" button inside each bubble (pre-selects service in the form, per plan §7.10).
- Between services, characters or doodles peek in from the edges (hand waving, glitter falling, a pencil drawing a line segment).

## 5. Scroll storytelling touches (use sparingly, 60fps)
- Founder section: the line loops around the founder photo mask like a frame.
- Words reveal as you scroll (already built, keep).
- Section headings rise from a mask on enter.
- Cursor (desktop only): a small purple dot that grows over links. Optional, skip if time is short.
- Footer: the line ends by "plugging into" the giant Funfolio wordmark, then the mascot blinks and waves.

## 6. Technical rules
- GSAP + ScrollTrigger + Lenis only (no new libs). If you want MorphSVG/DrawSVG, note they are now free in GSAP 3.13+; otherwise implement with dash arrays.
- Only animate `transform`, `opacity`, `stroke-dashoffset`. No per-frame layout reads: cache path length and anchor positions, recompute only on resize.
- `prefers-reduced-motion`: render the line fully drawn, no parallax, no walking.
- Keep each character SVG under ~15 KB. Inline SVG (so it can be animated) and reuse via `<symbol>` / `<use>` where possible.
- All artwork original. Do not trace or imitate any other studio's characters, cats, people, icons or compositions. Only the *behaviour* (a line that draws on scroll, things popping on the line) is borrowed, not the artwork.

## 7. Done when (Phase 1.5)
- A bold purple line visibly **draws itself continuously** from the hero to the footer as you scroll, with the ghost route visible ahead.
- Hero has large original illustrated characters that react to scroll.
- Six services sit on the line and pop in as it reaches them.
- No jank at 1440 and 390 px widths, no horizontal scroll bar, no console errors, path rebuilds correctly on resize.
- Then stop and show me before starting Phase 2 (galleries).

## Prompt to paste into VS Code Claude
> Read `plan.md`, `CLAUDE.md` and `plan-addendum-scroll-doodles.md`. Phase 1 is done but the page lacks the scroll-driven doodle system. Implement **Phase 1.5** exactly as the addendum says, replacing the static hero doodles and the Services placeholder. Draw all characters and icons as original SVG. Start by showing me a rough plan of the path anchors and the six service icons for approval, then build.
