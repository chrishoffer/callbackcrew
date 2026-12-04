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
| `[STRIPE_PAYMENT_LINK_STANDARD]` | Stripe Payment Link, standard plan. Chris creates it in Stripe (`docs/billing.md`, section 4) and pastes it into the chat; Claude sets it and rebuilds. Used only on the private "start your plan" page (`start.html`) and in Chris's emails after the agreement is signed. Never a public button | `src/config/site.json` `plans.standard.stripe_link` | Phase 6 | open |
| `[OWNER_PHOTO]` | A plain, friendly photo of Chris for the about page | about page photo slot | Phase 1 | open |
| `[STRIPE_PAYMENT_LINK_HANDYMAN]` | Stripe Payment Link, lower handyman tier (not live). Same rules as the standard link when it is: `start.html` and emails only | `src/config/site.json` `plans.handyman.stripe_link` | Phase 6 | open |
| `[AGREEMENT_TERMS_URL]` | Web address of the agreement terms. Set once in Stripe (Settings → Public details → Terms of service) for the Payment Link's "agree to terms" checkbox; also the PandaDoc variable `[Agreement.TermsURL]`. Where the page lives is not decided | Stripe account settings; `docs/agreement-pandadoc.md` | Phase 6 | open, to confirm |
| `[PROVIDER_LEGAL_NAME]` | Chris's legal business name for the agreement (the brand name isn't final). PandaDoc variable `[Sender.LegalName]` | `docs/agreement-draft.md`, `docs/agreement-pandadoc.md` | Phase 6 | open |
| `GOOGLE_PLACES_API_KEY` | Chris's own Google key for the report card's Google lookup (Places API (New)). Secret, optional: **blank means the lookup is off** and the report card asks the Google questions. Chris makes it (`docs/google-lookup.md`) and pastes it into the site's `.env` himself in SiteGround's File Manager (`docs/deploy-siteground.md` section 6), never in chat, email or code | **.env** (where: `docs/deploy-siteground.md` section 6) | Report card lookup (Dec 4, 2026) | optional, off |
| `GOOGLE_PLACES_MONTHLY_CAP` | Most Google lookups per month; lookups stop when it's reached. `0` turns lookups off without removing the key | **.env** | Report card lookup (Dec 4, 2026) | default 900 (under Google's 1,000 free Enterprise calls a month) |

### Agreement merge fields (filled per customer)

Filled in for each customer when Chris sends the agreement. Plan values always come from `src/config/site.json` (ask Claude for the current values) so the agreement never disagrees with the site. Plain draft names are in `docs/agreement-draft.md`; PandaDoc names are in `docs/agreement-pandadoc.md` **[to confirm field names in PandaDoc]**.

| Draft placeholder | PandaDoc variable | Filled from | First used | Status |
|---|---|---|---|---|
| `[PLAN_PRICE]` | `[Plan.Price]` (custom) | site config `plans.standard.price` (currently 450, to confirm) | Phase 6 | per customer |
| `[SETUP_FEE]` | `[Plan.SetupFee]` (custom) | site config `plans.standard.setup` (currently 0) | Phase 6 | per customer |
| `[MIN_MONTHS]` | `[Plan.MinMonths]` (custom) | site config `plans.standard.min_months` (currently 6) | Phase 6 | per customer |
| (plan name) | `[Plan.Name]` (custom) | site config `plans.standard.name` | Phase 6 | per customer |
| `[CLIENT_LEGAL_NAME]` | `[Client.Company]` (built in) | Customer's legal business name | Phase 6 | per customer |
| `[CLIENT_SIGNER_NAME]` | `[Client.FirstName]` `[Client.LastName]` (built in) | Person signing for the customer | Phase 6 | per customer |
| (none) | `[Client.Email]` (built in) | Customer's email | Phase 6 | per customer |
| `[PROVIDER_LEGAL_NAME]` | `[Sender.LegalName]` (custom) | Chris's legal business name | Phase 6 | open |
| (Chris's name) | `[Sender.FirstName]` `[Sender.LastName]` `[Sender.Email]` (built in) | Chris's PandaDoc profile | Phase 6 | set once |
| `[AGREEMENT_TERMS_URL]` | `[Agreement.TermsURL]` (custom) | See row above | Phase 6 | open |
| (signature fields) | Signature, Date, Text fields for roles Client and Sender | Dragged into the template once | Phase 6 | set once |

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
| Plan price before creating the Stripe price (site config says 450) | `docs/billing.md` section 2 | Must match `plans.standard.price` |
| Stripe fees (card 2.9% + $0.30, Billing 0.7%, ACH 0.8% capped at $5) and ACH for subscriptions | `docs/billing.md` sections 4 and 9 | Read Nov 10, 2026 in `unit-math.md`; check Stripe's pricing page |
| Stripe and PandaDoc menu names and settings (business name field, terms checkbox, payment methods, customer portal, retries, cancel) | `docs/billing.md` | Menus change; check in your account |
| Customer portal: cancel off, plan switching off; what happens after failed retries | `docs/billing.md` section 5 | Your call |
| Days late before pausing service; price-change notice | agreement drafts, section 5 | Your call, then lawyer |
| Who carries texting-law risk; data export and delete window on cancel; liability cap; governing law Ohio; taxes | agreement drafts, sections 9 to 12 | Lawyer |
| PandaDoc variable names and the plan needed for templates, custom variables and redirect after signing | `docs/billing.md` section 7, `docs/agreement-pandadoc.md` | Check in PandaDoc; cost: check |
| Google Places prices: rating, review count and phone bill Text Search at the Enterprise level, 1,000 free a month then about $35 per 1,000 (checked Dec 4, 2026); cap defaults to 900 | `docs/google-lookup.md` section 2 | Glance at Google's pricing page again when turning the lookup on |
| Google Cloud menu names (project picker, Billing, APIs & Services, Credentials, Budgets & alerts) | `docs/google-lookup.md` | Menus change; check in your account |
| Whether SiteGround gives the site a fixed outgoing IP (for the key's IP restriction) | `docs/google-lookup.md` section 4, step 13 | Ask SiteGround support |
| After-hours test-call window (6 pm to 8:30 pm the business's time) | `docs/lead-follow-up.md` step 3a | Your call |
| Address of the "start your plan" page (`start.html`) | `docs/billing.md`, `docs/agreement-pandadoc.md` | https://[DOMAIN]/start.html (built in Phase 6; sent only after signing) |
