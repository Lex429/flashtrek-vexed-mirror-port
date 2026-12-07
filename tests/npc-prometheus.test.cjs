const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs'),plain=v=>JSON.parse(JSON.stringify(v));
async function setup(saved){
 const f=await fixture({full:false,economic:false,traffic:true,saved}),{state:s,window:w}=f;
 for(const name of ['ship-scale-settings','prometheus-artwork','prometheus-definitions','prometheus-loadouts','prometheus-tactics','prometheus-effects','prometheus-mvam','npc-prometheus'])vm.runInContext(fs.readFileSync(`${__dirname}/../html-games/broken-mirror-port/${name}.js`,'utf8'),f.context,{filename:name+'.js'});
 if(!saved){
  Object.assign(s,{system:2,x:3000,y:-3000,localPrestige:{1:100,2:100}});
  const ship=f.ship;Object.assign(ship,{shipType:37,name:'USS Tactical Test',system:2,x:3000,y:-3250,heading:-Math.PI/2,hull:400,shields:500,phase:'holding',ownerGovernmentId:1,npcRole:'faction',role:'patrol',vitalsVersion:2});
  for(const key of ['task','localLeg','journey','shipEquipment','weaponLoadout','nextActionAt'])delete ship[key];
  w.nativeShipEquipment.ensure(s,ship);w.nativeWeaponLoadout.refit(s,[1,10,10],{holder:ship});
  w.nativeNpcLives.invalidateMembership(s);w.nativeShipSystems.invalidateShips(s);
 }
 const enemy={id:'mvam:enemy',shipType:35,system:2,x:3000,y:-3650,heading:Math.PI/2,hull:10000,shields:0,phase:'flight',vx:0,vy:0};
 w.nativeShipSystems.register('mvam-enemy',{collect:(state,system)=>system===2&&enemy.hull>0?[w.nativeShipDefinitions.describe(state,enemy,{category:'mvam-enemy'})]:[],hit:(state,d,n,impact)=>w.nativeShipDamage.apply(d,n,impact)});
 f.enemy=enemy;f.steps=n=>{for(let i=0;i<n;i++)f.step();};
 f.engage=async(ship=f.ship)=>{w.nativeCivilianTraffic.hit(s,ship.id,1,{source:'ai',sourceId:enemy.id,sourceGovernmentId:2});f.step();await new Promise(resolve=>setImmediate(resolve));};
 return f;
}
test('an NPC Prometheus automatically separates in real combat, flanks and fires its actual section weapons without adding crews',async()=>{
 const f=await setup(),{state:s,window:w,ship,enemy}=f,count=s.civilianTraffic.ships.length,ids=Object.keys(ship.shipEquipment.instances).sort();
 await f.engage();ship.retaliationUntil=600;f.steps(4800);
 assert.equal(ship.prometheus.mode,'deployed');assert.equal(ship.prometheus.sections.length,2);assert.equal(s.civilianTraffic.ships.length,count);
 assert.ok(ship.prometheus.sections.every(e=>e.shots>0),JSON.stringify(ship.prometheus.sections.map(e=>({shots:e.shots,pose:[e.x,e.y,e.heading],mode:e.prometheusCombat,status:w.nativeCombatShots.firingStatus(s,w.nativeShipDefinitions.describe(s,e,{category:'prometheus'}),w.nativeShipDefinitions.describe(s,enemy,{category:'mvam-enemy'}),{holder:e})}))));
 assert.ok(enemy.hull<10000);assert.deepEqual(Object.keys(ship.shipEquipment.instances).sort(),ids);
 const fits=[ship,...ship.prometheus.sections].flatMap(e=>w.nativeWeaponLoadout.equipped(s,e));assert.equal(new Set(fits.map(v=>v.instance)).size,fits.length);
 assert.ok(ship.prometheus.sections.every(e=>e.carrier.id===ship.id&&e.carrier.category==='civilian'));
});
test('a remotely assigned Prometheus separates and fires real section weapons without requiring visible artwork',async()=>{
 const f=await setup(),{state:s,window:w,ship,enemy}=f;
 vm.runInContext(fs.readFileSync(`${__dirname}/../html-games/broken-mirror-port/fleet-missions.js`,'utf8'),f.context);
 s.system=1;s.landed=true;ship.playerOwned=true;
 assert.ok(w.nativeFleetMissions.assign(s,[ship.id],'protect',2,()=>({ok:true})).ok);
 await f.engage();ship.retaliationUntil=600;f.steps(4800);
 assert.equal(ship.prometheus.mode,'deployed');assert.ok(ship.prometheus.sections.every(e=>e.shots>0),JSON.stringify({enemy:enemy.hull,carrier:[ship.x,ship.y,ship.retaliationTargetId],parts:ship.prometheus.sections.map(e=>({id:e.id,shots:e.shots,pose:[e.x,e.y],weapons:w.nativeWeaponLoadout.equipped(s,e).map(v=>v.weapon.id),status:w.nativeCombatShots.firingStatus(s,w.nativeShipDefinitions.describe(s,e,{category:'prometheus'}),w.nativeShipDefinitions.describe(s,enemy,{category:'mvam-enemy'}),{holder:e})}))}));assert.ok(enemy.hull<10000);assert.equal(s.system,1);
});

