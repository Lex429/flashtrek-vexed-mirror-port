const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=v=>JSON.parse(JSON.stringify(v)),save=()=>({ok:true});
async function setup(options={}){
 const f=await fixture({full:false,economic:false,regional:true,...options}),w=f.window,s=f.state,h=f.ship;
 for(const file of ['fleet-transfers.js','ship-hail-dialogue.js','captain-perspectives.js','captain-social.js','captain-conversation.js','ship-comms.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port',file),'utf8'),f.context);
 Object.assign(s,{shipName:'Wayfarer',system:1,x:90000,y:90000,hull:50,phase:'flight',landed:false,latinum:10000,deuranium:0,minerals:{trellium:10},solFreightHold:{5:6},localContracts:[]});
 Object.assign(h,{system:1,x:90100,y:90000,hull:100,phase:'holding',credits:5000,cargo:{good:5,tons:8},oreHold:0});
 for(const key of ['localLeg','journey','task','retaliationTargetId','retaliationId','factionResponse'])delete h[key];
 w.nativeNpcLives.refreshLocation(s,h);w.nativeShipSystems.refreshShip(s,h,'civilian');
 w.nativeShipEquipment.ensure(s);w.nativeShipEquipment.ensure(s,h);
 const api=w.nativeShipComms,ref=api.reference(w.nativeShipSystems.resolve(s,h.id,s.system));
 assert.ok(ref);assert.equal(api.status(s,ref).ok,true);
 return {...f,api,ref,h,w,s};
}
function demandFixture(f,{armed=false,damage=.7,seed=0}={}){
 const {s,h,w,ref}=f,bank=w.nativeShipEquipment.ensure(s,h),max=w.nativeShipDefinitions.forEntity(s,h).hull;
 h.hull=max*(1-damage);h.shields=0;h.crewTraits={version:1,caution:.95,aggression:armed?.95:.05};
 if(!armed)for(const id of bank.slots.weapon.filter(Boolean)){const index=bank.slots.weapon.indexOf(id);w.nativeShipEquipment.move(s,{holder:h,category:'weapon',fromType:'slot',fromIndex:index,toType:'locker',toIndex:bank.locker.length});}
 s.shipCommunications={version:1,contacts:{[`${ref.category}:${ref.id}:${ref.generation}`]:{threatSeed:seed}},history:[]};
 w.nativeShipSystems.refreshShip(s,h,'civilian');
 return f;
}
test('hails, greetings, actual work and consent persist; threats refuse trading without erasing hostile orders',async()=>{
 const {api,ref,s,h,w}=await setup();assert.ok(api.opening(s,ref).text);
 assert.equal(api.quote(s,ref,{key:'freight:hold'}).ok,false);
 assert.equal(api.respond(s,ref,'greet',save).ok,true);
 assert.equal(api.status(s,ref).contact.greeted,true);
 assert.match(api.respond(s,ref,'work',save).text,/8 t/);
 assert.equal(api.respond(s,ref,'trade',save).trade,true);
 assert.equal(api.quote(s,ref,{key:'freight:hold'}).ok,true);
 assert.equal(api.respond(s,ref,'threaten',save).ok,true);
 assert.equal(api.respond(s,ref,'trade',save).refused,true);
 assert.match(api.quote(s,ref,{key:'freight:hold'}).error,/threat/);
 w.nativeSimulation.advance(s,121);assert.equal(api.respond(s,ref,'trade',save).trade,true);
 h.retaliationTargetId='player';h.retaliationUntil=w.nativeSimulation.seconds(s)+60;
 api.respond(s,ref,'greet',save);assert.equal(h.retaliationTargetId,'player');assert.equal(api.respond(s,ref,'trade',save).refused,true);
 assert.ok(s.shipCommunications.history.length>=6);
});
test('buy and sell move actual stock and conserve both balances with a spread',async()=>{
 const {api,ref,s,h,w}=await setup();api.respond(s,ref,'trade',save);
 const initial=s.latinum+h.credits,offer=api.quote(s,ref,{key:'freight:hold',quantity:3});assert.equal(offer.ok,true);
 const result=w.nativeNpcLives.tradeWithPlayer(s,ref,{key:'freight:hold',quantity:3},save);
 assert.equal(result.ok,true);assert.equal(h.cargo.tons,5);assert.equal(s.solFreightHold[5],9);assert.equal(s.latinum+h.credits,initial);
 assert.equal(s.latinum,10000-offer.total);
 const back=w.nativeNpcLives.tradeWithPlayer(s,ref,{direction:'sell',key:'freight:5',quantity:2},save);
 assert.equal(back.ok,true);assert.equal(s.solFreightHold[5],7);assert.equal(h.fleetStores.stacks['freight:5'],2);assert.equal(h.cargo.tons,5);
 assert.equal(s.latinum+h.credits,initial);assert.ok(back.total<offer.total/3*2);
 const bought=w.nativeNpcLives.tradeWithPlayer(s,ref,{key:'freight:5',quantity:2},save);assert.equal(bought.ok,true);assert.equal(h.fleetStores.stacks['freight:5'],undefined);assert.equal(s.solFreightHold[5],9);
});
test('spare equipment retains identity, wear, upgrades and readiness while fitted equipment stays protected',async()=>{
 const {api,ref,s,h,w}=await setup();api.respond(s,ref,'trade',save);
 const item=w.nativeShipEquipment.grant(s,'standard-engine',{holder:h}).instance;Object.assign(item,{condition:31,readyAt:123.75,upgrades:{level:2}});
 const result=w.nativeNpcLives.tradeWithPlayer(s,ref,{key:'equipment:'+item.id},save);assert.equal(result.ok,true);
 assert.equal(s.shipEquipment.instances[result.destinationKey.slice(10)],item);assert.equal(item.condition,31);assert.equal(item.readyAt,123.75);assert.equal(item.upgrades.level,2);
 const fitted=api.rows(s,ref).find(r=>r.fitted);assert.ok(fitted);assert.equal(w.nativeNpcLives.tradeWithPlayer(s,ref,{key:fitted.key},save).ok,false);
});
test('active cargo, repair supplies, player contracts and job purchasing funds remain committed',async()=>{
 const {api,ref,s,h,w}=await setup();api.respond(s,ref,'trade',save);
 h.task={id:'retained-job',status:'active',kind:'freight',requirements:{credits:4900}};h.repairDeuranium=3;
 s.civilianTraffic.life.reservations[h.task.id]={tons:8,credits:100};
 s.localContracts=[{id:'player-job',good:5,tons:3}];const commitments=copy({task:h.task,reservations:s.civilianTraffic.life.reservations,contract:s.localContracts});
 for(const key of ['freight:hold','supply:deuranium'])assert.equal(w.nativeNpcLives.tradeWithPlayer(s,ref,{key},save).ok,false);
 assert.equal(w.nativeNpcLives.tradeWithPlayer(s,ref,{direction:'sell',key:'contract:player-job'},save).ok,false);
 const sold=w.nativeNpcLives.tradeWithPlayer(s,ref,{direction:'sell',key:'mineral:trellium',quantity:1},save);assert.equal(sold.ok,true);
 assert.deepEqual(copy({task:h.task,reservations:s.civilianTraffic.life.reservations,contract:s.localContracts}),commitments);assert.equal(h.cargo.tons,8);
 h.cargo=null;assert.ok(api.funds(h)<100);assert.equal(w.nativeNpcLives.tradeWithPlayer(s,ref,{direction:'sell',key:'mineral:trellium',quantity:9},save).ok,false);
});
test('out of range, changed generation, missing stock, insufficient funds and full holds never transfer',async()=>{
 const {api,ref,s,h,w}=await setup();api.respond(s,ref,'trade',save);
 assert.equal(w.nativeNpcLives.tradeWithPlayer(s,ref,{key:'freight:hold',quantity:9},save).ok,false);
 s.latinum=0;assert.match(api.quote(s,ref,{key:'freight:hold'}).error,/latinum/);s.latinum=10000;
 s.deuranium=w.nativeShipDefinitions.forEntity(s).cargo-w.nativeShipEquipment.cargoUsed(s);assert.match(api.quote(s,ref,{key:'freight:hold'}).error,/hold/);s.deuranium=0;
 h.x=s.x+500;w.nativeShipSystems.refreshShip(s,h,'civilian');assert.match(api.quote(s,ref,{key:'freight:hold'}).error,/350/);
 h.x=s.x+1900;w.nativeShipSystems.refreshShip(s,h,'civilian');assert.equal(api.status(s,ref).ok,false);
 h.x=s.x+100;h.lifeGeneration=(h.lifeGeneration||0)+1;w.nativeShipSystems.refreshShip(s,h,'civilian');assert.equal(api.status(s,ref).ok,false);
});
test('failed verified saves undo money, stacks, layouts, exact equipment and conversation',async()=>{
 const {api,ref,s,h,w}=await setup();
 const none=copy(s);assert.equal(api.respond(s,ref,'greet',()=>({ok:false,error:'Quota exceeded'})).ok,false);assert.deepEqual(copy(s),none);
 api.respond(s,ref,'trade',save);
 const item=w.nativeShipEquipment.grant(s,'standard-engine',{holder:h}).instance;item.condition=28;
 // Normalize presentation before taking the transaction snapshot.
 for(const holder of [s,h])w.nativeShipEquipment.inventoryLayout(s,holder);
 for(const options of [{key:'freight:hold',quantity:2},{direction:'sell',key:'mineral:trellium',quantity:2},{key:'equipment:'+item.id}]){
  const before=copy(s),failed=w.nativeNpcLives.tradeWithPlayer(s,ref,options,()=>({ok:false,error:'Disk full'}));
  assert.equal(failed.ok,false);assert.match(failed.error,/Disk full/);assert.deepEqual(copy(s),before);assert.equal(h.shipEquipment.instances[item.id],item);
 }
});
test('communications pause the shared saved clock',async()=>{
 const {w,s}=await setup();const before=w.nativeSimulation.seconds(s);w.nativeShipCommsView={active:true};w.nativeSimulation.advance(s,5);assert.equal(w.nativeSimulation.seconds(s),before);w.nativeShipCommsView.active=false;w.nativeSimulation.advance(s,5);assert.equal(w.nativeSimulation.seconds(s),before+5);
});
test('company tugs trade their real spare stock and reserve room for assigned freight',async()=>{
 const {api,s,w}=await setup(),tug=s.solEconomy.freighters[0],capacity=w.nativeShipDefinitions.forEntity(s,tug,{category:'tug'}).cargo;
 Object.assign(tug,{x:s.x+100,y:s.y,phase:'waiting',hull:100,credits:5000,tons:0,repairDeuranium:0,assignment:{from:3,to:5,good:0,tons:capacity-2},fleetStores:{version:1,stacks:{'freight:5':1}}});
 delete tug.lifeLeg;w.nativeShipSystems.refreshShip(s,tug,'tug');
 const ref=api.reference(w.nativeShipSystems.resolve(s,'tug:'+tug.id,1));assert.ok(ref);assert.equal(api.respond(s,ref,'trade',save).trade,true);
 const offer=api.quote(s,ref,{direction:'sell',key:'mineral:trellium',quantity:2});assert.equal(offer.ok,false);assert.equal(offer.free,1);
 const original=copy(tug.assignment),total=s.latinum+tug.credits;
 assert.equal(w.nativeNpcLives.tradeWithPlayer(s,ref,{direction:'sell',key:'mineral:trellium',quantity:1},save).ok,true);
 assert.deepEqual(copy(tug.assignment),original);assert.equal(tug.fleetStores.stacks['mineral:trellium'],1);assert.equal(s.latinum+tug.credits,total);
 assert.equal(w.nativeNpcLives.tradeWithPlayer(s,ref,{key:'freight:5'},save).ok,true);assert.equal(tug.fleetStores.stacks['freight:5'],undefined);
});
test('a company tug loading after reload leaves its purchased personal goods aboard within capacity',async()=>{
 const {s,w}=await setup(),t=s.solEconomy.freighters[0],cap=w.nativeShipDefinitions.forEntity(s,t,{category:'tug'}).cargo;
 Object.assign(t,{port:5,from:5,to:3,phase:'loading',dwell:0,lifeEventAt:w.nativeSimulation.seconds(s),lifeLeg:null,tons:0,repairDeuranium:0,
  handlingTons:cap,assignment:{from:5,to:3,good:8,tons:cap},fleetStores:{version:1,stacks:{'mineral:trellium':cap-15}}});
 s.solEconomy.ports[5][8]=1000;s.solEconomy.ports[3][8]=0;
 const f=await fixture({saved:copy(s),economic:false,regional:true}),live=f.state.solEconomy.freighters.find(h=>h.id===t.id);
 f.window.nativeSolEconomy.advance(f.state,.1);
 assert.match(live.captainJournal.entries[0].line,new RegExp('took on '+live.tons+' t of .+ at Mars'));
 assert.ok(live.tons>0);assert.ok(live.tons<=15);assert.equal(live.fleetStores.stacks['mineral:trellium'],cap-15);
 assert.ok(f.window.nativeShipEquipment.cargoUsed(f.state,live)<=cap);
});
test('damage and real fitted strength change surrender and attack chances; repeated pressure raises danger',async()=>{
 const f=await setup(),{s,h,w,api,ref}=f;h.crewTraits={version:1,caution:.6,aggression:.6};h.hull=w.nativeShipDefinitions.forEntity(s,h).hull;h.shields=100;
 const healthy=api.threatAssessment(s,ref);h.hull*=.3;h.shields=0;
 const damaged=api.threatAssessment(s,ref);assert.ok(damaged.surrenderChance>healthy.surrenderChance);assert.ok(damaged.attackChance<=healthy.attackChance);
 demandFixture(f);const weak=api.threatAssessment(s,ref);assert.equal(weak.attackChance,0);
 const first=api.respond(s,ref,'threaten',save);assert.equal(first.attack,false);assert.ok(api.offerStatus(s,ref).ok);
 const count=api.status(s,ref).contact.threatCount;assert.equal(count,1);
});
test('a saved offer transfers real cargo and credits for free once, then further demands draw from the remainder',async()=>{
 const f=demandFixture(await setup()),{api,ref,s,h,w}=f,before={cargo:h.cargo.tons,money:s.latinum+h.credits,latinum:s.latinum};
 assert.equal(api.respond(s,ref,'threaten',save).ok,true);const offer=api.offerStatus(s,ref);assert.equal(offer.ok,true);assert.ok(offer.quantity>0);
 const saved=copy(s),reload=await fixture({saved,economic:false,regional:true});
 for(const file of ['fleet-transfers.js','ship-hail-dialogue.js','captain-perspectives.js','captain-social.js','captain-conversation.js','ship-comms.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port',file),'utf8'),reload.context);
 assert.equal(reload.window.nativeShipComms.offerStatus(reload.state,ref).offer.id,offer.offer.id);
 const taken=w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,save);assert.equal(taken.ok,true);assert.equal(s.latinum,before.latinum+offer.credits);assert.equal(s.latinum+h.credits,before.money);
 assert.equal(h.cargo.tons,before.cargo-offer.quantity);assert.equal(s.solFreightHold[5],6+offer.quantity);
 assert.equal(w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,save).ok,false);
 const again=api.respond(s,ref,'threaten',save);assert.equal(again.ok,true);assert.ok(api.status(s,ref).contact.threatCount>1);
 const second=api.offerStatus(s,ref);assert.equal(second.ok,true);assert.notEqual(second.offer.id,offer.offer.id);assert.ok(second.quantity<=h.cargo.tons);
 assert.equal(w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,save).ok,false);
 assert.equal(w.nativeNpcLives.takeCommsOffer(s,ref,second.offer.id,save).ok,true);assert.equal(s.latinum+h.credits,before.money);
 assert.equal(h.cargo.tons+s.solFreightHold[5],before.cargo+6);
});
test('full holds accept credits first, keep offered cargo pending and never pay the same credits twice',async()=>{
 const f=demandFixture(await setup()),{api,ref,s,h,w}=f;api.respond(s,ref,'threaten',save);const offer=api.offerStatus(s,ref),money=s.latinum;
 s.deuranium=w.nativeShipDefinitions.forEntity(s).cargo-w.nativeShipEquipment.cargoUsed(s);
 const partial=w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,save);assert.equal(partial.ok,true);assert.equal(partial.quantity,0);assert.equal(partial.partial,true);assert.equal(s.latinum,money+offer.credits);
 assert.equal(w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,save).ok,false);
 s.deuranium-=offer.quantity;const rest=w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,save);assert.equal(rest.ok,true);assert.equal(rest.credits,0);assert.equal(s.latinum,money+offer.credits);
 assert.equal(api.offerStatus(s,ref).offer,null);
});
test('declined or failed saves do not remove goods, reroll the saved threat or arm an unsaved attack',async()=>{
 const f=demandFixture(await setup()),{api,ref,s,h,w}=f;
 const before=copy(s);assert.equal(api.respond(s,ref,'threaten',()=>({ok:false,error:'Quota'})).ok,false);assert.deepEqual(copy(s),before);
 api.respond(s,ref,'threaten',save);const offer=api.offerStatus(s,ref);for(const holder of [s,h])w.nativeShipEquipment.inventoryLayout(s,holder);
 const pending=copy(s);assert.equal(w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,()=>({ok:false,error:'Disk full'})).ok,false);assert.deepEqual(copy(s),pending);
 const wrong={...ref,generation:ref.generation+1};assert.equal(w.nativeNpcLives.takeCommsOffer(s,wrong,offer.offer.id,save).ok,false);
 h.x+=500;w.nativeShipSystems.refreshShip(s,h,'civilian');assert.equal(w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,save).ok,false);
});
test('surrender of funded freight releases its buyer escrow and cannot earn the old delivery payment',async()=>{
 const f=await setup(),{s,h,w,api,ref}=f;Object.assign(h,{x:250,y:-60,cargo:null,hull:w.nativeShipDefinitions.forEntity(s,h).hull});s.x=0;s.y=0;w.nativeShipSystems.refreshShip(s,h,'civilian');
 assert.equal(w.nativeNpcLives.startDelivery(s,h.id,{fromSystem:1,fromPort:3,toSystem:2,good:5,tons:8}).ok,true);
 for(let i=0;i<3000&&!h.cargo;i++)f.step(1/60);assert.ok(h.cargo);
 Object.assign(h,{system:1,phase:'holding',x:100,y:0});delete h.journey;delete h.localLeg;delete h.warpVisual;s.system=1;s.x=0;s.y=0;w.nativeNpcLives.refreshLocation(s,h);w.nativeShipSystems.refreshShip(s,s,'player');
 demandFixture(f);const job=h.task,market=w.nativeNpcLives.market(s,2),treasury=market.credits;
 assert.ok(s.civilianTraffic.life.reservations[job.id]);const response=api.respond(s,ref,'threaten',save);const offer=api.offerStatus(s,ref);assert.equal(offer.ok,true,JSON.stringify({response,offer}));
 const before=copy(s);assert.equal(w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,()=>({ok:false,error:'Quota'})).ok,false);assert.deepEqual(copy(s),before);
 assert.equal(w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,save).ok,true);assert.equal(job.status,'failed');assert.equal(s.civilianTraffic.life.reservations[job.id],undefined);assert.equal(market.credits,treasury);assert.equal(market.fundsReserved,0);
 assert.ok(s.civilianTraffic.life.economicLedger.seizedByPlayer[5]>0);
});
test('an armed crew can answer with real shared combat after the saved threat, with no damage invented by dialogue',async()=>{
 const f=await setup(),{api,ref,s,h,w}=f;h.hull=w.nativeShipDefinitions.forEntity(s,h).hull;h.shields=100;h.crewTraits={version:1,caution:.1,aggression:.95};s.hull=15;s.shields=0;
 // Fit an actual weapon, preserving whatever was in the selected bay.
 const bank=w.nativeShipEquipment.ensure(s,h),gun=w.nativeShipEquipment.grant(s,1,{holder:h}).instance;
 assert.equal(w.nativeShipEquipment.move(s,{holder:h,category:'weapon',fromType:'locker',fromIndex:bank.locker.indexOf(gun.id),toType:'slot',toIndex:0}).ok,true);
 s.shipCommunications={version:1,contacts:{[`${ref.category}:${ref.id}:${ref.generation}`]:{threatSeed:0}},history:[]};
 const before={player:s.hull,npc:h.hull};assert.ok(api.threatAssessment(s,ref).attackChance>.2361);
 const failed=copy(s);assert.equal(api.respond(s,ref,'threaten',()=>({ok:false,error:'No space'})).ok,false);assert.deepEqual(copy(s),failed);
 const response=api.respond(s,ref,'threaten',save);assert.equal(response.attack,true);assert.equal(s.hull,before.player);assert.equal(h.hull,before.npc);assert.equal(h.commsHostility.pending,true);
 for(let i=0;i<180&&!h.combatAI?.shots;i++)f.step(1/60);
 assert.equal(h.retaliationTargetId,'player');assert.ok(h.combatAI.shots>0);assert.equal(h.commsHostility.pending,false);assert.equal(s.shipCommunications.combatPending.length,0);
});
test('surrendered spare equipment retains the same owned instance, upgrades, damage and cooldown',async()=>{
 const f=demandFixture(await setup()),{s,h,w,api,ref}=f;h.cargo=null;h.oreHold=0;h.credits=0;
 const item=w.nativeShipEquipment.grant(s,'standard-engine',{holder:h}).instance;Object.assign(item,{condition:27,readyAt:88.75,upgrades:{level:3}});
 for(const id of [...h.shipEquipment.locker])if(id!==item.id)assert.equal(w.nativeShipEquipment.transfer(s,{from:h,to:s,id}).ok,true);
 assert.equal(api.respond(s,ref,'threaten',save).ok,true);const offer=api.offerStatus(s,ref);assert.equal(offer.row.instance,item);
 const before=copy(s);assert.equal(w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,()=>({ok:false,error:'Quota'})).ok,false);assert.deepEqual(copy(s),before);assert.equal(h.shipEquipment.instances[item.id],item);
 assert.equal(w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,save).ok,true);assert.ok(Object.values(s.shipEquipment.instances).includes(item));assert.equal(item.condition,27);assert.equal(item.readyAt,88.75);assert.equal(item.upgrades.level,3);
});
test('company surrender reduces actual freight and assignment quantities without rounding away partial cargo',async()=>{
 const {s,w,api}=await setup(),h=s.solEconomy.freighters[0],max=w.nativeShipDefinitions.forEntity(s,h,{category:'tug'}).hull;
 Object.assign(h,{x:s.x+100,y:s.y,hull:max*.3,shields:0,phase:'waiting',credits:0,tons:10,good:5,repairDeuranium:0,crewTraits:{version:1,caution:.95,aggression:.05},assignment:{from:3,to:5,good:5,tons:10}});delete h.lifeLeg;
 w.nativeShipSystems.refreshShip(s,h,'tug');const ref=api.reference(w.nativeShipSystems.resolve(s,'tug:'+h.id,1));
 s.shipCommunications={version:1,contacts:{[`${ref.category}:${ref.id}:${ref.generation}`]:{threatSeed:0}},history:[]};
 assert.equal(api.respond(s,ref,'threaten',save).ok,true);const offer=api.offerStatus(s,ref);assert.equal(offer.row.key,'assigned-freight');
 s.deuranium=w.nativeShipDefinitions.forEntity(s).cargo-w.nativeShipEquipment.cargoUsed(s)-1.25;
 assert.equal(w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,save).quantity,1.25);assert.equal(h.tons,8.75);assert.equal(h.assignment.tons,8.75);
 s.deuranium=0;assert.equal(w.nativeNpcLives.takeCommsOffer(s,ref,offer.offer.id,save).ok,true);
 assert.ok(Math.abs(h.tons+s.solFreightHold[5]-16)<1e-9);assert.equal(h.assignment.tons,h.tons);assert.equal(s.solEconomy.flows.seizedByPlayer[5],offer.offer.item.quantity);
});
function apologySeed(high=false){for(let seed=0;seed<10000;seed++){const roll=((Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;if(high?roll>.999:roll<.001)return seed;}throw Error('Missing deterministic apology seed');}
async function battle(){
 const f=await setup({corridors:true,access:true}),{s,h,w,api,ref}=f;Object.assign(s,{x:4000,y:2000,hull:50,shields:100,localPrestige:{1:-10}});
 Object.assign(h,{x:4200,y:2000,ownerGovernmentId:1,npcRole:'faction',role:'patrol',hull:100,shields:100,cargo:null});
 const actors=[];for(const [id,government,y]of [[9101,1,2100],[9102,2,2200]]){
  const ship={...copy(h),id,name:'Apology test '+id,x:4200,y,ownerGovernmentId:government};
  for(const key of ['shipEquipment','weaponLoadout','repairBay','equipmentOwner','inventoryLayout','shipThrusters','crewTraits'])delete ship[key];
  s.civilianTraffic.ships.push(ship);actors.push(ship);
 }
 w.nativeNpcLives.invalidateMembership(s);w.nativeShipSystems.invalidateShips(s);w.nativeManualFlight.initializeRegion(s);
 for(const ship of [h,...actors]){w.nativeShipEquipment.ensure(s,ship);w.nativeWeaponLoadout.refit(s,[15],{holder:ship});w.nativeShipSystems.refreshShip(s,ship,'civilian');w.nativeCivilianTraffic.retaliate(s,ship,'player');}
 w.nativeFactionDefence.hit(s,h,{source:'player',sourceId:'player',weaponEventId:'apology-fixture'});w.nativeFactionDefence.plan(s);
 const data=s.shipCommunications||={version:1,contacts:{},history:[]};data.contacts[`${ref.category}:${ref.id}:${ref.generation}`]={apologySeed:apologySeed()};
 return {...f,ally:actors[0],foreign:actors[1]};
}
test('combat blocks trading and replaces further threats with an apology; rejection preserves the whole fight',async()=>{
 const {s,h,ally,w,api,ref}=await battle();assert.equal(api.status(s,ref).fighting,true);assert.equal(api.quote(s,ref,{key:'freight:hold'}).error,w.nativeCaptainVoices.speak(ref,'tradeFight'));
 assert.equal(api.respond(s,ref,'threaten',save).ok,false);
 s.shipCommunications.contacts[`${ref.category}:${ref.id}:${ref.generation}`].apologySeed=apologySeed(true);
 const result=api.respond(s,ref,'apologize',save);assert.equal(result.ok,true);assert.equal(result.accepted,false);assert.equal(h.retaliationTargetId,'player');assert.equal(ally.retaliationTargetId,'player');assert.equal(api.status(s,ref).fighting,true);assert.equal(s.shipCommunications.ceasefires,undefined);
});
test('failed apology saves cannot stop fighting; acceptance ends its fleet engagement and leaves another faction alone',async()=>{
 const {s,h,ally,foreign,w,api,ref}=await battle(),standing=s.localPrestige[1],before=copy(s);
 assert.equal(api.respond(s,ref,'apologize',()=>({ok:false,error:'Quota'})).ok,false);assert.deepEqual(copy(s),before);assert.equal(ally.retaliationTargetId,'player');
 const result=api.respond(s,ref,'apologize',save);assert.equal(result.accepted,true);
 for(const ship of [h,ally]){assert.equal(ship.retaliationTargetId,undefined,JSON.stringify({id:ship.id,participants:s.shipCommunications.ceasefires,region:w.nativeFactionDefence.region(s,ship),members:w.nativeNpcLives.members(s).map(v=>v.id)}));assert.equal(ship.factionResponse,undefined);assert.equal(w.nativeFactionDefence.target(s,ship),null);}
 assert.equal(foreign.retaliationTargetId,'player');assert.equal(s.localPrestige[1],standing);assert.equal(api.status(s,ref).fighting,false);assert.equal(api.status(s,ref).hostile,false);
 assert.equal(api.respond(s,ref,'trade',save).trade,true);
});
test('accepted apologies cancel only the participating fight shots, preserve spent charge and survive Continue',async()=>{
 const {s,h,ally,foreign,w,api,ref}=await battle();
 const fire=ship=>{ship.heading=Math.atan2(s.y-ship.y,s.x-ship.x);return w.nativeCombatShots.fireFor({state:s,shooter:w.nativeShipDefinitions.describe(s,ship,{category:'civilian'}),target:w.nativeShipDefinitions.describe(s,s,{category:'player'}),selection:{slot:0}});};
 const ours=fire(h),theirs=fire(foreign),remote=fire(ally);assert.equal(ours.ok,true,JSON.stringify({error:ours.error,reason:ours.reason}));assert.equal(theirs.ok,true,JSON.stringify({error:theirs.error,reason:theirs.reason}));assert.equal(remote.ok,true);remote.event.system=2;const ready=h.shipEquipment.instances[ours.event.weaponInstanceId].readyAt;
 assert.equal(api.respond(s,ref,'apologize',save).accepted,true);assert.equal(ours.event.cancelled,true);assert.equal(remote.event.cancelled,true);assert.notEqual(theirs.event.cancelled,true);assert.equal(h.shipEquipment.instances[ours.event.weaponInstanceId].readyAt,ready);
 const reload=await fixture({saved:copy(s),economic:false,regional:true});
 for(const file of ['fleet-transfers.js','ship-hail-dialogue.js','captain-perspectives.js','captain-social.js','captain-conversation.js','ship-comms.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port',file),'utf8'),reload.context);
 const a=reload.state.civilianTraffic.ships.find(v=>v.id===h.id),b=reload.state.civilianTraffic.ships.find(v=>v.id===ally.id);
 assert.equal(reload.window.nativeShipComms.status(reload.state,ref).fighting,false);assert.equal(reload.window.nativeFactionDefence.target(reload.state,a),null);assert.equal(reload.window.nativeFactionDefence.target(reload.state,b),null);
 reload.step();assert.notEqual(a.retaliationTargetId,'player');assert.notEqual(b.retaliationTargetId,'player');
});
test('a new actual player attack breaks the ceasefire while automatic fleet fire remains stopped',async()=>{
 const {s,h,w,api,ref}=await battle();assert.equal(api.respond(s,ref,'apologize',save).accepted,true);
 const automatic=w.nativeCombatShots.fireFor({state:s,shooter:w.nativeShipDefinitions.describe(s,h,{category:'civilian'}),target:w.nativeShipDefinitions.describe(s,s,{category:'player'}),selection:{slot:0}});
 assert.equal(automatic.reason,'ceasefire');assert.equal(api.status(s,ref).fighting,false);
 w.nativeWeaponLoadout.refit(s,[15]);const fired=w.nativeCombatShots.fireFor({state:s,shooter:w.nativeShipDefinitions.describe(s,s,{category:'player'}),target:w.nativeShipSystems.resolve(s,h.id,s.system),selection:{slot:0}});
 assert.equal(fired.ok,true);assert.equal(api.ceasefireFor(s,h),null);assert.equal(api.status(s,ref).fighting,true);assert.equal(api.quote(s,ref,{key:'freight:hold'}).error,w.nativeCaptainVoices.speak(ref,'tradeFight'));
});
test('a durable accepted apology replays pending fleet cleanup after reload before any renewed attack',async()=>{
 const {s,h,ally,w,api,ref}=await battle();let durable;
 assert.equal(api.respond(s,ref,'apologize',()=>{durable=copy(s);return {ok:true};}).accepted,true);
 assert.ok(durable.shipCommunications.peacePending.length);assert.equal(durable.civilianTraffic.ships.find(v=>v.id===h.id).retaliationTargetId,'player');
 const loaded=await fixture({saved:durable,economic:false,regional:true});for(const file of ['fleet-transfers.js','ship-hail-dialogue.js','captain-perspectives.js','captain-social.js','captain-conversation.js','ship-comms.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port',file),'utf8'),loaded.context);
 loaded.step();for(const id of [h.id,ally.id]){const ship=loaded.lives.find(loaded.state,id);assert.notEqual(ship.retaliationTargetId,'player');assert.equal(loaded.window.nativeShipComms.fighting(loaded.state,ship),false);}
 assert.equal(loaded.state.shipCommunications.peacePending.length,0);
});
test('a pursuit apology uses the fleet engagement jurisdiction after its contacted ship crosses a region boundary',async()=>{
 const {s,h,ally,w,api,ref}=await battle(),defence=w.nativeFactionDefence;
 w.nativeFactionDefence={...defence,region:(state,ship)=>ship===h?2:1};
 s.factionDefence.orders=[{shipId:h.id,targetId:'player',system:1},{shipId:ally.id,targetId:'player',system:1}];
 assert.equal(api.respond(s,ref,'apologize',save).accepted,true);
 assert.equal(s.shipCommunications.ceasefires[0].system,1);assert.notEqual(h.retaliationTargetId,'player');assert.notEqual(ally.retaliationTargetId,'player');
});

