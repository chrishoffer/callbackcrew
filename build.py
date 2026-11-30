#!/usr/bin/env python3
"""Callback Crew build script. Python 3, standard library only.

    python3 build.py              build every site into dist/
    python3 build.py marketing    build just the Callback Crew site

What it does, per site:
  1. Reads src/config/site.json (price, plans, public contact info).
  2. Renders each page in the site's source folder through src/partials/layout.html.
  3. Copies shared CSS/JS from src/assets and the form handler from src/forms.
  4. Checks every page: no unfilled {{ tokens }}, and under 300 KB before images.
  5. Writes dist/<site>-upload.zip with index.html at the top level.

Template syntax (deliberately tiny):
  {{> name }}     insert src/partials/name.html (partials may contain tokens)
  {{ key }}       insert a value, HTML-escaped. Dotted keys work: {{ plans.standard.name }}
  {{{ key }}}     insert a value as-is (for HTML built here, like the phone link)
A page starts with a front-matter comment:  <!--page {"title": "...", "nav": "pricing"} -->
"""
import datetime
import hashlib
import html
import json
import os
import re
import shutil
import sys
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")
DIST = os.path.join(ROOT, "dist")
PAGE_BUDGET = 300 * 1024  # bytes: page HTML + its CSS/JS, before images and web fonts

TOKEN = re.compile(r"\{\{\{\s*([\w.]+)\s*\}\}\}|\{\{>\s*([\w-]+)\s*\}\}|\{\{\s*([\w.]+)\s*\}\}")
FRONT = re.compile(r"\A\s*<!--page\s+(\{.*?\})\s*-->\s*", re.S)


class BuildError(Exception):
    pass


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def is_placeholder(v):
    return isinstance(v, str) and v.strip().startswith("[")


def lookup(ctx, key):
    cur = ctx
    for part in key.split("."):
        if isinstance(cur, dict) and part in cur:
            cur = cur[part]
        else:
            raise KeyError(key)
    return cur


def render(text, ctx, where, depth=0):
    if depth > 8:
        raise BuildError(f"{where}: partials nested too deep")

    def sub(m):
        raw_key, partial, key = m.groups()
        if partial:
            path = os.path.join(SRC, "partials", partial + ".html")
            if not os.path.exists(path):
                path = path[:-5] + ".svg"
            if not os.path.exists(path):
                raise BuildError(f"{where}: missing partial '{partial}'")
            return render(read(path), ctx, f"{where} > {partial}", depth + 1)
        k = raw_key or key
        try:
            val = lookup(ctx, k)
        except KeyError:
            raise BuildError(f"{where}: unknown value '{{{{ {k} }}}}'")
        if isinstance(val, (dict, list)):
            raise BuildError(f"{where}: '{k}' is not a plain value")
        val = "" if val is None else str(val)
        return val if raw_key else html.escape(val, quote=True)

    return TOKEN.sub(sub, text)


# ---------- values every page can use ----------

def money(v):
    if is_placeholder(v):
        return v
    v = float(v)
    return f"${v:,.0f}" if v == int(v) else f"${v:,.2f}"


def link_or_text(value, href, cls=""):
    """A real link once the value is filled in; plain placeholder text until then."""
    if is_placeholder(value):
        return f'<span class="{("ph " + cls).strip()}">{html.escape(value)}</span>'
    c = f' class="{cls}"' if cls else ""
    return f'<a href="{html.escape(href, quote=True)}"{c}>{html.escape(value)}</a>'


def site_context():
    cfg = json.loads(read(os.path.join(SRC, "config", "site.json")))
    ctx = dict(cfg)
    phone, email = cfg["phone"], cfg["email"]
    digits = re.sub(r"\D", "", phone)
    ctx["phone_link"] = link_or_text(phone, f"tel:+1{digits[-10:]}" if len(digits) >= 10 else "")
    ctx["phone_text_link"] = link_or_text("Text us", f"sms:+1{digits[-10:]}") if not is_placeholder(phone) else '<span class="ph">Text [BUSINESS_PHONE]</span>'
    ctx["email_link"] = link_or_text(email, f"mailto:{email}")
    emb = cfg["calendar_embed"]
    ctx["calendar_html"] = (
        '<div class="embed-ph" role="note"><svg class="ic" aria-hidden="true"><use href="#i-calendar"/></svg>'
        '<b>Booking calendar goes here</b><span>[HIGHLEVEL_CALENDAR_EMBED]: the 15-minute call calendar from HighLevel. '
        f'Until it is connected, call or email to set a time.</span></div>'
        if is_placeholder(emb) else emb
    )
    for pid, p in cfg["plans"].items():
        ctx[f"price_{pid}"] = money(p["price"])
        ctx[f"setup_{pid}"] = "No setup fee" if p["setup"] == 0 else money(p["setup"]) + " setup"
        ctx[f"min_{pid}"] = str(p["min_months"])
    ctx["year"] = str(datetime.date.today().year)
    ctx["stats"] = dict(cfg["stats"])
    ctx["grader"] = dict(cfg["grader"])
    # JSON the browser can read (grader defaults, stats). Never secrets.
    ctx["public_json"] = json.dumps({
        "brand": cfg["brand"], "owner": cfg["owner_name"], "phone": phone, "email": email,
        "price": cfg["plans"]["standard"]["price"], "grader": cfg["grader"],
        "stats": {"unanswered": cfg["stats"]["unanswered_pct"], "voicemail": cfg["stats"]["voicemail_pct"]},
    }).replace("</", "<\\/")
    return ctx


