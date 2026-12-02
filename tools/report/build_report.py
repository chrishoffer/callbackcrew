#!/usr/bin/env python3
"""Monthly "calls we saved you" report: one printable page per client, built from a CSV.

    python3 tools/report/build_report.py --client clients/_sample.json \\
        --csv tools/report/sample-2026-11.csv --month 2026-11

Writes dist/reports/<slug>-<YYYY-MM>.html and a matching .trace.json that says exactly
which CSV rows each number came from. Python 3, standard library only.

The CSV (one row per event):
    date      when it happened, local time (2026-11-02 10:17:04, 2026-11-02T10:17, or 11/02/2026 10:17 AM)
    type      missed_call, text_sent, reply, booking, review_request, review_received
              (plain-English versions like "Missed call" or "Review received" work too)
    contact   optional; any label that matches the same person across rows (last 4 digits is plenty).
              Needed only for the "texted back within a minute" figure.
    note      optional, ignored
Column names can differ: pass --map '{"date": "Date Created", "type": "Event"}'.

A short tally CSV also works (headers: metric,count) when you only have totals. The charts
that need dates are left out and the page says so.
"""
import argparse
import csv
import datetime as dt
import html
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TYPES = ["missed_call", "text_sent", "reply", "booking", "review_request", "review_received"]
SYNONYMS = {
    "missed_call": ["missed_call", "missed", "missed_calls", "no_answer", "call_missed", "missed_inbound_call"],
    "text_sent": ["text_sent", "text_back", "textback", "sms_sent", "text", "auto_text", "missed_call_text"],
    "reply": ["reply", "replied", "inbound_sms", "sms_reply", "text_reply", "response"],
    "booking": ["booking", "booked", "appointment", "appointment_booked"],
    "review_request": ["review_request", "review_requested", "review_ask", "review_request_sent"],
    "review_received": ["review_received", "new_review", "review", "google_review"],
}
LOOKUP = {s: t for t, ss in SYNONYMS.items() for s in ss}
DATE_FORMATS = ["%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%dT%H:%M", "%Y-%m-%d",
                "%m/%d/%Y %I:%M %p", "%m/%d/%Y %I:%M:%S %p", "%m/%d/%Y %H:%M", "%m/%d/%Y"]
DAYKEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
LABELS = {"missed_call": "Missed calls", "text_sent": "Texted back", "reply": "Replied", "booking": "Booked",
          "review_request": "Review requests", "review_received": "New reviews"}


class ReportError(Exception):
    pass


def norm_type(v):
    k = re.sub(r"[\s\-]+", "_", (v or "").strip().lower())
    return LOOKUP.get(k)


def parse_date(v):
    v = (v or "").strip()
    v = re.sub(r"(\.\d+)?(Z|[+-]\d{2}:?\d{2})$", "", v)   # drop fractions and zone; times are read as local
    for f in DATE_FORMATS:
        try:
            return dt.datetime.strptime(v, f)
        except ValueError:
            pass
    return None


def ranges(nums):
    """[2,3,4,9] -> '2–4, 9'"""
    out, start, prev = [], None, None
    for n in sorted(nums):
        if start is None:
            start = prev = n
        elif n == prev + 1:
            prev = n
        else:
            out.append(f"{start}" if start == prev else f"{start}–{prev}")
            start = prev = n
    if start is not None:
        out.append(f"{start}" if start == prev else f"{start}–{prev}")
    return ", ".join(out) if out else "none"


def read_events(path, month, colmap):
    with open(path, newline="", encoding="utf-8-sig") as f:
        rows = list(csv.reader(f))
    if not rows:
        raise ReportError("The CSV is empty.")
    head = [h.strip() for h in rows[0]]
    low = [h.lower() for h in head]
    if "metric" in low and "count" in low:
        return read_tally(rows, low)
    want = {"date": colmap.get("date", "date"), "type": colmap.get("type", "type"), "contact": colmap.get("contact", "contact")}
    idx = {}
    for k, name in want.items():
        if name.lower() in low:
            idx[k] = low.index(name.lower())
    if "date" not in idx or "type" not in idx:
        raise ReportError(f"Couldn't find the date and type columns. The CSV has: {', '.join(head)}. Pass --map to name them.")
    y, m = month
    events, skipped = [], {"other_month": [], "bad_date": [], "unknown_type": []}
    for line_no, r in enumerate(rows[1:], start=2):        # line numbers as a spreadsheet shows them
        if not any(c.strip() for c in r):
            continue
        cell = lambda k: r[idx[k]].strip() if k in idx and idx[k] < len(r) else ""
        when, typ = parse_date(cell("date")), norm_type(cell("type"))
        if when is None:
            skipped["bad_date"].append(line_no); continue
        if typ is None:
            skipped["unknown_type"].append(line_no); continue
        if (when.year, when.month) != (y, m):
            skipped["other_month"].append(line_no); continue
        events.append({"line": line_no, "when": when, "type": typ, "contact": cell("contact")})
    return {"kind": "events", "events": events, "skipped": skipped, "total_rows": len(rows) - 1}