test('original hails are stable across reload and filter the two Blender reports by actual conditions',async()=>{
 const {api,ref,s,w}=await setup(),dialogue=w.nativeShipHailDialogue;
 const crewIds=Array.from({length:2500},(_,id)=>({...ref,id:String(id)}));
 const lines=()=>new Set(crewIds.map(crew=>dialogue.greeting(s,crew)));
 s.planetGovts={29:13};s.planetPopulationCounts={29:3e9};s.localPrestige={29:-1};
 const all=lines();
 assert.equal(all.size,77*4);
 assert.equal(new Set(crewIds.filter(r=>w.nativeCaptainVoices.profile(r)===0).map(r=>dialogue.greeting(s,r))).size,77);
 assert.ok([...all].some(text=>text.includes('artifacts on Iconia')));
 assert.ok([...all].some(text=>text.includes('Bajoran sailing ships')));
 for(const absent of ['Bajoran wormhole','Teposians','colonizing small planets','greatly rewarded']){
  assert.equal([...all].some(text=>text.includes(absent)),false);
 }
 s.shipCommunications={version:1,contacts:{},history:[],ceasefires:[{system:29,government:13,participants:[]}]};
 assert.equal(lines().size,76*4);
 s.shipCommunications.ceasefires=[];s.localPrestige[29]=0;
 assert.equal(lines().size,76*4);
 assert.equal([...lines()].some(text=>text.includes('attack you')),false);
 s.planetPopulationCounts[29]=0;
 assert.equal(lines().size,75*4);
 assert.equal([...lines()].some(text=>text.includes('Blender')),false);
 s.planetPopulationCounts[29]=3e9;s.planetGovts[29]=1;
 assert.equal(lines().size,75*4);
 const expected=dialogue.greeting(s,ref);
 assert.equal(api.respond(s,ref,'greet',save).text,expected);
 assert.equal(dialogue.greeting(copy(s),{...ref}),expected);
});

test('cargo scan requests only freight the captain can actually buy and never grants consent',async()=>{
 const {api,ref,s,w,h}=await setup(),dialogue=w.nativeShipHailDialogue;
 const wanted=dialogue.wantedFreight(ref,w.nativeSolEconomy.goods);
 s.solFreightHold={[wanted]:2};h.credits=50000;
 const original=dialogue.greeting(s,ref);
 assert.equal(api.opening(s,ref).text,dialogue.scan(w.nativeSolEconomy.goods[wanted],ref));
 assert.equal(api.quote(s,ref,{direction:'sell',key:'freight:'+wanted}).ok,false);
 assert.equal(api.respond(s,ref,'greet',save).text,original);
 h.credits=0;assert.equal(api.opening(s,ref).text,original);h.credits=50000;
 s.solFreightHold={};s.localContracts=[{id:'sealed',good:wanted,tons:2}];
 assert.equal(api.opening(s,ref).text,original);
 h.retaliationTargetId='player';h.retaliationUntil=w.nativeSimulation.seconds(s)+60;
 assert.equal(api.opening(s,ref).text,w.nativeCaptainVoices.speak(ref,'static'));
});

