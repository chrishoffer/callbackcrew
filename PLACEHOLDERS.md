# Placeholders

Every value Chris hasn't given yet. (`[PLACEHOLDER]` in docs means "any of these".) **Tools:** HubSpot runs Chris's own leads; HighLevel runs only the client sites (text-back, review requests, booking). Placeholders look like `[NAME]` in code and docs. Secrets marked **.env** go only in `.env` (never in a committed file). Each row lists the phase where it is first used.

| Placeholder | What it is | Where it lives | First used | Status |
|---|---|---|---|---|
| `[DOMAIN]` | Callback Crew's own domain | `src/config/site.json` | Phase 1 | open |
| `[BUSINESS_PHONE]` | Chris's business phone shown on the site | `src/config/site.json`, `config.php` | Phase 1 | open |
| `[BUSINESS_EMAIL]` | Public contact email shown on the site | `src/config/site.json`, `config.php` | Phase 1 | open |
| `[LEAD_INBOX]` | Inbox that receives every lead email | **.env** | Phase 1 | open |
| `[FROM_EMAIL]` | Sending address on the same domain as the site | **.env** | Phase 1 | open |
| `[HIGHLEVEL_CALENDAR_EMBED]` | Each client's HighLevel booking calendar embed (client sites only) | `clients/*.json` `booking_embed` | Phase 2 | open per client |
| `[GOOGLE_REVIEW_LINK]` | Each client's Google review link | `clients/*.json` `review_link` | Phase 2 | open per client |
| `[CLIENT_DOMAIN]` | Each client's domain (sample uses `dentridge.example`) | `clients/*.json` `domain` | Phase 2 | open per client |
| `[CLIENT_EMAIL]` | A client's public email, if they want one on their site (optional; hidden until filled in) | `clients/*.json` `email` | Phase 2 | open per client |
| `[HUBSPOT_MEETINGS_LINK]` | Share link to your 15-minute call scheduler in HubSpot (for texts and emails) | `docs/lead-follow-up.md` | Phase 3 | open |
| `[HUBSPOT_MEETINGS_EMBED]` | HubSpot meetings embed code for the contact page | `src/config/site.json` `calendar_embed` | Phase 1 | open |
| `HUBSPOT_PORTAL_ID`, `HUBSPOT_FORM_GRADER`, `HUBSPOT_FORM_CONTACT` | Only for the optional HubSpot form push (Option B, off) | **.env** | Phase 3 | not needed for Option A |
| `[MAILING_ADDRESS]` | Physical mailing address required at the bottom of marketing emails | `docs/lead-follow-up.md` | Phase 3 | open |
| `[REPORT_TURNAROUND]` | How fast the full hand-done report goes out (guess: 2 business days) | `docs/lead-follow-up.md` | Phase 3 | to confirm |
| `[STRIPE_PAYMENT_LINK_STANDARD]` | Stripe Payment Link, standard plan | `src/config/site.json` | Phase 6 | open |
| `[OWNER_PHOTO]` | A plain, friendly photo of Chris for the about page | about page photo slot | Phase 1 | open |
| `[STRIPE_PAYMENT_LINK_HANDYMAN]` | Stripe Payment Link, lower handyman tier | `src/config/site.json` | Phase 6 | open |

## Retired placeholders

| Placeholder | Retired | Why |
|---|---|---|
| `[HIGHLEVEL_WEBHOOK_URL]` | Dec 1, 2026 | Chris's own leads go to HubSpot, not HighLevel. The optional push now goes to HubSpot (`HUBSPOT_PORTAL_ID`, `HUBSPOT_FORM_GRADER`, `HUBSPOT_FORM_CONTACT` in `.env`), off by default. |
| `[HIGHLEVEL_BOOKING_LINK]` | Dec 1, 2026 | Chris's 15-minute call link is `[HUBSPOT_MEETINGS_LINK]`. |

## Values marked [to confirm]
Text or numbers that need Chris's decision or a source before going live. Listed here as they're added.

| Item | Where | Why |
|---|---|---|
| Average handyman job value (grader slider default, $350) | home page grader | No sourced figure (PLAN.md question 2) |
| Lower tier price and contents | `src/config/site.json` | PLAN.md question 5 |
| Cancel notice, early-cancel terms, website ownership, texting number on cancel | FAQ, pricing, agreement | PLAN.md question 6 |
| Usual reply time after a contact form ("within one business day") | contact page thank-you | Your call |
| Lower tier name ("Handyman starter" is a working name) | `src/config/site.json` | PLAN.md question 5 |
| Sample client: minimum job or trip charge, "licensed where required" wording | `clients/_sample.json` | Fictional sample; each real client fills these in |
| Call forwarding codes for AT&T cell and Verizon-network carriers (Spectrum, Xfinity, Visible) | `docs/onboarding-checklist.md` | Only third-party sources; confirm with the carrier on the first setup call |
| Which HighLevel export gives the monthly report counts; Jobber/Housecall Pro integration for review requests | `docs/highlevel-client-setup.md` | Check in HighLevel when setting up the first client |
| Booking appointment length per client (60 minutes is a guess) | `docs/highlevel-client-setup.md` | Ask each client |
| Which HighLevel exports give the monthly counts (call log, conversations, calendar, reviews) and their column names | `docs/monthly-report.md` | Check on the first customer; the report accepts other column names |
