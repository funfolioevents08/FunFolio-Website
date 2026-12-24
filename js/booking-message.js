// booking-message.js – pure functions that turn form values into the WhatsApp message and link.
// No DOM here, so it can be unit-tested with plain Node (see tools/test-booking.mjs).

import { BOOKING_TEMPLATE, waLink } from './config.js';

export const SERVICE_LABELS = {
  caricature: 'Live Caricature Art',
  doodle: 'Live Doodle Art',
  copperplate: 'Copper Plate Calligraphy',
  calligraphy: 'Live Calligraphy',
  glitter: 'Live Glitter and Gem Bar',
  painting: 'Live Wedding Paintings',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MAX_MESSAGE = 1500;

/** "2026-03-07" → "07 Mar 2026". Anything unparseable is returned as typed. */
export function formatDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return iso || '';
  return `${m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}`;
}

const clean = (s) => String(s ?? '').replace(/\r\n?/g, '\n').trim();

/** Fill the template. Lines whose value is empty are dropped. Total length is capped at MAX_MESSAGE. */
export function buildMessage(v) {
  const services = (v.services || []).map((id) => SERVICE_LABELS[id] || id).join(', ');
  const fields = {
    name: clean(v.name), services, date: formatDate(clean(v.date)), timing: clean(v.timing),
    venue: clean(v.venue), maps: clean(v.maps), state: clean(v.state), guests: clean(v.guests), notes: clean(v.notes),
  };
  const render = (f) => BOOKING_TEMPLATE.split('\n').map((line) => {
    const hit = /\{(\w+)\}/.exec(line);
    if (!hit) return line;
    const val = f[hit[1]];
    return val ? line.replace(hit[0], () => val) : null;     // drop lines with no value
  }).filter((l) => l !== null).join('\n').replace(/\n{3,}/g, '\n\n');

  let msg = render(fields);
  // Over the cap: trim the two free-text fields (notes first, then venue) until it fits.
  for (const key of ['notes', 'venue']) {
    if (msg.length <= MAX_MESSAGE) break;
    const over = msg.length - MAX_MESSAGE;
    const keep = Math.max(0, fields[key].length - over - 1);
    fields[key] = keep ? `${[...fields[key]].slice(0, keep).join('')}…` : '';
    msg = render(fields);
  }
  return msg;
}

export const bookingLink = (v) => waLink(buildMessage(v));
