// perf.js – one place that decides how much motion this device can afford.
//   html.is-touch  → coarse pointer: native scrolling, lighter effects
//   html.perf-low  → weak device (≤4 cores or ≤4 GB) OR measured FPS < 45: the heaviest effects switch off
// Nothing here reads layout; the FPS probe only counts requestAnimationFrame callbacks.

const root = document.documentElement;
export const isTouch = matchMedia('(pointer: coarse)').matches;
export const isFinePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

const weak = (navigator.hardwareConcurrency || 8) <= 4 && (navigator.deviceMemory || 8) <= 2; // genuinely weak only; normal phones get the full experience
root.classList.toggle('is-touch', isTouch);
if (weak) root.classList.add('perf-low');

/** True once the device has been judged low-power (static spec or measured). */
export const isLowPower = () => root.classList.contains('perf-low');

/** Watch FPS for ~1 s after the intro; if it is under ~45 the page drops to the low tier for good. */
export function probeFps() {
  if (isLowPower()) return;
  let frames = 0, start = 0, tries = 0;
  const step = (now) => {
    if (document.hidden) { start = 0; frames = 0; return requestAnimationFrame(step); }
    if (!start) start = now;
    frames++;
    if (now - start >= 1000) {
      const fps = (frames * 1000) / (now - start);
      if (fps < 45 && ++tries >= 2) return root.classList.add('perf-low');
      if (fps >= 45) return; // fine
      start = 0; frames = 0; // one more second before judging
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
