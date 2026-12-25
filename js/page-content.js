// page-content.js – loads console-managed text on the simple pages: /services/*, /terms and /privacy.
// Without a database (js/config.js SUPABASE_URL empty) or when it is unreachable, the page keeps its built-in text.
import { fetchSettings, LIVE } from './site-data.js';
import { startAnalytics } from './analytics.js';
import { applyPage, readCache, writeCache } from './site-content.js';

const root = document.documentElement;
const body = document.body;
const generic = body.dataset.service === ''; // /services/details?s=<key>: the page for categories made in the console
if (generic) body.dataset.service = new URLSearchParams(location.search).get('s') || '-';
const id = generic ? `services/${body.dataset.service}` : body.dataset.page;

const fresh = LIVE ? await fetchSettings(['content', 'services', 'pages'], 2500) : null;
if (fresh) writeCache(fresh);
const data = fresh || readCache();
if (data || generic) {
  if (applyPage(data, id)) { if (generic) document.querySelector('meta[name="robots"]')?.setAttribute('content', 'index, follow'); }
  else location.replace('/#services'); // this category is not on the website (any more)
}
else startAnalytics(); // nothing saved could be read: the ID from config.js
root.classList.remove('c-wait');
