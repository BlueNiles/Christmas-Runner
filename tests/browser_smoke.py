from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 browser=p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 for mobile in [False, True]:
  context=browser.new_context(viewport={'width':390 if mobile else 1000,'height':844 if mobile else 720},has_touch=mobile,is_mobile=mobile,device_scale_factor=1)
  page=context.new_page()
  errors=[]; page.on('pageerror',lambda e:(errors.append(str(e)),print('PAGE ERROR',e,flush=True)))
  page.on('console',lambda m:print('CONSOLE',m.text,flush=True) if m.type=='error' else None)
  page.goto(os.environ.get('GAME_URL','http://127.0.0.1:8000/'))
  page.wait_for_function("window.__game?.model.status === 'ready'",timeout=180000)  # the one-file preview is ~30 MB
  CHAR=os.environ.get('GAME_CHARACTER','L')
  page.evaluate(f"__game.pick('{CHAR}')")
  page.wait_for_function(f"__game.model.character === '{CHAR}' && __game.model.status === 'ready'",timeout=60000)
  page.wait_for_function("window.__game.model.clip === 'Idle'")
  print('mobile',mobile,'model',page.evaluate('__game.model'),flush=True)
  page.locator('#play-btn').click(force=True)
  page.wait_for_function("__game.model.clip === 'Running'")
  page.evaluate("__game.teleport(30, true)")  # start on an empty track so random obstacles can't interfere
  if mobile:
   cdp=context.new_cdp_session(page)
   def swipe(dx,dy):
    x,y=195,450
    for typ,points in [('touchStart',[{'x':x,'y':y}]),('touchMove',[{'x':x+dx,'y':y+dy}]),('touchEnd',[])]:
     cdp.send('Input.dispatchTouchEvent',{'type':typ,'touchPoints':points})
   swipe(-100,0)
  else: page.keyboard.press('ArrowLeft')
  page.wait_for_function('__game.G.lane===0')
  if mobile: swipe(100,0)
  else: page.keyboard.press('ArrowRight')
  page.wait_for_function('__game.G.lane===1')
  if mobile: swipe(0,-100)
  else: page.keyboard.press('ArrowUp')
  page.wait_for_function("__game.model.clip === 'RunnerJump' && __game.G.py>0")
  print('jump',page.evaluate('__game.model'),flush=True)
  if mobile: swipe(0,100)
  else: page.keyboard.press('ArrowDown')
  page.wait_for_function("__game.G.rollTimer>0 && __game.model.clip==='RunnerSlide' && __game.model.scale===1")
  print('slide',page.evaluate('__game.model'),flush=True)
  h=page.evaluate("""async () => { let best = {height: 9, bottom: 0};
    while (__game.G.rollTimer > 0) { const m = __game.measureHeight(); if (m.height < best.height) best = m; await new Promise(r => requestAnimationFrame(r)); }
    return best; }""")
  print('measured slide height',h,flush=True)
  # 'bottom' is how far the feet are off the ground at the lowest moment; a fast machine can
  # catch the dip a frame early, so allow a little slack
  assert 0.8 < h['height'] < 1.25 and abs(h['bottom']) < 0.12, h
  page.wait_for_function('__game.G.grounded && __game.G.rollTimer===0')
  start=page.evaluate("(__game.testSpawn('high', __game.G.lane, 9), __game.G.pz)")
  if mobile: swipe(0,100)
  else: page.keyboard.press('ArrowDown')
  page.wait_for_function('__game.G.pz < '+str(start-9.6)+" || __game.G.state !== 'playing'")
  assert page.evaluate("__game.G.state==='playing'"), 'slide must clear overhead gate'
  # five holidays, 800 m each, blending into the next one near the end of each
  phases=page.evaluate("[100,700,900,1700,2500,3300].map(d=>(__game.testSeason(d),__game.season))")
  assert [s['from'] for s in phases]==['halloween','halloween','dead','thanksgiving','christmas','easter'], phases
  assert phases[0]['blend']==0 and 0<phases[1]['blend']<1, phases
  print('season transition',phases,'render',page.evaluate('__game.performance'),flush=True)
  assert not errors,errors
  context.close()
 browser.close()
