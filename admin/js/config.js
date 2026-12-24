// Admin console settings.
//
// LIVE MODE: fill SUPABASE_URL and SUPABASE_ANON_KEY (Supabase → Project Settings → API), the same two values
// as in /js/config.js. Sign-in then uses a real Supabase account (email + password you create yourself, see
// SETUP-ADMIN.md). The anon key is public by design: the database rules (supabase/schema.sql) protect the data.
//
// DEMO MODE: leave SUPABASE_URL empty. The console runs on sample data stored only in this browser, so the
// screens can be tried before any setup. The demo password below is NOT security: anyone can read this file.
// Never put real customer data into demo mode.

export const SUPABASE_URL = '';       // e.g. 'https://abcdefgh.supabase.co'
export const SUPABASE_ANON_KEY = '';  // the "anon public" key

export const DEMO_PASSWORD = 'CHANGE-ME'; // TODO: client to choose (demo only)

export const CURRENCY = 'INR';
export const LOCALE = 'en-IN';
