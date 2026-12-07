/* One visual selection per active world. Inspection never changes a flight order or save. */
(() => {
  'use strict';
  const selections=new WeakMap();
  const known=(state,system)=>!!state.devMode||(state.discovered||[]).some(id=>window.nativeSystemCatalog.sameSystem(id,system));
  function resolveReference(state,reference){
    if(!state||!reference)return null;
    const catalog=window.nativeSystemCatalog,flight=window.nativeManualFlight;
    if(reference.collectible){
      const result=window.nativeCollectibleNavigation?.resolve(state,reference.collectible),row=result?.contact;
      return result?.ok?{reference:{system:row.system,collectible:row.id},kind:'collectible',icon:'collectible',name:row.name,x:row.x,y:row.y}:null;
    }
    if(reference.station){
      const station=window.nativeStationNavigation?.resolve(state,reference.station);
      return station?.ok?{reference:{system:catalog.physicalId(station.system),station:station.stationId},kind:'station',icon:station.type,name:station.name,...station.point}:null;
    }
    if(reference.asteroid!==undefined){
      if(reference.asteroid===null||!Number.isSafeInteger(Number(reference.asteroid))||Number(reference.asteroid)<0)return null;
      const result=window.nativeAsteroidSurvey?.resolve(state,reference.asteroid),row=result?.contact;
      return result?.ok?{reference:{system:row.system,asteroid:row.id},kind:'asteroid',icon:'asteroid',type:row.type,name:row.name,x:row.x,y:row.y}:null;
    }
    const system=Number(reference.system);
    if(!Number.isInteger(system)||!flight.chartPosition(system))return null;
    const anchor=flight.anchor(system);if(!anchor)return null;
    if(reference.body!==undefined){
      if(!known(state,system))return null;
      const id=Number(reference.body),body=catalog.bodies(system).find(body=>body.id===id&&!body.occludedBy&&body.render!==false);
      if(!body)return null;
      const point=window.vexedSolFlight.bodyPosition(body),station=['station','starbase','outpost'].includes(body.kind);
      return {reference:{system:catalog.physicalId(system),body:id},kind:'body',icon:station?'station':body.kind==='star'?'star':'planet',bodyId:id,name:body.name,x:anchor.x+point.x,y:anchor.y+point.y};
    }
    const discovered=known(state,system),name=discovered?catalog.name(system):'Unknown system S-'+String(system).padStart(3,'0');
    const status=!discovered?'Unknown':state.planetGovts?.[system]===16?'Your territory':!state.devMode&&[29,32,33,34].includes(system)?'Forbidden':state.planetPopulations?.[system]<=0&&state.planetStrengths?.[system]<=0?'Uninhabited':window.nativeFactionStanding.relationship(state,system,{known:true}).status;
    return {reference:{system:catalog.physicalId(system)},kind:'system',icon:'system',name,known:discovered,color:window.nativeFactionStanding.colors[status],...anchor};
  }
  function select(state,reference){
    if(!state)return {ok:false,error:'Begin a game before selecting a map object.'};
    if(reference===null){selections.set(state,null);return {ok:true,selection:null};}
    const point=resolveReference(state,reference);
    if(!point)return {ok:false,error:'Choose a charted object, scanned asteroid or unlocked recovery lead.'};
    const selection=Object.freeze({...point.reference});selections.set(state,selection);
    return {ok:true,selection:{...selection}};
  }
  function get(state){
    if(!state)return null;
    if(selections.has(state)){const reference=selections.get(state);return reference?{...reference}:null;}
    const route=state.localCruise||state.arrivalApproach,station=route?.station||state.pendingTransit?.report?.destinationStationId||state.stationNavTarget;
    if(station)return {station};
    if(state.asteroidSurvey?.target!==null&&state.asteroidSurvey?.target!==undefined)return {asteroid:state.asteroidSurvey.target};
    if(state.manualTargetSystem)return {system:Number(state.manualTargetSystem)};
    return {system:route?.system??state.system,body:route?.to??state.localNavTarget??window.nativeSystemCatalog.currentId(state)};
  }
  function resolve(state){
    const reference=get(state),point=resolveReference(state,reference);
    if(reference&&!point){selections.delete(state);return resolveReference(state,get(state))||resolveReference(state,{system:state.system,body:window.nativeSystemCatalog.currentId(state)});}
    return point;
  }
  window.nativeMapSelection=Object.freeze({select,get,resolve});
})();
