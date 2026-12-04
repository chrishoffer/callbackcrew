# Master brief (Chris's original prompt)

Saved word for word so the agent team can check work against it. **Decisions made since** are listed at the bottom; where they differ from the brief, the decision wins.

---

# Project: Callback Crew, done-for-you websites and lead follow-up for Cincinnati handymen

You are helping me (Chris, an independent marketing consultant in Cincinnati) build a productized service modeled on Owner.com, but for local handymen instead of restaurants. One flat monthly plan, done for us to run, with a free "report card" grader as the front door.

The package each customer gets:
- A fast website with online booking
- Google Business Profile upkeep (done by us by hand, not by code)
- Missed-call text-back (runs in HighLevel)
- Review requests by text after each job (runs in HighLevel)
- A monthly "calls we saved you" report
Working price: $450/month, $0 setup, 6-month minimum. Keep the price in ONE config value so I can change it everywhere at once; I may add a lower handyman tier.

## Ground rules (follow these every time)
1. Build locally only. Never deploy, upload, or push anywhere unless I say so in this chat.
2. Never send a real email or text, never call a real API that costs money, never create accounts, never buy anything. Anything that would send or charge runs in a dry-run mode that only logs what it would have done.
3. Use placeholders for everything I haven't given you: [DOMAIN], [BUSINESS_PHONE], [BUSINESS_EMAIL], [LEAD_INBOX], [FROM_EMAIL], [HIGHLEVEL_CALENDAR_EMBED], [HIGHLEVEL_WEBHOOK_URL], [STRIPE_PAYMENT_LINK_STANDARD], [STRIPE_PAYMENT_LINK_HANDYMAN]. Keep a list of every placeholder in PLACEHOLDERS.md.
4. Secrets (API keys, webhook URLs, SMTP passwords) go in .env only. Add .env to .gitignore, commit a .env.example with blank values, and never print secrets.
5. No real customer data. Sample businesses are fictional, with 555 phone numbers, and sample reviews are labeled as samples.
6. Prefer zero dependencies: plain HTML, CSS, vanilla JavaScript and PHP 8. If you think a package is truly needed, ask me first and say why.
7. Use git. Commit at the end of each phase with a clear message.
8. Ask me before anything that would cost money, publish something, or touch a real account.

## Reference files (in ./reference, from earlier work)
- research/competitor-scan.md and research/unit-math.md: competitors, prices, cost model (unit_math.py recomputes it)
- copy/objection-sheet.md, copy/outreach-drafts.md, copy/text-back-scripts.md: sales answers and text wording
- check-page/siteground/: a working SiteGround page with a PHP form handler (send.php, config.php, .htaccess, README.md). REUSE this pattern for all forms: honeypot field, 3-second minimum, rate limit, email to the lead inbox, CSV backup in a protected leads/ folder.
- grader/page.src.html and grader/NOTES.md: the handyman report card (score out of 100: website 25, booking 20, Google profile 20, reviews 20, missed-call follow-up 15). This becomes the front door of the main site.
- check-page/shops.json and check-page/sprite.svg: 222 local shops checked Nov 10, 2026, and the icon sprite
- demo-site/index.html and demo-site/NOTES.md: a sample trades website (fictional Taylor Creek Plumbing) to learn from for the client template
Read all of these before planning. Reuse what works; don't copy anything that claims a real business result.

## Tech stack
- Static HTML/CSS/JS pages plus PHP 8 form handlers, hosted on my existing SiteGround plan. No database: email plus CSV backup.
- A small build script (Python 3, standard library only) that assembles pages from shared partials and per-client JSON config files into a dist/ folder, and makes an upload zip per site.
- HighLevel (agency account, I set it up) is the engine for text-back, review requests, booking calendar and the lead inbox. On our pages, connect to it only through (a) its calendar/form embed snippet, as placeholders, and (b) an optional webhook from send.php to [HIGHLEVEL_WEBHOOK_URL], off by default and dry-run until I turn it on. Write the HighLevel workflows (text-back, review request, lead follow-up) as step-by-step setup docs I can click through, not code.
- Stripe: Payment Links only (placeholders). No card handling in our code.
- Local preview: php -S localhost:8000 -t dist/<site>. Tell me if PHP isn't installed on my Mac and how to get it before installing anything.

