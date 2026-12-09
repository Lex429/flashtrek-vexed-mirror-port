/* Purchased cartography. Geology owns deposits; survey owns the revealed contacts. */
(() => {
  'use strict';
  const types=['iridium','void-crystal','aetherium','stellarium'],rates=[80,150,250,350];
  const receipts=s=>s.mineralCharts?.version===1&&Array.isArray(s.mineralCharts.purchases)?s.mineralCharts.purchases:[];
  const hash=value=>{let n=2166136261;for(const c of String(value))n=Math.imul(n^c.charCodeAt(0),16777619);return n>>>0;};
  const gone=s=>new Set([...(s.minedAsteroids||[]),...(s.destroyedAsteroids||[])]);
  function vendor(s,ref){
    if(!s||!ref)return {ok:false,error:'Choose a chart seller.'};
    if(ref.kind==='ship'){
      const a=window.nativeShipComms.status(s,ref.ref);
      if(!a.ok||a.tradeError||!a.contact.tradeApproved)return {ok:false,error:a.error||a.tradeError||'Ask this captain to trade first.'};
      const ship=a.target.entity;
      return {ok:true,key:`ship:${ref.ref.category}:${ref.ref.id}:${ref.ref.generation||0}`,system:Number(ship.homeSystem??ship.stationSystem??ship.seedSystem??ship.system),name:a.name,holder:ship};
    }
    if(ref.kind!=='planet')return {ok:false,error:'Choose a planet or ship chart seller.'};
    const system=Number(ref.system),body=window.nativeSystemCatalog.bodies(system).find(row=>row.id===Number(ref.body));
    if(system!==Number(s.system)||!(body?.port||body?.legacyWorldId)||window.nativeSystemCatalog.population(s,body)<=0||window.nativeSystemCatalog.currentId(s)!==body.id||s.localCruise||s.arrivalApproach||s.journey||!(s.hull>0)||s.phase==='destroyed')return {ok:false,error:'Reach an inhabited planetary port to buy its star maps.'};
    return {ok:true,key:`planet:${system}:${body.id}`,system,body:body.id,name:body.name};
  }
  function definitions(seller){
    const geology=window.nativeRegionalMinerals,all=window.VexedMirrorWorld.systems.filter(row=>row.charted&&![29,32,33,34,51,52,73].includes(row.id)&&window.nativeSystemCatalog.physicalId(row.id)===row.id);
    const selected=seller.holder?types.filter((_,i)=>i===hash(seller.key)%4||i===(hash(seller.key)+1)%4):types;
    return selected.flatMap(type=>{
      const systems=all.filter(row=>geology.profile(row.id).rareDeposits[type]>0).sort((a,b)=>geology.distance(seller.system,a.id)-geology.distance(seller.system,b.id)||a.id-b.id).slice(0,3);
      const system=systems[hash(seller.key+type)%systems.length]?.id;
      return system?[{id:`mineral-chart:1:${system}:${type}`,type,system}]:[];
    });
  }
  function contacts(s,definition){
    const exhausted=gone(s),types=new Set(s.asteroidKnowledge?.knownTypes||[]),known=new Set((s.asteroidSurvey?.contacts||[]).filter(row=>row.chart||types.has(row.ore)).map(row=>row.id));
    return window.nativeSolAsteroids.surveyDeposits(definition.system).filter(row=>row.ore===definition.type&&!exhausted.has(row.id)&&!known.has(row.id)).slice(0,3).map(row=>{
      const pose=s.asteroidMotion?.rocks?.[row.id],system=Number(pose?.system??row.system),anchor=window.nativeManualFlight.anchor(system);
      return {id:row.id,system,x:anchor.x+(Number.isFinite(pose?.x)?pose.x:row.x),y:anchor.y+(Number.isFinite(pose?.y)?pose.y:row.y),ore:row.ore,region:row.region,chart:definition.id};
    });
  }
  function offers(s,ref){
    const seller=vendor(s,ref);if(!seller.ok)return {ok:false,error:seller.error,charts:[]};
    if(s.mineralCharts&&s.mineralCharts.version!==1)return {ok:false,error:'This star-map archive version cannot be changed.',charts:[]};
    if(!window.nativeSolAsteroids?.placements?.length)return {ok:false,error:'Star map records are loading. Try again shortly.',charts:[]};
    const terms=seller.holder && window.nativeCaptainTrust.terms(s,seller.holder);
    const owned=receipts(s),charts=definitions(seller).map(definition=>{
      const receipt=owned.find(row=>row.id===definition.id),rows=receipt?[]:contacts(s,definition),count=rows.length;
      const ids=receipt?receipt.contacts.filter(id=>!gone(s).has(id)):rows.map(row=>row.id);
      const rate=rates[types.indexOf(definition.type)],price=count*(terms?window.nativeCaptainTrust.price(rate,'buy',terms):rate);
      const error=receipt?'Already charted.':!count?'No new deposits in this chart.':(Number(s.latinum)||0)<price?'Not enough latinum.':'';
      return {...definition,name:window.nativeRegionalMinerals.ores[definition.type].name+' chart',systemName:window.nativeSystemCatalog.name(definition.system),count,price,bought:!!receipt,ids,contacts:rows,canBuy:!error,error};
    });
    return {ok:true,seller,charts};
  }
  function buy(s,ref,id,{save,price}={}){
    const data=offers(s,ref),chart=data.charts?.find(row=>row.id===id);
    if(!data.ok)return {ok:false,error:data.error};
    if(!chart?.canBuy)return {ok:false,error:chart?.error||'This seller does not carry that star map.'};
    if(price!==undefined&&price!==chart.price)return {ok:false,error:'The available chart has changed. Check its new price.'};
    const before={money:s.latinum,charts:s.mineralCharts,survey:s.asteroidSurvey};
    const life=s.civilianTraffic?.life,marketKeys=life?new Set(Object.keys(life.markets||{})):null,ledger=life?.economicLedger;
    const initialCredits=ledger?.initialMarketCredits,initialGoods=ledger?.initialMarketGoods?.slice();
    const sol=s.solEconomy,stockReserved=sol?.stockReserved?{...sol.stockReserved}:null,incomingReserved=sol?.incomingReserved?{...sol.incomingReserved}:null;
    const receiver=data.seller.holder||window.nativeNpcLives.market(s,data.seller.system,data.seller.body),credits=receiver.credits;
    const oldJournal=receiver.captainJournal,oldTrust=receiver.captainTrust;
    try{
      const granted=window.nativeAsteroidSurvey.revealChart(s,chart.contacts);if(!granted.ok)throw Error(granted.error);
      s.latinum=Number(s.latinum)-chart.price;receiver.credits=(Number(receiver.credits)||0)+chart.price;
      s.mineralCharts={version:1,purchases:[...receipts(s),{id:chart.id,type:chart.type,system:chart.system,contacts:[...chart.ids],paid:chart.price,seller:data.seller.key,day:Number(s.day)||1}]};
      if(data.seller.holder)window.nativeCaptainExperiences.record(receiver,'trade',receiver.system,window.nativeSimulation.seconds(s),
        `We sold you a ${chart.name} for ${chart.price} bars.`,{player:true,verb:'sold',lot:chart.name,bars:chart.price});
      const result=(save||(()=>window.nativeSaveStorage.write(s)))();if(result?.ok!==true)throw Error(result?.error||'Unable to save this star map purchase.');
      return {ok:true,id:chart.id,contacts:[...chart.ids],price:chart.price,message:`${chart.count} ${window.nativeRegionalMinerals.ores[chart.type].name} ${chart.count===1?'deposit':'deposits'} marked on your map.`};
    }catch(error){
      if(data.seller.holder){
        if(oldJournal===undefined)delete receiver.captainJournal;else receiver.captainJournal=oldJournal;
        if(oldTrust===undefined)delete receiver.captainTrust;else receiver.captainTrust=oldTrust;
      }
      s.latinum=before.money;receiver.credits=credits;
      for(const [key,value] of [['mineralCharts',before.charts],['asteroidSurvey',before.survey]])if(value===undefined)delete s[key];else s[key]=value;
      if(life&&marketKeys)for(const key of Object.keys(life.markets))if(!marketKeys.has(key))delete life.markets[key];
      if(ledger){ledger.initialMarketCredits=initialCredits;if(initialGoods)ledger.initialMarketGoods.splice(0,ledger.initialMarketGoods.length,...initialGoods);}
      if(sol)for(const [key,previous] of [['stockReserved',stockReserved],['incomingReserved',incomingReserved]]){
        if(previous===null)delete sol[key];else{for(const key2 of Object.keys(sol[key]||{}))if(!Object.hasOwn(previous,key2))delete sol[key][key2];Object.assign(sol[key],previous);}
      }
      return {ok:false,error:error.message};
    }
  }
  window.nativeMineralCharts=Object.freeze({offers,buy,receipts:s=>receipts(s).map(row=>({...row,contacts:[...row.contacts]}))});
})();
