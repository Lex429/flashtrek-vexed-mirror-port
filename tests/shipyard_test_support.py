"""Place an existing browser fixture at an actual service berth for transaction tests.

Physical approach and undocking are covered by browser-shipyard.py.
"""


def dock_equipment_fixture(page, state_name):
    page.evaluate('''name=>{
      const s=window[name];nativePlanetEncounter.close(false);nativeSystemHub.close(false);nativeShipInventory.close();
      if(!nativeMarsShipyard.definitionFor(s))Object.assign(s,{system:1,localBody:5,localBodySystem:1});
      nativeSystemCatalog.initialize(s);s.localCruise=null;s.arrivalApproach=null;
      const p=nativeShipyardServices.plan(s),yard=nativeMarsShipyard.definitionFor(s);
      Object.assign(s,{x:p.x,y:p.y,angle:p.heading,phase:'docked',landed:true,speed:0,vx:0,vy:0});
      s.shipyardDock={version:1,station:yard.id,system:s.system,phase:'docked',plan:p,startedAt:nativeSimulation.seconds(s)};
      nativeShipyardServices.restore();
    }''', state_name)
    page.wait_for_function('()=>nativeShipyardServices.docked&&nativeShipyardServices.active')


def leave_equipment_fixture(page, state_name):
    page.evaluate('''name=>{
      nativeShipyardServices.close();const s=window[name];delete s.shipyardDock;s.landed=false;s.phase='flight';
      document.querySelector('#shipyard-services').replaceChildren();
      nativeShipSystems.invalidate(s);
    }''', state_name)


def buy_thruster_upgrade(page):
    page.locator('#shipyard-services [data-yard-tab="upgrades"]').click()
    mode = page.locator('#shipyard-services [data-tech-mode="list"]')
    if mode.count():
        mode.click()
    card = page.locator('#shipyard-services .mars-shop-buy[data-kind="thrusters"]')
    if card.count():
        card.click()
    else:
        page.locator('#shipyard-services [data-yard-action="upgrade-thrusters"]').click()
