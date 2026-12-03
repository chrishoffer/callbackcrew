#!/usr/bin/env python3
"""Check one business's public website for the report card's website and booking questions,
and make a pre-filled report card Chris can open in the app.

    python3 tools/check_site.py "Business name" example.com --trade Handyman --town Westwood --out <dir>

What it does (gently): at most two page requests per business, the home page plus one linked
contact/booking/estimate page on the same site. No logins, no forms submitted, nothing sent to
the business. If the site can't be read, it says so and leaves those answers for Chris.

Answers it can fill (the 45 website and booking points):
  tap    a tel: link anywhere
  cta    a tel: link in the header or near the top of the page
  text   an sms: link, or wording like "text us"
  hrs    business hours (days with times) or "24/7"
  https  the site ends up on https
  book   an online scheduler (sched), otherwise a contact/estimate form (form), otherwise none
The Google profile, reviews and missed-call questions are left for Chris to answer.

Results are about real businesses: keep them out of the project (write to the scratchpad or
reports-data/, which git ignores). Python 3 standard library only.
"""
import argparse
import datetime as dt
import html as htmlmod
import json
import os
import re
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UA = "Mozilla/5.0 (compatible; report-card-check/1.0; one-time website check)"
MAX_BYTES = 2_000_000
SCHEDULERS = [
    "housecallpro.com", "book.housecallpro", "getjobber.com", "clienthub.getjobber", "calendly.com", "acuityscheduling.com",
    "setmore.com", "squareup.com/appointments", "square.site/book", "app.squareup.com/appointments", "leadconnectorhq.com",
    "msgsndr.com", "link.msgsndr", "widgets.leadconnectorhq", "servicetitan.com", "scheduler.servicetitan", "booksy.com",
    "vagaro.com", "simplybook.me", "zcal.co", "youcanbook.me", "tidycal.com", "hubspot.com/meetings", "meetings.hubspot",
    "cal.com/", "workiz.com", "fieldedge", "kickserv.com", "markate.com", "joist.com",
]
DAYS = r"(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?"
TIME = r"\d{1,2}(:\d{2})?\s*(a\.?m\.?|p\.?m\.?)"