test('typed cargo questions read real cargo, switch to spare stock, then recheck the price on every follow-up',async()=>{
 const {api,s,h,ref,w}=await setup(),ask=m=>api.respond(s,ref,'chat',save,m).text;
 h.task={id:'delivery',status:'active',kind:'freight',destination:{system:24,port:0}};
 h.fleetStores={version:1,stacks:{'freight:4':6}};
 for(const question of ['What are you hauling?','whats in your hold','Carrying anything?']){
  assert.equal(ask(question),w.nativeCaptainVoices.speak(ref,'manifest','Food',8,' t',w.nativeCaptainVoices.speak(ref,'committed')));
 }
 assert.equal(ask('Can I buy some?'),w.nativeCaptainVoices.speak(ref,'reserved')+' '+w.nativeCaptainVoices.speak(ref,'insteadSell','Fuel'));
 const price=api.rows(s,ref).find(row=>row.key==='freight:4').unitPrice;
 assert.match(ask('How much?'),new RegExp(price+' bars per ton.*6 t'));
 assert.equal(api.status(s,ref).contact.tradeApproved,undefined);
 assert.equal(api.quote(s,ref,{key:'freight:4'}).ok,false);
 assert.equal(h.fleetStores.stacks['freight:4'],6);
 delete h.fleetStores.stacks['freight:4'];
 assert.equal(ask('What does that cost?'),w.nativeCaptainVoices.speak(ref,'lotGone','Fuel'));
 assert.match(ask('Where are you headed?'),/Iconia/);
 assert.match(ask('who are you'),new RegExp(h.name));
 h.task=null;assert.equal(ask('Next stop?'),w.nativeCaptainVoices.speak(ref,'noCourse'));
});

test('different captains, replacement crews and old saves keep independent conversation context',async()=>{
 const {api,s,h,w,ref}=await setup({full:true});
 api.respond(s,ref,'chat',save,'What are you hauling?');
 const other=s.civilianTraffic.ships.find(v=>v!==h&&v.hull>0);
 Object.assign(other,{system:1,x:s.x+130,y:s.y,hull:50,phase:'holding',cargo:{good:0,tons:3},task:null});
 delete other.journey;w.nativeNpcLives.refreshLocation(s,other);w.nativeShipSystems.refreshShip(s,other,'civilian');
 const next=api.reference(w.nativeShipSystems.resolve(s,other.id,1));
 assert.deepEqual(copy(api.chatHistory(s,next)),[]);
 assert.equal(api.respond(s,next,'chat',save,'What are you carrying?').text,w.nativeCaptainVoices.speak(next,'manifest','Ore',3,' t',''));
 assert.equal(api.status(s,ref).contact.chat.name,'Food');
 assert.ok(api.respond(s,ref,'chat',save,'thanks').ok);
 const saved=copy(s);
 assert.deepEqual(copy(api.chatHistory(saved,ref)).map(r=>r.message),['What are you hauling?','thanks']);
 h.lifeGeneration=(h.lifeGeneration||0)+1;w.nativeShipSystems.refreshShip(s,h,'civilian');
 assert.equal(api.respond(s,ref,'chat',save,'hello').ok,false);
 assert.deepEqual(copy(api.chatHistory(s,{...ref,generation:h.lifeGeneration})),[]);
});

test('typed hails use actual hostility, apologies and transactional save rollback',async()=>{
 const f=await setup(),{api,ref,s,h,w}=f,ask=(m,write=save)=>api.respond(s,ref,'chat',write,m);
 const previous=copy(s.shipCommunications||null);
 assert.equal(ask('What cargo?',()=>({ok:false,error:'Disk full'})).ok,false);
 assert.deepEqual(copy(s.shipCommunications||null),previous);
 for(const msg of ['', '   ', 'x'.repeat(241),99])assert.equal(ask(msg).ok,false);
 ask("I won't shoot you");assert.equal(api.status(s,ref).contact.threatCount,undefined);
 assert.ok(ask('Surrender now').ok);assert.equal(api.status(s,ref).contact.threatCount,1);
 h.retaliationTargetId='player';h.retaliationUntil=w.nativeSimulation.seconds(s)+60;
 assert.match(ask('How much for fuel?').text,/ceasefire/);
 assert.equal(ask("I'm sorry").apology,true);
 assert.equal(api.chatHistory(s,ref).at(-1).action,'apologize');
});

test('artifact leads respect clue unlocks, inventory, follow-up locations and recovery',async()=>{
 const {api,s,w,ref}=await setup();
 w.nativeCollectables={catalog:[{id:'earth-kataan-probe'}],get:id=>({id}),clues:()=>({available:false})};
 const ask=m=>api.respond(s,ref,'chat',save,m).text;
 assert.equal(ask('What have you heard about Iconia?'),w.nativeCaptainVoices.speak(ref,'noCoordinates'));
 w.nativeCollectables.clues=()=>({available:true,text:'Found something near the old relay.',reference:{name:'Syrren',system:'Iconia'}});
 assert.equal(ask('Any rumors?'),w.nativeCaptainVoices.clue(ref,'earth-kataan-probe','Found something near the old relay.',{name:'Syrren',system:'Iconia'}));assert.match(ask('Where exactly?'),/Syrren.*Iconia/);
 assert.equal(ask('What will Earth pay for the artifact?'),w.nativeCaptainVoices.speak(ref,'noBounty'));
 assert.equal(ask('Will Earth pay me for it?'),w.nativeCaptainVoices.speak(ref,'noBuyer'));
 s.collectables=[{id:'earth-kataan-probe'}];assert.equal(ask('Where exactly?'),w.nativeCaptainVoices.speak(ref,'found'));
 assert.equal(ask('Any more leads?'),w.nativeCaptainVoices.speak(ref,'noLead'));
});

test('typed offers distinguish player sales, blocked cargo and stale or unaffordable quotes',async()=>{
 const {api,ref,s,h,w}=await setup(),ask=m=>api.respond(s,ref,'chat',save,m).text;
 const playerPrice=api.rows(s,ref,'sell').find(row=>row.key==='freight:5').unitPrice;
 assert.equal(ask('Will you buy my food?'),w.nativeCaptainVoices.speak(ref,'buyQuote',playerPrice,'Food',6));
 h.credits=0;assert.match(ask('how much?'),/credits/);
 assert.equal(ask('Can I buy medicine?'),w.nativeCaptainVoices.speak(ref,'missingGood','Medicine','our'));
 ask('What cargo?');h.cargo.good=0;assert.equal(ask('Can I buy it?'),w.nativeCaptainVoices.speak(ref,'lotGone','Food'));
 for(let i=0;i<45;i++)ask('thanks');
 assert.equal(api.chatHistory(s,ref).length,40);
});

test('a first typed follow-up to a scan uses the direction and commodity in the opening hail',async()=>{
 const {api,s,ref,w}=await setup();
 const goods=w.nativeSolEconomy.goods,id=w.nativeShipHailDialogue.wantedFreight(ref,goods);
 s.solFreightHold={[id]:3};
 const opening=api.opening(s,ref);assert.equal(opening.text,w.nativeShipHailDialogue.scan(goods[id],ref));
 const answer=api.respond(s,ref,'chat',save,'How much?');
 assert.equal(answer.ok,true);assert.ok(answer.text.includes('pay')&&answer.text.includes(goods[id]));
 assert.equal(api.status(s,ref).contact.tradeApproved,undefined);
});

test('captains remember a settled sale, recognize the player and keep the original system across a return hail',async()=>{
 const {api,ref,s,h,w}=await setup();
 const ask=words=>api.respond(s,ref,'chat',save,words).text;
 assert.equal(ask('Have we met before?'),w.nativeCaptainVoices.speak(ref,'stranger'));
 assert.ok(api.respond(s,ref,'trade',save).trade);
 assert.ok(w.nativeNpcLives.tradeWithPlayer(s,ref,{key:'freight:hold',quantity:2},save).ok);
 assert.match(ask('Do you remember me?'),/sold you 2 t Food/);
 assert.match(ask('Can we trade?'),/bars per ton/);
 assert.equal(ask('Did you buy from me?'),w.nativeCaptainVoices.speak(ref,'neverBought'));
 assert.match(ask('Did you sell me anything?'),/sold you 2 t Food/);
 assert.match(ask('Have we ever traded?'),/sold you 2 t Food/);
 const trade=copy(h.captainJournal);
 assert.equal(w.nativeNpcLives.tradeWithPlayer(s,ref,{key:'freight:hold',quantity:1},()=>({ok:false})).ok,false);
 assert.deepEqual(copy(h.captainJournal),trade);
 s.system=h.system=2;w.nativeNpcLives.refreshLocation(s,h);w.nativeShipSystems.refreshShip(s,h,'civilian');
 assert.equal(ask('Where was that?'),w.nativeCaptainVoices.speak(ref,'whereEvent','Sol'));
 assert.equal(ask('How long ago?'),w.nativeCaptainVoices.speak(ref,'recent'));
 assert.equal(ask('What else?'),w.nativeCaptainVoices.speak(ref,'noMore'));
});

test('a captain recalls threats even while hostile, while another crew has its own answer',async()=>{
 const {api,s,h,w,ref}=demandFixture(await setup(),{armed:false});
 assert.ok(api.respond(s,ref,'threaten',save).ok);
 assert.equal(api.respond(s,ref,'chat',save,'What happened between us?').text,w.nativeCaptainVoices.speak(ref,'threat'));
 const tug=s.solEconomy.freighters[0],status={target:{entity:tug},contact:{}};
 const other=w.nativeCaptainExperiences.recall(s,status,'what happened between us',{});
 assert.match(other.text,/recall dealing with you before/);
 const before=copy(h.captainJournal);
 assert.equal(api.respond(s,ref,'threaten',()=>({ok:false})).ok,false);
 assert.deepEqual(copy(h.captainJournal),before);
});