def read_tally(rows, low):
    mi, ci = low.index("metric"), low.index("count")
    counts, lines, unknown = {t: 0 for t in TYPES}, {t: [] for t in TYPES}, []
    for line_no, r in enumerate(rows[1:], start=2):
        if not any(c.strip() for c in r):
            continue
        t = norm_type(r[mi])
        try:
            n = int(float(r[ci]))
        except (ValueError, IndexError):
            t = None
        if t is None:
            unknown.append(line_no); continue
        counts[t] += n; lines[t].append(line_no)
    return {"kind": "tally", "counts": counts, "lines": lines, "skipped": {"unknown_type": unknown}, "total_rows": len(rows) - 1}


def when_bucket(t, hours):
    h = hours.get(DAYKEYS[t.weekday()])
    if not h:
        return "closed"
    o = [int(x) for x in h[0].split(":")]; c = [int(x) for x in h[1].split(":")]
    mins = t.hour * 60 + t.minute
    return "open" if o[0] * 60 + o[1] <= mins < c[0] * 60 + c[1] else "after"


def month_weeks(y, m):
    """True Monday-Sunday weeks inside the month: [(start, end)], first and last may be short."""
    d = dt.date(y, m, 1)
    last = dt.date(y + (m == 12), m % 12 + 1, 1) - dt.timedelta(days=1)
    spans = []
    while d <= last:
        end = min(last, d + dt.timedelta(days=6 - d.weekday()))
        spans.append((d, end))
        d = end + dt.timedelta(days=1)
    return spans


def compute(data, month, hours):
    y, m = month
    trace = []
    if data["kind"] == "tally":
        c = data["counts"]
        for t in TYPES:
            trace.append({"number": LABELS[t], "value": c[t], "rule": f'sum of "count" on rows whose metric is {t.replace("_", " ")}', "rows": ranges(data["lines"][t])})
        res = {"counts": c, "fast": None, "weeks": None, "when": None}
    else:
        ev = data["events"]
        by = {t: [e for e in ev if e["type"] == t] for t in TYPES}
        c = {t: len(by[t]) for t in TYPES}
        for t in TYPES:
            trace.append({"number": LABELS[t], "value": c[t], "rule": f"rows with type {t} dated {dt.date(y, m, 1):%B %Y}", "rows": ranges(e["line"] for e in by[t])})
        # texted back within a minute: a text_sent to the same contact 0-60 s after the missed call
        fast = None
        if all(e["contact"] for e in by["missed_call"] + by["text_sent"]) and by["missed_call"]:
            texts = sorted(by["text_sent"], key=lambda e: e["when"])
            hit, used = [], set()
            for mc in by["missed_call"]:
                for tx in texts:
                    if id(tx) in used or tx["contact"] != mc["contact"]:
                        continue
                    gap = (tx["when"] - mc["when"]).total_seconds()
                    if 0 <= gap <= 60:
                        hit.append(mc["line"]); used.add(id(tx)); break
            fast = len(hit)
            trace.append({"number": "Texted back within a minute", "value": fast,
                          "rule": "missed calls followed by a text_sent to the same contact within 60 seconds", "rows": ranges(hit)})
        # missed calls by calendar week, Monday to Sunday. A week cut off by the start or end
        # of the month is its own bar, labeled with how many days it covers.
        weeks = []
        for d, end in month_weeks(y, m):
            lines = [e["line"] for e in by["missed_call"] if d <= e["when"].date() <= end]
            days = (end - d).days + 1
            dates = f"{d:%b} {d.day}" + (f"–{end.day}" if end != d else "")
            short = f"{days} day{'s' if days > 1 else ''}" if days < 7 else ""
            lab = dates + (f" ({short})" if short else "")
            weeks.append({"label": lab, "dates": dates, "days": days, "start": d.isoformat(), "end": end.isoformat(), "value": len(lines)})
            trace.append({"number": f"Missed calls, {lab}", "value": len(lines), "rule": "missed_call rows that week", "rows": ranges(lines)})
        # when calls were missed, against the client's posted hours
        when = {"open": [], "after": [], "closed": []}
        for e in by["missed_call"]:
            when[when_bucket(e["when"], hours)].append(e["line"])
        names = {"open": "During business hours", "after": "Before or after hours", "closed": "On days you're closed"}
        for k in ["open", "after", "closed"]:
            trace.append({"number": f"Missed calls, {names[k].lower()}", "value": len(when[k]), "rule": "missed_call rows, timed against the posted hours", "rows": ranges(when[k])})
        off = when["after"] + when["closed"]
        trace.append({"number": "Missed calls outside posted hours", "value": len(off),
                      "rule": "before or after hours plus days you're closed", "rows": ranges(off)})
        res = {"counts": c, "fast": fast, "weeks": weeks, "when": {names[k]: len(when[k]) for k in ["open", "after", "closed"]}}
    s = data["skipped"]
    notes = []
    if s.get("other_month"):
        notes.append(f"{len(s['other_month'])} row(s) from other months left out (rows {ranges(s['other_month'])})")
    if s.get("bad_date"):
        notes.append(f"{len(s['bad_date'])} row(s) with a date that couldn't be read left out (rows {ranges(s['bad_date'])})")
    if s.get("unknown_type"):
        notes.append(f"{len(s['unknown_type'])} row(s) with an unknown type left out (rows {ranges(s['unknown_type'])})")
    res["trace"], res["notes"] = trace, notes
    return res


