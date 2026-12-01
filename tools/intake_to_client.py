#!/usr/bin/env python3
"""Turn a client intake submission into a draft client config for the site template.

    python3 tools/intake_to_client.py leads/intake.csv            # newest row
    python3 tools/intake_to_client.py leads/intake.csv --row 3    # a specific row (1 = first lead)
    python3 tools/intake_to_client.py leads/intake.csv --out clients/x.json --force

Reads the intake CSV (download it from the server's leads/ folder in SiteGround's File Manager),
writes clients/<slug>.json (site config) and clients/<slug>.private.json (owner contact
and setup notes, ignored by git and the build), and prints what still needs filling in. Anything the intake didn't
cover is left as a [PLACEHOLDER] or [to confirm], so it shows up in amber on the built site.
Python 3 standard library only. Never overwrites a file unless you pass --force.
"""
import argparse
import csv
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]

# intake checkbox -> (site service name, icon, one-line blurb, example jobs)
SERVICES = {
    "Doors and windows": ("Doors and windows", "i-door", "Sticking doors, loose hinges, worn weatherstripping and screens.", ["Rehang or plane a sticking door", "Replace a lockset or deadbolt", "New weatherstripping"]),
    "Drywall and paint": ("Drywall and paint touch-ups", "i-paint", "Holes, cracks and dings patched and painted.", ["Patch holes and cracks", "Touch-up painting", "Caulk and paint trim"]),
    "Mounting and assembly": ("Mounting and assembly", "i-hammer", "Shelves, TVs, curtain rods and flat-pack furniture, level and solid.", ["TV wall mounts", "Shelves and closet systems", "Furniture assembly"]),
    "Small plumbing fixes": ("Small plumbing fixes", "i-drop", "The drips and running toilets that don't need a full plumbing call.", ["Faucet swaps", "Running toilet repairs", "Caulk tubs and showers"]),
    "Carpentry and trim": ("Carpentry and trim", "i-wrench", "Trim, baseboards and small carpentry jobs.", ["Baseboard and trim repair", "Cabinet door fixes", "Small built-ins"]),
    "Flooring repairs": ("Flooring repairs", "i-hammer", "Squeaks, loose boards and damaged tiles.", ["Replace a few boards or tiles", "Transitions and thresholds", "Fix squeaky spots"]),
    "Gutters and exterior repairs": ("Outside the house", "i-ladder", "Gutters, siding pieces and the little outdoor fixes.", ["Gutter cleaning and small repairs", "Siding and trim patches", "Railing tightening"]),
    "Decks and fences": ("Decks and fences", "i-ladder", "Loose boards, gates that drag and posts that lean.", ["Deck board swaps", "Fence board and gate fixes", "Porch step repair"]),
    "Honey-do lists": ("The honey-do list", "i-list", "Send the list. We'll knock out as much as we can in one visit.", ["Half-day and full-day visits", "Seasonal checkups"]),
    "Move-in and move-out punch lists": ("Move-in and move-out punch lists", "i-list", "Get a house ready to list, rent or move into.", ["Punch lists for sale or rent", "Patch, paint and fix before move-in"]),
}


def slugify(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:40] or "new-client"


def parse_hours(s):
    out = {d: None for d in DAYS}
    for part in s.split(";"):
        m = re.match(r"\s*(mon|tue|wed|thu|fri|sat|sun)=(closed|(\d{2}:\d{2})-(\d{2}:\d{2}))\s*$", part)
        if m and m.group(2) != "closed":
            out[m.group(1)] = [m.group(3), m.group(4)]
    return out


def parse_towns(s, other):
    regions = []
    for chunk in filter(None, (c.strip() for c in s.split("|"))):
        if ":" in chunk:
            name, towns = chunk.split(":", 1)
            regions.append({"name": name.strip(), "towns": [t.strip() for t in towns.split(",") if t.strip()]})
    extra = [t.strip() for t in re.split(r"[,;]", other or "") if t.strip()]
    if extra:
        regions.append({"name": "Nearby", "towns": extra})
    return regions


def area_label(regions):
    names = [r["name"] for r in regions if r["name"] != "Nearby"]
    if not names:
        return "[to confirm: how your area reads in a sentence]"
    pretty = [("the " + n) if n in ("West Side", "East Side", "North") else n for n in names]
    return pretty[0] if len(pretty) == 1 else ", ".join(pretty[:-1]) + " and " + pretty[-1]


