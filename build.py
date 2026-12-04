#!/usr/bin/env python3
"""Callback Crew build script. Python 3, standard library only.

    python3 build.py                        build the marketing site and every clients/*.json site
    python3 build.py marketing              just the Callback Crew site
    python3 build.py clients/_sample.json   just one client site (any path to a client config works)

Output goes to dist/<site>/ plus dist/<site>-upload.zip (index.html at the top level).

Template syntax (deliberately tiny):
  {{> name }}                 insert a partial (the site's own partials first, then src/partials)
  {{ key }}                   insert a value, HTML-escaped. Dotted keys work: {{ plans.standard.name }}
  {{{ key }}}                 insert a value as-is (HTML built here, like the phone link)
  {{#each list}}...{{/each}}  repeat for each item; inside, an item's fields are plain keys,
                              {{ item }} is the item itself and {{ item_index }} counts from 1
  {{#if key}}...{{else}}...{{/if}}   show a block only when the value is filled in
A page starts with a front-matter comment:  <!--page {"title": "...", "nav": "pricing"} -->

Every page is checked: no unfilled tokens, and under 300 KB before images and web fonts.
"""
import datetime
import glob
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
PAGE_BUDGET = 300 * 1024

TOKEN = re.compile(r"\{\{\{\s*([\w.]+)\s*\}\}\}|\{\{\s*([\w.]+)\s*\}\}")
PARTIAL = re.compile(r"\{\{>\s*([\w-]+)\s*\}\}")
BLOCK = re.compile(r"\{\{(#(each|if|unless)\s+([\w.]+)|/(each|if|unless)|else)\s*\}\}")
FRONT = re.compile(r"\A\s*<!--page\s+(\{.*?\})\s*-->\s*", re.S)


class BuildError(Exception):
    pass


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


def is_placeholder(v):
    return isinstance(v, str) and v.strip().startswith("[")


# ---------------------------------------------------------------- templates

def lookup(ctx, key):
    cur = ctx
    for part in key.split("."):
        if isinstance(cur, dict) and part in cur:
            cur = cur[part]
        else:
            raise KeyError(key)
    return cur


def expand_partials(text, dirs, where, depth=0):
    if depth > 8:
        raise BuildError(f"{where}: partials nested too deep")

    def sub(m):
        name = m.group(1)
        for d in dirs:
            for ext in (".html", ".svg"):
                p = os.path.join(d, name + ext)
                if os.path.exists(p):
                    return expand_partials(read(p), dirs, f"{where} > {name}", depth + 1)
        raise BuildError(f"{where}: missing partial '{name}'")

    return PARTIAL.sub(sub, text)


def truthy(v):
    if v is None or v is False or v == "" or v == [] or v == {}:
        return False
    return not is_placeholder(v)


def render_blocks(text, ctx, where):
    out, pos = [], 0
    while True:
        m = BLOCK.search(text, pos)
        if not m:
            out.append(text[pos:])
            return "".join(out)
        if not m.group(2):
            raise BuildError(f"{where}: '{m.group(0)}' without a matching opening block")
        kind, key = m.group(2), m.group(3)
        out.append(text[pos:m.start()])
        # find the matching close and a top-level {{else}}
        depth, i, else_at = 1, m.end(), None
        while depth:
            n = BLOCK.search(text, i)
            if not n:
                raise BuildError(f"{where}: '{m.group(0)}' is never closed")
            if n.group(2):
                depth += 1
            elif n.group(4):
                depth -= 1
                if depth == 0 and n.group(4) != kind:
                    raise BuildError(f"{where}: '{m.group(0)}' closed by '{n.group(0)}'")
            elif depth == 1 and else_at is None:
                else_at = (n.start(), n.end())
            i = n.end()
        close_start, close_end = n.start(), n.end()
        body = text[m.end():else_at[0]] if else_at else text[m.end():close_start]
        alt = text[else_at[1]:close_start] if else_at else ""
        try:
            val = lookup(ctx, key)
        except KeyError:
            raise BuildError(f"{where}: unknown value in '{m.group(0)}'")
        if kind == "each":
            if not isinstance(val, list):
                raise BuildError(f"{where}: '{key}' is not a list")
            for idx, item in enumerate(val):
                c = dict(ctx)
                if isinstance(item, dict):
                    c.update(item)
                c.update({"item": item, "item_index": idx + 1, "item_first": idx == 0, "item_last": idx == len(val) - 1})
                out.append(render_full(body, c, f"{where} [{key} #{idx + 1}]"))
            if not val:
                out.append(render_full(alt, ctx, where))
        else:
            show = truthy(val) if kind == "if" else not truthy(val)
            out.append(render_full(body if show else alt, ctx, where))
        pos = close_end