def ssl_context():
    for p in [os.environ.get("SSL_CERT_FILE"), os.environ.get("REQUESTS_CA_BUNDLE"), "/root/.ccr/ca-bundle.crt"]:
        if p and os.path.exists(p):
            return ssl.create_default_context(cafile=p)
    return ssl.create_default_context()


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html,*/*;q=0.5"})
    with urllib.request.urlopen(req, timeout=20, context=ssl_context()) as r:
        ctype = r.headers.get("Content-Type", "")
        body = r.read(MAX_BYTES + 1)[:MAX_BYTES]
        enc = (re.search(r"charset=([\w-]+)", ctype) or [None, "utf-8"])[1]
        return r.geturl(), r.status, body.decode(enc, errors="replace")


def visible_text(h):
    h = re.sub(r"(?is)<(script|style|noscript|svg)[^>]*>.*?</\1>", " ", h)
    return re.sub(r"\s+", " ", htmlmod.unescape(re.sub(r"(?s)<[^>]+>", " ", h)))


def check_html(h, final_url):
    found, ans = {}, {}
    low = h.lower()
    tels = re.findall(r'href\s*=\s*["\']\s*tel:([^"\']+)', h, re.I)
    ans["tap"] = bool(tels)
    found["tap"] = f"tel: link to {tels[0].strip()}" if tels else "no tap-to-call (tel:) link found"
    # call button near the top: a tel: link inside <header>, or within the first stretch of the page body
    head = re.search(r"(?is)<header\b.*?</header>", h)
    body_start = low.find("<body")
    top = h[body_start: body_start + 12000] if body_start >= 0 else h[:12000]
    in_header = bool(head and re.search(r"tel:", head.group(0), re.I))
    near_top = bool(re.search(r"tel:", top, re.I))
    ans["cta"] = in_header or near_top
    found["cta"] = "tel: link in the page header" if in_header else ("tel: link near the top of the page" if near_top else "no call link near the top")
    sms = re.search(r'href\s*=\s*["\']\s*sms:', h, re.I)
    txt = visible_text(h)
    text_words = re.search(r"\b(text us|text or call|call or text|send us a text|text \(?\d{3}|text message us)\b", txt, re.I)
    ans["text"] = bool(sms or text_words)
    found["text"] = "sms: link" if sms else (f'says "{text_words.group(0)}"' if text_words else "no text option found")
    hrs = re.search(DAYS + r"[^.]{0,40}?" + TIME, txt, re.I) or re.search(r"\b(24/7|24 hours|open 24|24-hour)\b", txt, re.I)
    ans["hrs"] = bool(hrs)
    found["hrs"] = f'"{hrs.group(0)[:60].strip()}"' if hrs else "no hours found"
    ans["https"] = final_url.lower().startswith("https://")
    found["https"] = "site loads on https" if ans["https"] else "site loads on plain http"
    sched = next((d for d in SCHEDULERS if d in low), None)
    forms = [f for f in re.findall(r"(?is)<form\b.*?</form>", h) if not re.search(r'role=["\']search|name=["\']s["\']|type=["\']search', f, re.I)
             and re.search(r'type=["\'](email|tel)|<textarea', f, re.I)]
    builder_form = re.search(r"(wpforms|gform_wrapper|ninja-forms|wpcf7|hsforms|jotform|typeform|forms\.gle|formstack|wufoo|cognitoforms)", low)
    if sched:
        ans["book"], found["book"] = "sched", f"online scheduler ({sched})"
    elif forms or builder_form:
        ans["book"], found["book"] = "form", "contact or estimate form" + (f" ({builder_form.group(1)})" if builder_form and not forms else "")
    else:
        ans["book"], found["book"] = "none", "no booking or request form found"
    return ans, found


def merge(a, b):
    """Combine home page and one inner page: a 'yes' on either counts; booking takes the best."""
    order = {"none": 0, "form": 1, "sched": 2}
    out = dict(a)
    for k in ["tap", "text", "hrs"]:
        out[k] = a.get(k) or b.get(k)
    out["book"] = max([a.get("book", "none"), b.get("book", "none")], key=lambda v: order[v])
    return out


def inner_link(h, base):
    host = urllib.parse.urlparse(base).netloc.lower().removeprefix("www.")
    best = None
    for href, label in re.findall(r'(?is)<a\b[^>]*href\s*=\s*["\']([^"\'#]+)["\'][^>]*>(.*?)</a>', h):
        text = re.sub(r"<[^>]+>", " ", label).strip().lower()
        u = urllib.parse.urljoin(base, href)
        pu = urllib.parse.urlparse(u)
        if pu.scheme not in ("http", "https") or pu.netloc.lower().removeprefix("www.") != host:
            continue
        score = 3 if re.search(r"\b(book|schedule)\b", text + " " + pu.path) else 2 if re.search(r"\b(estimate|quote|request)\b", text + " " + pu.path) else 1 if re.search(r"\bcontact\b", text + " " + pu.path) else 0
        if score and (not best or score > best[0]):
            best = (score, u)
    return best[1] if best else None


def check(name, site, trade, town):
    site = site.strip()
    url = site if re.match(r"(?i)^https?://", site) else "https://" + site
    rec = {"name": name, "site": site, "trade": trade, "town": town, "checked": dt.datetime.now().strftime("%Y-%m-%d %H:%M"), "pages": []}
    try:
        final, status, h = fetch(url)
    except Exception as e:
        if url.startswith("https://") and not re.match(r"(?i)^https://", site):
            try:
                final, status, h = fetch("http://" + site)
            except Exception as e2:
                rec.update(readable=False, error=f"{type(e2).__name__}: {str(e2)[:120]}"); return rec
        else:
            rec.update(readable=False, error=f"{type(e).__name__}: {str(e)[:120]}"); return rec
    rec["pages"].append(final)
    if len(visible_text(h)) < 200:
        rec.update(readable=False, error="page has almost no readable text (it may need JavaScript to show anything)"); return rec
    ans, found = check_html(h, final)
    inner = inner_link(h, final)
    if inner and inner.rstrip("/") != final.rstrip("/"):
        try:
            f2, _, h2 = fetch(inner)
            rec["pages"].append(f2)
            a2, fd2 = check_html(h2, f2)
            merged = merge(ans, a2)
            for k in ["tap", "text", "hrs", "book"]:
                if merged[k] != ans[k]:
                    found[k] = fd2[k] + " (on " + urllib.parse.urlparse(f2).path + ")"
            ans = merged
        except Exception:
            pass
    rec.update(readable=True, answers=dict(hasSite=True, **ans), found=found)
    return rec


def write_card(rec, out_dir):
    """A single-file report card with the website and booking answers filled in."""
    sys.path.insert(0, os.path.join(ROOT, "tools"))
    import preview
    src = os.path.join(ROOT, "dist", "marketing", "index.html")
    if not os.path.exists(src):
        raise SystemExit("Build the marketing site first: python3 build.py marketing")
    page = preview.pack(os.path.join(ROOT, "dist", "marketing"), open(src, encoding="utf-8").read())
    if rec.get("readable"):
        note = (f"Website and booking answers were filled in from a check of {rec['site']} on {rec['checked'][:10]} "
                f"({len(rec['pages'])} page{'s' if len(rec['pages']) != 1 else ''} read). Change any that look wrong. "
                "Google profile, reviews and missed calls are yours to answer.")
        answers = rec["answers"]
    else:
        note = f"Couldn't read {rec['site']} ({rec.get('error', 'no reason given')}). Answer every question yourself."
        answers = {}
    data = json.dumps({"name": rec["name"], "trade": rec["trade"], "town": rec["town"], "answers": answers, "note": note}).replace("</", "<\\/")
    page = page.replace("<script>", f"<script>window.CC_PREFILL = {data};</script>\n<script>", 1)
    slug = re.sub(r"[^a-z0-9]+", "-", rec["name"].lower()).strip("-")[:40] or "business"
    path = os.path.join(out_dir, f"report-card-{slug}.html")
    with open(path, "w", encoding="utf-8") as f:
        f.write(page)
    return path


def main():
    ap = argparse.ArgumentParser(description="Check a business website for the report card (two page requests at most).")
    ap.add_argument("name")
    ap.add_argument("site", help="web address, e.g. example.com")
    ap.add_argument("--trade", default="Handyman")
    ap.add_argument("--town", default="")
    ap.add_argument("--out", required=True, help="folder for results (keep it outside the project, or in reports-data/)")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    rec = check(a.name, a.site, a.trade, a.town)
    rec["card"] = write_card(rec, a.out)
    with open(os.path.join(a.out, os.path.basename(rec["card"]).replace(".html", ".json")), "w") as f:
        json.dump(rec, f, indent=2)
    print(json.dumps({k: rec.get(k) for k in ["name", "readable", "answers", "found", "error", "pages", "card"]}, indent=2))


if __name__ == "__main__":
    main()
