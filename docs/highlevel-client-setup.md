# HighLevel setup for each client

HighLevel runs three things for each handyman customer: **missed-call text-back**, **review requests** and the **booking calendar** on their site. Each customer gets their own sub-account and phone number. Build these on day 4 of [onboarding](onboarding-checklist.md). Nothing here is turned on until the customer has approved the wording and their texting registration is approved.

> HighLevel moves menus around. The names below are the ones HighLevel used when this was written (sub-accounts, Settings, Phone Numbers, Calendars, Automation → Workflows). If a label doesn't match, search for it in the workflow builder's action list. Anything that may cost extra is marked **[cost: check]**: confirm on HighLevel's pricing page before using it.

Placeholders: `[Business]` (short business name), `[Owner]` (owner first name), `[X]` (their callback minutes from the intake), `[booking link]`, `[review link]`, `[phone]`, `[day]`, `[time window]`, `[town]`.

---

## 1. Sub-account and phone number

1. Agency view → Sub-Accounts → Create. Use the customer's business name, their city, and Eastern time.
2. In the sub-account: Settings → Phone Numbers → add a local number (513 or 859 to match the area). Phone and text usage is billed per use **[cost: check; the cost model in `reference/research/unit-math.md` assumes HighLevel bills at Twilio's rates]**.
3. Settings → Phone Numbers (Trust Center or A2P registration): register the customer's business for texting. Use their legal name and their own EIN (or the sole-proprietor path), so one customer's messages never affect another's. Sample messages must match what you'll actually send (use the wording below). Registration fees are per business **[cost: check]**.
4. Settings → Business Profile: business name, phone, website, Eastern time zone. Texts and quiet hours use this time zone.

## 2. Booking calendar

1. Calendars → Create calendar: one person (the owner), appointment length 60 minutes **[to confirm per customer]**, their working hours, a buffer between jobs, and a minimum notice (for example, 12 hours).
2. Form questions: name, cell phone, address or town, "What do you need help with?", and an optional photo.
3. Confirmation: a text (if they ticked texts OK) and an email. Wording below.
4. Copy the calendar's **embed code** into the client config as `booking_embed`, then rebuild. The site's book page shows it.
5. Test: book from the built site, see it on the calendar, cancel it.

## 3. Missed-call text-back workflow

**Rules:** only the number that just called gets a text. One instant text, one follow-up after 30 minutes if no reply, then stop. Every reply goes to the owner's phone (HighLevel's phone app or text forwarding to their cell).

Automation → Workflows → Create workflow → Start from scratch. Name: "Missed call text-back".
1. **Trigger:** Call Status → missed / no answer (and busy) on the sub-account's number. *(HighLevel also has a simple "missed call text back" setting on the phone number. Use one or the other, never both, or callers get two texts.)*
2. **If/Else** on time: business hours / evening / weekend (or the emergency version if they take emergencies).
3. **Send SMS:** the matching first text below.
4. **Wait** 30 minutes. Workflow settings: **Stop on response** ON.
5. **If** still no reply and it's between 9am and 8pm: **Send SMS** follow-up. Otherwise end.
6. **Internal notification** to the owner: "Missed call from {{contact.phone}}, text sent."
7. Settings: allow re-entry ON, but no more than once per 24 hours per number if HighLevel offers that limit.
8. Leave the workflow **unpublished** until 10DLC registration is approved.

### Handyman wording (customer approves each one)
Every message below was checked at one text segment (160 characters or less) with a 15-character business name, a 9-character first name and a 28-character link. Longer names can push a message to two segments.

**Business hours**
> Hi, it's [Business]. Sorry we missed your call, we're on a job. What do you need? Reply here or book: [booking link] Reply STOP to opt out.

**Evening**
> Hi, it's [Business]. We're done for the day. Tell us what you need and we'll call in the morning, or book: [booking link] Reply STOP to opt out.

**Weekend**
> Hi, it's [Business]. We're off till [day]. Tell us what you need and we'll call you back, or book: [booking link] Reply STOP to opt out.

