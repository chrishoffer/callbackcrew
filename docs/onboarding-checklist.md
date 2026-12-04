# New client onboarding: the 7-day checklist

From signed agreement to a live site, a working missed-call text-back and review requests. Every step has one owner:

- **Chris:** you, by hand (accounts, calls, approvals)
- **Claude:** work done in this project (building the site, drafting text wording, checking things). Claude can't log into SiteGround, HighLevel, HubSpot, Google or Stripe, make calls or send messages. Claude preps the files and sends previews in the chat; you do the clicks and the sending.
- **Customer:** the handyman

You never need the terminal for any of this. Where a step needs a file from one of your accounts, you download it and drop it into the chat; where a step needs something built or checked, you ask Claude.

A step with two owners (for example **Chris + Customer**) is done together, usually on the setup call.

> **The one thing that doesn't fit in 7 days:** business texting has to be registered with the phone carriers (A2P 10DLC) before texts are reliably delivered. It can take days to a few weeks. Start it on day 1. The site, Google profile, booking and call forwarding all go live on schedule; the text-back is switched on the day registration is approved. Tell the customer this up front.

Tools: HighLevel runs the customer's text-back, review requests and booking (see [highlevel-client-setup.md](highlevel-client-setup.md)). Your own lead tracking stays in HubSpot.

---

## Day 0: signed

| Day | Step | Owner | Done when |
|---|---|---|---|
| 0 | Chris sends the agreement from the PandaDoc template; the customer signs; Chris sends the "start your plan" link (`start.html`) or the Stripe Payment Link; the customer pays (steps in [billing.md](billing.md)) | Chris + Customer | PandaDoc shows Completed and the signed PDF is saved; Stripe shows the first payment and an active subscription |
| 0 | Send the setup form link (`intake.html` on your site) and book a 30-minute setup call for day 2 or 3 | Chris | Customer has the link and a call time |
| 0 | Fill in the setup form. No passwords, ever | Customer | Lead email arrives; row in `leads/intake.csv` |

## Day 1: accounts and registration