# ---------------------------------------------------------------- page

def pct(a, b):
    return f"{round(100 * a / b)}%" if b else "–"


def hbars(items, color, max_w=170):
    """Horizontal bars, one hue, value at the tip. items: [(label, value)]"""
    top = max([v for _, v in items] + [1])
    row_h, bar_h, lab_w = 25, 14, 128
    h = row_h * len(items)
    out = [f'<svg class="chart" viewBox="0 0 {lab_w + max_w + 48} {h}" role="img" aria-label="{html.escape(", ".join(f"{l}: {v}" for l, v in items))}">']
    for i, (lab, v) in enumerate(items):
        y = i * row_h + (row_h - bar_h) / 2
        w = max(0, v / top * max_w)
        out.append(f'<text x="0" y="{y + bar_h / 2 + 5}" class="lab">{html.escape(lab)}</text>')
        if w > 0:
            r = min(4, w / 2)
            out.append(f'<path d="M{lab_w},{y} h{w - r} a{r},{r} 0 0 1 {r},{r} v{bar_h - 2 * r} a{r},{r} 0 0 1 -{r},{r} h-{w - r} z" fill="{color}"><title>{html.escape(lab)}: {v}</title></path>')
        out.append(f'<text x="{lab_w + w + 8}" y="{y + bar_h / 2 + 5}" class="val">{v}</text>')
    out.append(f'<line x1="{lab_w}" y1="0" x2="{lab_w}" y2="{h}" class="axis"/></svg>')
    return "".join(out)


def columns(items, color, height=104, width=330):
    """Vertical bars. items: [(label, value, second_line_or_"", full_label_for_tooltips)]"""
    top = max([it[1] for it in items] + [1])
    n = len(items)
    two = any(it[2] for it in items)
    slot, bar_w = width / max(n, 1), 24
    W, base = width, height - (31 if two else 20)
    out = [f'<svg class="chart" viewBox="0 0 {W} {height}" role="img" aria-label="{html.escape(", ".join(f"{it[3]}: {it[1]}" for it in items))}">']
    for i, (lab, v, sub, full) in enumerate(items):
        x = i * slot + (slot - bar_w) / 2
        hgt = v / top * (base - 20)
        if hgt > 0:
            r = min(4, hgt / 2)
            out.append(f'<path d="M{x},{base} v-{hgt - r} a{r},{r} 0 0 1 {r},-{r} h{bar_w - 2 * r} a{r},{r} 0 0 1 {r},{r} v{hgt - r} z" fill="{color}"><title>{html.escape(full)}: {v}</title></path>')
        out.append(f'<text x="{x + bar_w / 2}" y="{base - hgt - 6}" class="val" text-anchor="middle">{v}</text>')
        out.append(f'<text x="{x + bar_w / 2}" y="{base + 15}" class="lab" text-anchor="middle">{html.escape(lab)}</text>')
        if sub:
            out.append(f'<text x="{x + bar_w / 2}" y="{base + 27}" class="lab sub" text-anchor="middle">{html.escape(sub)}</text>')
    out.append(f'<line x1="0" y1="{base}" x2="{W}" y2="{base}" class="axis"/></svg>')
    return "".join(out)


