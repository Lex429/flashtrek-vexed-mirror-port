/* Paid hull production. The existing saved fleet owns all commissioned vessels. */
(() => {
  'use strict';
  const station=Object.freeze({id:'earth-heavy-shipyard',name:'Earth Heavy Shipyard',system:1,bodyId:3,artworkId:278,size:340});
  const now=s=>window.nativeSimulation.seconds(s);
  const facilities=Object.freeze([
    {level:1,name:'Orbital outpost',price:0,description:'Runabouts, scouts and light escorts.'},
    {level:2,name:'Escort assembly',price:10000,description:'Local freight, stronger escorts and survey ships.'},
    {level:3,name:'Fleet shipyard',price:25000,description:'Industrial transport, cruisers and medical response.'},
    {level:4,name:'Advanced construction',price:60000,description:'Deep-space freight, assault ships and exploration.'},
    {level:5,name:'Capital drydock',price:120000,description:'Armored freight, command ships and deep-space flagships.'},
    {level:6,name:'Federation starbase',price:300000,description:'Heavy capital construction and full fleet access.'}
  ].map(Object.freeze));
  const branches=Object.freeze([
    {id:'cargo',name:'Cargo & transport',short:'Logistics',description:'Freight tugs, industrial transport and armored cargo ships.',metric:'cargo',color:'#65d5ba'},
    {id:'combat',name:'Combat fleet',short:'Tactical',description:'Escorts to capital ships. Stronger hulls and shields.',metric:'defence',color:'#f0ba77'},
    {id:'support',name:'Science & support',short:'Expedition',description:'Survey, medical response and deep-space exploration.',metric:'specialist',color:'#8db8ff'}
  ].map(Object.freeze));
  // Unlock policy is explicit role data; hull stats and equipment stay with their owners.
  const designs=new Map();
  function design(branch,rows){for(const [id,level,parent,role]of rows)if(window.nativeFederationShips.purchasableIds.includes(id))designs.set(id,Object.freeze({id,branch,level,parent,role}));}
  design('cargo',[[7,1,null,'Light transport'],[10,2,7,'Bulk cargo tug'],[12,2,7,'Local transport'],[13,2,7,'Cargo shuttle'],[8,3,13,'Freight transport'],[56,3,13,'Industrial tug'],[57,3,13,'Industrial tug'],[9,3,13,'Cargo carrier'],[4,4,9,'Deep-space freighter'],[416,5,4,'Armored freight']]);
  design('combat',[[6,1,null,'Light escort'],[3,2,6,'Patrol frigate'],[14,2,6,'Escort frigate'],[45,2,6,'Heavy escort'],[2,3,45,'Cruiser'],[441,3,45,'Cruiser'],[1,3,45,'Strike cruiser'],[11,3,45,'Tactical cruiser'],[15,3,45,'Heavy cruiser'],[46,3,45,'Fleet cruiser'],[34,4,15,'Assault escort'],[442,4,15,'Assault escort'],[443,4,15,'Assault escort'],[444,4,15,'Assault escort'],[37,4,15,'Multi-vector assault'],[33,4,15,'Heavy strike cruiser'],[38,5,33,'Command cruiser'],[433,5,33,'Command cruiser'],[445,5,33,'Command cruiser'],[49,5,33,'Fleet dreadnaught'],[60,6,49,'Heavy capital ship']]);
  design('support',[[436,1,null,'Expedition shuttle'],[437,1,null,'Expedition shuttle'],[5,2,437,'Survey vessel'],[434,2,437,'Exploration vessel'],[435,2,437,'Exploration vessel'],[58,3,5,'Medical response'],[36,4,5,'Deep-space explorer'],[438,4,5,'Deep-space explorer'],[439,4,5,'Deep-space explorer'],[450,4,5,'Experimental science vessel'],[35,5,36,'Exploration flagship'],[440,5,36,'Exploration flagship']]);
  const definition=hull=>typeof hull==='object'?hull:window.nativeShipDefinitions.get(hull);
  const blueprint=hull=>designs.get(Number(definition(hull)?.id))||null;
  const requiredLevel=hull=>blueprint(hull)?.level||Math.max(1,Math.min(facilities.length,Math.ceil(Number(definition(hull)?.massClass)||1)));
  function facility(s){
    const saved=s?.shipConstruction?.facility,valid=[1,2].includes(saved?.version)&&Number.isInteger(saved.level)&&saved.level>=1&&saved.level<=facilities.length,level=valid?saved.level:1;
    const legacyBlueprints=valid?(saved.version===1?catalog(s).filter(h=>h.massClass<=level).map(h=>h.id):(Array.isArray(saved.legacyBlueprints)?saved.legacyBlueprints:[]).filter(id=>window.nativeFederationShips.purchasableIds.includes(id))):[];
    return {...facilities[level-1],spent:Number(saved?.spent)||0,legacyBlueprints};
  }
  const unlocked=(s,hull,current=facility(s))=>!!blueprint(hull)&&(current.level>=requiredLevel(hull)||current.legacyBlueprints.includes(Number(definition(hull)?.id)));
  function comparison(hull){
    const ship=definition(hull),plan=blueprint(ship),prior=plan?.parent?window.nativeShipDefinitions.get(plan.parent):null;
    return {prior,deltas:prior?[['Cargo',ship.cargo-prior.cargo,'t'],['Hull',ship.hull-prior.hull,''],['Shields',ship.shields-prior.shields,''],['DOT bays',ship.slots.repairDrone-prior.slots.repairDrone,'']].map(([label,value,unit])=>({label,value,unit})):[]};
  }
  function initialize(s){
    const value=s.shipConstruction||={version:1,nextId:1,orders:[],revenue:0,refunded:0};
    value.orders||=[];value.nextId=Math.max(1,Number(value.nextId)||1);return value;
  }
  function catalog(s){
    const ids=new Set(window.nativeFederationShips?.purchasableIds||[]);
    return window.VexedMirrorWorld.ships.filter(h=>ids.has(h.id)&&!h.devOnly).map(h=>window.nativeShipDefinitions.get(h.id));
  }
  function position(s){
    if(!s||!window.nativeSystemCatalog.sameSystem(s.system,1))return null;
    const earth=window.nativeSystemCatalog.bodies(1).find(b=>b.id===3);
    return {x:(earth?.x||0)+2200,y:(earth?.y||0)-1800};
  }
  function berth(s,type){
    const center=position({...s,system:1}),d=window.nativeShipDefinitions.dimensions({shipType:type},'civilian');
    const height=d.height,span=station.size,plan=window.shipConstruction.profile(window.nativeShipDefinitions.get(type));
    const b=window.shipConstruction.berth(plan),release=window.shipConstruction.release(plan,height,span,1);
    const x=center.x+(b.u-.5)*span,y=center.y+(b.v-.5)*span*1421/1107;
    return {x,y,height,launchX:x+release.x,launchY:y+release.y,heading:release.rotation-Math.PI/2};
  }
  const write=(s,save)=>{try{return (save?save():window.nativeSaveStorage.write(s))||{ok:false,error:'The save could not be verified.'};}catch(e){return {ok:false,error:e.message};}};
  function yardAccess(s){
    const center=position(s);if(!center)return {ok:false,error:'Travel to Sol to use Earth Heavy Shipyard.'};
    const p=window.vexedSolFlight.shipPosition(s);
    if(Math.hypot(p.x-center.x,p.y-center.y)>1400)return {ok:false,error:'Fly within 1,400 units of Earth Heavy Shipyard.'};
    if(s.hull<=0||s.phase==='disabled'||s.pendingTransit||s.localCruise)return {ok:false,error:'Finish your approach before using the shipyard.'};
    return {ok:true};
  }
  function facilityUpgrade(s){
    const current=facility(s),next=facilities[current.level]||null,price=next?(s?.devMode?0:next.price):0,access=yardAccess(s);
    return {ok:!!next,current,next,price,affordable:!!s&&(s.devMode||Number(s.latinum)>=price),available:!!next&&access.ok,
      unlocks:next?catalog(s).filter(h=>requiredLevel(h)===next.level&&!unlocked(s,h,current)):[],error:!next?'The facility is fully upgraded.':access.error||null};
  }
  function upgradeFacility(s,{level,requestId}={},save){
    const access=yardAccess(s);if(!access.ok)return access;
    const prior=requestId&&s.shipConstruction?.facility?.history?.find(item=>item.requestId===String(requestId));
    if(prior)return {ok:true,repeated:true,upgrade:prior};
    const q=facilityUpgrade(s);if(!q.ok)return {ok:false,error:q.error};
    if(level!==undefined&&level!==q.next.level)return {ok:false,error:'Upgrade the facility one level at a time. Refresh the shipyard and try again.'};
    if(!q.affordable)return {ok:false,error:'Not enough latinum for this facility upgrade.'};
    const had=Object.hasOwn(s,'shipConstruction'),before=had?JSON.stringify(s.shipConstruction):null,money=s.latinum,value=initialize(s);
    const item={from:q.current.level,to:q.next.level,price:q.price,at:now(s),requestId:requestId?String(requestId):null};
    value.facility={version:2,level:q.next.level,spent:q.current.spent+q.price,legacyBlueprints:q.current.legacyBlueprints,history:[...(value.facility?.history||[]),item]};s.latinum=Number(s.latinum||0)-q.price;
    const saved=write(s,save);if(!saved.ok){if(had)s.shipConstruction=JSON.parse(before);else delete s.shipConstruction;s.latinum=money;return saved;}
    return {ok:true,upgrade:item,unlocks:q.unlocks.map(h=>h.id),message:`Facility upgraded to level ${q.next.level}: ${q.next.name}. ${q.unlocks.length} additional ship classes unlocked.`};
  }
  function quote(s,type){
    const hull=catalog(s).find(h=>h.id===Number(type));if(!hull)return {ok:false,error:'This hull is not sold at Earth Heavy Shipyard.'};
    const plan=window.shipConstruction.profile(hull),price=Math.max(0,Math.round(Number(hull.price)||0));
    const level=requiredLevel(hull),current=facility(s),available=unlocked(s,hull,current);
    return {ok:true,hull,blueprint:blueprint(hull),price,seconds:plan.seconds,affordable:s.devMode||Number(s.latinum)>=price,requiredLevel:level,facilityLevel:current.level,unlocked:available,
      requirement:available?`Facility level ${level} unlocked`:`Requires facility level ${level}: ${facilities[level-1].name}.`};
  }
  function order(s,{shipType,name='',requestId}={},save){
    if(!s||!position(s))return {ok:false,error:'Travel to Sol to order a ship.'};
    const p=window.vexedSolFlight.shipPosition(s),center=position(s);
    if(Math.hypot(p.x-center.x,p.y-center.y)>1400)return {ok:false,error:'Fly within 1,400 units of Earth Heavy Shipyard to order a ship.'};
    if(s.hull<=0||s.phase==='disabled'||s.pendingTransit||s.localCruise)return {ok:false,error:'Finish your approach before ordering a ship.'};
    const q=quote(s,shipType);if(!q.ok)return q;
    const prior=requestId&&s.shipConstruction?.orders?.find(o=>o.requestId===String(requestId));
    if(prior)return {ok:true,order:prior,repeated:true};
    if(!q.unlocked)return {ok:false,error:q.requirement};
    const value=initialize(s);
    if(value.orders.filter(o=>!['commissioned','cancelled'].includes(o.status)).length>=20)return {ok:false,error:'The construction queue is full.'};
    if(!q.affordable)return {ok:false,error:'Not enough latinum for this ship.'};
    const before=JSON.stringify(value),money=s.latinum,at=now(s),startAt=value.orders.reduce((n,o)=>o.status==='cancelled'?n:Math.max(n,o.finishAt||0),at);
    const item={id:value.nextId++,shipType:q.hull.id,name:String(name).trim().slice(0,60)||`${q.hull.name} ${value.nextId-1}`,
      requestId:requestId?String(requestId):null,status:'ordered',orderedAt:at,startAt,finishAt:startAt+q.seconds,
      duration:q.seconds,price:s.devMode?0:q.price,station:station.id,system:1};
    s.latinum=Number(s.latinum||0)-item.price;value.revenue+=item.price;value.orders.push(item);
    const saved=write(s,save);if(!saved.ok){s.shipConstruction=JSON.parse(before);s.latinum=money;return saved;}
    return {ok:true,order:item,message:`${item.name} ordered. Construction ${startAt>at?'queued':'started'}.`};
  }
  function cancel(s,id,save){
    const value=initialize(s),item=value.orders.find(o=>o.id===Number(id));
    if(!item||item.status!=='ordered'||now(s)>=item.startAt)return {ok:false,error:'Only ships waiting for a construction berth can be cancelled.'};
    const before=JSON.stringify(value),money=s.latinum;item.status='cancelled';s.latinum+=item.price;value.refunded+=item.price;
    let cursor=now(s);for(const o of value.orders)if(!['commissioned','cancelled'].includes(o.status)){
      if(o.startAt<=now(s)){cursor=o.finishAt;continue;}o.startAt=cursor;o.finishAt=cursor+o.duration;cursor=o.finishAt;
    }
    const saved=write(s,save);if(!saved.ok){s.shipConstruction=JSON.parse(before);s.latinum=money;return saved;}
    return {ok:true,message:'Queued ship cancelled and payment refunded.'};
  }
  function advance(s,dt,save){
    if(!s||window.nativeSimulation.blocked())return {ok:true,commissioned:0};
    const value=s.shipConstruction;if(!value)return {ok:true,commissioned:0};
    let count=0;
    for(const item of value.orders){
      if(item.status!=='ordered'||now(s)<item.finishAt)continue;
      // A saved order's identity is the commissioning key, including after interrupted writes.
      const existing=s.constructionOrder===item.id?s:s.civilianTraffic?.ships?.find(ship=>ship.constructionOrder===item.id&&ship.playerOwned);
      if(existing){item.status='commissioned';item.shipId=existing.id;continue;}
      window.nativeCivilianTraffic.initialize(s);
      const ships=s.civilianTraffic.ships,b=berth(s,item.shipType),definition=window.nativeShipDefinitions.get(item.shipType);
      const ship={id:window.nativeCivilianPopulation?.nextId?.(s)??ships.reduce((n,h)=>Math.max(n,Number(h.id)||0),-1)+1,name:item.name,shipType:item.shipType,
        playerOwned:true,constructionOrder:item.id,vesselId:station.id+':'+item.id,ownerGovernmentId:16,npcRole:'faction',role:'player-fleet',
        system:1,stationSystem:1,homeSystem:1,operatingBase:1,port:3,x:b.launchX,y:b.launchY,heading:b.heading,speed:0,
        previousX:b.launchX,previousY:b.launchY,phase:'holding',hull:definition.hull,shields:definition.shields,
        credits:0,cargo:null,oreHold:0,lifeVersion:1,lifeScheduleToken:1,taskSequence:0,recentEvents:[],
        homeBase:{system:1,port:3},nextActionAt:item.finishAt+.01,
        fleetOrder:{mode:'park',system:1,x:b.launchX+360+(item.id%4)*90,y:b.launchY+(item.id%5-2)*110}};
      window.nativeShipEquipment.ensure(s,ship,definition.equipment);
      const fitted=window.nativeShipDefinitions.forEntity(s,ship,{category:'civilian'});ship.hull=fitted.hull;ship.shields=fitted.shields;
      ships.push(ship);item.status='commissioned';item.shipId=ship.id;item.commissionedAt=now(s);
      const saved=write(s,save);
      if(!saved.ok){ships.splice(ships.indexOf(ship),1);item.status='ordered';delete item.shipId;delete item.commissionedAt;return {...saved,commissioned:count};}
      window.nativeNpcLives.invalidateMembership(s);window.nativeShipSystems.invalidateShips(s,1);count++;
    }
    return {ok:true,commissioned:count};
  }
  const fleet=s=>(s.civilianTraffic?.ships||[]).filter(ship=>ship.playerOwned);
  function command(s,id,mode,system=s.system,save){
    if(window.nativeFleetMissions)return window.nativeFleetMissions.assign(s,[id],mode,system,save);
    const ship=fleet(s).find(h=>h.id===Number(id));
    if(!ship||ship.hull<=0||['disabled','destroyed'].includes(ship.phase))return {ok:false,error:'This fleet ship is unavailable.'};
    if(!['hold','follow','travel'].includes(mode))return {ok:false,error:'Choose a fleet order.'};
    if(!window.VexedMirrorWorld.systems.some(h=>h.id===Number(system)))return {ok:false,error:'Choose a valid destination system.'};
    const before=JSON.stringify(ship),p=window.vexedSolFlight.shipPosition(s);
    ship.fleetOrder={mode,system:Number(system),x:mode==='hold'?ship.x:p.x,y:mode==='hold'?ship.y:p.y};
    if(!ship.journey){delete ship.localLeg;delete ship.navigationRequest;ship.phase='holding';window.nativeShipMotion.stop(ship,{preserveImpulse:true});}
    ship.nextActionAt=now(s)+.01;ship.lifeScheduleToken=(ship.lifeScheduleToken||0)+1;
    const saved=write(s,save);if(!saved.ok){for(const key of Object.keys(ship))delete ship[key];Object.assign(ship,JSON.parse(before));return saved;}
    window.nativeNpcLives.invalidateMembership(s);window.nativeShipSystems.refreshShip(s,ship,'civilian');
    return {ok:true,message:`${ship.name}: ${mode==='follow'?'following your flagship':mode==='hold'?'holding position':'travelling to '+window.VexedMirrorWorld.systems.find(h=>h.id===Number(system)).name}.`};
  }
  function takeCommand(s,id,save){
    const ship=fleet(s).find(h=>h.id===Number(id));
    if(window.nativeNpcPrometheus?.active(ship))return {ok:false,error:'Let this ship rejoin its multi-vector sections before transferring command.'};
    if(ship&&window.nativeFleetMissions?.working(ship))return {ok:false,error:'Let this ship finish its current mining or cargo run before transferring command.'};
    if(!ship||ship.hull<=0||ship.phase==='disabled'||ship.journey)return {ok:false,error:'This vessel is unavailable for command transfer.'};
    if(ship.system!==s.system||s.localCruise||s.shipyardDock||s.pendingTransit)return {ok:false,error:'Meet the vessel in open space before transferring command.'};
    const p=window.vexedSolFlight.shipPosition(s);
    if(Math.hypot(ship.x-p.x,ship.y-p.y)>1400)return {ok:false,error:'Move within 1,400 units of the vessel to transfer command.'};
    const blocked=window.nativePrometheus?.blockedTravel(s);if(blocked)return blocked;
    const capacity=window.nativeShipDefinitions.forEntity(s,ship,{category:'civilian'}).cargo;
    if(window.nativeShipEquipment.cargoUsed(s)>capacity)return {ok:false,error:'Cargo aboard exceeds the capacity of the selected vessel.'};
    if(window.nativeShipRepairs?.playerDronesDeployed(s)||Object.values(ship.shipEquipment?.instances||{}).some(i=>i.category==='repairDrone'&&!['stowed','destroyed'].includes(i.phase||'stowed')))return {ok:false,error:'Recover deployed repair Dots before transferring command.'};
    const fields=['shipType','hull','shields','shipEquipment','weaponLoadout','weapons','weaponInventory','repairBay','shipThrusters','shipRefit','inventoryLayout','miningTool','mineralUpgrades','tugEngineLevel','constructionOrder','vesselId'];
    const before=Object.fromEntries([...fields,'shipName','shipClass','x','y','angle','vx','vy','speed','phase','landed'].map(k=>[k,{present:Object.hasOwn(s,k),value:s[k]}])),oldShip=JSON.parse(JSON.stringify(ship));
    const oldName=s.shipName,oldHeading=s.angle,oldVx=s.vx,oldVy=s.vy,oldSpeed=s.speed;
    for(const key of fields){const value=s[key];if(Object.hasOwn(ship,key))s[key]=ship[key];else delete s[key];if(before[key].present)ship[key]=value;else delete ship[key];}
    s.shipName=ship.name;s.shipClass=window.nativeShipDefinitions.get(s.shipType).name;
    const body=s.system===1?window.nativeSystemCatalog.bodies(1).find(b=>b.id===window.nativeSystemCatalog.currentId(s)):null;
    s.x=oldShip.x-(body?.x||0);s.y=oldShip.y-(body?.y||0);s.angle=oldShip.heading;s.vx=oldShip.vx||0;s.vy=oldShip.vy||0;s.speed=oldShip.speed||0;s.phase='flight';s.landed=false;
    ship.name=oldName||window.nativeShipDefinitions.get(ship.shipType).name;ship.x=p.x;ship.y=p.y;ship.previousX=p.x;ship.previousY=p.y;ship.heading=oldHeading;ship.vx=oldVx||0;ship.vy=oldVy||0;ship.speed=oldSpeed||0;
    ship.vesselId||='flagship:original';
    delete ship.localLeg;delete ship.navigationRequest;ship.phase='holding';ship.fleetOrder={mode:'hold',system:ship.system,x:ship.x,y:ship.y};ship.nextActionAt=now(s)+.01;ship.lifeScheduleToken++;
    const saved=write(s,save);if(!saved.ok){for(const [key,item] of Object.entries(before)){if(item.present)s[key]=item.value;else delete s[key];}for(const key of Object.keys(ship))delete ship[key];Object.assign(ship,oldShip);return saved;}
    window.nativeNpcLives.invalidateMembership(s);window.nativeShipSystems.invalidateShips(s,s.system);
    return {ok:true,message:`Command transferred to ${s.shipName}. ${ship.name} remains in your fleet.`};
  }
  function orders(s){return (s.shipConstruction?.orders||[]).map(item=>({...item,...window.shipConstruction.sample(window.shipConstruction.profile(window.nativeShipDefinitions.get(item.shipType)),Math.max(0,now(s)-item.startAt)),
    queued:now(s)<item.startAt,wait:Math.max(0,item.startAt-now(s))}));}
  const active=s=>s.shipConstruction?.orders?.find(o=>o.status==='ordered'&&o.startAt<=now(s))||null;
  window.nativeShipConstruction=Object.freeze({station,facilities,branches,blueprint,comparison,unlocked,facility,requiredLevel,facilityUpgrade,upgradeFacility,initialize,catalog,position,berth,quote,order,cancel,advance,orders,active,fleet,command,takeCommand});
})();
