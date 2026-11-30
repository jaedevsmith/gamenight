#!/usr/bin/env python3
"""Generates public/themes.css: ten card backs and ten backgrounds, all drawn as inline SVG/CSS.
Run from the project folder:  python3 tools/build-themes.py"""
from urllib.parse import quote

def svg(body, w=50, h=70, extra=''):
    s = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" {extra}>{body}</svg>'
    return 'url("data:image/svg+xml,' + quote(s, safe="/:=;, '()") + '")'

def card(body, bg):
    return f'{svg(body, extra="preserveAspectRatio=\'xMidYMid slice\'")} center / cover no-repeat, {bg}'

TURTLE = ('<g fill="{body}"><ellipse cx="25" cy="18.5" rx="4" ry="5"/>'
          '<ellipse cx="12" cy="27" rx="3.2" ry="9" transform="rotate(-48 12 27)"/><ellipse cx="38" cy="27" rx="3.2" ry="9" transform="rotate(48 38 27)"/>'
          '<ellipse cx="15.5" cy="49" rx="2.6" ry="6" transform="rotate(35 15.5 49)"/><ellipse cx="34.5" cy="49" rx="2.6" ry="6" transform="rotate(-35 34.5 49)"/>'
          '<path d="M23.5 50h3l-1.5 6z"/></g>'
          '<ellipse cx="25" cy="36" rx="11" ry="14.5" fill="{shell}"/>'
          '<g fill="none" stroke="{line}" stroke-width="1" stroke-linejoin="round"><path d="M25 27l5 3.5v7.5l-5 3.5l-5-3.5v-7.5z"/>'
          '<path d="M25 27v-5.5M30 30.5l5.5-3M30 38l5.5 3M25 41.5v9M20 38l-5.5 3M20 30.5l-5.5-3"/></g>')