CSS = """
@page { size: letter; margin: 0.45in; }
:root { --ink:#0f2033; --ink2:#34475d; --mute:#5a6b7f; --line:#e3e8ef; --soft:#f6f8fb; --navy:#14213d; --pri:#4338ca; --ok:#0a7d55; --amber:#f2b33d; }
* { box-sizing: border-box; }
html, body { margin: 0; background: #fff; color: var(--ink); font: 400 12.5px/1.45 "Hanken Grotesk", "Helvetica Neue", Arial, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { max-width: 7.6in; margin: 0 auto; padding: 0; }
@media screen { body { background: #eef1f5; padding: 24px 12px; } .page { background: #fff; padding: 0.45in; box-shadow: 0 10px 30px rgba(20,33,61,.12); border-radius: 8px; } }
h1, h2, h3 { font-family: "Schibsted Grotesk", "Helvetica Neue", Arial, sans-serif; margin: 0; letter-spacing: -0.02em; line-height: 1.1; }
.top { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; border-bottom: 3px solid var(--navy); padding-bottom: 10px; }
.top small { display: block; color: var(--mute); font-size: 11.5px; font-weight: 600; }
.top h1 { font-size: 26px; }
.top .for { text-align: right; }
.top .for b { display: block; font-family: "Schibsted Grotesk", Arial, sans-serif; font-size: 16px; max-width: 3.6in; }
.top { position: relative; }
.sample { position: absolute; left: 50%; bottom: -13px; transform: translateX(-50%); margin: 0; white-space: nowrap; padding: 2px 12px; border: 1.5px solid #b8641a; border-radius: 999px; background: #fdf4e7; color: #6b3a0c; font-size: 11px; line-height: 1.45; font-weight: 600; }
.top.is-sample + .tiles { margin-top: 15px; }
.tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 12px; }
.tile { border-radius: 10px; padding: 9px 12px 10px; color: #fff; }
.tile .n { font-family: "Schibsted Grotesk", Arial, sans-serif; font-weight: 700; font-size: 34px; line-height: 1; letter-spacing: -0.03em; }
.tile .l { font-weight: 600; font-size: 12.5px; margin-top: 4px; }
.tile .s { font-size: 11px; opacity: .9; margin-top: 2px; }
.t1 { background: var(--navy); } .t2 { background: var(--pri); } .t3 { background: #2f2a8f; }
.t4 { background: var(--ok); } .t5 { background: var(--amber); color: var(--ink); } .t6 { background: #b8641a; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 10px; }
.box { border: 1px solid var(--line); border-radius: 10px; padding: 8px 12px; }
.box h3 { font-size: 14px; margin-bottom: 2px; }
.box p.sub { color: var(--mute); font-size: 11px; margin: 0 0 6px; }
.chart { width: 100%; height: auto; display: block; }
.chart .lab { font-size: 11px; fill: var(--ink2); }
.chart .lab.sub { font-size: 10px; fill: var(--mute); }
.chart .val { font-size: 11.5px; font-weight: 700; fill: var(--ink); }
.chart .axis { stroke: #cfd6df; stroke-width: 1; }
.say { margin-top: 10px; background: var(--soft); border-left: 4px solid var(--pri); border-radius: 0 8px 8px 0; padding: 7px 12px; }
.say h3 { font-size: 14px; margin-bottom: 3px; }
.say ul { margin: 0; padding-left: 16px; }
.say li { margin: 1px 0; }
.nodata { color: var(--mute); font-style: italic; padding: 18px 0; }
.trace { margin-top: 9px; }
.trace h3 { font-size: 11px; color: var(--ink2); margin-bottom: 3px; }
.trace ul { list-style: none; margin: 0; padding: 0; columns: 2; column-gap: 16px; font-size: 8.2px; line-height: 1.28; color: var(--ink2); }
.trace li { break-inside: avoid; padding: 2px 0; border-bottom: 1px solid var(--line); }
.trace li b { color: var(--ink); }
.trace li span { color: var(--mute); }
.foot { margin-top: 6px; font-size: 9.5px; color: var(--mute); display: flex; justify-content: space-between; gap: 10px; }
.foot span:last-child { white-space: nowrap; }
"""


