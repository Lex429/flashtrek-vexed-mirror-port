"""Continue an old Earth holding formation and watch its real routes recover."""
import functools
import http.server
import json
import os
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/earth-holding'
OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
report={'passed':False,'errors':[]}
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,channel=os.environ.get('BROWSER_CHANNEL','msedge'))
        page=browser.new_page(viewport={'width':1440,'height':1000})
        page.on('pageerror',lambda e:report['errors'].append(str(e)))
        url=f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html'
        page.goto(url)
        page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
        page.evaluate('startNativeDevGame()')
        initial=page.evaluate('''()=>{
          const s=nativeNpcDev.getState(),at=nativeSimulation.seconds(s),api=nativePortDocking,c=api.center(1,3);
          window.__holdingSimulation=nativeSimulation;window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();
          // This deliberately dense legacy-formation fixture isolates docking.
          // Production Sol admission/migration is covered by browser-sol-traffic.
          window.nativeSolTraffic={...nativeSolTraffic,reconcile:()=>({moved:0}),permits:()=>true,permitsRescue:()=>true,resident:()=>false};
          const rows=s.civilianTraffic.ships.filter(h=>{
            const d=nativeShipDefinitions.forEntity(s,h);
            return !h.playerOwned&&!h.journey&&!h.cargo&&!h.scriptedDemo&&!h.disputeId&&!h.retaliationId&&!h.factionAssignment&&!h.federationAssignment&&h.hull>0&&!['disabled','destroyed'].includes(h.phase)&&!d.capabilities.medical&&!nativeFactionDefence.isFaction(h)&&!['repair','repair-supply','medical'].includes(h.task?.kind)&&Math.max(d.dimensions.width,d.dimensions.height)<150&&!nativeShipRepairs.missionFor(s,nativeShipRepairs.ref('civilian',h));
          }).slice(0,12);
          if(rows.length!==12)throw Error('Not enough existing crews for the old-save fixture: '+rows.length);
          const positions=[],deadline=at+120;
          for(const [i,h]of rows.entries()){
            nativeNpcLives.interrupt(s,h,'Old Earth holding fixture');
            const angle=[Math.PI/6,Math.PI*5/6,Math.PI*7/6,Math.PI*11/6][i%4],distance=900+Math.floor(i/4)*300;
            Object.assign(h,{system:1,port:3,x:c.x+Math.cos(angle)*distance,y:c.y+Math.sin(angle)*distance,phase:'docked',lifeVersion:1,dockingVersion:1,nextActionAt:deadline});
            h.previousX=h.x;h.previousY=h.y;nativeShipMotion.stop(h);
            for(const key of ['localLeg','journey','navigationRequest','dockingMove','needsDockRecovery','dockRecoveryResumeAt'])delete h[key];
            h.task={id:`civilian:${h.id}:${++h.taskSequence}`,kind:'idle',status:'active',phase:'idle',createdAt:at,reason:'Saved Earth port standby',origin:{system:1,port:3},destination:{system:1,port:3},requirements:{},progress:0};
            const d=nativeShipDefinitions.dimensions(h,'civilian');
            s.portDocking.ships['civilian:'+h.id]={owner:'civilian:'+h.id,system:1,port:3,x:h.x,y:h.y,radius:Math.max(20,Math.hypot(d.width,d.height)/2),kind:'parked',ticket:++s.portDocking.sequence,layoutVersion:1};
            positions.push({id:h.id,x:h.x,y:h.y});
          }
          Object.assign(s,{system:1,localBody:3,localBodySystem:1,x:0,y:-100,landed:false});nativeShipMotion.stop(s);
          nativeNpcLives.invalidateMembership(s);nativeShipSystems.invalidate(s);
          window.__holdingIds=rows.map(h=>h.id);
          window.__holdingRead=()=>{
            const s=nativeNpcDev.getState();return __holdingIds.map(id=>{
              const h=nativeNpcLives.find(s,id),pose=nativeNpcLives.pose(s,h),lease=nativePortDocking.inspect(s,h,false);
              return {id,x:pose.x,y:pose.y,layout:lease?.layoutVersion,moving:!!(h.dockingMove||h.localLeg||h.navigationRequest),next:h.nextActionAt,phase:h.phase};
            });
          };
          window.__holdingBelongings=()=>{const s=nativeNpcDev.getState();return JSON.stringify(__holdingIds.map(id=>{const h=nativeNpcLives.find(s,id);return {id,cargo:h.cargo,credits:h.credits,equipment:h.shipEquipment};}));};
          const belongings=__holdingBelongings(),ids=s.civilianTraffic.ships.map(h=>h.id);
          const saved=nativeSaveStorage.write(s);if(!saved.ok)throw Error(saved.error);resumeNativeGame('dev');
          return {positions,deadline,belongings,ids,after:__holdingRead()};
        }''')
        for a,b in zip(initial['positions'],initial['after']):
            assert a['id']==b['id'] and abs(a['x']-b['x'])<1e-6 and abs(a['y']-b['y'])<1e-6,(a,b)
        page.screenshot(path=str(OUT/'old-earth-holding.png'))
        page.evaluate('()=>{window.nativeSimulation=__holdingSimulation;nativeSimulationHost.checkpoint();}')
        page.wait_for_function('''old=>__holdingRead().every(h=>{
          const p=old.find(p=>p.id===h.id);return h.layout===nativePortDocking.holdingLayoutVersion&&Math.hypot(h.x-p.x,h.y-p.y)>2;
        })''',arg=initial['positions'],timeout=90000)
        page.wait_for_function('()=>__holdingRead().every(h=>!h.moving)',timeout=90000)
        end=page.evaluate('()=>({ships:__holdingRead(),belongings:__holdingBelongings(),ids:nativeNpcDev.getState().civilianTraffic.ships.map(h=>h.id)})')
        assert end['belongings']==initial['belongings'] and end['ids']==initial['ids']
        assert all(h['next']==initial['deadline'] for h in end['ships']),end['ships']
        page.screenshot(path=str(OUT/'new-earth-holding.png'))
        assert not report['errors'],report['errors']
        report.update(passed=True,oldPatternShips=12,shipsMoved=12,shipsReachedClearHoldingSpace=12,noTeleportOnContinue=True,workDeadlinesPreserved=True,belongingsPreserved=True,populationPreserved=len(end['ids']),javascriptErrors=report['errors'])
        browser.close()
finally:
    server.shutdown()
    (OUT/'browser.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report))