**Emergency version** (only for customers who take urgent calls)
> Hi, it's [Business]. Sorry we missed you. Reply 1 if it's urgent, 2 to book. Water leaking? Shut off the main valve if you can. Reply STOP to opt out.

If they reply 1:
> Got it. We're letting [Owner] know now. Expect a call within [X] minutes. Smell gas, see sparks or smoke? Get out and call 911 first.

If they reply 2:
> Thanks. Pick a time here: [booking link] Or reply with a good time to call and we'll reach out.

**Follow-up, 30 minutes later, no reply**
> Hi, it's [Business] again. Still need a hand? Reply with a quick note or book here: [booking link] If you're all set, no need to reply.

**Booking confirmation**
> You're booked with [Business] on [day], [time window]. [Owner] will text when on the way. Need to change it? Reply here or call [phone].

**Callback times must be real.** "Within [X] minutes" uses the time the customer gave on the intake. Don't promise faster.

## 4. Review request workflow

**Rules (Google's and ours):** ask every customer the same way after every job; never only the happy ones; never offer a discount or gift for a review; never write reviews for anyone. One request, one reminder 3 days later, then stop. Texts only between 9am and 8pm.

**How a job gets marked done** (pick one with the customer on day 4):
- **Simplest:** the owner adds the tag `job-done` to the contact in HighLevel's phone app after the job.
- **Their job software:** Jobber, Housecall Pro or ServiceTitan can trigger it through an integration or Zapier **[to confirm which integration; cost: check]**.
- **Paper:** the owner texts you the customer's name and number; you add the tag.

Automation → Workflows → Create workflow → Start from scratch. Name: "Review request".
1. **Trigger:** Contact tag added → `job-done`.
2. **Wait** until between 9am and 8pm (same day if possible).
3. **Send SMS** (version A or B below). If the contact has no mobile number, **Send Email** with the same words.
4. **Wait** 3 days → **If** they haven't clicked the link → **Send SMS** reminder.
5. **Remove tag** `job-done`, add `review-asked`. End.
6. Settings: Stop on response ON.

**Version A**
> Hi [first name], thanks for choosing [Business] today. A quick Google review helps a small local business like ours a lot: [review link]

**Version B (with the owner's name)**
> Hi [first name], it's [Business]. Thanks for having [Owner] out today. Would you share how it went in a quick Google review? [review link]

**Reminder, 3 days later**
> Hi [first name], [Business] here. One last note: a short review helps folks in [town] find a local handyman. [review link] Thanks!

*(The first text a contact gets from a number must say who it's from and include "Reply STOP to opt out." If the review request is the customer's first text from this number, add it.)*

## 5. Standard replies (all customers)

**After STOP** (HighLevel usually handles opt-outs itself; make sure its confirmation reads like this):
> You're unsubscribed from [Business] texts. No more messages will be sent. To reach us, call [phone].

**After HELP:**
> [Business] sends texts about your calls and visits. Call us at [phone]. Reply STOP to opt out.

## 6. What to save for the monthly report

The Phase 5 report reads a CSV. Each month, from the sub-account, export or count: missed calls, texts sent by the text-back, replies, bookings, review requests sent, and new Google reviews. A **custom report or an export of the Conversations and Calendar data** usually covers it **[to confirm which export gives these counts]**.

## 7. Compliance notes (plain English, not legal advice)

From `reference/copy/text-back-scripts.md`, which has the full list. Have a lawyer and the texting provider look these over before the first customer goes live.
1. Only text people who contacted the business or were just served by it. No lists, no blasts.
2. Say who you are in the first text; honor STOP and plain-English opt-outs right away.
3. Register the number (A2P 10DLC) before switching on texts.
4. Quiet hours 9am to 8pm, customer's time, for everything except the instant reply to a call.
5. Keep a record: HighLevel's conversation history is the proof the customer reached out first.
6. No addresses, gate codes, prices or account details in automated texts.