## Design rules
- Look: Stripe-style (my pick for the grader): lots of white space, crisp cards, soft gradients used sparingly, clear type hierarchy. Style inspiration only; no Stripe logos, names or exact assets.
- Fonts: warm, friendly and plain-spoken, but not overused defaults (no Inter, Roboto, Open Sans, Montserrat, Poppins). Suggest 2 or 3 pairings from Google Fonts with a one-line reason each and let me pick before you build Phase 1.
- Sentence case everywhere. No ALL-CAPS headings.
- Cincinnati local flair (neighborhood names, West Side / East Side, river towns, local service areas), without cliches.
- No clipart or stock-looking illustrations. Use clean line icons from the reference sprite and dynamic modules: score dials, animated counters, before/after toggles, a missed-call timeline.
- Mobile first; handymen and their customers are on phones. Fast: no page over 300 KB before images.
- Accessible: real contrast, labels on every field, keyboard friendly.

## Copy voice (mine, not an agency's)
Use these ideas in my plain words: contractors focus on delivering, not being found. I'm a local Cincinnati marketer with 20 years of experience who has helped dozens of local companies. This is a helping hand without breaking the bank. It's not a crazy platform: a few hundred a month, hands off. When you can't pick up, it reaches back out for you, so lost leads stop disappearing.
No hype, no guaranteed rankings or lead counts, no made-up stats or testimonials. Any number on the site must come from the reference files with its source, or be marked [to confirm].

## Repo structure (adjust if you have a better reason, but tell me)
/reference            (read only)
/src/partials         header, footer, shared modules
/src/marketing        the Callback Crew site pages
/src/client-template  the handyman site template
/src/forms            send.php, config.php pattern, .htaccess
/clients/_sample.json one fictional handyman config
/docs                 HighLevel setup, onboarding checklist, report how-to, deploy steps
/build.py             builds dist/ and upload zips
/dist                 output (gitignored)
PLAN.md, PLACEHOLDERS.md, .env.example, README.md

## Build phases (in order; stop after each one and show me)

Phase 0, plan: read /reference, then write PLAN.md (what you'll reuse, what's new, open questions for me) and the font pairing options. Wait for my OK.
Check: PLAN.md lists every reference file you'll reuse and every question you need answered.

Phase 1, marketing site with the grader as front door: home (grader up top), how it works, what you get, pricing (from the one price config), sample results (clearly fictional), about me, FAQ (from the objection sheet), contact/book a 15-minute call. Port the grader from reference/grader into this site, self-graded for now (no Google API), with its lead form posting to send.php.
Check: every page works at 375 px wide; the grader scores a sample handyman correctly against the rubric; the form shows "not switched on yet" while config placeholders are blank; no console errors.

Phase 2, reusable handyman client template: one JSON config per customer (name, services, towns served, hours, phone, booking embed, review link, colors, photos) builds a full site: home, services, service area, reviews, book now. Include a tap-to-call button, a text-us option, hours, and the booking embed placeholder. Build _sample.json as a fictional handyman.
Check: python3 build.py builds the sample site and its upload zip; swapping the config changes name, colors and services everywhere; it scores 90+ on our own grader rubric.

Phase 3, lead capture and follow-up: send.php emails each grader or contact lead to [LEAD_INBOX] and saves a CSV backup; optional dry-run webhook to HighLevel. Write docs/lead-follow-up.md: the email and text sequence (in my voice) to set up in HighLevel, with the booking link for a 15-minute call.
Check: a test submission locally writes the CSV and logs the would-be email in dry-run; leads/ and config.php return 403 in the browser.

