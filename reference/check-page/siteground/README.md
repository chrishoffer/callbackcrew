# Missed Money Check on SiteGround

What's here: a plain web page plus a tiny PHP form handler. No database and no plugins. It works on any SiteGround plan.

| File | What it does |
|---|---|
| index.html | The page: the lookup of 222 shops, the self-check, the missed-money math and the form |
| send.php | Takes each form, checks it, emails the lead to you and keeps a backup copy |
| config.php | **The only file you edit.** Lead inbox, from address, and your name, phone and email shown on the page |
| .htaccess | Keeps config.php and the saved leads off the web |
| leads/.htaccess | Same for the leads folder (leads/leads.csv appears after the first lead) |

Upload the files in missed-money-check-upload.zip. This README isn't part of the zip.

## 1. Fill in config.php (before or after uploading)
Open config.php and replace each [bracketed] value:
- **lead_to:** the inbox where you want leads.
- **from_email:** a mailbox on the same domain as the page, for example check@yourdomain.com. Create it in Site Tools > Email > Accounts. Mail "from" any other domain, such as gmail.com, is likely to land in spam or be rejected.
- **your_name, phone, email:** these show on the page. Until they're filled in, the page shows the [placeholders].

The form stays off until lead_to and from_email are real addresses. Shops see "The form isn't switched on yet."

## 2. Pick where it lives
- **Subdomain on a site you already host** (for example check.hoffermarketing.com): go to Site Tools for that site > Domain > Subdomains, then create it. SiteGround makes a folder for it, usually public_html/check or a folder named after the subdomain. The screen shows the path.
- **New domain** (for example callbackcrew.com, once you've bought it): from your SiteGround account, go to Websites > New Website > Existing Domain (or buy it there), choose "Start new website", then skip the WordPress install. Point the domain's nameservers to SiteGround if you bought it elsewhere. Its files go in that site's public_html.
- **Folder on an existing site** (for example yoursite.com/check): just create a folder inside that site's public_html.

## 3. Upload with File Manager
1. Site Tools for the site > Site > File Manager.
2. Open the folder from step 2.
3. Click Upload (the arrow icon) and choose missed-money-check-upload.zip.
4. Right-click the zip > Extract. Make sure index.html sits directly in the folder, not in a subfolder. Then delete the zip.
5. Files that start with a dot (.htaccess) can be hidden. If you don't see them, turn on "Show hidden files" in File Manager's settings, and check that both .htaccess files are there.

## 4. Turn on HTTPS
Site Tools > Security > SSL Manager. Install the free Let's Encrypt certificate for the domain or subdomain, then turn on HTTPS Enforce under Security > HTTPS Enforce.

## 5. Test it
- Open the page, look up a shop and send the form with your own details. The lead email should arrive within a minute. Check spam the first time.
- Open yourdomain/config.php and yourdomain/leads/leads.csv in a browser. Both should be blocked (403 "Forbidden").
- If the page says "That didn't go through", check that from_email is a real mailbox on this domain.

## Good to know
- **Spam protection:** a hidden field bots fill in, a 3-second minimum, and one sent lead per visitor every 30 seconds.
- **Backup:** every lead is also saved to leads/leads.csv. You can download it from File Manager.
- **Caching:** if SiteGround's Dynamic Cache is on and you change index.html, flush it under Speed > Caching.
- **Updating shop data:** the 222 shops are baked into index.html. To refresh them, ask me to rebuild the file.
- **Re-uploading later:** a new zip includes a blank config.php. Keep your filled-in copy, or skip config.php when you extract.
