# Lead follow-up in HubSpot

What happens after someone fills in a form on the Callback Crew site, and how to run it in **HubSpot** (your own leads). HighLevel is used only for clients' sites: text-back, review requests and booking. That's in the onboarding docs, not here.

Everything here is in Chris's voice. Nothing is switched on until you set it up.

**Two forms feed this:**
- **Report card lead:** someone graded their business and asked for the full, hand-done report (site form `grader`).
- **Contact lead:** someone sent a note from the contact page (site form `contact`).

**Placeholders used here** (also in PLACEHOLDERS.md): `[HUBSPOT_MEETINGS_LINK]` (your 15-minute call link), `[BUSINESS_PHONE]`, `[MAILING_ADDRESS]` (required at the bottom of marketing emails), `[REPORT_TURNAROUND]` (how fast you send the full report; "2 business days" is a guess, to confirm).

> **Your plan:** a low paid Marketing Hub tier (most likely Starter). Third-party pricing pages describe Starter's automation as **one simple follow-up workflow per HubSpot form, up to 10 actions**, with **no texting and no sales sequences** (sequences are a Sales Hub Professional feature). That's checked against HubSpot's public pages only, not your account: **[to confirm in your account under Automation]**. Everything below works without automation; the automatic parts are marked.

> HubSpot renames menus now and then. If a label below doesn't match, use the search bar at the top of HubSpot.

---

## 1. How a lead gets from the site into HubSpot

Every form already does two things on its own: it **emails you the lead** (to `LEAD_INBOX` in `.env`) and **saves a backup row** in `leads/grader.csv` or `leads/contact.csv` on the server.

**Chosen (Dec 1, 2026): Option A, by hand.** Option B is built and stays off until you say so.

| | Option A: by hand (chosen) | Option B: automatic form push |
|---|---|---|
| How | Lead email arrives; you add the contact in HubSpot | `send.php` also submits each lead to a HubSpot form, which creates or updates the contact |
| Cost | Free | Free. HubSpot's form submission address needs no API key and has no per-lead fee. Form-captured contacts may count as marketing contacts on your plan **[to confirm]** |
| First email | You send it from a template (about a minute) | Your plan's form follow-up can send it automatically |
| Turn on | Nothing | In `.env`: `HUBSPOT_PUSH_ENABLED=1`, `HUBSPOT_PORTAL_ID`, `HUBSPOT_FORM_GRADER`, `HUBSPOT_FORM_CONTACT`, then `DRY_RUN=0` |

The simple automation on your plan starts when a **HubSpot form** is submitted. Adding a contact by hand (Option A) doesn't start it. So if you later want the first email to go out on its own, Option B is the way, and it costs nothing extra.

### What Option B sends to HubSpot
Built-in HubSpot properties are filled as-is; the ones starting `cc_` are your own (create them once, see section 2).

| HubSpot property | From the site | Notes |
|---|---|---|
| `email`, `firstname`, `lastname`, `phone`, `company` | Lead's details | Name is split at the first space |
| `city` | Town | Report card only |
| `message` | Message | Contact form only |
| `cc_lead_form` | `grader` or `contact` | |
| `cc_trade`, `cc_report_score`, `cc_report_grade`, `cc_report_answers` | Report card answers | So you have them when building the full report |
| `cc_reach_by` | `text`, `email`, `call` | |
| `cc_texts_ok` | `yes` / `no` | **Only text people with `yes`.** |

In dry run, nothing is sent; `leads/dry-run.log` shows exactly what would go to HubSpot. Your portal and form IDs are never written to a log. If HubSpot refuses a lead, the visitor still sees "Got it" and the reason goes to `leads/hubspot-errors.log`.

A lead with no email may not become a HubSpot contact through a form (HubSpot matches contacts by email). Those still reach you by email and the CSV; add them by hand.

---

## 2. One-time setup in HubSpot