def render_tokens(text, ctx, where):
    def sub(m):
        raw_key, key = m.groups()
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


def render_full(text, ctx, where):
    return render_tokens(render_blocks(text, ctx, where), ctx, where)


def render(text, ctx, where, dirs):
    return render_full(expand_partials(text, dirs, where), ctx, where)


# ---------------------------------------------------------------- helpers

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


STRIPE_LINK = "https://buy.stripe.com/"


def load_json(path):
    try:
        return json.loads(read(path))
    except json.JSONDecodeError as e:
        raise BuildError(f"{os.path.relpath(path, ROOT)}: not valid JSON ({e})")


def load_site():
    """src/config/site.json, with the brand filled into any value that says {brand}
    (plan names like "The {brand} plan"), so the brand name lives in one place."""
    cfg = load_json(os.path.join(SRC, "config", "site.json"))
    if not isinstance(cfg.get("brand"), str) or not cfg["brand"].strip():
        raise BuildError("src/config/site.json: brand must be filled in")
    for p in cfg["plans"].values():
        if isinstance(p.get("name"), str):
            p["name"] = p["name"].replace("{brand}", cfg["brand"])
    validate_site(cfg)
    return cfg


def validate_site(cfg):
    """Every plan's stripe_link, live or not: empty, its placeholder, or a Stripe Payment Link."""
    for pid, plan in cfg["plans"].items():
        ph = f"[STRIPE_PAYMENT_LINK_{pid.upper()}]"
        link = plan.get("stripe_link", "")
        if not isinstance(link, str):
            raise BuildError(f"plans.{pid}.stripe_link must be text: a Stripe Payment Link or the placeholder {ph}")
        link = link.strip()
        if link and not is_placeholder(link) and not link.startswith(STRIPE_LINK):
            raise BuildError(f"plans.{pid}.stripe_link must be a Stripe Payment Link starting with {STRIPE_LINK} "
                             f"(copy it from Stripe > Payment Links), or the placeholder {ph}")


def buy_button(pid, plan):
    """The pay button for one plan. Only ever a plain link to a Stripe Payment Link: no Stripe.js,
    no card fields. Until the link is filled in (or for a plan that isn't live) it is a
    non-clickable 'not switched on yet' / 'Coming later' note with the placeholder shown."""
    ph = f"[STRIPE_PAYMENT_LINK_{pid.upper()}]"
    link = plan.get("stripe_link", "")
    attrs = f'data-buy="{html.escape(pid, quote=True)}"'
    if not plan.get("live"):
        return (f'<span class="buy-off" {attrs} data-placeholder="{ph}" aria-disabled="true">'
                f'<svg class="ic" aria-hidden="true"><use href="#i-clock"/></svg>Coming later</span>')
    if not isinstance(link, str) or is_placeholder(link) or not link.strip():
        return (f'<span class="buy-off" {attrs} data-placeholder="{ph}" aria-disabled="true">'
                f'<svg class="ic" aria-hidden="true"><use href="#i-lock"/></svg>Payment link not switched on yet '
                f'<span class="ph">{ph}</span></span>')
    link = link.strip()
    if not link.startswith(STRIPE_LINK):
        raise BuildError(f"plans.{pid}.stripe_link must be a Stripe Payment Link starting with {STRIPE_LINK} "
                         f"(copy it from Stripe > Payment Links), or the placeholder {ph}")
    return f'<a class="btn btn-pri" {attrs} href="{html.escape(link, quote=True)}" rel="noopener">Start your plan with Stripe</a>'


def tel_href(phone):
    d = re.sub(r"\D", "", phone)
    return f"+1{d[-10:]}" if len(d) >= 10 else ""


def hex_rgb(h):
    h = h.lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", h):
        raise ValueError(h)
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


