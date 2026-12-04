# Callback Crew

Done-for-you websites and lead follow-up for Cincinnati handymen: a fast site with booking, Google Business Profile upkeep, missed-call text-back, review requests and a monthly "calls we saved you" report. A free report card (grader) is the front door.

- **Plan and open questions:** [PLAN.md](PLAN.md)
- **Placeholders still to fill:** [PLACEHOLDERS.md](PLACEHOLDERS.md)
- **Earlier work (read only):** [reference/](reference/)

Nothing here is deployed, and nothing sends email or texts: forms stay "not switched on" until `.env` has a lead inbox, and even then they only log in dry-run mode until `DRY_RUN=0`.

## For Chris (no terminal)

You never need the terminal. You do the clicks in your own accounts; Claude does the building and checking here and sends you previews, zips and PDFs in the chat. Claude can't log into SiteGround, HighLevel, HubSpot, Google or Stripe, and can't call or text anyone.

### What you do yourself

1. **SiteGround:** upload the zip Claude sends you (File Manager), set up domains and SSL, and download `leads/intake.csv` when a new client fills in the setup form.
2. **HubSpot:** add your own leads by hand and follow them up: [docs/lead-follow-up.md](docs/lead-follow-up.md).
3. **HighLevel:** set up each client's sub-account, phone number, texting registration, booking calendar, text-back and review requests: [docs/highlevel-client-setup.md](docs/highlevel-client-setup.md). Export each client's numbers once a month.
4. **Google:** keep up each client's Google Business Profile and copy their review link.
5. **Stripe:** make the products and Payment Links yourself.
6. **Google lookup (optional):** the report card now reads the visitor's own website on its own and fills in the website and booking answers. The Google part (star rating, review count, phone match) stays off until you make your own Google key and paste it into the site's settings file on SiteGround yourself: [docs/google-lookup.md](docs/google-lookup.md), [docs/deploy-siteground.md](docs/deploy-siteground.md).
7. **The chat:** drop files into the chat with Claude (the intake CSV, the monthly HighLevel export) and paste in anything Claude needs (review link, booking embed code, a new price).

### What you ask Claude for

1. **A new client config:** drop in `intake.csv` and say which client. Claude drafts the config and lists what's still missing.
2. **A build:** "build the site for [client]" or "rebuild everything." You get a preview and an upload zip.
3. **A preview:** Claude sends single-file copies of the pages you can open in the app.
4. **Checks:** "run the checks." Claude tells you what passed and what didn't, in plain words.
5. **A price or contact change:** tell Claude the new price or details; it changes the one config value and rebuilds every page.
6. **The monthly report:** drop in the month's HighLevel export. Claude sends back a one-page PDF: [docs/monthly-report.md](docs/monthly-report.md).

### New client, start to finish

1. Send them `intake.html` on your site (not in the menu; search engines skip it).
2. When they've filled it in, download `leads/intake.csv` from SiteGround File Manager and drop it into the chat with Claude.
3. Follow [docs/onboarding-checklist.md](docs/onboarding-checklist.md) (7 days, an owner on every step) and [docs/highlevel-client-setup.md](docs/highlevel-client-setup.md).

## For Claude (commands)

Chris doesn't run any of these. Claude runs them and sends Chris the results, previews and PDFs in the app.

### Change the price or contact details
Edit `src/config/site.json` (the plan price is `plans.standard.price`), then rebuild. Every page picks it up.

### Build
```bash
python3 build.py
```
Writes `dist/marketing/`, one `dist/<client>/` per file in `clients/`, and an upload zip for each. Python 3, no packages. Build one site with `python3 build.py marketing` or `python3 build.py clients/_sample.json`. See [clients/README.md](clients/README.md) to add a customer.

### Preview
`python3 tools/preview.py` makes single-file copies of every built page (styles and scripts packed in) that open without a web server; forms don't send from them. These are what get sent to Chris in the app.

