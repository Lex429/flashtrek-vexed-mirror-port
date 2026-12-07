"""Actual flight visibility, shared distress response, inspection and Continue."""
import functools
import http.server
import json
import os
from pathlib import Path
import threading
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/interstellar-distress'
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass

def ready(page):
    page.wait_for_function('()=>nativeCombatShots.isReady()&&document.querySelector("#startup").hidden',timeout=120000)

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
    threading.Thread(target=server.serve_forever,daemon=True).start()
    errors=[];failed=[];report={}
    try:
        with sync_playwright() as p:
            channel=os.environ.get('BROWSER_CHANNEL','msedge')
            browser=p.chromium.launch(headless=True,**({'channel':channel} if channel else {}))
            page=browser.new_page(viewport={'width':1440,'height':900})
            page.on('pageerror',lambda e:errors.append(str(e)))
            page.on('response',lambda r:failed.append(r.url) if r.status>=400 else None)
            page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html');ready(page)
            page.evaluate('''()=>{const original=nativeInterstellarDistress.initialize;window.nativeInterstellarDistress={...nativeInterstellarDistress,initialize(s,budget){if(!s.shipRepairs.interstellarDistress){window.__legacyDistressState=JSON.stringify(s);const region=nativeBadlands;window.nativeBadlands=undefined;try{original(s,nativeInterstellarDistress.limit);}finally{window.nativeBadlands=region;}window.__v1DistressState=JSON.stringify(s);}return original(s,budget);}};}''')
            page.locator('[data-menu="dev"]').click()
            page.wait_for_function('()=>nativeNpcDev.getState()?.shipRepairs?.interstellarDistress?.ships.length>70')
            legacy=json.loads(page.evaluate('window.__legacyDistressState'))
            v1=json.loads(page.evaluate('window.__v1DistressState'))
            (OUT/'placement-state.json').write_text(page.evaluate('JSON.stringify(nativeNpcDev.getState())'),encoding='utf-8')
            result=page.evaluate('''()=>{
              const check=(v,m)=>{if(!v)throw Error(m);},s=window.__stranded=nativeNpcDev.getState();
              window.__realBlocked=nativeSimulation.blocked;window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();
              for(let i=0;i<3;i++)nativeInterstellarDistress.initialize(s);
              const saved=s.shipRepairs.interstellarDistress,ships=s.civilianTraffic.ships;
              check(ships.length===nativeCivilianPopulation.total&&ships.filter(e=>e.role==='medical').length===70,'Existing population changed');
              const counts={},reasons={},positions=[];
              for(const row of saved.ships){
                const e=nativeNpcLives.find(s,row.id),point=nativeNpcLives.galaxyPosition(s,e),status=nativeShipRepairs.status(s,e,'civilian');
                check(e.phase==='disabled'&&e.hull>0&&e.shields===0,'Casualty cannot use shared disabled-ship mechanics');
                check(nativeManualFlight.regionAtPoint(s,point).system===null,'Casualty placed inside a system');
                check(status.reason,'Missing clear reason for being stranded');
                reasons[row.reason]=(reasons[row.reason]||0)+1;const lane=saved.points.find(p=>p.key===row.site).lane;counts[lane]=(counts[lane]||0)+1;
                positions.push({id:e.id,point,hull:e.hull,reason:status.reason});
              }
              check(Object.keys(reasons).length===3,'Missing distinct shortage variants');
              check([1,2,3].every(n=>Object.values(counts).includes(n)),'Distribution is uniform');
              const storms=saved.badlands;check(storms.points.length===nativeInterstellarDistress.badlandsLimit&&storms.ships.length>=30,'Badlands concentration: '+JSON.stringify({ships:storms.ships.length,points:storms.points.length,complete:storms.complete,blocked:storms.points.filter(p=>p.blocked).length}));
              for(const row of storms.ships){const e=nativeNpcLives.find(s,row.id),p=nativeNpcLives.galaxyPosition(s,e);check(e.system===73&&nativeBadlands.containsGlobal(p.x,p.y),'Storm casualty is outside the Badlands');}
              check(!s.civilianTraffic.life.markets['73:0'],'Badlands gained a civilian market');
              const probe=saved.ships.find(row=>row.reason==='supplies'),target=nativeNpcLives.find(s,probe.id);
              s.interstellarBrowserProof={id:probe.id,ships:saved.ships.length,positions};
              const before=JSON.stringify(target),visit=nativeNpcDev.visit(probe.id);check(visit.ok,'Dev observer could not visit casualty');
              check(JSON.stringify(target)===before,'Inspection changed the casualty');
              check(nativeShipSystems.resolve(s,probe.id,s.system)?.entity===target,'Casualty missing from flight targeting');
              nativeCivilianTraffic.select(probe.id);
              return {population:ships.length,medical:nativeCivilianPopulation.medicalTotal,stranded:saved.ships.length,badlands:storms.ships.length,reasons,laneCounts:counts,emptyLanes:nativeTravelCorridors.lanes().length-Object.keys(counts).length,probe:probe.id,positionContinuous:true};
            }''')
            page.wait_for_timeout(1000);page.screenshot(path=str(OUT/'01-stranded-in-flight.png'))
            page.evaluate('''()=>{nativeNpcDev.showMap();if(!nativeGalaxyOverview.select(__stranded.interstellarBrowserProof.id))throw Error('Casualty missing from map');}''')
            page.wait_for_timeout(250)
            assert 'Repair blocked' in page.locator('#dev-galaxy-ships').inner_text()
            assert 'repair deuranium exhausted' in page.locator('#dev-galaxy-ships').inner_text()
            assert 'Between Earth and Orion' in page.locator('#dev-galaxy-ships').inner_text()
            page.screenshot(path=str(OUT/'02-distress-inspection.png'))
            proof=page.evaluate('''()=>{
              const s=__stranded,id=s.interstellarBrowserProof.id,e=nativeNpcLives.find(s,id),position=nativeNpcLives.galaxyPosition(s,e);
              nativeGalaxyOverview.setActive(false,s);document.querySelector('#dev-galaxy-return').click();
              window.nativeSimulation={...nativeSimulation,blocked:()=>false};
              try{for(let i=0;i<8&&!s.shipRepairs.calls.some(c=>c.target.id===id);i++){nativeSimulation.advance(s,.25);nativeSimulationFrame.begin(s);try{nativeCivilianTraffic.advance(s,.25);}finally{nativeSimulationFrame.end(s);}}}
              finally{window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();}
              const call=s.shipRepairs.calls.find(c=>c.target.id===id);if(!call||!['claimed','servicing'].includes(call.status))throw Error('Medical crew did not claim the real distress call');
              if(Math.hypot(nativeNpcLives.galaxyPosition(s,e).x-position.x,nativeNpcLives.galaxyPosition(s,e).y-position.y)>1e-6)throw Error('Disabled ship moved during promotion');
              s.interstellarBrowserProof.snapshot=JSON.stringify(s.shipRepairs.interstellarDistress);
              s.interstellarBrowserProof.savedTarget=JSON.stringify(e);
              const save=nativeSaveStorage.write(s);if(!save.ok)throw Error(save.error);
              return {id,claim:call.claim,status:call.status};
            }''')
            page.evaluate('''()=>{
              const s=__stranded,id=s.shipRepairs.interstellarDistress.badlands.ships[0].id,e=nativeNpcLives.find(s,id);
              if(!nativeNpcDev.visit(id).ok)throw Error('Cannot inspect Badlands casualty');nativeCivilianTraffic.select(id);
              if(!nativeShipSystems.resolve(s,id,73))throw Error('Badlands casualty is not targetable');
              s.interstellarBrowserProof.badlandsTarget={id,data:JSON.stringify(e)};
              const save=nativeSaveStorage.write(s);if(!save.ok)throw Error(save.error);
            }''')
            page.wait_for_timeout(1500);page.screenshot(path=str(OUT/'03-badlands-stranded.png'))
            page.evaluate('''()=>{nativeNpcDev.showMap();nativeGalaxyOverview.select(__stranded.interstellarBrowserProof.badlandsTarget.id);}''')
            assert 'Badlands plasma storms' in page.locator('#dev-galaxy-ships').inner_text()
            page.screenshot(path=str(OUT/'04-badlands-inspection.png'))
            page.reload();ready(page)
            page.evaluate('''()=>{window.nativeSimulation={...nativeSimulation,blocked:()=>true};document.querySelector('[data-menu="continue-dev"]').click();}''')
            page.wait_for_function('()=>!!nativeNpcDev.getState()?.interstellarBrowserProof')
            page.evaluate('''()=>{
              const s=nativeNpcDev.getState(),proof=s.interstellarBrowserProof;
              const old=JSON.parse(proof.snapshot),current=s.shipRepairs.interstellarDistress;
              if(JSON.stringify(current.ships)!==JSON.stringify(old.ships)||JSON.stringify(current.points)!==JSON.stringify(old.points)||JSON.stringify(current.badlands.points)!==JSON.stringify(old.badlands.points))throw Error('Continue changed existing encounter identities or geography');
              for(const row of old.badlands.ships)if(!current.badlands.ships.some(now=>JSON.stringify(now)===JSON.stringify(row)))throw Error('Continue replaced an existing Badlands casualty');
              if(JSON.stringify(nativeNpcLives.find(s,proof.id))!==proof.savedTarget)throw Error('Continue changed the disabled ship');
              if(JSON.stringify(nativeNpcLives.find(s,proof.badlandsTarget.id))!==proof.badlandsTarget.data)throw Error('Continue relocated or changed the Badlands casualty');
              if(s.civilianTraffic.ships.length!==nativeCivilianPopulation.total)throw Error('Continue duplicated crews');
              const ids=current.ships.concat(current.badlands.ships).map(row=>row.id);if(new Set(ids).size!==ids.length)throw Error('Continue duplicated casualty identities');
              nativeInterstellarDistress.initialize(s);
              if(current.badlands.ships.some(row=>!ids.includes(row.id)))throw Error('Repeated initialization duplicated casualties');
            }''')
            # Loading a pre-feature normal save also persists its migration,
            # without relying on a manual Save click or a Dev-only write.
            legacy['devMode']=False
            normal=page.evaluate('''old=>{
              const original=nativeInterstellarDistress.initialize;window.nativeInterstellarDistress={...nativeInterstellarDistress,initialize(s,budget){window.__normalStranded=s;return original(s,budget);}};
              const initial=nativeSaveStorage.write(old);if(!initial.ok)throw Error(initial.error);
              resumeNativeGame('normal');
              const s=__normalStranded,saved=nativeSaveStorage.read('normal');
              if(s.devMode||s.shipRepairs.interstellarDistress.ships.length<70)throw Error('Normal mode did not receive encounters');
              if(JSON.stringify(saved.shipRepairs.interstellarDistress)!==JSON.stringify(s.shipRepairs.interstellarDistress))throw Error('Normal migration was not saved by Continue');
              return {stranded:s.shipRepairs.interstellarDistress.ships.length,automaticVerifiedSave:true};
            }''',legacy)
            report.update(result,medicalResponse=proof,continueRetainsCasualties=True,inspectionExplainsShortage=True,flightTargetable=True,errors=errors,failedRequests=failed)
            report['normalSaveMigration']=normal
            v1['devMode']=False
            report['existingLayoutBadlandsMigration']=page.evaluate('''old=>{
              const base=JSON.stringify(old.shipRepairs.interstellarDistress.ships),initialWrite=nativeSaveStorage.write(old);if(!initialWrite.ok)throw Error(initialWrite.error);
              resumeNativeGame('normal');const s=__normalStranded,saved=nativeSaveStorage.read('normal');
              if(JSON.stringify(s.shipRepairs.interstellarDistress.ships)!==base)throw Error('Badlands migration changed existing encounters');
              const pack=s.shipRepairs.interstellarDistress.badlands;if(pack.points.length!==nativeInterstellarDistress.badlandsLimit||pack.ships.length<30)throw Error('Old encounter layout did not receive Badlands casualties');
              if(JSON.stringify(saved.shipRepairs.interstellarDistress)!==JSON.stringify(s.shipRepairs.interstellarDistress))throw Error('Badlands extension was not saved automatically');
              const initial=pack.ships.length,beforeDeliveries=s.civilianTraffic.ships.reduce((n,e)=>n+(e.deliveries||0),0),start=nativeSimulation.seconds(s);
              window.nativeSimulation={...nativeSimulation,blocked:()=>false};
              try{for(let i=0;i<1200&&pack.ships.length<nativeInterstellarDistress.badlandsLimit;i++){nativeSimulation.advance(s,.5);nativeSimulationFrame.begin(s);try{nativeSolEconomy.advance(s,.5);nativeCivilianTraffic.advance(s,.5);nativeCombatShots.advance(s,.5);nativeShipEffects.advance(s,.5);}finally{nativeSimulationFrame.end(s);}}}
              finally{window.nativeSimulation={...nativeSimulation,blocked:()=>true};nativeSimulationHost.checkpoint();}
              if(pack.ships.length!==nativeInterstellarDistress.badlandsLimit)throw Error('Completed jobs did not fill the pending Badlands layout: '+JSON.stringify({initial,final:pack.ships.length,seconds:nativeSimulation.seconds(s)-start}));
              const write=nativeSaveStorage.write(s);if(!write.ok)throw Error(write.error);
              return {initialBadlands:initial,badlands:nativeInterstellarDistress.badlandsLimit,filledAfterSeconds:nativeSimulation.seconds(s)-start,deliveriesCompleted:s.civilianTraffic.ships.reduce((n,e)=>n+(e.deliveries||0),0)-beforeDeliveries,previousEncountersRetained:true,automaticVerifiedSave:true};
            }''',v1)
            assert not errors and not failed,(errors,failed)
            report['passed']=True;browser.close()
    except Exception:
        report.update(passed=False,errors=errors,failedRequests=failed)
        raise
    finally:
        (OUT/'browser-checks.json').write_text(json.dumps(report,indent=2),encoding='utf-8');server.shutdown()
    print(json.dumps(report))

if __name__=='__main__':main()
