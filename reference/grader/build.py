"""Builds the Callback Crew report card (grader) page.
Inlines the icon sprite and the 222-shop data from ../check-page. Run: python3 build.py"""
import os
H = os.path.dirname(os.path.abspath(__file__)); CP = os.path.join(H, '..', 'check-page')
src = open(os.path.join(H, 'page.src.html')).read()
sprite = open(os.path.join(CP, 'sprite.svg')).read()
extra = ('<symbol id="i-fan" viewBox="0 0 24 24"><circle cx="12" cy="12" r="1.6"/><path d="M12 10.4c-1-3.2-.4-6 1.6-6.4 2.4-.4 3 2.6.2 5.2M13.6 12c3.2-1 6-.4 6.4 1.6.4 2.4-2.6 3-5.2.2M12 13.6c1 3.2.4 6-1.6 6.4-2.4.4-3-2.6-.2-5.2M10.4 12c-3.2 1-6 .4-6.4-1.6-.4-2.4 2.6-3 5.2-.2"/></symbol>'
         '<symbol id="i-wrench" viewBox="0 0 24 24"><path d="M14.7 6.3a4 4 0 0 0-5.3 5.1l-5.8 5.8a1.8 1.8 0 0 0 2.6 2.6l5.8-5.8a4 4 0 0 0 5.1-5.3l-2.4 2.4-2.2-.4-.4-2.2z"/></symbol>'
         '<symbol id="i-q" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M9.8 9.6a2.3 2.3 0 0 1 4.4.8c0 1.6-2.2 2-2.2 3.4M12 16.8v.1"/></symbol>')
for sym in extra.split('</symbol>')[:-1]:
    sid = sym.split('id="')[1].split('"')[0]
    if 'id="%s"' % sid not in sprite:
        sprite = sprite[:sprite.rfind('</svg>')] + sym + '</symbol></svg>'
data = open(os.path.join(CP, 'shops.json')).read().replace('</', '<\\/')
out = src.replace('<!--SPRITE-->', sprite).replace('<!--DATA-->', data)
assert '<!--SPRITE-->' not in out and '<!--DATA-->' not in out
open(os.path.join(H, 'index.html'), 'w').write(out)
print('index.html', len(out))