test('older log entries have unknown locations and cannot cross a replacement generation',async()=>{
 const {s,h,w}=await setup(),memory=w.nativeCaptainExperiences,status={target:{entity:h},contact:{}};
 h.recentEvents=[{kind:'delivered',at:64,message:'Delivered 3 t Food and received 57 credits'},
  {kind:'replacement',at:32},{kind:'loaded',at:16,message:'Loaded 12 t Ore'}];
 const report=memory.recall(s,status,'your last delivery',{});
 assert.match(report.text,/delivered 3 t of Food/);assert.match(memory.recall(s,status,'where was that',report.memory).text,/didn't log the position/);
 assert.match(memory.recall(s,status,'anything else',report.memory).text,/all I remember/);
 for(let i=0;i<36;i++)memory.record(h,['hail','trade','repaired','dispute','mined'][i%5],1,i,'Saved event '+i);
 assert.equal(h.captainJournal.entries.length,12);assert.equal(new Set(h.captainJournal.entries.map(e=>e.id)).size,12);
 h.lifeGeneration=(h.lifeGeneration||0)+1;
 assert.match(memory.recall(s,status,'your story',{}).text,/Quiet watch/);
 memory.freight(h,'loaded',99,4,'Water','Mars');
 assert.equal(h.captainJournal.entries.length,1);assert.match(memory.recall(s,status,'your story',{}).text,/4 t of Water at Mars/);
});

test('each authored exchange keeps all four deliveries, the original facts, and literal player-supplied text',async()=>{
 const {w,ref}=await setup(),voices=w.nativeCaptainVoices,refs=[];
 for(let id=0;refs.filter(Boolean).length<4;id++){
  const crew={...ref,id:String(id)};refs[voices.profile(crew)]=crew;
 }
 const source=fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port/captain-voices.js'),'utf8');
 const keys=[...source.matchAll(/^    "([a-z][A-Za-z]+)": \[$/gm)].map(match=>match[1]);
 assert.equal(keys.length,126);
 const args=['<Captain $& {1}>','{x} $1','Ore {0}','Epsilon'];
 for(const key of keys){
  const lines=refs.map(crew=>voices.speak(crew,key,...args));
  assert.equal(new Set(lines).size,4,key);
  for(const line of lines){
   assert.equal(line.includes('undefined'),false,key);
   for(const arg of args)assert.equal(line.includes(arg),lines[0].includes(arg),key+' dropped a fact');
  }
 }
});

test('every eligible hail and artifact clue supports its own speaker across a follow-up',async()=>{
 const f=await setup({corridors:true}),{s,w,ref,api}=f,voices=w.nativeCaptainVoices,seen=new Set(),speakers=[];
 for(const file of ['collectable-sites.js','collectables.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port',file),'utf8'),f.context);
 s.planetGovts={29:13};s.planetPopulationCounts={29:3e9};s.localPrestige={29:-1};
 for(let id=0;id<10000&&seen.size<308;id++){
  const crew={...ref,id:String(id)},profile=voices.profile(crew),g=w.nativeShipHailDialogue;
  const memory=g.topic(s,crew),key=profile+'/'+memory.id;
  if(seen.has(key))continue;
  seen.add(key);speakers[profile]=crew;
  const status={...api.status(s,ref),contact:{chat:memory}};
  const greeting=g.greeting(s,crew);
  const question=memory.id===28?'Did you get your money back?':'What happened next?';
  const follow=w.nativeCaptainConversation.answer(s,crew,status,question);
  assert.equal(follow.text,voices.followUp(crew,memory.id),key);
  assert.notEqual(follow.text,greeting,key);assert.deepEqual(copy(follow.memory),{...copy(memory),told:true});
  status.contact.chat=follow.memory;
  assert.equal(w.nativeCaptainConversation.answer(s,crew,status,'Go on').text,voices.speak(crew,'noMore'));
 }
 assert.equal(seen.size,308);
 const catalog=w.nativeCollectables.catalog;
 assert.equal(catalog.length,25);
 for(const item of catalog){
  // Leave this artifact in space. All its real milestones have been earned.
  s.collectables=catalog.filter(entry=>entry!==item).map(({id})=>({id}));
  const clue=w.nativeCollectables.clues(s,item.id),texts=new Set();
  assert.equal(clue.available,true);
  for(const crew of speakers){
   const status={...api.status(s,ref),contact:{chat:{topic:'route'}}};
   const turn=w.nativeCaptainConversation.answer(s,crew,status,'Any artifact leads?');
   assert.equal(turn.memory.id,item.id);
   if(voices.profile(crew)===0)assert.equal(turn.text,clue.text);
   texts.add(turn.text);status.contact.chat=turn.memory;
   const next=w.nativeCaptainConversation.answer(s,crew,status,'Where exactly?');
   assert.ok(next.text.includes(clue.reference.name)&&next.text.includes(clue.reference.system));
   assert.equal(next.text,voices.speak(crew,'landmark',clue.reference.name,clue.reference.system));
  }
  assert.equal(texts.size,4,item.id);
 }
});

test('saved repair memories recall the speaker, then the original location in that same voice',async()=>{
 const {w,s,ref,h,api}=await setup(),speakers=[];
 for(let id=0;speakers.filter(Boolean).length<4;id++){
  const crew={...ref,id:String(id)};speakers[w.nativeCaptainVoices.profile(crew)]=crew;
 }
 w.nativeCaptainExperiences.record(h,'help',1,0,'Your repair drones patched our hull. My engineer remembers you.',{player:true});
 const expected=[
  ['Your repair drones patched our hull.', 'It was in Sol.'],
  ['You patched my hull for free.', "Sol. If you're filling out an invoice, I've never heard of it."],
  ['Heard your drones tapping through the deck.', 'Sol. Hear a noise like that anywhere else, I reach for a wrench.'],
  ['I knew the sound of your drones before I knew your voice.', 'Sol. That\'s where you earned a very appreciative wave from this bridge.']
 ];
 for(const [index,crew] of speakers.entries()){
  const status={...api.status(s,ref),contact:{chat:{topic:'route'}}};
  const first=w.nativeCaptainConversation.answer(s,crew,status,'Remember me?');
  assert.ok(first.text.includes(expected[index][0]));
  const restored=copy(status);restored.target.entity.system=24;restored.contact.chat=copy(first.memory);
  const second=w.nativeCaptainConversation.answer(s,copy(crew),restored,'Where was that?');
  assert.equal(second.text,expected[index][1]);
 }
});

test('the same flag gives two crews the same first impression; only the crew helped changes its offers',async()=>{
 const {s,h,w,api,ref}=await setup({full:true}),trust=w.nativeCaptainTrust;
 const other=s.civilianTraffic.ships.find(v=>v!==h&&v.hull>0);
 Object.assign(h,{ownerGovernmentId:1,cargo:{good:5,tons:8}});
 Object.assign(other,{ownerGovernmentId:1,system:s.system,x:s.x+130,y:s.y,hull:50,phase:'holding',cargo:{good:5,tons:8},task:null});
 delete other.journey;w.nativeNpcLives.refreshLocation(s,other);w.nativeShipSystems.refreshShip(s,other,'civilian');
 const otherRef=api.reference(w.nativeShipSystems.resolve(s,other.id,s.system));
 const start=(faction,crew)=>{s.faction=faction;return trust.terms(s,crew);};
 assert.equal(start(1,h).tier,'friendly');assert.equal(start(2,h).tier,'wary');
 assert.equal(start(0,h).tier,'standard');assert.equal(start(2,other).tier,'wary');
 const quote=r=>api.previewQuote(s,r,'buy','freight:hold');
 const ask=(r,words)=>api.respond(s,r,'chat',save,words).text;
 h.cargo.tons=24;assert.equal(quote(ref).maximum,8);
 h.cargo.tons=8;const hostileFlag=quote(ref);
 assert.equal(hostileFlag.maximum,6);assert.equal(quote(otherRef).row.unitPrice,hostileFlag.row.unitPrice);
 assert.match(ask(ref,'What about my flag?'),/Klingon Empire/);
 api.respond(s,ref,'trade',save);
 assert.equal(w.nativeNpcLives.tradeWithPlayer(s,ref,{key:'freight:hold',quantity:7},save).ok,false);
 assert.equal(h.captainTrust,undefined);
 w.nativeCaptainExperiences.record(h,'help',1,0,'Your drones repaired my hull.',{player:true});
 assert.match(api.opening(s,ref).text,/drone/i);assert.match(api.opening(s,otherRef).text,/Klingon Empire/);
 const answer=ask(ref,'Do you trust me?'),detail=ask(ref,'Tell me more');
 assert.match(detail,/drone/i);assert.notEqual(detail,answer);
 assert.match(ask(ref,'Where was that?'),/Sol/);
 const friendly=quote(ref);
 assert.equal(friendly.maximum,8);assert.ok(friendly.row.unitPrice<hostileFlag.row.unitPrice);
 assert.equal(quote(otherRef).maximum,6);assert.equal(quote(otherRef).row.unitPrice,hostileFlag.row.unitPrice);
 assert.equal(ask(ref,'How much for Food?').includes(String(friendly.row.unitPrice)),true);
 assert.match(ask(ref,'Why that price?'),/drone/i);
 assert.equal(api.status(s,ref).contact.chat.key,'freight:hold');
 assert.match(ask(ref,'How much?'),new RegExp(friendly.row.unitPrice+' bars'));
 const hover=w.nativeShipHailDialogue.tradeQuote('buy',friendly.row,friendly.maximum,ref);
 assert.ok(hover.includes(String(friendly.row.unitPrice)));
 const wallet=s.latinum,paid=w.nativeNpcLives.tradeWithPlayer(s,ref,{key:'freight:hold',quantity:1},save);
 assert.equal(paid.total,friendly.row.unitPrice);assert.equal(s.latinum,wallet-paid.total);
 const back=api.previewQuote(s,ref,'sell','freight:5');
 assert.ok(back.row.unitPrice>api.previewQuote(s,otherRef,'sell','freight:5').row.unitPrice);
 assert.match(ask(ref,'Can I sell you Food?'),new RegExp(String(back.row.unitPrice)));
 assert.equal(w.nativeNpcLives.tradeWithPlayer(s,ref,{direction:'sell',key:'freight:5',quantity:1},save).total,back.row.unitPrice);
 assert.ok(paid.total>back.row.unitPrice);
 h.task={status:'active',kind:'delivery'};assert.match(quote(ref).error,/reserved/i);
 assert.equal(start(1,h).tier,'trusted');assert.equal(start(1,other).tier,'friendly');
 assert.equal(h.captainTrust.score,8);assert.equal(other.captainTrust,undefined);
});

test('only completed deals earn trust; rollbacks, rapid split deals and offers cannot inflate it',async()=>{
 const {s,h,w,api,ref}=await setup(),buy=writer=>w.nativeNpcLives.tradeWithPlayer(s,ref,{key:'freight:hold',quantity:1},writer);
 h.cargo.tons=18;api.respond(s,ref,'trade',save);
 const terms=()=>api.status(s,ref).terms;
 const quote=()=>api.previewQuote(s,ref,'buy','freight:hold');
 const initial=quote().row.unitPrice;
 assert.equal(quote().maximum,12);
 for(let i=0;i<5;i++)api.respond(s,ref,'chat',save,'How much for Food?');
 assert.equal(terms().personal,null);assert.equal(buy(()=>({ok:false})).ok,false);assert.equal(h.captainTrust,undefined);
 for(let i=0;i<3;i++)assert.equal(buy(save).total,initial);
 assert.equal(terms().personal.score,1);
 for(let i=0;i<2;i++){w.nativeSimulation.advance(s,61);assert.equal(buy(save).total,initial);}
 assert.equal(terms().tier,'friendly');assert.equal(quote().maximum,13);assert.ok(quote().row.unitPrice<initial);
 const saved=JSON.stringify(h.captainTrust);w.nativeSimulation.advance(s,61);
 assert.equal(buy(()=>{throw Error('out of space');}).ok,false);assert.equal(JSON.stringify(h.captainTrust),saved);
 assert.equal(api.respond(s,ref,'threaten',()=>({ok:false})).ok,false);assert.equal(JSON.stringify(h.captainTrust),saved);
});

test('an apology ends combat while a prior threat and damaging fire still affect this captain',async()=>{
 const f=demandFixture(await setup()),{api,s,h,w,ref}=f;
 const terms=()=>api.status(s,ref).terms, hit=(args,amount=1)=>w.nativeCaptainExperiences.playerHit(s,h,{amount,destroyed:false},args);
 hit({source:'ai',sourceId:506});hit({source:'player',physicalContact:true});hit({source:'player'},0);
 assert.equal(terms().personal,null);
 api.respond(s,ref,'threaten',save);assert.equal(terms().personal.score,-4);
 for(let i=0;i<8;i++)hit({source:'player'});
 assert.equal(terms().personal.score,-13);
 h.retaliationTargetId='player';h.retaliationUntil=w.nativeSimulation.seconds(s)+30;
 const contact=api.status(s,ref).contact;contact.apologySeed=0;
 assert.equal(api.respond(s,ref,'apologize',save).accepted,true);assert.equal(api.status(s,ref).fighting,false);
 assert.equal(terms().tier,'closed');assert.equal(api.respond(s,ref,'trade',save).refused,true);
 assert.match(api.respond(s,ref,'chat',save,"Why won't you trade with me?").text,/weapons hit|weapons fire|shot/i);
 assert.equal(api.previewQuote(s,ref,'buy','freight:hold').ok,false);
 assert.equal(w.nativeNpcLives.tradeWithPlayer(s,ref,{key:'freight:hold'},save).ok,false);
});

test('existing saves adopt firsthand history once, retain it past journal eviction, and reset for a replacement crew',async()=>{
 const {s,h,w,api,ref}=await setup(),mem=w.nativeCaptainExperiences,trust=w.nativeCaptainTrust;
 h.captainJournal={generation:h.lifeGeneration||0,serial:2,entries:[
  {id:2,kind:'help',player:true,system:1,at:5,line:'Your drones repaired my hull.'},
  {id:1,kind:'trade',player:true,system:1,at:1,verb:'bought',lot:'1 t Food',bars:10,line:'We bought from you 1 t Food for 10 bars.'}]};
 assert.equal(trust.terms(s,h).personal.score,8);assert.equal(h.captainTrust,undefined);
 for(let i=0;i<30;i++)mem.record(h,['loaded','delivered','hail','mined','repaired'][i%5],1,10+i,'Shipboard activity');
 assert.equal(h.captainJournal.entries.length,12);assert.ok(h.captainJournal.entries.every(e=>!e.player));
 const restored=copy(h);assert.equal(trust.read(restored).score,8);
 const reply=mem.recall(s,{target:{entity:restored},contact:{}},'remember me',{},ref);
 assert.match(reply.text,/drones/i);assert.match(mem.recall(s,{target:{entity:restored},contact:{}},'did you buy from me',{},ref).text,/business|deal|traded|manifest/i);
 restored.lifeGeneration=(restored.lifeGeneration||0)+1;assert.equal(trust.terms(s,restored).personal,null);
 mem.record(restored,'trade',1,70,'We traded.',{player:true,bars:5,verb:'bought'});
 assert.equal(restored.captainTrust.score,1);assert.equal(h.captainTrust.score,8);
});

test('home and temperament stay with a crew after changing jobs or its operating base',async()=>{
 const {api,ref,s,h,w}=await setup({corridors:true});
 h.homeBase={system:1,port:5};
 const ask=text=>api.respond(s,ref,'chat',save,text).text;
 const origin=ask('Where do you call home?');
 assert.match(origin,/Mars, Sol/);
 const sentiment=ask('Miss it?'),why=ask('How come?');
 assert.notEqual(sentiment,why);
 assert.equal(ask('Which system?'),origin);
 h.homeBase={system:2,port:0};h.task={status:'active',kind:'freight',destination:{system:1,port:3},reason:'Deliver food to Earth.'};
 assert.match(ask('What are you doing out here?'),/8 t/);
 assert.match(ask('How come?'),/Deliver food to Earth/);
 assert.match(ask('Next stop?'),/Earth/);
 assert.match(ask('What are you carrying?'),/Food/);
 assert.equal(ask('Where are you from?'),origin);
 assert.equal(ask('Miss it?'),sentiment);
 assert.equal(w.nativeCaptainSocial.answer(s,ref,api.status(s,ref),'where is the nearest station',{},()=>{}),null);
});

test('opinions cite the actual encounter and flag after a flag change, journal rollover and reload',async()=>{
 const {api,ref,s,h,w}=await setup();
 const ask=text=>api.respond(s,ref,'chat',save,text).text;
 s.faction=2;
 api.respond(s,ref,'trade',save);
 assert.ok(w.nativeNpcLives.tradeWithPlayer(s,ref,{key:'freight:hold',quantity:2},save).ok);
 const sale=h.captainJournal.entries[0];
 assert.equal(sale.playerGovernmentId,2);
 const receipt=w.nativeCaptainExperiences.story(ref,sale);
 s.faction=1;
 w.nativeCaptainExperiences.recordPlayer(s,h,'help',2,130,'Repairs completed.');
 assert.match(ask('How do you feel about the Klingons?'),/Klingon Empire/);
 assert.equal(ask('How come?'),receipt);
 assert.match(ask('You mean me?'),/Klingon Empire/);
 assert.equal(ask('Where was that?'),w.nativeCaptainVoices.speak(ref,'whereEvent','Sol'));
 assert.match(ask('What about the Earth Empire?'),/Earth Empire/);
 assert.equal(ask('Why?'),w.nativeCaptainVoices.speak(ref,'help'));
 assert.match(ask('Where was that?'),/Orion/);
 for(let i=0;i<16;i++)w.nativeCaptainExperiences.record(h,'ambient'+i,2,i+155,'Quiet watch.');
 const restored=copy(h);
 assert.ok(!restored.captainJournal.entries.some(e=>e.kind==='trade'));
 const status={target:{entity:restored},contact:{}},opinion=w.nativeCaptainSocial.answer(s,ref,status,'your thoughts on klingons',{},null);
 assert.equal(w.nativeCaptainSocial.answer(s,ref,status,'how come',opinion.memory,null).text,receipt);
 assert.equal(w.nativeCaptainSocial.answer(s,ref,status,'wait you remember me',opinion.memory,null).text.includes(receipt),true);
 restored.lifeGeneration=(restored.lifeGeneration||0)+1;
 assert.equal(w.nativeCaptainSocial.answer(s,{...ref,generation:restored.lifeGeneration},status,'your thoughts on klingons',{},null).memory.event,undefined);
});

test('legacy memories and failed writes never pin a fictitious player flag or home',async()=>{
 const {api,ref,s,h,w}=await setup();s.faction=2;
 w.nativeCaptainExperiences.record(h,'help',2,1,'Your drones repaired us.',{player:true});
 assert.deepEqual(w.nativeCaptainTrust.read(h).flags,undefined);
 const ask=text=>api.respond(s,ref,'chat',save,text).text;
 ask('Do you like Klingons?');
 assert.doesNotMatch(ask('Why?'),/drone|repair/i);
 assert.equal(ask('Wait, you remember me?'),w.nativeCaptainVoices.speak(ref,'help'));
 const contact=api.status(s,ref).contact;
 assert.equal(api.respond(s,ref,'chat',()=>({ok:false,error:'Disk full'}),'Are you homesick?').ok,false);
 assert.deepEqual(api.status(s,ref).contact,contact);
 assert.equal(contact.home,undefined);
});

async function bargainingFixture(options){
 const f=await setup(options);
 const layers=options?.allHails ? ['rumor-openings','subjects','return-hails','klingon-patrol','faction-accounts','faction-hails','lore-data','follow-ups','lore','dialogue-acts','bargaining','captain-contracts'] : ['dialogue-acts','bargaining','captain-contracts'];
 for(const file of layers){
  const source=fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port/mirror-hails',file+'.js'),'utf8');
  vm.runInContext(source,f.context);
 }
 f.ask=(message,write=save)=>f.api.respond(f.s,f.ref,'chat',write,message);
 f.tap=(write=save,id=f.contact().cardId)=>f.api.respond(f.s,f.ref,'accept-card',write,id);
 f.contact=()=>f.api.status(f.s,f.ref).contact;
 return f;
}
test('named cargo quote carries into a revised offer, persists on reload, and settles once',async()=>{
 const f=await bargainingFixture(),{s,h,ask,contact}=f;
 ask('Can I sell you Food?');
 ask('I’ll sell you three tons for 50 bars.');
 assert.equal(contact().deal.give[0].n,3);
 const first=contact().deal.take[0].n;
 ask('How about 45 then?');
 const price=contact().deal.take[0].n;
 assert.ok(price>=first && price<=45);
 s.shipCommunications=copy(s.shipCommunications);
 assert.match(ask('What is our deal?').text,/3 Food/);
 const balances=[s.latinum,h.credits];
 assert.equal(f.tap(()=>({ok:false,error:'storage full'})).ok,false);
 assert.deepEqual([s.latinum,h.credits],balances);
 assert.equal(s.solFreightHold[5],6);
 assert.ok(contact().deal);
 assert.match(f.tap().text,/Transfer complete/);
 ask('Deal');
 assert.deepEqual([s.latinum,h.credits],[balances[0]+price,balances[1]-price]);
 assert.equal(s.solFreightHold[5],3);
 assert.equal(h.fleetStores.stacks['freight:5'],3);
 assert.match(ask('What was our last deal?').text,/3 Food/);
});

test('equipment barter moves the real instance and rejects a missing or refitted lot',async()=>{
 const f=await bargainingFixture(),{s,h,w,ask,contact}=f;
 const item=w.nativeShipEquipment.grant(s,'standard-engine').instance;
 item.condition=64;
 const name=w.nativeShipEquipment.forInstance(item).name;
 ask('I’ll trade you my '+name+' for two tons of Food');
 assert.equal(contact().deal.give[0].key,'equipment:'+item.id);
 assert.match(f.tap().text,/Transfer complete/);
 assert.equal(s.solFreightHold[5],8);
 assert.equal(h.cargo.tons,6);
 assert.ok(Object.values(h.shipEquipment.instances).some(i=>i===item));
 assert.equal(item.condition,64);
 ask('I’ll sell you four tons of Food for 10 bars');
 s.solFreightHold[5]=1;
 assert.doesNotMatch(f.tap().text,/Transfer complete/);
 assert.equal(s.solFreightHold[5],1);
 ask('no deal');
 assert.equal(contact().deal,null);
});

test('a favor depends on earned trust and pays once, while a numbered threat uses surrender policy',async()=>{
 const f=await bargainingFixture(),{s,h,ask,contact,w}=f;
 assert.match(ask('Can you spare 100 bars?').text,/know you/);
 w.nativeCaptainTrust.observe(h,'help',0,{player:true});
 const total=s.latinum+h.credits;
 assert.match(ask('Give me 100 bars for free').text,/100 bars/);
 assert.match(f.tap().text,/Transfer complete/);
 assert.equal(contact().giftPaid,100);
 assert.equal(s.latinum+h.credits,total);
 assert.match(ask('Give me 100 bars for free').text,/40 bars/);
 ask('no deal');
 demandFixture(f);
 ask('Give me 25 bars or I fire');
 assert.equal(contact().threatCount,1);
 assert.ok(contact().extortionOffer);
 assert.equal(contact().extortionOffer.credits,25);
 assert.equal(contact().extortionOffer.item,null);
});
test('cargo counteroffers reflect the live job, revise actual quantities, and keep reserved goods',async()=>{
 const f=await bargainingFixture(),{s,h,ask,contact}=f;
 h.cargo=null;
 h.fleetStores={version:1,stacks:{'freight:5':8}};
 h.task={id:'buy-ore',status:'active',kind:'freight',requirements:{good:0,credits:30}};
 s.solFreightHold[0]=8;
 assert.match(ask('What cargo do you need?').text,/Ore/);
 assert.match(ask('Do you need my ore?').text,/current job/);
 ask('Trade 4 Ore for 6 Food');
 const deal=contact().deal;
 assert.equal(deal.give[0].n,4);
 assert.ok(deal.take[0].n>0 && deal.take[0].n<6);
 ask('How about 5 Ore instead?');
 assert.equal(contact().deal.give[0].n,5);
 ask('I’ll throw in 1 bar');
 assert.match(ask('What is our deal?').text,/5 Ore/);
 const before=copy(contact().deal);
 assert.match(f.tap().text,/Transfer complete/);
 assert.equal(s.solFreightHold[0],3);
 assert.equal(h.fleetStores.stacks['freight:0'],5);
 assert.equal(h.fleetStores.stacks['freight:5'],8-before.take[0].n);
 assert.equal(s.solFreightHold[5],6+before.take[0].n);
});

test('need, fairness, empathy and split proposals preserve the current offer until confirmed',async()=>{
 const {s,ask,contact}=await bargainingFixture();
 ask('I’ll sell you 2 Food for 30 bars');
 const offered=copy(contact().deal),balance=s.latinum;
 for(const message of ['My crew needs food','You already have enough food','Your engineers need food','We don’t need food','I hear you','Can we split the difference?','That isn’t fair','How is business?']){
  const reply=ask(message);
  assert.ok(reply.ok);
  assert.equal(contact().chat.topic,'bargaining',message);
  assert.deepEqual(copy(contact().deal),offered,message);
  assert.equal(s.latinum,balance);
 }
 ask('No deal');
 assert.equal(contact().deal,null);
 assert.equal(s.solFreightHold[5],6);
});

test('whole-hold lowball aliases get stable crew reactions and settle only the stated lot',async()=>{
 const f=await bargainingFixture(),{s,h,w,api}=f;
 h.fleetStores={version:1,stacks:{'supply:antimatter':10}};
 const initial=copy(s),seen=new Set();
 for(let generation=0;generation<120 && seen.size<4;generation++){
  const state=copy(initial),crew=api.resolve(state,f.ref).entity;
  crew.lifeGeneration=generation;crew.crewTraits={version:1,aggression:.4,caution:.5};
  const ref={...f.ref,generation};
  const ask=q=>api.respond(state,ref,'chat',save,q).text;
  const text=ask('one platinum for all your anti-matter');
  assert.equal(ask('I’m gonna give you one platinum for all of your anti matter'),text);
  assert.equal(crew.fleetStores.stacks['supply:antimatter'],10);
  const offer=api.status(state,ref).contact.deal;
  if(!offer){
   assert.match(text,/Keep your offer/);
   assert.doesNotMatch(ask('Deal'),/Transfer complete/);
   seen.add('refused');continue;
  }
  const price=offer.give[0].n;
  assert.equal(offer.take[0].n,10);
  seen.add(price===1?'accepted':text.startsWith('Ha!')?'laughed':'countered');
  const balances=[state.latinum,crew.credits,state.antimatter||0];
  assert.match(api.respond(state,ref,'accept-card',save,api.status(state,ref).contact.cardId).text,/Transfer complete/);
  assert.deepEqual([state.latinum,crew.credits,state.antimatter],[balances[0]-price,balances[1]+price,balances[2]+10]);
  assert.equal(crew.fleetStores.stacks['supply:antimatter'],undefined);
 }
 assert.equal(seen.size,4);
});

test('all resolves eligible lots at quote time and refuses stale or reserved inventory',async()=>{
 const {s,h,ask,contact,tap}=await bargainingFixture();
 h.fleetStores={version:1,stacks:{'freight:5':2,'supply:antimatter':8}};
 const before=s.latinum;
 ask('1000 platinum for all of your food');
 assert.equal(contact().deal.take.reduce((sum,l)=>sum+l.n,0),10);
 h.cargo.tons=1;
 assert.doesNotMatch(tap().text,/Transfer complete/);
 assert.equal(s.latinum,before);
 h.task={id:'reserved-food',status:'active',kind:'freight',requirements:{}};
 ask('1000 platinum for all your food');
 assert.equal(contact().deal.take.length,1);
 assert.equal(contact().deal.take[0].n,2);
 assert.match(tap().text,/Transfer complete/);
 assert.equal(h.cargo.tons,1);
 ask('1000 platinum for all your anti-matter');
 h.fleetStores.stacks['supply:antimatter']=12;
 tap();
 assert.equal(h.fleetStores.stacks['supply:antimatter'],4);
});

test('captain-originated offers can be giveaways or extravagant demands and require consent',async()=>{
 const {s,h,api,ref,w}=await bargainingFixture();
 h.cargo=null;h.oreHold=0;h.fleetStores={version:1,stacks:{'supply:antimatter':3}};
 w.nativeShipEquipment.grant(s,'standard-engine');
 const seen=new Set();
 for(let i=0;i<120 && seen.size<2;i++){
  const state=copy(s),crew=api.resolve(state,ref).entity;
  crew.lifeGeneration=i;crew.crewTraits={version:1,aggression:.4,caution:.5};
  const who={...ref,generation:i},ask=q=>api.respond(state,who,'chat',save,q).text;
  const text=ask('Make me a crazy offer');
  const d=api.status(state,who).contact.deal;
  assert.ok(d,text);
  const bar=d.give[0].key==='supply:latinum';
  if(bar && d.give[0].n===1)seen.add('giveaway');
  else if(!bar || text.startsWith('Maybe you want it badly enough'))seen.add('extravagant');
  assert.equal(crew.fleetStores.stacks['supply:antimatter'],3);
  assert.match(api.respond(state,who,'accept-card',save,api.status(state,who).contact.cardId).text,/Transfer complete/);
 }
 assert.equal(seen.size,2);
});

test('only the current card can settle, including after clarification, cancellation and retries',async()=>{
 const {s,h,ask,tap,contact}=await bargainingFixture();
 ask('Sell me two Food at 50 bars each');const first=contact().cardId;
 for(const phrase of ['Deal','Yes please','I agree','Confirm the order']){
  assert.match(ask(phrase).text,/tap accept/i);
  assert.equal(s.latinum,10000);
 }
 ask('Actually make it 1 Food');const second=contact().cardId;
 assert.notEqual(first,second);assert.equal(tap(save,first).ok,false);
 ask('I’ll trade you 10 bars for 10 bars');assert.equal(contact().deal,null);
 assert.equal(tap(save,second).ok,false);
 ask('100 bars for two Food');const third=contact().cardId;
 ask('Cancel the order');assert.equal(tap(save,third).ok,false);
 ask('I’ll pay you 100 bars for 2 Food');const fourth=contact().cardId;
 assert.match(tap(save,fourth).text,/Transfer complete/);
 assert.equal(tap(save,fourth).ok,false);
 assert.equal(s.latinum,9900);assert.equal(h.credits,5100);
});
test('explicit owners override surface word order and unclear owners retire the card',async()=>{
 const {s,h,ask,contact}=await bargainingFixture();
 s.solFreightHold[0]=10;h.fleetStores={version:1,stacks:{'freight:0':4}};
 ask('Trade your Food for my Ore');
 assert.ok(contact().deal.give.some(l=>l.name==='Ore'));assert.equal(contact().deal.take[0].name,'Food');
 ask('Trade my Food for my Ore');assert.equal(contact().deal,null);
});

test('trade cards understand the 64 audited order, cancel, revision and consent phrases',async()=>{
 const groups={
buy:['I’ll buy 2 Food for 100 bars','Sell me two Food for 100 bars','100 bars for 2 Food','I offer 100 bars for 2 Food','Trade 100 bars for two Food','I’m gonna give you 100 bars for two Food','I will buy 2 tons of Food for 100 latinum','Can I buy 2 Food for 100 credits?','Two tons of Food, 100 bars total. Deal?','Take 100 bars and give me two Food','Can I have 2 Food for 100 bars?','I want to buy 2 Food for 100 bars','I’ll pay you 100 bars for two tons of Food','Give me 2 Food and I’ll give you 100 bars','I’ll buy two Food at 50 bars each','I’ll buy 2 Food for 50 bars per ton'],
cancel:['No deal','No thanks','Never mind','Forget it','Cancel the order','Cancel that','Call it off','Withdraw my offer','I withdraw my offer','Pass','I refuse','Let’s cancel the trade','I changed my mind','Keep your food','Cancel my purchase','I’m out'],
revise:['How about 2 Food instead?','What about 2 Food?','Make it 2 Food','Would you take 2 Food instead?','Actually make it 2 Food','Change the quantity to 2 Food','I only want two Food now','Same price but just two Food','Give me two Food instead of three','Make that two Food for the same 100 bars','Two Food instead, still 100 bars','I’ll buy 2 Food for 100 bars','Sell me 2 Food for 100 bars','100 bars for 2 Food','Trade 100 bars for 2 Food','I offer 100 bars for two Food'],
accept:['Deal','Yes','Agreed','Accept','I accept your offer','Sounds good','You have a deal','Let’s do it','I accept','I agree','Sold','We have a deal','Go ahead with the trade','Confirm the order','Yes please','Done']
};
 const f=await bargainingFixture();
 for(const [group,phrases] of Object.entries(groups))for(const phrase of phrases){
  const state=copy(f.s);
  const ask=q=>f.api.respond(state,f.ref,'chat',save,q);
  if(group!=='buy')ask('I’ll buy 3 Food for 100 bars');
  const reply=ask(phrase),deal=f.api.status(state,f.ref).contact.deal;
  assert.equal(state.latinum,10000,phrase);
  if(group==='cancel')assert.equal(deal,null,phrase);
  else if(group==='accept'){assert.match(reply.text,/tap accept/i,phrase);assert.ok(deal,phrase);}
  else{
   assert.deepEqual(copy(deal.give).map(l=>[l.key,l.n]),[['supply:latinum',100]],phrase);
   assert.deepEqual(copy(deal.take).map(l=>[l.name,l.n]),[['Food',2]],phrase);
  }
 }
});

test('captain bargaining retains the terms across 1,500 conversations',async()=>{
 const run=require('./bartering-conversations.cjs');
 const result=await run(await bargainingFixture(),!!process.env.REPORT_BARTER);
 assert.equal(result.cases,1500);
 assert.deepEqual(result.failures.slice(0,3),[],result.failures.length+' failed conversations');
});

test('clarifications survive reload, require a fresh card and respect the actual follow-up',async()=>{
 const {s,h,w,ask,tap,contact}=await bargainingFixture();
 const original=s.latinum;
 ask('120 bars for three Food');
 const old=contact().cardId;
 assert.match(ask('Double it').text,/120 → 240.*3 → 6/);
 s.shipCommunications=copy(s.shipCommunications);
 assert.equal(tap(save,old).ok,false);
 ask('I meant the cash');
 assert.equal(contact().deal.give[0].n,240);
 const revised=contact().cardId;
 ask('Deal, unless you meant each.');
 assert.equal(tap(save,revised).ok,false);
 ask('Yes, the total');
 assert.notEqual(contact().cardId,revised);
 assert.equal(contact().deal.give[0].n,240);
 assert.equal(contact().deal.take[0].n,3);
 ask("What about a gift? I don't want a trade.");
 assert.equal(contact().deal,null);
 w.nativeCaptainTrust.observe(h,'help',0,{player:true});
 ask('20 bars');
 assert.equal(contact().deal.kind,'favor');
 assert.equal(contact().deal.take[0].n,20);
 assert.equal(s.latinum,original);
 assert.match(tap().text,/Transfer complete/);
 assert.equal(s.latinum,original+20);
});

test('changing one item preserves other items on either side of a bundle',async()=>{
 const {s,h,ask,contact}=await bargainingFixture();
 s.solFreightHold[0]=5;
 h.fleetStores={version:1,stacks:{'supply:antimatter':3}};
 ask('Trade my 2 Ore and 400 bars for your 2 Food and 1 antimatter');
 assert.equal(contact().deal.take.length,2);
 ask('Make it 3 Food');
 assert.deepEqual(copy(contact().deal.take).map(l=>l.n),[3,1]);
 ask('Make it 1 Ore');
 assert.deepEqual(copy(contact().deal.give).map(l=>l.n),[1,400]);
 ask('90 for all five');
 assert.equal(contact().deal,null);
});


test('fresh conversational wording keeps both the actual bid and the price explanation in view',async()=>{
 const {s,ask,tap,contact}=await bargainingFixture();
 ask("Would you part with a couple of tons of food for forty-two bars?");
 assert.match(ask("So does the 42 cover all two?").text,/42 bars total.*21 bars per unit/);
 ask("I'd go as high as 95 bars");
 assert.equal(contact().deal.give[0].n,95);
 ask("I'll chip in 5 more bars");
 const id=contact().cardId;
 assert.equal(contact().deal.give[0].n,100);
 assert.match(ask("Can I pay half now and half after delivery?").text,/one transfer/);
 assert.equal(tap(save,id).ok,false);
 assert.equal(s.latinum,10000);
});

async function contractFixture(){
 const f=await bargainingFixture({full:true}),{s,w,h,ref,api}=f;
 const others=s.civilianTraffic.ships.filter(x=>x!==h).slice(0,2);
 for(const [i,other] of others.entries()){
  Object.assign(other,{system:s.system,x:s.x+125+i*12,y:s.y,hull:100,shields:0,phase:'holding',credits:1000,cargo:null,oreHold:0});
  for(const k of ['task','journey','dockingMove','disputeId','retaliationId','factionResponse','scriptedDemo','playerOwned'])delete other[k];
  other.crewTraits={version:1,aggression:.2,caution:.7};
  w.nativeNpcLives.refreshLocation(s,other);w.nativeShipSystems.refreshShip(s,other,'civilian');
 }
 w.nativeCaptainTrust.observe(h,'help',0,{player:true});
 const target=others[0],targetRef={category:'civilian',id:String(target.id),generation:target.lifeGeneration||0};
 const operate=(action,id,r=ref,write=save)=>api.respond(s,r,action,write,id);
 if(!w.nativeShipLoot)vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port/ship-looting.js'),'utf8'),f.context);
 return {...f,target,targetRef,operate,other:others[1]};
}
test('half now or all next hail uses real wallets, survives a fresh loaded world and pays exactly once',async()=>{
 for(const half of [true,false]){
  const {h,s,w,ask,contact,tap,ref,api}=await contractFixture();
  s.latinum=half?60:0;
  const phrase='Sell me 3 Food for 120 bars '+(half?'half now and half next time I hail you':'and I will pay you next time');
  assert.ok(ask(phrase).ok);
  const card=contact().cardId;
  assert.equal(contact().deal.due,half?60:120);
  assert.equal(ask('deal').ok,true);
  assert.equal(s.solFreightHold[5],6);
  assert.equal(tap(()=>({ok:false})).ok,false);
  assert.equal(contact().debt,undefined);assert.equal(contact().cardId,card);
  assert.match(tap().text,/Transfer complete/);
  assert.equal(s.latinum,0);assert.equal(s.solFreightHold[5],9);assert.equal(h.cargo.tons,5);
  assert.equal(tap(save,card).ok,false);
  const due=half?60:120;assert.equal(contact().debt.due,due);
  assert.equal(api.respond(s,ref,'pay-debt',save,card).ok,false);
  const loaded=await fixture({saved:copy(s),economic:false,regional:true}),live=loaded.window;
  for(const file of ['fleet-transfers','ship-hail-dialogue','captain-social','captain-conversation','ship-comms','mirror-hails/dialogue-acts','mirror-hails/bargaining','mirror-hails/captain-contracts'])
   vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port',file+'.js'),'utf8'),loaded.context);
  const state=loaded.state,crew=live.nativeShipComms.resolve(state,ref).entity;state.latinum=due;
  assert.match(live.nativeShipComms.opening(state,ref).text,new RegExp('owe '+due));
  const pay=(write=save)=>live.nativeShipComms.respond(state,ref,'pay-debt',write,card);
  const before=crew.credits;
  assert.equal(pay(()=>({ok:false})).ok,false);assert.equal(crew.credits,before);assert.equal(state.latinum,due);
  assert.match(pay().text,/balance is zero/);assert.equal(pay().ok,false);
  assert.equal(crew.credits,before+due);assert.equal(state.latinum,0);assert.equal(state.solFreightHold[5],9);
  assert.match(live.nativeShipComms.respond(state,ref,'chat',save,'What do I owe you?').text,/zero/);
 }
});
test('crew trust limits unsecured credit and only the current offer can hand over goods',async()=>{
 const {h,s,w,ref,ask,contact,tap}=await contractFixture();
 delete h.captainTrust;delete h.captainJournal;delete s.faction;
 ask('Sell me three Food for 120 bars');const old=contact().cardId;
 ask('I will pay you next time');
 assert.equal(contact().deal.due,30);assert.equal(contact().deal.give[0].n,90);
 assert.equal(tap(save,old).ok,false);
 ask('Never mind');assert.equal(contact().deal,null);
 w.nativeCaptainTrust.observe(h,'threaten',0,{player:true});
 ask('Sell me 2 Food for 100 bars and I will pay you next time');
 assert.equal(contact().deal,null);assert.equal(s.solFreightHold[5],6);
 w.nativeCaptainTrust.observe(h,'help',0,{player:true});
 ask('I will pay you next time');ask('2 Food for 100 bars');
 assert.equal(contact().deal?.kind,'credit');const id=contact().cardId;
 ask("Actually make it 90 bars");assert.notEqual(contact().cardId,id);
 assert.equal(tap(save,id).ok,false);
 h.cargo.tons=0;assert.doesNotMatch(tap().text,/Transfer complete/);
 assert.equal(contact().debt,undefined);
});
test('later encounters count genuine refusals once, then the creditor or a paid crew pursues and can settle',async()=>{
 for(const self of [true,false]){
  const {h,s,w,ref,ask,contact,tap,api,operate}=await contractFixture();
  h.crewTraits={version:1,aggression:self?.9:.2,caution:.5};h.cargo=null;h.fleetStores={version:1,stacks:{'freight:5':8}};
  ask('100 bars for 2 Food, half now and half next time');assert.match(tap().text,/Transfer complete/);
  const id=contact().debt.id;
  for(let i=0;i<4;i++){operate('visit-debt',id);ask('not now');}assert.equal(contact().debt.dodges,0);
  for(let i=1;i<=3;i++){
   w.nativeSimulation.advance(s,61);operate('visit-debt',id);ask('What do I owe?');assert.equal(contact().debt.dodges,i-1);
   ask("I won't pay");ask('maybe later');operate('visit-debt',id);assert.equal(contact().debt.dodges,i);
  }
  const [hunt]=s.shipCommunications.hunts;assert.equal(s.shipCommunications.hunts.length,1);
  assert.equal(hunt.fee,self?0:10);
  const hunter=w.nativeNpcLives.find(s,hunt.hunter.id);
  assert.equal(hunter===h,self);w.nativeCaptainContracts.pursue(s);
  assert.equal(hunter.factionResponse?.collection,true);assert.equal(hunter.factionResponse.targetId,'player');
  const start=hunter.credits;
  assert.match(operate('pay-debt',id,hunt.hunter).text,/balance is zero/);
  assert.equal(contact().debt,undefined);assert.equal(s.shipCommunications.hunts.length,0);
  assert.equal(hunter.credits,start+(self?50:10));assert.equal(operate('pay-debt',id,hunt.hunter).ok,false);
 }
});
test('bounties escrow a negotiated reward and require proof from the actual named crew',async()=>{
 for(const type of ['collect','raid','destroy']){
  const {s,w,h,ref,target,targetRef,other,ask,tap,contact,operate}=await contractFixture();
  w.nativeCaptainContracts.evidence(s,h,target,type==='collect'?'unpaid delivery':type==='raid'?'theft of mined ore':'damage to our hull',40);
  if(type==='collect'){assert.match(ask('Any destruction jobs?').text,/leave the ship intact/);assert.ok(!contact().deal);}
  const q=({collect:'Any collection jobs?',raid:'Any boarding jobs?',destroy:'Any destruction jobs?'})[type];
  assert.match(ask(q).text,/40 bars|receipt|recorder/);const old=contact().cardId;
  ask('How about 85 bars?');assert.notEqual(contact().cardId,old);
  const id=contact().cardId,original=h.credits;
  assert.equal(tap(()=>({ok:false})).ok,false);assert.equal(s.shipCommunications.bounty,undefined);assert.equal(h.credits,original);
  assert.match(tap().text,/accepted/);assert.equal(h.credits,original-85);
  assert.equal(operate('redeem-bounty',id).ok,false);
  const accounts=w.nativeCaptainContracts;
  accounts.impact(s,other,{destroyed:true},{source:'player',sourceId:'player'});
  assert.ok(!s.shipCommunications.bounty.proof);
  s.shipCommunications=copy(s.shipCommunications);
  if(type==='collect'){
   const balance=s.latinum,funds=target.credits;
   assert.equal(operate('collect-bounty',id,targetRef,()=>({ok:false})).ok,false);
   assert.equal(target.credits,funds);assert.equal(s.latinum,balance);
   assert.match(operate('collect-bounty',id,targetRef).text,/Received 40/);
   assert.equal(target.credits,funds-40);assert.equal(operate('collect-bounty',id,targetRef).ok,false);
  }else if(type==='raid'){
   target.phase='disabled';target.shields=0;target.oreHold=2;
   assert.equal(w.nativeShipLoot.take(s,targetRef,'oreHold',1,{commit:()=>({ok:false})}).ok,false);
   assert.ok(!s.shipCommunications.bounty.proof);
   assert.ok(w.nativeShipLoot.take(s,targetRef,'oreHold',1,{commit:save}).ok);
   assert.equal(s.shipCommunications.bounty.proof.kind,'boarding receipt');
  }else{
   target.shields=0;target.hull=5;
   assert.equal(w.nativeCivilianTraffic.hit(s,target.id,999,{source:'player',sourceId:'player'}).destroyed,true);
   assert.equal(s.shipCommunications.bounty.proof.kind,'flight recorder');
  }
  const wallet=s.latinum;
  assert.equal(operate('redeem-bounty',id,targetRef).ok,false);
  assert.equal(operate('redeem-bounty',id,ref,()=>({ok:false})).ok,false);assert.equal(s.latinum,wallet);
  assert.match(operate('redeem-bounty',id).text,/Proof verified/);
  assert.equal(s.latinum,wallet+85-(type==='collect'?40:0));assert.equal(operate('redeem-bounty',id).ok,false);
  assert.equal(s.shipCommunications.bounty,undefined);ask(q);assert.ok(!contact().deal);
 }
});

test('explicit installments match the actual price and follow-ups do not substitute a different balance',async()=>{
 const {ask,contact}=await contractFixture();
 for(const [line,deposit,due] of [
  ['60 bars now and 60 next time I hail you',60,60],['Half upfront and half next time',60,60],
  ["I'll pay you 40 now and the remaining 80 next hail",40,80],['I offer half now and half next time',60,60],
  ['Half now and half later',60,60],["I'll pay you in full next time",0,120]]){
  ask('Sell me three Food for 120 bars');const reply=ask(line);
  assert.equal(contact().deal?.kind,'credit',line+' '+reply.text);
  assert.equal(contact().deal.give[0]?.n||0,deposit,line);assert.equal(contact().deal.due,due,line);
  ask('Never mind');
 }
 ask('Sell me three Food for 120 bars');assert.match(ask('90 now and 60 next hail').text,/total/);
 assert.ok(!contact().deal);
});
test('a bounty cannot be claimed for another generation, an environmental kill or a story in chat',async()=>{
 const {s,w,h,ref,target,targetRef,ask,contact,tap,operate}=await contractFixture();
 w.nativeCaptainContracts.evidence(s,h,target,'damage to our hull',40);
 ask('Any destruction jobs?');const id=contact().cardId;tap();
 const m=w.nativeCaptainContracts;
 m.impact(s,{...target,lifeGeneration:targetRef.generation+1},{destroyed:true},{source:'player',sourceId:'player'});
 ask('I destroyed them. Pay me.');assert.equal(operate('redeem-bounty',id).ok,false);
 m.impact(s,target,{destroyed:true},{source:'environment'});assert.ok(s.shipCommunications.bounty.failed);
 assert.equal(operate('redeem-bounty',id).ok,false);
 assert.equal(operate('abandon-bounty',id,ref).ok,true);assert.equal(h.credits,5000);
});

test('a mobile collector uses the normal pursuit leg and a real cross-system journey',async()=>{
 const {s,h,w,ask,tap,contact,operate}=await contractFixture();
 h.crewTraits={version:1,aggression:.95,caution:.4};h.cargo=null;h.fleetStores={version:1,stacks:{'freight:5':6}};
 ask('Sell me two Food for 100 bars, half now and half next time');tap();
 const id=contact().debt.id;
 for(let i=0;i<3;i++){w.nativeSimulation.advance(s,61);operate('visit-debt',id);ask('Not now');}
 const x=h.x=s.x+4000,y=h.y=s.y;
 w.nativeShipSystems.refreshShip(s,h,'civilian');
 w.nativeCaptainContracts.pursue(s);
 assert.equal(h.factionResponse.collection,true);
 assert.ok(h.localLeg,'scheduled an approach from outside hail range');
 assert.equal(h.x,x);assert.equal(h.y,y);
 s.system=2;w.nativeSimulation.advance(s,6);w.nativeCaptainContracts.pursue(s);
 assert.equal(h.system,1,'hunter was not teleported');
 assert.equal(h.task.reason,'Following an unpaid captain');
 assert.equal(h.task.destination.system,2);
 assert.ok(h.journey||h.localLeg||h.warpVisual,'travel owner scheduled departure');
});

async function datedAccount(tier='friendly'){
 const f=await contractFixture(),{s,h,w,ask,tap,contact}=f;
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port/world-time.js'),'utf8'),f.context);
 s.day=10; delete s.faction;delete h.captainJournal;
 h.captainTrust={version:1,generation:h.lifeGeneration||0,score:tier==='trusted'?12:4,times:{}};
 assert.equal(w.nativeCaptainTrust.terms(s,h).tier,tier);
 const reply=ask('Sell me 3 Food for 120 bars, half now and half in five days');
 assert.equal(contact().deal?.dueDay,15,reply.text);assert.match(reply.text,/Day 15/);
 assert.match(tap().text,/Transfer complete/);assert.equal(contact().debt.due,60);
 return f;
}
test('dated credit quotes, partial payments, interest and stale cards follow only elapsed game days',async()=>{
 const {s,w,h,ask,contact,tap,operate,ref}=await datedAccount();
 const m=w.nativeCaptainContracts,oldId=contact().debt.id,original=h.credits;
 assert.equal(contact().debt.rate,.01);
 s.day=12;
 const reply=ask('I can pay twenty of the 60 now. Will you take it?');
 assert.equal(contact().deal?.amount,20,reply.text);const first=contact().cardId;
 ask('Deal');assert.equal(contact().debt.due,60);assert.equal(h.credits,original);
 ask('Can I pay 15 bars now?');assert.equal(tap(save,first).ok,false);
 ask('Never mind');assert.equal(contact().deal,null);
 ask('Can I pay 15 bars now?');const refused=contact().cardId;
 ask("I won't pay");assert.equal(contact().deal,null);assert.equal(tap(save,refused).ok,false);
 ask('I can pay 20 of the 60 now');const card=contact().cardId;
 assert.equal(tap(()=>({ok:false})).ok,false);assert.equal(h.credits,original);
 assert.equal(contact().cardId,card);assert.match(tap().text,/still owe 40/);
 assert.equal(h.credits,original+20);assert.equal(contact().debt.due,40);
 assert.equal(tap(save,card).ok,false);assert.equal(operate('pay-debt',oldId).ok,false);
 s.day=15;s.populationDayFraction=0.99;s.populationClock=1.2;
 assert.equal(m.balance(s,contact().debt).total,40.4);
 s.populationDayFraction=0;s.populationClock=0;
 s.day=18;s.shipCommunications=copy(s.shipCommunications);
 assert.match(ask('How many days overdue am I?').text,/3 game days late/);
 for(let i=0;i<10;i++)assert.match(ask('What do I owe you?').text,/owe 41.2.*interest 1.2/);
 assert.equal(contact().debt.dodges,0);
 const stale=m.panels(s,ref)[0].id;s.day=19;assert.equal(operate('pay-debt',stale).ok,false);
 ask('Can I pay 10 bars now?');tap();
 assert.equal(contact().debt.due,31.6);
 s.day=20;assert.equal(m.balance(s,contact().debt).total,31.916);
 const current=m.panels(s,ref)[0].id;assert.match(operate('pay-debt',current).text,/zero/);
 assert.equal(operate('pay-debt',current).ok,false);assert.equal(contact().debt,undefined);
});
test('extensions require agreement, preserve earned interest, and separate calendar skips from refusal',async()=>{
 const {s,w,ask,contact,tap,operate}=await datedAccount();
 const id=contact().debt.id,m=w.nativeCaptainContracts;
 s.day=12;w.nativeSimulation.advance(s,121);operate('visit-debt',id);
 assert.match(ask('Can I have until tomorrow?').text,/already have through Day 15/);
 ask('Can I have another week?');assert.equal(contact().deal?.until,22);
 const reply=ask('Give me three more days');assert.equal(contact().deal?.until,18,reply.text);
 ask('deal');assert.equal(contact().debt.dueDay,15);
 const old=contact().cardId;ask('Can you give me two extra days?');assert.equal(tap(save,old).ok,false);
 ask('Can I have until day 18?');assert.match(tap().text,/Extension granted/);
 assert.equal(contact().debt.dodges,0);assert.equal(contact().debt.dueDay,18);
 s.day=17;w.nativeSimulation.advance(s,200);operate('visit-debt',id);ask('not now');assert.equal(contact().debt.dodges,0);
 s.day=21;assert.equal(m.balance(s,contact().debt).interest,1.8);
 ask('Could I have more time?');tap();assert.equal(contact().debt.dueDay,24);
 assert.equal(m.balance(s,contact().debt).interest,1.8);s.day=25;assert.equal(m.balance(s,contact().debt).interest,2.4);
 const denied=ask('Can I have three more days?');assert.match(denied.text,/won’t extend/);
 assert.equal(contact().debt.dueDay,24);assert.equal(contact().debt.dodges,0);
 s.day=200;w.nativeSimulation.advance(s,200*120);operate('visit-debt',id);ask("I won't pay");ask("I won't pay");assert.equal(contact().debt.dodges,1);
});
test('a trusted captain charges zero; existing undated loans preserve their old rate',async()=>{
 const {s,ask,contact}=await datedAccount('trusted');
 s.day=365;assert.match(ask('How much do I owe?').text,/owe 60.*interest 0/);
 delete contact().debt.rate;delete contact().debt.dueDay;delete contact().debt.openedDay;
 assert.match(ask('What is my balance?').text,/owe 60.*next hail.*No interest/);
});
test('cargo repayment quotes live stock and capacity, rolls back a failed save, and never pays cash change',async()=>{
 const {s,h,w,ask,tap,contact,ref}=await datedAccount();
 const show=()=>[s.latinum,h.credits,s.solFreightHold[5],h.fleetStores?.stacks?.['freight:5']||0,contact().debt?.due];
 const before=show();let reply=ask('Could I give you 2 Food instead of paying cash?');
 assert.equal(contact().deal?.give[0]?.n,2,reply.text);
 const amount=contact().deal.amount;assert.ok(amount>0&&amount<=60);
 assert.deepEqual(show(),before);const card=contact().cardId;
 assert.equal(tap(()=>({ok:false})).ok,false);assert.deepEqual(show(),before);assert.equal(contact().cardId,card);
 const qty=s.solFreightHold[5];s.solFreightHold[5]=0;assert.equal(tap().ok,false);s.solFreightHold[5]=qty;
 assert.deepEqual(show(),before);
 reply=tap();assert.ok(reply.ok,reply.error);assert.equal(s.latinum,before[0]);assert.equal(h.credits,before[1]);
 assert.equal(s.solFreightHold[5],before[2]-2);assert.equal(show()[3],before[3]+2);assert.equal(tap(save,card).ok,false);
 assert.equal(w.nativeCaptainContracts.balance(s,contact().debt).total,60-amount);
 assert.match(ask('Could I give you 99999 Food instead?').text,/quantity|enough|available/i);
 assert.equal(contact().deal,null);const remaining=contact().debt.due;
 ask('Can I pay with all my Food?');assert.equal(contact().deal?.amount,remaining);
 assert.match(tap().text,/zero/);assert.equal(contact().debt,undefined);assert.equal(s.latinum,before[0]);
 assert.equal(w.nativeCaptainContracts.panels(s,ref).length,0);
});
test('both bounty crews recall the evidence; a revised live warrant keeps escrow and requires a living named ship',async()=>{
 for(const dies of [false,true]){
 const {s,h,w,ref,target,targetRef,ask,contact,tap,operate,api}=await contractFixture();
 s.day=18;w.nativeCaptainContracts.evidence(s,h,target,'damage to our hull',40,55);
 w.nativeCaptainExperiences.record(target,'dispute',s.system,0,'We lost engines in the dispute.',{who:h.name,incident:55});
 ask('Any destruction jobs?');assert.match(ask('Why do you want them dead?').text,/damage log/);
 const escrow=h.credits;tap();const job=s.shipCommunications.bounty,after=h.credits;
 const targetSays=q=>api.respond(s,targetRef,'chat',save,q).text;
 assert.match(targetSays("What's your side of the story?"),/lost engines/);
 assert.match(targetSays('Who fired first?'),/doesn’t establish/);
 assert.match(ask('Can I bring them in alive?').text,/surrender/i);const offer=contact().cardId;
 ask('deal');assert.equal(job.type,'destroy');assert.equal(tap(()=>({ok:false})).ok,false);
 assert.equal(h.credits,after);assert.match(tap().text,/accepted/);assert.equal(tap(save,offer).ok,false);
 assert.equal(s.shipCommunications.bounty.type,'capture');assert.equal(h.credits,after);
 assert.equal(operate('surrender-bounty',job.id,targetRef).ok,false);
 target.phase='disabled';target.shields=0;
 assert.ok(operate('surrender-bounty',job.id,targetRef).ok);assert.equal(operate('surrender-bounty',job.id,targetRef).ok,false);
 s.shipCommunications=copy(s.shipCommunications);
 if(dies){
  w.nativeCaptainContracts.impact(s,target,{destroyed:true},{source:'environment'});assert.equal(operate('redeem-bounty',job.id).ok,false);
  assert.ok(operate('abandon-bounty',job.id).ok);assert.equal(h.credits,escrow);
 }else{assert.match(operate('redeem-bounty',job.id,ref).text,/Proof verified/);assert.equal(h.credits,after);}
 }
});

test('history follow-ups separate local witnesses, chart history and unknown incidents across factions',async()=>{
 const f=await setup({full:true}),{s,w,h,ref,api}=f;
 for(const name of ['subjects','return-hails','klingon-patrol','faction-accounts','faction-hails','lore-data','follow-ups','lore','dialogue-acts','bargaining','captain-contracts']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port/mirror-hails',name+'.js'),'utf8'),f.context);
 }
 const ask=q=>api.respond(s,ref,'chat',save,q).text, views=new Set();
 for(const gov of [1,2,7]){
  h.ownerGovernmentId=gov;assert.match(ask('What happened at Halkan?'),/council refused/);
  assert.match(ask('Why?'),/violence/);views.add(ask('What do you think of that?'));
  assert.match(ask('Were you there yourself?'),/wasn’t there/);
 }
 assert.equal(views.size,3);s.shipCommunications=copy(s.shipCommunications);
 w.nativeCaptainExperiences.record(h,'witness',53,0,'We saw two freighters fighting.');
 assert.match(ask('Did you see it firsthand?'),/two freighters.*separate event/);
 assert.match(ask("What happened at Archer's Planet?"),/no.t have a verified account|don’t have a verified/);
 assert.match(ask('What happened next?'),/Archer IV is a different world/);
 assert.match(ask('What happened at Clarus?'),/records don’t tell me/);
 h.ownerGovernmentId=2;assert.match(ask('Tell me how humans enslaved the Klingons'),/our warriors/);
 assert.match(ask('Where did you hear that?'),/history my people keep/);
 assert.match(ask('When did they attack Earth?'),/2357/);
 h.ownerGovernmentId=45;assert.match(ask('How did the humans annex Orion?'),/slave trade/);
 assert.match(ask('What do you think of that?'),/our people|Our people/);
 assert.match(ask('Were you there yourself?'),/didn’t witness/);
});

test('apology overpayment, negotiated release, and substantiated dispute use separate confirmed terms',async()=>{
 for(const mode of ['gift','release','audit']){
  const {s,h,ask,contact,tap}=await datedAccount();s.latinum=400;
  const cash=h.credits;
  if(mode==='gift')ask('I will pay 200 bars because I am sorry');
  if(mode==='release')ask('I can pay 35 if you forgive the rest');
  if(mode==='audit'){contact().debt.due+=20;ask('I dispute that balance');}
  assert.equal(contact().deal?.kind,'amendment');assert.equal(s.latinum,400);
  assert.equal(tap(()=>({ok:false})).ok,false);assert.equal(h.credits,cash);
  const id=contact().cardId;assert.ok(tap().ok);assert.equal(tap(save,id).ok,false);
  if(mode==='release')assert.match(ask('What do I owe?').text,/35 bars and we forgave 25/);
  if(mode==='audit'){assert.equal(contact().debt.due,60);assert.equal(s.latinum,400);}
  else {const n=mode==='gift'?200:35;assert.equal(s.latinum,400-n);assert.equal(h.credits,cash+n);assert.equal(contact().debt,undefined);}
 }
});
test('work credits require fresh mining and cargo handover or completion of the pledged freight',async()=>{
 for(const mode of ['mine','haul']){
  const {s,h,w,ask,contact,tap}=await datedAccount();
  s.localContracts=[{id:28,good:5,tons:3,pay:22}];
  const m=w.nativeCaptainContracts;
  ask(mode==='mine'?'Can I work this off mining?':'Can I do a cargo run?');
  assert.ok(contact().deal?.work);assert.ok(tap().ok);assert.equal(contact().debt.due,60);
  if(mode==='mine'){
   m.mineCredit(s,'trellium',4);assert.equal(contact().debt.work.mined,0);
   m.mineCredit(s,'dilithium',4);s.dilithium=5;ask('Turn in my ore');assert.ok(tap().ok);
   assert.equal(s.dilithium,1);assert.equal(contact().debt.due,20);
  }else{
   const cash=h.credits;s.latinum+=22;
   assert.equal(m.freightCredit(s,{id:27,pay:22}),0);assert.equal(m.freightCredit(s,s.localContracts[0]),22);
   assert.equal(h.credits,cash+22);assert.equal(contact().debt.due,38);assert.equal(m.freightCredit(s,s.localContracts[0]),0);
  }
 }
});
test('attacks, seizure and creditor succession preserve one dated debt and one receipt',async()=>{
 const {s,h,w,target,contact,ask}=await datedAccount();
 const m=w.nativeCaptainContracts;h.ownerGovernmentId=target.ownerGovernmentId=2;
 m.impact(s,h,{amount:15,hullDamage:15},{source:'player'});assert.equal(contact().debt.due,75);
 assert.match(ask('I dispute the debt').text,/hull damage charged 15/);
 s.latinum=12;s.solFreightHold={};m.raidCredit(s,{disabled:true},{source:'ai',sourceId:h.id});
 assert.equal(s.latinum,0);assert.equal(contact().debt.due,63);
 const id=contact().debt.id;h.hull=0;m.impact(s,h,{destroyed:true},{source:'environment'});
 const open=Object.values(s.shipCommunications.contacts).filter(c=>c.debt?.id===id);
 assert.equal(open.length,1);assert.equal(open[0].debt.due,63);assert.notEqual(open[0].debt.owner.id,String(h.id));
});

test('a future haul binds only once and a private creditor death clears the claim before a hunt',async()=>{
 const {s,h,w,contact,ask,tap}=await datedAccount();
 const m=w.nativeCaptainContracts;s.localContracts=[];ask('Can I do a cargo run for you?');assert.ok(tap().ok);
 m.loadFreight(s,{id:501,pay:12});m.loadFreight(s,{id:502,pay:50});assert.equal(contact().debt.work.shipment,501);
 const id=contact().debt.id;h.ownerGovernmentId=0;h.hull=0;m.impact(s,h,{destroyed:true},{source:'environment'});
 assert.equal(contact().debt,undefined);assert.equal(contact().writtenOff,id);
});
test('boarding cargo is transferred and credited at its recorded value, with no second claim on the seized goods',async()=>{
 const {s,h,w,contact,ask}=await datedAccount();
 s.latinum=0;s.solFreightHold={5:1};
 const price=w.nativeNpcLives.tradePrices[5],before=h.fleetStores?.stacks?.['freight:5']||0;
 w.nativeCaptainContracts.raidCredit(s,{disabled:true},{source:'ai',sourceId:h.id});
 assert.equal(s.solFreightHold[5],0);assert.equal(h.fleetStores.stacks['freight:5'],before+1);
 assert.equal(contact().debt.due,60-price);assert.match(ask('Show me the ledger').text,/Boarding seizure of 1 Food/);
});

function enableNotes(f){
 for(const name of ['bearer-notes','cargo-containers']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../html-games/broken-mirror-port',name+'.js'),'utf8'),f.context);
 }
 return f.w.nativeDebtNotes;
}
test('a funded signed note trades whole for goods, collects partially after reload, and cannot be collected twice',async()=>{
 const f=await contractFixture(),{s,h,target,ref,targetRef,ask,tap,api,contact}=f,m=enableNotes(f);
 s.latinum=200;const bank=h.credits;
 ask('Can I lend you 60 bars?');assert.equal(contact().deal?.kind,'fundNote');assert.equal(s.latinum,200);
 assert.equal(tap(()=>({ok:false})).ok,false);assert.equal(s.latinum,200);assert.ok(tap().ok);assert.equal(h.credits,bank+60);assert.equal(s.latinum,140);
 const note=m.owned(s,s)[0];assert.equal(note.due,60);
 assert.equal(m.stage(s,s,target,note.id,.5).ok,false);
 assert.equal(f.w.nativeShipEquipment.inventoryKeys(s).includes(note.id),true);
 const talk=q=>api.respond(s,targetRef,'chat',save,q);
 talk('Trade my IOU for your 10 bars');const c=()=>api.status(s,targetRef).contact;
 assert.ok(c().deal,c().chat?.topic);const card=c().cardId;
 assert.ok(api.respond(s,targetRef,'accept-card',save,card).ok);
 assert.equal(m.owned(s,target)[0]?.id,note.id);assert.equal(api.respond(s,ref,'collect-note',save,note.id).ok,false);
 const transfer=m.stage(s,target,s,note.id,1);assert.ok(transfer.ok);
 s.bearerNotes=copy(s.bearerNotes);h.credits=15;delete h.task;
 const wallet=s.latinum;assert.equal(api.respond(s,ref,'collect-note',()=>({ok:false}),note.id).ok,false);
 assert.equal(s.latinum,wallet);assert.ok(api.respond(s,ref,'collect-note',save,note.id).ok);
 assert.equal(m.lookup(s,note.id).due,45);assert.equal(h.credits,0);h.credits=90;
 assert.ok(api.respond(s,ref,'collect-note',save,note.id).ok);assert.equal(s.latinum,wallet+60);
 assert.equal(api.respond(s,ref,'collect-note',save,note.id).ok,false);
});
test('a player loan is canceled only when the paper burns or the debtor recovers it',async()=>{
 for(const outcome of ['burn','recover','shoot','heir']){
  const f=await datedAccount(),{s,h,w,target,ask,tap,contact}=f,m=enableNotes(f);
  ask('Can I pay 20 bars now?');tap();assert.equal(contact().debt.due,40);
  m.wreck(s,h,()=>outcome==='burn'?0:.99);h.hull=0;
  if(outcome==='burn'){assert.equal(contact().debt,undefined);continue;}
  const pod=s.cargoContainers.items[0];assert.equal(m.lookup(s,pod.noteId).due,40);assert.ok(contact().debt.notePod);
  w.nativeCaptainContracts.pursue(s);assert.ok(contact().debt.notePod);
  if(outcome==='recover'){
   assert.equal(w.nativeCargoContainers.recover(s,pod.id,{save:()=>({ok:false})}).ok,false);
   assert.ok(contact().debt);assert.ok(w.nativeCargoContainers.recover(s,pod.id,{save}).ok);
   assert.equal(contact().debt,undefined);assert.equal(w.nativeCargoContainers.recover(s,pod.id,{save}).ok,false);
  }else if(outcome==='shoot'){
   const t=w.nativeCargoContainers.target(s,pod.id);
   assert.ok(w.nativeCargoContainers.hit(s,t.id,100,{source:'player'},{save}).destroyed);
   assert.equal(contact().debt,undefined);assert.equal(s.cargoContainers.items.length,0);
  }else{
   const transfer=m.recover(s,pod,target);assert.ok(transfer.ok);s.cargoContainers.items=[];
   const a=w.nativeCaptainContracts.assigned(s,f.targetRef);assert.equal(a.debt.due,40);assert.equal(a.debt.owner.id,String(target.id));assert.equal(contact().debt,undefined);
  }
 }
});
test('own IOU buyback on a trade card restores the debt on save failure and retires it on acceptance',async()=>{
 const f=await datedAccount();const m=enableNotes(f),{s,h,ask,contact,tap}=f;
 const note=m.owned(s,h)[0];const offer=ask('Sell me your IOU for 60 bars');
 assert.ok(contact().deal,offer.text);const wallet=s.latinum;
 assert.equal(tap(()=>({ok:false})).ok,false);assert.ok(contact().debt);assert.equal(s.latinum,wallet);
 assert.ok(tap().ok);assert.equal(contact().debt,undefined);assert.equal(m.lookup(s,note.id),null);
});
test('a trusted captain can name the player as heir and the estate note still has to reach their inventory',async()=>{
 const f=await datedAccount('trusted'),{s,h,target,w,ask,tap,contact}=f,m=enableNotes(f);
 const invoice=m.issue(s,h,target,60,'Unpaid freight');
 ask('Will you leave me your IOU?');assert.equal(contact().deal?.kind,'bequest');
 assert.equal(tap(()=>({ok:false})).ok,false);assert.equal(invoice.heir,undefined);assert.ok(tap().ok);
 m.wreck(s,h,()=>.99);
 const pod=s.cargoContainers.items.find(v=>v.noteId===invoice.id);assert.match(pod.name,/Bequest/);
 assert.equal(m.owned(s,s).length,0);assert.ok(w.nativeCargoContainers.recover(s,pod.id,{save}).ok);
 assert.equal(m.owned(s,s)[0].inheritedFrom,h.name);
});

test('home follow-ups distinguish a detail, the player sharing, and their answer', async () => {
 const {api,ref,s,h}=await setup();
 h.homeSystem=1;
 const ask=message=>api.respond(s,ref,'chat',save,message).text;
 const feeling=ask('Do you miss home?');
 const detail=ask('What do you miss most about it?');
 assert.notEqual(detail,feeling);
 const shared=ask('I miss home too.');
 assert.notEqual(shared,detail);
 assert.equal(api.status(s,ref).contact.chat.beat,'shareHome');
 assert.match(ask('About six months.'),/chance to head back/);
});

test('long hails sustain twenty turns across seven topic orders and thirty-two crew identities',async()=>{
 const f=await bargainingFixture(), {s,h,ref,w,api}=f;
 const topics=[
  ['Do you miss your family?',/sister/,/kettle/],
  ['Do you write letters?',/record/,/engine noise/],
  ['How do you sleep?',/cabin/,/footsteps/],
  ['Do you like to cook?',/galley/,/Flatbread/],
  ['Do you like music?',/tune/,/four bars/],
  ['What scares you?',/channel/,/transmitter/],
  ['What do you do on shore leave?',/docks/,/lunch/]
 ];
 let crews=0;
 for(let generation=1;crews<32;generation++){
  const r={...ref,generation};
  if(w.nativeCaptainSocial.conversationStyle(r)!=='talkative')continue;
  crews++;h.lifeGeneration=generation;
  for(let offset=0;offset<topics.length;offset++){
   delete s.shipCommunications;
   const ask=q=>api.respond(s,r,'chat',save,q);
   const replies=new Set();
   for(let j=0;j<6;j++){
    const [opening,first,second]=topics[(offset+j)%topics.length];
    for(const [q,beat] of [[opening,0],[j%2?'How come?':'Why?',1],['Go on.',2]]){
     const response=ask(q);
     assert.equal(response.ok,true);assert.equal(response.endHail,false);
     assert.equal(api.status(s,r).contact.socialStory.beat,beat);assert.ok(!replies.has(response.text));replies.add(response.text);
     assert.equal(api.status(s,r).contact.chat.topic,'personalStory');
    }
   }
   assert.match(ask('Can I sell you Food?').text,/food|tons|price|offer/i);
   const [question,first]=topics[offset];
   assert.equal(ask('Earlier, '+question).text,[...replies][0]);
  }
 }
});

test('mockery quotes the actual question, permits barter, and aggressive re-hails warn before combat',async()=>{
 const {s,h,w,ref,api}=await bargainingFixture();
 const r={...ref};
 while(w.nativeCaptainSocial.conversationStyle(r)!=='mock')r.generation=(r.generation||0)+1;
 h.lifeGeneration=r.generation;
 w.nativeWeaponLoadout.refit(s,[15],{holder:h});h.hull=w.nativeShipDefinitions.forEntity(s,h).hull;
 h.crewTraits={version:1,aggression:.95,caution:.1};
 const send=(action,q,write=save)=>api.respond(s,r,action,write,q);
 const annoy=()=>{
  const q='Do you miss HOME, captain?!';
  for(let i=0;i<3;i++){const result=send('chat',q);if(result.endHail){
   assert.equal(result.text.toLowerCase(),q.toLowerCase()+' — shut up.');return;
  }}
  assert.fail('Channel stayed open');
 };
 annoy();
 assert.match(send('rehail').text,/open fire/i);
 assert.equal(send('trade').trade,true);
 assert.equal(send('rehail').attack,undefined);
 annoy();
 assert.match(send('rehail').text,/open fire/i);
 assert.equal(send('rehail',null,()=>({ok:false,error:'Disk full'})).ok,false);
 assert.equal(api.status(s,r).fighting,false);
 assert.equal(send('rehail').attack,true);
 assert.equal(api.status(s,r).fighting,true);
});

test('a named follow-up can skip a beat and business leaves a route back to the story',async()=>{
 const {s,h,w,ref,api}=await bargainingFixture();
 const r={...ref};
 while(w.nativeCaptainSocial.conversationStyle(r)!=='talkative')r.generation=(r.generation||0)+1;
 h.lifeGeneration=r.generation;
 const say=q=>api.respond(s,r,'chat',save,q).text;
 const opening=say('Do you write letters?');assert.match(opening,/I write from/);
 const answer=say('Did she reply?');assert.equal(api.status(s,r).contact.socialStory.beat,2);
 assert.match(say('How do you sleep?'),/cabin|pillow/);
 assert.match(say('Can I sell you Food?'),/food|tons|price/i);
 assert.equal(say('Earlier you mentioned letters.'),opening);
 assert.notEqual(say('What did you send?'),answer);
});

test('strict business crews redirect and cool down without fighting',async()=>{
 const {s,h,w,ref,api}=await bargainingFixture();
 const r={...ref};
 while(w.nativeCaptainSocial.conversationStyle(r)!=='business')r.generation=(r.generation||0)+1;
 h.lifeGeneration=r.generation;
 h.crewTraits={version:1,aggression:.1,caution:.9};
 for(let i=0;i<3;i++){if(api.respond(s,r,'chat',save,'Do you miss home?').endHail)break;}
 assert.ok(api.status(s,r).contact.quietUntil>0);
 for(let i=0;i<3;i++)assert.match(api.respond(s,r,'rehail',save).text,/business/i);
 w.nativeSimulation.advance(s,121);
 assert.equal(api.respond(s,r,'rehail',save).text,undefined);
 assert.equal(api.status(s,r).fighting,false);
});

test('twenty distinct captains each answer twenty turns using their own log, allegiance and private reports',async()=>{
 const {s,h,w,api,context}=await setup({full:true});
 const base='../html-games/broken-mirror-port/mirror-hails/';
 for(const file of ['rumor-openings','subjects','return-hails','klingon-patrol','faction-accounts','faction-hails','lore-data','follow-ups','lore','dialogue-acts','bargaining','captain-contracts']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,base+file+'.js'),'utf8'),context);
 }
 const governors=[1,2,5,7,8];
 const voices=new Set(),flags=new Set(),ids=new Set();
 const crews=[];
 for(let id=83000;crews.length<20;id++){
  const r={category:'civilian',id:String(id),generation:0};
  if(w.nativeCaptainSocial.conversationStyle(r)!=='talkative')continue;
  const ship={...copy(h),id,lifeGeneration:0,ownerGovernmentId:governors[crews.length%5]};
  delete ship.captainJournal;delete ship.captainTrust;
  s.civilianTraffic.ships.push(ship);crews.push([ship,r]);
 }
 w.nativeNpcLives.invalidateMembership(s);w.nativeShipSystems.invalidateShips(s);
 let turns=0;
 for(const [i,[ship,r]] of crews.entries()){
  const say=q=>{const reply=api.respond(s,r,'chat',save,q);assert.ok(reply.ok,q);assert.equal(reply.endHail,false);turns++;return reply.text};
  ids.add(r.id);
  w.nativeCaptainExperiences.freight(ship,'delivered',10,i+1,'Food','Dock '+i);
  const event=ship.captainJournal.entries[0].line;
  assert.equal(say('What happened on your last run?'),event);
  assert.match(say('Were you there?'),/own ship/);
  assert.match(say('Where was it?'),/log/);
  assert.match(say('Who was it?'),/no other name/);
  assert.match(say('What happened next?'),/entry ends/);
  assert.match(say('Who did you a favor?'),/can.t put a name/i);
  flags.add(say('What does your flag mean to you?'));
  assert.match(say('Were you there yourself?'),/wasn.t an eyewitness/);
  const opening=say('Do you write letters?');voices.add(opening);
  const content=say('What did you send?');assert.ok(content.includes(event));
  assert.notEqual(say('Did she reply?'),content);
  assert.match(say('Can I sell you Food?'),/food|price|tons/i);
  assert.equal(say('Earlier you mentioned letters.'),opening);
  assert.match(say('Who attacked Wolf 359?'),/don.t have a record/);
  assert.match(say('Were you there?'),/no firsthand/);
  assert.match(say('Who are the Borg?'),/don.t have a record/);
  const claim='I heard the Borg attacked Wolf 359 near dock '+i+'.';
  assert.match(say(claim),/you told me/);
  const reported=say('Is that true?');assert.ok(reported.includes(claim));assert.match(reported,/no independent confirmation/);
  assert.match(say('What happened to Mirror Spock?'),/don.t have a record/);
  assert.match(say('What do your records say about Halkan?'),/council/i);
 }
 assert.equal(turns,400);assert.equal(ids.size,20);assert.equal(flags.size>=5,true);
 assert.ok(voices.size>=10,'letter openings: '+voices.size);
 console.log('400 turns, '+voices.size+' letter openings, '+flags.size+' faction accounts.');
});

