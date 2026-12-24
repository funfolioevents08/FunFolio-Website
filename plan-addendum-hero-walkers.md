# Addendum: hero walkers (two people + cats carrying cards)

> Read after `plan.md` and `plan-addendum-scroll-doodles.md`. This defines the hero illustration. It replaces any earlier "characters along the bottom of the hero" description.

## Concept
Along the bottom of the hero, **two people and two cats walk in a line**. Each person carries a large card/board in front of them. As the visitor scrolls, the group keeps walking across the screen. It should feel like a little parade that arrives at the event.

The concept (people and cats walking with cards) is shared with other sites. **The artwork must be completely original to Funfolio.** Do not copy, trace or closely imitate any existing studio's characters, poses, clothing, faces, cat designs or compositions. If it could be mistaken for someone else's illustration, redesign it.

## Characters (original designs)
1. **Walker 1: "The Caricaturist".** Holds a board showing a funny exaggerated caricature face (big head, tiny body, huge smile). Wears a beret or messy hair, an apron with a pencil in the pocket.
2. **Walker 2: "The Calligrapher".** Holds a board with a calligraphy line, e.g. "Your name here" written in an elegant script. Long scarf or flowing sleeves, a pen tucked behind the ear.
3. **Cat A:** a cat walking ahead with a tiny paintbrush tail-up or a palette on its back.
4. **Cat B:** a sleepy-looking cat trailing behind, with a sparkly glitter dot trail.
- Optional 5th: the Funfolio blob mascot (the logo) rolling or bouncing along at the front.
- Cards can carry small text, but not the reference's text. Use Funfolio themes only.
- Keep poses inclusive and friendly. Mix skin tones, hair and outfit styles. No stereotypes.

## Art style (based on Vanshika's own caricatures)
Match the look of her live work: **a confident black brush-pen line with varied thickness (thick on one side of a shape, thin on the other), expressive faces, and colour added only in a few loose places.**
- **Line:** black ink (`--ink`, near-black), tapered strokes, thicker on the underside/shadow edge, thinner on top. Slightly imperfect, never perfectly smooth. Use variable-width paths (filled shapes shaped like brush strokes), not a uniform stroke.
- **Proportions:** big head, small body, exaggerated smile and eyebrows, big glasses or hair as a signature feature, tiny hands and feet. Funny, warm, never mocking.
- **Colour:** mostly white paper with **selective, loose fills**: a warm yellow/lime (close to `--lime`), a coral red and a soft pink for details like clothing, hearts and props. Fills should be slightly offset from the outline, like real marker or watercolour, with a soft edge or subtle grain. Add brand `--purple` for one or two accents so it still feels like Funfolio.
- **Extras seen in her work and worth reusing:** small floating hearts, little motion lines and "wiggle" marks around moving things, a tiny sun doodle in a corner, a funny prop concept (e.g. people riding a plane or rocket).
- Skin tones: warm, varied and respectful. Draw characters, not portraits of real clients.
- Height: people ≈ 38–45vh on desktop, ≈ 28vh on mobile, so they are large like in a poster.

## Animation
- **Walk cycle:** each character is built from separate SVG groups (head, torso, two arms, two legs, card, tail). Loop a 0.8 s walk: legs swing ±18°, body bobs 6px, card tilts ±2°, cats' tails sway.
- **Scroll behaviour:** as the visitor scrolls the hero, the group translates left → right (or off-screen) at different speeds per character (parallax). Stop the walk cycle when the group is off-screen or scrolled past (pause to save CPU).
- **Entry:** after the loader, they walk in from the left edge over ~2.5 s, then keep a gentle idle walk in place until the user scrolls.
- **Interaction (desktop):** hovering a card makes it flip or wiggle; hovering a cat makes it look up.
- The scroll-drawn purple line passes behind them and one of the cats can follow the tip of the line.
- `prefers-reduced-motion`: static pose, no walking.

## How to make the artwork (pick one, in this order of quality)
1. **Hand-drawn by Vanshika (best, and on brand).** She is an artist. Sketch the 4 characters on paper or tablet, scan them, and vectorise to SVG, then split limbs into layers. Claude can rig and animate whatever she supplies.
2. **Commission a freelance illustrator** (Behance, Instagram, Fiverr). Ask for layered SVG or Illustrator/Figma files with separate head, arms, legs, card and tail, so they can be animated. Give them this file and the brand colours.
3. **Claude draws first-draft SVG characters.** Fast and fully original, but simpler than professional illustration. Use as placeholders or a starting point to refine.

**Handoff requirement for options 1 and 2:** each character as separate named layers (`head`, `torso`, `arm-front`, `arm-back`, `leg-front`, `leg-back`, `card`, `tail`), flat colours, no gradients, exported as optimised SVG.

## Done when
- Four original characters walk smoothly in the hero at 60fps, enter after the loader, and move with scroll.
- Cards have Funfolio-specific content.
- Looks good at 1440, 768 and 390px with no overlap of the headline's readability.
- Nothing resembles another studio's artwork.

## Prompt to paste into VS Code Claude
> Read `plan-addendum-hero-walkers.md`. Draw a first-draft set of four original SVG characters (caricaturist, calligrapher, two cats) with separate limb layers, and animate the walk cycle and scroll parallax in the hero as specified. Show me the static character sheet first for approval before animating. Keep all artwork original.
