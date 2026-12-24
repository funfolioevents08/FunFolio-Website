// Run: node tools/test-booking.mjs  – checks the WhatsApp message and link for several combinations.
import assert from 'node:assert/strict';
import { buildMessage, bookingLink, formatDate, MAX_MESSAGE } from '../js/booking-message.js';

const base = { name: 'Asha', services: ['caricature'], date: '2026-03-07', timing: '7 PM – 11 PM', venue: 'Grand Hall, MG Road, Pune', state: 'Maharashtra', guests: '', notes: '' };

// 1 · basics: date format, optional lines dropped, footer kept
let m = buildMessage(base);
assert.match(m, /\*Event date:\* 07 Mar 2026/);
assert.match(m, /\*Service\(s\):\* Live Caricature Art/);
assert.ok(!m.includes('Expected guests'), 'empty guests line omitted');
assert.ok(!m.includes('Notes:'), 'empty notes line omitted');
assert.ok(m.endsWith('Thank you!'));

// 2 · several services, all fields
m = buildMessage({ ...base, services: ['caricature', 'glitter', 'painting'], guests: '250', notes: 'Outdoor lawn' });
assert.match(m, /Live Caricature Art, Live Glitter and Gem Bar, Live Wedding Paintings/);
assert.match(m, /\*Expected guests:\* 250/);
assert.match(m, /\*Notes:\* Outdoor lawn/);

// 3 · Hindi, emoji and URL-hostile characters survive the round trip through the link
const nasty = { ...base, name: 'आशा शर्मा 🎉', venue: 'A&B Hall #5, 100% fun? yes=ok +91\nSecond line', notes: 'Say "hi" & <wave>' };
const link = bookingLink(nasty);
assert.ok(link.startsWith('https://wa.me/918860136503?text='));
const decoded = decodeURIComponent(link.split('?text=')[1]);
assert.equal(decoded, buildMessage(nasty));
assert.match(decoded, /आशा शर्मा 🎉/);
assert.match(decoded, /A&B Hall #5, 100% fun\? yes=ok \+91\nSecond line/);
assert.ok(!link.includes(' ') && !link.includes('\n'), 'link has no raw spaces/newlines');

// 4 · length cap
const long = buildMessage({ ...base, notes: 'x'.repeat(5000) });
assert.ok(long.length <= MAX_MESSAGE, `capped (${long.length})`);
assert.match(long, /…/);
assert.ok(buildMessage({ ...base, venue: 'v'.repeat(3000), notes: 'n'.repeat(3000) }).length <= MAX_MESSAGE);

// 5 · dates
assert.equal(formatDate('2026-12-01'), '01 Dec 2026');
assert.equal(formatDate(''), '');

console.log('booking message: all checks passed');
assert.match(buildMessage({ ...base, notes: 'cost $& $1 $$' }), /\*Notes:\* cost \$& \$1 \$\$/);
console.log('special replacement patterns ok');
