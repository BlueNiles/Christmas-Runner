"""Build a self-contained, PRIVATE local HTML preview; no network or server required."""
import base64,json,re,sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
modules=[
 ('core','vendor/three/three.core.js',{}),
 ('three','vendor/three/three.module.js',{'./three.core.js':'core'}),
 ('geometry','vendor/three/addons/utils/BufferGeometryUtils.js',{'three':'three'}),
 ('skeleton','vendor/three/addons/utils/SkeletonUtils.js',{'three':'three'}),
 ('loader','vendor/three/addons/loaders/GLTFLoader.js',{'three':'three','../utils/BufferGeometryUtils.js':'geometry','../utils/SkeletonUtils.js':'skeleton'}),
 ('character','src/character.js',{'three':'three'}),
 ('props','src/props.js',{'three':'three','three/addons/utils/BufferGeometryUtils.js':'geometry'}),
 ('holidays','src/holidays.js',{}),
 ('missions','src/missions.js',{'./holidays.js':'holidays'}),
 ('areaprops','src/areaprops.js',{'three':'three','./props.js':'props'}),
 ('world','src/world.js',{'three':'three','./props.js':'props','./areaprops.js':'areaprops','./holidays.js':'holidays'}),
 ('tunnel','src/tunnel.js',{'three':'three','./holidays.js':'holidays'}),
 ('cruz','src/cruz.js',{'three':'three','./character.js':'character'}),
 ('chloe','src/chloe.js',{'three':'three','./props.js':'props'}),
 ('landmark','src/landmark.js',{'three':'three','three/addons/loaders/GLTFLoader.js':'loader','./holidays.js':'holidays','./chloe.js':'chloe'}),
 ('perrosit','src/perrosit.js',{'three':'three'}),
 ('sabotage','src/sabotage.js',{'three':'three'}),
 ('trains','src/trains.js',{'three':'three','three/addons/loaders/GLTFLoader.js':'loader'}),
 ('skateboard','src/skateboard.js',{'three':'three','./props.js':'props','three/addons/utils/BufferGeometryUtils.js':'geometry'}),
 ('spacegear','src/spacegear.js',{'three':'three'}),
 ('jetpack','src/jetpack.js',{'three':'three'}),
 ('music','src/music.js',{}),
 ('chaser','src/chaser.js',{'three':'three','three/addons/loaders/GLTFLoader.js':'loader','./spacegear.js':'spacegear'}),
 ('powerup','src/powerup.js',{'three':'three','./skateboard.js':'skateboard'}),
 ('leaderboard','src/leaderboard.js',{}),
 ('outfits','src/outfits.js',{'three':'three','./props.js':'props'}),
 ('players','src/players.js',{'./leaderboard.js':'leaderboard'}),
 ('rtdb','src/rtdb.js',{'./leaderboard.js':'leaderboard'}),
 ('party','src/party.js',{'./rtdb.js':'rtdb','./leaderboard.js':'leaderboard'}),
 ('ghosts','src/ghosts.js',{'three':'three','three/addons/loaders/GLTFLoader.js':'loader','three/addons/utils/SkeletonUtils.js':'skeleton'}),
 ('bonushouses','src/bonushouses.js',{'three':'three','three/addons/loaders/GLTFLoader.js':'loader','./holidays.js':'holidays'}),
 ('main','src/main.js',{'three':'three','three/addons/loaders/GLTFLoader.js':'loader','./character.js':'character','./landmark.js':'landmark','./trains.js':'trains','./skateboard.js':'skateboard','./chaser.js':'chaser','./powerup.js':'powerup','./leaderboard.js':'leaderboard','./outfits.js':'outfits','./bonushouses.js':'bonushouses','./players.js':'players','./party.js':'party','./ghosts.js':'ghosts','./holidays.js':'holidays','./missions.js':'missions','./world.js':'world','./props.js':'props','./cruz.js':'cruz','./areaprops.js':'areaprops','./tunnel.js':'tunnel','./spacegear.js':'spacegear','./jetpack.js':'jetpack','./music.js':'music','./perrosit.js':'perrosit','./sabotage.js':'sabotage'}),
]
data=[]
for name,path,deps in modules:
 data.append([name,base64.b64encode((root/path).read_bytes()).decode(),deps])
