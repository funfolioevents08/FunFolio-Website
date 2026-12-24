// state-picker.js – type-ahead for the booking form's State field (replaces the huge <select> menu).
// Data structure: a TRIE keyed on lowercase letters. Every state is inserted once per word
// ("Uttar Pradesh" under "uttar pradesh" AND "pradesh"), so typing any word of a name finds it.
// Each node keeps the ids of the states beneath it, so a lookup is: walk the typed letters, read the list.

export const STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
  'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi',
  'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
];

const norm = (s) => s.toLowerCase().replace(/\s+/g, ' ').trim();

class Trie {
  constructor() { this.root = { kids: new Map(), ids: [] }; }
  insert(text, id) {
    let n = this.root;
    for (const ch of text) {
      if (!n.kids.has(ch)) n.kids.set(ch, { kids: new Map(), ids: [] });
      n = n.kids.get(ch);
      if (n.ids[n.ids.length - 1] !== id) n.ids.push(id); // ids arrive in order, so this dedupes
    }
  }
  find(prefix) {
    let n = this.root;
    for (const ch of prefix) { n = n.kids.get(ch); if (!n) return []; }
    return n.ids;
  }
}

const trie = new Trie();
STATES.forEach((name, id) => {
  const words = norm(name).split(' ');
  // whole name first, then each later word onward (skip tiny joiners like "and")
  trie.insert(words.join(' '), id);
  for (let i = 1; i < words.length; i++) if (words[i].length > 2) trie.insert(words.slice(i).join(' '), id);
});

/** Canonical spelling for a typed value, or '' if it is not exactly a state. */
export function canonicalState(value) {
  const q = norm(value || '');
  return STATES.find((s) => norm(s) === q) || '';
}

export function suggest(query, limit = 5) {
  const q = norm(query);
  if (!q) return [];
  const ids = trie.find(q);
  // names that START with the text rank above ones matched on a later word
  return ids
    .map((id) => STATES[id])
    .sort((a, b) => (norm(b).startsWith(q) - norm(a).startsWith(q)))
    .slice(0, limit);
}

export function initStatePicker(form) {
  const input = form?.elements?.state;
  const list = form?.querySelector('#state-list');
  if (!input || !list) return;
  let items = [];
  let active = -1;

  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; };
  const setActive = (i) => {
    active = i;
    [...list.children].forEach((li, k) => li.classList.toggle('is-active', k === i));
    if (i >= 0) input.setAttribute('aria-activedescendant', `state-opt-${i}`); else input.removeAttribute('aria-activedescendant');
  };
  const choose = (name) => {
    input.value = name;
    close();
    input.dispatchEvent(new Event('input', { bubbles: true })); // keeps the live WhatsApp preview + error clearing in sync
  };

  function render() {
    const q = input.value;
    items = suggest(q);
    list.textContent = '';
    if (!norm(q)) { close(); return; }
    if (!items.length) {
      const li = document.createElement('li');
      li.className = 'combo__empty';
      li.textContent = 'No matching state';
      list.append(li);
    }
    items.forEach((name, i) => {
      const li = document.createElement('li');
      li.id = `state-opt-${i}`;
      li.setAttribute('role', 'option');
      li.className = 'combo__opt';
      const at = norm(name).indexOf(norm(q));
      if (at >= 0) {
        li.append(name.slice(0, at), Object.assign(document.createElement('b'), { textContent: name.slice(at, at + norm(q).length) }), name.slice(at + norm(q).length));
      } else li.textContent = name;
      li.addEventListener('pointerdown', (e) => { e.preventDefault(); choose(name); }); // pointerdown: fires before the input's blur
      list.append(li);
    });
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    setActive(items.length ? 0 : -1);
  }

  input.addEventListener('input', render);
  input.addEventListener('keydown', (e) => {
    if (list.hidden && e.key === 'ArrowDown') { render(); return; }
    if (list.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((active + 1) % items.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((active - 1 + items.length) % items.length); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(items[active]); }
    else if (e.key === 'Escape') { e.stopPropagation(); close(); }
  });
  input.addEventListener('blur', () => {
    close();
    const c = canonicalState(input.value);
    if (c && c !== input.value) input.value = c; // "tamil nadu" -> "Tamil Nadu"
  });
}