def site_brand():
    """Our name, from src/config/site.json (the one place it lives)."""
    try:
        with open(os.path.join(ROOT, "src", "config", "site.json"), encoding="utf-8") as f:
            return json.load(f)["brand"]
    except (OSError, ValueError, KeyError) as e:
        raise ReportError(f"can't read brand from src/config/site.json ({e})")


SAMPLE_BANNER = '<p class="sample" role="note">Sample report: made-up business and numbers, for illustration only.</p>'


def is_sample(client_path, client):
    """Samples: config file named with a leading "_", or a _note that says FICTIONAL."""
    return os.path.basename(client_path).startswith("_") or "FICTIONAL" in str(client.get("_note", ""))


def build_page(client, month, res, src_name, data_kind, sample=False):
    y, m = month
    c, mname = res["counts"], dt.date(y, m, 1).strftime("%B %Y")
    fast = res["fast"]
    tiles = [
        ("t1", c["missed_call"], "Missed calls", "calls nobody could pick up"),
        ("t2", c["text_sent"], "Texted back", (f"{fast} within a minute" if fast is not None else "automatic text in your name")),
        ("t3", c["reply"], "Replied", f"{pct(c['reply'], c['text_sent'])} of people texted"),
        ("t4", c["booking"], "Booked", "from a text-back conversation"),
        ("t5", c["review_request"], "Review requests", "sent after jobs"),
        ("t6", c["review_received"], "New Google reviews", f"{pct(c['review_received'], c['review_request'])} of requests"),
    ]
    tiles_html = "".join(f'<div class="tile {cls}"><div class="n">{n}</div><div class="l">{html.escape(l)}</div><div class="s">{html.escape(s)}</div></div>' for cls, n, l, s in tiles)
    funnel = hbars([("Missed calls", c["missed_call"]), ("Texted back", c["text_sent"]), ("Replied", c["reply"]), ("Booked", c["booking"])], "#4338ca")
    if res["weeks"] is not None:
        wk = [(w["dates"], w["value"], f'({w["days"]} day{"s" if w["days"] > 1 else ""})' if w["days"] < 7 else "", w["label"]) for w in res["weeks"]]
        weeks = columns(wk, "#14213d")
        whenc = hbars(list(res["when"].items()), "#14213d")
    else:
        weeks = whenc = '<p class="nodata">Needs dated rows. This report was built from totals only.</p>'
    reviews = hbars([("Requests sent", c["review_request"]), ("New reviews", c["review_received"])], "#b8641a")

    say = []
    if c["missed_call"]:
        if fast is not None and fast == c["missed_call"] == c["text_sent"]:
            say.append(f"{c['missed_call']} calls came in when nobody could pick up. Every one got a text back within a minute.")
        else:
            say.append(f"{c['missed_call']} calls came in when nobody could pick up. {c['text_sent']} got a text back"
                       + (f", {fast} of them within a minute." if fast is not None else "."))
    if c["reply"]:
        say.append(f"{c['reply']} people texted back, and {c['booking']} of those conversations ended in a booking.")
    if res["when"]:
        off = res["when"]["Before or after hours"] + res["when"]["On days you're closed"]
        if off:
            say.append(f"{off} of the missed calls came outside your posted hours, when a text was the only answer they'd get.")
    if c["review_request"]:
        say.append(f"{c['review_request']} customers were asked for a Google review after their job; {c['review_received']} left one.")
    if not say:
        say.append("A quiet month: nothing to report from the text-back or review requests.")

    trace_rows = "".join(f'<li><b>{html.escape(t["number"])}: {t["value"]}</b> = {html.escape(t["rule"])}. <span>Rows {html.escape(t["rows"])}</span></li>' for t in res["trace"])
    notes = ("; ".join(res["notes"]) + ".") if res["notes"] else "Every row in the file was used."
    gen = dt.date.today().strftime("%b %-d, %Y")
    title = f"Calls we saved you: {client['name']}, {mname}"
    brand = html.escape(site_brand())
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;600;700&family=Schibsted+Grotesk:wght@600;700&display=swap">
<style>{CSS}</style></head>
<body><div class="page">
  <header class="top{' is-sample' if sample else ''}">
    <div><small>{brand} monthly report</small><h1>Calls we saved you</h1></div>
    <div class="for"><b>{html.escape(client['name'])}</b><small>{mname}</small></div>
    {SAMPLE_BANNER if sample else ""}
  </header>
  <section class="tiles" aria-label="This month's numbers">{tiles_html}</section>
  <div class="grid2">
    <section class="box"><h3>From missed call to booked job</h3><p class="sub">Each step counts people, start to finish.</p>{funnel}</section>
    <section class="box"><h3>Missed calls by week</h3><p class="sub">Monday to Sunday. Short weeks show their days.</p>{weeks}</section>
  </div>
  <div class="grid2">
    <section class="box"><h3>When calls were missed</h3><p class="sub">Timed against the hours on your website.</p>{whenc}</section>
    <section class="box"><h3>Reviews</h3><p class="sub">One friendly ask after each job, one reminder.</p>{reviews}</section>
  </div>
  <section class="say"><h3>In plain English</h3><ul>{''.join(f'<li>{html.escape(s)}</li>' for s in say)}</ul></section>
  <section class="trace"><h3>How each number was counted (row numbers are as they appear in the spreadsheet, header = row 1)</h3>
    <ul>{trace_rows}</ul></section>
  <div class="foot"><span>Source: {html.escape(src_name)} ({'event rows' if data_kind == 'events' else 'totals'}). {html.escape(notes)}</span><span>Made {gen} · {brand}</span></div>
