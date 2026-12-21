#!/usr/bin/env python3
"""Build the hidden test copy of the game into <out>/beta/ (for trying new features on real
phones and the TV before they go live). It shares the live site's assets and three.js but has
its own copy of the code. Usage: python3 tools/build_beta.py <out-dir>"""
import pathlib, re, shutil, sys
root = pathlib.Path(__file__).resolve().parent.parent
out = pathlib.Path(sys.argv[1]) / 'beta'
if out.exists(): shutil.rmtree(out)
(out / 'src').mkdir(parents=True)
for f in (root / 'src').glob('*.js'): shutil.copy(f, out / 'src' / f.name)
(out / 'vendor').mkdir()
shutil.copytree(root / 'vendor' / 'qrcode', out / 'vendor' / 'qrcode')
shutil.copy(root / 'tv.js', out / 'tv.js')
head = '<head>\n  <base href="../" />\n  <meta name="robots" content="noindex" />'
html = (root / 'index.html').read_text()
html = html.replace('<head>', head, 1)
html = html.replace("import('./src/main.js')", "import('./beta/src/main.js')")
html = html.replace("if ('serviceWorker' in navigator && location.protocol === 'https:')", "if (false)")
html = html.replace('<title>Holiday Rush</title>', '<title>Holiday Rush (test copy)</title>')
assert "beta/src/main.js" in html and 'if (false)' in html
(out / 'index.html').write_text(html)
tv = (root / 'tv.html').read_text().replace('<head>', head, 1)
tv = tv.replace('src="vendor/qrcode/qrcode.js"', 'src="beta/vendor/qrcode/qrcode.js"').replace('src="tv.js"', 'src="beta/tv.js"')
assert 'beta/tv.js' in tv
(out / 'tv.html').write_text(tv)
print('built', out, sum(1 for _ in out.rglob('*') if _.is_file()), 'files')