models={'L':base64.b64encode((root/'assets/player.glb').read_bytes()).decode()}
if (root/'assets/house.glb').exists(): models['House']=base64.b64encode((root/'assets/house.glb').read_bytes()).decode()
if (root/'assets/hoka.glb').exists(): models['Hoka']=base64.b64encode((root/'assets/hoka.glb').read_bytes()).decode()
if (root/'assets/maria.glb').exists(): models['Maria']=base64.b64encode((root/'assets/maria.glb').read_bytes()).decode()
if (root/'assets/lupe.glb').exists(): models['Lupe']=base64.b64encode((root/'assets/lupe.glb').read_bytes()).decode()
if (root/'assets/pillo.glb').exists(): models['Pillo']=base64.b64encode((root/'assets/pillo.glb').read_bytes()).decode()
if (root/'assets/hannia.glb').exists(): models['Hannia']=base64.b64encode((root/'assets/hannia.glb').read_bytes()).decode()
if (root/'assets/rico.glb').exists(): models['Rico']=base64.b64encode((root/'assets/rico.glb').read_bytes()).decode()
if (root/'assets/nicole.glb').exists(): models['Nicole']=base64.b64encode((root/'assets/nicole.glb').read_bytes()).decode()
if (root/'assets/isaiah.glb').exists(): models['Isaiah']=base64.b64encode((root/'assets/isaiah.glb').read_bytes()).decode()
if (root/'assets/abel.glb').exists(): models['Abel']=base64.b64encode((root/'assets/abel.glb').read_bytes()).decode()
if (root/'assets/perro.glb').exists(): models['Perro']=base64.b64encode((root/'assets/perro.glb').read_bytes()).decode()
if (root/'assets/miles.glb').exists(): models['Miles']=base64.b64encode((root/'assets/miles.glb').read_bytes()).decode()
if (root/'assets/cruz.glb').exists(): models['Cruz']=base64.b64encode((root/'assets/cruz.glb').read_bytes()).decode()
for t in sorted((root/'assets/houses').glob('*.glb')): models['bonus-'+t.stem]=base64.b64encode(t.read_bytes()).decode()
for t in sorted((root/'assets/trains').glob('*.glb')): models['train-'+t.stem]=base64.b64encode(t.read_bytes()).decode()
art=root/'assets/private/skateboard-art.webp'
art_js=('globalThis.__runnerSkateArt='+json.dumps('data:image/webp;base64,'+base64.b64encode(art.read_bytes()).decode())+';') if art.exists() else ''
bark=root/'assets/sounds/perro-bark.mp3'
if bark.exists(): art_js+='globalThis.__runnerBarkURL='+json.dumps('data:audio/mpeg;base64,'+base64.b64encode(bark.read_bytes()).decode())+';'
source=(root/'index.html').read_text()
for img in sorted((root/'assets/portraits').glob('*.webp')):
 source=source.replace('assets/portraits/'+img.name,'data:image/webp;base64,'+base64.b64encode(img.read_bytes()).decode())
license_text=(root/'LICENSE').read_text()+'\n\n'+(root/'vendor/three/LICENSE').read_text()
source=source.replace('</head>', '<!--\n'+license_text.replace('--','- -')+'\n-->\n</head>', 1)
source=re.sub(r'<script type="importmap">.*?</script>','',source,flags=re.S)
# Replace the server-mode bootstrap with the self-contained module graph.
_i=source.index('  <script type="module">'); _j=source.index('</script>',_i)+len('</script>')
_tail=source[_j:source.rindex('</body>')]  # markup after the bootstrap (e.g. the welcome card) stays
source=source[:_i]+_tail+"""<script>
(async () => {
 const label = document.getElementById('loading');
 const report = err => {label.textContent='Game could not start: '+(err?.message || err);console.error(err);};
 window.addEventListener('error',e=>report(e.error||e.message));
 window.addEventListener('unhandledrejection',e=>report(e.reason));
 try {
  const from64 = value => Uint8Array.from(atob(value), c=>c.charCodeAt(0));
  const models64 = """+json.dumps(models)+""";
  globalThis.__runnerPrivateModels = Object.fromEntries(Object.entries(models64).map(([k,v]) => [k, URL.createObjectURL(new Blob([from64(v)], {type:'model/gltf-binary'}))]));
  globalThis.__runnerPrivateModelURL = globalThis.__runnerPrivateModels.L;
  """+art_js+"""
  const modules = """+json.dumps(data,separators=(',',':'))+""";
  const urls = {};
  for(const [name,b64,deps] of modules) {
   let code=new TextDecoder().decode(from64(b64));
   for(const [specifier,dep] of Object.entries(deps)) {
    code=code.replaceAll("'"+specifier+"'",JSON.stringify(urls[dep])).replaceAll('"'+specifier+'"',JSON.stringify(urls[dep]));
   }
   urls[name]=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
  }
  await import(urls.main);
 } catch(err) {report(err);}
})();
</script>
</body></html>"""
out=Path(sys.argv[1]) if len(sys.argv)>1 else root/'Christmas-Runner-Play.html'
out.write_text(source)
print(out, out.stat().st_size)