# ---------- sites ----------

SITES = {
    "marketing": {"pages": os.path.join(SRC, "marketing")},
}

NAV_KEYS = ["home", "how", "get", "pricing", "results", "about", "faq", "contact"]


def asset_hash(paths):
    h = hashlib.sha1()
    for p in paths:
        with open(p, "rb") as f:
            h.update(f.read())
    return h.hexdigest()[:8]


def build_site(name, ctx_base):
    spec = SITES[name]
    out = os.path.join(DIST, name)
    if os.path.isdir(out):
        shutil.rmtree(out)
    os.makedirs(os.path.join(out, "assets"))

    # shared assets
    asset_src = os.path.join(SRC, "assets")
    assets = sorted(f for f in os.listdir(asset_src) if not f.startswith("."))
    for f in assets:
        shutil.copy2(os.path.join(asset_src, f), os.path.join(out, "assets", f))
    ver = asset_hash([os.path.join(asset_src, f) for f in assets])

    report = []
    pages = sorted(f for f in os.listdir(spec["pages"]) if f.endswith(".html"))
    for fname in pages:
        src_text = read(os.path.join(spec["pages"], fname))
        m = FRONT.match(src_text)
        if not m:
            raise BuildError(f"{name}/{fname}: missing <!--page {{...}} --> front matter")
        meta = json.loads(m.group(1))
        body = src_text[m.end():]
        ctx = dict(ctx_base)
        ctx.update({"title": meta["title"], "description": meta.get("description", ""),
                    "body_class": meta.get("body_class", ""), "v": ver, "page_file": fname})
        for k in NAV_KEYS:
            ctx[f"nav_{k}"] = 'aria-current="page"' if meta.get("nav") == k else ""
        scripts = ["site.js"] + meta.get("scripts", [])
        ctx["scripts_html"] = "\n".join(f'<script src="assets/{s}?v={ver}" defer></script>' for s in scripts)
        ctx["body"] = render(body, ctx, f"{name}/{fname}")
        page = render(read(os.path.join(SRC, "partials", "layout.html")), ctx, f"{name}/{fname} layout")
        left = re.findall(r"\{\{.*?\}\}", page)
        if left:
            raise BuildError(f"{name}/{fname}: unfilled tokens {left[:5]}")
        with open(os.path.join(out, fname), "w", encoding="utf-8") as f:
            f.write(page)
        size = len(page.encode()) + sum(os.path.getsize(os.path.join(out, "assets", s)) for s in scripts + ["site.css"])
        report.append((fname, size))
        if size > PAGE_BUDGET:
            raise BuildError(f"{name}/{fname}: {size/1024:.0f} KB is over the 300 KB budget")

    # form handler: config.php gets the public values; secrets stay in .env
    forms = os.path.join(SRC, "forms")
    for f in ["send.php", ".htaccess"]:
        shutil.copy2(os.path.join(forms, f), os.path.join(out, f))
    with open(os.path.join(out, "config.php"), "w", encoding="utf-8") as f:
        f.write(render(read(os.path.join(forms, "config.php")), ctx_base, "forms/config.php"))
    os.makedirs(os.path.join(out, "leads"), exist_ok=True)
    shutil.copy2(os.path.join(forms, "leads", ".htaccess"), os.path.join(out, "leads", ".htaccess"))
    return report


def make_zip(name):
    """Upload zip: index.html at the top level. Never includes .env, leads or logs."""
    site = os.path.join(DIST, name)
    zpath = os.path.join(DIST, f"{name}-upload.zip")
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for dirpath, _, files in os.walk(site):
            for f in sorted(files):
                full = os.path.join(dirpath, f)
                rel = os.path.relpath(full, site)
                if f == ".env" or (rel.startswith("leads" + os.sep) and f != ".htaccess") or f.endswith((".csv", ".log")):
                    continue
                z.write(full, rel)
    return zpath


def main(argv):
    names = argv[1:] or list(SITES)
    for n in names:
        if n not in SITES:
            raise BuildError(f"unknown site '{n}'. Sites: {', '.join(SITES)}")
    os.makedirs(DIST, exist_ok=True)
    # Local preview only: copy .env next to (not inside) the site folders, so
    # send.php finds it one level up, the same as on SiteGround. Never zipped.
    env = os.path.join(ROOT, ".env")
    if os.path.exists(env):
        shutil.copy2(env, os.path.join(DIST, ".env"))
    ctx = site_context()
    for n in names:
        report = build_site(n, ctx)
        z = make_zip(n)
        print(f"{n}: {len(report)} pages -> dist/{n}/  zip: {os.path.relpath(z, ROOT)}")
        for fname, size in report:
            print(f"   {fname:<22} {size/1024:6.1f} KB")


if __name__ == "__main__":
    try:
        main(sys.argv)
    except BuildError as e:
        print("Build failed:", e, file=sys.stderr)
        sys.exit(1)
