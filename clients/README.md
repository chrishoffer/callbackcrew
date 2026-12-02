# Client sites

One JSON file per customer builds a five-page site: home, services, where we work, reviews, book now.

```bash
python3 build.py clients/acme-handyman.json
```
Output: `dist/<slug>/` and `dist/<slug>-upload.zip`. `python3 build.py` with no arguments builds every file in this folder plus the Callback Crew site.

## Add a customer
1. Copy `_sample.json` to `<their-name>.json` (no leading underscore; `_` files are samples).
2. Fill in every field. Anything you don't know yet stays as a `[PLACEHOLDER]` and shows on the page in amber, so it's hard to miss.
3. Photos: put them in `clients/<slug>/photos/` and list them under `"photos"` as `{"file": "porch.jpg", "alt": "what's in the photo"}`. Real job photos only, never stock. *(The template has the slot; the sample has no photos.)*
4. Build, then preview: `php -S localhost:8000 -t dist/<slug>`.

## Fields
| Field | What it does |
|---|---|
| `slug` | Folder and zip name: lowercase letters, numbers, dashes |
| `name`, `short_name` | Full business name; short name used in texts and the call bar |
| `area_label` | How the area reads in a sentence ("the West Side and the river towns") |
| `tagline`, `intro` | Hero headline and the paragraph under it |
| `phone`, `text_phone` | Tap-to-call and tap-to-text numbers (text defaults to phone) |
| `email`, `domain` | Optional; domain turns on canonical links and the https redirect target |
| `force_https` | Adds the https redirect to `.htaccess`. Install the SSL certificate first |
| `insured_line` | Short trust line under the hero and in the footer. Only what's true |
| `fonts` | `sturdy` (Schibsted + Hanken), `friendly` (Bricolage + Figtree), or `classic` (Fraunces + Instrument Sans) |
| `colors.brand`, `colors.accent` | Brand must have 4.5:1 contrast with white text; the build refuses lighter colors |
| `booking_embed` | The HighLevel calendar embed code, or a placeholder |
| `review_link` | The Google review link for the reviews page |
| `missed_call_minutes` | How fast the missed-call text goes out, as set in HighLevel. Shown on the home page: `1` reads "within a minute", `5` reads "within 5 minutes". Defaults to 1 if left out |
| `hours` | `mon`–`sun`, each `["07:30", "17:00"]` or `null` for closed. Drives the table, "open now" and Google's business data |
| `after_hours` | One sentence under the hours |
| `services` | Name, icon (from `src/partials/sprite.svg`), one-line blurb, example jobs |
| `regions` | Groups of towns for the service area page |
| `reviews` | Quote, name, town. Mark samples `"sample": true`; they're labeled on the page. Only use real reviews with the customer's OK |
| `faq` | Short Q&A on the services page |
| `_grader_profile` | Test data only (the sample's fictional Google and missed-call answers) |