decks = [
 ('classic', 'Classic lattice', 'repeating-linear-gradient(45deg, rgba(244,185,66,.55) 0 2px, transparent 2px 9px), repeating-linear-gradient(-45deg, rgba(244,185,66,.55) 0 2px, transparent 2px 9px), #6b2a8f'),
 ('turtle', 'Sea turtle', card(
    '<circle cx="9" cy="10" r="1.6" fill="#fff" opacity=".35"/><circle cx="41" cy="60" r="2.2" fill="#fff" opacity=".3"/><circle cx="43" cy="14" r="1" fill="#fff" opacity=".35"/><circle cx="7" cy="58" r="1.2" fill="#fff" opacity=".3"/>'
    + TURTLE.format(body='#a8e0b0', shell='#1d6b45', line='#8fd6a4'), 'linear-gradient(160deg, #18a5a8, #0b5f7a)')),
 ('shell', 'Turtle shell', card(
    '<defs><pattern id="h" width="18" height="31.2" patternUnits="userSpaceOnUse" patternTransform="translate(-2 -4)">'
    '<path d="M9 0l9 5.2v10.4l-9 5.2l-9-5.2V5.2zM0 20.8l9 5.2v10.4M18 20.8l-9 5.2" fill="none" stroke="#e0b45a" stroke-width="1.6"/>'
    '<path d="M9 3.6l5.9 3.4v6.8L9 17.2l-5.9-3.4V7z" fill="#6f8a3a"/><path d="M0 19.2l5.9 3.4v6.8L0 32.8zM18 19.2l-5.9 3.4v6.8l5.9 3.4z" fill="#58742f"/></pattern></defs>'
    '<rect width="50" height="70" fill="url(#h)"/>', '#33421c')),
 ('waves', 'Waves', card(
    ''.join(f'<path d="M-6 {y}q6.5-7 13 0t13 0t13 0t13 0t13 0" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" opacity="{o}"/>' for y, o in [(10,.9),(21,.75),(32,.6),(43,.5),(54,.4),(65,.3)]),
    'linear-gradient(180deg, #2bb7d6, #0a4f8f)')),
 ('sunset', 'Sunset', card(
    '<circle cx="25" cy="40" r="13" fill="#ffe08a"/><rect y="40" width="50" height="30" fill="#3a2a78"/>'
    '<g stroke="#ffb86b" stroke-linecap="round" stroke-width="1.6"><path d="M15 45h20M11 50h28M17 55h16M20 60h10M23 65h4" opacity=".85"/></g>'
    '<path d="M6 18q3-3 6 0q3-3 6 0" fill="none" stroke="#5b2a55" stroke-width="1.2" stroke-linecap="round"/><path d="M33 12q2.5-2.5 5 0q2.5-2.5 5 0" fill="none" stroke="#5b2a55" stroke-width="1.2" stroke-linecap="round"/>',
    'linear-gradient(180deg, #ff7a59 0%, #ffab5e 55%, #ffd27a 58%)')),
 ('palm', 'Palm tree', card(
    '<circle cx="34" cy="24" r="9" fill="#fff3c4" opacity=".9"/>'
    '<path d="M21 70q-1-22 5-38" fill="none" stroke="#3a2412" stroke-width="3.4" stroke-linecap="round"/>'
    '<g fill="none" stroke="#0e4a33" stroke-width="3" stroke-linecap="round"><path d="M26 32q-9-9-20-5"/><path d="M26 32q-3-13-14-17"/><path d="M26 32q4-13 15-14"/><path d="M26 32q11-7 20 0"/><path d="M26 32q10 0 15 10"/><path d="M26 32q-9 2-13 12"/></g>'
    '<path d="M0 66q12-5 25-2t25-2v8H0z" fill="#e9c98a"/>', 'linear-gradient(180deg, #2ec4c6, #9be3d0 70%)')),
 ('seashell', 'Seashells', card(
    '<g transform="translate(25 39)"><path d="M0 14L-17-6A19 19 0 0 1 17-6Z" fill="#f08a7b" stroke="#c9584f" stroke-width="1.2" stroke-linejoin="round"/>'
    '<g stroke="#c9584f" stroke-width="1" stroke-linecap="round"><path d="M0 13V-17M0 13L-8-15M0 13L8-15M0 13L-14-10M0 13L14-10"/></g>'
    '<path d="M-5 13h10l2 5h-14z" fill="#f08a7b" stroke="#c9584f" stroke-width="1.2" stroke-linejoin="round"/></g>'
    '<circle cx="9" cy="11" r="2" fill="#f4b6a6"/><circle cx="41" cy="61" r="2" fill="#f4b6a6"/><circle cx="42" cy="12" r="1.2" fill="#f4b6a6"/><circle cx="8" cy="60" r="1.2" fill="#f4b6a6"/>', '#fbe3d0')),
 ('starfish', 'Starfish', card(
    '<path d="M25 14l5.2 13.8l14.8 .7l-11.6 9.2l4 14.3L25 43.8L12.600 52l4-14.300L5 28.500l14.800-.700z" fill="#f2683c" stroke="#f2683c" stroke-width="5" stroke-linejoin="round"/>'
    '<g fill="#ffd3a6"><circle cx="25" cy="34" r="1.5"/><circle cx="25" cy="24" r="1"/><circle cx="34" cy="31" r="1"/><circle cx="16" cy="31" r="1"/><circle cx="30.5" cy="42" r="1"/><circle cx="19.5" cy="42" r="1"/></g>'
    '<g fill="#cfae74"><circle cx="8" cy="9" r="1"/><circle cx="42" cy="12" r=".8"/><circle cx="6" cy="62" r=".8"/><circle cx="43" cy="60" r="1"/><circle cx="12" cy="56" r=".6"/><circle cx="38" cy="8" r=".6"/></g>', '#f0d9a8')),
 ('coral', 'Coral reef', card(
    '<g fill="none" stroke="#ff6f7d" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M25 70V44M25 54q-9-3-10-14M25 48q9-4 9-16M15 46q-5-2-6-9M34 40q5-3 6-10M25 44q-1-9-6-13M34 36q-4-3-4-9"/></g>'
    '<g fill="none" stroke="#ffb347" stroke-width="2.2" stroke-linecap="round"><path d="M42 70V56M42 62q-4-2-5-7M42 60q4-2 4-7M7 70V60M7 64q3-2 4-6"/></g>'
    '<g fill="#fff" opacity=".45"><circle cx="12" cy="14" r="1.8"/><circle cx="17" cy="8" r="1"/><circle cx="39" cy="18" r="1.4"/><circle cx="43" cy="10" r=".8"/></g>', 'linear-gradient(180deg, #0f6d8e, #0a2f55)')),
 ('anchor', 'Anchor', card(
    '<g fill="#fff" opacity=".12"><rect y="0" width="50" height="7"/><rect y="14" width="50" height="7"/><rect y="28" width="50" height="7"/><rect y="42" width="50" height="7"/><rect y="56" width="50" height="7"/></g>'
    '<g fill="none" stroke="#f4c95d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="25" cy="17" r="4"/><path d="M25 21v32M17 28h16M10 41q2 12 15 12t15-12M10 41l-2 5M10 41l5 2M40 41l2 5M40 41l-5 2"/></g>', '#14284f')),
]

