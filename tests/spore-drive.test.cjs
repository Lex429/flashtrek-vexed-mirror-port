const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {tacticalFixture}=require('./helpers/tactical-fixture.cjs');
const root=path.resolve(__dirname,'../html-games/broken-mirror-port');
const plain=value=>JSON.parse(JSON.stringify(value));
async function setup(saved){
 const f=await tacticalFixture({state:saved}),{window:w,state:s}=f;
 w.nativeShipDefinitions.register(450,{dimensions:{width:36.8,height:83},artworkProfile:{width:227,height:512}});
 vm.runInContext(fs.readFileSync(path.join(root,'spore-drive.js'),'utf8'),f.context);
 if(!saved){Object.assign(s,{shipType:450,x:1000000,y:0,angle:0,speed:70,vx:70,vy:0,hull:200,shields:400,antimatter:80,phase:'flight'});
  Object.assign(f.ships[0],{x:s.x+400,y:0,heading:Math.PI,hull:100,shields:100});Object.assign(f.ships[1],{y:1200});}
 f.player=()=>w.nativeShipDefinitions.describe(s,s,{category:'player'});
 f.target=()=>w.nativeShipDefinitions.describe(s,f.ships[0],{category:'civilian'});
 f.advance=(dt)=>{w.nativeSimulation.advance(s,dt);w.nativeCombatShots.advance(s,dt);};return f;
}
function weapon(f,holder,kind){
 const w=f.window.VexedMirrorWeapons.find(w=>w.damage>0&&f.window.nativeCombatShots.weaponVisual(w).kind===kind);
 delete holder.shipEquipment;delete holder.weaponLoadout;holder.weapons=[w.id];f.window.nativeWeaponLoadout.ensure(f.state,holder,[w.id]);return w;
}
function shoot(f,kind,source=f.ships[0],target=f.player()){
 weapon(f,source,kind);const r=f.window.nativeCombatShots.fireFor({state:f.state,shooter:f.target(),target,holder:source});assert.equal(r.ok,true,r.error);return r.event;
}
test('Crossfield alone has the intrinsic ability; flank lands aft, faces target, preserves speed and spends exactly once',async()=>{
 const f=await setup(),{window:w,state:s}=f,target=f.target(),from=f.player();
 assert.ok(w.nativeShipDefinitions.get(450).capabilities.sporeDrive);assert.equal(w.nativeShipDefinitions.get(36).capabilities.sporeDrive,undefined);
 const result=w.nativeSporeDrive.jump(s,{target});assert.equal(result.ok,true);assert.equal(result.mode,'flank');
 assert.ok((s.x-target.x)*Math.cos(target.heading)+(s.y-target.y)*Math.sin(target.heading)<-100);
 assert.ok(Math.abs(w.nativeShipMotion.wrap(s.angle-Math.atan2(target.y-s.y,target.x-s.x)))<1e-8);
 assert.equal(s.speed,from.speed);assert.equal(s.antimatter,76);assert.equal(s.hull,200);assert.equal(s.shields,400);
 assert.equal(s.previousX,f.player().x);assert.equal(s.previousY,f.player().y);
 assert.equal(w.nativeSimulationFrame.renderPose(s,f.player()).x,f.player().x);
 const before=plain(s);assert.equal(w.nativeSporeDrive.jump(s,{target}).reason,'cooldown');assert.deepEqual(plain(s),before);
 f.advance(3.01);assert.equal(w.nativeSporeDrive.status(s).ok,true);
});
test('jump before beam resolution breaks old aim without deleting the beam',async()=>{
 const f=await setup(),{window:w,state:s}=f;let hits=0;w.nativeCombatShots.onPlayerHit=()=>{hits++;return {ok:true};};
 const beam=shoot(f,'beam');assert.equal(beam.resolved,false);
 w.nativeSporeDrive.jump(s,{target:f.target()});assert.equal(beam.cancelled,undefined);assert.equal(beam.lockBroken,true);
 f.advance(.08);assert.equal(beam.resolved,true);assert.equal(beam.hitTargetId,undefined);assert.equal(hits,0);
 assert.equal(w.nativeCombatShots.fireFor({state:s,shooter:f.target(),target:f.player()}).reason,'tracking');
 f.advance(1);assert.notEqual(w.nativeCombatShots.firingStatus(s,f.target(),f.player()).reason,'tracking');
});
test('a resolved hit stays applied and an outgoing beam retains its departure muzzle across the jump',async()=>{
 const f=await setup(),{window:w,state:s}=f;let hits=0;w.nativeCombatShots.onPlayerHit=()=>{hits++;s.shields-=5;return {ok:true};};
 shoot(f,'beam');f.advance(.08);assert.equal(hits,1);assert.equal(s.shields,395);
 weapon(f,s,'beam');const before=f.player(),outgoing=w.nativeCombatShots.fireFor({state:s,shooter:before,target:f.target()});assert.equal(outgoing.ok,true,outgoing.error);
 w.nativeSporeDrive.jump(s,{target:f.target()});assert.equal(s.shields,395);assert.equal(outgoing.event.sourceDetached,true);assert.equal(outgoing.event.sourceSnapshot.x,before.x);
 f.advance(.08);assert.equal(hits,1);assert.equal(outgoing.event.resolved,true);assert.equal(outgoing.event.hitTargetId,f.ships[0].id);
});
test('launched homing shots retain their physical path; stray fire can still hit the arrival position',async()=>{
 const f=await setup(),{window:w,state:s}=f;let hits=0;w.nativeCombatShots.onPlayerHit=()=>{hits++;return {ok:true};};
 const event=shoot(f,'torpedo');const velocity={vx:event.vx,vy:event.vy};
 const result=w.nativeSporeDrive.jump(s,{target:f.target()});assert.ok(result.ok);assert.equal(event.unguided,true);
 f.advance(.2);assert.equal(event.vx,velocity.vx);assert.equal(event.vy,velocity.vy);assert.equal(hits,0);
 // A physical projectile already on an arrival intercept still hurts: no invulnerability.
 Object.assign(event,{x:s.x-100,y:s.y,vx:600,vy:0,previousX:s.x-100,previousY:s.y,alive:true,resolved:false,age:0,ttl:5});
 for(let i=0;i<20&&hits===0;i++)f.advance(1/60);
 assert.equal(hits,1);assert.equal(event.hitTargetId,'player');
});
test('enemy perception holds the departure position briefly, then reacquires; no NPC cargo or jobs are rewritten',async()=>{
 const f=await setup(),{window:w,state:s}=f,enemy=f.target(),before=f.player(),crew=plain(f.ships[0]);
 w.nativeSporeDrive.jump(s,{target:enemy});const perceived=w.nativeSporeDrive.perceivedTarget(s,enemy,f.player());
 assert.equal(perceived.x,before.x);assert.notEqual(perceived.x,f.player().x);assert.equal(perceived.vx,0);
 assert.deepEqual(plain(f.ships[0]),crew);f.advance(.91);assert.equal(w.nativeSporeDrive.perceivedTarget(s,enemy,f.player()).x,f.player().x);
});
test('escape uses attacker weapon range and points away; shift override and no-lock jumps both escape',async()=>{
 const f=await setup(),{window:w,state:s}=f;shoot(f,'torpedo');const target=f.target(),range=w.nativeCombatShots.firingStatus(s,target,f.player()).maxRange;
 const result=w.nativeSporeDrive.jump(s,{target,escape:true});assert.equal(result.mode,'escape');
 assert.ok(Math.hypot(s.x-target.x,s.y-target.y)>range);assert.ok(s.x<1000000);assert.ok(Math.cos(s.angle)<-.9);
 f.advance(3.01);assert.equal(w.nativeSporeDrive.jump(s).mode,'escape');
});
test('between beam volleys an unlocked escape still leaves the engaged attacker behind',async()=>{
 const f=await setup(),{window:w,state:s}=f;
 s.civilianTraffic.retaliations=[{a:f.ships[0].id,b:'player',system:s.system}];
 const result=w.nativeSporeDrive.jump(s);assert.equal(result.mode,'escape');assert.ok(s.x<1000000);
});
test('a jump never creates a swept collision through its intervening route',async()=>{
 const f=await setup(),{window:w,state:s}=f,before=f.player(),result=w.nativeSporeDrive.jump(s,{target:f.target()});
 const x=(before.x+result.to.x)/2,contact=w.nativeWeaponRules.firstContact({x,y:-100},{x,y:100},{id:'unrelated'},null,w.nativeShipSystems.collisionScene(s),null,null,1);
 assert.notEqual(contact?.target?.id,'player');
});
test('blocked landing searches nearby safe space and a fully blocked jump never spends fuel or cooldown',async()=>{
 const f=await setup(),{window:w,state:s}=f,query=w.nativeShipSystems.query;let first;
 w.nativeShipSystems={...w.nativeShipSystems,query(state,box){const x=(box.minX+box.maxX)/2,y=(box.minY+box.maxY)/2;first??={x,y};return {...query(state,box),rocks:[{id:'rock:900',category:'asteroid',size:100,radius:50,...first}]};}};
 assert.equal(w.nativeSporeDrive.jump(s,{target:f.target()}).ok,true);assert.ok(Math.hypot(s.x-first.x,s.y-first.y)>100);
 f.advance(3.01);const before=plain(s);
 w.nativeShipSystems={...w.nativeShipSystems,query(state,box){return {rocks:[{id:'rock:901',category:'asteroid',size:1000,radius:500,x:(box.minX+box.maxX)/2,y:(box.minY+box.maxY)/2}]};}};
 assert.equal(w.nativeSporeDrive.jump(s,{target:f.target()}).reason,'obstructed');assert.deepEqual(plain(s),before);
});
test('simulation cooldown and tracking survive JSON reload; pause, docking, non-Crossfield and fuel gates do not mutate saves',async()=>{
 let f=await setup();f.window.nativeSporeDrive.jump(f.state,{target:f.target()});const saved=plain(f.state);f=await setup(saved);
 assert.equal(f.window.nativeSporeDrive.status(f.state).remaining,3);f.window.nativePause.active=true;const at=f.window.nativeSimulation.seconds(f.state);f.advance(20);assert.equal(f.window.nativeSimulation.seconds(f.state),at);
 assert.equal(f.window.nativeSporeDrive.jump(f.state).reason,'flight');f.window.nativePause.active=false;f.advance(3.01);
 f.state.antimatter=3;const before=plain(f.state);assert.equal(f.window.nativeSporeDrive.jump(f.state).reason,'fuel');assert.deepEqual(plain(f.state),before);
 f.state.antimatter=80;f.state.landed=true;assert.equal(f.window.nativeSporeDrive.jump(f.state).reason,'flight');
 f.state.landed=false;f.state.shipType=36;assert.equal(f.window.nativeSporeDrive.jump(f.state).reason,'unsupported');
});
test('Sol local-body offsets are retained while collision and render poses use the new world position',async()=>{
 const f=await setup(),{window:w,state:s}=f;w.vexedSolFlight.shipPosition=state=>({x:state.x+450,y:state.y-220});
 const result=w.nativeSporeDrive.jump(s);assert.ok(result.ok);assert.equal(s.x,result.to.x-450);assert.equal(s.y,result.to.y+220);
 assert.equal(f.player().previousX,result.to.x);assert.equal(f.player().x,result.to.x);
});