def convert(row):
    shop = row["shop"].strip()
    services = []
    for name in [s.strip() for s in row.get("services", "").split(",") if s.strip()]:
        if name in SERVICES:
            n, icon, blurb, ex = SERVICES[name]
            services.append({"name": n, "icon": icon, "blurb": blurb, "examples": ex})
    for extra in [s.strip() for s in re.split(r"[,;]", row.get("services_other", "")) if s.strip()]:
        services.append({"name": extra[:1].upper() + extra[1:], "icon": "i-wrench", "blurb": "[to confirm: one line about this service]", "examples": []})
    regions = parse_towns(row.get("towns", ""), row.get("towns_other", ""))
    insured = row.get("insured") == "yes"
    lic = row.get("licensed", "").strip()
    insured_line = " ".join(filter(None, ["Insured." if insured else "", f"Licensed: {lic}." if lic else ""]))
    faq = []
    if row.get("min_charge", "").strip():
        faq.append({"q": "Is there a minimum job size?", "a": row["min_charge"].strip()})
    faq.append({"q": "Do you give estimates?", "a": "Yes. Text a photo or book a time and we'll give you a straight price before any work starts."})
    short = row.get("text_signoff", "").strip() or " ".join(shop.split()[:2])
    review = row.get("review_link", "").strip()
    cfg = {
        "_note": f"DRAFT from the intake form ({row.get('when', 'date unknown')}). Check every [to confirm] and placeholder, add real photos, then build.",
        "slug": slugify(shop),
        "name": shop,
        "short_name": short,
        "owner_first": row.get("owner", "").split(" ")[0],
        "area_label": area_label(regions),
        "tagline": "[to confirm: one short line, e.g. 'Small jobs done right, the same week.']",
        "intro": "[to confirm: two sentences about who you are and what you fix]",
        "phone": row.get("biz_phone", "").strip(),
        "text_phone": "[to confirm: the number texts come from once HighLevel is set up]",
        "email": "",
        "domain": "[CLIENT_DOMAIN]",
        "force_https": True,
        "address_city": "Cincinnati",
        "address_state": "OH",
        "insured_line": insured_line,
        "fonts": "sturdy",
        "colors": {"brand": "#2f6b4f", "accent": "#e9a23b"},
        "booking_embed": "[HIGHLEVEL_CALENDAR_EMBED]",
        "review_link": review if review.startswith("http") else "[GOOGLE_REVIEW_LINK]",
        "hours": parse_hours(row.get("hours", "")),
        "after_hours": "After hours, call or text anyway. You'll get a text back right away, and we'll follow up the next business day.",
        "services": services,
        "regions": regions,
        "photos": [],
        "reviews": [],
        "faq": faq,
    }
    private = {"_note": "Setup details from the intake form. NOT committed to git (see .gitignore) and never built into the site.",
               **{k: row.get(k, "") for k in ["owner", "phone", "email", "carrier", "carrier_other", "biz_phone_type", "callback_minutes",
                                                "emergencies", "site_url", "domain_status", "domain_where", "gbp_status", "gbp_email",
                                                "job_tool", "job_tool_other", "photos_plan", "photos_link", "brand_colors", "legal_name",
                                                "business_type", "notes"]}}
    return cfg, private


def todo(cfg):
    items = []
    def walk(v, path):
        if isinstance(v, dict):
            for k, x in v.items():
                if not k.startswith("_"):
                    walk(x, f"{path}.{k}" if path else k)
        elif isinstance(v, list):
            for i, x in enumerate(v):
                walk(x, f"{path}[{i}]")
        elif isinstance(v, str) and ("[" in v and "]" in v):
            items.append(f"{path}: {v}")
    walk(cfg, "")
    if not cfg["services"]:
        items.append("services: none picked on the intake")
    if not cfg["regions"]:
        items.append("regions: no towns picked on the intake")
    items.append("colors: default green; change to the customer's colors if they have them (must pass 4.5:1 with white)")
    items.append("photos: add real job photos to clients/<slug>/photos/ and list them")
    return items


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("csv")
    ap.add_argument("--row", type=int, help="1 = first lead in the file (default: newest)")
    ap.add_argument("--out")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    with open(a.csv, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        sys.exit("No intake rows in that file.")
    row = rows[(a.row - 1) if a.row else -1]
    # CSV backups prefix risky leading characters with ' (spreadsheet safety); undo that here
    row = {k: (v[1:] if isinstance(v, str) and v[:2] in ("'=", "'+", "'-", "'@") else v) for k, v in row.items()}
    cfg, private = convert(row)
    out = a.out or os.path.join(ROOT, "clients", cfg["slug"] + ".json")
    if os.path.exists(out) and not a.force:
        sys.exit(f"{os.path.relpath(out, ROOT)} already exists. Pass --force to overwrite.")
    with open(out, "w", encoding="utf-8") as f:
        json.dump(cfg, f, indent=2, ensure_ascii=False)
        f.write("\n")
    priv = out[:-5] + ".private.json"
    with open(priv, "w", encoding="utf-8") as f:
        json.dump(private, f, indent=2, ensure_ascii=False)
        f.write("\n")
    print(f"Wrote {os.path.relpath(out, ROOT)} (site config)")
    print(f"Wrote {os.path.relpath(priv, ROOT)} (owner contact and setup notes; git ignores it)")
    print("Still to fill in before going live:")
    for t in todo(cfg):
        print("  - " + t)
    print(f"Then build it: python3 build.py {os.path.relpath(out, ROOT)}")


if __name__ == "__main__":
    main()
