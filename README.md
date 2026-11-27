# RISE Rooftop by Beer Hubb

Website for RISE Rooftop at Central Pattaya: photo hero (the RISE moon), live "tonight" panel, menu, photo gallery, online table booking with a live floor plan, FAQ, and a staff area with bookings, rota, clock-in, hours, team and settings. English and Thai.

Live: https://rise.aiengineered.co.uk (Vercel project `rise-pattaya`, auto-deploys from `main`)

Built by AiEngineered.

## What's here

- `index.html`: the public site in one page (markup, styles and script). English and Thai text live in the `T` object in the script.
  - `MENU` and `PHOTOS` near the top of the script: menu cards and the "Nights at RISE" gallery.
- `api.js`: connection to the database (Supabase project `rise-pattaya`, Singapore).
- `staff.js`: staff area, linked as "Staff sign-in" from the preview banner and "Staff" in the footer.
  - `#staff` bookings timeline and floor plan, add phone or walk-in bookings, cancel bookings
  - `#staff-rota` weekly rota, `#staff-clock` clock in and out with a PIN, `#staff-hours` paid hours, fixes, CSV
  - `#staff-team` people, roles, the tables each person looks after, PINs
  - `#staff-settings` online booking mode, clock-in tablet, manager logins, Google Sheet status, password
- `supabase/migrations/`: the database (tables in a private `rise` schema, RLS on, site access only through `rise_*` functions).
- `tools/google-sheets-timesheet.gs`: the Google Sheet script for the timesheet.
- `img/`: photos (AVIF, from @rise.pattaya), `og.jpg` link preview, `icon-180.png`.

No build step. Vercel serves the files as they are.

## How it works

- Guests see live availability and book a table. A database rule stops two bookings overlapping on one table.
- Online booking mode (Settings): **Preview** saves bookings as tests (striped in the staff timeline, no table held). **Live, no deposit** takes real bookings. Switching to live clears the test bookings.
- Managers sign in with email and password (temporary password on first sign-in, then their own). 8 wrong tries locks the account for 15 minutes.
- The bar tablet: a manager signs in on it and taps "Use this device as the clock-in tablet". It then only shows clock-in and stays signed in for a year. "Sign out all tablets" revokes it.
- Staff clock in with their name and a 4-digit PIN, checked on the server. 5 wrong PINs locks that person for 5 minutes. PINs are shown once when set.
- Hours rules: 60-minute unpaid break on shifts over 5 hours, flags over 8 hours a day and 48 a week (Thai Labour Protection Act), late after 10 minutes.

## Deposit rules (for when Stripe is connected)

- Up to 6 guests: ฿500 per table
- 7 or more guests: ฿500 per guest
- Comes off the bill on the night; refunded in full if cancelled 24+ hours ahead

## Still to do

- Stripe (RISE's own Thailand account): Checkout with cards and PromptPay, webhook to confirm paid bookings, confirmation emails
- Real floor plan (table numbers, seats, positions) to replace the sample layout in `rise.dining_tables`
- Google Sheet: set `sheet_url` and `sheet_key` in `rise.settings` once the sheet's web app is deployed

## Timesheet to Google Sheets

The database sends every clock-in, clock-out and manager fix to the sheet itself, so the key never appears in the website code.

1. In the RISE Google account, create a Google Sheet "RISE Timesheet", open Extensions > Apps Script, paste `tools/google-sheets-timesheet.gs` and set `SHARED_KEY`.
2. Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone). Copy the URL.
3. Set `sheet_url` and `sheet_key` in `rise.settings` (Supabase SQL editor).

## Domain

Cloudflare DNS for aiengineered.co.uk: CNAME `rise` → `cname.vercel-dns.com` (DNS only). Already added to the Vercel project.