```bash
php -S localhost:8000 -t dist/marketing
```
Then open http://localhost:8000. To also block `leads/`, `config.php` and `.env` the way SiteGround's `.htaccess` does, add the router: `php -S localhost:8000 -t dist/marketing tools/dev-router.php`. For a client site: `php -S localhost:8000 -t dist/sample-handyman`. On a Mac, check `php -v` first; recent macOS doesn't include PHP (Homebrew's `brew install php` is the usual way to add it).

### Checks
```bash
node tests/scoring.test.js
```
Report card scoring against the rubric. Node only.
```bash
node tests/phase1.js
```
Every page at 375 px, no console errors, the sample handyman's grade, and the "not switched on yet" form message. Needs PHP and Playwright.
```bash
node tests/phase2.js
```
Client template: builds the sample and a test config, checks the swap changes name, colors and services everywhere, 375 px, and that the sample scores 90+ on the report card.

```bash
node tests/phase3.js
```
Lead capture in dry run: a report card lead from the real page, the CSV backup, the logged email and HubSpot submission, spam guards, and 403s for `leads/`, `config.php` and `.env`.

```bash
node tests/calibration.test.js
```
Report card grades against 28 real local shops (totals only, no names): a typical well-reviewed shop should land at C or D, a well-run one at B, and no verdict should insult a good business.

```bash
node tests/phase4.js
```
Client intake: labels, no password fields, required-field errors, the password guard (browser and server), a full intake in dry run, and the intake-to-config converter.

```bash
node tests/phase5.js
```
Monthly report: recounts the sample CSV independently, checks every number on the page traces to it, one printed page, plus a messy export, a totals-only file and an empty month.

```bash
node tests/phase6.js
```
Billing: no card fields anywhere; buy buttons point only at Stripe Payment Link placeholders on the private start page.

```bash
node tests/phase7.js
```
Deploy kit: extracts each upload zip into SiteGround-like folders (`.env` above `public_html`, and a subdomain folder with `.env` beside the files), then checks pages, the dry-run lead, the 403s and the website check. Chris's steps: [docs/deploy-siteground.md](docs/deploy-siteground.md). The build lists any placeholders still left before upload.

### Monthly report
Chris drops the month's HighLevel export into the chat; Claude runs `tools/report/build_report.py` and sends back a one-page PDF. Details: [docs/monthly-report.md](docs/monthly-report.md). Raw exports go in `reports-data/` (ignored by git).

### New client config
Once Chris drops in `intake.csv`, `python3 tools/intake_to_client.py intake.csv` drafts `clients/<slug>.json` and prints the open items; send that list to Chris. The owner's contact details and setup notes go to `clients/<slug>.private.json`, which git ignores.

## Leads
Forms email each lead to `LEAD_INBOX` and save a backup row in `leads/<form>.csv`. With `DRY_RUN=1` (the default) nothing is emailed: the would-be email (and HubSpot submission, if switched on) go to `leads/dry-run.log`. Your own leads are followed up in HubSpot: [docs/lead-follow-up.md](docs/lead-follow-up.md). HighLevel is used only for client sites.

## Layout
| Folder | What's in it |
|---|---|
| `src/config/site.json` | Price, plans, public contact info (no secrets) |
| `src/partials/` | Page layout, header, footer, icon sprite |
| `src/assets/` | Shared CSS and JS, report card scoring and page code |
| `src/marketing/` | The Callback Crew site pages |
| `src/client-template/` | The handyman site template (pages, partials, CSS/JS) |
| `clients/` | One JSON per customer; `_sample.json` is fictional |
| `src/forms/` | `send.php`, `config.php`, `.htaccess` (copied into every site) |
| `tests/` | Phase checks |
| `tools/dev-router.php` | Local preview: mirrors `.htaccess` blocking for `php -S` |
| `tools/preview.py` | Single-file preview copies of built pages, for viewing in the app |
| `tools/report/` | Monthly report builder and the fictional sample CSV |
| `tools/check_site.py` | Checks a real business's public website (2 page requests at most) and makes a pre-filled report card; results stay outside the project |
| `tools/intake_to_client.py` | Turns an intake form row into a draft client config |
| `docs/` | Lead follow-up (HubSpot), onboarding checklist, HighLevel client setup, monthly report, Google lookup setup |
| `dist/` | Build output (not committed) |
