const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {fixture}=require('./npc-economy-fixture.cjs');
const copy=value=>JSON.parse(JSON.stringify(value)),save=()=>({ok:true});
async function setup(){
 const f=await fixture({regional:true,full:false,economic:false}),w=f.window,s=f.state;
 for(const name of ['system-catalog-data','system-catalog','asteroid-survey','fleet-transfers','ship-comms','mineral-charts'])vm.runInContext(fs.readFileSync(`html-games/broken-mirror-port/${name}.js`,'utf8'),f.context);
 Object.assign(s,{devMode:false,latinum:10000,hull:1000,phase:'flight',landed:false,localBody:3,planetPopulations:{1:8},asteroidKnowledge:{version:1,knownTypes:[]}});
 return {...f,w,s,api:w.nativeMineralCharts,planet:{kind:'planet',system:1,body:3}};
}
async function shipSeller(){
 const f=await setup(),{s,w,ship:h}=f;
 Object.assign(h,{system:1,homeSystem:1,x:100,y:0,hull:1000,phase:'holding',credits:5000});
 for(const key of ['localLeg','journey','task','retaliationId','retaliationTargetId','factionResponse'])delete h[key];
 w.nativeNpcLives.refreshLocation(s,h);w.nativeShipSystems.refreshShip(s,h,'civilian');
 const ref=w.nativeShipComms.reference(w.nativeShipSystems.resolve(s,h.id,1));assert.ok(w.nativeShipComms.respond(s,ref,'trade',save).trade);
 return {...f,h,ref,seller:{kind:'ship',ref}};
}
test('cartography uses the exact live rare-deposit generator without activating distant fields, images or indexes',async()=>{
 const {w,s,api,planet}=await setup(),before=JSON.stringify(s),metrics=w.nativeSolAsteroids.metrics();
 const charts=api.offers(s,planet).charts;assert.equal(charts.length,4);
 for(const chart of charts){
  assert.ok(chart.count>=1&&chart.count<=3);assert.ok(![29,32,33,34,51,52,73].includes(chart.system));
  const anchor=w.nativeManualFlight.anchor(chart.system),rows=w.nativeSolAsteroids.surveyDeposits(chart.system);
  for(const row of chart.contacts){const metadata=rows.find(r=>r.id===row.id);assert.equal(metadata.ore,chart.type);assert.equal(row.x,anchor.x+metadata.x);assert.equal(row.y,anchor.y+metadata.y);}
 }
 assert.equal(JSON.stringify(s),before);assert.deepEqual(w.nativeSolAsteroids.metrics(),metrics);
 for(const chart of charts)for(const row of chart.contacts){const rock=w.nativeSolAsteroids.forSystem(chart.system).find(r=>r.slotId===row.id),anchor=w.nativeManualFlight.anchor(chart.system);assert.equal(rock.oreType,chart.type);assert.equal(rock.x+anchor.x,row.x);assert.equal(rock.y+anchor.y,row.y);}
});
test('a planet purchase pays its existing treasury and reveals named distant map contacts without a scan or mining unlock',async()=>{
 const {w,s,api,planet}=await setup(),chart=api.offers(s,planet).charts.find(c=>c.type==='stellarium'),bank=w.nativeNpcLives.market(s,1,3),credits=bank.credits,money=s.latinum,ore=copy(s.minerals||{}),metrics=w.nativeSolAsteroids.metrics();
 assert.ok(chart.contacts.every(row=>Math.hypot(row.x-w.nativeManualFlight.position(s).x,row.y-w.nativeManualFlight.position(s).y)>2500));
 assert.ok(api.buy(s,planet,chart.id,{price:chart.price,save}).ok);assert.equal(s.latinum,money-chart.price);assert.equal(bank.credits,credits+chart.price);
 assert.deepEqual(copy(s.minerals||{}),ore);assert.deepEqual(copy(s.asteroidKnowledge.knownTypes),[]);assert.equal(s.asteroidSurvey.lastScan,null);
 const survey=w.nativeAsteroidSurvey.snapshot(s);assert.equal(survey.scanned,false);assert.ok(survey.minerals.some(row=>row.type==='stellarium'));
 for(const row of chart.contacts){const contact=survey.contacts.find(c=>c.id===row.id);assert.equal(contact.type,'stellarium');assert.equal(contact.status,'Purchased coordinates');assert.equal(contact.inRange,false);assert.ok(w.nativeAsteroidSurvey.resolve(s,row.id).ok);}
 assert.deepEqual(w.nativeSolAsteroids.metrics(),metrics);assert.ok(w.nativeAsteroidSurvey.track(s,chart.ids[0]).ok);assert.equal(w.nativeAsteroidSurvey.guidance(s).id,chart.ids[0]);
});
test('repeat purchases, insufficient funds, stale quotes and depleted charts cannot charge or reveal anything',async()=>{
 const {s,api,planet}=await setup();let chart=api.offers(s,planet).charts[0];s.latinum=0;
 let before=JSON.stringify(s);assert.equal(api.buy(s,planet,chart.id,{save}).ok,false);assert.equal(JSON.stringify(s),before);
 s.latinum=10000;assert.equal(api.buy(s,planet,chart.id,{price:chart.price+1,save}).ok,false);
 s.minedAsteroids=chart.ids;chart=api.offers(s,planet).charts[0];assert.ok(!chart.ids.some(id=>s.minedAsteroids.includes(id)));
 const full=api.offers(s,planet).charts.find(c=>c.type==='stellarium');s.minedAsteroids.push(...full.ids);before=JSON.stringify(s);assert.equal(api.buy(s,planet,full.id,{save}).ok,false);assert.equal(JSON.stringify(s),before);
 chart=api.offers(s,planet).charts.find(c=>c.canBuy);assert.ok(api.buy(s,planet,chart.id,{save}).ok);before=JSON.stringify(s);assert.equal(api.buy(s,planet,chart.id,{save}).ok,false);assert.equal(JSON.stringify(s),before);
});
test('failed and throwing saves roll back money, the treasury, survey references and the chart archive',async()=>{
 for(const throws of [false,true]){
  const {w,s,api,planet}=await setup(),chart=api.offers(s,planet).charts[0];w.nativeNpcLives.market(s,1,3);
  const before=JSON.stringify(s);assert.equal(api.buy(s,planet,chart.id,{save:()=>{if(throws)throw Error('Storage denied');return {ok:false,error:'Quota exceeded'};}}).ok,false);
  assert.equal(JSON.stringify(s),before);
 }
});
test('a failed first chart sale also rolls back creation of a new port treasury',async()=>{
 const {w,s,api,planet}=await setup(),chart=api.offers(s,planet).charts[0],market=w.nativeNpcLives.market(s,1,3),life=s.civilianTraffic.life;
 delete life.markets[market.id];life.economicLedger.initialMarketCredits-=market.credits;
 const before=JSON.stringify(s);assert.equal(api.buy(s,planet,chart.id,{save:()=>({ok:false,error:'Test failure'})}).ok,false);assert.equal(JSON.stringify(s),before);
});
test('ship charts belong to an existing captain and conserve both balances, stock, jobs and cargo',async()=>{
 const {w,s,api,h,seller}=await shipSeller(),charts=api.offers(s,seller).charts;assert.equal(charts.length,2);
 const chart=charts.find(c=>c.canBuy),before=copy(h),money=s.latinum;assert.ok(api.buy(s,seller,chart.id,{save}).ok);
 assert.equal(s.latinum,money-chart.price);assert.equal(h.credits,before.credits+chart.price);const {credits,captainJournal,captainTrust,...after}=copy(h);assert.equal(captainJournal.entries[0].bars,chart.price);assert.equal(captainTrust.score,1);const {credits:old,...prior}=before;assert.deepEqual(after,prior);
 const other=api.offers(s,seller).charts.find(c=>c.canBuy);const failed=JSON.stringify(s);assert.equal(api.buy(s,seller,other.id,{save:()=>({ok:false})}).ok,false);assert.equal(JSON.stringify(s),failed);
 h.commsHostility={until:w.nativeSimulation.seconds(s)+100};assert.equal(api.offers(s,seller).ok,false);
});
test('charts preserve real moved coordinates and survive normal/Dev storage with depleted contacts removed',async()=>{
 const f=await setup(),{w,s,api,planet}=f,chart=api.offers(s,planet).charts.find(c=>c.type==='aetherium'),row=chart.contacts[0],frame=w.nativeManualFlight.anchor(chart.system);
 s.asteroidMotion={version:1,rocks:{[row.id]:{system:chart.system,x:row.x-frame.x+321,y:row.y-frame.y-123,angle:0,vx:0,vy:0,spin:0,at:0}}};
 const actual=api.offers(s,planet).charts.find(c=>c.id===chart.id);assert.equal(actual.contacts[0].x,row.x+321);assert.equal(actual.contacts[0].y,row.y-123);
 assert.ok(api.buy(s,planet,chart.id,{save}).ok);
 vm.runInContext(fs.readFileSync('html-games/broken-mirror-port/save-storage.js','utf8'),f.context);const data=new Map(),storage={getItem:key=>data.get(key)||null,setItem:(key,value)=>data.set(key,value)};
 assert.ok(w.nativeSaveStorage.write(s,storage).ok);const dev={...copy(s),devMode:true};delete dev.mineralCharts;delete dev.asteroidSurvey;assert.ok(w.nativeSaveStorage.write(dev,storage).ok);
 const normal=w.nativeSaveStorage.read('normal',storage);assert.equal(api.receipts(normal).length,1);assert.equal(w.nativeAsteroidSurvey.resolve(normal,row.id).contact.type,'aetherium');assert.equal(api.receipts(w.nativeSaveStorage.read('dev',storage)).length,0);
 normal.minedAsteroids.push(row.id);assert.equal(w.nativeAsteroidSurvey.resolve(normal,row.id).ok,false);assert.equal(api.offers(normal,planet).charts.find(c=>c.id===chart.id).ids.length,0);
});
test('a later local scan retains purchased ore labels and keeps other unknown ore unidentified',async()=>{
 const {w,s,api,planet}=await setup(),chart=api.offers(s,planet).charts[0];assert.ok(api.buy(s,planet,chart.id,{save}).ok);
 const row=chart.contacts[0],anchor=w.nativeManualFlight.anchor(row.system);Object.assign(s,{system:row.system,x:row.x-anchor.x,y:row.y-anchor.y});
 assert.ok(w.nativeAsteroidSurvey.scan(s).ok);const contacts=w.nativeAsteroidSurvey.snapshot(s).contacts;
 assert.equal(contacts.filter(c=>c.id===row.id).length,1);assert.equal(contacts.find(c=>c.id===row.id).type,chart.type);assert.ok(contacts.some(c=>c.type==='unknown'));
 assert.deepEqual(copy(s.asteroidKnowledge.knownTypes),[]);
});
test('the bounded survey archive retains purchased contacts and the selected target through later scans',async()=>{
 const {w,s,api,planet}=await setup(),chart=api.offers(s,planet).charts[0],target=10000000;
 s.asteroidSurvey={version:1,target,lastScan:{system:1,x:0,y:0,detected:0},contacts:Array.from({length:4096},(_,i)=>({id:target+i,system:1,x:10000+i,y:0,ore:'trellium',region:'Old survey'}))};
 assert.ok(api.buy(s,planet,chart.id,{save}).ok);assert.equal(s.asteroidSurvey.contacts.length,4096);assert.equal(s.asteroidSurvey.target,target);
 assert.ok(w.nativeAsteroidSurvey.scan(s).ok);assert.ok(s.asteroidSurvey.contacts.length<=4096);assert.ok(s.asteroidSurvey.contacts.some(row=>row.id===target));
 for(const id of chart.ids)assert.ok(s.asteroidSurvey.contacts.some(row=>row.id===id&&row.chart===chart.id));
});
test('a captain applies personal terms to charts and rechecks a stale price before taking payment',async()=>{
 const {w,s,h,api,seller}=await shipSeller(),old=api.offers(s,seller).charts.find(c=>c.canBuy);
 w.nativeCaptainExperiences.record(h,'help',h.system,0,'The drones repaired our hull.',{player:true});
 const offer=api.offers(s,seller).charts.find(c=>c.id===old.id),wallet=s.latinum;
 assert.ok(offer.price<old.price);
 assert.equal(api.buy(s,seller,old.id,{price:old.price,save}).ok,false);
 assert.equal(s.latinum,wallet);assert.equal(h.captainTrust.score,7);
 assert.equal(api.buy(s,seller,offer.id,{price:offer.price,save}).ok,true);
 assert.equal(s.latinum,wallet-offer.price);assert.equal(h.captainTrust.score,8);
});