test('each dialogue-act family is reachable, including transcript-only and nonverbal input',async()=>{
 const {w}=await setup();
 const examples={
  excluded:' ',nonverbal:'[sighs]',abandon:'I thought…... ',uninterp:'erm uh',third_pty:'Helm, stand by',self_talk:'Note to self',
  quote:'"Keep going"',or:'Or would you go?',tag_q:'Your sister, right?',decl_q:'You flew where?',yn_decl_q:'You remember me?',
  backchannel_q:'Is that so?',repeat_q:'Come again?',rhet_q:'Who could blame you?',open_q:"What’s on your mind?",
  commit:'I promise to pay',directive:'Tell me more',wh_q:'Who flew that ship?',yn_q:'Did you fly it?',apology:'Sorry',
  thank:'Thanks',close:'Safe travels',open:'Hello',hold:'One second',sum:'In other words',completion:"And that's when they left",
  repeat:'You just said that',downplay:'No big deal',reject:'I disagree',ans_dispref:"I'd rather not",maybe:'Partly',
  hedge:'I guess so',agree:'Exactly',affirm:'I do',neg:"I don't",yes:'Yes',no:'No',acknowledge:'Understood',apprec:'I can imagine',
  backchannel:'Uh-huh',answer:'Neither',opinion:'I think the council was right',other:'Anyway',statement:'My ship is yellow'
 };
 const model=w.nativeCaptainPerspectives;
 assert.deepEqual([...model.acts].sort(),Object.keys(examples).sort());
 for(const [act,line] of Object.entries(examples))assert.equal(model.classify(line).act,act,line);
});

