// analytics.js – loads Google Analytics 4 only when GA_MEASUREMENT_ID is set in config.js.
// With the ID empty (the default) this file does nothing and no third-party script is requested.
import { GA_MEASUREMENT_ID } from './config.js';

const id = String(GA_MEASUREMENT_ID || '').trim();
if (/^G-[A-Z0-9]+$/.test(id)) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', id);
  const s = document.createElement('script');
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
}
