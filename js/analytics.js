// analytics.js – Google Analytics 4. Started once the console's settings are known (js/site-content.js, page-content.js).
// The ID saved in the admin console (Website → Contact & social) wins; an empty one switches analytics off.
// Never saved there: GA_MEASUREMENT_ID from config.js is used. Not used on /admin, /artist or /review.
// Never send names, phone numbers, venues or message text: Google forbids it and privacy.html promises it.
import { GA_MEASUREMENT_ID } from './config.js';

export const GA_ID = /^G-[A-Z0-9]{6,14}$/;
let on = false;

/** Safe to call more than once: only the first valid ID counts. */
export function startAnalytics(saved) {
  const id = String(saved ?? GA_MEASUREMENT_ID).trim().toUpperCase();
  if (on || !GA_ID.test(id)) return false;
  on = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id);
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);

  // Which contact buttons work. The booking form sends generate_lead itself (js/booking.js).
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href]');
    if (!a) return;
    if (a.href.startsWith('https://wa.me/')) window.gtag('event', 'whatsapp_click', { page_path: location.pathname });
    else if (a.href.startsWith('tel:')) window.gtag('event', 'call_click', { page_path: location.pathname });
  });
  return true;
}
