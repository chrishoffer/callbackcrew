# Lead follow-up in HighLevel

What happens after someone fills in a form on the Callback Crew site, and how to set it up in HighLevel by clicking through. Everything here is in Chris's voice. Nothing is switched on until you build it and turn it on.

**Two forms feed this:**
- **Report card lead:** someone graded their business and asked for the full, hand-done report (form `grader`).
- **Contact lead:** someone sent a note from the contact page (form `contact`).

**Placeholders used here** (also in PLACEHOLDERS.md): `[HIGHLEVEL_BOOKING_LINK]` (the share link for your 15-minute call calendar), `[BUSINESS_PHONE]`, `[MAILING_ADDRESS]` (required at the bottom of marketing emails), `[REPORT_TURNAROUND]` (how fast you send the full report; "2 business days" is a guess, to confirm).

> HighLevel moves its menus around now and then. The steps below use the names HighLevel used when this was written: Automation, Workflows, triggers and actions. If a label doesn't match, search for it in the workflow builder's action list.

---

## 1. How a lead gets from the site into HighLevel

Every form already does two things on its own, with no HighLevel needed: it **emails you the lead** (to `LEAD_INBOX` in `.env`) and **saves a backup row** in `leads/grader.csv` or `leads/contact.csv` on the server. Pick how the lead gets into HighLevel:

**Chosen (Dec 1, 2026): Option A.** Option B stays off.

