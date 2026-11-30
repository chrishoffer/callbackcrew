# Check page notes

Page (private): https://claude.ai/artifact/NTpWjmPKB79varzT3jBfQX
Files: page.src.html (template) + build_data.py (shops.json from ../prospects/raw/*.csv) + build_page.py (inlines sprite and data into index.html). Rebuild: `python3 build_data.py && python3 build_page.py`, then republish index.html.

## How the lookup works now
- The page carries the 222 shops checked Nov 10, 2026 (name, trade, town, area, site score and the seven checks; no phones or street addresses). Typing searches names in the browser; nothing calls Google.
- Shop not on the list, or its site couldn't be read: a seven-question self-check gives the same score, then the form asks for the hand-built full report.
- Opens on an example report for a made-up shop ("Example Plumbing"), labeled as an example.
- Leads: saved to the page's own store at leads/<viewer id> (one per viewer). Only the owner reads them; a panel at the bottom lists them for the owner only. Checked: an ordinary viewer can't write someone else's lead slot.
- Limit: people outside Chris's account who open a public link can't save to the store (outside viewers never write). So as a public page the form shows the placeholder phone/email instead. A live version needs its own form inbox.

## What a live version would need (rough, nothing signed up for)
- Live lookup of any shop: Google Places API (New). Text Search Pro $32 per 1,000 calls with 5,000 free a month; Place Details Pro $17 per 1,000 (5,000 free), Enterprise $20 per 1,000 (1,000 free). Source: Google Maps Platform pricing page, read Nov 11, 2026. A few hundred lookups a month likely stays inside the free caps; past that, roughly 3 to 5 cents a lookup. Needs a Google Cloud account with billing and an API key kept on a server.
- Reading the shop's own site for the seven checks: a small server function that fetches the home page (same rubric). Page speed would need Google's PageSpeed API (free with a key).
- A small hosted backend (one function plus a form inbox) and a real domain. Free tiers of common hosts may cover this volume; not priced here.
- Sending the follow-ups: an email tool and a texting tool with carrier registration for the number. Not priced here.

## SiteGround version (Nov 18, 2026)
siteground/ holds a standalone copy: index.html (no claude.ai store or owner panel), send.php (emails each lead, honeypot + 3s minimum + 30s rate limit after validation, CSV backup in leads/), config.php (only file to edit: lead_to, from_email, name/phone/email shown on page), .htaccess blocking config and CSV. Rebuild index.html with `python3 build_page.py && python3 build_siteground.py`, then re-zip. README.md has the upload steps. Tested locally with PHP 8.3: validation, honeypot, placeholder lockout, CSV, config blocked; mail() itself untested (no mail server here).
