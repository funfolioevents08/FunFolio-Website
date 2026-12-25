// content-schema.js – which website texts the console can edit, in page order, with their labels.
// The wording itself is read from the published page (elements with data-c="key"), so it is written down only once.
// Field: [key, label, options]. Options: long (big box), max, hint, optional (may be empty: hides it on the website).
// tests/content.test.mjs checks that this list and the HTML files match.

const BOLD = 'Put **two stars** around words to highlight them.';
const o = (extra = {}) => ({ optional: true, ...extra });

export const HOME_SECTIONS = [
  { id: 'hero', title: 'Top of the page', fields: [
    ['hero.title', 'Main headline', { long: true, max: 120, hint: 'One line of the headline per row (3 looks best). Put **two stars** around the purple words.' }],
    ['hero.sub', 'Line under the headline', { long: true, max: 300 }],
    ['hero.cta1', 'Purple button', { max: 40 }], ['hero.cta2', 'Second button', { max: 40 }],
    ['hero.tag1', 'Sticker 1', o({ max: 30 })], ['hero.tag2', 'Sticker 2', o({ max: 30 })], ['hero.tag3', 'Sticker 3', o({ max: 30 })],
    ['hero.tag4', 'Sticker 4 (computer only)', o({ max: 30 })], ['hero.tag5', 'Sticker 5 (computer only)', o({ max: 30 })],
    ['hero.sticker', 'Round spinning sticker', o({ long: true, max: 24, hint: 'Two short rows fit best.' })],
    ['hero.note', 'Small note pointing at “Book Now” (wide screens)', o({ max: 40 })],
  ] },
  { id: 'nav', title: 'Menu and buttons', fields: [
    ['nav.services', 'Menu: services', { max: 20 }], ['nav.gallery', 'Menu: gallery', { max: 20 }], ['nav.about', 'Menu: about', { max: 20 }], ['nav.faq', 'Menu: FAQ', { max: 20 }],
    ['nav.book', 'Book button in the menu', { max: 20 }], ['dock.book', 'Book button at the bottom of phones', { max: 30 }],
  ] },
  { id: 'marquee', title: 'Moving strip', hide: 'marquee', note: 'The strip lists your categories. Change them in the Categories tab.', fields: [] },
  { id: 'founder', title: 'Meet the founder', hide: 'founder', photo: true, fields: [
    ['founder.label', 'Small heading', o({ max: 40 })], ['founder.name', 'Name', { max: 60 }], ['founder.role', 'Role', o({ max: 60 })],
    ['founder.story', 'Story', { long: true, rows: 9, max: 2000, hint: `${BOLD} The first two highlighted words make the small tags pop up.` }],
    ['founder.tag1', 'Tag 1', o({ max: 24 })], ['founder.tag2', 'Tag 2', o({ max: 24 })], ['founder.tag3', 'Tag 3', o({ max: 24 })],
  ] },
  { id: 'services', title: 'Services heading', note: 'The categories themselves are in the Categories tab.', fields: [
    ['services.label', 'Small heading', o({ max: 40 })],
    ['services.title', 'Heading', { max: 80, hint: '{count} turns into the number of categories shown, as a word (“Six”).' }],
    ['services.book', 'Button on every category', { max: 30 }],
  ] },
  { id: 'gallery', title: 'Gallery', hide: 'gallery', note: 'Photos are in the Gallery photos tab.', fields: [
    ['gallery.label', 'Small heading', o({ max: 40 })], ['gallery.title', 'Heading', { max: 80 }],
    ['gallery.soon', 'Last card: title', { max: 40 }], ['gallery.soon_note', 'Last card: line', { max: 80 }], ['gallery.book', 'Button under an opened photo', { max: 30 }],
  ] },
  { id: 'clients', title: 'Clients', hide: 'clients', note: 'Client names are in the Clients tab. The section stays hidden while there are none.', fields: [
    ['clients.label', 'Small heading', o({ max: 40 })], ['clients.title', 'Heading', { max: 80 }],
  ] },
  { id: 'voices', title: 'Testimonials', hide: 'voices', note: 'The testimonials are in their own tab. The section stays hidden while there are none.', fields: [
    ['voices.label', 'Small heading', o({ max: 40 })], ['voices.title', 'Heading', { max: 80 }],
  ] },
  { id: 'how', title: 'How it works', hide: 'how', fields: [
    ['how.title', 'Heading', { max: 80 }],
    ['how.1.h', 'Step 1', { max: 50 }], ['how.1.p', 'Step 1 text', { long: true, max: 250 }],
    ['how.2.h', 'Step 2', { max: 50 }], ['how.2.p', 'Step 2 text', { long: true, max: 250 }],
    ['how.3.h', 'Step 3', { max: 50 }], ['how.3.p', 'Step 3 text', { long: true, max: 250 }],
    ['how.cta', 'Button', { max: 40 }],
  ] },
  { id: 'faq', title: 'FAQ heading', hide: 'faq', note: 'The questions are in the FAQ tab.', fields: [
    ['faq.label', 'Small heading', o({ max: 40 })], ['faq.title', 'Heading', { max: 80 }],
  ] },
  { id: 'book', title: 'Booking section', note: 'The form saves the enquiry for you and opens WhatsApp, but the visitor still has to tap Send there. Keep the wording true to that.', fields: [
    ['book.label', 'Small heading', o({ max: 40 })], ['book.title', 'Heading', { max: 80 }],
    ['book.lead', 'Introduction', { long: true, max: 400, hint: BOLD }], ['book.note', 'Note', o({ long: true, max: 400 })],
    ['book.alt', 'Line before the WhatsApp link', o({ max: 60 })], ['book.alt_link', 'WhatsApp link', { max: 40 }], ['book.preview', 'Title of the message preview', { max: 80 }],
  ] },
  { id: 'form', title: 'Booking form', fields: [
    ['form.name', 'Name', { max: 60 }], ['form.phone', 'Phone', { max: 60 }], ['form.phone_ph', 'Phone example', o({ max: 60 })],
    ['form.services', 'Services question', { max: 80 }], ['form.date', 'Date', { max: 60 }],
    ['form.timing', 'Timing', { max: 60 }], ['form.timing_ph', 'Timing example', o({ max: 60 })],
    ['form.venue', 'Venue', { max: 60 }], ['form.venue_ph', 'Venue example', o({ max: 80 })],
    ['form.maps', 'Maps link', { max: 60 }], ['form.maps_ph', 'Maps link example', o({ max: 80 })], ['form.maps_hint', 'Maps link help', o({ max: 160 })],
    ['form.state', 'State', { max: 60 }], ['form.state_ph', 'State example', o({ max: 60 })],
    ['form.guests', 'Guests', { max: 60 }], ['form.notes', 'Notes', { max: 60 }],
    ['form.submit', 'Send button', { max: 50 }], ['form.fine', 'Small print', { long: true, max: 400 }], ['form.privacy', 'Privacy link', { max: 60 }],
    ['form.thanks', 'After sending: title', { max: 60 }], ['form.thanks_text', 'After sending: text', { long: true, max: 250, hint: BOLD }], ['form.again', 'After sending: edit button', { max: 40 }],
  ] },
  { id: 'footer', title: 'Footer', note: 'Phone number, email and social links are in Contact & social.', fields: [
    ['footer.explore', 'Column 1', { max: 30 }], ['footer.services', 'Column 2', { max: 30 }], ['footer.hello', 'Column 3', { max: 30 }], ['footer.where', 'Column 4', { max: 30 }],
    ['footer.where_text', 'Column 4 text', { long: true, max: 250 }], ['footer.hand', 'Handwritten line', o({ max: 60 })],
    ['footer.copy', 'Copyright line', { max: 80 }], ['footer.top', 'Back to top link', { max: 30 }],
  ] },
  { id: 'seo', title: 'Google result', note: 'What Google shows for the home page. Google can take days to pick up a change. Link previews in WhatsApp and Facebook keep the original wording, because those apps read the page without running it.', fields: [
    ['seo.title', 'Title', { max: 70, hint: 'About 60 characters fit.' }], ['seo.desc', 'Description', { long: true, max: 200, hint: 'About 155 characters fit.' }],
  ] },
];

