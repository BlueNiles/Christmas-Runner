from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
 browser=p.chromium.launch(args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 for mobile in [False, True]:
  context=browser.new_context(viewport={'width':390 if mobile else 1000,'height':844 if mobile else 720},has_touch=mobile,is_mobile=mobile,device_scale_factor=1)
  page=context.new_page()
  errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
  page.goto(os.environ.get('GAME_URL','http://127.0.0.1:8000/'))
  page.wait_for_function("window.__game?.model.status === 'ready'",timeout=45000)
  page.wait_for_function("window.__game.model.clip === 'Idle'")
  print('mobile',mobile,'model',page.evaluate('__game.model'),flush=True)
  page.locator('#play-btn').click(force=True)
  page.wait_for_function("__game.model.clip === 'Running'")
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
  page.wait_for_function('__game.G.rollTimer>0 && __game.model.scale<0.95')
  print('slide',page.evaluate('__game.model'),flush=True)
  assert not errors,errors
  context.close()
 browser.close()