test('restricted topics distinguish a private claim, replacement crew, actual Borg contact and collective identity',async()=>{
 const {api,s,h,ref,w}=await setup();
 const say=(q,r=ref)=>api.respond(s,r,'chat',save,q).text;
 h.ownerGovernmentId=1;
 const claim='I heard the Borg attacked Wolf 359.';
 say(claim);
 const loaded=copy(s);
 assert.ok(api.respond(loaded,ref,'chat',save,'What happened at Wolf 359?').text.includes(claim));
 h.lifeGeneration=(ref.generation||0)+1;
 const next={...ref,generation:h.lifeGeneration};
 assert.match(say('What happened at Wolf 359?',next),/don.t have a record/);
 w.nativeCaptainExperiences.record(h,'hail',1,0,'Our ship exchanged signals with Borg survey craft.',{who:'Borg survey craft'});
 assert.match(say('What are the Borg?',next),/exchanged signals/);
 assert.match(say('What do you know about Locutus?',next),/don.t have a record/);
 h.ownerGovernmentId=14;
 assert.match(say('Are you Borg?',next),/We are the Collective/);
 assert.match(say('What happened at Wolf 359?',next),/don.t have a record/);
});

test('unfinished personal threads survive detours without turning meals or attributed reports into trade or public lore',async()=>{
 const {s,h,w,ref,api}=await bargainingFixture();
 const r={...ref};
 while(w.nativeCaptainSocial.conversationStyle(r)!=='talkative')r.generation=(r.generation||0)+1;
 h.lifeGeneration=r.generation;
 const say=q=>api.respond(s,r,'chat',save,q).text;
 say('What do you like to cook?');
 assert.match(say("What's in yours?"),/lentils|flour/i);
 assert.match(say("I'm asking if there's meat in it. I don't eat meat."),/no meat/i);
 say('What are you doing out here?');
 assert.match(say("I meant your soup, not a trade."),/lentils|flour/i);
 say('I heard the Borg attacked Wolf 359.');
 say('What direction are you headed?');
 assert.match(say('Remember that rumor I told you?'),/Your transmission said.*Wolf 359.*no independent/s);
 say('A trader told me the port lights went out.');
 say('What do you cook?');
 assert.match(say('What was that story I mentioned?'),/port lights/);
 assert.match(say('What about Wolf 359?'),/Wolf 359/);
});
test('correcting the parties quotes the specified side and invalidates a superseded open card',async()=>{
 const {s,h,ask,contact,ref,api}=await bargainingFixture();
 ask('Can I sell you Food?');
 ask("I'll sell you two Food for 20 bars.");
 const id=contact().cardId;assert.ok(id);
 const balance=[s.latinum,h.credits];
 const reply=ask("Wait, you're paying me? I was asking if you'd sell to me.");
 assert.equal(contact().chat.direction,'buy',reply.text);
 assert.equal(contact().chat.name,'Food');
 assert.equal(api.respond(s,ref,'accept-card',save,id).ok,false);
 assert.deepEqual([s.latinum,h.credits],balance);
 ask('Then buy some of mine instead.');
 assert.equal(contact().chat.direction,'sell');
 ask('Sell me one ton of Food.');
 assert.equal(contact().chat.direction,'buy');
 assert.match(ask("I'm out of Food. How could I sell you any?").text,/won't count on getting Food from you/);
 assert.equal(contact().chat.direction,'buy');
});

test('five multi-turn relations resolve a meal name, a return and three different questions about the same report',async()=>{
 const {s,h,w,ref,api}=await bargainingFixture();
 const r={...ref};
 while(w.nativeCaptainSocial.conversationStyle(r)!=='talkative')r.generation=(r.generation||0)+1;
 h.lifeGeneration=r.generation;
 const say=q=>api.respond(s,r,'chat',save,q).text;
 const relation=()=>api.status(s,r).contact.lastTurnRelation;
 say('What do you like to cook?');
 assert.equal(relation(),'shift');
 assert.match(say("Does it have a name where you're from?"),/watch soup|pan bread/);
 assert.equal(relation(),'drill-down');
 assert.match(say("No, I meant what do you call it at home?"),/watch soup|pan bread/);
 assert.equal(relation(),'clarification');
 assert.match(say('What does watch mean?'),/shift on duty/);
 assert.equal(relation(),'definition');
 say('I heard the port lights went out.');
 assert.equal(relation(),'shift');
 const source=say('Who told you?'), belief=say('Do you believe it?'), proof=say('What would convince you?');
 assert.match(source,/You brought it/);assert.match(belief,/only report/);assert.match(proof,/dated sensor log/);
 say('What do you like to cook?');
 assert.match(say('Back to that report. What counts as proof?'),/second ship/);
 assert.equal(relation(),'return');
 assert.match(say('Back to the previous subject.'),/galley|soup|flatbread|portion|pan|hot plate|watch|bread/i);
 assert.equal(relation(),'return');
});

test('payer questions read the open card without replacing or settling it',async()=>{
 const {ask,tap,contact,s,h}=await bargainingFixture();
 for(const [offer,question,payer] of [
  ['Sell me two Food for 20 bars.',"Whose wallet is that coming out of?",'You pay us.'],
  ["I'll sell you two Food for 20 bars.","So who's paying whom?",'We pay you.'],
  ['Trade my four Trellium for your two Food.',"Who's footing the bill?",'Neither ship pays bars.']
 ]){
  ask(offer);
  const id=contact().cardId, terms=copy(contact().deal);
  assert.ok(id);
  const holdings=()=>[s.latinum,h.credits,s.solFreightHold[5],h.cargo.tons];
  const before=holdings();
  assert.ok(ask(question).text.startsWith(payer),question);
  assert.equal(contact().cardId,id);
  assert.deepEqual(copy(contact().deal),terms);
  assert.deepEqual(holdings(),before);
  ask('Cancel');
  assert.match(ask(question).text,/no open trade card/);
  assert.equal(tap(save,id).ok,false);
 }
 ask("I'll sell you two Food for 20 bars.");
 const id=contact().cardId;
 assert.match(ask("No, reverse it. I'm buying yours.").text,/buy Food from us/);
 assert.equal(contact().chat.direction,'buy');
 assert.equal(tap(save,id).ok,false);
});

test('hails distinguish home and destination, belief and evidence, and remembered and unknown sources',async()=>{
 const {ask,contact,h}=await bargainingFixture();
 h.homeBase={system:1};h.destinationSystem=2;
 ask('Where did you grow up?');
 assert.match(ask('Which system are we talking about?').text,/Sol/);
 ask('Where are you headed?');
 assert.doesNotMatch(ask('Which star system was that in again?').text,/Sol|Come again/);
 ask('I heard the dock lights went out.');
 for(const q of ['Sounds fishy. You buy it?','Do you believe them?'])
  assert.match(ask(q).text,/only report/);
 assert.match(ask('What would change your mind?').text,/dated sensor log/);
 ask('I heard the mining skiffs disappeared.');
 ask('Where are you headed?');
 assert.match(ask('Different topic. Who told you about the dock lights?').text,/You brought it.*dock lights/);
 assert.match(ask('Who told you about the missing engines?').text,/don.t have a source/);
 ask('I heard someone repaired the dock lights.');
 assert.match(ask('Who reported the dock lights?').text,/don.t have a source/);
 assert.equal(Object.keys(contact().heardClaims).length,3);
});

test('recipient clarification survives reload and reads the freight destinations on the ship',async()=>{
 const {s,h,w,ref,api}=await bargainingFixture({allHails:true});
 const r={...ref};
 while(w.nativeCaptainSocial.conversationStyle(r)!=='talkative')r.generation=(r.generation||0)+1;
 h.lifeGeneration=r.generation;
 const ask=q=>api.respond(s,r,'chat',save,q).text;
 ask('Where are you headed?');
 assert.match(ask('Who was that meant for?'),/letters.*freight/);
 s.shipCommunications=copy(s.shipCommunications);
 assert.match(ask('The letter.'),/family back home/);
 assert.match(ask('Who was going to get it?'),/family back home/);
 ask('Different subject: what are you hauling?');
 assert.match(ask('What did you put in there?'),/8 t/);
 assert.match(ask('Who was going to get it?'),/no consignee/);
 Object.assign(h.cargo,{fromPort:3,fromSystem:1,toPort:5,toSystem:1});
 assert.match(ask("Where'd that come from originally?"),/picked up the cargo at Earth/);
 assert.match(ask('Who ordered the shipment?'),/receiving dock at Mars/);
});

test('damage and hearsay answers use this crew’s own records and preserve the open card',async()=>{
 const {s,h,w,ref,ask,contact}=await bargainingFixture({allHails:true});
 ask('Is your ship damaged?');
 assert.match(ask("How'd that happen?").text,/haven.t got a damage report/);
 w.nativeCaptainExperiences.recordPlayer(s,h,'hit',1,10,'Your weapons hit my ship.');
 assert.match(ask('What put that hole in your ship?').text,/Your weapons hit my ship/);
 const next={...ref,generation:(ref.generation||0)+1};
 h.lifeGeneration=next.generation;
 assert.match(w.nativeShipComms.respond(s,next,'chat',save,'What put that hole in your ship?').text,/haven.t got a damage report/);
 h.lifeGeneration=ref.generation||0;
 ask('Sell me two Food for 20 bars.');
 const id=contact().cardId;
 ask('I heard the dock lights went out.');
 assert.match(ask('Is that something you’d vouch for?').text,/only report/);
 assert.match(ask('Could you vouch for my loan instead?').text,/guarantor/);
 assert.equal(contact().cardId,id);
});

test('the same repair follow-up recalls the decision after asking why and reloading',async()=>{
 for(const [phase,expected] of [['holding',/^Neither/],['disabled',/^Repairs/]]){
  const {h,s,w,ask,contact}=await bargainingFixture({allHails:true});
  h.phase=phase;w.nativeShipSystems.refreshShip(s,h,'civilian');
  ask('Do you want me to fix you or raid you?');
  ask('Why?');
  s.shipCommunications=copy(s.shipCommunications);
  assert.match(ask('Which one?').text,expected);
  assert.match(ask('Which did you prefer?').text,expected);
  assert.equal(contact().deal,undefined);
 }
});

test('draft roles reverse without substituting stock, survive reload, and never move goods',async()=>{
 const {ask,tap,contact,h,s}=await bargainingFixture({allHails:true});
 const holdings=()=>[s.latinum,h.credits,s.solFreightHold[5],h.cargo.tons];
 const initial=holdings();
 ask('What are you hauling?'); // An old Food quote must not resolve "soup".
 for(const [line,side] of [["I'm buying the soup.",'buy'],["You're buying it from me.",'sell'],['Swap sides.','buy']]){
  assert.match(ask(line).text,/do you mean Food/);
  assert.equal(contact().tradeDraft.direction,side);
  assert.equal(contact().tradeDraft.label,'soup');
  assert.match(ask("Who's paying whom?").text,side==='buy'?/You'd pay us/:/We'd pay you/);
  assert.ok(!contact().cardId);
  s.shipCommunications=copy(s.shipCommunications);
 }
 ask("You're buying my soup.");
 ask('Where do you call home?');
 assert.match(ask('Who pays whom?').text,/We'd pay you/);
 ask('I meant Food.');
 assert.equal(contact().chat.direction,'sell');
 assert.equal(contact().chat.name,'Food');
 assert.ok(!contact().tradeDraft);
 assert.match(ask("Who's paying whom?").text,/We'd pay you for Food/);
 assert.ok(!tap().ok);assert.deepEqual(holdings(),initial);
 ask('Sell me two Food for 20 bars.');
 const id=contact().cardId;assert.ok(id);
 ask("I'm buying the soup.");
 assert.ok(!tap(save,id).ok);
 ask('Cancel the trade');
 assert.ok(!contact().tradeDraft);
 assert.doesNotMatch(ask("Who's paying whom?").text,/You'd pay|We'd pay/);
 assert.deepEqual(holdings(),initial);
});

test('report details follow the selected claim, preserve attribution and uncertainty, and handle missing times',async()=>{
 const {ask,s,contact}=await bargainingFixture({allHails:true});
 for(const subject of ['dock','refinery']){
  ask('I heard a rumor that the '+subject+' is closing.');
  ask('Where do you call home?');
  ask('Remember that rumor I told you?');
  s.shipCommunications=copy(s.shipCommunications);
  assert.match(ask('What was closing?').text,new RegExp('^The '+subject+'\\. That.s what you reported'));
  assert.match(ask('When?').text,/didn.t give me a time/i);
 }
 ask('I heard the east refinery is closing at noon.');
 assert.match(ask('Which facility was closing?').text,/^The east refinery\./);
 assert.match(ask('Which facility was due to shut its doors?').text,/^The east refinery\./);
 assert.match(ask('When was that?').text,/You said “at noon”/);
 ask('I heard the dock is not closing.');
 assert.match(ask('What was closing?').text,/transmission said.*not closing/);
 assert.equal(Object.keys(contact().heardClaims).length,4);
});

test('an explicit soup purchase cannot be diverted into ingredients or an old cargo quote',async()=>{
 const {ask,contact}=await bargainingFixture({allHails:true});
 ask('What are you hauling?');
 for(const q of ["Can I buy your soup?","I'm buying your soup."]){
  assert.match(ask(q).text,/do you mean Food/i);
  assert.equal(contact().tradeDraft.label,'soup');
  assert.ok(!contact().cardId);
 }
 assert.match(ask('Yes').text,/Food/);
 assert.equal(contact().chat.direction,'buy');
 assert.ok(!contact().cardId);
});

test('captains compare reported locations and distinguish later word from confirmation',async()=>{
 const {ask,contact,s}=await bargainingFixture({allHails:true});
 ask('I heard a rumor that the dock is closing.');
 ask('A trader told me the refinery is closing at dawn.');
 ask('Where do you call home?');
 assert.match(ask('Was it the dock or the refinery that was closing?').text,/dock is closing.*refinery is closing at dawn/i);
 s.shipCommunications=copy(s.shipCommunications);
 assert.match(ask('Are they still shutting down, or did that change?').text,/dock is closing.*refinery is closing at dawn.*haven.t heard anything newer/i);
 ask('Update: the dock has reopened.');
 let answer=ask('Anything new about the dock?').text;
 assert.match(answer,/earlier.*dock is closing.*then.*dock has reopened.*no independent confirmation/i);
 assert.doesNotMatch(answer,/refinery/i);
 answer=ask('Any news on the refinery?').text;
 assert.match(answer,/at dawn.*haven.t heard anything newer/i);
 assert.doesNotMatch(answer,/reopened/i);
 assert.equal(Object.keys(contact().heardClaims).length,3);
});

test('unrelated rumors retain negation, names and separate updates across a trade',async()=>{
 const {ask,contact}=await bargainingFixture({allHails:true});
 ask('Sell me two Food for 20 bars.');
 const card=contact().cardId;
 ask('A pilot said the beacon went dark.');
 ask('I heard the convoy was not delayed.');
 assert.match(ask('What did I say about the convoy and the beacon?').text,/convoy was not delayed/i);
 assert.match(ask('Have you heard anything new?').text,/beacon went dark.*convoy was not delayed|convoy was not delayed.*beacon went dark/i);
 ask('Another pilot said the beacon is transmitting again.');
 assert.match(ask('Any update on the beacon?').text,/beacon went dark.*beacon is transmitting again/i);
 assert.match(ask('Any news on the shipyard?').text,/don.t have a report/);
 assert.match(ask('Remind me what I said about the convoy.').text,/convoy was not delayed/);
 assert.equal(contact().cardId,card);
});

test('a physical local hail relays the player report with dates, once per crew, through reload',async()=>{
 const opts={allHails:true,access:true,population:true,corridors:true,traffic:true};
 const {s,h,w,ask}=await bargainingFixture(opts),l=w.nativeNpcLives;
 const b={...copy(h),id:9001,name:'Kestrel',x:h.x+700};
 s.civilianTraffic.ships.push(b);l.initialize(s);
 const ref={category:'civilian',id:'9001',generation:b.lifeGeneration||0};
 const k='civilian:9001:'+ref.generation;
 s.day=3;ask('I heard the dock is closing.');
 s.day=5;l.social(s);assert.equal(s.shipCommunications.contacts[k]?.rumorLog,undefined);
 b.x=h.x+100;l.refreshLocation(s,b);w.nativeShipSystems.refreshShip(s,b,'civilian');
 s.civilianTraffic.life.social.nextAt=0;l.social(s);
 const entry=s.shipCommunications.contacts[k].rumorLog[0];
 assert.equal(entry.from,h.name);assert.equal(entry.originDay,3);assert.equal(entry.day,5);
 assert.equal(entry.path.length,2);
 const reload=await bargainingFixture({...opts,saved:copy(s)});
 const answer=q=>reload.api.respond(reload.s,ref,'chat',save,q).text;
 assert.match(answer('Any rumors?'),/day 5.*dock is closing/);
 assert.ok(answer('Who told you?').includes(h.name));
 assert.match(answer('Who told them?'),/started with you.*day 3/);
 assert.match(answer('When did you hear that?'),/day 5/);
 assert.match(answer('Did you see it yourself?'),/no independent confirmation/);
 w.nativeShipComms.exchangeRumors(s,b,h);assert.equal(s.shipCommunications.contacts[k].rumorLog.length,1);
});

test('a hail recalls the player and carries a sister question into orders and their reason',async()=>{
 const {s,h,ref,w,api}=await bargainingFixture({allHails:true});
 while(w.nativeCaptainSocial.conversationStyle(ref)!=='talkative')h.lifeGeneration=++ref.generation;
 const ask=q=>api.respond(s,ref,'chat',save,q).text;
 h.task={status:'active',kind:'patrol',reason:'The relay went silent overnight.',requirements:{fleetPatrol:true},destination:{system:1}};
 assert.match(ask('The dock is closing.'),/remember/);
 assert.equal(ask('what did I just tell you?'),'You said, “The dock is closing.”');
 assert.match(ask('Do you miss your sister?'),/Yeah.*letter/);
 assert.match(ask('Does she miss you?'),/She writes/);
 assert.match(ask('Do you miss her?'),/play the same letter twice/);
 assert.match(ask('Enough about your sister. What are your orders?'),/patroll?ing Sol/i);
 assert.equal(ask('Why?'),'The relay went silent overnight.');
 assert.equal(ask('What did you just tell me?'),'I said, “The relay went silent overnight.”');
 assert.match(ask('What did I just say?'),/dock is closing/);
});
