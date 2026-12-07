"""Actual hull-alpha dissolve, axial roll, departure/reassembly and 2D fallback."""
import functools,http.server,json,os,threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'test-results/spore-disintegration';OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*_):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start();errors=[]
try:
 with sync_playwright() as p:
  channel=os.environ.get('BROWSER_CHANNEL','msedge');browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
  page=browser.new_page(viewport={'width':1440,'height':1000});page.set_default_timeout(60000)
  page.on('pageerror',lambda e:errors.append(str(e)));page.on('response',lambda r:errors.append(f'{r.status} {r.url}') if r.status>=400 else None)
  page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
  page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
  page.locator('[data-menu="dev"]').click();page.wait_for_function('()=>nativeNpcDev.getState()?.civilianTraffic?.ships?.length>0&&nativeSporeDissolve.snapshot().prepared>0',timeout=120000)
  masks=page.evaluate('''async()=>{
   window.__dissolveAssets=await Promise.all([200,149,99,24].map(h=>vexedFlightAssets.loadShip(450,h)));
   const canvas=document.createElement('canvas');canvas.width=canvas.height=320;const g=canvas.getContext('2d',{willReadFrequently:true});
   function inspect(asset,progress,roll=0){nativeSporeDissolve.prepare(asset);const plate=nativeSporeDissolve.surface(asset,{width:37,height:83,progress,roll});
    if(!plate)throw Error('WebGL dissolve did not initialize');g.clearRect(0,0,320,320);g.drawImage(plate.canvas,0,0);
    const rgba=g.getImageData(0,0,320,320).data;let count=0,left=320,right=0,top=320,bottom=0,cyan=0;
    for(let y=0;y<320;y++)for(let x=0;x<320;x++){const i=(y*320+x)*4;if(rgba[i+3]<24)continue;
     count++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);if(rgba[i+1]>rgba[i]*1.35&&rgba[i+2]>130)cyan++;}
    return {progress,roll,count,width:count?right-left+1:0,height:count?bottom-top+1:0,cyan};}
   return __dissolveAssets.map(asset=>({stage:asset.damageStage,masks:[0,.3,.5,.7,1].map(t=>inspect(asset,t)),flat:inspect(asset,0),rolled:inspect(asset,0,1.45)}));
  }''')
  for row in masks:
   counts=[m['count'] for m in row['masks']]
   assert all(a>=b for a,b in zip(counts,counts[1:])) and counts[-1]==0 and counts[0]>1000,row
   assert .1<counts[2]/counts[0]<.8 and row['masks'][2]['cyan']>30,row
   assert row['rolled']['width']<row['flat']['width']*.35,row
  page.evaluate('''()=>{
   const s=nativeNpcDev.getState();window.__dissolveState=s;window.nativeSimulationFrame={...nativeSimulationFrame,run(){}};
   nativeCombatShots.reset();Object.assign(s,{x:100000,y:100000,angle:0,speed:0,vx:0,vy:0,phase:'flight',landed:false,localCruise:null,arrivalApproach:null});
   delete s.sporeDrive;for(const key of ['motionKick','motionSpin','motionFlow','motionActuation'])delete s[key];
   const point=vexedSolFlight.shipPosition(s),enemy={...JSON.parse(JSON.stringify(s.civilianTraffic.ships[0])),id:98851,name:'Disintegration target',shipType:47,system:1,
    x:point.x+460,y:point.y,heading:Math.PI,speed:0,vx:0,vy:0,phase:'cruise',hull:10000,shields:10000,scriptedDemo:'spore-visual'};
   for(const key of ['localLeg','lifeLeg','journey','combatAI','disputeId','retaliationId','playerOwned'])delete enemy[key];
   s.civilianTraffic.ships=[enemy];s.solEconomy.freighters=[];s.civilianTraffic.disputes=[];s.civilianTraffic.retaliations=[];
   s.minedAsteroids=nativeSolAsteroids.nearby(1,point,4500).map(r=>r.slotId);nativeShipSystems.invalidate(s);
   nativeSolEconomy.clearTarget();nativeAsteroidCombat.deselect();nativeCivilianTraffic.select(enemy.id);
   nativeSporeJumpView.prepare(__dissolveAssets[0]);window.__dissolveBefore=nativeSporeDissolve.snapshot();
  }''')
  page.locator('#space').focus();page.keyboard.press('v')
  immediate=page.evaluate('''()=>{const s=__dissolveState,p=nativeShipDefinitions.describe(s),camera=nativeSporeJumpView.camera(s,p);
   window.__visualClock=nativeSimulation;window.nativeSimulation={...nativeSimulation,blocked:()=>true};
   return {physical:p.x,from:s.sporeDrive.last.from.x,to:s.sporeDrive.last.to.x,camera:camera.x,fuel:s.antimatter,sequence:s.sporeDrive.sequence};}''')
  assert immediate['physical']==immediate['to'] and immediate['camera']==immediate['from'] and immediate['sequence']==1,immediate
  phases=[]
  for t in [.015,.075,.14,.26,.43,.64,.78]:
   phase=page.evaluate('''t=>{const s=__dissolveState;s.shipSimulation.seconds=s.sporeDrive.last.at+t;const p=nativeShipDefinitions.describe(s),camera=nativeSporeJumpView.camera(s,p);
    return {t,alpha:nativeSporeJumpView.appearance(s).alpha??1,cameraX:camera.x,physicalX:p.x,hull:s.hull,shields:s.shields};}''',t)
   page.wait_for_timeout(65);page.screenshot(path=str(OUT/f'phase-{round(t*1000):03}.png'));phases.append(phase)
  assert phases[0]['alpha']==0 and phases[2]['alpha']==0 and phases[-1]['alpha']==1,phases
  assert phases[0]['cameraX']==immediate['from'] and phases[3]['cameraX']==immediate['to'],phases
  page.evaluate('''()=>{const api=nativeSporeDissolve;window.__movingHull=[];window.nativeSporeDissolve={...api,draw(ctx,asset,view){__movingHull.push({x:view.x,y:view.y});return api.draw(ctx,asset,view);}};
   const s=__dissolveState;s.shipSimulation.seconds=s.sporeDrive.last.at+.4;s.x+=110;s.y+=65;const p=nativeShipDefinitions.describe(s);s.previousX=p.x;s.previousY=p.y;nativeShipSystems.refreshShip(s,s,'player');}''')
  page.wait_for_timeout(80)
  moving=page.evaluate('''()=>{const v=nativeView.measure(document.querySelector('#space'));return {draws:__movingHull,expected:{x:v.w/2,y:v.h/2}};}''')
  assert moving['draws'] and all(abs(d['x']-moving['expected']['x'])<.01 and abs(d['y']-moving['expected']['y'])<.01 for d in moving['draws']),moving
  after=page.evaluate('nativeSporeDissolve.snapshot()');before=page.evaluate('__dissolveBefore')
  assert after['readbacks']==before['readbacks'] and after['uploads']==before['uploads'],{'before':before,'after':after}
  # Force a real context loss: fallback still renders clipped source tiles.
  fallback=page.evaluate('''()=>{const canvas=nativeSporeDissolve.surface(__dissolveAssets[0],{width:37,height:83}).canvas;
   const gl=canvas.getContext('webgl');gl.getExtension('WEBGL_lose_context').loseContext();return true;}''')
  page.wait_for_timeout(100)
  fallback=page.evaluate('''()=>{const c=document.createElement('canvas');c.width=c.height=180;const g=c.getContext('2d',{willReadFrequently:true}),counts=[];
   for(const progress of [0,.5,1]){g.clearRect(0,0,180,180);nativeSporeDissolve.draw(g,__dissolveAssets[0],{x:90,y:90,width:60,height:140,progress});const data=g.getImageData(0,0,180,180).data;let n=0;for(let i=3;i<data.length;i+=4)if(data[i]>24)n++;counts.push(n);}
   return {counts,renderer:nativeSporeDissolve.snapshot().renderer};}''')
  assert fallback['renderer']=='canvas' and fallback['counts'][0]>fallback['counts'][1]>fallback['counts'][2]==0,fallback
  page.emulate_media(reduced_motion='reduce')
  reduced=page.evaluate('''()=>{const s=__dissolveState;s.shipSimulation.seconds=s.sporeDrive.last.at+.08;const p=nativeShipDefinitions.describe(s);return {x:p.x,camera:nativeSporeJumpView.camera(s,p).x};}''')
  assert reduced['x']==reduced['camera'],reduced
  assert not errors,errors
  report={'passed':True,'masks':masks,'immediate':immediate,'phases':phases,'movingArrival':moving,'preparedBefore':before,'preparedAfter':after,'fallback':fallback,'reducedMotion':reduced,'errors':errors}
  (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf8');print(json.dumps(report));browser.close()
finally:server.shutdown()