Phase 4, onboarding: an intake form page (business details, services, towns, hours, logins they'll share, photos, call-forwarding carrier) using the same form pattern, and docs/onboarding-checklist.md: a 7-day setup checklist (site from template, Google profile, call forwarding codes by carrier, 10DLC texting registration, review link, go-live test call).
Check: intake form validates required fields and never asks for passwords in plain fields; checklist has an owner (me, Claude, or the customer) on every step.

Phase 5, monthly "calls we saved you" report: a one-page printable HTML report built from a CSV I export from HighLevel (missed calls, texts sent, replies, bookings, reviews requested and received). Visual: big headline numbers, simple charts, bold color blocks.
Check: build from a fictional sample CSV; prints cleanly to one page; every number traces to the CSV.

Phase 6, billing: wire pricing buttons to the Stripe Payment Link placeholders; write docs/billing.md for how I create the products and links in Stripe myself, and a plain-English customer agreement draft marked DRAFT, needs lawyer review.
Check: no card fields anywhere in our code; every buy button points to a placeholder.

Phase 7, deploy kit: docs/deploy-siteground.md (subdomain or new domain, File Manager upload, SSL, test steps), built from reference/check-page/siteground/README.md, plus one upload zip per site. Do not upload anything.
Check: zips contain index files at the top level; README test steps pass locally.

Later, only if I ask: live grader lookup with the Google Places API (costs money past the free tier; needs my key).

## How to work with me
- Start with Phase 0 and wait for my OK.
- After each phase: tell me what you built in a few lines, how to preview it, and which placeholders are still open.
- If something in these instructions conflicts, ask me rather than guess.

---

## Decisions made since (these win where they differ)

| Date | Decision |
|---|---|
| Nov 30, 2026 | Fonts: Schibsted Grotesk (headings) + Hanken Grotesk (body). |
| Nov 30, 2026 | Phase 1 defaults: report card is self-graded only (the 222-shop list isn't used: no handymen on it, all real businesses); $350 example job value marked [to confirm]; lower tier shown as "coming later" with price [to confirm]; cancel/ownership policies [to confirm]; general about-page wording with a photo slot. |
| Dec 1, 2026 | Pushing to the working branch `claude/exciting-cannon-fgito7` at the end of each phase is approved (GitHub backup only; nothing published). |
| Dec 1, 2026 | **Tools: HubSpot (Chris's low paid Marketing Hub tier) runs Chris's own leads; HighLevel runs only the client sites** (text-back, review requests, booking). This replaces the HighLevel lead webhook and lead inbox: `[HIGHLEVEL_WEBHOOK_URL]` is retired, and send.php's optional push goes to HubSpot instead (off and dry-run by default). Chris's 15-minute call calendar is a HubSpot meetings link/embed (`[HUBSPOT_MEETINGS_LINK]`, `[HUBSPOT_MEETINGS_EMBED]`); client booking stays `[HIGHLEVEL_CALENDAR_EMBED]`. |
| Dec 1, 2026 | Leads go into HubSpot by hand for now (Option A); the automatic HubSpot form push is built and off. |
| Dec 2, 2026 | Chris doesn't use the terminal. Claude runs builds and checks and sends previews, screenshots and PDFs in the app. |
| Dec 2, 2026 | The Phase 2 "90+ on our grader" check scores the sample as a fully set-up customer: Google profile, reviews and missed-call answers are assumed; website and booking are read from the built site. |
| Dec 2, 2026 | SiteGround plan is GrowBig (unlimited websites), so client sites can live on Chris's account. |
| Dec 2, 2026 | Domains: each customer buys their own domain in their own name, with Chris helping. |
| Dec 2, 2026 | "Callback Crew" is not final yet. It stays the working name, kept in one config value (`src/config/site.json`, `brand`). |
| Dec 2, 2026 | Owner.com stays off the site entirely; internal shorthand only. |
| Dec 2, 2026 | Client sites may use any of the three font pairs, and each client picks theirs: sturdy (Schibsted Grotesk + Hanken Grotesk), friendly (Bricolage Grotesque + Figtree) or classic (Fraunces + Instrument Sans). The marketing site uses Schibsted + Hanken. |
| Dec 2, 2026 | Billing flow (option A): no public pay button. Prospects book a 15-minute call; Chris sends the customer agreement from a PandaDoc template for e-signature; only after it's signed does the customer get the Stripe Payment Link (`[STRIPE_PAYMENT_LINK_STANDARD]`), on a private "start your plan" page (not in the menu, noindex) or in the email. Stripe's "agree to terms" checkbox is turned on as a backup. Claude doesn't create anything in Chris's PandaDoc or Stripe accounts. |
| Dec 3, 2026 | Report card grade bands are A 85+, B 70+, C 55+, D 40+, F below 40 (were 90/80/70/60), and every verdict is respectful ("Good work, but customers can't easily reach you" instead of "Hard to find and hard to book"). Set after scoring the 222 real shops: with the old bands a typical 4.9-star shop graded D or F. Points per section unchanged. `tests/calibration.test.js` keeps a typical well-reviewed shop at C/D and a well-run one at B. |
| Dec 4, 2026 | Report card grades for the visitor: a website field on the start form; the server reads their site (free) and fills the website and booking answers with evidence. Only what a site can't show is asked. |
| Dec 4, 2026 | Google lookup (star rating, review count, whether Google's phone matches the website) is built but OFF until Chris adds his own Google key (Places API Text Search, Enterprise level: 1,000 free a month then about $35 per 1,000, checked Dec 4, 2026; monthly cap defaults to 900). The key goes in .env through a secure form, never in chat or code. (Updated Dec 4: Chris pastes it into .env himself in SiteGround's File Manager.) |
| Dec 4, 2026 | Missed calls stay one question, and the report card offers a free after-hours test call ("Want us to test it?"), which feeds Chris's hand-done full report. Chris makes the calls himself. |
