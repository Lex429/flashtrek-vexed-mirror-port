const test=require('node:test'),assert=require('node:assert/strict');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=v=>JSON.parse(JSON.stringify(v));
async function world(){
 const f=await fixture({full:false,economic:false});
 f.window.nativeSolAsteroids={...f.window.nativeSolAsteroids,nearby:()=>[],sweptNearby:()=>[]};
 return f;
}

test('Earth holding spaces are deterministic, clear and spread away from the old fixed spokes',async()=>{
 const f=await world(),g=await world(),actors=f.state.civilianTraffic.ships;
 const template=copy(f.ship);actors.splice(0,actors.length,...Array.from({length:24},(_,i)=>({...copy(template),id:100+i,system:1,port:3,x:10000+i*500,y:10000,localLeg:null,journey:null,shipEquipment:undefined,repairBay:undefined,task:null,nextActionAt:10000})));
 g.state.civilianTraffic.ships=copy(actors);f.lives.invalidateMembership(f.state);g.lives.invalidateMembership(g.state);
 const api=f.window.nativePortDocking,center=api.center(1,3),points=[];
 for(const ship of actors){
  const point=api.park(f.state,ship,1,3),other=g.window.nativePortDocking.park(g.state,g.lives.find(g.state,ship.id),1,3);
  assert.ok(point);assert.deepEqual(copy(point),copy(other));assert.equal(point.layoutVersion,api.holdingLayoutVersion);
  for(const old of points)assert.ok(Math.hypot(point.x-old.x,point.y-old.y)>=point.radius+old.radius+39.999);
  points.push(point);
 }
 const offSpokes=points.filter(p=>{const a=Math.atan2(p.y-center.y,p.x-center.x)/(Math.PI/6);return Math.abs(a-Math.round(a))>.001;});
 assert.ok(offSpokes.length>=22,'Holding ships must not form the old planet-centered spokes');
 const before=JSON.stringify(f.state.portDocking);api.reconcile(f.state);assert.equal(JSON.stringify(f.state.portDocking),before);
});

test('old idle parking moves through the real route owner without teleporting or advancing its work deadline',async()=>{
 const f=await world(),s=f.state,h=f.ship,w=f.window,api=w.nativePortDocking;
 w.nativeShipMotion.stop(h);delete h.localLeg;delete h.journey;
 Object.assign(h,{system:1,port:3,x:380,y:675,previousX:380,previousY:675,phase:'docked',dockingVersion:1,nextActionAt:1000,
  task:{id:'old-parking',kind:'idle',status:'active',phase:'idle',createdAt:0}});
 const point=api.park(s,h,1,3);Object.assign(point,{x:h.x,y:h.y,layoutVersion:1});
 const position={x:h.x,y:h.y},owned=JSON.stringify({cargo:h.cargo,credits:h.credits,equipment:h.shipEquipment});
 f.lives.invalidateMembership(s);f.lives.initialize(s);
 assert.deepEqual({x:h.x,y:h.y},position);assert.equal(h.needsDockRecovery,true);assert.equal(h.dockRecoveryResumeAt,1000);
 f.step(.25);assert.ok(h.localLeg||h.navigationRequest);assert.equal(api.inspect(s,h).layoutVersion,api.holdingLayoutVersion);
 let moved=false;
 for(let i=0;i<240&&(h.dockingMove||h.localLeg||h.navigationRequest);i++){f.step(.25);moved||=Math.hypot(h.x-position.x,h.y-position.y)>1;}
 assert.ok(moved);assert.ok(!h.dockingMove&&!h.localLeg&&!h.navigationRequest);assert.equal(h.nextActionAt,1000);
 const lease=api.inspect(s,h);assert.ok(Math.hypot(h.x-lease.x,h.y-lease.y)<.001);
 assert.equal(JSON.stringify({cargo:h.cargo,credits:h.credits,equipment:h.shipEquipment}),owned);
});

test('migrating an old space in a full queue retains its ticket and FIFO position',async()=>{
 const f=await world(),s=f.state,w=f.window,template=copy(f.ship);
 s.civilianTraffic.ships=Array.from({length:16},(_,i)=>({...copy(template),id:200+i,system:1,port:3,x:10000+i*500,y:10000,localLeg:null,journey:null,task:null,nextActionAt:10000}));
 f.lives.invalidateMembership(s);f.lives.initialize(s);
 const api=w.nativePortDocking;for(const h of s.civilianTraffic.ships)api.request(s,h,1,3);
 const h=s.civilianTraffic.ships[7],record=s.portDocking.ships['civilian:'+h.id],before=api.inspect(s,h),pose={x:h.x,y:h.y};
 record.layoutVersion=1;const migrated=api.request(s,h,1,3);
 assert.equal(migrated.kind,'queue');assert.equal(migrated.ticket,before.ticket);assert.equal(api.inspect(s,h).queuePosition,before.queuePosition);
 assert.equal(migrated.layoutVersion,api.holdingLayoutVersion);assert.deepEqual({x:h.x,y:h.y},pose);
});

test('an orphaned operational ship resumes its scheduler while owned, disabled and paid-repair ships retain their controls',async()=>{
 const f=await world(),s=f.state,w=f.window,template=copy(f.ship),actors=Array.from({length:4},(_,i)=>({...copy(template),id:400+i,system:1,port:3,x:4000+i*500,y:4000,phase:'docked',lifeVersion:1,dockingVersion:1,nextActionAt:null,localLeg:null,journey:null}));
 const [idle,owned,disabled,repair]=actors;
 idle.task={id:'idle',kind:'idle',status:'active',phase:'idle'};
 owned.playerOwned=true;owned.fleetOrder={mode:'hold'};disabled.phase='disabled';disabled.hull=1;
 repair.task={id:'paid',kind:'repair',status:'active',phase:'repairing',requirements:{hull:40,shields:40,cost:10}};repair.nextActionAt=100;repair.hull=10;
 s.civilianTraffic.ships=actors;const saved=actors.slice(1).map(copy);
 f.lives.invalidateMembership(s);f.lives.initialize(s);
 assert.equal(idle.nextActionAt,w.nativeSimulation.seconds(s));assert.equal(idle.needsDockRecovery,true);
 for(let i=1;i<actors.length;i++)assert.deepEqual(copy(actors[i]),saved[i-1]);
 f.step(.25);assert.ok(idle.nextActionAt>0||idle.localLeg||idle.navigationRequest);assert.equal(repair.hull,10);assert.equal(repair.nextActionAt,100);
});