| Day | Step | Owner | Done when |
|---|---|---|---|
| 1 | Download `leads/intake.csv` from SiteGround File Manager (Site Tools → Site → File Manager, in the site's `leads` folder) and drop it into the chat with Claude | Chris | Claude has the file |
| 1 | Draft `clients/<slug>.json` from the intake row with the converter (`tools/intake_to_client.py`) and send Chris the list of open items | Claude | Draft config and its `.private.json` exist; open items listed in the chat |
| 1 | Go through the open items; tell Claude what you know from the intake and your notes | Chris | Claude has filled them in; only items needing the customer remain |
| 1 | Create the customer's HighLevel sub-account and buy a local phone number in it | Chris | Sub-account exists; number assigned (pick a 513/859 number) |
| 1 | Start A2P 10DLC registration in HighLevel for the customer's business (legal name, EIN or sole-proprietor details, address, sample messages from the standard templates in `highlevel-client-setup.md`, since the customer approves their own wording on day 3) | Chris | Brand and campaign submitted; date noted. If the approved wording differs a lot, update the samples |
| 1 | Domain: if they own one, note the registrar; if not, help them register it **in their own name** | Chris + Customer | Domain decided; customer is the registrant |

## Day 2: site, Google and text wording

| Day | Step | Owner | Done when |
|---|---|---|---|
| 2 | Build the site from the template; check it at phone width (375 px); score it on the report card rubric; send Chris a preview in the chat | Claude | `python3 build.py clients/<slug>.json` passes; website section earns 21/25 (the last 4 come with https at go-live); booking shows the call-or-text placeholder until day 4; Chris has the preview |
| 2 | Invite Chris as a manager on the Google Business Profile (customer stays owner) | Customer | Invite accepted |
| 2 | Google profile clean-up: hours, phone, service area, categories, services, a few real photos. Phone must match the website | Chris | Profile matches the site; changes saved |
| 2 | Get the Google review link (Profile → "Ask for reviews") and paste it into the chat with Claude | Chris | Claude confirms `review_link` is set in the client config |
| 2 | Draft the handyman text wording from `highlevel-client-setup.md` with the customer's name and callback time filled in ([booking link] gets the real link once the calendar is built on day 4) | Claude | Every message checked at one text segment |

## Day 3: setup call (30 minutes)

| Day | Step | Owner | Done when |
|---|---|---|---|
| 3 | Walk through the draft site preview on their phone; collect fixes | Chris + Customer | Change list noted and sent to Claude in the chat |
| 3 | Set up call forwarding on the number customers call (codes below). Forward to the HighLevel number, only when unanswered or busy | Chris + Customer | Forwarding code accepted by the phone |
| 3 | Approve the text wording: missed-call texts, review request, confirmations (in their voice, their callback time) | Customer | Customer says "yes" to each message, in writing (text or email is fine) |
| 3 | Collect EIN or sole-proprietor details for texting registration if not done day 1 (by phone, never by email) | Chris + Customer | Registration has what it needs |

## Day 4: HighLevel workflows

| Day | Step | Owner | Done when |
|---|---|---|---|
| 4 | Build the booking calendar in the sub-account; copy its embed code and paste it into the chat with Claude | Chris | Calendar takes a test booking; Claude confirms `booking_embed` is set in the client config |
| 4 | Build the missed-call text-back workflow with the approved wording (left OFF until texting is approved) | Chris | Workflow saved, not published |
| 4 | Build the review request workflow and decide how a job gets marked done (tag from the phone app, or their job software) | Chris + Customer | Customer knows the one tap that marks a job done |

## Day 5: changes and final build

| Day | Step | Owner | Done when |
|---|---|---|---|
| 5 | Apply the customer's change list; rebuild; re-check at phone width; send Chris the new preview and the upload zip | Claude | Build passes with the real calendar embed; site earns 41/45 site points (45/45 once https is on at go-live); changes visible; Chris has the preview and zip |
| 5 | Send the customer the new preview; final look and sign-off on the site | Chris + Customer | Customer says it's good to go |

## Day 6: go live (site)

| Day | Step | Owner | Done when |
|---|---|---|---|
| 6 | Point the domain at SiteGround (copy the customer's email records first), wait until it opens, install SSL, then upload the zip Claude sent in File Manager ([deploy-siteground.md](deploy-siteground.md), section 9) | Chris | Site loads on https on a phone |
| 6 | Put the website address on the Google profile | Chris | Profile links to the new site |

## Day 7: go-live test

| Day | Step | Owner | Done when |
|---|---|---|---|
| 7 | Test call: call the business number from another phone and let it ring out | Chris + Customer | Call forwards to the HighLevel number |
| 7 | If texting is approved: publish the text-back workflow and repeat the test call; the text should arrive within a minute | Chris | Text received on the test phone; reply lands with the customer |
| 7 | Reply STOP from the test phone; confirm the opt-out message and nothing after it | Chris | Opt-out works |
| 7 | Mark a test job done; confirm the review request arrives with the right link | Chris + Customer | Review request received; link opens their Google review box |
| 7 | Book a test appointment from the live site | Chris | Booking shows in the calendar |
| 7 | Send Claude the live site address and, from the Google profile, the star rating and review count | Chris | Claude has all three |
| 7 | Take a report card baseline: score the site (the same build that went live) and record the Google numbers Chris sent | Claude | Baseline saved for the first monthly report |
| 7 | Tell the customer what's live, what's waiting on texting approval, and when the first monthly report comes | Chris | Message sent |

---

## Call forwarding codes

Forward the number customers call to the customer's HighLevel number **only when unanswered or busy**, so they can still pick up normally. This is done on the setup call (day 3), on the customer's own phone, with you walking them through it:

1. The customer opens the phone app on the phone that has the business number.
2. They type the code plus the 10-digit HighLevel number and press call.
3. They should hear a confirmation tone or see a "forwarding on" message, then the call ends.
4. You test it with a real call afterward (day 7).

| Phone company | Turn on (unanswered / busy) | Turn off | Source |
|---|---|---|---|
| Verizon (cell) | `*71` + number | `*73` | Verizon support: Conditional Call Forwarding (No Answer/Busy Transfer) |
| T-Mobile (and Metro) | No answer: `**61*1` + number `#`. Busy: `**67*1` + number `#`. Unreachable: `**62*1` + number `#` | `##61#`, `##67#`, `##62#` | T-Mobile support: self-service and short codes |
| AT&T (cell) | Usually the same codes as T-Mobile (`**61*1`…`#`, `**67*1`…`#`) **[to confirm with AT&T: not on AT&T's own pages]** | `##61#`, `##67#` | Third-party guides only |
| AT&T home phone (landline) | No answer: `*92` + number. Busy: `*90` + number | `*93#`, `*91#` | AT&T home phone support |
| Spectrum Mobile, Xfinity Mobile, Visible | Often Verizon's `*71` (they run on Verizon) **[to confirm with the carrier]** | `*73` | Unverified |
| Other landlines (altafiber, Spectrum home) | Varies **[look up the carrier's busy / no-answer forwarding]** | | |
| Internet phone apps (RingCentral, Ooma, etc.) | In the app's call handling: "if no answer, forward to" the HighLevel number | In the app | Each app's settings |
| Google Voice | No "only when unanswered" forwarding. Talk it through on the setup call | | |

Codes change and some plans block them. If a code fails, the customer calls the carrier (they're the account holder; you can be on the line) and asks for "conditional call forwarding, no answer and busy, to this number." On iPhone and Android, the carrier's code is more reliable than the phone's settings menu, which often forwards every call.

---

## After go-live

- **Weekly for the first month (you):** glance at the HighLevel conversations for the customer: texts going out, replies landing.
- **Monthly (you, then Claude):** export the month's numbers from HighLevel and drop the file into the chat. Claude builds the "calls we saved you" report and sends back a one-page PDF ([monthly-report.md](monthly-report.md)); you send it to the customer. You also do one Google post and add any new photos.
- **If texting registration is still pending after 2 weeks (you):** check its status in HighLevel and answer any carrier questions the same day.
- **Site changes (you, then Claude):** tell Claude what to change; Claude rebuilds and sends a preview and a new upload zip; you upload it in SiteGround File Manager.
