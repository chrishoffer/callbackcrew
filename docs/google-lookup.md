# Google lookup for the report card

How to switch on the Google part of the report card. You do the clicks in Google Cloud yourself, in your browser. No terminal. Claude never logs into your Google account and never sees the key in the chat.

Where things stand (decided Dec 4, 2026):

- The report card already reads the visitor's own website for free and fills in the website and booking answers.
- The Google lookup is **built but off**. It stays off until you make your own Google key and hand it over through the secure form (section 5).
- With no key, the report card just asks the visitor the Google questions, the way it does now.

Google renames menus now and then. Where a button or menu might be named differently in your account, it's marked **[to confirm in your account]**. If a label doesn't match, use the search bar at the top of Google Cloud.

---

## 1. What the lookup fills in, and what it can't

When someone runs the report card, the lookup finds their business on Google once and fills in:

- **Star rating** (for example 4.8).
- **Number of reviews.**
- **Whether Google's phone number matches the one on their website.** A mismatch costs calls, so the report card points it out.

What Google's lookup **can't see**, so the report card still asks the visitor:

- Whether they've **claimed** their Google profile.
- Whether they **post** updates on it.
- How **recent their photos** are (it can't see photo dates).

The missed-call question stays a question too, with the offer of a free after-hours test call (see [lead-follow-up.md](lead-follow-up.md)).

If the lookup can't find the business, or Google doesn't answer, the report card asks those questions instead. The visitor still gets a grade.

---

## 2. What it costs

The lookup uses Google's **Places API (New)**, the **Text Search** call.

- **Price level:** asking Google for star rating, review count and phone number bills each call at the **Text Search Enterprise** level.
- **Free allowance:** **1,000 calls a month.**
- **After that:** about **$35 per 1,000 calls**, about 3.5 cents each.

Those figures are from Google's Maps Platform pricing page, checked Dec 4, 2026 (https://developers.google.com/maps/billing-and-pricing/pricing). Prices can change, so glance at that page when you set this up. **[to confirm on Google's pricing page when you turn it on]**

How the report card keeps the cost down:

- **One lookup per report card.** Not one per question.
- **Saved for 24 hours.** If the same business runs the report card again within a day, it uses the saved answer and doesn't call Google.
- **A monthly cap of 900 lookups.** When the month hits 900, lookups stop and the report card goes back to asking the questions until the next month. That's under the 1,000 free calls, so a normal month shouldn't cost anything. You can change the cap: tell Claude the number you want (it's `GOOGLE_PLACES_MONTHLY_CAP` in the server's settings).
- **A budget alert** (section 4, step 6) emails you if Google ever starts charging.

At a few hundred report cards a month, you should stay well inside the free allowance.

---

## 3. Make the Google Cloud project

You need a Google account. Use the one you want the bills to go to.

1. Go to console.cloud.google.com and sign in.
   You should see the Google Cloud console. If it's your first time, it asks you to accept the terms and pick your country.
2. Accept the terms if it asks.
   You should see the console home page.
3. Click the **project picker** at the top of the page (next to the Google Cloud logo) **[to confirm in your account]**.
   A window opens with a list of projects (maybe empty).
4. Click **New project**.
   You should see a form with a project name.
5. In **Project name**, type `Callback Crew report card`.
6. Click **Create**.
   After a few seconds you should see a notice that the project is ready.
7. Click the project picker again and pick **Callback Crew report card**.
   The project name should now show at the top of the page. Every step below happens inside this project.

---

## 4. Billing, the API, the key and the alert

**Add billing**

Google needs a card on file even for the free allowance.

1. Click the menu (three lines, top left) → **Billing** **[to confirm in your account]**.
   You should see either "This project has no billing account" or your billing account.
2. Click **Link a billing account**, then **Create billing account** (or pick one you already have) **[to confirm in your account]**.
3. Fill in your details and card, and click **Submit and enable billing** **[to confirm in your account]**.
   You should see the billing overview for the project, with your billing account named.

**Turn on Places API (New)**

4. Click the menu → **APIs & Services** → **Library** **[to confirm in your account]**.
   You should see a search box and tiles for Google's APIs.
5. Search for `Places API (New)`.
   You should see **Places API (New)** in the results. There's also an older one called just "Places API". Pick the one that says **(New)**.
6. Click **Places API (New)**, then **Enable**.
   You should see the API's page with **Enabled** (or a **Manage** button).

