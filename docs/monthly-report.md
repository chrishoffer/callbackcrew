# The monthly "calls we saved you" report

One printable page per customer per month: missed calls, texts sent back, replies, bookings, review requests and new reviews, with simple charts and a plain-English summary. Every number on the page traces to a row in the data file; the bottom of the report lists exactly which rows each number came from.

**How it works for Chris (no terminal):** export the month from the customer's HighLevel sub-account, drop the CSV file into the chat, and say which customer and month. Claude builds the report, checks it prints on one page, and sends back the PDF to forward to the customer.

---

## 1. Getting the data out of HighLevel

What the report needs, for one calendar month:

| Number | What counts |
|---|---|
| Missed calls | Calls to the customer's business number that nobody answered and that forwarded to the HighLevel number |
| Texted back | Text-back messages the workflow sent |
| Replied | Replies from those callers |
| Booked | Bookings that came out of a text-back conversation |
| Review requests | Review request texts or emails sent after jobs |
| New reviews | New Google reviews that month |

**Which HighLevel screens give these is [to confirm on the first customer]:** likely the call log (missed calls), the conversations or workflow history (texts sent and replies), the calendar's appointments (bookings) and the reputation/reviews area (requests and reviews). Export what you can as CSV. Two shapes of file work:

### Option A: one row per event (best: gives the weekly and after-hours charts)

| date | type | contact | note |
|---|---|---|---|
| 2026-11-02 10:17:04 | missed_call | x0101 | |
| 2026-11-02 10:17:31 | text_sent | x0101 | |

- **date:** when it happened, local time. `2026-11-02 10:17:04`, `2026-11-02T10:17` and `11/02/2026 10:17 AM` all work.
- **type:** `missed_call`, `text_sent`, `reply`, `booking`, `review_request`, `review_received`. Plain-English versions like "Missed Call", "SMS Sent", "Text Reply", "Review Requested" and "New Review" are understood too.
- **contact:** optional. Anything that matches the same person across rows (the last 4 digits of the phone is plenty). Only needed for "texted back within a minute".
- **Different column names are fine.** HighLevel's export might call them "Date Created" and "Event"; tell Claude, and it maps them.
- **Several exports can be stacked** into one file (call log rows, then text rows, then review rows) as long as each row has a date and a type.

### Option B: just the totals (quickest)

| metric | count |
|---|---|
| Missed calls | 18 |
| Texts sent | 18 |
| Replies | 9 |
| Bookings | 4 |
| Review requests | 25 |
| New reviews | 6 |

The tiles, the missed-call-to-booking chart and the reviews chart fill in; the weekly and after-hours charts say they need dated rows.

---

## 2. What the report checks for you

- Rows from other months are left out and listed at the bottom of the page.
- Rows with a date or type it can't read are left out and listed too, so nothing is silently dropped or double-counted.
- "When calls were missed" uses the customer's hours from their site config (`clients/<slug>.json`), the same hours shown on their website.
- Percentages show "–" instead of anything misleading when there's nothing to divide by.
- A quiet month says so plainly. The report never adds numbers that aren't in the file and never promises results.

## 3. Privacy

Exports contain customers' phone numbers. Keep raw exports in the `reports-data/` folder, which git ignores, and delete them once the report is sent. The report itself shows only counts and CSV row numbers, never a phone number or name.

## 4. For Claude: building it

```bash
python3 tools/report/build_report.py --client clients/<slug>.json --csv reports-data/<file>.csv --month 2026-11
```

Writes `dist/reports/<slug>-<month>.html` plus `.trace.json`. Add `--map '{"date": "Date Created", "type": "Event", "contact": "Phone"}'` when the column names differ. Sample clients (config file name starting with "_" or a `_note` containing FICTIONAL) get a "Sample report: made-up business and numbers" banner automatically, and `--sample` forces it on; real clients never get it. Make the PDF with Chromium (Letter, print backgrounds on) and confirm it is one page before sending. `node tests/phase5.js` checks the whole thing against the fictional sample (`tools/report/sample-2026-11.csv`, made by `make_sample_csv.py`).
