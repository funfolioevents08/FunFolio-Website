// Admin console settings.
//
// LIVE MODE: fill SUPABASE_URL and SUPABASE_ANON_KEY (Supabase → Project Settings → API), the same two values
// as in /js/config.js. Sign-in then uses a real Supabase account (email + password you create yourself, see
// SETUP-ADMIN.md). The anon key is public by design: the database rules (supabase/schema.sql) protect the data.
//
// DEMO MODE: leave SUPABASE_URL empty. The console runs on sample data stored only in this browser, so the
// screens can be tried before any setup. The demo password below is NOT security: anyone can read this file.
// Never put real customer data into demo mode.

export const SUPABASE_URL = 'https://sqccdyoptqvxwvvmpgqh.supabase.co';       // e.g. 'https://abcdefgh.supabase.co'
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNxY2NkeW9wdHF2eHd2dm1wZ3FoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTgxMTk3NjQsImV4cCI6MjExMzY5NTc2NH0.phXG8_q3rpluCR1kY_ujSeqdKWGZCNQkk9EXRnDAHRA';  // the "anon public" key

export const DEMO_PASSWORD = 'CHANGE-ME'; // TODO: client to choose (demo only)

export const CURRENCY = 'INR';
export const LOCALE = 'en-IN';

// WhatsApp message for asking a client to review their event (Reviews screen). {name} = first name, {link} = their private link.
export const REVIEW_MESSAGE = 'Hi {name}! Thank you for having Funfolio at your event 💜 Could you tell us how it went? It takes one minute:\n{link}';