**Make the key**

7. Click the menu → **APIs & Services** → **Credentials** **[to confirm in your account]**.
   You should see a list of credentials (empty at first).
8. Click **+ Create credentials** → **API key**.
   A box shows a new key, a long code starting `AIza`. **Don't copy it into an email, a text or the chat.** You'll hand it over in section 5.
9. Click **Edit API key** in that box (or close the box and click the key's name in the list).
   You should see the key's settings page.
10. In **Name**, type `Report card lookup`.

**Lock the key down**

11. Under **API restrictions**, choose **Restrict key**.
    You should see a dropdown of APIs.
12. Tick **Places API (New)** only. Nothing else.
13. Under **Application restrictions**, choose **IP addresses** only if your host gives the site a fixed outgoing IP address. **[to confirm with SiteGround: ask support "What outgoing IP address do PHP requests from my site use, and does it stay the same?"]**
    - If SiteGround gives you one: click **Add**, paste the IP address, and click **Done**.
    - If they don't, or it can change: leave this on **None** for now. The API restriction in step 12 and the cap still protect you. If you set the wrong IP, every lookup fails and the report card quietly goes back to asking questions.
14. Click **Save**.
    You should see the key in the list, now restricted to Places API (New). Changes can take a few minutes to apply.

**Set a budget alert**

15. Click the menu → **Billing** → **Budgets & alerts** **[to confirm in your account]**.
    You should see a list of budgets (empty at first).
16. Click **Create budget**.
17. Name it `Report card lookup`, and under projects pick **Callback Crew report card**.
18. Click **Next**. Under **Amount**, choose **Specified amount** and type `5` (dollars).
19. Click **Next**. Leave the alerts at 50%, 90% and 100%, and make sure **Email alerts to billing admins** is ticked **[to confirm in your account]**.
20. Click **Finish**.
    You should see the budget in the list with $5.

A budget alert only **emails** you. It doesn't stop charges. The monthly cap in the report card is what stops lookups.

---

## 5. Hand the key over

The key never goes in the chat, in an email, or into the code.

1. Tell Claude in the chat: "The Google key is ready."
   Claude sends you a **secure form** in the app with one box for the key.
2. In Google Cloud, go to **APIs & Services** → **Credentials**, click **Report card lookup**, and click **Show key** **[to confirm in your account]**.
3. Click the copy icon next to the key.
4. Paste it into the secure form's box and send it.
   You should see a confirmation that it was received. Claude will say "got it" in the chat but won't repeat the key.
5. That's it for you. Claude puts it in the server's settings file (`.env`, which lives one folder above `public_html`, where the web can't read it) as `GOOGLE_PLACES_API_KEY`. That happens at deploy time, with the rest of the deploy steps.

---

## 6. Check it's working

Do this once the site with the key is live.

1. Pick a business you know well that has a Google profile (yours, or a friend's).
2. Open Google Maps in another tab, search that business, and note its star rating, review count and phone number.
3. Run the report card on your site for that business, with its website.
   You should see the rating and review count filled in for you, not asked, and a note on whether the phone matches the website.
4. Compare with Google Maps. The rating and count should match (Google's own numbers can lag a day).
5. Run the same business again.
   It should be just as fast or faster. That's the 24-hour saved answer, and it doesn't count as a new lookup.
6. In Google Cloud, go to **APIs & Services** → **Places API (New)** → **Metrics** **[to confirm in your account]**.
   You should see a small number of calls (one or two from your test).

If anything doesn't match, or the report card still asks the Google questions, tell Claude what you saw.

---

## 7. Turn it off again

Any one of these works.

- **Quickest, from your browser:** in Google Cloud, go to **APIs & Services** → **Credentials**, click **Report card lookup**, and click **Delete** (or **Disable** if offered) **[to confirm in your account]**. Lookups stop right away and the report card goes back to asking the questions. Then tell Claude, so the old key comes out of the settings file too.
- **Ask Claude to remove the key:** Claude blanks `GOOGLE_PLACES_API_KEY` in `.env`. A blank key means off.
- **Ask Claude to set the cap to 0:** `GOOGLE_PLACES_MONTHLY_CAP=0`. The key stays, but no lookups happen. Handy if you want to pause it for a while.

To stop all charges for good, also close the billing account or unlink it from the project under **Billing** **[to confirm in your account]**.
