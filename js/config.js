// Funfolio Events – business constants.
// Everything else on the site reads from here. The WhatsApp number, greeting and booking message below are the
// starting values: the admin console (Website → Contact & social) can change them without touching this file.

export let WHATSAPP_NUMBER = '918860136503'; // country code + number, no "+" or spaces
export let WHATSAPP_DISPLAY = '+91 88601 36503';

// Short greeting used by the floating "Chat on WhatsApp" button and footer link.
export let WHATSAPP_GREETING = "Hi Funfolio team! 👋 I'd like to know more about your live art stalls.";

// Booking message template (used by the booking form in Phase 3).
// {placeholders} are filled in; lines whose value is empty are left out.
export let BOOKING_TEMPLATE = [
  "Hi Funfolio team! 👋 I'd like to enquire about booking.",
  '',
  '*Name:* {name}',
  '*Service(s):* {services}',
  '*Event date:* {date}',
  '*Timing:* {timing}',
  '*Venue:* {venue}',
  '*Map link:* {maps}',
  '*State:* {state}',
  '*Expected guests:* {guests}',
  '*Notes:* {notes}',
  '',
  'Please share availability and a quote. Thank you!',
].join('\n');

// Social links. TODO: client has not supplied these yet. Leave as '' until confirmed.
// Empty values render as "coming soon" in the footer instead of a broken link.
export const SOCIAL = {
  instagram: '', // TODO: e.g. 'https://instagram.com/<handle>'
  facebook: '',  // TODO: full Facebook page URL
  email: '',     // TODO: e.g. 'hello@<domain>'
};

// Admin console backend (Supabase). Leave both '' and the site runs exactly as a static site:
// content comes from this file and gallery-data.js, and enquiries go to WhatsApp only.
// When filled (same values as admin/js/config.js, see SETUP-ADMIN.md), the site also:
//   • shows photos, clients, testimonials and social links managed in /admin
//   • saves each booking-form enquiry so it appears in the admin "Enquiries" list.
// The anon key is meant to be public; the database rules (supabase/schema.sql) limit what it can do.
export const SUPABASE_URL = 'https://sqccdyoptqvxwvvmpgqh.supabase.co';      // e.g. 'https://abcdefgh.supabase.co'
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxY2NkeW9wdHF2eHd2dm1wZ3FoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxMTk3NjQsImV4cCI6MjExMzY5NTc2NH0.phXG8_q3rpluCR1kY_ujSeqdKWGZCNQkk9EXRnDAHRA'; // Project settings → API → anon public key

// Google Analytics 4. Leave '' and NO analytics script loads (the default).
// To switch on: paste your Measurement ID (looks like 'G-XXXXXXXXXX'), then update privacy.html
// ("What we do not do" section) to say the site uses Google Analytics. Steps: docs/SEO-Guide.pdf.
export const GA_MEASUREMENT_ID = '';

/** 918860136503 → "+91 88601 36503". Other countries: "+" and the digits. */
export const displayNumber = (d) => (/^91\d{10}$/.test(d) ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : `+${d}`);

/** Values saved in the admin console replace the ones above (js/site-content.js calls this before the page starts). */
export function setContact({ number, greeting, template } = {}) {
  if (/^\d{11,15}$/.test(number || '')) { WHATSAPP_NUMBER = number; WHATSAPP_DISPLAY = displayNumber(number); }
  if (typeof greeting === 'string' && greeting.trim()) WHATSAPP_GREETING = greeting.trim();
  if (typeof template === 'string' && template.includes('{name}')) BOOKING_TEMPLATE = template;
}

/** Build a wa.me link with an optional pre-filled message. */
export function waLink(text = '') {
  const base = `https://wa.me/${WHATSAPP_NUMBER}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

// Testimonials. TODO: client has not supplied any real quotes yet, so this is empty and the whole
// testimonials section stays hidden (data-live="false"). Never add invented quotes here.
// Shape: { quote: '...', name: 'First name or company', event: 'Wedding, Jaipur' }
export const TESTIMONIALS = [];
