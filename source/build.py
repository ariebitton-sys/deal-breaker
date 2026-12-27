"""Build Deal Breaker into a single HTML file: ../index.html (served by GitHub Pages).

Usage (from this folder):  npm install   (once)   then   python3 build.py
"""
import os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'index.html')
DIST = os.path.join(HERE, 'dist')
os.makedirs(DIST, exist_ok=True)

PARTS = ['pipeline_core.jsx', 'pipeline_ui_a.jsx', 'pipeline_ui_b.jsx', 'pipeline_ui_c.jsx',
         'pipeline_ui_d.jsx', 'pipeline_ui_e.jsx', 'pipeline_ui_f.jsx', 'pipeline_ui_g.jsx', 'pipeline_ui_h.jsx', 'pipeline_ui_i.jsx', 'pipeline_ui_j.jsx', 'pipeline_ui_k.jsx', 'pipeline_ui_l.jsx', 'pipeline_ui_m.jsx', 'pipeline_ui_n.jsx', 'pipeline_ui_o.jsx', 'pipeline_ui_p.jsx', 'pipeline_ui_q.jsx', 'pipeline_ui_r.jsx', 'pipeline_ui_s.jsx', 'pipeline_ui_t.jsx', 'pipeline_ui_u.jsx', 'pipeline_ui_v.jsx', 'pipeline_ui_w.jsx', 'pipeline_ui_x.jsx', 'pipeline_ui_y.jsx', 'pipeline_ui_z.jsx', 'pipeline_ui_za.jsx', 'pipeline_ui_zb.jsx', 'pipeline_ui_zc.jsx', 'pipeline_ui_zd.jsx']
read = lambda *p: open(os.path.join(HERE, *p), encoding='utf-8').read()
version = read('VERSION').strip()

app = read('app.jsx')
i = app.index('function App() {')
full = f'const APP_VERSION = {version!r};\n' + app[:i] + '\n'.join(read('src', n) for n in PARTS) + '\n' + app[i:]
jsx_path, js_path = os.path.join(DIST, 'app.jsx'), os.path.join(DIST, 'app.js')
open(jsx_path, 'w', encoding='utf-8').write(full)

r = subprocess.run(['node', '-e', '''
const babel=require("@babel/core"),fs=require("fs");
const out=babel.transformSync(fs.readFileSync(process.argv[1],"utf8"),{babelrc:false,configFile:false,compact:false,sourceType:"script",presets:[["@babel/preset-react",{runtime:"classic"}]]});
fs.writeFileSync(process.argv[2],out.code);
''', jsx_path, js_path], cwd=HERE, capture_output=True, text=True)
if r.returncode:
    print(r.stderr[:3000]); sys.exit(1)
js = open(js_path, encoding='utf-8').read()
assert '</script' not in js, 'script terminator inside JS'

head = read('head.html')
assert head.count('</style>') == 1
head = head.replace('</style>', read('extra.css') + '</style>')
html = head + read('logo.html') + '<script>' + js + '</script></body></html>'
open(OUT, 'w', encoding='utf-8').write(html)
# the public page where contractors sign lien waivers (served next to the app)
open(os.path.join(HERE, '..', 'sign.html'), 'w', encoding='utf-8').write(read('sign.html'))
# v94: where Google's sign-in page returns (stay signed in); it hands the code to the app window
open(os.path.join(HERE, '..', 'oauth.html'), 'w', encoding='utf-8').write(read('oauth.html'))
# v116: the Investor brief, a public page whose content comes in the link (after the #)
open(os.path.join(HERE, '..', 'brief.html'), 'w', encoding='utf-8').write(read('brief.html'))
# v122: the same page for Kappa's own address, flip.kappainv.com (repo ariebitton-sys/kappa-invest): index.html, the
# logo, CNAME, and flip.json that tells Deal Breaker the address answers. Copied to that repo as is.
FLIP = os.path.join(HERE, 'flip_site')
os.makedirs(FLIP, exist_ok=True)
open(os.path.join(FLIP, 'index.html'), 'w', encoding='utf-8').write(read('brief.html').replace('https://ariebitton-sys.github.io/deal-breaker/kappa-logo.png', 'https://flip.kappainv.com/kappa-logo.png'))
open(os.path.join(FLIP, 'CNAME'), 'w', encoding='utf-8').write('flip.kappainv.com\n')
open(os.path.join(FLIP, 'flip.json'), 'w', encoding='utf-8').write('{"kappa": "flip"}\n')
open(os.path.join(FLIP, '.nojekyll'), 'w', encoding='utf-8').write('')
# no robots.txt: it could keep WhatsApp's link preview out; the page itself says noindex
# Kappa's logo for the signing page: the same image the app embeds
import base64, re as _re
_logo = _re.search(r'base64,([A-Za-z0-9+/=]+)', read('logo.html')).group(1)
open(os.path.join(HERE, '..', 'kappa-logo.png'), 'wb').write(base64.b64decode(_logo))
open(os.path.join(FLIP, 'kappa-logo.png'), 'wb').write(base64.b64decode(_logo))
# the installable app: manifest, service worker (stamped with the version, so each release refreshes its cache), icons
import shutil
_pwa = os.path.join(HERE, 'pwa')
for _f in os.listdir(_pwa):
    _src, _dst = os.path.join(_pwa, _f), os.path.join(HERE, '..', _f)
    if _f == 'sw.js':
        open(_dst, 'w', encoding='utf-8').write(read('pwa', 'sw.js').replace('__VERSION__', version))
    else:
        shutil.copyfile(_src, _dst)

# v114: the deployed version, read by an open app to offer a refresh when a newer one is out
open(os.path.join(HERE, '..', 'version.json'), 'w', encoding='utf-8').write('{"version": "%s"}\n' % version)

r = subprocess.run(['node', '--check', js_path], capture_output=True, text=True)
print('node --check:', 'OK' if r.returncode == 0 else r.stderr[:500])
print(f'{version}: index.html {len(html):,} bytes')
