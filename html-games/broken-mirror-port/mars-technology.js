/* Mars technology presentation. All quotes, fitting and purchases use existing owners. */
(() => {
 'use strict';
 const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=n=>Number(n||0).toLocaleString(undefined,{maximumFractionDigits:2});
 const families=Object.freeze([
  {kind:'engine',group:'engines',name:'Impulse engines',description:'Tune flight speed and increase the power available to weapons.'},
  {kind:'thrusters',group:'engines',name:'Hull thrusters',description:'Improve turning, braking and emergency propulsion on this hull.'},
  {kind:'drive',group:'engines',name:'Warp drive',description:'Improve warp travel and fuel efficiency.'},
  {kind:'shield',group:'shields',name:'Shield grid',description:'Reinforce the capacity of your installed shield system.'},
  {kind:'hull',group:'hull',name:'Hull reinforcement',description:'Add protective structure. Your existing damage percentage is preserved.'},
  {kind:'cargo',group:'hull',name:'Cargo expansion',description:'Expand this ship’s cargo hold.'},
  {kind:'utility',group:'hull',name:'Auxiliary systems',description:'Add an empty ability bay for compatible equipment.'},
  {kind:'weapon',group:'weapons',name:'Weapon hardpoints',description:'Add empty weapon bays. Weapons use this hull’s available power.'},
  {kind:'dot',group:'dots',name:'DOT repair bays',description:'Add empty repair bays. Each DOT drone is purchased separately.'}
 ]);
 const groups=[['all','All systems'],['engines','Engines'],['shields','Shields'],['weapons','Weapons'],['hull','Hull & cargo'],['dots','DOT systems']];
 const quote=(s,kind)=>kind==='thrusters'?window.nativeShipThrusters.quote(s):window.nativeShipyardRefits.quote(s,kind);
 let mode='tree',filter='all',selected={kind:'engine',tier:1},shipIdentity=null,detailOpen=false,infoOpen=false;
 const canPay=(s,q)=>Number(s.latinum)>=q.price&&Object.entries(q.materials||{}).every(([key,n])=>window.nativeRegionalMinerals.held(s,key)>=n);
 function project(s,kind,level){
  if(kind==='thrusters')return {...s,shipThrusters:{version:1,hullType:Number(s.shipType),generation:Math.max(0,Math.floor(Number(s.lifeGeneration)||0)),level}};
  const levels=s.shipRefit?.version===1&&Number(s.shipRefit.hullType)===Number(s.shipType)?s.shipRefit.levels:{};
  return {...s,shipRefit:{version:1,hullType:s.shipType,levels:{...levels,[kind]:level}}};
 }
 function comparison(s,kind){
  if(kind==='thrusters'){const q=quote(s,kind);return {before:q.before.maxSpeed,after:q.after.maxSpeed,unit:'emergency speed'};}
  return window.nativeShipyardOutfitting.change(window.nativeShipyardRefits.preview(s,kind),kind);
 }
 function branches(s){
  const result=families.map(family=>{
   const current=quote(s,family.kind);
   return {...family,level:current.level,max:current.max,nodes:Array.from({length:current.max},(_,index)=>{
    const tier=index+1,draft=project(s,family.kind,index),q=quote(draft,family.kind),c=comparison(draft,family.kind);
    return {tier,q,...c,state:tier<=current.level?'installed':tier===current.level+1?'available':'locked',affordable:canPay(s,q)};
   })};
  });
  for(const entry of window.nativeShipEquipment.ownedWeapons(s)){
   const q=window.nativeShipyardRefits.weaponQuote(s,entry.instance.id),kind='equipment:'+entry.instance.id;
   result.push({kind,group:'weapons',name:entry.weapon.name.replace(/ (I|V|X)$/,''),description:entry.slot<0?'Owned weapon · stored in Inventory.':'Owned weapon · fitted to bay '+(entry.slot+1)+'.',weapon:true,entry,level:q.level,max:3,nodes:[1,2,3].map(tier=>{
    let offer=q;
    if(tier>1){
     const draft={...s,shipEquipment:JSON.parse(JSON.stringify(s.shipEquipment))};
     draft.shipEquipment.instances[entry.instance.id].weaponGrade={version:1,level:tier-2};
     offer=window.nativeShipyardRefits.weaponQuote(draft,entry.instance.id);
    }
    const before=tier===1?window.nativeShipEquipment.forInstance(entry.instance,0):offer.before,after=tier===1?before:offer.after;
    return {tier,q:tier===1?{price:0,materials:{}}:offer,before:before.recharge/13,after:after.recharge/13,unit:'seconds recharge',state:tier<=q.level?'installed':tier===q.level+1?'available':'locked',affordable:tier===1||canPay(s,offer)};
   })});
  }
  return result;
 }
 const tierName=(branch,tier)=>branch.weapon?['I','V','X'][tier-1]:branch.kind==='thrusters'?'Mk '+(tier+1):'Tier '+tier;
 const nodeLabel=node=>node.state==='installed'?'Installed':node.state==='locked'?'Locked':node.affordable?'Available':'Needs resources';
 function toolbar(){return `<div class="mars-tech-toolbar"><div><span class="mars-tech-eyebrow">MARS ENGINEERING</span><h2>Ship technology</h2></div><div class="mars-tech-view" role="group" aria-label="Upgrade display"><button type="button" data-tech-mode="tree" aria-pressed="${mode==='tree'}">Technology tree</button><button type="button" data-tech-mode="list" aria-pressed="${mode==='list'}">Upgrade list</button></div></div>`;}
 function cardModel(s,branch,node){
  const rows=[['latinum',node.q.price],...Object.entries(node.q.materials||{})].map(([key,required])=>{
   const held=key==='latinum'?Math.floor(Number(s.latinum)||0):window.nativeRegionalMinerals.held(s,key);
   const name=window.nativeOutfittingView?.minerals[key]?.name||window.nativeRegionalMinerals.ores?.[key]?.name||key[0].toUpperCase()+key.slice(1);
   return {key,name,required,held,shortage:Math.max(0,required-held)};
  });
  const missing=rows.filter(row=>row.shortage),current=branch.weapon?window.nativeShipyardRefits.weaponQuote(s,branch.entry.instance.id):quote(s,branch.kind);
  const prerequisite=node.tier>1?tierName(branch,node.tier-1):'Standard hull';
  const operational=branch.kind!=='thrusters'||s.hull>0&&s.phase!=='destroyed';
  const available=node.state==='available'&&node.tier===current.level+1&&current.allowed&&operational&&!missing.length;
  const message=node.state==='installed'?'Installed on this '+(branch.weapon?'weapon.':'ship.'):node.state==='locked'?'Requires '+prerequisite+' first.':!operational?'Repair the hull before upgrading.':missing.length?'Need '+missing.map(row=>fmt(row.shortage)+' more '+row.name).join(' and ')+'.':'Ready to install.';
  const labels={engine:'Flight speed',thrusters:'Emergency speed',drive:'Warp speed',shield:'Shield capacity',hull:'Hull strength',cargo:'Cargo capacity',weapon:'Weapon bays',dot:'DOT bays',utility:'Ability bays'};
  const delta=node.after-node.before,count=['weapon','dot','utility'].includes(branch.kind);
  const gain=count?'+'+fmt(delta)+' bay':node.before?(delta<0?'−':'+')+fmt(Math.abs(delta)/node.before*100)+'%'+(branch.weapon?' recharge time':''):'';
  return {rows,missing,message,available,current,prerequisite,label:branch.weapon?'Recharge time':labels[branch.kind],gain,bay:!branch.weapon&&['weapon','dot','utility'].includes(branch.kind)&&node.state==='available'};
 }
 function detail(s,branch,node,placement,position){
  const model=cardModel(s,branch,node),view=window.nativeOutfittingView,label=tierName(branch,node.tier);
  const equipment={engine:'standard-engine',shield:'standard-shield',dot:'basic-dot'},art=branch.weapon?view.art(branch.entry.weapon):equipment[branch.kind]?view.art(window.nativeShipEquipment.model(equipment[branch.kind])):view.icon(branch.kind);
  const compact=n=>n>=1000000?Intl.NumberFormat(undefined,{notation:'compact',maximumFractionDigits:2}).format(n):fmt(n);
  const installed=node.state==='installed',placing=placement===branch.kind;
  const weapon=branch.weapon?` data-weapon-instance="${safe(branch.entry.instance.id)}"`:'';
  const buy=branch.weapon?`data-yard-action="upgrade-owned-weapon" data-instance="${safe(branch.entry.instance.id)}"`:`data-yard-action="buy-upgrade" data-kind="${branch.kind}"`;
  return `<aside class="mars-tech-detail" aria-label="Selected technology" data-tech-detail="${safe(branch.kind)}"><article class="mars-tech-card" data-upgrade-card="${safe(branch.kind)}" data-tech-status="${node.state}"${weapon} tabindex="0" aria-label="${safe(branch.name)} ${safe(label)}">
   <button type="button" class="mars-tech-back" data-tech-back>← Back to tree</button>
   <div class="mars-tech-card-heading"><div class="mars-tech-card-art" aria-hidden="true">${art}</div><div><small>${safe(label)}${branch.weapon?' · OWNED WEAPON':''}</small><h2>${safe(branch.name)}</h2><span class="mars-tech-stages" role="img" aria-label="${branch.level} of ${branch.max} installed">${Array.from({length:branch.max},(_,i)=>`<i class="mars-tier-bar${i<branch.level?' installed':''}" aria-hidden="true"></i>`).join('')}</span></div><button type="button" class="mars-tech-info-button" data-tech-info aria-expanded="${infoOpen}" aria-controls="mars-tech-information" aria-label="${infoOpen?'Close':'Show'} upgrade information">i</button></div>
   <div class="mars-tech-benefit" data-upgrade-change="${safe(branch.kind)}"><span>${safe(model.label)}</span><div><b>${fmt(node.before)}</b><i aria-hidden="true">→</i><strong>${fmt(node.after)}</strong>${branch.weapon?'<small>s</small>':branch.kind==='cargo'?'<small>t</small>':''}<em>${safe(model.gain)}</em></div></div>
   ${installed?'<div class="mars-tech-completed"><span aria-hidden="true">✓</span><strong>Upgrade installed</strong></div>':`<table class="mars-tech-costs" aria-label="Upgrade costs"><thead><tr><th scope="col">Material</th><th scope="col">Required</th><th scope="col">Aboard</th></tr></thead><tbody>${model.rows.map(row=>`<tr data-upgrade-cost="${row.key}" data-cost="${row.required}" data-held="${row.held}" data-shortage="${row.shortage}" class="${row.shortage?'short':'ready'}" aria-label="${safe(row.name)}: ${fmt(row.required)} required, ${fmt(row.held)} aboard${row.shortage?', short by '+fmt(row.shortage):''}"><th scope="row">${view.mineralIcon(row.key)}<span>${safe(row.name)}</span></th><td>${fmt(row.required)}</td><td title="${fmt(row.held)}">${compact(row.held)}<span aria-hidden="true">${row.shortage?'!':'✓'}</span></td></tr>`).join('')}</tbody></table>`}
   <div class="mars-tech-card-actions"><p class="mars-tech-prerequisite" role="status" data-tech-message="${installed?'installed':node.state==='locked'?'locked':model.missing.length?'shortage':'ready'}">${safe(model.message)}</p><div class="mars-tech-position">${model.bay?`<span>${placing&&position?'Position selected':'Adds an empty bay'}</span><button type="button" class="mars-shop-position" data-yard-action="${placing?'cancel-preview':'upgrade'}" data-kind="${branch.kind}" aria-pressed="${placing}">${placing?'Cancel position':'Choose position'}</button>`:''}</div><button type="button" class="yard-primary mars-shop-buy" ${buy} ${model.available?'':'disabled'}>${installed?'Installed':node.state==='locked'?'Locked':'Buy & install'}<span aria-hidden="true">${installed?'✓':'↗'}</span></button></div>
   ${infoOpen?`<section id="mars-tech-information" class="mars-tech-information" aria-label="Upgrade information"><h3>About this upgrade</h3><p>${safe(branch.description)}</p>${branch.weapon?`<p>${fmt(branch.entry.weapon.damage)} damage · ${fmt(branch.entry.weapon.range)} range · ${branch.entry.weapon.power||1} power.</p>`:''}${model.bay?'<p>Equipment is sold separately. Choose a position to place the empty bay, or install it at the default mount.</p>':''}${!branch.weapon&&branch.kind!=='thrusters'&&branch.level>0?`<button type="button" class="mars-shop-remove" data-yard-action="remove" data-kind="${branch.kind}" title="Remove one installed upgrade. No refund.">Remove latest tier · no refund</button>`:''}<button type="button" data-tech-info>Close information</button></section>`:''}
  </article></aside>`;
 }
 function render(s,{selection=null,placement=null}={}){
  const identity=String(s.shipType)+':'+(s.vesselId||s.shipName||'');
  if(identity!==shipIdentity){shipIdentity=identity;filter='all';detailOpen=infoOpen=false;selected={kind:'engine',tier:Math.min(quote(s,'engine').max,quote(s,'engine').level+1)};}
  const all=branches(s);let branch=all.find(item=>item.kind===selected.kind)||all[0];
  selected={kind:branch.kind,tier:Math.max(1,Math.min(selected.tier,branch.max))};
  const visible=all.filter(item=>filter==='all'||item.group===filter),node=branch.nodes[selected.tier-1];
  return `<div class="mars-technology" data-tech-focus="${detailOpen?'detail':'tree'}" data-tech-placing="${!!selection}" data-tech-mount-chosen="${!!placement}">${toolbar()}<div class="mars-tech-filters" role="group" aria-label="Technology branches">${groups.map(([key,name])=>`<button type="button" data-tech-filter="${key}" aria-pressed="${filter===key}">${name}</button>`).join('')}</div><div class="mars-tech-legend"><span data-state="installed">Installed</span><span data-state="available">Available</span><span data-state="locked">Locked</span></div><div class="mars-tech-workspace"><div class="mars-tech-map" tabindex="0" aria-label="Connected upgrade tiers"><div class="mars-tech-branches">${visible.map(item=>`<section class="mars-tech-branch" aria-label="${safe(item.name)} progression"><div class="mars-tech-branch-title"><span aria-hidden="true">${item.weapon?window.nativeOutfittingView.art(item.entry.weapon):window.nativeOutfittingView.icon(item.kind)}</span><h3>${safe(item.name)}</h3><small>${item.level} / ${item.max}</small></div><ol>${item.nodes.map(n=>`<li data-state="${n.state}"><button type="button" class="mars-tech-node" data-tech-node="${safe(item.kind)}" data-tech-tier="${n.tier}" data-state="${n.state}" aria-pressed="${selected.kind===item.kind&&selected.tier===n.tier}" aria-label="${safe(item.name)}, ${safe(tierName(item,n.tier))}. ${nodeLabel(n)}. ${n.state==='locked'?'Requires '+safe(tierName(item,n.tier-1))+'. ':''}${fmt(n.before)} to ${fmt(n.after)} ${safe(n.unit)}."><span class="mars-tech-node-heading"><strong>${safe(tierName(item,n.tier))}</strong><i aria-hidden="true">${n.state==='installed'?'✓':n.state==='locked'?'◇':'+'}</i></span><span class="mars-tech-node-status">${nodeLabel(n)}</span></button></li>`).join('')}</ol></section>`).join('')||'<p>No owned weapons yet. Buy a weapon in the Weapons tab to see its progression here.</p>'}</div></div>${detail(s,branch,node,selection,placement)}</div><p class="mars-tech-help">Select a tier for its statistics, costs and requirements.</p></div>`;
 }
 function act(button){
  if(button.hasAttribute('data-tech-info')){infoOpen=!infoOpen;return {retainPlacement:true,focus:'[data-tech-info]'};}
  if(button.hasAttribute('data-tech-back')){detailOpen=infoOpen=false;return {back:true};}
  if(button.dataset.techMode){mode=button.dataset.techMode;detailOpen=infoOpen=false;return {focus:'[data-tech-mode="'+mode+'"]'};}
  if(button.dataset.techFilter){filter=button.dataset.techFilter;detailOpen=infoOpen=false;const first=families.find(item=>filter==='all'||item.group===filter);if(first)selected={kind:first.kind,tier:1};return {focus:'[data-tech-filter="'+filter+'"]'};}
  if(button.dataset.techNode){selected={kind:button.dataset.techNode,tier:Number(button.dataset.techTier)};detailOpen=true;infoOpen=false;return {inspect:true};}
  return null;
 }
 function purchased(s,kind){
  infoOpen=false;
  if(!kind)return;
  const q=kind.startsWith('equipment:')?window.nativeShipyardRefits.weaponQuote(s,kind.slice(10)):quote(s,kind);
  if(q)selected={kind,tier:Math.min(q.max,q.level+1)};
 }
 function previewKind(s){
  if(selected.kind.startsWith('equipment:'))return null;
  const q=quote(s,selected.kind);
  return q&&selected.tier===q.level+1?selected.kind:null;
 }
 function keydown(event,root){
  const current=event.target.closest('[data-tech-node]');if(!current||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  const branches=[...root.querySelectorAll('.mars-tech-branch')],branch=current.closest('.mars-tech-branch'),nodes=[...branch.querySelectorAll('[data-tech-node]')],index=nodes.indexOf(current);let target;
  if(event.key==='ArrowLeft'||event.key==='ArrowRight')target=nodes[index+(event.key==='ArrowLeft'?-1:1)];
  else if(event.key==='Home'||event.key==='End')target=nodes[event.key==='Home'?0:nodes.length-1];
  else {const sibling=branches[branches.indexOf(branch)+(event.key==='ArrowUp'?-1:1)];target=sibling?.querySelectorAll('[data-tech-node]')[Math.min(index,sibling.querySelectorAll('[data-tech-node]').length-1)];}
  event.preventDefault();target?.click();
 }
 window.nativeMarsTechnology=Object.freeze({families,branches,cardModel,toolbar,render,act,purchased,previewKind,keydown,get mode(){return mode;},get selected(){return {...selected};}});
})();
