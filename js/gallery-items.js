// gallery-items.js – turns gallery-data.js entries into renderable items (real photos or clearly marked placeholders).
// Shared by the services prints, the washing-line gallery and the lightbox.

const TONES = ['#C1FF72', '#FF8FC7', '#EDE6FF', '#FFD84D', '#FFB7A8', '#D9CCFF'];
export const RATIOS = ['4 / 5', '1 / 1', '3 / 4', '5 / 4', '4 / 5', '1 / 1', '5 / 6'];
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** A stand-in tile; disappears as soon as real photos are listed in gallery-data.js. */
export function placeholderHTML(cat, i) {
  return `<span class="ph" style="--tone:${TONES[i % TONES.length]}">
    <svg class="ph__icon" viewBox="0 0 120 120" aria-hidden="true"><use href="#${cat.icon}"/></svg>
    <span class="ph__tag">TODO photo</span>
    <span class="ph__text">${esc(cat.label)} photo ${i + 1} goes here</span>
  </span>`;
}

/** Items for one category: real photos if any, else placeholders. `isPlaceholder` is true for stand-ins. */
export function itemsFor(cat) {
  if (cat.photos.length) {
    return cat.photos.map((p, i) => ({ ...p, alt: p.alt || `${cat.label} at a live event, photo ${i + 1}`, ratio: p.w && p.h ? `${p.w} / ${p.h}` : RATIOS[i % RATIOS.length] }));
  }
  return Array.from({ length: cat.placeholders }, (_, i) => ({
    isPlaceholder: true,
    alt: `Placeholder for a ${cat.label} photo (${i + 1} of ${cat.placeholders})`,
    placeholder: placeholderHTML(cat, i),
    ratio: RATIOS[i % RATIOS.length],
  }));
}

/** Inner HTML for a photo, placeholder or video poster. `lazy` adds loading=lazy to <img>.
 *  `alt` writes the real alt text (only one copy of a doubled image gets it, so screen readers and Google Images see it once). */
export function mediaHTML(it, { lazy = true, alt = false } = {}) {
  if (it.isPlaceholder) return it.placeholder;
  const pos = `object-position:${it.fx ?? 50}% ${it.fy ?? 40}%`;
  const img = `<img src="${esc(it.thumb || it.src || it.poster || '')}" alt="${alt ? esc(it.alt || '') : ''}" width="${it.w || 800}" height="${it.h || 1000}" ${lazy ? 'loading="lazy"' : ''} decoding="async" style="${pos}" draggable="false">`;
  if (!it.video) return img;
  return `<video muted loop playsinline preload="none" poster="${esc(it.poster || it.thumb || '')}" data-webm="${esc(it.video.webm || '')}" data-mp4="${esc(it.video.mp4 || '')}" style="${pos}"></video>`;
}
