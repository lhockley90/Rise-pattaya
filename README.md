# RISE Rooftop by Beer Hubb

Website for RISE Rooftop at Central Pattaya: photo hero (the RISE moon), live "tonight" panel (open status and today's sunset), menu, booking by phone and Instagram, photo gallery, opening hours, map and FAQ. English and Thai.

Live: https://rise.aiengineered.co.uk (Vercel project `rise-pattaya`, auto-deploys from `main`; `rise-pattaya.vercel.app` redirects there)

Built by AiEngineered.

## Front end only (December 2026)

`main` is a front-end-only site, the same set-up as Beer Hubb 2: no database, no online bookings, no staff area. Guests book by calling 092 070 0006 or messaging @rise.pattaya on Instagram.

The full system (online table booking with a live floor plan, deposits, staff bookings view, rota, PIN clock-in, hours with Google Sheet sync) is kept on the `full-system` branch, with its Supabase migrations and the Google Sheet script, ready to bring back.

## What's here

- `index.html`: the whole site in one page (markup, styles and script).
  - `MENU`, `PHOTOS` and `FAQ` near the top of the script, with English and Thai text in the `T` object.
  - The English menu, gallery and FAQ are also written out in the HTML, so search engines and AI crawlers read them without running JavaScript. Change both together. The FAQ also appears in the `FAQPage` structured data in the `<head>`.
- `llms.txt`: plain-text facts about RISE for AI assistants.
- `sitemap.xml`, `robots.txt`: for Google and Bing.
- `img/`: photos (AVIF, from @rise.pattaya), `og.jpg` link preview, `icon-180.png`.

No build step. Vercel serves the files as they are.

## Search (SEO and AEO)

- Title, description and copy cover the searches Garry asked for: rooftop, sunset, Japanese, Thai, European, Central Pattaya, Beach Road, beach, DJ, live shows, cabaret shows, dinner, best view, fine dining, open until late.
- Structured data: `Restaurant` + `BarOrPub` (address, phone, hours, cuisines, menu, reservations) and `FAQPage`.
- Google Search Console: submit `https://rise.aiengineered.co.uk/sitemap.xml` and request indexing for the home page.
- Bing Webmaster Tools (feeds ChatGPT search and Copilot): import the site from Search Console and submit the sitemap.
- Google Business Profile for "Rise Rooftop, Central Pattaya": set the website to `https://rise.aiengineered.co.uk/` (needs owner or manager access).

## Domain

Cloudflare DNS for aiengineered.co.uk: CNAME `rise` → `cname.vercel-dns.com` (DNS only). Already added to the Vercel project.