def tile(body, w, h):
    return svg(body, w, h)

TURTLE_TILE = '<g opacity=".07" transform="translate(8 2) rotate(-18 25 35) scale(.8)">' + TURTLE.format(body='#fff', shell='#fff', line='#000') + '</g>' \
            + '<g opacity=".05" transform="translate(60 52) rotate(24 25 35) scale(.6)">' + TURTLE.format(body='#fff', shell='#fff', line='#000') + '</g>'

# id, name, cloth, deep, lift, muted text, background-image, background-size
backgrounds = [
 ('aubergine', 'Aubergine cloth', '#2b1b3d', '#1f122e', '#3a2752', '#c3b3d6',
  'repeating-linear-gradient(45deg, rgba(255,255,255,.018) 0 2px, transparent 2px 6px), repeating-linear-gradient(-45deg, rgba(0,0,0,.05) 0 2px, transparent 2px 6px)', 'auto'),
 ('deep-sea', 'Deep sea', '#0b2c3d', '#071e2b', '#154358', '#a9cbd8',
  tile('<path d="M0 12q10-10 20 0t20 0t20 0t20 0" fill="none" stroke="#fff" stroke-opacity=".06" stroke-width="2"/><path d="M-10 32q10-10 20 0t20 0t20 0t20 0t20 0" fill="none" stroke="#fff" stroke-opacity=".04" stroke-width="2"/>', 80, 40) + ', linear-gradient(180deg, #0f3d55, #071a26)', '80px 40px, auto'),
 ('turtle-cove', 'Turtle cove', '#0f3d3a', '#0a2b29', '#1a5450', '#a8d5c8',
  tile(TURTLE_TILE, 110, 110) + ', linear-gradient(180deg, #14524d, #0a2e2c)', '220px 220px, auto'),
 ('sunset', 'Sunset beach', '#3b1f3f', '#2a1433', '#5a2f58', '#e6c8d8',
  'linear-gradient(180deg, #241a4a 0%, #5a2a5e 40%, #8f3a4e 75%, #a8522f 100%)', 'auto'),
 ('night', 'Night on the beach', '#0d1330', '#080c22', '#1c2550', '#b4bde0',
  'radial-gradient(circle at 12% 18%, rgba(255,255,255,.55) 0 1px, transparent 1.5px), radial-gradient(circle at 67% 9%, rgba(255,255,255,.4) 0 1px, transparent 1.5px), radial-gradient(circle at 41% 62%, rgba(255,255,255,.35) 0 .8px, transparent 1.3px), radial-gradient(circle at 88% 74%, rgba(255,255,255,.5) 0 1px, transparent 1.5px), radial-gradient(circle at 24% 88%, rgba(255,255,255,.3) 0 .8px, transparent 1.3px), linear-gradient(180deg, #0a0f2a, #17224d)', '190px 190px, 230px 230px, 170px 170px, 260px 260px, 210px 210px, auto'),
 ('tide-pool', 'Tide pool', '#0e4a52', '#093840', '#17646e', '#b0dade',
  'radial-gradient(circle at 20% 30%, transparent 0 9px, rgba(255,255,255,.07) 9px 10.5px, transparent 11px), radial-gradient(circle at 70% 65%, transparent 0 15px, rgba(255,255,255,.05) 15px 16.500px, transparent 17px), radial-gradient(circle at 85% 15%, transparent 0 4px, rgba(255,255,255,.08) 4px 5.2px, transparent 5.7px), linear-gradient(180deg, #12606a, #0a3a44)', '150px 150px, 210px 210px, 120px 120px, auto'),
 ('driftwood', 'Driftwood', '#3a2a20', '#2a1e17', '#523c2e', '#d9c3ae',
  'repeating-linear-gradient(90deg, rgba(0,0,0,.22) 0 2px, transparent 2px 96px), repeating-linear-gradient(90deg, rgba(255,255,255,.025) 0 1px, transparent 1px 7px), repeating-linear-gradient(90deg, rgba(0,0,0,.05) 0 3px, transparent 3px 19px), linear-gradient(180deg, #46332699, #2f221a99)', 'auto'),
 ('dusk-sand', 'Sand at dusk', '#4a3f35', '#382f27', '#645548', '#e0d2bf',
  'radial-gradient(circle at 30% 40%, rgba(255,255,255,.07) 0 1px, transparent 1.4px), radial-gradient(circle at 75% 20%, rgba(0,0,0,.14) 0 1px, transparent 1.4px), radial-gradient(circle at 55% 80%, rgba(255,255,255,.05) 0 .8px, transparent 1.2px), '
  + tile('<path d="M0 30q30-14 60 0t60 0" fill="none" stroke="#000" stroke-opacity=".08" stroke-width="3"/>', 120, 60), '23px 23px, 31px 31px, 17px 17px, 240px 120px'),
 ('palm-shade', 'Palm shade', '#12331f', '#0b2416', '#1d4a2e', '#b5d6b8',
  tile('<g fill="none" stroke="#fff" stroke-opacity=".055" stroke-width="5" stroke-linecap="round"><path d="M10 100q30-50 90-70"/><path d="M38 60l-16-12M52 49l-12-17M68 40l-6-19M84 34l2-18M40 62l4 20M56 50l10 18M72 42l14 13"/></g>', 110, 110) + ', linear-gradient(180deg, #17402a, #0c2617)', '200px 200px, auto'),
 ('coral', 'Coral garden', '#4a1d33', '#361425', '#682a48', '#e8bccd',
  tile('<g fill="none" stroke="#fff" stroke-opacity=".06" stroke-width="4" stroke-linecap="round"><path d="M40 100V62M40 78q-16-5-18-24M40 68q16-6 16-28M22 64q-9-4-10-16M56 56q9-5 10-18"/></g><circle cx="88" cy="24" r="5" fill="none" stroke="#fff" stroke-opacity=".05" stroke-width="2"/><circle cx="98" cy="10" r="2.500" fill="none" stroke="#fff" stroke-opacity=".05" stroke-width="1.5"/>', 110, 110) + ', linear-gradient(180deg, #5a2440, #2e1020)', '200px 200px, auto'),
]

