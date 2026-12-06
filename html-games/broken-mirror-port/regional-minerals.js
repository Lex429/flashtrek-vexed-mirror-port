/* Regional geology, ore values and explicit mineral technology data. No artwork or simulation. */
(() => {
  'use strict';
  const world=window.VexedMirrorWorld,byId=new Map(world.systems.map(s=>[Number(s.id),s]));
  const ores=Object.freeze({
    trellium:{name:'Trellium',use:'Shields and protection',value:28,tier:1},
    tritanium:{name:'Tritanium',use:'Hull strength and armor',value:24,tier:1},
    dilithium:{name:'Dilithium',use:'Weapon upgrades',value:32,tier:2},
    gallicite:{name:'Gallicite',use:'Engines and speed',value:38,tier:2},
    benamite:{name:'Benamite',use:'Advanced interstellar drives',value:180,tier:3,hardness:1.5},
    deuranium:{name:'Deuranium ore',use:'Refine into deuranium for hull repair and medical supplies',value:55,good:7,tier:1},
    iridium:{name:'Iridium',use:'Rare silver-blue metal; valuable refinery export',value:300,tier:3,hardness:2,rare:true,icon:'../flashtrek-broken-mirror/showcase-assets/rare-ores/iridium/ore.png',color:'#a9d9ff'},
    'void-crystal':{name:'Void Crystal',use:'Purple crystal from deep fissures; premium refinery export',value:650,tier:4,hardness:3,rare:true,icon:'../flashtrek-broken-mirror/showcase-assets/rare-ores/void-crystal/ore.png',color:'#c487ff'},
    aetherium:{name:'Aetherium',use:'Brilliant cyan crystal; exceptional refinery export',value:1400,tier:5,hardness:5,rare:true,icon:'../flashtrek-broken-mirror/showcase-assets/rare-ores/aetherium/ore.png',color:'#6af6f1'},
    stellarium:{name:'Stellarium',use:'Gold-white stellar mineral; the most valuable refinery export',value:2000,tier:5,hardness:8,rare:true,icon:'../flashtrek-broken-mirror/showcase-assets/rare-ores/stellarium/ore.png',color:'#ffe6a1'}
  });
  const lasers=Object.freeze(['Basic mining laser','Focused mining laser','Industrial mining laser','Plasma mining laser','Quantum mining laser']);
  const rareMixes={earth:{iridium:4},klingon:{iridium:3,'void-crystal':1},vulcan:{iridium:3,'void-crystal':1,aetherium:1},cardassian:{iridium:5,'void-crystal':1},romulan:{iridium:2,'void-crystal':2,aetherium:1},ferengi:{iridium:4,'void-crystal':1,aetherium:1,stellarium:1},frontier:{iridium:2,'void-crystal':2,aetherium:1,stellarium:1}};
  const requirements=Object.freeze(Object.fromEntries(Object.entries(ores).map(([type,ore])=>[type,Object.freeze({tier:ore.tier,laser:lasers[ore.tier-1]})])));
  const requirement=type=>requirements[type]||requirements.trellium;
  const hardnesses=Object.freeze(Object.fromEntries(Object.entries(ores).map(([type,ore])=>[type,ore.hardness||1])));
  const hardness=type=>hardnesses[type]||1;
  const mixes={
    earth:{name:'Earth and nearby independent space',weights:{trellium:60,tritanium:18,dilithium:12,gallicite:9.7,benamite:.3}},
    klingon:{name:'Klingon space',weights:{dilithium:60,tritanium:25,gallicite:5,trellium:9.7,benamite:.3}},
    vulcan:{name:'Vulcan space',weights:{gallicite:60,dilithium:18,trellium:12,tritanium:9.7,benamite:.3}},
    cardassian:{name:'Cardassian space',weights:{tritanium:60,dilithium:25,trellium:5,gallicite:9.7,benamite:.3}},
    romulan:{name:'Romulan space',weights:{gallicite:30,trellium:30,dilithium:30,tritanium:9.7,benamite:.3}},
    ferengi:{name:'Ferengi space',weights:{tritanium:30,dilithium:30,gallicite:19.85,trellium:19.85,benamite:.3}},
    frontier:{name:'Remote and dangerous frontier',weights:{tritanium:27,dilithium:26,trellium:24,gallicite:20,benamite:3}}
  };
  const major={1:'earth',2:'klingon',3:'cardassian',5:'vulcan',6:'romulan',7:'ferengi'},profiles=new Map(),nearby=new Map();
  const position=id=>byId.get(Number(id))?.mapPosition||({51:{x:-250,y:-125},52:{x:-220,y:-160}}[id])||{x:0,y:0};
  const distance=(a,b)=>Math.hypot(position(a).x-position(b).x,position(a).y-position(b).y);
  // Mining fields use their original chart seeds even after cartographic edits.
  // Travel, trading and prospecting continue to use the current positions above.
  const geologyPosition=id=>world.geologyMapPositions?.[Number(id)]||position(id);
  const geologyDistance=(a,b)=>Math.hypot(geologyPosition(a).x-geologyPosition(b).x,geologyPosition(a).y-geologyPosition(b).y);
  function region(id){
    const s=byId.get(Number(id));if(!s)return 'frontier';
    if(major[s.governmentId])return major[s.governmentId];
    if([0,13,14,15].includes(Number(s.governmentId))||!s.charted||s.governmentId===12&&geologyDistance(id,1)>180)return 'frontier';
    if(s.governmentId===12&&geologyDistance(id,1)<=120)return 'earth';
    const nearest=world.systems.filter(other=>major[other.governmentId]&&(Number(id)>53||other.id<=53)).sort((a,b)=>geologyDistance(id,a.id)-geologyDistance(id,b.id)||a.id-b.id)[0];
    return major[nearest?.governmentId]||'earth';
  }
  function profile(id){
    id=Number(id);if(!profiles.has(id)){const override=byId.get(id)?.geology,key=override?.key||region(id),mix=override||mixes[key];profiles.set(id,Object.freeze({system:id,key,name:mix.name,weights:Object.freeze({...mix.weights}),count:override?.count??(id===1?360:144+(id*17%5)*24),
      // Supplemental deposits never reshuffle an existing belt or its ore IDs.
      deposits:Object.freeze(override?.deposits||{deuranium:({earth:16,klingon:12,vulcan:20,cardassian:16,romulan:16,ferengi:12,frontier:8})[key]}),
      rareDeposits:Object.freeze({...(rareMixes[key]||rareMixes[region(id)]||rareMixes.frontier)}),
      beltNames:override?.beltNames?Object.freeze([...override.beltNames]):null}));}
    return profiles.get(id);
  }
  function neighbors(id,count=6){
    id=Number(id);if(!nearby.has(id))nearby.set(id,world.systems.filter(s=>s.id!==id).sort((a,b)=>distance(id,a.id)-distance(id,b.id)||a.id-b.id).map(s=>s.id));
    return nearby.get(id).slice(0,count);
  }
  // Chart layout revisions must never reseed an existing system's rocks.
  const beltNeighbors=(id,count=4)=>world.systems.filter(s=>s.id!==Number(id)&&(Number(id)>53||s.id<=(Number(id)===53?53:52))).sort((a,b)=>geologyDistance(id,a.id)-geologyDistance(id,b.id)||a.id-b.id).slice(0,count).map(s=>s.id);
  function seed(value){let n=value>>>0;return()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
  function oreSequence(id,count,existing=[]){
    const p=profile(id),total=count+existing.length,remaining=Object.fromEntries(Object.entries(p.weights).map(([ore,weight])=>[ore,Math.max(0,Math.floor(total*weight/100)-existing.filter(r=>r.oreType===ore).length)]));
    // Old Sol slots retain their ores, including their original rare deposits.
    if(id===1)remaining.benamite=0;
    const result=[];
    for(let i=0;i<count;i++){
      const ore=Object.keys(remaining).sort((a,b)=>remaining[b]-remaining[a]||p.weights[b]-p.weights[a])[0];result.push(ore);remaining[ore]--;
    }
    const random=seed(id*9301+712367);
    for(let i=result.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[result[i],result[j]]=[result[j],result[i]];}
    return result;
  }
  function orePrice(system,type){const ore=ores[type];if(!ore)return 0;if(type==='deuranium')return ore.value;if(ore.rare){const count=profile(system).rareDeposits[type]||0;return Math.round(ore.value*(count>=3?.9:count?1:1.25));}const weight=profile(system).weights[type];return Math.max(1,Math.round(ore.value*(weight>=30?.85:weight>=10?1:1.25)));}
  const goodForOre=type=>ores[type]?.good??0;
  const recipes=Object.freeze({
    shield:{name:'Trellium shield reinforcement',benefit:'+10% shield capacity per level',materials:{trellium:12,tritanium:4},cost:500,max:3},
    hull:{name:'Tritanium hull plating',benefit:'+10% hull capacity per level',materials:{tritanium:12,dilithium:4},cost:500,max:3},
    engine:{name:'Gallicite engine tuning',benefit:'+8% flight speed per level',materials:{gallicite:12,tritanium:4},cost:650,max:3},
    weapons:{name:'Dilithium weapon tuning',benefit:'+8% weapon damage per level',materials:{dilithium:12,trellium:4},cost:650,max:3},
    drive:{name:'Benamite interstellar drive',benefit:'+15% warp speed and fuel efficiency per level',materials:{benamite:4,gallicite:8},cost:1200,max:3}
  });
  const held=(state,type)=>Math.max(0,Math.floor(Number(type==='dilithium'?state.dilithium:state.minerals?.[type])||0));
  function level(state,kind){return Math.max(0,Math.min(3,Math.floor(Number(state.mineralUpgrades?.[state.shipType]?.[kind])||0)));}
  function upgradeQuote(state,kind){const recipe=recipes[kind];if(!recipe)return null;const current=level(state,kind),factor=current+1;return {...recipe,kind,level:current,price:recipe.cost*factor,materials:Object.fromEntries(Object.entries(recipe.materials).map(([ore,n])=>[ore,n*factor]))};}
  function stats(state,definition){
    const value={...definition};value.shields=Math.round(value.shields*(1+.1*level(state,'shield')));value.hull=Math.round(value.hull*(1+.1*level(state,'hull')));
    value.speedOrOtherStationValue*=1+.08*level(state,'engine');value.weaponDamageMultiplier=1+.08*level(state,'weapons');value.warpSpeedMultiplier=1+.15*level(state,'drive');value.antimatterUseOrPopulationEffect*=value.warpSpeedMultiplier;
    return value;
  }
  window.nativeRegionalMinerals=Object.freeze({ores,requirement,hardness,lasers,profile,neighbors,beltNeighbors,geologyPosition,position,distance,seed,oreSequence,orePrice,goodForOre,recipes,held,level,upgradeQuote,stats});
})();
