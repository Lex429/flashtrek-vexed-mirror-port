"""Real worker startup, normal/Dev Sol traffic and durable old-save migration."""
import json
import os
import functools
import http.server
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/sol-traffic'
OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=None
BASE=sys.argv[1].rstrip('/') if len(sys.argv)>1 else os.environ.get('GAME_BASE')
if not BASE:
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    BASE=f'http://127.0.0.1:{server.server_port}'
report={'passed':False,'errors':[]}
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,channel=os.environ.get('BROWSER_CHANNEL','msedge'))
        page=browser.new_page(viewport={'width':1366,'height':850})
        page.on('pageerror',lambda e:report['errors'].append(str(e)))
        page.on('response',lambda r:report['errors'].append(f'{r.status} {r.url}') if r.status>=400 else None)
        def ready():
            page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
            page.evaluate('''()=>{
              const initialize=nativeCivilianTraffic.initialize;
              window.nativeCivilianTraffic={...nativeCivilianTraffic,initialize(s,...args){window.__solState=s;return initialize(s,...args);}};
              window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();
            }''')
        def snapshot():
            return page.evaluate('''()=>{
              const s=__solState,ships=s.civilianTraffic.ships,local=ships.filter(h=>h.system===1&&!h.journey&&!h.playerOwned),based=h=>h.operatingBase??h.stationSystem;
              return {normal:!s.devMode,total:ships.length,medical:ships.filter(h=>h.shipType===58).length,tugs:s.solEconomy.freighters.length,
                residents:ships.filter(h=>!h.playerOwned&&based(h)===1).map(h=>h.id),local:local.map(h=>({id:h.id,type:h.shipType})),
                unwanted:local.filter(h=>!nativeSolTraffic.resident(h)).map(h=>h.id),rare:local.filter(h=>!nativeSolTraffic.allows(h.shipType)).map(h=>h.id),
                roster:s.civilianTraffic.solFleet.residents,worker:nativeWorldBootstrap.diagnostics(),
                identities:ships.map(h=>h.id),possessions:JSON.stringify(ships.map(h=>({id:h.id,type:h.shipType,credits:h.credits,cargo:h.cargo,ore:h.oreHold,equipment:h.shipEquipment,supplies:h.repairDeuranium}))),
                player:JSON.stringify({type:s.shipType,equipment:s.shipEquipment,credits:s.latinum,cargo:s.solFreightHold})};
            }''')
        def compact(s):
            return {k:v for k,v in s.items() if k not in {'possessions','player','identities','worker'}}
        page.goto(BASE+'/html-games/broken-mirror-port/index.html');ready()
        page.wait_for_function('()=>nativeWorldBootstrap.diagnostics().ready',timeout=120000)
        page.evaluate("startNativeFactionGame(VexedMirrorWorld.factionStarts.find(s=>s.myplanet===1).selectionId,{captain:'Sol Test',ship:'ISS Local',government:'United Earth'})")
        fresh=snapshot()
        assert fresh['normal'] and fresh['total']==840 and fresh['medical']==70
        assert len(fresh['residents'])==6 and len(fresh['local'])==6 and fresh['tugs']==9 and not fresh['rare'] and not fresh['unwanted'],compact(fresh)
        assert fresh['worker']['ready'] and not fresh['worker']['error'],fresh['worker']
        report['normal']=compact(fresh)
        page.screenshot(path=str(OUT/'normal-sol.png'))
        # A controlled legacy checkpoint uses existing crews only. The rare crew
        # and excess visitors own their real hulls/equipment and must fly out.
        migration=page.evaluate('''()=>{
          const s=__solState,rows=s.civilianTraffic.ships.filter(h=>h.system!==1&&h.shipType!==58&&!h.playerOwned&&!h.journey&&!h.cargo&&!h.localLeg&&!h.dockingMove&&h.hull>0).slice(0,24);
          const rare=s.civilianTraffic.ships.find(h=>[4,33,34,35,36,37,38,49,60,416,445,450].includes(h.shipType)&&h.system!==1&&!h.playerOwned&&h.hull>0&&h.phase!=='disabled'&&!h.disputeId&&!h.retaliationId&&!nativeShipRepairs.missionFor(s,nativeShipRepairs.ref('civilian',h)));
          if(!rare)throw Error('No existing rare crew available');if(!rows.includes(rare))rows.push(rare);
          for(const [i,h] of rows.entries()){
            nativeNpcLives.interrupt(s,h,'Legacy crowded Sol fixture');
            delete h.journey;delete h.travelResume;delete h.destinationSystem;
            nativeNpcLives.reassignBase(s,h,1);Object.assign(h,{system:1,port:3,x:4500+i*150,y:4500,phase:'docked',nextActionAt:nativeSimulation.seconds(s)+120});
            nativePortDocking.relocate(s,h,1,3);
          }
          nativeNpcLives.invalidateMembership(s);nativeShipSystems.invalidate(s);
          const before=JSON.stringify(s.civilianTraffic.ships.map(h=>({id:h.id,type:h.shipType,credits:h.credits,cargo:h.cargo,ore:h.oreHold,equipment:h.shipEquipment,supplies:h.repairDeuranium})));
          const player=JSON.stringify({type:s.shipType,equipment:s.shipEquipment,credits:s.latinum,cargo:s.solFreightHold});
          const points=rows.map(h=>({id:h.id,...nativeNpcLives.galaxyPosition(s,h)}));
          const saved=nativeSaveStorage.write(s);if(!saved.ok)throw Error(saved.error);
          return {ids:rows.map(h=>h.id),rare:rare.id,before,player,points};
        }''')
        page.reload();ready();page.locator('[data-menu="continue"]').click()
        page.wait_for_function('()=>!!window.__solState?.civilianTraffic?.solFleet')
        after=snapshot()
        assert after['possessions']==migration['before'] and after['player']==migration['player']
        assert after['total']==840 and len(after['residents'])==6
        routes=page.evaluate('''ids=>ids.map(id=>{const h=nativeNpcLives.find(__solState,id);return {id,point:nativeNpcLives.galaxyPosition(__solState,h),destination:h.journey?.destination,kind:h.task?.kind};})''',migration['ids'])
        for old,new in zip(migration['points'],routes):
            assert old['id']==new['id'] and abs(old['x']-new['point']['x'])<.001 and abs(old['y']-new['point']['y'])<.001,(old,new)
            assert new['destination'] and new['destination']!=1 and new['kind']=='reposition',new
        # Advance through the regular civilian owner. Registered lives remain
        # visible and physical while their saved warp journeys leave the system.
        settled=page.evaluate('''()=>{
          window.nativeSimulation={...nativeSimulation,blocked:()=>false};
          const s=__solState;for(let i=0;i<480;i++){nativeSimulation.advance(s,.25);nativeCivilianTraffic.advance(s,.25);}
          window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();
          const local=s.civilianTraffic.ships.filter(h=>h.system===1&&!h.journey&&!h.playerOwned);
          return {local:local.map(h=>({id:h.id,type:h.shipType})),unwanted:local.filter(h=>!nativeSolTraffic.resident(h)||!nativeSolTraffic.allows(h.shipType)).map(h=>h.id),residents:s.civilianTraffic.solFleet.residents,total:s.civilianTraffic.ships.length};
        }''')
        assert not settled['unwanted'] and len(settled['local'])<=6 and settled['total']==840,settled
        before_reload=snapshot()
        page.evaluate('()=>{const saved=nativeSaveStorage.write(__solState);if(!saved.ok)throw Error(saved.error);}')
        page.reload();ready();page.locator('[data-menu="continue"]').click()
        page.wait_for_function('()=>!!window.__solState?.civilianTraffic?.solFleet')
        reloaded=snapshot()
        for key in ['possessions','identities','roster','player']:
            assert reloaded[key]==before_reload[key],key
        report['continue']={'excessLeaving':len(routes),'actualPositionRetained':True,'possessionsPreserved':True,'reloadStable':True,'settled':settled}
        page.evaluate('startNativeDevGame()')
        page.wait_for_function('()=>window.__solState?.devMode&&__solState.civilianTraffic.ships.length===840')
        dev=snapshot()
        assert not dev['normal'] and len(dev['residents'])==6 and not dev['rare'] and not dev['unwanted'],compact(dev)
        assert page.evaluate('()=>__solState.shipType===450'), 'Unrelated player hull changed'
        report['dev']=compact(dev)
        page.screenshot(path=str(OUT/'dev-sol.png'))
        assert not report['errors'],report['errors']
        report['passed']=True
        browser.close()
finally:
    if server:server.shutdown()
    (OUT/'browser.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report))
