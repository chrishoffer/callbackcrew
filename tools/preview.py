#!/usr/bin/env python3
"""Make single-file preview copies of built pages, for viewing without a web server.

    python3 tools/preview.py [out_dir]

Reads dist/<site>/*.html (run build.py first), packs each page's CSS and JS into the page,
and adds a thin banner saying it's a preview (forms can't send from a preview copy).
Default output: dist/preview/<site>/<page>.html. Nothing is uploaded anywhere.
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
BANNER = ('<div style="position:sticky;top:0;z-index:99;background:#fff3df;color:#7a4500;font:600 13px/1.4 system-ui,sans-serif;'
          'padding:6px 12px;text-align:center;border-bottom:1px solid #f1d6a8">Preview copy: links to other pages and forms '
          'don\'t work here. Forms send only on the real site.</div>')


def pack(site_dir, html):
    def css(m):
        p = os.path.join(site_dir, m.group(1))
        return "<style>\n" + open(p, encoding="utf-8").read() + "\n</style>"

    def js(m):
        p = os.path.join(site_dir, m.group(1))
        return "<script>\n" + open(p, encoding="utf-8").read().replace("</script", "<\\/script") + "\n</script>"

    html = re.sub(r'<link rel="stylesheet" href="(assets/[^"?]+)(\?[^"]*)?">', css, html)
    html = re.sub(r'<script src="(assets/[^"?]+)(\?[^"]*)?" defer></script>', js, html)
    return re.sub(r"(<body[^>]*>)", lambda m: m.group(1) + BANNER, html, count=1)


def main():
    out_root = sys.argv[1] if len(sys.argv) > 1 else os.path.join(DIST, "preview")
    made = []
    for site in sorted(os.listdir(DIST)):
        sd = os.path.join(DIST, site)
        if site == "preview" or not os.path.isdir(sd) or not os.path.exists(os.path.join(sd, "index.html")):
            continue
        od = os.path.join(out_root, site)
        os.makedirs(od, exist_ok=True)
        for f in sorted(os.listdir(sd)):
            if f.endswith(".html"):
                with open(os.path.join(sd, f), encoding="utf-8") as fh:
                    html = pack(sd, fh.read())
                with open(os.path.join(od, f), "w", encoding="utf-8") as fh:
                    fh.write(html)
                made.append(os.path.join(od, f))
    for m in made:
        print(m)


if __name__ == "__main__":
    main()
