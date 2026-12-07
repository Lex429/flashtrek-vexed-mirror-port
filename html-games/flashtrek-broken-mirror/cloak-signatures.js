/* Presentation profiles for every installed hull. These do not grant cloak
   equipment or change combat ratings. Fleet IDs match ship-picker.js. */
(() => {
  'use strict';
  const families={
    federation:{faction:'Earth / Federation',name:'Engine phase veil',color:'#83d9ff',accent:'#f2fbff',pattern:'radial',originLabel:'Engineering section → hull',origins:[[.5,.68]],distortion:.75,tempo:1.1},
    romulan:{faction:'Romulan / Reman',name:'Emerald wingfold',color:'#62f4a1',accent:'#ffe2a0',pattern:'wings',originLabel:'Central spine → wings',origins:[[.5,.48]],distortion:1,tempo:.7},
    klingon:{faction:'Klingon',name:'Disruptor shroud',color:'#ff6450',accent:'#ffc56b',pattern:'fracture',originLabel:'Reactor surge → hull seams',origins:[[.5,.65]],distortion:1.6,tempo:1.6},
    dominion:{faction:'Dominion',name:'Liquid subspace veil',color:'#bd83ff',accent:'#e9d7ff',pattern:'liquid',originLabel:'Core → overlapping ripples',origins:[[.5,.5]],distortion:1.2,tempo:.65},
    borg:{faction:'Borg',name:'Assimilation lattice',color:'#8eff36',accent:'#d9ffba',pattern:'grid',originLabel:'Central node → hull grid',origins:[[.5,.5]],distortion:.85,tempo:1.9},
    biological:{faction:'Biological',name:'Living camouflage',color:'#ff9b60',accent:'#ffd6ac',pattern:'organic',originLabel:'Living organs → membrane',origins:[[.5,.3],[.5,.68]],distortion:1.1,tempo:.55},
    vulcan:{faction:'Vulcan',name:'Logical harmonic field',color:'#ffc17c',accent:'#fff0c6',pattern:'radial',originLabel:'Reactor → balanced wavefront',origins:[[.5,.58]],distortion:.55,tempo:.8},
    cardassian:{faction:'Cardassian',name:'Amber armour veil',color:'#e9ad4a',accent:'#ffedd0',pattern:'spine',originLabel:'Power spine → armour plates',origins:[[.5,.5]],distortion:1.05,tempo:1.15},
    ferengi:{faction:'Ferengi',name:'Gilded interference',color:'#ffcc54',accent:'#fff4b7',pattern:'radial',originLabel:'Drive pods → hull',origins:[[.23,.68],[.77,.68]],distortion:1.2,tempo:1.3},
    tholian:{faction:'Tholian',name:'Crystalline phase shell',color:'#ffe57b',accent:'#fffbdc',pattern:'facets',originLabel:'Crystal core → facets',origins:[[.5,.5]],distortion:.8,tempo:1.1},
    delpin:{faction:'Delpin',name:'Azure resonance veil',color:'#63e8eb',accent:'#cefaff',pattern:'liquid',originLabel:'Quantum core → hull',origins:[[.5,.57]],distortion:.9,tempo:.9},
    independent:{faction:'Independent',name:'Ion camouflage',color:'#8acbdc',accent:'#e9f8ff',pattern:'radial',originLabel:'Drive section → hull',origins:[[.5,.7]],distortion:1,tempo:1}
  };
  const groups={federation:[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,33,34,35,36,37,38,45,46,47,49,56,57,58,60,...Array.from({length:12},(_,i)=>414+i)],klingon:[39,40,41,42,43,61],romulan:[27,28,29,53,64],vulcan:[25,26,59],cardassian:[16,31,32,62],ferengi:[17,18,19],dominion:[30,48,65],borg:[44],tholian:[20,66],delpin:[21,22,51],independent:[23,24,52,54],biological:[50,55,63]};
  const small=new Set([5,6,7,16,18,23,24,25,29,39,47,425]),large=new Set([4,15,26,27,31,32,35,38,42,44,48,49,53,60,61,62,64,65,66]);
  const overrides={
    1:{name:'Dual-nacelle veil',origins:[[.14,.69],[.86,.69]],originLabel:'Twin nacelles → saucer'},
    2:{name:'Excelsior phase cascade',origins:[[.16,.76],[.84,.76]],originLabel:'Aft nacelles → forward saucer'},
    3:{name:'Miranda phase ring',origins:[[.5,.73]],originLabel:'Aft rollbar → saucer'},
    4:{name:'Nebula sensor veil',origins:[[.5,.22],[.5,.72]],originLabel:'Sensor pod and engineering → saucer'},
    5:{name:'Nova impulse shimmer',origins:[[.5,.78]],originLabel:'Impulse drive → bow'},
    6:{name:'Saber quick-phase',origins:[[.16,.63],[.84,.63]],originLabel:'Compact nacelles → bow'},
    7:{name:'Runabout phase pulse',origins:[[.5,.81]],originLabel:'Aft drive → cockpit'},
    10:{name:'Freight-spine camouflage',pattern:'spine',origins:[[.5,.68]],originLabel:'Cargo spine → hull edges'},
    14:{origins:[[.2,.71],[.8,.71]],originLabel:'Nacelles → saucer rim'},
    17:{name:'Marauder golden mantle',origins:[[.18,.65],[.82,.65]],originLabel:'Wing drives → command hull'},
    18:{name:'Shuttle gold flash',origins:[[.5,.78]],originLabel:'Aft engine → cabin'},
    20:{name:'Tholian crystal fold',origins:[[.5,.62]],originLabel:'Crystal drive → hull facets'},
    23:{name:'Solar-sail veil',color:'#ffd3a0',accent:'#fff4db',pattern:'facets',origins:[[.5,.5]],originLabel:'Cabin → sail spars'},
    24:{name:'Fighter whiteout',color:'#d5eaff',accent:'#ffffff',origins:[[.5,.8]],originLabel:'Aft drive → fighter nose'},
    25:{name:'Warp-spine harmonic',pattern:'spine',origins:[[.5,.54]],originLabel:'Warp spine → hull edges'},
    26:{name:'Explorer harmonic shell',origins:[[.5,.63]],originLabel:'Engineering core → broad hull'},
    27:{name:'Warbird emerald wingfold',originLabel:'Central hull → great wings',duration:3600},
    28:{name:'Norexan split-wing veil',origins:[[.5,.57]],originLabel:'Aft spine → swept wings'},
    29:{name:'Scout emerald pulse',pattern:'radial',origins:[[.5,.74]],originLabel:'Rear engine → scout nose',duration:1450},
    30:{name:'Fighter liquid fold',origins:[[.3,.58],[.7,.58]],originLabel:'Wing roots → forward hull'},
    34:{name:'Defiant rapid phase',origins:[[.25,.6],[.75,.6]],originLabel:'Compact drive pods → bow',duration:1650},
    35:{name:'Galaxy saucer eclipse',origins:[[.5,.7]],originLabel:'Engineering hull → saucer',duration:3400},
    36:{name:'Intrepid engine veil',origins:[[.16,.7],[.84,.7]],originLabel:'Nacelles → primary hull'},
    37:{name:'Prometheus triple cascade',origins:[[.5,.33],[.24,.72],[.76,.72]],originLabel:'Three hull sections → shared field'},
    38:{name:'Sovereign phase horizon',origins:[[.16,.72],[.84,.72]],originLabel:'Long nacelles → command saucer'},
    39:{name:'Bird-of-Prey disruptor surge',origins:[[.5,.25]],originLabel:'Command head → wing tips'},
    40:{name:'K’Tinga reactor shroud',origins:[[.24,.76],[.76,.76]],originLabel:'Aft drive hull → command boom'},
    41:{name:'K’Vort crimson wingfold',origins:[[.5,.4]],originLabel:'Central reactor → wings'},
    42:{name:'Neg’Var battle shroud',origins:[[.5,.63],[.5,.28]],originLabel:'Twin power sections → heavy hull'},
    43:{name:'Vorcha predatory veil',origins:[[.5,.57]],originLabel:'Reactor → sweeping wings'},
    44:{duration:4300},
    47:{name:'Oberth engineering veil',origins:[[.5,.7]],originLabel:'Lower engineering hull → saucer'},
    48:{name:'Battlecruiser liquid mantle',origins:[[.5,.3],[.5,.68]],originLabel:'Twin core waves → cruiser hull'},
    49:{name:'Dreadnaught saucer cascade',origins:[[.18,.7],[.5,.58],[.82,.7]],originLabel:'Three nacelles → command saucer'},
    50:{name:'Sentient membrane veil',color:'#ef7f9d',accent:'#ffcca7',origins:[[.46,.34],[.54,.67]],originLabel:'Circulating organs → fleshy lobes'},
    51:{name:'Luxury-liner resonance',origins:[[.5,.75]],originLabel:'Aft drives → passenger hull'},
    52:{name:'Tarellian flux cloak',color:'#b7a1ff',accent:'#a0ffdc',pattern:'liquid',origins:[[.5,.5]],originLabel:'Quantum-flux drive → hull'},
    53:{name:'Reman shadow mantle',color:'#65d998',accent:'#e8f0c6',origins:[[.25,.52],[.75,.52]],originLabel:'Twin hull cores → wings'},
    54:{name:'Tamarian interference veil',color:'#89b8ff',accent:'#e5b3ff',origins:[[.5,.66]],originLabel:'Drive core → forward hull'},
    55:{name:'Chitin camouflage',origins:[[.5,.32],[.5,.63]],originLabel:'Living organs → chitin shell'},
    56:{name:'Constitution engine veil',origins:[[.15,.74],[.85,.74]],originLabel:'Twin nacelles → saucer'},
    57:{name:'Constellation four-point veil',origins:[[.17,.32],[.83,.32],[.17,.73],[.83,.73]],originLabel:'Four nacelles → centre hull'},
    58:{name:'Olympic spherical veil',origins:[[.5,.24],[.5,.7]],originLabel:'Engineering section and spherical bow'},
    59:{name:'C’Thia harmonic wingfold',pattern:'wings',origins:[[.5,.67]],originLabel:'Reactor → balanced wings'},
    60:{name:'Dreadnaught layered eclipse',origins:[[.22,.64],[.5,.48],[.78,.64]],originLabel:'Three reactor waves → immense hull',duration:4400},
    61:{name:'Qonos crimson siege veil',origins:[[.3,.62],[.7,.62]],originLabel:'Paired reactors → siege hull',duration:4200},
    62:{name:'Behemoth armour cascade',origins:[[.5,.3],[.5,.67]],originLabel:'Power spine → heavy armour',duration:4200},
    63:{name:'Vulcan living harmonic',faction:'Vulcan / Biological',color:'#ffb473',accent:'#ffe7b6',originLabel:'Living core → altered tissue'},
    64:{name:'Warhawk emerald horizon',origins:[[.5,.37],[.5,.68]],originLabel:'Two spine waves → great wings',duration:4250},
    65:{name:'Battleship subspace mantle',origins:[[.5,.24],[.5,.5],[.5,.76]],originLabel:'Three liquid wavefronts → battleship',duration:4350},
    66:{name:'Conquest crystal lattice',origins:[[.32,.5],[.68,.5]],originLabel:'Paired crystal cores → hull facets',duration:4100}
  };
  const profiles=new Map();
  for(const [family,ids] of Object.entries(groups))for(const id of ids){
    const work=id>=414,base=families[family],extra=overrides[id]||{},variation=(id%7-3)*55;
    const duration=extra.duration||(small.has(id)?1650:large.has(id)?3350:2500)+variation;
    const origins=extra.origins||base.origins;
    const p={...base,...extra,id,family,seed:id*1.61803398875,duration,decloakDuration:Math.round(duration*.8),origins:origins.map(p=>Object.freeze([...p]))};
    if(work){p.name=['Freight-spine veil','Supply-spine pulse','Armoured freight cascade','Fuel-spine veil','Container field cascade','Rescue-drive veil','Mining-hull shimmer','Personnel-hull veil','Heavy freight mantle','Utility phase veil','Salvage-hull shimmer','Courier quick-phase'][id-414];p.pattern='spine';p.origins=[Object.freeze([.5,.62+(id%3)*.055])];p.originLabel='Cargo spine → drive housings';p.duration=(id===425?1700:id===422?3150:id===416?2900:2450)+variation;p.decloakDuration=Math.round(p.duration*.8);}
    Object.freeze(p.origins);profiles.set(id,Object.freeze(p));
  }
  const idFor=owner=>owner?.design??owner?.ship?.id??0;
  const forShip=ship=>profiles.get(typeof ship==='number'?ship:ship?.id)||null;
  const forOwner=owner=>profiles.get(idFor(owner))||null;
  const damageStage=owner=>{const hull=Number.isFinite(owner?.hull)?owner.hull:100;return hull>=75?0:hull>=50?1:hull>=25?2:3;};
  function damageSites(owner){
    const stage=damageStage(owner);if(!stage)return [];
    const p=forOwner(owner),d=window.starterShips?.get(idFor(owner)),width=d?.width||512,height=d?.height||512;
    const measured=d?.damage?.[stage];
    if(measured?.length)return measured.slice(0,8).map(s=>({x:s.x/width,y:s.y/height,r:Math.max(.025,s.r/Math.max(width,height))}));
    if(d?.breakAnchors?.length)return d.breakAnchors.slice(0,stage+1).map(([x,y])=>({x:x/width,y:y/height,r:.04}));
    return (p?.origins||[[.35,.4],[.65,.65]]).slice(0,stage+1).map(([x,y],i)=>({x:Math.max(.12,Math.min(.88,x+(i%2?.12:-.12))),y,r:.04}));
  }
  window.CloakSignatures=Object.freeze({forShip,forOwner,damageStage,damageSites,all:()=>[...profiles.values()]});
})();
