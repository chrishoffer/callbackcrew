# Callback Crew report card (handyman grader), Nov 30, 2026

Private page: https://claude.ai/artifact/1xp8SGtxdRyenVQmdLbo5D
Source: page.src.html. Build: `python3 build.py` (pulls ../check-page/sprite.svg and ../check-page/shops.json into index.html), then republish index.html.

## How it works
- Shop picks itself from the 222-shop list (plumbing, HVAC, electrical, roofing, Nov 10 data). Website and booking checks prefill from that data; review rating/count prefill for the 30 shops we have them for.
- Handymen and anyone not on the list grade themselves ("Grade it yourself").
- Google profile questions are always self-answered (we never read profiles).
- Lead form saves to the page's own database (collection `leads`); only Chris (owner) sees the list, in the owner panel at the bottom.

## Scoring (100 points)
Website 25 (tap-to-call 7, clear call-to-action 6, text option 4, hours 4, https 4; no site = 0)
Online booking 20 (scheduler 20, request form 10, none 0)
Google profile 20 (claimed 8, details match 6, photos 3, posts 3)
Reviews 20 (rating up to 8, count up to 8, asks for reviews up to 4)
Missed-call follow-up 15 (automatic text 15, same day 7, later 3, none 0)
Grades: A 90+, B 80+, C 70+, D 60+, else F.
Missed-money math same as the check page (Invoca, May 2024: 27% of calls missed).

## Not checked
- grade.owner.com would not load from here (fetch and browser both refused), so this is an original design from public write-ups, not a copy of its flow.
- Not viewed in a real browser; syntax checked only.

## What a live lookup would need
- Google Places API (New) for profile, rating, review count, photos, hours. Pricing read Nov 11: Text Search Pro $32 per 1,000 after 5,000 free a month; Place Details Pro $17 per 1,000 after 5,000 free.
- A small server function to fetch and score the shop's site (treat a blocked fetch as "couldn't read", not a fail; Popmenu's suit against Owner.com alleges its scan tripped site security).
- Optional PageSpeed API for speed.
- Hosting plus an inbox for leads (his SiteGround plan fits; same send.php pattern as the check page).
