/* Read-only facility directory and explicit manual tracking. Existing owners supply every position. */
(() => {
  'use strict';
  const types=Object.freeze([{id:'shipyard',name:'Shipyards'},{id:'construction',name:'Construction yards'},{id:'station',name:'Stations'}]);
  let catalogRef,yardsRef,heavyRef,rows=[],byId=new Map();
  function definitions(){
    const catalog=window.nativeSystemCatalog,yards=window.nativeFactionShipyards?.definitions||[],heavy=window.nativeShipConstruction?.station;
    if(catalog===catalogRef&&yards===yardsRef&&heavy===heavyRef)return rows;
    catalogRef=catalog;yardsRef=yards;heavyRef=heavy;rows=[];
    for(const yard of yards)rows.push({id:'yard:'+yard.id,name:yard.name,system:yard.system,bodyId:yard.bodyId,size:yard.size,type:'shipyard',
      services:'Ships, equipment and upgrades',description:'Orbital service yard. Approach the station to contact it and request docking.',
      position:()=>window.nativeFactionShipyards.position({system:yard.system})});
    if(heavy)rows.push({id:heavy.id,name:heavy.name,system:heavy.system,bodyId:heavy.bodyId,size:heavy.size,type:'construction',
      services:'Ship construction and fleet management',description:'Build and commission owned ships through the existing construction yard.',
      position:()=>window.nativeShipConstruction.position({system:heavy.system})});
    for(const system of catalog?.records||[])for(const body of catalog.bodies(system.id)){
      if(!['station','starbase','outpost'].includes(body.kind)||body.render===false||body.occludedBy)continue;
      rows.push({id:`body:${system.id}:${body.id}`,name:body.name,system:system.id,bodyId:body.id,size:body.size,type:'station',body:true,
        description:body.description||'A charted orbital station.',port:!!body.port,
        position:()=>window.vexedSolFlight.bodyPosition(body)});
    }
    byId=new Map(rows.map(row=>[row.id,row]));return rows;
  }
  const known=(state,system)=>!!state.devMode||(state.discovered||[]).some(id=>window.nativeSystemCatalog.sameSystem(id,system));
  function coordinates(row){
    const point=row.position(),anchor=window.nativeManualFlight.anchor(row.system);
    return point&&anchor?{x:anchor.x+point.x,y:anchor.y+point.y}:null;
  }
  function resolve(state,id){
    definitions();const row=byId.get(String(id));
    if(!row||!known(state,row.system))return {ok:false,error:'Choose a station in a discovered system.'};
    const local=row.position(),point=coordinates(row),body=window.nativeSystemCatalog.bodies(row.system).find(body=>body.id===row.bodyId);
    if(!body||!point||!Number.isFinite(point.x)||!Number.isFinite(point.y))return {ok:false,error:'This station has no navigation position.'};
    return {ok:true,stationId:row.id,name:row.name,type:row.type,system:row.system,bodyId:row.bodyId,body,local,point,size:row.size};
  }
  function snapshot(state){
    const ship=state&&window.nativeManualFlight.position(state);
    if(!ship)return {ok:false,error:'Ship position is unavailable.'};
    const catalog=window.nativeSystemCatalog;
    const stations=definitions().filter(row=>known(state,row.system)).flatMap(row=>{
      const point=coordinates(row);if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y))return [];
      const standing=window.nativeFactionStanding.relationship(state,row.system,{known:true});
      let services=row.services;
      if(row.body){const body=catalog.bodies(row.system).find(body=>body.id===row.bodyId),population=catalog.population({...state,system:row.system},body);services=row.port&&population>0?'Trade goods, ores and refinery':'No inhabited port services';}
      return [{id:row.id,name:row.name,system:catalog.physicalId(row.system),bodyId:row.bodyId,body:!!row.body,type:row.type,
        systemName:catalog.name(row.system),...point,distance:Math.hypot(point.x-ship.x,point.y-ship.y),services,description:row.description,
        standing:standing.status,government:window.VexedMirrorWorld.governments.find(g=>g.id===Number(state.planetGovts?.[row.system]??window.VexedMirrorWorld.systems.find(s=>s.id===row.system)?.governmentId))?.name||'Unknown'}];
    }).sort((a,b)=>a.distance-b.distance||a.name.localeCompare(b.name));
    return {ok:true,stations,types,current:window.nativeManualFlight.currentRegion(state).system,target:state.stationNavTarget??null};
  }
  function track(state,id){
    if(id===null){if(Object.hasOwn(state,'stationNavTarget'))state.stationNavTarget=null;return {ok:true};}
    definitions();const row=byId.get(String(id));
    if(!row||!known(state,row.system))return {ok:false,error:'Choose a station in a discovered system.'};
    if(!coordinates(row))return {ok:false,error:'This station has no navigation position.'};
    state.stationNavTarget=row.id;return {ok:true};
  }
  function guidance(state){
    if(typeof state.stationNavTarget!=='string')return null;
    definitions();const row=byId.get(state.stationNavTarget);
    if(!row||!known(state,row.system))return null;
    const point=coordinates(row),ship=window.nativeManualFlight.position(state);if(!point||!ship)return null;
    const dx=point.x-ship.x,dy=point.y-ship.y;
    return {id:row.id,kind:'station',name:row.name,...point,dx,dy,distance:Math.hypot(dx,dy)};
  }
  window.nativeStationNavigation=Object.freeze({snapshot,track,guidance,resolve});
})();
