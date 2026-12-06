/* Facility receipts drive one presentation clock. No economy or simulation writes. */
(()=>{
 'use strict';
 const ranks=window.nativeShipyardRanks;
 const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const duration=4.6,impactAt=.72,firstShipAt=2.05,revealTime=.36,ease='cubic-bezier(.16,1,.3,1)';
 const lock='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2"/><path class="unlock-shackle" d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v3"/></svg>';
 function start({root,from,rank,ships,reducedMotion=false,prepare=null}){
  let active=true,elapsed=0,online=false,complete=false,unlocked=0,ready=!prepare,stage='charging';
  const step=ships.length>1?Math.min(.18,1.4/(ships.length-1)):0,states=ships.map(()=>0),animations=[];
  const featured=ships.reduce((best,h)=>!best||Number(h.price||0)>Number(best.price||0)?h:best,null);
  root.classList.remove('is-revealed');root.dataset.stage=stage;
  const theme=ranks.apply(root,rank.level);
  root.querySelector('[data-rank-content]').innerHTML=`
   <header class="unlock-heading"><div class="unlock-heading-mark">${ranks.emblem(rank.level,'rank-small',true)}</div><div class="unlock-heading-copy">${ranks.brand(rank.level,'rank-brand-small')}<h2 data-rank-title>${safe(rank.name)}</h2></div><div class="unlock-rank-track"><span>RANK ${String(from).padStart(2,'0')}</span><i></i><strong data-rank-number>RANK ${String(rank.level).padStart(2,'0')}</strong></div></header>
   <div class="unlock-main"><div class="prestige-intro" aria-hidden="true"><div class="prestige-impact"></div><div class="prestige-brand">${ranks.brand(rank.level,'rank-brand-large')}</div><div class="prestige-emblem">${ranks.emblem(rank.level,'rank-large')}<div class="prestige-shine"><i class="prestige-metal-sweep"></i></div></div><p>FACILITY UPGRADED</p><strong>${safe(rank.name)}</strong><span>RANK ${String(rank.level).padStart(2,'0')}</span></div>
   <div class="unlock-hero"><div class="unlock-hero-art">${featured?`<img class="unlock-hero-silhouette" data-unlock-feature-silhouette alt=""><img class="unlock-hero-color" data-unlock-hero-art alt="${safe(featured.name)}">`:''}<div class="unlock-hero-sweep"></div></div><div class="unlock-hero-copy"><p>${featured?'FEATURED BLUEPRINT':'FLEET AUTHORIZATION'}</p><h3 data-unlock-hero-name>${safe(featured?.name||'Every command. Within reach.')}</h3><span>${safe(featured?.role||'Your earlier ship blueprints remain available.')}</span><strong data-unlock-hero-status>${featured?'NEW SHIP CLASS':'ALL BLUEPRINTS RETAINED'}</strong></div></div></div>
   <div class="unlock-manifest-heading"><span>NEW SHIP BLUEPRINTS</span><b data-unlock-count>0 / ${ships.length} UNLOCKED</b></div>
   <div data-rank-unlocks style="--unlock-columns:${Math.min(6,Math.max(2,Math.ceil(ships.length/2)))}">${ships.map((h,i)=>`<article class="unlock-ship" data-unlock-ship="${h.id}" data-state="locked" style="--branch-color:${h.color}"><div class="unlock-ship-art"><img class="unlock-ship-silhouette" alt=""><img class="unlock-ship-color" alt="${safe(h.name)}" decoding="async"><span class="unlock-lock">${lock}</span><i class="unlock-card-sweep"></i></div><div class="unlock-ship-copy"><small>${safe(h.branch)}</small><strong>${safe(h.name)}</strong><span>${safe(h.role)}</span><b data-unlock-status>LOCKED</b></div><i class="unlock-card-edge"></i><span class="unlock-order">${String(i+1).padStart(2,'0')}</span></article>`).join('')||'<p class="unlock-retained">Your earlier upgrades already unlocked these ship classes. All of those blueprints remain available.</p>'}</div>
   <footer class="unlock-footer"><div><p class="build-rank-phase" role="status" data-rank-phase>AUTHORIZING FACILITY UPGRADE</p><span data-unlock-summary>Expanding your fleet</span></div><button type="button" data-rank-skip>Skip sequence <span aria-hidden="true">&rarr;</span></button></footer>`;
  const find=key=>root.querySelector(`[data-${key}]`),cards=[...root.querySelectorAll('[data-unlock-ship]')],labels=cards.map(c=>c.querySelector('[data-unlock-status]'));
  const phase=find('rank-phase'),count=find('unlock-count'),summary=find('unlock-summary'),button=find('rank-skip'),heroImage=find('unlock-hero-art');
  const text=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
  function sound(action,index=-1){window.nativeGameSounds?.shipyard(action,{rank:theme.level,shipId:ships[index]?.id??null,pan:index<0||ships.length<2?0:(index/(ships.length-1)-.5)*.6,check:()=>active&&!root.hidden});}
  function motion(element,keyframes,start,seconds,easing=ease){
   if(!element)return;const animation=element.animate(keyframes,{duration:seconds*1000,delay:start*1000,fill:'both',easing});
   animation.pause();animation.currentTime=0;animations.push(animation);
  }
  function appear(element,start,seconds=.55,distance=12){motion(element,[{opacity:0,transform:`translate3d(0,${distance}px,0)`},{opacity:1,transform:'translate3d(0,0,0)'}],start,seconds);}
  // Every effect is paused and sought from advance(). No CSS clocks or layout restarts.
  motion(root.querySelector('.prestige-intro'),[{opacity:0,offset:0},{opacity:1,offset:.18},{opacity:1,offset:.73},{opacity:0,offset:1}],0,1.9,'linear');
  motion(root.querySelector('.prestige-emblem'),[{transform:'translate3d(0,20px,0) scale(.72)',opacity:0,offset:0},{transform:'translate3d(0,0,0) scale(1.035)',opacity:1,offset:.72},{transform:'translate3d(0,0,0) scale(1)',opacity:1,offset:1}],.12,.84);
  motion(root.querySelector('.prestige-metal-sweep'),[{transform:'translate3d(-130%,0,0)',opacity:0},{transform:'translate3d(0,0,0)',opacity:.8},{transform:'translate3d(130%,0,0)',opacity:0}],impactAt,.65,'linear');
  motion(root.querySelector('.prestige-impact'),[{transform:'scale(.5)',opacity:0},{transform:'scale(.85)',opacity:.35,offset:.2},{transform:'scale(1.45)',opacity:0}],impactAt,.8);
  appear(root.querySelector('.prestige-brand'),.12,.6,4);
  appear(root.querySelector('.prestige-intro>p'),.48,.5,7);appear(root.querySelector('.prestige-intro>strong'),.65,.5,7);appear(root.querySelector('.prestige-intro>span'),.76,.5,5);
  appear(root.querySelector('.unlock-heading'),1.45,.6,0);appear(root.querySelector('.unlock-hero'),1.65,.7,16);
  appear(root.querySelector('.unlock-hero-copy'),1.82,.65,10);
  motion(heroImage,[{opacity:0,transform:'scale(.96) rotate(-14deg)'},{opacity:1,transform:'scale(1) rotate(-14deg)'}],1.88,.7);
  motion(root.querySelector('.unlock-hero-sweep'),[{transform:'translate3d(-130%,0,0)',opacity:0},{transform:'translate3d(0,0,0)',opacity:.35},{transform:'translate3d(130%,0,0)',opacity:0}],1.92,.65,'linear');
  appear(root.querySelector('.unlock-manifest-heading'),1.76,.45,6);appear(find('rank-unlocks'),1.8,.55,10);
  cards.forEach((card,i)=>{
   const at=firstShipAt+i*step;
   motion(card.querySelector('.unlock-ship-color'),[{opacity:0,transform:'scale(.94)'},{opacity:1,transform:'scale(1)'}],at,revealTime);
   motion(card.querySelector('.unlock-lock'),[{opacity:1,transform:'translate3d(0,0,0) scale(1)'},{opacity:0,transform:'translate3d(0,-6px,0) scale(1.12)'}],at,.28);
   motion(card.querySelector('.unlock-shackle'),[{transform:'rotate(0deg)'},{transform:'rotate(-35deg)'}],at,.2);
   motion(card.querySelector('.unlock-card-sweep'),[{transform:'translate3d(-140%,0,0)',opacity:0},{transform:'translate3d(0,0,0)',opacity:.4},{transform:'translate3d(140%,0,0)',opacity:0}],at,.4,'linear');
   motion(card.querySelector('.unlock-card-edge'),[{opacity:0},{opacity:1}],at+.15,.35);
  });
  function advance(seconds,reduce=reducedMotion){
   if(!active||!ready||complete)return elapsed;
   elapsed=reduce?duration:Math.min(duration,elapsed+Math.max(0,seconds));
   for(const animation of animations)animation.currentTime=elapsed*1000;
   if(elapsed>=impactAt&&!online){online=true;if(!reduce)sound('online');}
   const nextStage=elapsed<impactAt?'charging':elapsed<firstShipAt?'rank':'unlocking';
   if(stage!==nextStage){stage=nextStage;root.dataset.stage=stage;}
   let changed=false;
   for(let i=0;i<ships.length;i++){
    const at=firstShipAt+i*step,next=elapsed>=at+revealTime?2:elapsed>=at?1:0;
    if(next===states[i])continue;
    cards[i].dataset.state=next===2?'unlocked':'scanning';labels[i].textContent=next===2?'UNLOCKED':'AUTHORIZING';
    if(next===2){unlocked++;changed=true;if(!reduce)sound('unlock',i);}states[i]=next;
   }
   if(changed){text(count,`${unlocked} / ${ships.length} UNLOCKED`);text(summary,`${unlocked} of ${ships.length} new ship classes authorized`);}
   text(phase,elapsed<impactAt?'AUTHORIZING FACILITY UPGRADE':elapsed<firstShipAt?'FACILITY UPGRADED':unlocked<ships.length?'NEW SHIP BLUEPRINTS':'NEW STATION RANK ONLINE');
   if(elapsed>=duration){
    complete=true;stage='complete';root.dataset.stage=stage;root.classList.add('is-revealed');
    text(phase,'NEW STATION RANK ONLINE');text(button,'Explore new ships');
    text(summary,ships.length?`${ships.length} new ship classes ready to build`:'Your earlier ship blueprints are ready to build');sound('complete');
   }
   return elapsed;
  }
  async function artwork(){
   if(!active)return;
   await ranks.prepare();if(!active)return;
   const images=[];
   for(let i=0;i<cards.length;i++)for(const image of cards[i].querySelectorAll('img')){if(ships[i].artwork)image.src=ships[i].artwork;images.push(image);}
   if(featured)for(const image of root.querySelectorAll('.unlock-hero-art>img')){image.src=featured.artwork;images.push(image);}
   await Promise.all(images.map(image=>image.decode().catch(()=>{})));
  }
  const begin=()=>{if(!active)return;ready=true;if(reducedMotion)advance(0,true);else sound('charge');};
  if(prepare)Promise.resolve(prepare).then(artwork).then(begin).catch(begin);else{artwork();begin();}
  return Object.freeze({advance,close(){if(!active)return;active=false;window.nativeGameSounds?.stopShipyard();for(const animation of animations)animation.cancel();},snapshot:()=>({elapsed,duration,complete,unlocked,rank:theme.level,theme:theme.id,preparing:!ready,featured:featured?.id??null,ids:ships.map(h=>h.id),states:states.map(s=>['locked','scanning','unlocked'][s])})});
 }
 window.nativeShipyardUnlocks=Object.freeze({start});
})();
