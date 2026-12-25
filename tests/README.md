# Tests

Checks for the parts that are easy to break without noticing:

- `database.test.mjs`: the access rules in `supabase/*.sql` (who can read and change what, enquiry limits, reviews). Runs on an in-memory copy of Postgres, never on your real Supabase project.
- `admin.test.mjs`: admin screens in a fake browser (enquiry panel, CSV export, paging, backup).
- `content.test.mjs`: website text, categories, FAQ and pages edited from the console, applied to the real HTML files.
- `invite.test.mjs`: the invite function, against a fake Supabase.

Run them after changing anything in `admin/`, `artist/`, `supabase/`, the website's HTML, or the `js/` files that load its content:

```
cd tests
npm install
npm test
```

Needs Node 22.7 or newer. This folder is not uploaded to the website (`.vercelignore`).