| | Option A: by hand (chosen) | Option B: automatic webhook |
|---|---|---|
| How | Lead email arrives; you add the contact in HighLevel and give it a tag | `send.php` posts each lead straight to a HighLevel inbound webhook |
| Cost | Free | HighLevel lists "Inbound Webhook" as a premium trigger, which may be billed per run. **[to confirm on HighLevel's pricing page before switching on]** |
| Effort | About a minute per lead | None after setup |
| Turn on | Nothing to turn on | In `.env`: `HIGHLEVEL_WEBHOOK_ENABLED=1`, `HIGHLEVEL_WEBHOOK_URL=` (the URL HighLevel gives you), and `DRY_RUN=0` |

With a handful of leads a month, Option A is fine. Both options feed the same workflows below: they only differ in the trigger.

### What the webhook sends (Option B)
A flat JSON body, one field per line in HighLevel's mapping screen:

| Field | Example | Map to |
|---|---|---|
| `form` | `grader` or `contact` | Use in an If/Else to pick the workflow |
| `first_name`, `last_name` | `Dale`, `Smith` | Contact first and last name |
| `phone`, `email` | | Contact phone and email |
| `company` | `Dent Ridge Handyman` | Company name |
| `text_ok` | `yes` / `no` | A custom field "Texts OK". **Only text people with `yes`.** |
| `prefer` | `text`, `email`, `call` | A custom field "Reach by" |
| `trade`, `town`, `score`, `grade`, `sections`, `answers` | report card only | Custom fields, so the full report has the answers |
| `message` | contact only | A note on the contact |
| `source`, `submitted` | site and time | Optional |

### Set up Option B (when you decide to)
1. **Automation → Workflows → Create workflow → Start from scratch.** Name it "Site leads: inbound".
2. **Add trigger → Inbound Webhook.** Copy the URL it shows. Treat it like a password.
3. Put that URL in the server's `.env` as `HIGHLEVEL_WEBHOOK_URL`, set `HIGHLEVEL_WEBHOOK_ENABLED=1`, and leave `DRY_RUN=1` for now.
4. Send one test lead from the live site. In dry run, nothing is sent; `leads/dry-run.log` shows the exact JSON. To let HighLevel "see" a sample, set `DRY_RUN=0` for one test lead with your own details, then set it back.
5. **Add action → Create/Update Contact.** Map the fields as in the table above.
6. **Add action → If/Else** on `form`: `grader` → add tag `lead-report-card`; `contact` → add tag `lead-contact`.
7. Save and publish. The tags start the workflows below.

### Set up Option A
1. When a lead email arrives, **Contacts → Add contact**. Copy name, phone, email and business name.
2. Fill in the custom fields "Texts OK" and "Reach by" from the email.
3. Add the tag `lead-report-card` or `lead-contact`. That starts the right workflow.

### Custom fields to create once
**Settings → Custom Fields → Add field:** "Texts OK" (dropdown: yes, no), "Reach by" (dropdown: text, email, call), "Report card score" (number), "Report card grade" (single line), "Report card answers" (multi-line), "Trade", "Town".

---

## 2. Rules every workflow follows

- **Text only if "Texts OK" is yes.** Every workflow checks this before any SMS. People who said no get email or a call from you.
- **First text says who it is and ends with "Reply STOP to opt out."** Later texts in the same thread can skip the STOP line.
- **Quiet hours:** automatic texts and emails go out between 9am and 8pm Eastern only. The instant confirmation is the one exception, because they just asked for it. In each Wait step, use the option to send only within a time window (HighLevel calls this an "advanced window" or similar).
- **Stop when they respond.** In the workflow's **Settings**, turn on **Stop on response**, so a reply or a booking ends the sequence. If they book a call, a separate appointment workflow takes over.
- **One person, one sequence.** Turn off "Allow re-entry" so a second form fill doesn't restart everything.
- **Emails carry your mailing address and a way out:** `[MAILING_ADDRESS]` and "Not interested? Reply 'no thanks' and I won't email again."
- **Never promise a ranking, a number of leads, or a result.**
- **Keep texts to one segment (160 characters, no emoji).** Every text below was checked at one segment with sample values and a 28-character link.

---

## 3. Report card lead: "lead-report-card"

The person asked for the full report. The job here is to say thanks, set expectations, deliver the report, and offer a 15-minute walk-through, then get out of the way.

**Trigger:** Contact tag added → `lead-report-card`.

| Step | When | Channel | Who |
|---|---|---|---|
| 1 | Right away | Email (if email given) | Automatic |
| 2 | Right away | Text (if Texts OK = yes) | Automatic |
| 3 | Right away | Internal notification + task: "Build full report for {{contact.company_name}}", due in `[REPORT_TURNAROUND]` | Automatic, to you |
| 4 | When you finish the report | Email with the report attached or linked | **You, by hand** (then add tag `report-sent`) |
| 5 | 2 days after tag `report-sent` | Text or email | Automatic |
| 6 | 5 days after step 5, if no reply or booking | Email | Automatic, last one |

**Build it:** Automation → Workflows → Create workflow → Start from scratch. Name: "Report card lead".
1. Trigger: **Contact Tag** → added → `lead-report-card`.
2. **Send Email** (step 1). Condition first: **If/Else** "Email is not empty".
3. **If/Else** "Texts OK is yes" → **Send SMS** (step 2).
4. **Internal Notification** (to you) and **Add Task** (step 3).
5. **Wait** → until tag `report-sent` is added (event-based wait), with a timeout of 7 days that notifies you if the report hasn't gone out.
6. **Wait** 2 days, inside 9am to 8pm → step 5 (text if Texts OK = yes and Reach by = text, otherwise email).
7. **Wait** 5 days, inside 9am to 8pm → step 6.
8. **Add tag** `sequence-done`. End.
9. Workflow **Settings**: Stop on response ON, Allow re-entry OFF. Save, then **Test** with your own contact before publishing.

### Step 1: email, right away
**Subject:** Your full report card for {{contact.company_name}} is on the way

> Hi {{contact.first_name}},
>
> Thanks for running the report card for {{contact.company_name}}. You scored {{contact.report_card_score}} out of 100.
>
> I'll put together the full version by hand: the local searches a customer would type, who shows up ahead of you, any listings that disagree on your name, hours or phone, and a short fix list in the order I'd do it. You'll have it within `[REPORT_TURNAROUND]`.
>
> The fix list is yours either way. Use it yourself, hand it to your website person, or ask me about it. No strings.
>
> If you'd rather walk through it together, here's a 15-minute slot: `[HIGHLEVEL_BOOKING_LINK]`
>
> Thanks,
> Chris Hoffer
> Callback Crew · `[BUSINESS_PHONE]`
>
> `[MAILING_ADDRESS]`
> Not interested? Reply "no thanks" and I won't email again.

### Step 2: text, right away (only if Texts OK = yes)
> Hi {{contact.first_name}}, it's Chris at Callback Crew. Got your report card request for {{contact.company_name}}. Full report coming within `[REPORT_TURNAROUND]`. Reply STOP to opt out.

*(Checked with sample values: about 150 characters, one text segment. A very long business name can push it to two.)*

### Step 3: note to you
> New report card lead: {{contact.company_name}} ({{contact.town}}), grade {{contact.report_card_grade}} ({{contact.report_card_score}}). Reach by: {{contact.reach_by}}. Texts OK: {{contact.texts_ok}}. Answers: {{contact.report_card_answers}}. Full report due in `[REPORT_TURNAROUND]`.

### Step 4: the report itself (you send this)
Use the cover note from `reference/copy/outreach-drafts.md`, section 6, then add the tag `report-sent`. Short version:

> Hi {{contact.first_name}}, here's the full report for {{contact.company_name}}. The short version: [one-line takeaway]. The fix list is in the order I'd tackle it, and most of it you can handle yourself or hand to whoever does your website. If you'd rather not deal with it, that's what Callback Crew does. Either way, the report is yours to keep, and I'm glad to walk through it in 15 minutes: `[HIGHLEVEL_BOOKING_LINK]`
>
> Chris

### Step 5: check-in, 2 days after the report
**Text (Texts OK = yes and Reach by = text):**
> Hi {{contact.first_name}}, Chris here. Did the report make sense? Happy to walk through it in 15 minutes if that helps: `[HIGHLEVEL_BOOKING_LINK]`

**Email (everyone else):**
**Subject:** Any questions on your report?

> Hi {{contact.first_name}},
>
> Just checking that the report for {{contact.company_name}} came through and made sense. If anything on the fix list is unclear, reply here and I'll explain it, or grab 15 minutes and we'll go through it together: `[HIGHLEVEL_BOOKING_LINK]`
>
> Chris
>
> `[MAILING_ADDRESS]`
> Not interested? Reply "no thanks" and I won't email again.

### Step 6: last note, 5 days later
**Subject:** Last note from me

> Hi {{contact.first_name}},
>
> Last note on this. If the timing's wrong, no problem at all; the report is yours to keep. If you ever want help with the fixes, or want missed calls to get a text back while you're on a job, I'm a call or text away at `[BUSINESS_PHONE]`, or you can book a time here: `[HIGHLEVEL_BOOKING_LINK]`
>
> Thanks,
> Chris
>
> `[MAILING_ADDRESS]`
> Not interested? Reply "no thanks" and I won't email again.

---

## 4. Contact lead: "lead-contact"

The person wrote in directly, so they want to talk. Confirm fast, get it on your radar, and offer the calendar once.

**Trigger:** Contact tag added → `lead-contact`.

| Step | When | Channel |
|---|---|---|
| 1 | Right away | Text if Texts OK = yes, otherwise email |
| 2 | Right away | Internal notification + task: "Reply to {{contact.first_name}}" due same business day |
| 3 | Next business day, 10am, only if they haven't booked or replied | Text or email with the calendar link. Then stop. |

### Step 1: right away
**Text:**
> Hi {{contact.first_name}}, it's Chris at Callback Crew. Got your note. I'll reply today, or pick a time: `[HIGHLEVEL_BOOKING_LINK]` Reply STOP to opt out.

**Email:**
**Subject:** Got your note

> Hi {{contact.first_name}},
>
> Thanks for reaching out. I'll get back to you by `[reply time, to confirm: the same business day]`. If it's easier, pick a 15-minute slot that suits you: `[HIGHLEVEL_BOOKING_LINK]`
>
> Chris Hoffer
> Callback Crew · `[BUSINESS_PHONE]`
>
> `[MAILING_ADDRESS]`

### Step 2: note to you
> New contact from the site: {{contact.first_name}} {{contact.last_name}}, {{contact.company_name}}. Reach by {{contact.reach_by}}. Message: {{contact.message}}

### Step 3: one nudge, next business day
**Text:**
> Hi {{contact.first_name}}, Chris again. Still glad to talk. Here's my calendar if a set time is easier: `[HIGHLEVEL_BOOKING_LINK]`

**Email subject:** A time that works for you
> Hi {{contact.first_name}}, still glad to talk whenever suits you. Here's my calendar if a set time is easier: `[HIGHLEVEL_BOOKING_LINK]` Or reply with a good time and I'll call you.
>
> Chris
>
> `[MAILING_ADDRESS]`

---

## 5. Before you switch anything on

- [ ] HighLevel phone number registered for business texting (A2P 10DLC). Unregistered texts get filtered. This can take a few weeks.
- [ ] `[HIGHLEVEL_BOOKING_LINK]`, `[BUSINESS_PHONE]`, `[MAILING_ADDRESS]`, `[REPORT_TURNAROUND]` filled in everywhere.
- [ ] Each workflow tested with your own contact (use a plus address like you+test@ for email).
- [ ] "Stop on response" on, "Allow re-entry" off, quiet-hour windows set on every Wait.
- [ ] If using Option B: premium trigger cost confirmed, test lead mapped correctly, then `DRY_RUN=0` in `.env`.
- [ ] Opt-out check: text STOP to your own number from a test phone and confirm nothing else is sent.

The text-back and review-request workflows each client gets are a separate doc (Phase 4 onboarding).
