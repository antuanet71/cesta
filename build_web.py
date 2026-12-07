"""Prepara la versión para tu propia web (Dondominio u otro alojamiento con PHP).
Uso: python3 build_web.py  ->  dist/cesta.zip (solo apps/cesta/, se descomprime en public)
y dist/mis-apps/index.html (portada «Mis apps», va aparte en public/apps/ porque la comparten todas las apps)."""
import os, shutil, zipfile
here = os.path.dirname(os.path.abspath(__file__))
dist = os.path.join(here, 'dist')
apps = os.path.join(dist, 'apps')
cesta = os.path.join(apps, 'cesta')
shutil.rmtree(dist, ignore_errors=True)
os.makedirs(os.path.join(cesta, 'logos'))
os.makedirs(os.path.join(cesta, 'datos'))
for f in ['app.js', 'voz.js', 'voz.html', 'style.css', 'sw.js', 'manifest.json', 'icon-192.png', 'icon-512.png']:
    shutil.copy(os.path.join(here, f), cesta)
for f in os.listdir(os.path.join(here, 'logos')):
    shutil.copy(os.path.join(here, 'logos', f), os.path.join(cesta, 'logos'))
shutil.copy(os.path.join(here, 'server', 'api.php'), cesta)
os.makedirs(os.path.join(dist, 'mis-apps'))
shutil.copy(os.path.join(here, 'server', 'portal.html'), os.path.join(dist, 'mis-apps', 'index.html'))
idx = open(os.path.join(here, 'index.html'), encoding='utf-8').read()
import hashlib
ver = hashlib.sha1(b''.join(open(os.path.join(here, f), 'rb').read() for f in ['app.js', 'voz.js', 'style.css', 'voz.html', 'sw.js', 'server/api.php'])).hexdigest()[:8]
idx = idx.replace('<script src="voz.js"></script>', '<script>window.CESTA_API = \'api.php\';</script>\n<script src="voz.js"></script>')
# ?v=… en cada archivo: el móvil siempre coge la versión nueva aunque guarde copias viejas
for f in ['app.js', 'voz.js', 'style.css']:
    idx = idx.replace('"%s"' % f, '"%s?v=%s"' % (f, ver))
vz = open(os.path.join(cesta, 'voz.html'), encoding='utf-8').read()
import re
vz = re.sub(r'voz\.js\?v=[^"]*', 'voz.js?v=' + ver, vz)
open(os.path.join(cesta, 'voz.html'), 'w', encoding='utf-8').write(vz)
sw = open(os.path.join(cesta, 'sw.js'), encoding='utf-8').read().replace("'cesta-v5'", "'cesta-" + ver + "'")
open(os.path.join(cesta, 'sw.js'), 'w', encoding='utf-8').write(sw)

open(os.path.join(cesta, 'index.html'), 'w', encoding='utf-8').write(idx)
# La carpeta de datos no se puede ver desde fuera
open(os.path.join(cesta, 'datos', '.htaccess'), 'w').write('<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Deny from all\n</IfModule>\n')
open(os.path.join(cesta, 'datos', 'index.html'), 'w').write('')
z = os.path.join(dist, 'cesta.zip')
with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(cesta):
        for f in files:
            p = os.path.join(root, f)
            zf.write(p, os.path.relpath(p, dist))
print('OK', z, os.path.getsize(z) // 1024, 'KB')
