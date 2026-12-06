"""Commission real fleet vessels through the construction owner for browser regressions."""

def commission_fleet(page):
 page.evaluate('''()=>{
  const s=__gearState;window.__fleetInventoryState=s;window.__fleetBefore=JSON.stringify(s.shipEquipment);
  const pose=Object.fromEntries(['x','y','localBody','localBodySystem','landed','phase','shipyardDock'].map(k=>[k,s[k]]));
  nativeShipyardServices.close();delete s.shipyardDock;s.landed=false;s.phase='flight';s.latinum=10000000;
  for(const key of Object.keys(s.minerals))s.minerals[key]=1000;s.dilithium=1000;
  const yard=nativeShipConstruction.position(s),earth=nativeSystemCatalog.bodies(1).find(b=>b.id===3);Object.assign(s,{localBody:3,localBodySystem:1,x:yard.x-earth.x,y:yard.y-earth.y});
  for(let i=0;i<12;i++){const r=nativeShipConstruction.order(s,{shipType:7,name:'USS Fleet '+(i+1)},()=>nativeSaveStorage.write(s));if(!r.ok)throw Error(r.error);}
  const duration=s.shipConstruction.orders.at(-1).finishAt-nativeSimulation.seconds(s)+.1;nativeSimulation.advance(s,duration);
  const result=nativeShipConstruction.advance(s,duration,()=>nativeSaveStorage.write(s));if(result.commissioned!==12)throw Error('Fleet did not commission');
  Object.assign(s,pose);const p=nativeShipDefinitions.describe(s,s);
  for(const [i,h]of nativeShipConstruction.fleet(s).entries()){Object.assign(h,{system:1,x:p.x+100+i*25,y:p.y+120,phase:'holding',cargo:null});delete h.task;delete h.localLeg;delete h.journey;delete h.navigationRequest;nativeShipMotion.stop(h);nativeNpcLives.refreshLocation(s,h);}
  const h=nativeShipConstruction.fleet(s)[0];window.__fleetSubject=h.id;
  h.cargo={good:5,tons:3};h.repairDeuranium=4;
  for(let i=0;i<18;i++)nativeShipEquipment.grant(s,i%2?1002:1003,{holder:h});
  const bank=nativeShipEquipment.ensure(s,h);bank.instances[bank.slots.weapon[0]].readyAt=111;
  window.__fleetWeapon=bank.slots.weapon[0];window.__fleetPlayer=JSON.stringify(s.shipEquipment);
  document.querySelector('#inventoryBtn').click();if(!nativeShipInventory.active)throw Error('Inventory cannot open while docked');
 }''')