out = ['/* Generated by tools/build-themes.py. Ten card backs and ten backgrounds. */']
for i, (id_, name, value) in enumerate(decks):
    sel = ':root, ' if i == 0 else ''
    out.append(f'{sel}[data-deck="{id_}"] {{ --back: {value}; }}')
for i, (id_, name, cloth, deep, lift, muted, image, size) in enumerate(backgrounds):
    sel = ':root, ' if i == 0 else ''
    out.append(f'{sel}[data-bg="{id_}"] {{ --cloth: {cloth}; --cloth-deep: {deep}; --cloth-lift: {lift}; --lilac: {muted}; --bg-image: {image}; --bg-size: {size}; }}')
open('public/themes.css', 'w').write('\n'.join(out) + '\n')
js = 'window.GameNightThemes = {\n  decks: [' + ', '.join(f"{{ id: '{d[0]}', name: '{d[1]}' }}" for d in decks) + '],\n  backgrounds: [' + ', '.join(f"{{ id: '{b[0]}', name: '{b[1]}' }}" for b in backgrounds) + '],\n};\n'
open('public/themes.js', 'w').write("'use strict';\n// Generated by tools/build-themes.py.\n" + js)
print(len(decks), 'decks,', len(backgrounds), 'backgrounds,', sum(len(x) for x in out), 'bytes of css')
