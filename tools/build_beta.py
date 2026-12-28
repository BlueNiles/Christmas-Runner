#!/usr/bin/env python3
"""Build the hidden test copy of the game into <out>/beta/ (for trying new features on real
phones and the TV before they go live). It shares the live site's assets and three.js but has
its own copy of the code. Usage: python3 tools/build_beta.py <out-dir> [folder-name, default beta]"""
import pathlib, re, shutil, sys
root = pathlib.Path(__file__).resolve().parent.parent
name = sys.argv[2] if len(sys.argv) > 2 else 'beta'
out = pathlib.Path(sys.argv[1]) / name
if out.exists(): shutil.rmtree(out)
(out / 'src').mkdir(parents=True)
for f in (root / 'src').glob('*.js'): shutil.copy(f, out / 'src' / f.name)
(out / 'vendor').mkdir()
shutil.copytree(root / 'vendor' / 'qrcode', out / 'vendor' / 'qrcode')
shutil.copy(root / 'tv.js', out / 'tv.js')
head = '<head>\n  <base href="../" />\n  <meta name="robots" content="noindex" />'
html = (root / 'index.html').read_text()
html = html.replace('<head>', head, 1)
html = html.replace("import('./src/main.js')", "import(new URL('src/main.js', location.href).href)")
# Safari resolves import-map addresses differently when the page has a <base>, so give the
# map full addresses worked out from the page's own address (…/beta/ -> …/vendor/three/).
html = re.sub(r'<script type="importmap">.*?</script>', '''<script>
    (function () {
      var v = new URL('../vendor/three/', location.href).href;
      var s = document.createElement('script'); s.type = 'importmap';
      s.textContent = JSON.stringify({ imports: { 'three': v + 'three.module.js', 'three/addons/': v + 'addons/' } });
      document.currentScript.after(s);
    })();
  </script>''', html, count=1, flags=re.S)
assert 'importmap' in html and "new URL('src/main.js'" in html
html = html.replace("if ('serviceWorker' in navigator && location.protocol === 'https:')", "if (false)")
html = html.replace('<title>Holiday Rush</title>', '<title>Holiday Rush (test copy)</title>')
assert 'if (false)' in html
(out / 'index.html').write_text(html)
tv = (root / 'tv.html').read_text().replace('<head>', head, 1)
tv = tv.replace('src="vendor/qrcode/qrcode.js"', f'src="{name}/vendor/qrcode/qrcode.js"').replace('src="tv.js"', f'src="{name}/tv.js"')
assert f'{name}/tv.js' in tv
(out / 'tv.html').write_text(tv)
# Snowball Arena and Holiday Kart: pages of their own, built the same way as the game's
for page in ('arena', 'kart'):
  ar = (root / f'{page}.html').read_text().replace('<head>', head, 1)
  ar = ar.replace(f"import('./src/{page}.js')", f"import(new URL('src/{page}.js', location.href).href)")
  ar = re.sub(r'<script type="importmap">.*?</script>', '''<script>
      (function () {
        var v = new URL('../vendor/three/', location.href).href;
        var s = document.createElement('script'); s.type = 'importmap';
        s.textContent = JSON.stringify({ imports: { 'three': v + 'three.module.js', 'three/addons/': v + 'addons/' } });
        document.currentScript.after(s);
      })();
    </script>''', ar, count=1, flags=re.S)
  assert 'importmap' in ar and f"new URL('src/{page}.js'" in ar
  (out / f'{page}.html').write_text(ar)
print('built', out, sum(1 for _ in out.rglob('*') if _.is_file()), 'files')
