'use strict';
// Node 20+; no dependencies. Run from a trusted game checkout.
const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm');
const assert=require('node:assert/strict');
const dir=path.resolve(__dirname,'../html-games/broken-mirror-port');
const read=name=>fs.readFileSync(path.resolve(dir,name.split('?')[0]),'utf8');
let rng=1;
function random(){rng=(Math.imul(1664525,rng)+1013904223)>>>0;return rng/4294967296}
async function boot(){
  global.self=global;
  Math.random=random;
  global.fetch=async name=>({ok:true,json:async()=>JSON.parse(read(name))});
  global.importScripts=(...names)=>{for(const name of names)require(path.resolve(dir,name.split('?')[0]))};
  require(path.join(dir,'world-bootstrap-worker.js'));
  // Use the game's own startup worker manifest and its local asset loader.
  const hub=read('system-hub.js');
  const sol=vm.runInNewContext(hub.slice(hub.indexOf('const solPopulation='),hub.indexOf('const goods ='))+';sol');
  global.createShowcaseEffects=()=>({});
  for(const file of ["starter-effects","earth-profiles","federation-profiles","new-ship-profiles","orion-profiles","klingon-profiles","romulan-profiles","vulcan-profiles","cardassian-profiles","ferengi-dominion-profiles","independent-profiles","earth-effects","constitution-showcase-lights","constitution-damage"])importScripts("../flashtrek-broken-mirror/"+file+".js");
  const profiles=Array.from(starterShips,([id,{width,height,displayRatio}])=>[id,{width,height,displayRatio}]);
  let response;
  global.postMessage=m=>response=m;
  await onmessage({data:{sol,profiles,seed:{day:1,system:1,shipType:6,x:0,y:0}}});
  if(!response?.ok)throw Error(response?.error||'Missing startup snapshot');
  importScripts('population-simulation.js','world-time.js','travel-events.js','sol-flight.js',
    'native-navigation.js','cargo-permits.js','player-contracts.js');
  return response.snapshot;
}
function episode(snapshot,seed,limit=3){
  const start=performance.now();
  rng=seed;
  const faction=(seed-1)%6, f=VexedMirrorWorld.factionStarts[faction];
  let s=nativeNavigation.initialize({...structuredClone(snapshot),day:1,faction,system:f.myplanet,
    shipType:f.playership,latinum:f.mylatinum,antimatter:f.myantimatter,nav:0,x:0,y:0,landed:true});
  nativeNavigation.attach({getGame:()=>s});
  const hull=nativeShipDefinitions.forEntity(s);
  s.hull=hull.hull;s.shields=hull.shields;
  const legs=[];
  let reason='completed';
  const check=result=>{assert(result.ok,result.error);return result};
  for(let i=0;i<limit;i++){
    const fromSystem=s.system,fromPort=nativeSystemCatalog.currentId(s);
    const options=nativePlayerContracts.offers(s,fromSystem,fromPort)
      .filter(q=>q.maxLoad>0&&(q.clearance.allowed||q.clearance.fee<=s.latinum))
      .map(q=>({...q,value:(q.maxLoad*q.rate-(q.clearance.allowed?0:q.clearance.fee))*(0.65+0.7*random())/(5000+q.distance)}))
      .sort((a,b)=>b.value-a.value);
    let choice;
    for(const q of options){
      const journey=nativeNavigation.call('state',{system:q.toSystem,body:q.to}).selected;
      if(journey.canTravel&&journey.destinationSystem===q.toSystem){choice={q,journey};break}
    }
    if(!choice){reason=options.length?'no reachable offer':'no loadable offer';break}
    const {q,journey}=choice;
    const order={fromSystem,fromPort,toSystem:q.toSystem,toPort:q.to,good:q.good,tons:q.maxLoad};
    if(!q.clearance.allowed)check(nativeNpcLives.buyPlayerFreightPermit(s,order));
    const {job}=check(nativeNpcLives.loadPlayerFreight(s,order));
    s.landed=false;
    s=vexedTravelEvents.plan(s,journey,random).next;
    nativeWorldTime.settleTransit(s);
    // Skip the final approach and dock at the selected destination.
    nativeSystemCatalog.arrive(s,nativeSystemCatalog.bodies(s.system).find(b=>b.id===journey.bodyId),vexedSolFlight.bodyPosition(nativeSystemCatalog.bodies(s.system).find(b=>b.id===journey.bodyId)));
    s.landed=true;
    const before=s.latinum;
    check(nativeNpcLives.deliverPlayerFreight(s,job.id));
    assert.equal(s.latinum-before,job.pay);
    assert.equal(s.localContracts.length,0);
    assert(s.antimatter>=0);
    legs.push({...order,pay:job.pay,day:s.day,fuel:s.antimatter});
  }
  return {seed,faction:f.name,reason,legs,net:s.latinum-f.mylatinum,ms:performance.now()-start};
}
const {Worker,isMainThread,parentPort,workerData}=require('node:worker_threads');
const os=require('node:os');
async function main(){
  const [games=100,workers=1,limit=3]=process.argv.slice(2).map(Number);
  assert([games,workers,limit].every(v=>Number.isSafeInteger(v)&&v>0)&&workers<=games);
  const start=performance.now(),results=[];
  let next=0;
  await Promise.all(Array.from({length:workers},()=>new Promise((resolve,reject)=>{
    const w=new Worker(__filename,{workerData:{limit}});
    w.on('error',reject);
    w.on('exit',code=>code?reject(Error('Worker exit '+code)):resolve());
    w.on('message',r=>{
      if(r){results.push(r);console.error(results.length,r.seed,r.faction,r.reason,r.legs.length,Math.round(r.ms));}
      w.postMessage(next<games?++next:0);
    });
  })));
  const seconds=(performance.now()-start)/1000;
  assert.equal(new Set(results.map(r=>r.seed)).size,games);
  const times=results.map(r=>r.ms).sort((a,b)=>a-b);
  const summary={cpu:os.cpus()[0].model,node:process.version,games,workers,limit,seconds,
    completed:results.filter(r=>r.reason==='completed').length,
    deliveries:results.reduce((n,r)=>n+r.legs.length,0),
    medianMs:times[Math.ceil(games*.5)-1],p95Ms:times[Math.ceil(games*.95)-1],
    gamesPerHour:3600*games/seconds,hoursPer100k:seconds*100000/games/3600};
  console.error(summary);
  console.log(JSON.stringify({summary,results:results.sort((a,b)=>a.seed-b.seed)},null,2));
}
if(isMainThread)main().catch(e=>{console.error(e);process.exit(1)});
else boot().then(snapshot=>{
  parentPort.on('message',seed=>{
    if(!seed)return parentPort.close();
    parentPort.postMessage(episode(snapshot,seed,workerData.limit));
  });
  parentPort.postMessage(null);
});
