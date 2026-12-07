const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=value=>JSON.parse(JSON.stringify(value));
async function setup(){
 const f=await fixture({regional:true,full:false,economic:false});
 for(const file of ['outfitting-view.js','planet-services.js','mining-transport.js','shipyard-refits.js'])vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/'+file,'utf8'),f.context);
 Object.assign(f.state,{latinum:1000000,dilithium:100,minerals:{trellium:10,deuranium:10},stocks:{Deuranium:40,Antimatter:40,Dilithium:40,Food:40}});
 return f;
}
test('planet shops and their refinery contain only trade goods and material transactions in every region',async()=>{
 const f=await setup(),api=f.window.nativePlanetServices;
 for(const system of f.window.VexedMirrorWorld.systems){
  f.state.system=system.id;const port={id:system.id===1?3:0,name:system.name};api.reset();
  const shop=api.shop(f.state,port,{price:()=>25},'',true),refinery=api.mineralPanel(f.state,port,true);
  for(const html of [shop,refinery])assert.doesNotMatch(html,/data-(buy-ship|select-ship|buy-weapon|buy-equipment|buy-mining|upgrade-mineral|upgrade-thrusters|prospect|repair)/);
  assert.match(shop,/data-trade-buy="Food"/);assert.match(shop,/data-trade-sell="Antimatter"/);assert.match(shop,/data-shop-category="ores"/);
  assert.match(refinery,/data-sell-mineral="trellium"/);assert.match(refinery,/data-refine-deuranium/);
 }
});
test('the orbital store sells mining tools, the no-bay transport and original hardware at their ordinary prices',async()=>{
 const f=await setup(),s=f.state,w=f.window,r=w.nativeShipyardRefits;
 s.system=1;s.shipyardDock={station:'mars-earth-shipyard-01',phase:'docked'};w.nativeShipEquipment.ensure(s);
 assert.equal(r.tools.length,15);
 for(const offer of r.tools){
  const before=s.latinum,owned=Object.keys(s.shipEquipment.instances).length,model=offer.builtIn?offer:w.nativeShipEquipment.model(offer.id);
  const result=r.buy(s,offer.id,()=>({ok:true}));assert.ok(result.ok,result.error);assert.equal(s.latinum,before-model.price);
  assert.equal(Object.keys(s.shipEquipment.instances).length,owned+(offer.builtIn?0:1));assert.equal(offer.category,model.category);
  if(offer.builtIn)assert.ok(w.nativeMiningTransport.owned(s));
 }
});
test('mining equipment purchases require a shipyard berth and roll back both money and equipment if saving fails',async()=>{
 const f=await setup(),s=f.state,r=f.window.nativeShipyardRefits;f.window.nativeShipEquipment.ensure(s);
 const before=copy(s);assert.equal(r.buy(s,'mining-laser',()=>({ok:true})).ok,false);assert.deepEqual(copy(s),before);
 s.shipyardDock={station:'mars-earth-shipyard-01',phase:'docked'};const docked=copy(s);
 assert.equal(r.buy(s,'mining-laser',()=>({ok:false,error:'Test storage failure'})).ok,false);assert.deepEqual(copy(s),docked);
});
