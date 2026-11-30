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
Writes `dist/marketing/` and `dist/marketing-upload.zip`. Python 3, no packages.

## Preview
```bash
php -S localhost:8000 -t dist/marketing
```
Then open http://localhost:8000. On a Mac, check `php -v` first; recent macOS doesn't include PHP (Homebrew's `brew install php` is the usual way to add it).

## Checks
```bash
node tests/scoring.test.js
```
Report card scoring against the rubric. Node only.
```bash
node tests/phase1.js
```
Every page at 375 px, no console errors, the sample handyman's grade, and the "not switched on yet" form message. Needs PHP and Playwright.

## Layout
| Folder | What's in it |
|---|---|
| `src/config/site.json` | Price, plans, public contact info (no secrets) |
| `src/partials/` | Page layout, header, footer, icon sprite |
| `src/assets/` | Shared CSS and JS, report card scoring and page code |
| `src/marketing/` | The Callback Crew site pages |
| `src/forms/` | `send.php`, `config.php`, `.htaccess` (copied into every site) |
| `tests/` | Phase checks |
| `dist/` | Build output (not committed) |
