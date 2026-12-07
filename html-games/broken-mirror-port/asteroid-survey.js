/* Saved survey observations of existing rocks. Inspection never discovers ore or runs physics. */
(() => {
  'use strict';
  const range=2500,limit=4096;
  const catalog=()=>window.nativeRegionalMinerals?.ores||{};
  const point=value=>value&&Number.isFinite(value.x)&&Number.isFinite(value.y);
  const valid=row=>row&&Number.isSafeInteger(row.id)&&row.id>=0&&Number.isInteger(row.system)&&point(row)&&typeof row.ore==='string'&&Object.hasOwn(catalog(),row.ore);
  const saved=state=>state?.asteroidSurvey?.version===1?state.asteroidSurvey:null;
  const ship=state=>window.nativeManualFlight.position(state);
  const depleted=state=>new Set([...(state.minedAsteroids||[]),...(state.destroyedAsteroids||[])]);
  function observation(state,row,origin,gone,known){
    // Only nearby observations may use a live pose. Distant rows retain their
    // last scan position, without building another system or loading artwork.
    const near=Math.hypot(row.x-origin.x,row.y-origin.y)<=range;
    const sameFrame=row.system===Number(state.system)||row.id>=1_000_000_000;
    const rock=near&&sameFrame?window.nativeSolAsteroids.find(row.id,state.system):null;
    const anchor=rock&&window.nativeManualFlight.anchor(state.system);
    const x=anchor?anchor.x+rock.x:row.x,y=anchor?anchor.y+rock.y:row.y;
    const distance=Math.hypot(x-origin.x,y-origin.y),inRange=!!rock&&distance<=range;
    const type=known.has(row.ore)||row.chart?row.ore:'unknown';
    const name=type==='unknown'?'Unknown asteroid':catalog()[type].name.replace(/\s+ore$/i,'')+' asteroid';
    const exhausted=gone.has(row.id);
    const claimed=!exhausted&&inRange&&!!window.nativeCivilianTraffic?.isMiningRock?.(state,row.id);
    return {id:row.id,system:row.system,x,y,type,name,distance,inRange,region:row.region||'Asteroid field',
      chart:row.chart||null,depleted:exhausted,claimed,status:exhausted?'Depleted':claimed?'Being mined':inRange?'In scan range':row.chart?'Purchased coordinates':'Last known position',
      miningTier:catalog()[row.ore].tier||1,miningLaser:window.nativeRegionalMinerals.requirement(row.ore).laser,
      use:type==='unknown'?'Mine a sample to identify this mineral.':catalog()[type].use};
  }
  function snapshot(state){
    const origin=state&&ship(state);
    if(!point(origin))return {ok:false,error:'Ship position is unavailable.'};
    const survey=saved(state),known=new Set(state.asteroidKnowledge?.knownTypes||[]),gone=depleted(state);
    const contacts=(Array.isArray(survey?.contacts)?survey.contacts:[]).filter(valid)
      .map(row=>observation(state,row,origin,gone,known)).sort((a,b)=>a.distance-b.distance||a.id-b.id);
    const visible=new Set([...known,...contacts.filter(row=>row.chart&&!row.depleted).map(row=>row.type)]);
    return {ok:true,range,origin:{...origin},scanned:!!survey?.lastScan,lastScan:survey?.lastScan||null,
      target:survey?.target??null,contacts,minerals:Object.entries(catalog()).filter(([type])=>visible.has(type)).map(([type,ore])=>({type,name:ore.name.replace(/\s+ore$/i,''),use:ore.use}))};
  }
  function scan(state){
    const origin=state&&ship(state),anchor=state&&window.nativeManualFlight.anchor(state.system);
    if(!point(origin)||!point(anchor))return {ok:false,error:'Ship position is unavailable.'};
    if(!window.nativeSolAsteroids.placements.length)return {ok:false,error:'Asteroid survey data is still loading. Try again shortly.'};
    const local={x:origin.x-anchor.x,y:origin.y-anchor.y};
    const rocks=window.nativeSolAsteroids.nearby(state.system,local,range);
    const previous=saved(state),rows=new Map((previous?.contacts||[]).filter(valid).map(row=>[row.id,row]));
    const gone=depleted(state);let detected=0;
    for(const rock of rocks){
      if(Math.hypot(rock.x-local.x,rock.y-local.y)>range||gone.has(rock.slotId))continue;
      const chart=rows.get(rock.slotId)?.chart;rows.delete(rock.slotId);
      rows.set(rock.slotId,{id:rock.slotId,system:Number(state.system),x:anchor.x+rock.x,y:anchor.y+rock.y,
        ore:rock.oreType,region:rock.region||'Asteroid field',...(chart?{chart}:{})});detected++;
    }
    const contacts=[...rows.values()];
    while(contacts.length>limit){const index=contacts.findIndex(row=>!row.chart&&row.id!==previous?.target);contacts.splice(index<0?0:index,1);}
    state.asteroidSurvey={version:1,contacts,target:previous?.target??null,lastScan:{x:origin.x,y:origin.y,system:Number(state.system),detected}};
    return {ok:true,detected};
  }
  function track(state,id){
    if(id===null){if(saved(state))state.asteroidSurvey.target=null;return {ok:true};}
    const data=snapshot(state),contact=data.contacts?.find(row=>row.id===Number(id));
    if(!contact)return {ok:false,error:'Scan this asteroid before tracking it.'};
    if(contact.depleted)return {ok:false,error:'This asteroid is depleted. Choose another contact.'};
    state.asteroidSurvey.target=contact.id;
    return {ok:true,contact};
  }
  function revealChart(state,contacts){
    if(!state||!Array.isArray(contacts)||!contacts.length||!contacts.every(row=>valid(row)&&typeof row.chart==='string'))return {ok:false,error:'This star map has no valid deposit coordinates.'};
    const previous=saved(state),rows=new Map((previous?.contacts||[]).filter(valid).map(row=>[row.id,row]));
    for(const row of contacts)rows.set(row.id,{...row});
    const merged=[...rows.values()];while(merged.length>limit){const index=merged.findIndex(row=>!row.chart&&row.id!==previous?.target);if(index<0)return {ok:false,error:'Your survey archive is full.'};merged.splice(index,1);}
    state.asteroidSurvey={version:1,contacts:merged,target:previous?.target??null,lastScan:previous?.lastScan||null};
    return {ok:true};
  }
  function resolve(state,id){
    const row=saved(state)?.contacts?.find(row=>row.id===Number(id)),origin=state&&ship(state);
    if(!valid(row)||!point(origin))return {ok:false,error:'Scan this asteroid before selecting it.'};
    const gone=depleted(state);if(gone.has(row.id))return {ok:false,error:'This asteroid is depleted.'};
    return {ok:true,contact:observation(state,row,origin,gone,new Set(state.asteroidKnowledge?.knownTypes||[]))};
  }
  function guidance(state){
    const survey=saved(state),row=survey?.contacts?.find(row=>row.id===survey.target);
    if(!valid(row)||depleted(state).has(row.id))return null;
    const origin=ship(state);if(!point(origin))return null;
    const contact=observation(state,row,origin,new Set(),new Set(state.asteroidKnowledge?.knownTypes||[]));
    return {id:contact.id,kind:'asteroid',name:contact.name,dx:contact.x-origin.x,dy:contact.y-origin.y,distance:contact.distance,x:contact.x,y:contact.y};
  }
  window.nativeAsteroidSurvey=Object.freeze({range,snapshot,scan,track,guidance,resolve,revealChart});
})();