1. **Contact properties.** Settings (gear) → Data Management → Properties → Contact properties → Create property. The internal names must match exactly:
   | Label | Internal name | Field type |
   |---|---|---|
   | Lead form | `cc_lead_form` | Dropdown: grader, contact |
   | Trade | `cc_trade` | Single-line text |
   | Report card score | `cc_report_score` | Number |
   | Report card grade | `cc_report_grade` | Single-line text |
   | Report card answers | `cc_report_answers` | Multi-line text |
   | Reach by | `cc_reach_by` | Dropdown: text, email, call |
   | Texts OK | `cc_texts_ok` | Dropdown: yes, no |
   | Test call requested | `cc_test_call` | Dropdown: yes, no |
2. **Deal pipeline** (so nothing falls through). CRM → Deals → pipeline settings. Stages: *Report requested → Report sent → Call booked → Proposal sent → Won / Lost*. Contact leads start at *Call booked* or skip deals until there's interest.
3. **Meetings link** for 15-minute calls. Sales (or Library) → Meetings → Create → one-on-one, 15 minutes, your hours. Copy the link into `[HUBSPOT_MEETINGS_LINK]` and the embed code into `src/config/site.json` as `calendar_embed` (it replaces `[HUBSPOT_MEETINGS_EMBED]` on the contact page). Rebuild.
4. **Email templates.** Conversations (or Sales) → Templates → New template. Make one for each email in sections 4 and 5 below, so sending one takes a minute. Templates can fill in `{{ contact.firstname }}` and `{{ contact.company }}`.
5. **For Option B only: two HubSpot forms.** Marketing → Forms → Create form (a regular embedded form; you won't embed it, it's just the receiving end). Name them "Site: report card lead" and "Site: contact lead". Add the fields from the table in section 1. Copy each form's ID (the long code in its editor URL) into `.env` as `HUBSPOT_FORM_GRADER` and `HUBSPOT_FORM_CONTACT`, and your account (portal) ID into `HUBSPOT_PORTAL_ID`.
6. **For Option B: the automatic first email.** In each HubSpot form's settings, open its follow-up automation (on Starter, the simple workflow on the form) and add: send email (step 1 below), and if your plan offers it, a notification or task to you. Test with your own details.

---

## 3. Rules for every lead

- **Text only if "Texts OK" is yes.** Your plan doesn't send texts, so texts come from your phone. Keep them short and use the wording below.
- **The first text says who you are and ends with "Reply STOP to opt out."** If anyone replies STOP, set Texts OK to no and don't text them again.
- **Emails go out 9am to 8pm Eastern**, except the instant confirmation. HubSpot can schedule an email for later if you're working late.
- **Stop when they respond or book.** A reply or a meeting booked ends the follow-up. Delete any open follow-up tasks for them.
- **Every follow-up email carries your mailing address and a way out:** `[MAILING_ADDRESS]` and "Not interested? Reply 'no thanks' and I won't email again."
- **Never promise a ranking, a number of leads, or a result.**
- **Texts fit in one 160-character segment, no emoji.** Every text below was checked with sample values and a 28-character link.

---

## 4. Report card lead

The person asked for the full report. Say thanks, set expectations, deliver the report, offer a 15-minute walk-through, then get out of the way.

| Step | When | How | Who |
|---|---|---|---|
| 1 | Right away | Email | Option B: automatic. Option A: you, from template |
| 2 | Right away | Text from your phone (only if Texts OK = yes) | You |
| 3 | Right away | Create a deal in *Report requested*, and a task "Build full report" due in `[REPORT_TURNAROUND]` | You (or automatic if your form automation can create tasks) |
| 3a | Only if the lead email says "test call requested": the first evening after you get it, after their posted hours | One after-hours test call to their business number; note what happened on the deal (see "After-hours test call" below) | Chris, yourself (never Claude) |
| 4 | When the report is done | Email the report; move the deal to *Report sent*; when sending, tick "Create a task to follow up" in 2 days | You |
| 5 | 2 days later, if no reply or booking | Text or email (template) | You, from the task |
| 6 | 5 days after that, if still nothing | Email (template), then mark the deal Lost: no response | You, from the task |

