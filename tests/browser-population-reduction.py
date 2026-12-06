"""Normal new game and actual Continue migration of a complete old fleet."""
import functools
import http.server
import json
import os
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/population-reduction'
OUT.mkdir(parents=True,exist_ok=True)
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
report={'passed':False,'errors':[]}
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,channel=os.environ.get('BROWSER_CHANNEL','msedge'))
        page=browser.new_page(viewport={'width':1366,'height':850})
        page.on('pageerror',lambda e:report['errors'].append(str(e)))
        page.on('response',lambda r:report['errors'].append(f'{r.status} {r.url}') if r.status>=400 else None)
        url=f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html'
        def ready():
            page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)
            page.evaluate('''()=>{
              const initialize=nativeCivilianTraffic.initialize;
              window.nativeCivilianTraffic={...nativeCivilianTraffic,initialize(s,...args){window.__populationState=s;return initialize(s,...args);}};
              window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();
            }''')
        def snapshot():
            return page.evaluate('''()=>{
              const s=__populationState,ships=s.civilianTraffic.ships,retired=s.civilianTraffic.retiredShips||[];
              return {normal:!s.devMode,active:ships.length,medical:ships.filter(h=>h.shipType===58).length,retired:retired.length,
                ids:[...ships,...retired].map(h=>h.id).sort((a,b)=>a-b),retiredIds:retired.map(h=>h.id),
                belongings:JSON.stringify([...ships,...retired].map(h=>({id:h.id,credits:h.credits,cargo:h.cargo,ore:h.oreHold,supplies:h.repairDeuranium,equipment:h.shipEquipment})).sort((a,b)=>a.id-b.id)),
                player:JSON.stringify({money:s.latinum,cargo:s.solFreightHold,equipment:s.shipEquipment}),
                capital:s.civilianTraffic.population.ledger.initialCapital,pending:s.civilianTraffic.population.reductionPending};
            }''')
        page.goto(url);ready()
        assert page.evaluate('''()=>startNativeFactionGame(VexedMirrorWorld.factionStarts.find(s=>s.myplanet===1).selectionId,{captain:'Population Test',ship:'ISS Conservation',government:'United Earth'})''')
        fresh=snapshot();assert fresh['normal'] and fresh['active']==840 and fresh['medical']==70 and fresh['retired']==0
        page.screenshot(path=str(OUT/'normal-fleet.png'))
        # Expand through the original population/medical owners, then save the
        # old schema. The fixture does not duplicate crews or fabricate cargo.
        page.evaluate((ROOT/'tests/fixtures/civilian-population-v1.js').read_text(encoding='utf-8'))
        page.evaluate('''()=>{
          window.nativeCivilianPopulation={...nativeCivilianPopulation,reconcile:()=>({retired:0})};
          const s=JSON.parse(JSON.stringify(__populationState));s.civilianTraffic.population.version=0;
          for(const k of ['reductionVersion','reductionPending','nextReductionAt'])delete s.civilianTraffic.population[k];
          s.shipRepairs.medicalFleetVersion=1;
          const saved=nativeSaveStorage.write(s);if(!saved.ok)throw Error(saved.error);resumeNativeGame('normal');
        }''')
        legacy=snapshot();assert legacy['active']==1200 and legacy['medical']==100 and legacy['retired']==0
        page.evaluate('''()=>{const saved=nativeSaveStorage.write(__populationState);if(!saved.ok)throw Error(saved.error);}''')
        page.reload();ready();page.locator('[data-menu="continue"]').click()
        page.wait_for_function('()=>window.__populationState?.civilianTraffic?.population?.reductionVersion===1')
        reduced=snapshot()
        assert reduced['normal'] and reduced['active']==840 and reduced['medical']==70 and reduced['retired']==360 and not reduced['pending'],{k:v for k,v in reduced.items() if k not in {'belongings','player','ids','retiredIds'}}
        assert reduced['ids']==legacy['ids'] and reduced['belongings']==legacy['belongings'] and reduced['player']==legacy['player']
        assert reduced['capital']==legacy['capital']
        assert page.evaluate('''()=>{const s=__populationState,retired=new Set(s.civilianTraffic.retiredShips.map(h=>h.id));return nativeShipSystems.collectShips(s).every(h=>h.category!=='civilian'||!retired.has(h.entity.id))&&nativeCivilianTraffic.localShips(s).every(h=>!retired.has(h.id));}''')
        page.screenshot(path=str(OUT/'continued-fleet.png'))
        page.evaluate('''()=>{const saved=nativeSaveStorage.write(__populationState);if(!saved.ok)throw Error(saved.error);}''')
        page.reload();ready();page.locator('[data-menu="continue"]').click()
        page.wait_for_function('()=>!!window.__populationState?.civilianTraffic?.population?.reductionVersion')
        repeated=snapshot();assert repeated==reduced
        assert not report['errors'],report['errors']
        report.update(passed=True,newGame=840,previousGame=1200,continuedGame=840,medical=70,retired=360,playerInventoryPreserved=True,npcBelongingsPreserved=True,normalContinue=True,retiredShipsAbsentFromPhysicalQueries=True,reloadIdempotent=True)
        browser.close()
finally:
    server.shutdown()
    (OUT/'browser.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps(report))
