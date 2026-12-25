# Setting up the Funfolio admin console

The admin console lives at `/admin/` on your website (for example `https://your-domain.com/admin/`).

It has two modes.

- **Demo mode** (how it ships). The console runs on sample data that is stored only in the browser you open it in. Use it to try the screens. The demo password is in `admin/js/config.js` (`DEMO_PASSWORD`). Change it to anything you like. **This password is not security**: anyone can read that file. Never type real customer details into demo mode.
- **Live mode**. Your data is kept in a free Supabase database. Sign-in uses real accounts with passwords that only you set. The database itself checks who is allowed to see or change what, so the website code never holds a password.

Setup takes about 20 minutes. Steps 1 to 5 are required. Step 6 (Google Calendar) is optional.

---

## 1. Create a Supabase project

1. Go to <https://supabase.com> and sign up (the free plan is enough to start).
2. Click **New project**. Name it `funfolio`. Choose a strong database password and keep it safe. Choose the region **Mumbai (ap-south-1)**.
3. Wait until the project is ready.

## 2. Create the database tables

1. In your project, open **SQL Editor** → **New query**.
2. Open the file `supabase/schema.sql` from this folder. Copy all of it, paste it in, and click **Run**.
3. It should finish with "Success. No rows returned". Running it again later is safe.

This creates the tables (enquiries, payments, expenses, artists, assignments, photos, clients, testimonials, settings), the access rules, and a public storage folder called `gallery` for website photos.

## 3. Turn off public sign-ups and create your login

Only people you add should be able to sign in.

1. Open **Authentication** → **Sign In / Providers** (on older dashboards: **Providers**). Make sure **Allow new users to sign up** is **off**. Keep **Email** enabled.
2. Open **Authentication** → **Users** → **Add user** → **Create new user**. Enter your email and the password you want for the admin console. Tick **Auto Confirm User**.

This is your admin password. You choose it here, and nobody else needs to know it.

## 4. Make yourself the owner

In **SQL Editor**, run this. Put your email from step 3 in place of `you@example.com`:

```sql
insert into public.admins (user_id, email, role)
select id, email, 'owner' from auth.users where email = 'you@example.com';
```

It should say "1 row". If it says "0 rows", the email does not match the user you created.

## 5. Connect the website and the console

1. In Supabase, open **Project Settings** → **API**. Copy:
   - the **Project URL** (looks like `https://abcdefgh.supabase.co`);
   - the **anon public** key (a long text starting with `eyJ`). The anon key is meant to be public. Never use the `service_role` key here.
2. Paste both values into **two** files:
   - `admin/js/config.js`: `SUPABASE_URL` and `SUPABASE_ANON_KEY`;
   - `js/config.js`: `SUPABASE_URL` and `SUPABASE_ANON_KEY` (the same values).
3. Upload the site again (Netlify or Vercel).
4. Open `/admin/`. The sign-in page now asks for an email and a password. Use the ones from step 3.

What changes on the public website once it is connected:

- The booking form asks for a WhatsApp number, and every enquiry is **saved** to the console as well as opening WhatsApp. The form's small print and the FAQ answer switch to say this automatically.
- Photos, clients, testimonials and the Instagram, Facebook and email links you manage in the console appear on the website. Anything you leave empty keeps its current look.

### Adding team members (artists, managers)

In the console, open **Settings** → **Team and access**. Enter their email, choose a role, and click **Give access**. They get an email with a link to choose their own password. You can also type a password yourself and share it with them privately.

This button uses a small server function. Set it up once:

1. In Supabase, open **Edge Functions** → **Deploy a new function** → **Via editor**.
2. Name it `clever-handler`. The console calls this exact name.
3. Paste the whole of `supabase/functions/invite-user/index.ts` and click **Deploy**.
4. After any change to that file, open the function, paste the new version, and deploy again.

If someone never used their invite link, add them again with the same email. They get a fresh link.

| Role | Can see and change |
|---|---|
| Owner | Everything, including money and who has access |
| Manager | Enquiries, calendar, artists, money and website. Cannot change team access |
| Website editor | Website content only: text, categories, FAQ, pages, photos, clients, testimonials, WhatsApp number and contact links |

The database enforces these roles, not just the screens. To give an artist "full website access", add them as a **Website editor**.

### Client reviews

After an event, ask the client for a review from the console. Good reviews can go on the website as testimonials.

1. Run `supabase/reviews.sql` once: **SQL Editor** → **New query** → paste the whole file → **Run**. Running it again is safe.
2. Optional: in **Website** → **Contact & social**, paste your **Google review link** (Google Business Profile → "Ask for reviews"). Everyone who sends a review sees it on the thank-you screen, whatever rating they gave. Google does not allow showing it only to happy clients.
3. In the console, open **Reviews** → **To ask**. A confirmed event appears there the day after it happens. Click **Get review link**, then **Send on WhatsApp**. You still press send in WhatsApp yourself.
4. The client rates Funfolio and each artist from 1 to 5 blobs. They can write a few words and tick "OK to show on the website".
5. The review appears in **Reviews** → **New**. **Show on website** puts it in the testimonials section with a "Verified client review" tag. This only works if the client ticked the box and wrote something.