### Step 1: email, right away
**Subject:** Your full report card for {{ contact.company }} is on the way

> Hi {{ contact.firstname }},
>
> Thanks for running the report card for {{ contact.company }}. You scored {{ contact.cc_report_score }} out of 100.
>
> I'll put together the full version by hand: the local searches a customer would type, who shows up ahead of you, any listings that disagree on your name, hours or phone, and a short fix list in the order I'd do it. You'll have it within `[REPORT_TURNAROUND]`.
>
> The fix list is yours either way. Use it yourself, hand it to your website person, or ask me about it. No strings.
>
> If you'd rather walk through it together, here's a 15-minute slot: `[HUBSPOT_MEETINGS_LINK]`
>
> Thanks,
> Chris Hoffer
> Callback Crew · `[BUSINESS_PHONE]`
>
> `[MAILING_ADDRESS]`
> Not interested? Reply "no thanks" and I won't email again.

### Step 2: text from your phone (only if Texts OK = yes)
> Hi Dale, it's Chris at Callback Crew. Got your report card request for Dent Ridge Handyman. Full report coming within `[REPORT_TURNAROUND]`. Reply STOP to opt out.

*(Example names. About 150 characters with "2 business days": one segment.)*

### Step 3a: after-hours test call (only if they asked)

The report card offers a free after-hours test call ("Want us to test it?"). If they ticked yes, the lead email says **test call requested**. You make the call yourself, from your own phone. Claude never calls anyone.

**The rules**
- **Only businesses that asked.** No "test call requested", no call.
- **One call.** Don't call back if nobody picks up. That's the answer you're testing.
- **Between 6 pm and 8:30 pm their time** **[to confirm the window you prefer]**, and after the hours posted on their website or Google profile. If they're open until 7, call after 7.
- **No texts** unless their Texts OK is yes. If their system texts you back, don't reply to it.
- **Don't leave a sales pitch on voicemail.** Hang up at the beep, or leave the short line below.

**Make the call**
1. Check their posted hours on their website or Google profile.
2. Call the business number from the report card, once, inside the window.
3. Let it ring until something happens. Don't hang up early.
4. Write down which one it was:
   - **Rang out** (no answer, no voicemail)
   - **Voicemail** (and whether the greeting gives another way to reach them)
   - **Full mailbox**
   - **Auto text back** (note how long it took and what it said)
   - **Answered**
5. Wait 10 minutes for a text back, if you haven't had one.
6. Add a note on their deal in HubSpot: date, time, what happened, how many rings.
7. Put it in the full report, in plain words. For example: "We called at 7:15 pm on a Tuesday. It rang 6 times and went to a full mailbox. A customer calling then couldn't leave a message."

**If someone answers**
> Hi, this is Chris with Callback Crew. Sorry to bother you. I'm testing how calls are handled after hours, for the free report you asked for. That's all I needed. Thanks, have a good night.

**If you leave a voicemail (optional)**
> Hi, it's Chris with Callback Crew. This was the after-hours test call for the free report you asked for. No need to call back. Thanks.

### Step 4: the report (you send this)
Use the cover note from `reference/copy/outreach-drafts.md`, section 6. Short version:

> Hi {{ contact.firstname }}, here's the full report for {{ contact.company }}. The short version: [one-line takeaway]. The fix list is in the order I'd tackle it, and most of it you can handle yourself or hand to whoever does your website. If you'd rather not deal with it, that's what Callback Crew does. Either way, the report is yours to keep, and I'm glad to walk through it in 15 minutes: `[HUBSPOT_MEETINGS_LINK]`
>
> Chris

### Step 5: check-in, 2 days after the report
**Text (Texts OK = yes and Reach by = text):**
> Hi Dale, Chris here. Did the report make sense? Happy to walk through it in 15 minutes if that helps: `[HUBSPOT_MEETINGS_LINK]`