test('independent NPC groups have stable identities and cannot hit their own sections, including after join',async()=>{
 const f=await setup(),{state:s,window:w,ship}=f,other={...plain(ship),id:9002,name:'USS Other',x:3450};s.civilianTraffic.ships.push(other);w.nativeNpcLives.invalidateMembership(s);
 await f.engage();await f.engage(other);f.steps(600);
 const a=ship.prometheus.sections[0],b=other.prometheus.sections[0],d=e=>w.nativeShipDefinitions.describe(s,e,{category:e.prometheusSection?'prometheus':'civilian'});
 assert.notEqual(a.id,b.id);assert.equal(w.nativeWeaponRules.sameOwner(d(a),d(ship)),true);assert.equal(w.nativeWeaponRules.sameOwner(d(a),d(b)),false);
 assert.equal(w.nativePrometheus.isSource(a.id),false);assert.equal(w.nativeFactionDefence.sourceId({source:'ai',sourceId:a.id}),ship.id);
 const shots=Object.values(ship.shipEquipment.instances).map(v=>v.readyAt),result=w.nativeCombatShots.fireFor({state:s,shooter:d(a),target:d(ship),holder:a});assert.equal(result.ok,false);assert.deepEqual(Object.values(ship.shipEquipment.instances).map(v=>v.readyAt),shots);
 assert.equal(w.nativeWeaponRules.sameOwner({id:a.id},{id:ship.id}),true,'Saved in-flight shots retain the owner without a live section');
 ship.playerOwned=true;
 // Construction uses the same finished hull catalog as the live entry point.
 for(const file of ['federation-ships.js','ship-construction.js'])vm.runInContext(fs.readFileSync(`${__dirname}/../html-games/broken-mirror-port/${file}`,'utf8'),f.context);
 assert.match(w.nativeShipConstruction.takeCommand(s,ship.id,()=>({ok:true})).error,/rejoin/);
});
test('NPC sections recall after combat, pause exactly, survive Continue and retain cargo and owned equipment',async()=>{
 const f=await setup(),{state:s,window:w,ship}=f;ship.cargo={good:0,tons:7,toSystem:1,toPort:3};ship.credits=1234;
 await f.engage();f.steps(700);const ids=Object.keys(ship.shipEquipment.instances).sort();
 f.enemy.hull=0;w.nativeShipSystems.invalidateShips(s);f.steps(15);assert.equal(ship.prometheus.mode,'recalling');
 const before=JSON.stringify(s);w.nativePause.active=true;f.steps(30);assert.equal(JSON.stringify(s),before);w.nativePause.active=false;
 const next=await setup(plain(s));next.enemy.hull=0;next.window.nativeShipSystems.invalidateShips(next.state);for(let i=0;i<3600&&next.ship.prometheus.mode!=='joined';i++)next.step();
 assert.equal(next.ship.prometheus.mode,'joined',JSON.stringify({carrier:next.ship,population:next.state.civilianTraffic.ships.length}));assert.equal(next.ship.cargo.tons,7);assert.equal(next.ship.credits,1234);assert.deepEqual(Object.keys(next.ship.shipEquipment.instances).sort(),ids);
});
test('destroying an NPC lead transfers control to a surviving section without destroying its cargo or issuing replacement weapons',async()=>{
 const f=await setup(),{state:s,window:w,ship}=f;ship.cargo={good:0,tons:7};await f.engage();f.steps(700);
 const next=ship.prometheus.sections[0],ids=Object.keys(ship.shipEquipment.instances).sort(),hp=next.hull;ship.shields=0;
 const result=w.nativeCivilianTraffic.hit(s,ship.id,ship.hull+1,{source:'environment',kind:'beam'});
 assert.equal(result.sectionDestroyed,true);assert.equal(result.destroyed,false);assert.equal(ship.hull,hp);assert.equal(w.nativePrometheus.typeFor(ship),next.shipType);assert.equal(ship.cargo.tons,7);
 assert.deepEqual(Object.keys(ship.shipEquipment.instances).sort(),ids);assert.equal(ship.prometheus.sections.filter(e=>e.hull<=0).length,1);
 f.enemy.hull=0;w.nativeShipSystems.invalidateShips(s);for(let i=0;i<3600&&ship.prometheus.mode!=='joined';i++)f.step();assert.equal(ship.prometheus.mode,'joined');assert.equal(ship.prometheus.lost,1);assert.ok(ship.prometheus.assembly);
});
test('an NPC retains its funded delivery and escrow through assault, recall and real delivery without a duplicate payment',async()=>{
 const f=await setup(),{state:s,window:w,ship,lives}=f,source=lives.market(s,2),destination=lives.market(s,1,3);
 source.stock[5]=20;destination.stock[5]=0;destination.target[5]=20;destination.credits=10000;
 const result=lives.startDelivery(s,ship.id,{fromSystem:2,toSystem:1,toPort:3,good:5,tons:4});assert.equal(result.ok,true,result.error);
 const job=ship.task.id,funds=destination.fundsReserved,stock=source.reserved[5],money=Object.values(lives.initialize(s).markets).reduce((n,m)=>n+m.credits,0)+ship.credits;
 await f.engage();f.steps(500);assert.equal(ship.prometheus.mode,'deployed');assert.equal(ship.task.id,job);assert.equal(destination.fundsReserved,funds);assert.equal(source.reserved[5],stock);
 f.enemy.hull=0;w.nativeShipSystems.invalidateShips(s);for(let i=0;i<3600&&ship.prometheus.mode!=='joined';i++)f.step();assert.equal(ship.prometheus.mode,'joined');assert.equal(ship.task.id,job);
 for(let i=0;i<2400&&ship.deliveries<1;i++)f.step(.25);
 assert.equal(ship.deliveries,1);assert.equal(ship.task.id,job);assert.equal(destination.stock[5],4);assert.equal(destination.fundsReserved,0);assert.equal(source.reserved[5],0);
 assert.equal(Object.values(lives.initialize(s).markets).reduce((n,m)=>n+m.credits,0)+ship.credits,money);
 const paid=ship.credits;f.steps(60);assert.equal(ship.credits,paid);assert.equal(ship.deliveries,1);
});
test('player MVAM can lock and attack NPC sections, while transition contact immunity stays inside each owner',async()=>{
 const f=await setup(),{state:s,window:w,ship}=f;await f.engage();f.steps(600);const enemy=ship.prometheus.sections[0];
 w.nativeShipEquipment.changeHull(s,37);w.nativeWeaponLoadout.refit(s,[1,10,10]);
 Object.assign(s,{x:4300,y:-3000,previousX:4300,previousY:-3000});w.nativeShipSystems.invalidateShips(s);
 f.context.document.querySelector=()=>null;w.nativePrometheus.attach({getTarget:()=>w.nativeShipSystems.resolve(s,enemy.id,2)});assert.equal(w.nativePrometheus.activate(s).ok,true);
 const primary=w.nativeShipDefinitions.describe(s),opponent=w.nativeShipSystems.resolve(s,enemy.id,2);assert.equal(w.nativePrometheus.ignoreContact(s,primary,opponent),false);
 for(let i=0;i<660;i++){f.step();w.nativePrometheus.advance(s,1/60);}
 assert.equal(s.prometheus.mode,'deployed');assert.equal(s.prometheus.attackTargetId,enemy.id);assert.ok(s.prometheus.sections.every(e=>e.prometheusCombat.targetId===enemy.id));
 const hp=enemy.hull,shield=enemy.shields;w.nativeCivilianTraffic.hit(s,enemy.id,1,{source:'player',sourceId:'player',kind:'beam'});
 assert.ok(enemy.hull<hp||enemy.shields<shield);assert.equal(ship.retaliationTargetId,'player');
});
test('military NPC sections retain the real critical player target instead of recalling before the battle ends',async()=>{
 const f=await setup(),{state:s,window:w,ship}=f;await f.engage();Object.assign(s,{hull:1,shields:0,phase:'disabled'});w.nativeShipSystems.refreshShip(s,s,'player');
 w.nativeCivilianTraffic.hit(s,ship.id,.01,{source:'player',sourceId:'player'});f.steps(660);
 assert.equal(ship.prometheus.mode,'deployed');assert.equal(ship.prometheus.attackTargetId,'player');assert.ok(ship.prometheus.sections.every(e=>e.prometheusCombat?.targetId==='player'));
});