Rules the database enforces:
- Each link works for one event, only once, for 30 days. After 30 days you can make a new link.
- Nobody can edit a client's words or rating.
- Artist ratings are visible only to the owner and managers, in **Artists** → **Client rating**. They are never on the website.

To see the form without a real link, open `/review/?demo`. Nothing is saved in preview.

### Security fixes (run once)

Run `supabase/audit-fixes.sql` once, after `schema.sql`, `artist-portal.sql`, `chat.sql` and `reviews.sql`: **SQL Editor** → **New query** → paste the whole file → **Run**. Running it again is safe. It:
- stops artists changing their own profile or job rows through the API;
- limits website enquiries to 5 an hour from one connection;
- keeps at least one owner;
- caps photo uploads at 5 MB.

### Website text and categories

Run `supabase/site-content.sql` once, after `audit-fixes.sql`: **SQL Editor** → **New query** → paste the whole file → **Run**. Running it again is safe. It lets enquiries and gallery photos use categories you add yourself. Until you run it, **Add a category** stays switched off. Everything else below works without it.

In the console, open **Website**:

| Tab | What you can change |
|---|---|
| Text | Every heading, paragraph and button on the home page, the founder photo, and the title Google shows. Most sections can be hidden with a switch |
| Categories | Rename, reorder, hide, remove, bring back or add a category. The services section, moving strip, gallery tabs, booking form and footer all follow |
| FAQ | Add, edit, reorder or delete questions |
| Pages | The page of each category, the four occasion pages (weddings, birthdays, corporate events, event planners), the booking terms and the privacy page |
| Contact & social | WhatsApp and call number, the ready-typed WhatsApp messages, email, social links and the Google Analytics ID |

Good to know:
- Changes show the next time someone loads the page. No deploy is needed.
- Hiding or removing a category never deletes old enquiries, photos or artist skills.
- After changing the WhatsApp number, press a WhatsApp button on the website to check it.
- These still need a code change: the logo and brand name, colours, drawings, form error messages, and the preview card shown when the link is shared on WhatsApp or Facebook.
- The original wording lives in the HTML files. The console stores only what you changed, so text you never touched still follows the HTML.

## 6. Google Calendar sync (optional)

When an enquiry is marked **Confirmed** and has a date, the console can add it to a Google Calendar automatically. It also updates the calendar event when the date changes, and removes it when the deal is no longer confirmed. Without this step, each enquiry still has an **Add to Google Calendar** button that works by hand.

### 6a. Create a Google service account

1. Go to <https://console.cloud.google.com>. Create a project (for example `funfolio-calendar`).
2. Open **APIs & Services** → **Library**. Search for **Google Calendar API** and click **Enable**.
3. Open **APIs & Services** → **Credentials** → **Create credentials** → **Service account**. Name it `funfolio-calendar` and click **Done**.
4. Open the new service account → **Keys** → **Add key** → **Create new key** → **JSON**. A `.json` file downloads. Keep it private: it works like a password.
5. Copy the service account's email (it ends in `iam.gserviceaccount.com`).

### 6b. Share your calendar with it

1. In Google Calendar, open the settings of the calendar you want events in. A separate "Funfolio bookings" calendar is a good idea.
2. Under **Share with specific people**, add the service account email. Choose **Make changes to events**.
3. Under **Integrate calendar**, copy the **Calendar ID**.

### 6c. Deploy the sync function

You need the Supabase CLI once (<https://supabase.com/docs/guides/cli>). From this folder, run:

```bash
supabase login
supabase link --project-ref YOUR-PROJECT-REF        # the "abcdefgh" part of your project URL
supabase secrets set GOOGLE_CALENDAR_ID="your-calendar-id@group.calendar.google.com"
supabase secrets set GOOGLE_SERVICE_ACCOUNT_JSON="$(cat path/to/the-downloaded-key.json)"
supabase functions deploy calendar-sync
```

On Windows PowerShell, set the JSON secret like this instead:

```powershell
supabase secrets set GOOGLE_SERVICE_ACCOUNT_JSON="$(Get-Content path\to\the-downloaded-key.json -Raw)"
```

Supabase provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the function automatically. Only owners and managers can trigger it.

To test it, confirm an enquiry that has a date. The event should appear in the shared calendar within a few seconds. If it does not, open **Edge Functions** → **calendar-sync** → **Logs** in Supabase.

---

## Privacy: you are now storing customer details

Once live, the website saves the name, phone number, event details and message from each enquiry. Under India's Digital Personal Data Protection Act, 2023, that comes with duties. In short:

- Tell visitors what you collect and why. **TODO: add a short privacy policy page and link it under the booking form and in the footer.** The form's small print already says that details are saved.
- Only give console access to people who need it, and remove people when they leave (**Settings** → **Team and access**).
- Delete enquiries you no longer need (open the enquiry → **Delete**).
- Use the **Backup** buttons in **Settings** to download your data now and then, and keep those files private.

This is general information, not legal advice.

## Good to know

- **Free plan limits.** The Supabase free plan pauses a project after a week with no activity. Opening the console once a week keeps it awake, and you can upgrade later.
- **Forgot your password?** In Supabase, open **Authentication** → **Users** → your user → **Send password recovery**, or set a new password there.
- **Switching back to demo.** Empty the two values in both `config.js` files. Your Supabase data stays where it is.
