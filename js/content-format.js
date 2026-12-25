// content-format.js – the small text format used by the admin's website editor. Pure functions, no page access.
//
//   **words**            bold / highlighted
//   [text](https://…)    link (https, mailto, tel, or a page of this site such as /terms)
//   {count}              the number of categories on the website, as a word ("Six")
//   Page text also has:  "## " heading, "- " bullet, empty line = new paragraph
//
// Everything is escaped first, so text typed in the console can never add its own HTML or scripts.
//
// How an element says which format it uses: data-c-mode="…" (index.html, services/*.html, terms, privacy)
//   (none) plain · rich bold, links, line breaks · title hero lines with accent words · story founder story
//   list one <li> per line · blocks page text · with data-c-attr="placeholder|content" the text goes in that attribute

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NUMBERS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
export const countWord = (n) => NUMBERS[n] ?? String(n);
export const safeHref = (u) => (/^(https:\/\/|\/(?![/\\])|#|mailto:|tel:)/i.test(String(u).trim()) ? String(u).trim() : '');

const count = (html, n) => html.replace(/\{count\}/g, () => `<span data-count>${countWord(n)}</span>`);
/** Bold and links. `bold(text, i)` wraps the i-th bold run. */
function inline(text, n, bold = (t) => `<b>${t}</b>`) {
  let i = 0;
  return count(esc(text), n)
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (all, label, url) => (safeHref(url) ? `<a href="${url.trim()}">${label}</a>` : label))
    .replace(/\*\*([^*\n]+)\*\*/g, (all, t) => bold(t, i++));
}
const lines = (t) => String(t).replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).filter(Boolean);

function blocks(text, n) {
  const out = [];
  let para = [], items = [];
  const flush = () => {
    if (para.length) out.push(`<p>${para.join('<br>')}</p>`);
    if (items.length) out.push(`<ul>${items.map((t) => `<li>${t}</li>`).join('')}</ul>`);
    para = []; items = [];
  };
  for (const raw of String(text).replace(/\r\n?/g, '\n').split('\n')) {
    const l = raw.trim();
    if (!l) flush();
    else if (/^#{2,3}\s/.test(l)) { flush(); const h = l.startsWith('###') ? 'h3' : 'h2'; out.push(`<${h}>${inline(l.replace(/^#+\s+/, ''), n)}</${h}>`); }
    else if (/^[-•]\s/.test(l)) { if (para.length) flush(); items.push(inline(l.slice(2), n)); }
    else { if (items.length) flush(); para.push(inline(l, n)); }
  }
  flush();
  return out.join('\n');
}

/** Text from the console → HTML for an element of this mode. */
export function toHTML(text, mode = '', n = 6) {
  switch (mode) {
    case 'rich': return inline(text, n).replace(/\r?\n/g, '<br>');
    case 'title': return lines(text).map((l) => `<span class="hero__line"><span class="hero__line-inner">${inline(l, n, (t) => `<span class="accent">${t}</span>`)}</span></span>`).join('\n');
    // the 1st highlighted word pops the first founder tags, the 2nd pops the last one (js/reveal.js)
    case 'story': return inline(text, n, (t, i) => (i < 2 ? `<b data-pop="${i ? 'smile' : 'artist'}">${t}</b>` : `<b>${t}</b>`)).replace(/\r?\n+/g, ' ');
    case 'list': return lines(text).map((l) => `<li>${inline(l, n)}</li>`).join('\n');
    case 'blocks': return blocks(text, n);
    default: return count(esc(text), n);
  }
}

/** The reverse: read an element of the published page as editable text (the console shows it as the starting point). */
export function toText(el, mode = '') {
  if (el.dataset.cAttr) return el.getAttribute(el.dataset.cAttr) || '';
  const tidy = (s) => s.replace(/[ \t\n]+/g, ' ');
  const walk = (node) => [...node.childNodes].map((c) => {
    if (c.nodeType === 3) return tidy(c.data);
    if (c.nodeType !== 1) return '';
    if (c.dataset.count !== undefined) return '{count}';
    const t = walk(c);
    if (c.tagName === 'BR') return '\n';
    if (['B', 'STRONG'].includes(c.tagName) || c.classList.contains('accent')) return `**${t.trim()}**`;
    if (c.tagName === 'A') return `[${t.trim()}](${c.getAttribute('href')})`;
    return t;
  }).join('');
  const clean = (s) => s.replace(/ *\n */g, '\n').trim();
  if (mode === 'title') return [...el.querySelectorAll('.hero__line')].map((l) => clean(walk(l))).join('\n');
  if (mode === 'list') return [...el.children].map((l) => clean(walk(l))).join('\n');
  if (mode === 'blocks') {
    return [...el.children].map((c) => {
      if (/^H[23]$/.test(c.tagName)) return `${c.tagName === 'H2' ? '##' : '###'} ${clean(walk(c))}`;
      if (/^[UO]L$/.test(c.tagName)) return [...c.children].map((l) => `- ${clean(walk(l))}`).join('\n');
      return clean(walk(c));
    }).filter(Boolean).join('\n\n');
  }
  return clean(walk(el));
}
