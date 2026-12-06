const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
test('isolated scenes read fleet ownership without starting a galaxy simulation',()=>{
 const window={nativeNpcLives:{ready:()=>false,find(){throw Error('Ownership lookup initialized NPC lives');}}};
 vm.runInNewContext(fs.readFileSync('html-games/broken-mirror-port/weapon-rules.js','utf8'),{window});
 const scene={system:2,shipType:7,hull:50},saved=JSON.stringify(scene);
 assert.equal(window.nativeWeaponRules.playerOwned(scene,{id:82}),false);
 assert.equal(JSON.stringify(scene),saved);
 const sparse={civilianTraffic:{ships:[{id:42,playerOwned:true}]}};
 const before=JSON.stringify(sparse);
 assert.equal(window.nativeWeaponRules.playerOwned(sparse,{id:'prometheus:npc:42:top'}),true);
 assert.equal(JSON.stringify(sparse),before);
});
async function setup(saved){
 const f=await fixture({saved,full:false,economic:false,traffic:true}),{state:s,window:w}=f;
 vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/fleet-missions.js','utf8'),f.context);
 if(!saved){
  Object.assign(s,{system:1,x:2800,y:-3400,landed:false});s.solEconomy.freighters=[];
  s.civilianTraffic.ships=Array.from({length:3},(_,i)=>({id:1200+i,name:'Safety '+i,shipType:7,system:1,x:3000+i*300,y:-3000,heading:0,vx:0,vy:0,hull:50,shields:50,lifeVersion:1,vitalsVersion:2,phase:'holding',playerOwned:i!==2,ownerGovernmentId:i===0?16:2,role:i===2?'trader':'player-fleet',scriptedDemo:i===2?'safety-enemy':undefined,nextActionAt:10000,fleetOrder:{mode:'hold',system:1}}));
  for(const h of s.civilianTraffic.ships){w.nativeShipEquipment.ensure(s,h);w.nativeWeaponLoadout.refit(s,[1],{holder:h});}
  w.nativeNpcLives.invalidateMembership(s);w.nativeShipSystems.invalidateShips(s);w.nativeNpcLives.initialize(s);
 }
 const [a,b,enemy]=s.civilianTraffic.ships;const describe=h=>w.nativeShipDefinitions.describe(s,h,{category:'civilian'});
 return {...f,a,b,enemy,describe};
}
test('fleet ownership prevents allied retaliation across faction, wanted flags, capture and restored bad locks',async()=>{
 let f=await setup(),{state:s,window:w,a,b,enemy}=f;
 s.factionDefence={version:2,revision:1,systems:{1:{government:2,aggressors:[{id:a.id,until:120}]}},orders:[],recentAttacks:[]};
 assert.ok(w.nativeFactionDefence.friendly(s,b,{sourceId:a.id,sourceGovernmentId:16}));assert.ok(w.nativeFactionDefence.friendly(s,s,{sourceId:a.id,sourceGovernmentId:16}));
 const shields=b.shields;w.nativeCivilianTraffic.hit(s,b.id,1,{source:'ai',sourceId:a.id,sourceGovernmentId:16});assert.ok(b.shields<shields,'A physical accidental hit remains physical');assert.equal(b.retaliationId,undefined);
 b.retaliationId='old-fleet-feud';b.retaliationTargetId=a.id;b.retaliationUntil=120;b.phase='fighting';s.civilianTraffic.retaliations.push({id:b.retaliationId,a:b.id,b:a.id,system:1,nextShotAt:0});
 f=await setup(JSON.parse(JSON.stringify(s)));for(let i=0;i<60;i++)f.step(1/60);assert.ok(!f.b.retaliationId);assert.ok(!f.b.retaliationTargetId);assert.equal(f.state.civilianTraffic.retaliations.length,0);
 assert.equal(w.nativeFactionDefence.friendly(s,enemy,{sourceId:a.id,sourceGovernmentId:16}),false,'Piracy does not immunize the fleet from actual local enemies');
});
for(const weapon of [1,15])test(`weapon ${weapon} holds behind a friendly hull without spending recharge, then fires down a clear lane`,async()=>{
 const {state:s,window:w,a,b,enemy,describe}=await setup();w.nativeWeaponLoadout.refit(s,[weapon],{holder:a});const item=w.nativeWeaponLoadout.equipped(s,a)[0].instance,ready=item.readyAt;
 const blocked=w.nativeCombatShots.fireFor({state:s,shooter:describe(a),target:describe(enemy)});assert.equal(blocked.reason,'friendly-line');assert.equal(item.readyAt,ready);assert.equal(s.weaponCombat.events.length,0);
 b.y-=400;w.nativeShipSystems.refreshShip(s,b,'civilian');const fired=w.nativeCombatShots.fireFor({state:s,shooter:describe(a),target:describe(enemy)});assert.ok(fired.ok,JSON.stringify(fired));assert.ok(item.readyAt>ready);
 assert.equal(w.nativeCombatShots.fireFor({state:s,shooter:describe(a),target:describe(b)}).reason,'friendly-target');
});
test('a launched fleet projectile retains its ownership after save and source destruction',async()=>{
 const f=await setup(),{state:s,window:w,a,b,enemy,describe}=f;b.y-=400;w.nativeShipSystems.invalidateShips(s);w.nativeWeaponLoadout.refit(s,[15],{holder:a});
 const fired=w.nativeCombatShots.fireFor({state:s,shooter:describe(a),target:describe(enemy)});assert.ok(fired.ok);assert.equal(fired.event.sourcePlayerOwned,true);
 const event=JSON.parse(JSON.stringify(fired.event));a.hull=0;a.phase='destroyed';
 assert.ok(w.nativeFactionDefence.friendly(s,b,{sourceId:event.sourceId,sourceGovernmentId:event.sourceGovernmentId,sourcePlayerOwned:event.sourcePlayerOwned}));
});
test('projectile launch predicts an allied ship crossing the firing corridor',async()=>{
 const {state:s,window:w,a,b,enemy,describe}=await setup();w.nativeWeaponLoadout.refit(s,[15],{holder:a});b.y=-3100;b.vy=300;w.nativeShipSystems.refreshShip(s,b,'civilian');
 const fired=w.nativeCombatShots.fireFor({state:s,shooter:describe(a),target:describe(enemy)});assert.equal(fired.reason,'friendly-line');
});
test('a missile already in flight cancels an obsolete hostile lock when its target joins the fleet',async()=>{
 const f=await setup(),{state:s,window:w,a,b,enemy,describe}=f;b.y-=400;w.nativeShipSystems.refreshShip(s,b,'civilian');w.nativeWeaponLoadout.refit(s,[15],{holder:a});
 const r=w.nativeCombatShots.fireFor({state:s,shooter:describe(a),target:describe(enemy)});assert.ok(r.ok);const shields=enemy.shields;enemy.playerOwned=true;f.step(.1);assert.equal(r.event.cancelled,true);assert.equal(enemy.shields,shields);
});
for(const weapon of [1,15])test(`weapon ${weapon} aborts a late friendly crossing without damage or a through-shot`,async()=>{
 const f=await setup(),{state:s,window:w,a,b,enemy,describe}=f;b.y-=400;w.nativeShipSystems.refreshShip(s,b,'civilian');w.nativeWeaponLoadout.refit(s,[weapon],{holder:a});
 const r=w.nativeCombatShots.fireFor({state:s,shooter:describe(a),target:describe(enemy)});assert.ok(r.ok);const allied=b.shields,hostile=enemy.shields;
 b.x=a.x+150;b.y=a.y;w.nativeShipSystems.refreshShip(s,b,'civilian');for(let i=0;i<180;i++)f.step(1/60);
 assert.equal(r.event.safeAbort,true);assert.equal(b.shields,allied);assert.equal(enemy.shields,hostile);assert.ok(!b.retaliationId);
});
test('restored bilateral civilian disputes cannot survive between two owned fleet ships',async()=>{
 const f=await setup(),{state:s,window:w,a,b}=f;
 for(const h of [a,b]){h.role='trader';h.npcRole='civilian';h.phase='fighting';h.disputeId='old-owned-dispute';}
 s.civilianTraffic.disputes=[{id:'old-owned-dispute',a:a.id,b:b.id,system:1,startedAt:0,reason:'old mining dispute',volleys:0}];
 for(let i=0;i<60;i++)f.step(1/60);assert.equal(s.civilianTraffic.disputes.length,0);assert.ok(!a.disputeId&&!b.disputeId);
});
test('ordinary pursuit turns before powered reverse motion and settles without sustained backward flight',async()=>{
 const {state:s,window:w,a,describe}=await setup(),profile=w.nativeShipDefinitions.movementFor(s,a,{category:'civilian'});let reversed=0;
 a.heading=0;a.vx=0;a.vy=0;
 for(let i=0;i<1200;i++){
  const command={velocity:{x:-140,y:0},forwardFlight:true};w.nativeShipSystems.move(s,a,'civilian',command,profile,1/60);
  if(i>120&&Math.hypot(a.vx,a.vy)>20&&a.vx*Math.cos(a.heading)+a.vy*Math.sin(a.heading)<-10)reversed++;
 }
 assert.ok(a.x<2800);assert.equal(reversed,0);assert.ok(Math.abs(w.nativeShipMotion.wrap(a.heading-Math.PI))<.1);
});
