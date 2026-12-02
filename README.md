# Callback Crew

Done-for-you websites and lead follow-up for Cincinnati handymen: a fast site with booking, Google Business Profile upkeep, missed-call text-back, review requests and a monthly "calls we saved you" report. A free report card (grader) is the front door.

- **Plan and open questions:** [PLAN.md](PLAN.md)
- **Placeholders still to fill:** [PLACEHOLDERS.md](PLACEHOLDERS.md)
- **Earlier work (read only):** [reference/](reference/)

Nothing here is deployed, and nothing sends email or texts: forms stay "not switched on" until `.env` has a lead inbox, and even then they only log in dry-run mode until `DRY_RUN=0`.

## Change the price or contact details
Edit `src/config/site.json` (the plan price is `plans.standard.price`), then rebuild. Every page picks it up.

## Build
```bash
python3 build.py
```
Writes `dist/marketing/`, one `dist/<client>/` per file in `clients/`, and an upload zip for each. Python 3, no packages. Build one site with `python3 build.py marketing` or `python3 build.py clients/_sample.json`. See [clients/README.md](clients/README.md) to add a customer.

## Preview
Chris doesn't use the terminal: Claude runs the build and the checks, and sends previews in the app. `python3 tools/preview.py` makes single-file copies of every built page (styles and scripts packed in) that open without a web server; forms don't send from them.

```bash
php -S localhost:8000 -t dist/marketing
```
Then open http://localhost:8000. To also block `leads/`, `config.php` and `.env` the way SiteGround's `.htaccess` does, add the router: `php -S localhost:8000 -t dist/marketing tools/dev-router.php`. For a client site: `php -S localhost:8000 -t dist/sample-handyman`. On a Mac, check `php -v` first; recent macOS doesn't include PHP (Homebrew's `brew install php` is the usual way to add it).

## Checks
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
node tests/phase4.js
```
Client intake: labels, no password fields, required-field errors, the password guard (browser and server), a full intake in dry run, and the intake-to-config converter.

```bash
node tests/phase5.js
```
Monthly report: recounts the sample CSV independently, checks every number on the page traces to it, one printed page, plus a messy export, a totals-only file and an empty month.

## Monthly report
Chris drops the month's HighLevel export into the chat; Claude runs `tools/report/build_report.py` and sends back a one-page PDF. Details: [docs/monthly-report.md](docs/monthly-report.md). Raw exports go in `reports-data/` (ignored by git).

## New client
1. Send them `intake.html` on your site (not in the menu; search engines skip it).
2. Download `leads/intake.csv`, then `python3 tools/intake_to_client.py intake.csv` drafts `clients/<slug>.json`. The owner's contact details and setup notes go to `clients/<slug>.private.json`, which git ignores.
3. Follow [docs/onboarding-checklist.md](docs/onboarding-checklist.md) (7 days, an owner on every step) and [docs/highlevel-client-setup.md](docs/highlevel-client-setup.md).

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
| `tools/intake_to_client.py` | Turns an intake form row into a draft client config |
| `docs/` | Lead follow-up (HubSpot), onboarding checklist, HighLevel client setup |
| `dist/` | Build output (not committed) |
