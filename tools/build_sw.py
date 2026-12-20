#!/usr/bin/env python3
"""Write sw.js (the offline cache for the home-screen app) with the list of every file the
game loads and a version made from their contents. Run after changing any game file."""
import hashlib, subprocess, pathlib, json
root = pathlib.Path(__file__).resolve().parent.parent
files = subprocess.run(['git', 'ls-files'], cwd=root, capture_output=True, text=True).stdout.split()
keep = [f for f in files if f == 'index.html' or f == 'manifest.webmanifest' or f.startswith(('src/', 'vendor/', 'assets/'))]
keep = [f for f in keep if not f.startswith('assets/private/') and not f.endswith(('.md', '.txt'))]
h = hashlib.sha256()
for f in sorted(keep): h.update(f.encode()); h.update((root / f).read_bytes())
version = h.hexdigest()[:10]
tmpl = (root / 'tools' / 'sw.template.js').read_text()
(root / 'sw.js').write_text(tmpl.replace('__VERSION__', version).replace('__FILES__', json.dumps(['./'] + sorted(keep), indent=1)))
print('sw.js', version, len(keep), 'files')
