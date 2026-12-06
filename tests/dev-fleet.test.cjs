const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
async function setup(){
 const f=await fixture({full:true,economic:false,regional:true,access:true,traffic:true,population:true,corridors:true,federation:true,factions:true,orion:true}),{window:w,state:s}=f;
 for(const name of ['fleet-missions','dev-fleet'])vm.runInContext(fs.readFileSync(`html-games/broken-mirror-port/${name}.js`,'utf8'),f.context);
 Object.assign(s,{system:1,x:9000,y:-10000,angle:0,devMode:true,landed:false});return f;
}
test('fresh Dev starts with two distinct owned, armed escorts without adding crews or taking medical ships',async()=>{
 const {window:w,state:s}=await setup(),count=s.civilianTraffic.ships.length,medical=s.civilianTraffic.ships.filter(h=>w.nativeShipDefinitions.forEntity(s,h).capabilities.medical).length;
 const r=w.nativeDevFleet.start(s);assert.ok(r.ok);assert.equal(r.ships.length,2);assert.equal(new Set(r.ships.map(h=>h.shipType)).size,2);
 assert.ok(r.ships.every(h=>h.playerOwned&&h.fleetOrder.mode==='follow'&&w.nativeWeaponLoadout.equipped(s,h).some(v=>v.weapon.damage>0)));assert.equal(s.civilianTraffic.ships.length,count);assert.equal(s.civilianTraffic.ships.filter(h=>w.nativeShipDefinitions.forEntity(s,h).capabilities.medical).length,medical);
 const before=r.ships.map(h=>({id:h.id,x:h.x,y:h.y,hull:h.hull}));r.ships[0].hull=1;const again=w.nativeDevFleet.start(s);assert.equal(again.created,false);assert.equal(again.ships.length,2);assert.equal(again.ships[0].hull,1);assert.equal(s.civilianTraffic.ships.length,count);assert.equal(again.ships[1].x,before[1].x);
});
test('normal games and opted-out fixture starts do not receive Dev escorts',async()=>{
 const {window:w,state:s}=await setup();s.devMode=false;assert.equal(w.nativeDevFleet.start(s).ok,false);assert.equal(s.civilianTraffic.ships.filter(h=>h.playerOwned).length,0);
 s.devMode=true;w.location={search:'?devFleet=off'};assert.equal(w.nativeDevFleet.start(s).ok,false);assert.equal(s.civilianTraffic.ships.filter(h=>h.playerOwned).length,0);
});
