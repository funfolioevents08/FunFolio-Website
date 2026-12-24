// faq.js – accordion. Height animates via the CSS grid-rows trick (0fr → 1fr); buttons are native, so
// Enter/Space and focus work for free. Arrow keys / Home / End move between questions.

export function initFaq() {
  const list = document.querySelector('[data-faq]');
  if (!list) return;
  const btns = [...list.querySelectorAll('.faq__btn')];
  list.addEventListener('click', (e) => {
    const b = e.target.closest('.faq__btn');
    if (!b) return;
    const open = b.getAttribute('aria-expanded') === 'true';
    b.setAttribute('aria-expanded', String(!open));
    b.closest('.faq__item').classList.toggle('is-open', !open);
  });
  list.addEventListener('keydown', (e) => {
    const i = btns.indexOf(document.activeElement);
    if (i < 0) return;
    const n = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: btns.length - 1 }[e.key];
    if (n === undefined) return;
    e.preventDefault(); btns[(n + btns.length) % btns.length].focus();
  });
}
