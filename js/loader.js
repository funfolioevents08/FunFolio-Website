// loader.js – hand-off to the intro animation (plan §6).
//
// The intro itself (outline draw → logo fill → eyes pop + blink → lift + "Funfolio" letters → squash/stretch exit) is the inline script in index.html,
// so it starts from the first paint and does not wait for this bundle. This module only:
//   · holds the heavy boot until the outline draw has finished (the draw runs on the main thread), and
//   · calls onReveal() when the loader starts lifting away, so the hero entrance can play underneath it.
// Events from the inline script: "ff:drawn", "ff:revealed" (also mirrored as window.__ffDrawn / __ffRevealed).

/** Run `fn` once the outline draw is done (immediately when the intro is skipped or already seen). */
export function afterIntroDraw(fn) {
  if (window.__ffDrawn) fn();
  else window.addEventListener('ff:drawn', fn, { once: true });
}

export function runLoader(_app, { onReveal }) {
  if (window.__ffRevealed) onReveal();
  else window.addEventListener('ff:revealed', onReveal, { once: true });
}