</div></body></html>
"""


def main(argv=None):
    ap = argparse.ArgumentParser(description="Build the monthly calls-we-saved-you report.")
    ap.add_argument("--client", required=True, help="client config, e.g. clients/_sample.json")
    ap.add_argument("--csv", required=True, help="the month's export")
    ap.add_argument("--month", required=True, help="YYYY-MM")
    ap.add_argument("--map", default="{}", help='column names if yours differ: {"date": "...", "type": "...", "contact": "..."}')
    ap.add_argument("--sample", action="store_true", help="mark the report as a made-up sample (automatic for sample client configs)")
    ap.add_argument("--out", help="output .html (default dist/reports/<slug>-<month>.html)")
    a = ap.parse_args(argv)
    mm = re.fullmatch(r"(\d{4})-(\d{2})", a.month)
    if not mm or not 1 <= int(mm.group(2)) <= 12:
        raise ReportError("--month must look like 2026-11")
    month = (int(mm.group(1)), int(mm.group(2)))
    with open(a.client, encoding="utf-8") as f:
        client = json.load(f)
    data = read_events(a.csv, month, json.loads(a.map))
    res = compute(data, month, client.get("hours", {}))
    sample = a.sample or is_sample(a.client, client)
    page = build_page(client, month, res, os.path.basename(a.csv), data["kind"], sample)
    out = a.out or os.path.join(ROOT, "dist", "reports", f"{client['slug']}-{a.month}.html")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8") as f:
        f.write(page)
    trace_path = out[:-5] + ".trace.json"
    with open(trace_path, "w", encoding="utf-8") as f:
        json.dump({"client": client["name"], "month": a.month, "source": os.path.basename(a.csv), "kind": data["kind"], "sample": sample,
                   "counts": res["counts"], "texted_within_a_minute": res["fast"], "weeks": res["weeks"], "when": res["when"],
                   "trace": res["trace"], "notes": res["notes"]}, f, indent=2)
    print(f"Wrote {os.path.relpath(out, ROOT)} and {os.path.relpath(trace_path, ROOT)}")
    for n in res["notes"]:
        print("  note: " + n)
    return out


if __name__ == "__main__":
    try:
        main()
    except ReportError as e:
        print("Report not built:", e, file=sys.stderr)
        sys.exit(1)