const PAGE_TEXT = 'Empty line = new paragraph. “## ” starts a heading, “- ” a bullet. **bold**, [link text](https://…).';
export const SERVICE_PAGE_FIELDS = [
  ['page.h1', 'Heading', { max: 90 }], ['page.lead', 'Introduction', { long: true, max: 300, hint: 'Starts as the category’s own sentence.' }],
  ['page.body_title', 'Heading above the text', { max: 80 }], ['page.body', 'Text', { long: true, rows: 9, max: 5000, hint: PAGE_TEXT }],
  ['page.events_title', 'Heading above the event list', { max: 60 }], ['page.events', 'Great for', { long: true, rows: 6, max: 500, hint: 'One per row.' }],
  ['page.how_note', 'Note under “How booking works”', { long: true, max: 400, optional: true }],
  ['page.title', 'Google title', { max: 70 }], ['page.desc', 'Google description', { long: true, max: 200 }],
];
/** /events/*: pages for searches about an occasion. Same list as EVENT_PAGES in tools/build-pages.py. */
export const EVENT_PAGES = [['weddings', 'Weddings'], ['birthdays', 'Birthdays'], ['corporate', 'Corporate events'], ['event-planners', 'Event planners']];
export const EVENT_PAGE_FIELDS = [
  ['page.h1', 'Heading', { max: 90 }], ['page.lead', 'Introduction', { long: true, max: 300 }],
  ['page.body', 'Text', { long: true, rows: 18, max: 10000, hint: PAGE_TEXT }],
  ['page.title', 'Google title', { max: 80 }], ['page.desc', 'Google description', { long: true, max: 200 }],
];
export const TEXT_PAGE_FIELDS = [
  ['page.h1', 'Heading', { max: 90 }], ['page.updated', 'Date line', { max: 60, optional: true, hint: 'Change the date when you change the text.' }],
  ['page.body', 'Text', { long: true, rows: 24, max: 30000, hint: PAGE_TEXT }],
];
/** privacy.html has a Google title of its own; the terms page's title is on the page too. */
export const TEXT_PAGE_SEO = [['page.title', 'Google title', { max: 70 }], ['page.desc', 'Google description', { long: true, max: 200 }]];
