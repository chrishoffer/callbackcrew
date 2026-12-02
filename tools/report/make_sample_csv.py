#!/usr/bin/env python3
"""Writes tools/report/sample-2026-11.csv: FICTIONAL activity for the sample client
(Dent Ridge Handyman, also fictional) for November 2026. Seeded, so it's the same every run.
Contacts are fake 555 numbers shown only by their last 4 digits."""
import csv, datetime as dt, os, random

random.seed(1126)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "sample-2026-11.csv")
rows = []
def add(t, typ, contact="", note=""):
    rows.append([t.strftime("%Y-%m-%d %H:%M:%S"), typ, contact, note])

# two October rows, to show that rows outside the month are skipped
add(dt.datetime(2026, 10, 30, 15, 2, 0), "missed_call", "x0150")
add(dt.datetime(2026, 10, 30, 15, 2, 40), "text_sent", "x0150", "business hours")

# 22 missed calls in November: weekday daytime, evenings, and weekends
slots = ([(d, h) for d, h in [(2, 10), (3, 14), (4, 9), (5, 13), (6, 11), (9, 15), (10, 10), (12, 14), (13, 9), (17, 11), (18, 16), (20, 10), (24, 13)]]
         + [(d, h) for d, h in [(3, 19), (11, 18), (16, 20), (19, 7), (23, 19)]]
         + [(d, h) for d, h in [(8, 14), (15, 10), (22, 16), (29, 11)]])
replied = {0, 1, 3, 5, 7, 8, 11, 13, 14, 16, 18, 19, 21}          # 13 reply
booked = {0, 3, 7, 11, 13, 18, 21}                                 # 7 of those book
for i, (day, hour) in enumerate(slots):
    who = f"x{101 + i:04d}"
    t = dt.datetime(2026, 11, day, hour, random.randint(0, 59), random.randint(0, 59))
    add(t, "missed_call", who)
    add(t + dt.timedelta(seconds=random.randint(12, 48)), "text_sent", who)
    if i in replied:
        r = t + dt.timedelta(minutes=random.randint(3, 95))
        add(r, "reply", who)
        if i in booked:
            add(r + dt.timedelta(minutes=random.randint(10, 300)), "booking", who, "booked from text-back")

# 31 review requests after jobs, 9 new reviews
for j in range(31):
    day = 2 + (j * 27) // 31
    add(dt.datetime(2026, 11, day, random.choice([11, 13, 15, 17]), random.randint(0, 59)), "review_request", f"x{300 + j:04d}")
for k, j in enumerate([0, 2, 5, 9, 12, 16, 20, 25, 28]):
    day = min(30, 2 + (j * 27) // 31 + random.randint(0, 2))
    add(dt.datetime(2026, 11, day, random.choice([18, 19, 20, 21]), random.randint(0, 59)), "review_received", f"x{300 + j:04d}")

rows.sort(key=lambda r: r[0])
with open(OUT, "w", newline="", encoding="utf-8") as f:
    w = csv.writer(f)
    w.writerow(["date", "type", "contact", "note"])
    w.writerows(rows)
print(f"wrote {OUT}: {len(rows)} rows")
