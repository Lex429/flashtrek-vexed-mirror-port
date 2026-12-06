const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const plain=value=>JSON.parse(JSON.stringify(value));
async function setup(){
 const f=await fixture({full:false,regional:true,economic:false}),s=f.state,w=f.window;
 for(const name of ['shipyard-refits','shipyard-outfitting','mars-upgrades','mars-technology'])vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/'+name+'.js','utf8'),f.context);
 Object.assign(s,{shipType:7,system:1,latinum:10000000,dilithium:10000,minerals:{trellium:10000,tritanium:10000,gallicite:10000,benamite:10000,deuranium:10000},shipyardDock:{station:'mars-earth-shipyard-01',phase:'docked'},deuranium:0});
 w.nativeShipEquipment.ensure(s);w.nativeShipEquipment.ownedWeapons(s);
 return {...f,tech:w.nativeMarsTechnology,r:w.nativeShipyardRefits};
}
test('technology projection is read-only and exposes every real family, tier, quote and prerequisite',async()=>{
 const {state:s,window:w,tech,r}=await setup(),before=JSON.stringify(s),branches=tech.branches(s);
 assert.equal(JSON.stringify(s),before);
 assert.equal(branches.filter(b=>!b.weapon).length,9);
 for(const branch of branches.filter(b=>!b.weapon)){
  const quote=branch.kind==='thrusters'?w.nativeShipThrusters.quote(s):r.quote(s,branch.kind);
  assert.equal(branch.max,quote.max);assert.equal(branch.level,quote.level);
  assert.equal(branch.nodes[0].state,'available');assert.equal(branch.nodes[0].q.price,quote.price);
  assert.deepEqual(plain(branch.nodes[0].q.materials),plain(quote.materials));
  for(const node of branch.nodes.slice(1)){assert.equal(node.state,'locked');assert.ok(node.after>node.before);}
 }
 // Reading projected future weapon grades cannot rewrite the current owned instances.
 assert.equal(JSON.stringify(s),before);
});
test('displayed future tier costs match successive real settlements and caps stay independent',async()=>{
 const {state:s,window:w,tech,r}=await setup();
 for(const family of tech.families){
  const expected=tech.branches(s).find(b=>b.kind===family.kind);
  for(const node of expected.nodes){
   const q=family.kind==='thrusters'?w.nativeShipThrusters.quote(s):r.quote(s,family.kind);
   assert.equal(node.q.price,q.price);assert.deepEqual(plain(node.q.materials),plain(q.materials));
   const latinum=s.latinum,result=family.kind==='thrusters'?r.upgradeThrusters(s,()=>({ok:true})):r.upgrade(s,family.kind,()=>({ok:true}));
   assert.equal(result.ok,true,result.error);assert.equal(s.latinum,latinum-node.q.price);
   const branch=tech.branches(s).find(b=>b.kind===family.kind);
   assert.equal(branch.nodes[node.tier-1].state,'installed');
   if(node.tier<branch.max)assert.equal(branch.nodes[node.tier].state,'available');
  }
 }
 assert.ok(tech.branches(s).filter(b=>!b.weapon).every(b=>b.level===b.max));
});
test('owned weapon chains quote each copy without changing identity, fitting or recharge',async()=>{
 const {state:s,window:w,tech,r}=await setup(),a=w.nativeShipEquipment.grant(s,1002).instance,b=w.nativeShipEquipment.grant(s,1002).instance;
 a.readyAt=111;b.readyAt=77;w.nativeShipEquipment.ownedWeapons(s);
 const original=JSON.stringify(s),chain=tech.branches(s).find(branch=>branch.kind==='equipment:'+a.id);
 assert.equal(JSON.stringify(s),original);assert.deepEqual(plain(chain.nodes.map(n=>n.state)),['installed','available','locked']);
 for(const tier of [2,3]){
  const q=r.weaponQuote(s,a.id),node=chain.nodes[tier-1];assert.equal(node.q.price,q.price);
  assert.equal(node.before,q.before.recharge/13);assert.equal(node.after,q.after.recharge/13);
  assert.equal(r.upgradeWeapon(s,a.id,()=>({ok:true})).ok,true);
 }
 assert.equal(w.nativeShipEquipment.weaponGrade(a),2);assert.equal(w.nativeShipEquipment.weaponGrade(b),0);
 assert.equal(a.readyAt,111);assert.equal(b.readyAt,77);assert.ok(s.shipEquipment.locker.includes(a.id));
});
test('missing resources and hull changes are reflected without persisting a separate research tree',async()=>{
 const {state:s,tech,r}=await setup();s.latinum=0;s.dilithium=0;s.minerals={};
 const low=tech.branches(s).find(b=>b.kind==='hull');assert.equal(low.nodes[0].state,'available');assert.equal(low.nodes[0].affordable,false);
 s.shipRefit={version:1,hullType:s.shipType,levels:{hull:2}};
 const restored=plain(s);assert.equal(tech.branches(restored).find(b=>b.kind==='hull').nodes[2].state,'available');
 restored.shipType=6;assert.equal(r.level(restored,'hull'),0);assert.equal(tech.branches(restored).find(b=>b.kind==='hull').nodes[0].state,'available');
 assert.equal(s.technology,undefined);
});
test('selected card reports the exact single shortage and preserves current resources',async()=>{
 const {state:s,tech}=await setup();
 s.latinum=1000000000;s.dilithium=1000000000;s.minerals.gallicite=9;
 const branch=tech.branches(s).find(b=>b.kind==='engine'),node=branch.nodes[0],before=JSON.stringify(s),card=tech.cardModel(s,branch,node);
 assert.equal(card.available,false);assert.equal(card.message,'Need 7 more Gallicite.');assert.equal(card.label,'Flight speed');
 assert.deepEqual(plain(card.rows.map(row=>[row.key,row.required,row.held])),[['latinum',3000,1000000000],['gallicite',16,9],['dilithium',8,1000000000]]);
 assert.equal(JSON.stringify(s),before);
 s.minerals.gallicite=16;assert.equal(tech.cardModel(s,branch,node).available,true);
 const locked=tech.cardModel(s,branch,branch.nodes[1]);assert.equal(locked.available,false);assert.equal(locked.message,'Requires Tier 1 first.');
});