**Email (everyone else). Subject:** Any questions on your report?

> Hi {{ contact.firstname }},
>
> Just checking that the report for {{ contact.company }} came through and made sense. If anything on the fix list is unclear, reply here and I'll explain it, or grab 15 minutes and we'll go through it together: `[HUBSPOT_MEETINGS_LINK]`
>
> Chris
>
> `[MAILING_ADDRESS]`
> Not interested? Reply "no thanks" and I won't email again.

### Step 6: last note, 5 days later
**Subject:** Last note from me

> Hi {{ contact.firstname }},
>
> Last note on this. If the timing's wrong, no problem at all; the report is yours to keep. If you ever want help with the fixes, or want missed calls to get a text back while you're on a job, I'm a call or text away at `[BUSINESS_PHONE]`, or you can book a time here: `[HUBSPOT_MEETINGS_LINK]`
>
> Thanks,
> Chris
>
> `[MAILING_ADDRESS]`
> Not interested? Reply "no thanks" and I won't email again.

---

## 5. Contact lead

The person wrote in directly, so they want to talk. Confirm fast and offer the calendar once.

| Step | When | How | Who |
|---|---|---|---|
| 1 | Right away | Text from your phone if Texts OK = yes, otherwise email | Option B: the email can be automatic. Otherwise you |
| 2 | Same business day | Reply properly (call, text or email, the way they picked) | You |
| 3 | Next business day, only if they haven't booked or replied | One nudge, then stop | You, from a task |

### Step 1: right away
**Text:**
> Hi Dale, it's Chris at Callback Crew. Got your note. I'll reply today, or pick a time: `[HUBSPOT_MEETINGS_LINK]` Reply STOP to opt out.

**Email. Subject:** Got your note

> Hi {{ contact.firstname }},
>
> Thanks for reaching out. I'll get back to you by `[reply time, to confirm: the same business day]`. If it's easier, pick a 15-minute slot that suits you: `[HUBSPOT_MEETINGS_LINK]`
>
> Chris Hoffer
> Callback Crew · `[BUSINESS_PHONE]`
>
> `[MAILING_ADDRESS]`

### Step 3: one nudge, next business day
**Text:**
> Hi Dale, Chris again. Still glad to talk. Here's my calendar if a set time is easier: `[HUBSPOT_MEETINGS_LINK]`

**Email. Subject:** A time that works for you
> Hi {{ contact.firstname }}, still glad to talk whenever suits you. Here's my calendar if a set time is easier: `[HUBSPOT_MEETINGS_LINK]` Or reply with a good time and I'll call you.
>
> Chris
>
> `[MAILING_ADDRESS]`

---

## 6. Before you switch anything on

- [ ] Contact properties created with the exact internal names (section 2).
- [ ] Meetings link made; `[HUBSPOT_MEETINGS_LINK]`, `[BUSINESS_PHONE]`, `[MAILING_ADDRESS]`, `[REPORT_TURNAROUND]` filled in on every template.
- [ ] Each template sent to yourself once to check names fill in.
- [ ] For Option B: forms created, IDs in `.env`, one test lead in dry run (check `leads/dry-run.log`), then `DRY_RUN=0` and one real test lead with your own details. Confirm the contact appears in HubSpot with the `cc_` fields filled.
- [ ] Opt-out check: if a test reply says STOP, Texts OK goes to no.
- [ ] Test-call window picked (6 pm to 8:30 pm their time is the starting point, **[to confirm]**).

## Later, if HubSpot gets busier
With more leads than you can follow up by hand, the upgrade that automates steps 3 to 6 is HubSpot's sequences or full workflows, which third-party pricing pages put on the Professional tier (around $90–100 per seat a month plus a one-time onboarding fee; **[to confirm on hubspot.com]**). Ask before buying; at a handful of leads a month, templates and tasks do the job.
