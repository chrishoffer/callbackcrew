# Callback Crew: build plan

Status: **Phases 0–7 built (Dec 4, 2026). Phase 7 deploy kit: docs/deploy-siteground.md, upload zips in dist/, tests/phase7.js. Nothing uploaded; Chris uploads when ready.** Everything is pushed to the working branch. Chris doesn't use the terminal: Claude runs builds and checks and sends previews and PDFs in the app.

Tool decision (Dec 1, 2026): **HubSpot (Chris's low paid Marketing Hub tier, likely Starter) for his own leads; HighLevel only for client sites.** Leads go into HubSpot by hand for now (Option A); the optional automatic HubSpot form push is built and off. This replaces the HighLevel webhook from the original brief.

Defaults Chris approved for Phase 1 (each still open to change): self-graded report card with no 222-shop list; $350 job example marked to confirm; lower tier shown as "coming later"; cancel and ownership policies marked to confirm; general about-page wording with a photo slot. Pushing to the working branch at the end of each phase was approved Dec 1, 2026 (this replaced "local commits only, no push").

Callback Crew is a done-for-you website and lead follow-up service for Cincinnati handymen. It has one flat monthly plan, and a free report card (the grader) is the front door. Everything is built locally. Nothing is deployed, sent or charged unless Chris says so in chat.

---

## 1. What I read in /reference, and what happens to each file

| File | What it is | Plan |
|---|---|---|
| `grader/page.src.html` | Report card: 100-point rubric, score dial, missed-money math, fix list, lead form | **Port** into `src/marketing/index.html` as the front door. Keep the rubric, scoring code, dial, fix list and missed-money sliders. Swap its `window.claude` database and owner panel for a POST to `send.php`. Restyle it to the site design. |
| `grader/NOTES.md` | Rubric and grading notes | **Reuse** as the scoring spec. Its rubric becomes the Phase 1 test. |
| `grader/build.py` | Inlines the sprite and data into the grader | **Replace** with the new `build.py`, which does the same inlining through partials. |
| `check-page/siteground/send.php` | Form handler: honeypot, 3-second minimum, 30-second rate limit, email, CSV backup | **Reuse** as `src/forms/send.php`. Generalize it to several forms (grader, contact, intake) through a field list per form. Add a dry-run mode and an optional HubSpot form push, off by default (replaced Dec 1, 2026: HubSpot, not the HighLevel webhook). |
| `check-page/siteground/config.php` | The only file Chris edits; placeholders lock the form | **Reuse** the pattern: placeholders keep the form "not switched on yet." Secrets move to `.env`. |
| `check-page/siteground/.htaccess`, `leads/.htaccess` | Block config, CSV and `.md` files; no directory listing | **Reuse** them, and add `.env` to the blocked list. |
| `check-page/siteground/README.md` | SiteGround upload, SSL and test steps | **Reuse** as the base of `docs/deploy-siteground.md` (Phase 7). |
| `check-page/siteground/index.html` | Standalone "Missed Money Check" page | **Learn from** its client-side fetch to `send.php` (including `?info=1` for public contact details). Not ported. It has two CSS bugs, a visible empty results box and shrunken stat numbers, which I won't carry over. |
| `check-page/sprite.svg` | 25 line icons (phone, star, calendar, chat, clock, pin, voicemail, gauge…) | **Reuse** as `src/partials/sprite.svg`. Add the grader's three extra icons (fan, wrench, question mark) and a few handyman ones (hammer, drill, paint roller) in the same stroke style. |
| `check-page/shops.json` | 222 real plumbing, HVAC, electrical and roofing shops checked Nov 10, 2026 | **Question 1.** It has no handymen, and these are real businesses. Not used (answered Nov 30, 2026: self-graded only). |
| `check-page/NOTES.md` | Check-page history and Places API pricing | Reference only. Pricing is kept for the "later" live lookup. |
| `demo-site/index.html` | Fictional Taylor Creek Plumbing site | **Learn from** it for the client template: the hero, "what's going on" picker, services, booking block, text-back block, sample reviews, service area and FAQ. The new template is rebuilt from JSON config, not copied. Its sample-review labeling and 555 numbers set the pattern. |
| `demo-site/NOTES.md` | Name checks, fictional-detail rules | **Reuse** the rules for `clients/_sample.json` (fictional name searched first, 555 number, no street address, reviews labeled as samples). |
| `copy/objection-sheet.md` | 12 objections with honest answers | **Reuse** as the FAQ (Phase 1). The `[decide]` items stay visible as `[to confirm]` until answered (question 6). |
| `copy/outreach-drafts.md` | Cold email, intro, LinkedIn, door hanger, phone script | **Reuse** the voice and wording in the lead follow-up sequence (Phase 3). Outreach itself is outside this build. |
| `copy/text-back-scripts.md` | Text templates for 4 trades, plus compliance notes | **Reuse** the structure and compliance notes in the HighLevel docs. **New:** handyman versions (there are none yet). |
| `research/competitor-scan.md` | 14 competitors, prices, positioning | Reference for the pricing page and FAQ wording ("between DIY software and agencies"). No competitor named on the site unless you want it. |
| `research/missed-call-stats.md` | Sourced stats | **Reuse** only Invoca's "27% of calls to home services businesses are not answered" (2024) and its "less than 3%… leave a message," each with its source on the page. |
| `research/unit-math.md`, `unit_math.py` | Cost model at $450 | Reference. It assumes Cloudflare Pages hosting; we're now on SiteGround (question 4). Its `PRICE` constant should read from the new price config so the numbers stay in step. |

**Not reused:** nothing that claims a real business result, any real shop's name on a public page, and the claude.ai database/owner panel code.

---

## 2. What's new

- **`src/config/site.json`: the one price config.** Holds plan price, setup fee, minimum months, an optional second tier, and the Stripe link placeholders. Every page, the FAQ, the grader's "what we'd fix" note and `unit_math.py` read from it.
- **`build.py`** (Python 3, standard library only):
  - Assembles pages from `src/partials` using simple `{{> partial}}` includes and `{{ key }}` values, with no template package.
  - Builds `dist/marketing/` and one `dist/<client-slug>/` per `clients/*.json` file. Files starting with `_` are samples.
  - Copies `src/forms` into each site and makes `dist/<site>-upload.zip`, with `index.html` at the top level.
  - Fails if any page goes over 300 KB before images, or if a `{{ }}` is left unfilled.
- **Marketing site pages:** home (grader up top), how it works, what you get, pricing, sample results (fictional), about, FAQ, contact/book a call.
- **Dynamic modules,** built once and used on both kinds of site: score dial, animated counters, before/after toggle, missed-call timeline.
- **`send.php` additions:**
  - A `DRY_RUN` switch that logs the would-be email and HubSpot push to `leads/dry-run.log` instead of sending. It is on by default.
  - An optional push of each lead into HubSpot as a form submission (replaced the HighLevel webhook on Dec 1, 2026), off by default.
  - Per-form field rules.
  - Secrets read from `.env`.
- **Client template** (Phase 2), **intake form** (Phase 4), **monthly report builder** (Phase 5: CSV in, one-page printable HTML out), **billing buttons and docs** (Phase 6), **deploy kit** (Phase 7).
- **Docs:** HighLevel client setup (text-back, review request, booking), lead follow-up for Chris's own leads in HubSpot (changed Dec 1, 2026), onboarding checklist, report how-to, billing, deploy.
- **Tests:** a small `tests/` folder with standard-library Python plus a Playwright check. Playwright is already installed in my environment, so nothing gets added to your project. It checks 375 px width, console errors, grader scoring against the rubric, and the form's "not switched on yet" state. I'll ask before adding anything that needs installing on your Mac.

### Repo structure (yours, with three additions)

```
/reference              read only
/src/config/site.json   NEW: one place for price, tiers, contact placeholders
/src/partials           layout, header, footer, sprite
/src/assets             NEW: shared CSS and JS (counters, timeline, before/after, form posting, report card)
/src/marketing          Callback Crew site pages
/src/client-template    handyman site template: pages/, partials/, assets/, htaccess.txt
/src/forms              send.php, config.php, .htaccess, leads/.htaccess
/clients/_sample.json   one fictional handyman (Dent Ridge Handyman); clients/README.md explains every field
/docs                   HubSpot lead follow-up, HighLevel client setup, onboarding, report, billing, deploy
/tools/report/          NEW: monthly report builder + sample CSV (Phase 5)
/tests                  NEW: local checks for each phase
/build.py
/dist                   gitignored
PLAN.md, PLACEHOLDERS.md, .env.example, README.md
```

`src/config` and `tools/report` keep the price and the report builder out of the page folders. `tests` lets each phase's "Check" be re-run with one command.

### How secrets reach PHP without a package
SiteGround has no environment-variable panel for plain PHP, so `config.php` reads a `.env` file. It looks one folder **above** `public_html` first, where the web can't reach it, and falls back to the site folder, where `.htaccess` blocks it. `.env` is gitignored, and `.env.example` is committed with blank values.

---

## 3. Phase checklist (stop and show Chris after each)

| Phase | Builds | Check |
|---|---|---|
| 0 | PLAN.md, PLACEHOLDERS.md, font options, repo skeleton | Every reused file and every open question listed |
| 1 | Marketing site + grader front door | 375 px; sample handyman scores right; form says "not switched on yet"; no console errors |
| 2 | Client template + `_sample.json` | Build makes the site and zip; swapping config changes name, colors, services; scores 90+ |
| 3 | Lead capture + `docs/lead-follow-up.md` | Test submission writes CSV and logs the would-be email; `leads/` and `config.php` give 403 |
| 4 | Intake form + 7-day onboarding checklist | Required fields validate; no password fields; every step has an owner |
| 5 | Monthly report | Builds from sample CSV; one printed page; every number traces to the CSV |
| 6 | Stripe Payment Link buttons, `docs/billing.md`, DRAFT agreement | No card fields; every buy button is a placeholder |
| 7 | `docs/deploy-siteground.md`, upload zips | Index files at top level; README test steps pass locally |

---

## 4. Open questions for Chris

Updated Dec 2, 2026. Answered questions say **Answered** with the answer. Questions 5 and 6 are still open. The original questions are kept below each answer.

**Grader and data**
1. **Answered (Nov 30, 2026): dropped.** The report card is self-graded only; the 222-shop list isn't used.
   *Original question:* **The 222-shop list.** It covers plumbers, HVAC, electricians and roofers, with no handymen, and every entry is a real business. Should the handyman grader (a) drop the list and be self-graded only (my recommendation, and the simplest fit with "no real customer data"), (b) keep the lookup for those four trades as a secondary option, or (c) drop it now and build a handyman list later?
2. **Answered (Nov 30, 2026): keep $350 as an example, marked `[to confirm]`.**
   *Original question:* **Average job value.** The grader's missed-money slider defaults to $350, which has no source. Should I keep it, marked `[to confirm]`, or do you have a typical handyman job figure?
3. **Answered (Dec 2, 2026): yes.** Score the sample as a fully set-up customer. Google profile, reviews and missed-call answers are assumed; website and booking are read from the built site.
   *Original question:* **The "90+ on our own grader" check (Phase 2).** The site itself can earn only website (25) and booking (20) points. Missed-call text-back (15) comes from HighLevel, and Google profile (20) and reviews (20) depend on the business. I plan to score the sample as a fully onboarded customer: site plus text-back, with fictional profile and review answers stated in `_sample.json`. Is that what you meant?

**Hosting and pricing**
4. **Answered (Dec 2, 2026): GrowBig (unlimited websites).** Client sites can live on Chris's SiteGround account.
   *Original question:* **SiteGround plan.** Which plan are you on? StartUp allows 1 website; GrowBig and GoGeek allow unlimited sites. One site per client affects both the deploy steps and the cost model. Should the client sites also live on your account, or on the customer's own hosting?
5. **Still open.** For now the lower tier shows as "coming later", price `[to confirm]` (Nov 30 default).
   *Question:* **The lower tier.** The main plan is already aimed at handymen, so what separates the two tiers? Is "standard" for larger trade shops and "handyman" the lower one, or is it the same audience with fewer features (for example, no monthly report or fewer Google profile posts)? And what's the working price for the lower tier, or should it be `[to confirm]`?
6. **Still open.** Shown as `[to confirm]` on the FAQ and in the draft agreement for now.
   *Question:* **Open policies from the objection sheet:** cancel notice after the minimum, early-cancel terms, who owns the website build, and what happens to the texting number when a customer leaves. These go on the FAQ and into the draft agreement. I'll show them as `[to confirm]` until you decide.
7. **Answered (Dec 2, 2026): each customer buys their own domain, in their own name, with Chris helping.**
   *Original question:* **Domains.** The objection sheet says the customer's domain is registered in their name. Who buys it during onboarding, you or the customer, and should the template assume a custom domain or a subdomain of yours at first?

**Copy and identity**
8. **Answered (Nov 30, 2026): general wording, no brand names, with a photo slot.**
   *Original question:* **About page claims.** I'll use "20 years in marketing" and "helped dozens of local companies" as written in your brief. Can I name the kinds of businesses or brands, or keep it general? Do you want a photo slot (placeholder) on the about page?
9. **Answered (Dec 2, 2026): not final yet.** "Callback Crew" stays the working name. It lives in one config value (`src/config/site.json`, `brand`), so it can change everywhere at once.
   *Original question:* **Brand name and domain.** Is "Callback Crew" final enough to put in the header and logo mark, and should I add `[DOMAIN]` for it, as you listed?
10. **Answered (Dec 2, 2026): keep Owner.com off the site entirely.** Internal shorthand only.
   *Original question:* **"Owner.com for handymen."** I'll keep that as internal shorthand only, not on the site, and won't mirror its layout, copy or flow. OK?

**Working setup**
11. **Answered (Dec 2, 2026): Chris doesn't use the terminal.** Claude runs builds and checks and sends previews in the app. Nothing needs installing on Chris's Mac.
   *Original question:* **Where you preview.** I'm running in a cloud container, not on your Mac. PHP 8.3 is already here, so I can run `php -S localhost:8000 -t dist/<site>` and check pages myself. On your Mac: macOS hasn't included PHP since Monterey (12), so `php -v` will probably say "command not found." The usual fix is Homebrew's `brew install php`. I won't install anything, and you don't need it until you want to preview locally.
12. **Answered (Dec 1, 2026): approved.** Claude pushes to the working branch `claude/exciting-cannon-fgito7` at the end of each phase (GitHub backup only; nothing published).
   *Original question:* **Pushing.** Your rule says never push unless you say so. This container is temporary, though, so commits that aren't pushed are lost when the session ends. May I push to the working branch `claude/exciting-cannon-fgito7` on your `callbackcrew` repo at the end of each phase? That only backs up code on GitHub and publishes nothing. If not, I'll commit locally only, and you can say "push" when you want it saved.

---

## 5. Font pairings

**Chosen (Nov 30, 2026): option 3, Schibsted Grotesk for headings + Hanken Grotesk for body.**

**Client sites (Dec 2, 2026):** each client picks any one of the three pairs: sturdy (Schibsted + Hanken), friendly (Bricolage + Figtree) or classic (Fraunces + Instrument Sans). The marketing site uses Schibsted + Hanken.

All are free on Google Fonts and avoid the banned defaults. A preview image is in the chat.

1. **Bricolage Grotesque (headings) + Figtree (body).** Bricolage has a warm, slightly hand-cut character that feels local and human, and Figtree is round, friendly and easy to read on a phone. *My pick:* it's the closest to the clean, Stripe-like look while still feeling warm.
2. **Fraunces (headings, soft setting) + Instrument Sans (body).** A soft old-style serif reads neighborly and trustworthy, like a well-made hometown storefront sign, and Instrument Sans keeps forms and numbers crisp. Warmest of the three, slightly less "tech."
3. **Schibsted Grotesk (headings) + Hanken Grotesk (body).** A plain-spoken, newspaper-born grotesk over the body face the reference grader already uses. Most understated and no-nonsense; the least personality.
