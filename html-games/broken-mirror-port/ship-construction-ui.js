/* Earth Heavy Shipyard. Transactions stay in the construction owner. */
(()=>{
  'use strict';
  const owner=window.nativeShipConstruction,view=window.shipConstructionView,presentation=window.nativeShipyardPresentation;
  const root=document.createElement('section');root.id='ship-construction';root.hidden=true;
  root.dataset.orderLayout='fixed';root.dataset.orderView='catalog';
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','Earth Heavy Shipyard');
  const button=document.createElement('button');button.id='fleet-shipyard-button';button.textContent='Shipyard';button.hidden=true;
  document.querySelector('#game').append(root,button);document.querySelector('#inventoryBtn')?.insertAdjacentElement('afterend',button);
  const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const text=(el,value)=>{if(el&&el.textContent!==value)el.textContent=value;};
  const markupCache=new WeakMap();
  const html=(el,value)=>{if(el&&markupCache.get(el)!==value){el.innerHTML=value;markupCache.set(el,value);}};
  const number=v=>Math.max(0,Number(v)||0).toLocaleString('en-US');
  const reduceMotion=matchMedia('(prefers-reduced-motion:reduce)');
  const dockIcon='<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M6 4v23h20V4M6 10h7m6 0h7M6 19h7m6 0h7M16 5v19m-4-5 4 5 4-5"/></svg>';
  const lockIcon='<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1"/><path d="M5 7V5a3 3 0 0 1 6 0v2"/></svg>';
  let bridge=null,entry=null,selected=7,token=0,raf=0,priorFocus=null,lastUpdate=-1,search='',activeBranch='all',artworkCatalog=null,lastPaint=-1,upgradeScene=null,recentUntil=0,message='',extraView=null,extraFocus=null;
  const recent=new Set(),queueNodes=new Map(),worldEntries=new Map(),worldPending=new Set();let yardRequested=false;
  const branchFor=h=>owner.branches.find(b=>b.id===owner.blueprint(h)?.branch);
  function artwork(h){const frame=Array.isArray(h.artwork?.frames)?h.artwork.frames[0]:artworkCatalog?.ships?.find(s=>s.id===h.id)?.frames?.[0];return frame?'../flashtrek-broken-mirror/showcase-assets/'+frame:'';}
  function bindArtwork(){for(const image of root.querySelectorAll('[data-build-art]')){const src=artwork(window.nativeShipDefinitions.get(Number(image.dataset.buildArt)));if(src&&!image.getAttribute('src'))image.src=src;}}
  async function loadArtwork(){try{artworkCatalog||=await fetch('../flashtrek-broken-mirror/showcase-assets/catalog.json').then(r=>{if(!r.ok)throw Error('Ship artwork unavailable.');return r.json();});if(!root.hidden)bindArtwork();}catch(error){if(!root.hidden)notice(error.message);}}
  function shipEntry(id){const d=window.nativeShipDefinitions.get(id);return {...d,frames:d.artwork.frames};}
  function notice(value){message=value||'';text(root.querySelector('[data-build-notice]'),message);text(root.querySelector('[data-build-popup-notice]'),message);}
  function choose(id){selected=Number(id);entry=null;token++;message='';root.dataset.orderView='order';update(true);}
  function closeExtra(restore=true){
    if(!extraView)return;extraView=null;root.querySelector('.build-extra-modal').hidden=true;
    for(const el of root.querySelectorAll('.build-page-header,.build-facility,.build-tech-workspace'))el.inert=false;
    if(restore)extraFocus?.focus?.({preventScroll:true});extraFocus=null;
  }
  function openExtra(which){
    extraFocus=document.activeElement;extraView=which;
    const popup=root.querySelector('.build-extra-modal');popup.hidden=false;
    text(root.querySelector('[data-build-extra-title]'),which==='queue'?'Construction queue':'Design path & comparisons');
    root.querySelector('.build-extra-design').hidden=which!=='design';root.querySelector('.build-extra-queue').hidden=which!=='queue';
    for(const el of root.querySelectorAll('.build-page-header,.build-facility,.build-tech-workspace'))el.inert=true;
    root.querySelector('[data-build-extra-close]').focus({preventScroll:true});
  }
  function backToShips(){root.dataset.orderView='catalog';const card=root.querySelector(`[data-build-ship="${selected}"]`);card?.focus({preventScroll:true});}
  function back(){if(extraView)closeExtra();else if(upgradeScene)finishUpgrade();else if(root.querySelector('[data-build-back]')?.getClientRects().length)backToShips();else close();}
  function scrollTier(level){const tier=root.querySelector(`[data-build-tier="${level}"]`),tree=root.querySelector('[data-build-tree]');if(tier&&tree)tree.scrollTop+=tier.getBoundingClientRect().top-tree.getBoundingClientRect().top-4;}
  function finishUpgrade(reveal=true){
    if(!upgradeScene)return;const {to,focus,ids}=upgradeScene;upgradeScene=null;root.querySelector('.build-rank-cinematic').hidden=true;delete root.dataset.cinematic;
    for(const el of root.querySelectorAll('.build-page-header,.build-facility,.build-tech-workspace'))el.inert=false;
    if(reveal){search='';activeBranch='all';root.querySelector('[data-build-search]').value='';update(true);scrollTier(to);}const restore=focus?.disabled?root.querySelector('[data-build-ship=\"'+ids[0]+'\"]'):focus;restore?.focus({preventScroll:true});
  }
  function close(){closeExtra(false);finishUpgrade(false);root.hidden=true;cancelAnimationFrame(raf);raf=0;token++;entry=null;priorFocus?.focus?.({preventScroll:true});}
  function beginUpgrade(result){
    const scene=root.querySelector('.build-rank-cinematic'),rank=owner.facilities[result.upgrade.to-1];recent.clear();for(const id of result.unlocks||[])recent.add(id);recentUntil=performance.now()+18000;
    upgradeScene={from:result.upgrade.from,to:rank.level,ids:[...recent],elapsed:0,last:performance.now(),focus:document.activeElement};
    const sceneToken=++token;view.prepare(shipEntry(selected)).then(next=>{if(sceneToken===token&&upgradeScene)entry=next;}).catch(()=>{});
    text(scene.querySelector('[data-rank-title]'),rank.name);text(scene.querySelector('[data-rank-number]'),String(rank.level).padStart(2,'0'));
    scene.querySelector('[data-rank-unlocks]').innerHTML=owner.branches.map(b=>{const ships=owner.catalog(bridge.getState()).filter(h=>recent.has(h.id)&&owner.blueprint(h).branch===b.id);return ships.length?`<section style="--branch-color:${b.color}"><small>${safe(b.name)}</small><strong>${ships.length} new blueprint${ships.length===1?'':'s'}</strong><span>${ships.map(h=>safe(h.name)).join(' / ')}</span></section>`:'';}).join('')||'<p>Your earlier blueprint unlocks are retained.</p>';
    for(const el of root.querySelectorAll('.build-page-header,.build-facility,.build-tech-workspace'))el.inert=true;
    scene.hidden=false;root.dataset.cinematic='true';root.scrollTop=0;scene.querySelector('[data-rank-skip]').focus({preventScroll:true});window.nativeGameSounds?.ui('confirm');lastPaint=-1;
  }
  function treeMarkup(ships,state){
    return owner.facilities.map(tier=>`<section class="build-tier" data-build-tier="${tier.level}" aria-label="Facility level ${tier.level}: ${safe(tier.name)}"><div class="build-tier-rail"><span><b>${tier.level}</b></span></div><div class="build-tier-body"><div class="build-tier-heading"><div><h2>Rank ${tier.level} <span>${safe(tier.name)}</span></h2><p>${safe(tier.description)}</p></div><span data-tier-status></span></div><div class="build-role-columns">${owner.branches.map(b=>{
      const hulls=ships.filter(h=>owner.requiredLevel(h)===tier.level&&owner.blueprint(h).branch===b.id).sort((a,c)=>a.price-c.price||a.name.localeCompare(c.name));
      return `<section class="build-branch-lane" data-build-branch="${b.id}" style="--branch-color:${b.color}" aria-label="${safe(b.name)} at rank ${tier.level}"><h3>${safe(b.name)}</h3><div class="build-ship-grid">${hulls.map(h=>{const plan=owner.blueprint(h);return `<button type="button" class="build-ship-card" data-build-ship="${h.id}" data-parent="${plan.parent||''}" data-focus-key="build-ship-${h.id}" aria-pressed="${h.id===selected}"><span class="build-ship-art"><img data-build-art="${h.id}" loading="lazy" decoding="async" alt=""></span><strong>${safe(h.name)}</strong><span class="build-card-role">${safe(plan.role)}</span><span class="build-card-stats">${b.id==='cargo'?number(h.cargo)+' t cargo':b.id==='support'&&h.id===58?h.slots.repairDrone+' DOT bays':`Hull ${number(h.hull)} &middot; Shields ${number(h.shields)}`}</span><span class="build-card-price">${number(h.price)} L</span><span class="build-card-access" data-card-access></span></button>`;}).join('')}</div>${hulls.length?'':`<p class="build-branch-complete">${tier.level===6?'Specialist line complete.<br>All earlier designs remain available.':'Continue your expedition path at the next rank.'}</p>`}</section>`;
    }).join('')}</div></div></section>`).join('');
  }
  function open(){
    const state=bridge?.getState();if(!state)return false;priorFocus=document.activeElement;bridge.clearInput();window.nativeShipyardServices?.close();window.nativeSystemHub?.close(false);window.nativePlanetEncounter?.close(false);window.nativeShipInventory?.close();
    const ships=owner.catalog(state);if(!ships.some(h=>h.id===selected))selected=ships[0]?.id;queueNodes.clear();search='';activeBranch='all';message='';extraView=null;root.dataset.orderView='catalog';
    root.innerHTML=`<header class="build-page-header"><div><p class="build-eyebrow">STARFLEET / SOL SECTOR</p><h1>Earth Heavy Shipyard</h1></div><div class="build-header-actions"><span class="build-wallet"><small>LATINUM</small><strong data-build-balance></strong></span><button type="button" data-build-open-fleet>Open Fleet</button><button type="button" data-build-close aria-label="Close shipyard">&times;</button></div></header>
      <section class="build-facility" aria-label="Upgrade the shipbuilding facility"><div class="build-facility-current"><span class="build-facility-icon">${dockIcon}</span><div><small>YOUR STATION / FEDERATION</small><strong data-facility-current></strong><span>Build the station. Expand your fleet.</span></div></div><nav class="build-facility-path" aria-label="Facility upgrade path">${owner.facilities.map(t=>`<button type="button" data-facility-level="${t.level}" aria-label="View facility level ${t.level}: ${safe(t.name)}"><span>${t.level}</span><small>${safe(t.name)}</small></button>`).join('')}</nav><div class="build-upgrade-action"><button type="button" data-build-upgrade></button></div><details class="build-upgrade-details"><summary role="button" tabindex="0" data-facility-note></summary><div class="build-next-unlocks" data-next-unlocks></div></details></section>
      <div class="build-tech-workspace"><section class="build-catalog" aria-label="Federation ship progression"><div class="build-catalog-tools"><div><h2>Your next command.</h2><p>Three disciplines. Six station ranks. A fleet with purpose.</p></div><label class="build-search"><span class="build-sr-only">Search ship classes</span><input type="search" data-build-search placeholder="Find a ship or role" aria-label="Search ship classes"></label></div><nav class="build-branch-tabs" aria-label="Ship role"><button type="button" data-branch-filter="all" aria-pressed="true">All ships</button>${owner.branches.map(b=>`<button type="button" data-branch-filter="${b.id}" aria-pressed="false" style="--branch-color:${b.color}">${safe(b.name)}</button>`).join('')}</nav><div class="build-tree" data-build-tree>${treeMarkup(ships,state)}<p class="build-tree-empty" hidden>No matching ship classes.</p></div></section>
      <aside class="build-detail" aria-label="Selected ship and construction"><button type="button" class="build-back" data-build-back>&larr; Back to ships</button><section class="build-order"><div class="build-selected-heading"><span class="build-selected-art"><img data-build-art="${selected}" alt=""></span><div><p class="build-eyebrow" data-build-tier-label></p><h2 data-build-ship-name></h2><strong class="build-selected-price" data-build-price></strong></div><button type="button" class="build-design-button" data-build-dialog="design" aria-label="Design path and comparisons" title="Design path & comparisons">i</button></div><p class="build-requirement" data-build-requirement></p><div class="build-specs" data-build-specs></div><div class="build-order-actions"><label>Vessel name<input data-build-name maxlength="60" placeholder="Optional vessel name"></label><button type="button" class="build-primary" data-build-order>Order ship</button><p role="status" data-build-notice></p></div></section>
      <section class="build-queue-summary" aria-label="Active construction"><div class="build-queue-summary-heading"><h2>Construction</h2><button type="button" data-build-dialog="queue">Open queue <span data-build-queue-count>0</span></button></div><strong data-build-summary-name>No active construction</strong><div class="build-queue-summary-state"><span data-build-summary-phase></span><small data-build-summary-time></small></div><progress max="1" data-build-summary-progress aria-label="Active construction progress" hidden></progress><span data-build-queued-count></span></section></aside></div>
      <section class="build-extra-modal" role="dialog" aria-modal="true" aria-labelledby="build-extra-title" hidden><div class="build-extra-panel"><header><h2 id="build-extra-title" data-build-extra-title></h2><button type="button" data-build-extra-close aria-label="Close information window">&times;</button></header><div class="build-extra-content"><section class="build-extra-design"><h3 data-build-extra-ship></h3><p class="build-selected-role" data-selected-role></p><section class="build-lineage"><h3>DESIGN PATH</h3><div data-build-lineage></div><p>Station rank unlocks these blueprints.</p></section><section class="build-comparison" data-build-comparison></section><p data-build-location></p></section><section class="build-extra-queue" aria-label="All construction orders"><div data-build-queue></div></section></div><p role="status" data-build-popup-notice></p></div></section>
      <section class="build-rank-cinematic" hidden aria-label="Station rank upgraded"><canvas width="1200" height="720" data-rank-canvas></canvas><div class="build-rank-heading"><p class="build-eyebrow">STARFLEET CONSTRUCTION AUTHORITY</p><div class="build-rank-badge" data-rank-number></div><p class="build-rank-phase" role="status" data-rank-phase></p><h2 data-rank-title></h2></div><div class="build-rank-reveal"><div data-rank-unlocks></div><button type="button" data-rank-skip>Skip sequence</button></div></section>`;
    root.hidden=false;lastUpdate=-1;lastPaint=-1;update(true);loadArtwork();view.loadYard().catch(e=>notice(e.message));root.querySelector('[data-build-close]').focus();cancelAnimationFrame(raf);raf=requestAnimationFrame(paint);return true;
  }
  function update(force=false){
    const state=bridge?.getState();button.hidden=!state||!document.body.classList.contains('playing');if(root.hidden||!state)return;
    const at=window.nativeSimulation.seconds(state);if(!force&&at-lastUpdate<.4&&at>=lastUpdate)return;lastUpdate=at;
    const q=owner.quote(state,selected),upgrade=owner.facilityUpgrade(state),current=upgrade.current,level=current.level,p=owner.position(state),player=window.vexedSolFlight.shipPosition(state),distance=p?Math.round(Math.hypot(p.x-player.x,p.y-player.y)):Infinity;
    text(root.querySelector('[data-build-balance]'),number(Math.floor(state.latinum||0))+' L');text(root.querySelector('[data-facility-current]'),`Level ${level} · ${current.name}`);
    const upgradeButton=root.querySelector('[data-build-upgrade]');upgradeButton.disabled=!upgrade.ok||!upgrade.available||!upgrade.affordable;upgradeButton.dataset.buildUpgrade=upgrade.next?.level||'';
    text(upgradeButton,upgrade.next?`Upgrade to level ${upgrade.next.level} · ${state.devMode?'Dev upgrade':number(upgrade.price)+' L'}`:'Facility fully upgraded');text(root.querySelector('[data-facility-note]'),upgrade.error||(!upgrade.affordable?'Not enough latinum.':`${upgrade.unlocks.length} new blueprints · ${upgrade.next?.name||''}`));
    html(root.querySelector('[data-next-unlocks]'),upgrade.next?owner.branches.map(b=>{const hulls=upgrade.unlocks.filter(h=>owner.blueprint(h).branch===b.id);return hulls.length?`<span style="--branch-color:${b.color}" title="${safe(hulls.map(h=>h.name).join(', '))}"><b>${safe(b.name)}</b>${hulls.length} new · ${b.id==='cargo'?number(Math.max(...hulls.map(h=>h.cargo)))+' t capacity':b.id==='combat'?number(Math.max(...hulls.map(h=>h.hull+h.shields)))+' hull + shields':hulls.some(h=>h.id===58)?'6 DOT medical response':'Expanded expedition fleet'}</span>`:'';}).join(''):'<span><b>Federation starbase</b>All production lines available</span>');
    for(const step of root.querySelectorAll('[data-facility-level]')){const n=Number(step.dataset.facilityLevel);step.classList.toggle('is-complete',n<level);step.classList.toggle('is-current',n===level);step.classList.toggle('is-locked',n>level);if(n===level)step.setAttribute('aria-current','step');else step.removeAttribute('aria-current');}
    for(const filter of root.querySelectorAll('[data-branch-filter]'))filter.setAttribute('aria-pressed',String(filter.dataset.branchFilter===activeBranch));
    const path=new Set();for(let id=selected;id&&!path.has(id);id=owner.blueprint(id)?.parent)path.add(id);
    let shown=0;const query=search.trim().toLowerCase(),fresh=performance.now()<recentUntil;
    for(const tier of root.querySelectorAll('[data-build-tier]')){
      const tierUnlocked=Number(tier.dataset.buildTier)<=level;let visible=0;tier.classList.toggle('is-unlocked',tierUnlocked);tier.classList.toggle('is-locked',!tierUnlocked);text(tier.querySelector('[data-tier-status]'),tierUnlocked?'RANK ONLINE':`REQUIRES RANK ${tier.dataset.buildTier}`);
      for(const lane of tier.querySelectorAll('[data-build-branch]')){
        let matches=0;const allowed=activeBranch==='all'||activeBranch===lane.dataset.buildBranch;
        for(const card of lane.querySelectorAll('[data-build-ship]')){
          const h=window.nativeShipDefinitions.get(Number(card.dataset.buildShip)),plan=owner.blueprint(h),available=owner.unlocked(state,h,current);card.hidden=!allowed||!!query&&!`${h.name} ${plan.role} ${branchFor(h).name}`.toLowerCase().includes(query);if(!card.hidden)matches++;
          card.classList.toggle('is-selected',h.id===selected);card.classList.toggle('is-path',path.has(h.id));card.classList.toggle('is-locked',!available);card.classList.toggle('is-new',fresh&&recent.has(h.id));card.setAttribute('aria-pressed',String(h.id===selected));card.setAttribute('aria-label',`${h.name}, ${plan.role}, facility level ${plan.level}, ${available?'unlocked':'locked'}, ${number(h.price)} latinum`);
          html(card.querySelector('[data-card-access]'),available?level<plan.level?'Earlier upgrade retained':fresh&&recent.has(h.id)?'NEW BLUEPRINT':'Available':lockIcon+`Rank ${plan.level} station`);
        }
        lane.hidden=!allowed||!!query&&!matches;visible+=matches;
      }
      tier.hidden=!visible;shown+=visible;
    }
    root.querySelector('.build-tree-empty').hidden=shown>0;
    const hull=q.hull||window.nativeShipDefinitions.get(selected),plan=owner.blueprint(hull),branch=branchFor(hull);
    if(hull){
      text(root.querySelector('[data-build-tier-label]'),q.ok?`FACILITY LEVEL ${q.requiredLevel}`:'EXISTING ORDER');text(root.querySelector('[data-build-ship-name]'),hull.name);text(root.querySelector('[data-build-price]'),number(q.price??hull.price)+' L');text(root.querySelector('[data-build-extra-ship]'),hull.name);text(root.querySelector('[data-selected-role]'),branch?`${branch.name} / ${plan.role}`:'Existing paid construction order');
      const requirement=root.querySelector('[data-build-requirement]');text(requirement,q.ok?q.unlocked?level<q.requiredLevel?'Blueprint retained from your earlier station upgrade':'Blueprint unlocked · Standard equipment included':q.requirement:'Existing order · '+q.error);requirement.classList.toggle('is-locked',!q.unlocked);
      html(root.querySelector('[data-build-specs]'),[['HULL',hull.hull],['SHIELDS',hull.shields],['CARGO',number(hull.cargo)+' t'],['BUILD TIME',(q.seconds??window.shipConstruction.profile(hull).seconds)+' s'],['WEAPON BAYS',hull.slots.weapon],['DOT BAYS',hull.slots.repairDrone]].map(([label,value])=>`<span>${label}<strong>${value}</strong></span>`).join(''));
      const chain=[...path].reverse(),next=owner.catalog(state).filter(h=>owner.blueprint(h).parent===selected).slice(0,2);
      html(root.querySelector('[data-build-lineage]'),chain.map(id=>{const h=window.nativeShipDefinitions.get(id);return `<button type="button" data-build-related="${id}" ${id===selected?'aria-current="step"':''}><small>RANK ${owner.requiredLevel(h)}</small>${safe(h.name)}</button>`;}).join('<span aria-hidden="true">&darr;</span>')+(next.length?'<span aria-hidden="true">&darr;</span>'+next.map(h=>`<button type="button" data-build-related="${h.id}"><small>NEXT / RANK ${owner.requiredLevel(h)}</small>${safe(h.name)}</button>`).join(''):''));
      const comparison=owner.comparison(hull);html(root.querySelector('[data-build-comparison]'),comparison.prior?`<h3>Compared with ${safe(comparison.prior.name)}</h3><div>${comparison.deltas.map(d=>`<span class="${d.value>0?'is-gain':d.value<0?'is-tradeoff':'is-equal'}">${safe(d.label)}<strong>${d.value>0?'+':d.value<0?'\u2212':''}${number(Math.abs(d.value))}${d.unit?' '+d.unit:''}</strong></span>`).join('')}</div>`:'<p>Entry blueprint. Your first step in this production line.</p>');
      const image=root.querySelector('.build-selected-art img');if(Number(image.dataset.buildArt)!==selected){image.dataset.buildArt=selected;image.removeAttribute('src');}bindArtwork();
    }
    text(root.querySelector('[data-build-location]'),p?`${number(distance)} units from shipyard · Order within 1,400 units`:'Travel to Sol to place orders. Existing builds continue.');
    const orderButton=root.querySelector('[data-build-order]');orderButton.disabled=!q.ok||!q.unlocked||!q.affordable||distance>1400||state.hull<=0||state.phase==='disabled'||!!state.pendingTransit||!!state.localCruise;text(orderButton,q.ok?!q.unlocked?`Requires facility level ${q.requiredLevel}`:`Order ship · ${state.devMode?'Dev commission':number(q.price)+' L'}`:'Unavailable');
    const readiness=!q.ok?q.error:!q.unlocked?'Station upgrade required.':!p?'Travel to Sol to place an order.':distance>1400?'Move within 1,400 units to order.':!q.affordable?'Need '+number(q.price-(state.latinum||0))+' more latinum.':state.hull<=0||state.phase==='disabled'?'Repair your ship before ordering.':state.pendingTransit||state.localCruise?'Finish your approach before ordering.':'Standard equipment included.';
    text(root.querySelector('[data-build-notice]'),message||readiness);
    const orders=owner.orders(state).filter(o=>o.status!=='cancelled').slice(-20),queue=root.querySelector('[data-build-queue]'),live=new Set(orders.map(o=>o.id));for(const [id,node]of queueNodes)if(!live.has(id)){node.remove();queueNodes.delete(id);}
    const building=orders.find(o=>o.status==='ordered'&&!o.queued),waiting=orders.filter(o=>o.queued).length,summaryProgress=root.querySelector('[data-build-summary-progress]');
    text(root.querySelector('[data-build-queue-count]'),String(orders.length));text(root.querySelector('[data-build-summary-name]'),building?.name||'No active construction');root.querySelector('[data-build-summary-name]').title=building?.name||'';
    text(root.querySelector('[data-build-summary-phase]'),building?building.label+' · '+Math.round(building.progress*100)+'%':'Ready for your next vessel');
    text(root.querySelector('[data-build-summary-time]'),building?Math.ceil(building.remaining)+' s remaining':'');text(root.querySelector('[data-build-queued-count]'),waiting+' queued');summaryProgress.hidden=!building;summaryProgress.value=building?.progress||0;
    if(!orders.length)html(queue,'<p class="build-empty">No ships ordered yet.</p>');else{markupCache.delete(queue);queue.querySelector('.build-empty')?.remove();for(const [index,o]of orders.entries()){
      let row=queueNodes.get(o.id);if(!row){row=document.createElement('div');row.className='build-queue-item';row.dataset.buildOrderId=o.id;row.innerHTML='<button type="button" data-build-watch></button><small></small><progress max="1" data-build-progress></progress><span data-build-remaining></span><button type="button" data-build-cancel>Cancel</button>';queueNodes.set(o.id,row);}
      const watch=row.querySelector('[data-build-watch]'),cancel=row.querySelector('[data-build-cancel]'),progress=row.querySelector('[data-build-progress]'),remaining=row.querySelector('[data-build-remaining]'),launched=o.status==='commissioned';
      row.dataset.buildStatus=launched?'launched':o.queued?'queued':'building';watch.dataset.buildWatch=o.shipType;text(watch,o.name);cancel.dataset.buildCancel=o.id;cancel.hidden=!o.queued;cancel.setAttribute('aria-label','Cancel '+o.name);text(row.querySelector('small'),launched?'Launched':o.queued?'Queued':o.label+' · '+Math.round(o.progress*100)+'%');
      progress.hidden=launched||o.queued;progress.value=o.progress;progress.setAttribute('aria-label',o.name+' construction progress');remaining.hidden=launched;text(remaining,o.queued?'Starts in '+Math.ceil(o.wait)+' s':Math.ceil(o.remaining)+' s remaining');if(queue.children[index]!==row)queue.insertBefore(row,queue.children[index]||null);
    }}
  }
  function paint(timestamp){
    if(root.hidden)return;update();
    if(!document.hidden&&(lastPaint<0||timestamp-lastPaint>=32)){
      lastPaint=timestamp;
      if(upgradeScene){
        const scene=upgradeScene;scene.elapsed+=Math.min(.1,Math.max(0,(timestamp-scene.last)/1000));scene.last=timestamp;const p=reduceMotion.matches?1:Math.min(1,scene.elapsed/3.8),canvas=root.querySelector('[data-rank-canvas]'),box=canvas.parentElement,scale=Math.min(devicePixelRatio||1,1.25,1200/box.clientWidth,1000/box.clientHeight),w=Math.max(1,Math.round(box.clientWidth*scale)),h=Math.max(1,Math.round(box.clientHeight*scale));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
        presentation.upgrade(canvas.getContext('2d'),entry,{width:canvas.width,height:canvas.height,time:scene.elapsed,progress:p,level:scene.to});text(root.querySelector('[data-rank-phase]'),p<.32?'ASSEMBLY SYSTEMS ENGAGING':p<.68?'EXPANDING PRODUCTION CAPACITY':'NEW STATION RANK ONLINE');text(root.querySelector('[data-rank-skip]'),p<1?'Skip sequence':'Explore new blueprints');root.querySelector('.build-rank-cinematic').classList.toggle('is-revealed',p>.68);if(scene.elapsed>6.2)finishUpgrade();
      }
    }
    if(document.hidden&&upgradeScene)upgradeScene.last=timestamp;raf=requestAnimationFrame(paint);
  }
  function placement(state,frame){
    const p=owner.position(state);if(!p||!frame.ship)return null;const zoom=frame.zoom||1,size=owner.station.size*zoom;
    const x=frame.cx+(p.x-frame.ship.x)*zoom,y=frame.cy+(p.y-frame.ship.y)*zoom;
    return x+size<0||y+size<0||x-size>frame.w||y-size>frame.h?null:{x,y,size,zoom};
  }
  function paintWorld(g,frame){
    const p=placement(frame.state,frame);if(!p)return false;
    if(!yardRequested){yardRequested=true;view.loadYard().catch(()=>{yardRequested=false;});}
    const item=owner.active(frame.state);
    let built=false;
    if(item){
      const type=item.shipType;if(!worldEntries.has(type)&&!worldPending.has(type)){
        worldPending.add(type);view.prepare(shipEntry(type)).then(e=>{worldEntries.clear();worldEntries.set(type,e);}).catch(()=>{}).finally(()=>worldPending.delete(type));
      }
      const art=worldEntries.get(type),b=owner.berth(frame.state,type);
      if(art){view.paintYard(g,art,{x:p.x,y:p.y,span:p.size,height:b.height*p.zoom,seconds:window.nativeSimulation.seconds(frame.state)-item.startAt,time:window.nativeSimulation.seconds(frame.state)});built=true;}
    }
    if(!built&&view.yard)g.drawImage(view.yard,p.x-p.size/2,p.y-p.size*1421/1107/2,p.size,p.size*1421/1107);
    g.save();g.fillStyle='#ecc482';g.font='11px system-ui';g.textAlign='center';g.fillText('EARTH HEAVY SHIPYARD',p.x,p.y+p.size*1421/1107/2+18);g.restore();return true;
  }
  function hit(state,frame){const p=placement(state,frame);return !!p&&Math.abs(frame.x-p.x)<p.size*.55&&Math.abs(frame.y-p.y)<p.size*.67;}

  root.addEventListener('input',e=>{if(e.target.matches('[data-build-search]')){search=e.target.value;update(true);}});
  root.addEventListener('click',e=>{
    if(e.target.classList.contains('build-extra-modal')){closeExtra();return;}
    const target=e.target.closest('button');if(!target||target.disabled)return;
    if(target.hasAttribute('data-rank-skip')){finishUpgrade();return;}
    if(upgradeScene)return;
    if(target.hasAttribute('data-build-extra-close')){closeExtra();return;}
    if(target.hasAttribute('data-build-dialog')){openExtra(target.dataset.buildDialog);return;}
    if(target.hasAttribute('data-build-back')){backToShips();return;}
    if(target.hasAttribute('data-build-close')){close();return;}
    if(target.hasAttribute('data-build-open-fleet')){close();window.nativeShipInventory?.open({page:'fleet'});return;}
    if(target.hasAttribute('data-branch-filter')){activeBranch=target.dataset.branchFilter;update(true);return;}
    if(target.hasAttribute('data-facility-level')){activeBranch='all';if(search){search='';root.querySelector('[data-build-search]').value='';}update(true);scrollTier(Number(target.dataset.facilityLevel));return;}
    if(target.hasAttribute('data-build-ship')||target.hasAttribute('data-build-related')){
      const id=target.dataset.buildShip||target.dataset.buildRelated;closeExtra(false);choose(id);const back=root.querySelector('[data-build-back]');if(back.getClientRects().length)back.focus({preventScroll:true});return;
    }
    const state=bridge.getState();let result;
    if(e.detail>1&&(target.hasAttribute('data-build-order')||target.hasAttribute('data-build-upgrade')))return;
    if(target.hasAttribute('data-build-upgrade'))result=owner.upgradeFacility(state,{level:Number(target.dataset.buildUpgrade)},bridge.save);
    else if(target.hasAttribute('data-build-order'))result=owner.order(state,{shipType:selected,name:root.querySelector('[data-build-name]').value},bridge.save);
    else if(target.dataset.buildWatch){closeExtra(false);choose(target.dataset.buildWatch);const back=root.querySelector('[data-build-back]');if(back.getClientRects().length)back.focus({preventScroll:true});return;}
    else if(target.dataset.buildCancel)result=owner.cancel(state,target.dataset.buildCancel,bridge.save);
    if(result){notice(result.message||result.error);update(true);bridge.refresh();if(result.ok&&!result.repeated&&result.upgrade)beginUpgrade(result);}
  });
  root.addEventListener('keydown',e=>{
    if(e.target.matches('input,textarea,select')&&!['Escape','Tab'].includes(e.key))e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();back();}
    if(e.key==='Tab'){const scope=extraView?root.querySelector('.build-extra-modal'):root,items=[...scope.querySelectorAll('button:not(:disabled),input,summary')].filter(n=>n.getClientRects().length&&!n.closest('[hidden],[inert]')),first=items[0],last=items.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}
  });
  button.onclick=open;new MutationObserver(()=>{button.hidden=!document.body.classList.contains('playing');}).observe(document.body,{attributes:true,attributeFilter:['class']});
  window.nativeShipConstructionUI=Object.freeze({attach:api=>bridge=api,open,close,back,update,paint:paintWorld,hit,get active(){return !root.hidden;},snapshot:()=>({selected,branch:activeBranch,orderView:root.dataset.orderView,dialog:extraView,rankSequence:upgradeScene?{from:upgradeScene.from,to:upgradeScene.to,elapsed:upgradeScene.elapsed}:null})});
})();