def luminance(h):
    def ch(c):
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = (ch(c) for c in hex_rgb(h))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast(a, b):
    la, lb = sorted((luminance(a), luminance(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def mix(h, other, t):
    a, b = hex_rgb(h), hex_rgb(other)
    return "#" + "".join(f"{round((x * (1 - t) + y * t) * 255):02x}" for x, y in zip(a, b))


def asset_hash(paths):
    h = hashlib.sha1()
    for p in paths:
        with open(p, "rb") as f:
            h.update(f.read())
    return h.hexdigest()[:8]


def write_page(out_dir, fname, page, scripts, css):
    left = re.findall(r"\{\{.*?\}\}", page)
    if left:
        raise BuildError(f"{fname}: unfilled tokens {left[:5]}")
    with open(os.path.join(out_dir, fname), "w", encoding="utf-8") as f:
        f.write(page)
    size = len(page.encode()) + sum(os.path.getsize(os.path.join(out_dir, "assets", s)) for s in scripts + [css])
    if size > PAGE_BUDGET:
        raise BuildError(f"{fname}: {size / 1024:.0f} KB is over the 300 KB budget")
    return size


def render_pages(pages_dir, partial_dirs, ctx_base, out_dir, nav_keys, css, base_scripts):
    report = []
    for fname in sorted(f for f in os.listdir(pages_dir) if f.endswith(".html")):
        src_text = read(os.path.join(pages_dir, fname))
        m = FRONT.match(src_text)
        if not m:
            raise BuildError(f"{fname}: missing <!--page {{...}} --> front matter")
        meta = json.loads(m.group(1))
        ctx = dict(ctx_base)
        ctx.update({"title": render_full(meta["title"], ctx_base, fname), "description": render_full(meta.get("description", ""), ctx_base, fname),
                    "body_class": meta.get("body_class", ""), "page_file": fname, "robots": meta.get("robots", "")})
        for k in nav_keys:
            ctx[f"nav_{k}"] = 'aria-current="page"' if meta.get("nav") == k else ""
        scripts = base_scripts + meta.get("scripts", [])
        ctx["scripts_html"] = "\n".join(f'<script src="assets/{s}?v={ctx["v"]}" defer></script>' for s in scripts)
        ctx["body"] = render(src_text[m.end():], ctx, fname, partial_dirs)
        page = render(read(os.path.join(partial_dirs[0], "layout.html")), ctx, f"{fname} layout", partial_dirs)
        report.append((fname, write_page(out_dir, fname, page, scripts, css)))
    return report


def copy_assets(src_dirs, out_dir):
    os.makedirs(os.path.join(out_dir, "assets"), exist_ok=True)
    paths = []
    for d in src_dirs:
        for f in sorted(os.listdir(d)):
            if not f.startswith("."):
                shutil.copy2(os.path.join(d, f), os.path.join(out_dir, "assets", f))
                paths.append(os.path.join(d, f))
    return asset_hash(paths)


def fresh_dir(path):
    if os.path.isdir(path):
        shutil.rmtree(path)
    os.makedirs(path)


def make_zip(name):
    """Upload zip: index.html at the top level. Never includes .env, leads, the check cache or logs."""
    site = os.path.join(DIST, name)
    zpath = os.path.join(DIST, f"{name}-upload.zip")
    with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
        for dirpath, _, files in os.walk(site):
            for f in sorted(files):
                full = os.path.join(dirpath, f)
                rel = os.path.relpath(full, site)
                if f == ".env" or (rel.startswith(("leads" + os.sep, "check-cache" + os.sep)) and f != ".htaccess") or f.endswith((".csv", ".log")):
                    continue
                z.write(full, rel)
    return zpath


# ---------------------------------------------------------------- marketing site

def marketing_context():
    cfg = load_site()
    ctx = dict(cfg)
    phone, email = cfg["phone"], cfg["email"]
    ctx["phone_link"] = link_or_text(phone, "tel:" + tel_href(phone))
    ctx["email_link"] = link_or_text(email, f"mailto:{email}")
    emb = cfg["calendar_embed"]
    ctx["calendar_html"] = (
        '<div class="embed-ph" role="note"><svg class="ic" aria-hidden="true"><use href="#i-calendar"/></svg>'
        '<b>Booking calendar goes here</b><span>[HUBSPOT_MEETINGS_EMBED]: the 15-minute call scheduler from HubSpot. '
        'Until it is connected, call or email to set a time.</span></div>'
        if is_placeholder(emb) else emb)
    for pid, p in cfg["plans"].items():
        ctx[f"price_{pid}"] = money(p["price"])
        ctx[f"setup_{pid}"] = "No setup fee" if p["setup"] == 0 else money(p["setup"]) + " setup"
        ctx[f"setup_{pid}_lc"] = "no setup fee" if p["setup"] == 0 else money(p["setup"]) + " setup fee"
        ctx[f"min_{pid}"] = str(p["min_months"])
        ctx[f"buy_{pid}"] = buy_button(pid, p)
    ctx["year"] = str(datetime.date.today().year)
    ctx["public_json"] = json.dumps({
        "brand": cfg["brand"], "owner": cfg["owner_name"], "phone": phone, "email": email,
        "price": cfg["plans"]["standard"]["price"], "grader": cfg["grader"],
        "stats": {"unanswered": cfg["stats"]["unanswered_pct"], "voicemail": cfg["stats"]["voicemail_pct"]},
    }).replace("</", "<\\/")
    return ctx


def staging(name):
    """Build into dist/.<name>.building and swap it in only when the whole site built,
    so a failed build never leaves an empty or half-built dist/<name>."""
    tmp = os.path.join(DIST, f".{name}.building")
    fresh_dir(tmp)
    return tmp


def swap_in(tmp, name):
    out = os.path.join(DIST, name)
    if os.path.isdir(out):
        shutil.rmtree(out)
    os.rename(tmp, out)


def prepare_marketing():
    return marketing_context()


def build_marketing(ctx):
    out = staging("marketing")
    try:
        ctx["v"] = copy_assets([os.path.join(SRC, "assets")], out)
        report = render_pages(os.path.join(SRC, "marketing"), [os.path.join(SRC, "partials")], ctx, out,
                              ["home", "how", "get", "pricing", "results", "about", "faq", "contact"], "site.css", ["site.js"])
        copy_forms(out, ctx)
    except BaseException:
        shutil.rmtree(out, ignore_errors=True)
        raise
    swap_in(out, "marketing")
    return "marketing", report


def copy_forms(out, ctx):
    forms = os.path.join(SRC, "forms")
    for f in ["send.php", "check.php", ".htaccess"]:
        shutil.copy2(os.path.join(forms, f), os.path.join(out, f))
    with open(os.path.join(out, "config.php"), "w", encoding="utf-8") as f:
        f.write(render_full(read(os.path.join(forms, "config.php")), ctx, "forms/config.php"))
    os.makedirs(os.path.join(out, "leads"), exist_ok=True)
    shutil.copy2(os.path.join(forms, "leads", ".htaccess"), os.path.join(out, "leads", ".htaccess"))
    # check.php's 24-hour cache and check log (blocked from the web, like leads/)
    os.makedirs(os.path.join(out, "check-cache"), exist_ok=True)
    shutil.copy2(os.path.join(forms, "check-cache", ".htaccess"), os.path.join(out, "check-cache", ".htaccess"))


# ---------------------------------------------------------------- client sites

CT = os.path.join(SRC, "client-template")
DAYS = [("mon", "Monday"), ("tue", "Tuesday"), ("wed", "Wednesday"), ("thu", "Thursday"),
        ("fri", "Friday"), ("sat", "Saturday"), ("sun", "Sunday")]
FONT_PAIRS = {
    # name: (heading family, body family, Google Fonts query)
    "sturdy": ("Schibsted Grotesk", "Hanken Grotesk", "family=Schibsted+Grotesk:wght@600;700&family=Hanken+Grotesk:wght@400;500;600"),
    "friendly": ("Bricolage Grotesque", "Figtree", "family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700&family=Figtree:wght@400;500;600"),
    "classic": ("Fraunces", "Instrument Sans", "family=Fraunces:opsz,wght,SOFT@9..144,600,100;9..144,700,100&family=Instrument+Sans:wght@400;500;600"),
}


def fmt_time(t):
    h, m = (int(x) for x in t.split(":"))
    ap = "am" if h < 12 else "pm"
    h12 = h % 12 or 12
    return f"{h12}{':%02d' % m if m else ''} {ap}"


def hours_rows(hours):
    rows = []
    for key, label in DAYS:
        v = hours.get(key)
        rows.append({"day": label, "short": label[:3], "key": key,
                     "text": "Closed" if not v else f"{fmt_time(v[0])} to {fmt_time(v[1])}", "closed": not v})
    return rows


def hours_summary(hours):
    groups = []
    for key, label in DAYS:
        v = hours.get(key)
        txt = "closed" if not v else f"{fmt_time(v[0])}–{fmt_time(v[1])}"
        if groups and groups[-1][2] == txt:
            groups[-1][1] = label[:3]
        else:
            groups.append([label[:3], label[:3], txt])
    return " · ".join((a if a == b else f"{a}–{b}") + " " + t for a, b, t in groups if t != "closed")


def validate_client(c, path, sprite):
    need = ["slug", "name", "short_name", "tagline", "phone", "services", "regions", "hours", "colors", "booking_embed", "review_link"]
    missing = [k for k in need if k not in c]
    if missing:
        raise BuildError(f"{path}: missing {', '.join(missing)}")
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]{1,40}", c["slug"]):
        raise BuildError(f"{path}: slug must be lowercase letters, numbers and dashes")
    if c["slug"] == "marketing":
        raise BuildError(f"{path}: slug 'marketing' is taken by the {load_site()['brand']} site")
    if not tel_href(c["phone"]):
        raise BuildError(f"{path}: phone needs 10 digits")
    for key, _ in DAYS:
        v = c["hours"].get(key, "missing")
        if v == "missing":
            raise BuildError(f"{path}: hours.{key} missing (use null for closed)")
        if v and not (isinstance(v, list) and len(v) == 2 and all(re.fullmatch(r"\d{1,2}:\d{2}", t) for t in v)):
            raise BuildError(f"{path}: hours.{key} should look like [\"07:30\", \"17:30\"] or null")
    if not c["services"]:
        raise BuildError(f"{path}: add at least one service")
    for s in c["services"]:
        if f'id="{s.get("icon", "")}"' not in sprite:
            raise BuildError(f"{path}: service '{s.get('name')}' uses unknown icon '{s.get('icon')}'")
    try:
        brand = c["colors"]["brand"]
        cr = contrast(brand, "#ffffff")
    except (KeyError, ValueError):
        raise BuildError(f"{path}: colors.brand must be a hex color like #2f6f4e")
    if cr < 4.5:
        raise BuildError(f"{path}: colors.brand {brand} is too light for white text ({cr:.1f}:1, needs 4.5:1). Pick a darker shade.")
    if c.get("fonts", "sturdy") not in FONT_PAIRS:
        raise BuildError(f"{path}: fonts must be one of {', '.join(FONT_PAIRS)}")
    m = c.get("missed_call_minutes", 1)
    if isinstance(m, bool) or not isinstance(m, int) or m < 1:
        raise BuildError(f"{path}: missed_call_minutes must be a whole number of minutes, 1 or more")


OPTIONAL = {"intro": "", "after_hours": "", "insured_line": "", "text_phone": "", "email": "", "area_label": "",
            "reviews": [], "faq": [], "photos": [], "domain": "[CLIENT_DOMAIN]", "owner_first": ""}


def lower_first(name):
    """'Doors and windows' -> 'doors and windows' for use mid-sentence; leaves 'HVAC tune-ups' alone."""
    if len(name) > 1 and name[0].isupper() and name[1].islower():
        return name[0].lower() + name[1:]
    return name


def join_and(items):
    """['a', 'b', 'c'] -> 'a, b and c' (same style as towns_line)."""
    return items[0] if len(items) == 1 else ", ".join(items[:-1]) + " and " + items[-1]


def client_context(c, sprite):
    ctx = dict(OPTIONAL)
    ctx.update(c)
    c = ctx
    ctx["brand"] = load_site()["brand"]  # our name, for "Website by ..." in the footer
    phone = c["phone"]
    text_phone = c.get("text_phone") or phone
    ctx["text_phone"] = text_phone
    ctx["tel"] = "tel:" + tel_href(phone)
    ctx["sms"] = "sms:" + tel_href(text_phone)
    ctx["email_link"] = link_or_text(c.get("email", "[CLIENT_EMAIL]"), "mailto:" + c.get("email", ""))
    ctx["has_email"] = bool(c.get("email")) and not is_placeholder(c.get("email"))
    head, body, query = FONT_PAIRS[c.get("fonts", "sturdy")]
    ctx["fonts_href"] = f"https://fonts.googleapis.com/css2?{query}&display=swap"
    ctx["font_head"], ctx["font_body"] = head, body
    brand = c["colors"]["brand"]
    accent = c["colors"].get("accent", "#f0b429")
    ctx["theme_css"] = (f":root{{--brand:{brand};--brand-press:{mix(brand, '#000000', .18)};--brand-soft:{mix(brand, '#ffffff', .9)};"
                        f"--brand-tint:{mix(brand, '#ffffff', .96)};--accent:{accent};--accent-soft:{mix(accent, '#ffffff', .82)};"
                        f"--head:\"{head}\",\"Helvetica Neue\",Arial,sans-serif;--text:\"{body}\",\"Helvetica Neue\",Arial,sans-serif}}")
    ctx["hours_rows"] = hours_rows(c["hours"])
    ctx["hours_summary"] = hours_summary(c["hours"])
    ctx["hours_json"] = json.dumps({k: c["hours"].get(k) for k, _ in DAYS})
    emb = c["booking_embed"]
    ctx["booking_is_placeholder"] = is_placeholder(emb)
    ctx["booking_html"] = emb if not is_placeholder(emb) else (
        '<div class="embed-ph" role="note"><svg class="ic" aria-hidden="true"><use href="#i-calendar"/></svg>'
        f'<b>Online booking calendar</b><span>{html.escape(emb)}: the HighLevel booking calendar goes here once it is set up. '
        f'Until then, call or text to book.</span></div>')
    ctx["review_href"] = c["review_link"]
    ctx["review_ready"] = not is_placeholder(c["review_link"])
    ctx["towns_all"] = [t for r in c["regions"] for t in r["towns"]]
    ctx["towns_line"] = ", ".join(ctx["towns_all"][:6]) + (" and nearby" if len(ctx["towns_all"]) > 6 else "")
    ctx["region_names"] = " and ".join(r["name"] for r in c["regions"])
    ctx["area_label"] = c.get("area_label") or ctx["region_names"]
    ctx["year"] = str(datetime.date.today().year)
    domain = c.get("domain", "[CLIENT_DOMAIN]")
    ctx["canonical_base"] = "" if is_placeholder(domain) else f"https://{domain}/"
    schema = {
        "@context": "https://schema.org", "@type": "HomeAndConstructionBusiness",
        "name": c["name"], "telephone": tel_href(phone),
        "areaServed": [{"@type": "Place", "name": t} for t in ctx["towns_all"]],
        "openingHoursSpecification": [
            {"@type": "OpeningHoursSpecification", "dayOfWeek": label, "opens": v[0], "closes": v[1]}
            for key, label in DAYS for v in [c["hours"].get(key)] if v],
    }
    if ctx["canonical_base"]:
        schema["url"] = ctx["canonical_base"]
    if c.get("address_city"):
        schema["address"] = {"@type": "PostalAddress", "addressLocality": c["address_city"], "addressRegion": c.get("address_state", "OH")}
    ctx["schema_json"] = json.dumps(schema).replace("</", "<\\/")
    ctx["services"] = [dict(sv, id=re.sub(r"[^a-z0-9]+", "-", sv["name"].lower()).strip("-")) for sv in c["services"]]
    ctx["services_preview"] = ctx["services"][:6]
    ctx["services_line"] = join_and([lower_first(sv["name"]) for sv in c["services"]])
    minutes = c.get("missed_call_minutes", 1)
    ctx["text_back_time"] = "within a minute" if minutes == 1 else f"within {minutes} minutes"
    ctx["photos"] = c.get("photos", [])
    ctx["reviews"] = c.get("reviews", [])
    ctx["reviews_preview"] = ctx["reviews"][:2]
    ctx["faq"] = c.get("faq", [])
    ctx["any_sample_reviews"] = any(r.get("sample") for r in ctx["reviews"])
    ctx["force_https"] = c.get("force_https", True)
    return ctx


def prepare_client(path):
    """Everything that can be checked before any output folder is touched."""
    c = load_json(path)
    sprite = read(os.path.join(SRC, "partials", "sprite.svg"))
    validate_client(c, os.path.relpath(path, ROOT), sprite)
    ctx = client_context(c, sprite)
    # photos: clients/<slug>/photos/*  ->  dist/<slug>/photos/
    pdir = os.path.join(os.path.dirname(path), c["slug"], "photos")
    for p in ctx["photos"]:
        if not os.path.exists(os.path.join(pdir, p["file"])):
            raise BuildError(f"{path}: photo {p['file']} not found in {os.path.relpath(pdir, ROOT)}")
    ctx["_photo_dir"] = pdir
    return ctx


def build_client(ctx):
    slug = ctx["slug"]
    out = staging(slug)
    try:
        ctx["v"] = copy_assets([os.path.join(CT, "assets")], out)
        for p in ctx["photos"]:
            os.makedirs(os.path.join(out, "photos"), exist_ok=True)
            shutil.copy2(os.path.join(ctx["_photo_dir"], p["file"]), os.path.join(out, "photos", p["file"]))
        report = render_pages(os.path.join(CT, "pages"), [os.path.join(CT, "partials"), os.path.join(SRC, "partials")],
                              ctx, out, ["home", "services", "area", "reviews", "book"], "client.css", ["client.js"])
        ht = render_full(read(os.path.join(CT, "htaccess.txt")), ctx, "client .htaccess")
        with open(os.path.join(out, ".htaccess"), "w", encoding="utf-8") as f:
            f.write(ht)
    except BaseException:
        shutil.rmtree(out, ignore_errors=True)
        raise
    swap_in(out, slug)
    return slug, report


# ---------------------------------------------------------------- main

def main(argv):
    targets = argv[1:] or ["marketing"] + sorted(p for p in glob.glob(os.path.join(ROOT, "clients", "*.json")) if not p.endswith(".private.json"))
    os.makedirs(DIST, exist_ok=True)
    # Local preview only: copy .env next to (not inside) the site folders, so send.php
    # finds it one level up, the same as on SiteGround. Never zipped.
    env = os.path.join(ROOT, ".env")
    if os.path.exists(env):
        shutil.copy2(env, os.path.join(DIST, ".env"))
    # Check every config first (site.json, Stripe links, each client), before any output folder is touched.
    load_site()
    jobs = []
    for t in targets:
        if t == "marketing":
            jobs.append((build_marketing, prepare_marketing()))
        elif t.endswith(".private.json"):
            raise BuildError(f"{t} holds private setup notes and is never built. Build the matching client .json instead")
        elif t.endswith(".json") and os.path.exists(t):
            jobs.append((build_client, prepare_client(os.path.abspath(t))))
        else:
            raise BuildError(f"don't know how to build '{t}'. Use 'marketing' or a path to a client .json file")
    for fn, ctx in jobs:
        name, report = fn(ctx)
        z = make_zip(name)
        print(f"{name}: {len(report)} pages -> dist/{name}/  zip: {os.path.relpath(z, ROOT)}")
        for fname, size in report:
            print(f"   {fname:<22} {size / 1024:6.1f} KB")
        left = remaining_placeholders(os.path.join(DIST, name))
        if left:
            print(f"   Still placeholders (fine for testing; fill in before going live): {', '.join(left)}")
        else:
            print("   No placeholders left: ready to upload.")


PH_RE = re.compile(r"\[[A-Z][A-Z0-9_]{2,}\]")


def remaining_placeholders(site_dir):
    """Placeholders still showing in a built site's pages and scripts (see PLACEHOLDERS.md)."""
    found = set()
    for dirpath, _, files in os.walk(site_dir):
        for f in files:
            if f.endswith((".html", ".js", ".php")):
                with open(os.path.join(dirpath, f), encoding="utf-8", errors="ignore") as fh:
                    found.update(PH_RE.findall(fh.read()))
    try:   # only count the placeholders PLACEHOLDERS.md lists (PHP code has [CURLOPT_...] array keys)
        with open(os.path.join(ROOT, "PLACEHOLDERS.md"), encoding="utf-8") as fh:
            known = set(PH_RE.findall(fh.read()))
        found &= known
    except OSError:
        pass
    return sorted(found)


if __name__ == "__main__":
    try:
        main(sys.argv)
    except BuildError as e:
        print("Build failed:", e, file=sys.stderr)
        sys.exit(1)
    except KeyError as e:
        print(f"Build failed: a required setting is missing from a config file: {e}", file=sys.stderr)
        sys.exit(1)
