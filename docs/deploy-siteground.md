# Putting the sites on SiteGround

How to put the Callback Crew site (and later each customer's site) on your SiteGround GrowBig account. It's all clicks in your browser, no terminal. Claude builds the upload files and sends them to you in the app. You do the uploading. Claude has no access to your SiteGround account and never logs in to it.

Plan on about 30 minutes the first time.

SiteGround renames menus now and then. Where a label might be different in your account, it's marked **[to confirm in your account]**. If a label doesn't match, use the search box at the top of Site Tools.

---

## 0. Before you start

You need:

- [ ] **Your SiteGround login.**
- [ ] **The upload zip from Claude.** Ask Claude: "Send me the upload zip for the Callback Crew site." You get `marketing-upload.zip` in the app. Save it to your computer.
- [ ] **The domain you'll use.** Either a new domain (for example `[DOMAIN]`) or a subdomain of one you already host (for example `check.hoffermarketing.com`). A subdomain is a good way to try it first.
- [ ] **The inbox where you want leads** (`[LEAD_INBOX]`). Any address works, for example your Gmail.
- [ ] **Your Google key**, in your password manager. It's optional. Without it, the report card just asks the Google questions.

Before going live, tell Claude these too so they show on the site. Until then the site shows the [bracketed] placeholders, which is fine for a test:

- [ ] Your business phone (`[BUSINESS_PHONE]`) and email (`[BUSINESS_EMAIL]`)
- [ ] Your HubSpot meeting link (`[HUBSPOT_MEETINGS_EMBED]`; see [lead-follow-up.md](lead-follow-up.md))
- [ ] Your photo for the About page (`[OWNER_PHOTO]`)

The Stripe placeholders can stay. They only show on the private start page until you set up billing ([billing.md](billing.md)).

When Claude builds, it lists any placeholders still left. "No placeholders left: ready to upload" means everything's filled in.

---

## 1. Pick where it lives

Pick one.

**A. A new domain (for the real launch)**
1. In your SiteGround account, go to **Websites** → **New Website**.
2. Choose **Existing Domain** if you bought the domain elsewhere, or **New Domain** to buy it here. (Buying costs money, so it's your call.)
3. When asked what to build, choose **Start New Website**, then **Skip** the WordPress install **[to confirm in your account]**.
4. If you bought the domain elsewhere, point its nameservers to the two SiteGround nameservers shown on screen. It can take a few hours to start working.
5. **Wait until the domain opens a SiteGround page in your browser** before step 2. The free certificate can't be issued until the domain points at SiteGround.

If the domain already has email (for example a customer's `info@` address), moving the nameservers can stop that email. Before you switch, ask Claude to help you copy the email (MX) records, or point just the domain's A record at SiteGround instead **[to confirm with SiteGround support]**.

The site's files go in its **public_html** folder.

**B. A subdomain of a site you already host (good for a first test)**
1. Open **Site Tools** for that site.
2. Go to **Domain** → **Subdomains**.
3. Type the name (for example `check`) and click **Create**.
4. Note the folder it shows. It's usually `public_html/check`, or a folder named after the subdomain.

---

## 2. Turn on HTTPS first

Do this before uploading anything, once the domain opens a SiteGround page (step 1). The customer sites send visitors to `https://`, and that only works once the certificate is in.

1. In **Site Tools**, go to **Security** → **SSL Manager**.
2. Pick the domain or subdomain, choose **Let's Encrypt**, and click **Get**.
3. Wait for it to say the certificate is active (usually a minute or two).
4. Go to **Security** → **HTTPS Enforce** and turn it on for that domain.

---

## 3. Check the PHP version

The forms need PHP 8 or newer.

1. In **Site Tools**, go to **Devs** → **PHP Manager**.
2. If the version starts with 7, click the pencil icon and pick **Managed PHP**, or the newest 8.x listed.

---

## 4. Make the mailbox the site sends from

Lead emails need to come from an address on the site's own domain. Mail "from" Gmail or another domain usually lands in spam or gets rejected.

1. In **Site Tools**, go to **Email** → **Accounts**.
2. Create a mailbox such as `forms@` your domain. That address is `[FROM_EMAIL]`.
3. Pick any strong password and save it in your password manager. The site doesn't need it.

---

## 5. Upload the zip

1. In **Site Tools**, go to **Site** → **File Manager**.
2. Open the folder from step 1 (`public_html`, or the subdomain's folder).
3. Click **Upload** (the arrow icon) and choose `marketing-upload.zip`.
4. Right-click the zip and choose **Extract**. Extract it right there, in that same folder.
5. Check that `index.html` sits directly in the folder, not inside another folder. Then delete the zip.
6. Turn on **Show hidden files** in File Manager's settings (the gear icon) **[to confirm in your account]**. You should see:
   - `.htaccess` in the folder itself
   - a `leads` folder with its own `.htaccess`
   - a `check-cache` folder with its own `.htaccess`

   These keep your leads and settings off the web. If any are missing, re-extract the zip.

---

## 6. Make the settings file (.env)

This one small file holds the lead inbox, the from address and your Google key. It never goes in the zip and never comes to Claude.

**Where to put it:**

1. In File Manager, go to the folder that holds the site's files (from step 5).
2. Look at the name of that folder (the one with `index.html` in it).
   - **If it's called public_html** (usual for a new domain, option A): go **up one level** and put `.env` there. That's the safest spot, since the web can't reach it at all.
   - **If it's called anything else** (usual for a subdomain or a folder, option B, for example `public_html/check`): put `.env` right there, next to `index.html`. The folder above is part of another website, so it's not safe. The site's `.htaccess` blocks anyone from opening `.env` here.

   The site follows the same rule. It only reads a `.env` from the folder above when that folder isn't inside a public_html folder, so a stray `.env` belonging to another site is never used.

**Make the file:**

1. In the folder you picked, click **New File** and name it exactly `.env` (with the dot at the start).
2. Right-click it, choose **Edit**, and paste this in:

```
LEAD_INBOX=
FROM_EMAIL=
FROM_NAME=Callback Crew
DRY_RUN=1
HUBSPOT_PUSH_ENABLED=0
HUBSPOT_PORTAL_ID=
HUBSPOT_FORM_GRADER=
HUBSPOT_FORM_CONTACT=
HUBSPOT_REGION=na1
GOOGLE_PLACES_API_KEY=
GOOGLE_PLACES_MONTHLY_CAP=900
```

3. After `LEAD_INBOX=` type the inbox for leads. After `FROM_EMAIL=` type the mailbox from step 4. No spaces and no quotes.
4. If you want the Google lookup on, copy the key from your password manager and paste it right after `GOOGLE_PLACES_API_KEY=`. Leave it blank to keep it off.
5. Leave `DRY_RUN=1` for now. In dry run nothing is emailed. Each lead is written to a log you can read instead, so you can test safely.
6. Click **Save**.

Don't paste this file, or the key, into a chat or an email.

---

## 7. Test it (dry run)

Use your phone for at least the first two checks.

- [ ] **The site opens** at `https://` your domain, with the padlock showing. Click through every page in the menu.
- [ ] **The report card reads a real website.** On the home page, enter a business you know (yours is fine) with its website. Within a few seconds you should see "Found on your site: …" answers.
- [ ] **Google answers (only if you added the key).** The star rating and review count should fill in on their own. Compare them with Google Maps. See [google-lookup.md](google-lookup.md), section 6.
- [ ] **The form works.** Finish the report card and send it with your own details. You should see the "Got it" message.
- [ ] **The lead was logged.** In File Manager, open `leads` → `dry-run.log`. You should see the email that *would* have been sent, addressed to your lead inbox.
- [ ] **Private files are blocked.** In your browser, open each of these on your domain. Each one should show **403 Forbidden**, not the file:
  - `/.env` (only if you put `.env` in the site's own folder)
  - `/config.php`
  - `/leads/grader.csv` (this one holds people's details, so it matters most)
  - `/leads/dry-run.log`
  - `/check-cache/`

  If any of them shows the file, stop and tell Claude, and don't switch to live yet. One possible cause is SiteGround's NGINX Direct Delivery, which can serve files without reading `.htaccess` **[to confirm in your account]**. Turning it off under **Speed** → **Caching** should fix it. Then try the list again.

---

## 8. Go live (real emails)

Only once step 7 all checks out.

1. In File Manager, edit `.env`, change `DRY_RUN=1` to `DRY_RUN=0`, and save.
2. Send the report card form again with your own details.
3. The lead email should arrive in your lead inbox within a minute or two. Check spam the first time, and mark it "not spam" if it's there.
4. If it doesn't arrive in 10 minutes, set `DRY_RUN=1` again and tell Claude.

Then add the site to HubSpot's lead follow-up ([lead-follow-up.md](lead-follow-up.md)).

---

## 9. Customer sites

Each customer site is its own zip, named after the customer, for example `dent-ridge-upload.zip`. Ask Claude for it once the customer's details are in.

1. **Domain:** the customer buys their own domain, and you help them connect it. Add it to your SiteGround account as a new website (step 1, option A). Mind their existing email when you switch the domain over (see step 1).
2. **HTTPS first (step 2), once the domain opens a SiteGround page. This matters.** Customer sites send every visitor to `https://`. If you upload before the certificate is active, the site won't open.
3. **Upload and extract the zip** (step 5). Customer sites have no forms on your server. Booking and text-back run through HighLevel, so there's **no .env, no mailbox and no PHP setup**.
4. **Test:**
   - every page opens on your phone with the padlock
   - the tap-to-call button dials the customer's number
   - the booking calendar loads on the Book page
   - the "Leave a review" button opens their Google review page

The HighLevel side is in [highlevel-client-setup.md](highlevel-client-setup.md). The full new-customer order is in [onboarding-checklist.md](onboarding-checklist.md).

---

## 10. Updating a site later

1. Ask Claude for a fresh upload zip.
2. Upload it to the same folder and **Extract**. Click **Overwrite** if asked. Then delete the zip.
3. Your `.env`, your saved leads and the check cache stay as they are. The zip never contains them. A page that was removed from the site stays on the server until you delete it; Claude will tell you when that's needed.
4. If changes don't show, go to **Speed** → **Caching** in Site Tools and click **Flush Cache** **[to confirm in your account]**.

---

## Good to know

- **Saved leads:** every lead is also saved to a spreadsheet file in the `leads` folder (`grader.csv` for the report card, `contact.csv` for the contact form, `intake.csv` for new-customer intake). Download it from File Manager anytime. Only you can open it there; the web can't.
- **Spam protection:** a hidden field that bots fill in, a minimum time on the page, and a limit on how often one visitor can send.
- **Website reading limits:** 6 checks per visitor every 10 minutes, and each site's result is saved for a day (an hour if the site couldn't be reached, so a fix shows up sooner).
- **Google costs:** the lookup stops itself at 900 a month, under Google's 1,000 free. To switch it off, delete the key in Google Cloud or blank `GOOGLE_PLACES_API_KEY` in `.env` ([google-lookup.md](google-lookup.md), section 7).
- **HubSpot push** (optional, off): see [lead-follow-up.md](lead-follow-up.md). It sends only when `HUBSPOT_PUSH_ENABLED=1`, the portal and form IDs are filled in, and `DRY_RUN=0`. In dry run it's written to `dry-run.log` instead.

## If something's wrong

| What you see | Likely cause | Fix |
|---|---|---|
| "The form isn't switched on yet" | `LEAD_INBOX` or `FROM_EMAIL` is blank, or `.env` is in the wrong folder | Check step 6. The file name must be exactly `.env`. |
| "That didn't go through" | The server couldn't send the email | Check `FROM_EMAIL` is the exact mailbox from step 4. If it still fails, set `DRY_RUN=1` and tell Claude. |
| "Got it" shows, but no email arrives | The email bounced or went to spam, usually because `FROM_EMAIL` isn't a mailbox on this domain | Check spam. Make the mailbox in step 4 and use that exact address. The lead is still saved in `leads/grader.csv`. |
| "Give it a few seconds and try again" | You sent twice within 30 seconds (spam guard) | Wait 30 seconds. |
| "That's a lot of checks in a short time" | More than 6 website checks in 10 minutes from your connection | Wait 10 minutes. |
| The lead log shows the wrong inbox | A different `.env` is being read | Check step 6: one `.env`, in the right folder. |
| The site won't open, or says "too many redirects" | HTTPS isn't active yet | Finish step 2, then wait a few minutes. |
| The report card always asks about the website | The site couldn't read that website (some block robots), or the address was mistyped | Try another site. If none work, tell Claude. |
| Google answers never fill in | No key, a typo in the key, or the monthly cap was reached | Re-paste the key. Check Google Cloud → Places API (New) → Metrics. |
| A page looks old after an update | Caching | Flush the cache (section 10). |
