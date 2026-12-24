// gallery-data.js – what each gallery tab shows.
//
// HOW TO ADD REAL PHOTOS (no other code needs to change):
//   1. Put optimised WebP copies in the service's folder (e.g. assets/gallery/caricature/).
//      ~1600 px wide for `src` (lightbox), ~600 px wide for `thumb` (grid).
//   2. Add an entry to that service's `photos` array:
//        { src: 'assets/gallery/caricature/guest-01.webp', thumb: 'assets/gallery/caricature/guest-01-600.webp',
//          alt: 'Guest holding a live caricature at a wedding', w: 1600, h: 2000 }
//      `w`/`h` are the pixel size of `src`; they reserve space so the page never jumps.
//   3. As soon as `photos` is non-empty the placeholder tiles for that tab disappear.
//
// Until then each tab shows `placeholders` clearly marked "TODO photo" tiles so the layout can be judged.
// Services with only a few photos (<= 4) get a larger layout plus a "More coming soon" tile automatically.

export const GALLERY = [
  { id: 'caricature',  service: 'caricature',  label: 'Live Caricature',          short: 'Caricature',   icon: 'icon-caricature',  dir: 'assets/gallery/caricature',        photos: [], placeholders: 9 },
  { id: 'doodle',      service: 'doodle',      label: 'Live Doodle Art',          short: 'Doodle',       icon: 'icon-doodle',      dir: 'assets/gallery/doodle',            photos: [], placeholders: 3 },
  { id: 'copperplate', service: 'copperplate', label: 'Copper Plate Calligraphy', short: 'Copper Plate', icon: 'icon-copperplate', dir: 'assets/gallery/copperplate',       photos: [], placeholders: 3 },
  { id: 'calligraphy', service: 'calligraphy', label: 'Live Calligraphy',         short: 'Calligraphy',  icon: 'icon-calligraphy', dir: 'assets/gallery/live-calligraphy',  photos: [], placeholders: 7 },
  { id: 'glitter',     service: 'glitter',     label: 'Glitter & Gem Bar',        short: 'Glitter + Gem', icon: 'icon-glitter',    dir: 'assets/gallery/glitter-gem',       photos: [], placeholders: 6 },
  { id: 'painting',    service: 'painting',    label: 'Live Wedding Paintings',   short: 'Wedding',      icon: 'icon-painting',    dir: 'assets/gallery/wedding-painting',  photos: [], placeholders: 2 },
];

// Events and clients strip. TODO: client has not supplied any names or logos yet, so none are invented.
// Add { name: 'Real client name', logo: 'assets/clients/name.svg' } (logo optional) and the placeholders disappear.
export const CLIENTS = [];
export const CLIENT_PLACEHOLDERS = 8;
