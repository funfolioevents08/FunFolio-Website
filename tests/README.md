# Tests

Checks for the parts that are easy to break without noticing:

- `database.test.mjs`: the access rules in `supabase/*.sql` (who can read and change what, enquiry limits, reviews). Runs on an in-memory copy of Postgres, never on your real Supabase project.
- `admin.test.mjs`: admin screens in a fake browser (enquiry panel, CSV export, paging, backup).
- `invite.test.mjs`: the invite function, against a fake Supabase.

Run them after changing anything in `admin/`, `artist/` or `supabase/`:

```
cd tests
npm install
npm test
```

Needs Node 22.7 or newer. This folder is not uploaded to the website (`.vercelignore`).
