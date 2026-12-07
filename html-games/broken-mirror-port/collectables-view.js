/* Flight markers and the transporter/archive presentation; never grants items. */
(() => {
  'use strict';
  const stage=document.getElementById('game'),markers=document.createElement('div'),reveal=document.createElement('section');
  markers.id='collectable-markers';markers.hidden=true;markers.setAttribute('aria-label','Collectable artifacts');stage.append(markers);
  const action=document.createElement('button');action.id='collectable-transport-action';action.type='button';action.hidden=true;stage.append(action);
  action.onclick=event=>{event.stopPropagation();const id=bridge?.target?.();if(id)recover(id);};
  action.onkeydown=event=>{if(event.code==='Space')event.preventDefault();};
  reveal.id='collectable-reveal';reveal.hidden=true;reveal.setAttribute('role','dialog');reveal.setAttribute('aria-modal','true');reveal.setAttribute('aria-labelledby','collectable-title');document.body.append(reveal);
  reveal.innerHTML=`<div class="collectable-reveal-card"><button type="button" class="collectable-dismiss" aria-label="Close item information">×</button><div class="collectable-transporter" aria-hidden="true"><div class="collectable-pattern"><img alt=""></div><span class="collectable-pad"></span><canvas class="collectable-transport-fx" hidden></canvas></div><div class="collectable-reveal-info"><span class="collectable-eyebrow" role="status"></span><h2 id="collectable-title"></h2><div class="collectable-record"><span data-record-kind></span><span data-record-year></span></div><p data-record-history></p><section class="collectable-discovery" aria-label="Recovery log"><span>RECOVERY LOG · VEXED MIRROR LORE</span><p data-record-recovery></p><small data-record-location></small></section><p class="collectable-saved"></p><div class="collectable-reveal-actions"><button type="button" data-open-collection>View in Collectables <span aria-hidden="true">↗</span></button><button type="button" data-keep-exploring>Continue exploring</button></div><a class="collectable-source" target="_blank" rel="noopener noreferrer">Archive reference ↗</a></div></div>`;
  reveal.querySelector('.collectable-reveal-card').insertAdjacentHTML('beforeend',`<div class="collectable-clue-content"><figure class="collectable-clue-reference"><div class="collectable-clue-planet"><img data-clue-planet alt="" hidden><span aria-hidden="true">?</span></div><figcaption><span data-clue-reference-label></span><strong data-clue-system></strong><small data-clue-place></small></figcaption></figure><span class="collectable-eyebrow">UNCONFIRMED ARCHIVE REPORT</span><h2 id="collectable-clue-title"></h2><div class="collectable-clue-progress"><strong data-clue-progress></strong><span data-clue-found></span></div><p data-collectable-rumour></p><p class="collectable-clue-locked" hidden></p><p class="collectable-clue-help"></p><button type="button" data-close-clue>Back to collection</button></div>`);
  const image=reveal.querySelector('.collectable-pattern img'),eyebrow=reveal.querySelector('.collectable-eyebrow'),saved=reveal.querySelector('.collectable-saved');
  let bridge=null,signature='',visible=false,previousFocus=null,inspecting=false,background=[];
  const buttons=new Map();
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
  const transporter=window.nativeCollectableTransporter.create(reveal.querySelector('.collectable-transport-fx'),reveal.querySelector('.collectable-transporter'),reveal.querySelector('.collectable-pattern'),image,complete);
  // Fixture coordinates use the uncropped artwork so object-fit, roll and archive sway stay in register.
  const droidFixtures={
    'r2-upper':{
      part:'upper',viewBox:'0 0 799 813',lens:[322,203],wire:[232,765],light:'#ff6849',spark:'#86caff',
      indicator:'<ellipse rx="22" ry="19" fill="#ff8661"/><ellipse cx="-4" cy="-4" rx="11" ry="9" fill="#ffb090"/>',
      arc:'M0 0 l-8 10 -3 -5 -12 16 -1 -9 -11 6 m10 -6 -6 -3 -4 3',
      flecks:'M-34 17 l-15 12 m-1 -18 -8 2 m32 24 -4 8',direction:[-50,35],
    },
    'r2-lower':{
      part:'lower',viewBox:'0 0 1085 933',lens:[634,310],wire:[529,349],light:'#64dcf2',spark:'#ffae57',
      indicator:'<ellipse rx="7" ry="5" fill="#d1fcff"/><ellipse cx="-12" cy="16" rx="6" ry="4" fill="#9cecf4"/><ellipse cx="27" cy="5" rx="5" ry="6" fill="#90dfec"/>',
      arc:'M0 0 l-10 -12 -1 5 -16 -22 1 7 -12 -13 m19 20 -3 -10 -7 -5',
      flecks:'M-37 -32 l-16 -18 m21 1 -5 -13 m-14 38 -10 -5',direction:[-52,-45],
    },
  };
  function appendDroidEffect(container,item,scope){
    const fixture=droidFixtures[item.lights];
    if(!fixture)return;
    const {part,viewBox,lens,wire,light,spark,indicator,arc,flecks,direction}=fixture;
    const prefix=`r2-${part}-${scope}`;
    container.insertAdjacentHTML('beforeend',`<svg class="r2-salvage-effect" data-r2-part="${part}" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false"
      style="--r2-eject-x:${direction[0]}px;--r2-eject-y:${direction[1]}px">
      <defs>
        <radialGradient id="${prefix}-light"><stop stop-color="${light}" stop-opacity=".95"/><stop offset=".32" stop-color="${light}" stop-opacity=".43"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient>
        <radialGradient id="${prefix}-heat"><stop stop-color="#fff4d6"/><stop offset=".2" stop-color="${spark}" stop-opacity=".9"/><stop offset="1" stop-color="${spark}" stop-opacity="0"/></radialGradient>
      </defs>
      <g data-r2-light="" transform="translate(${lens.join(' ')})">
        <ellipse rx="57" ry="49" fill="url(#${prefix}-light)"/>${indicator}
      </g>
      <g transform="translate(${wire.join(' ')})">
        <circle r="15" fill="url(#${prefix}-heat)" opacity=".35"/>
        <g data-r2-spark="" fill="none" stroke-linecap="round" stroke-linejoin="round">
          <circle r="40" fill="url(#${prefix}-heat)"/>
          <path d="${arc}" stroke="${spark}" stroke-width="2.1" vector-effect="non-scaling-stroke"/>
          <path d="${arc}" stroke="#fff4d7" stroke-width=".8" vector-effect="non-scaling-stroke"/>
          <path class="r2-spark-flecks" d="${flecks}" stroke="${spark}" stroke-width="1.1" vector-effect="non-scaling-stroke"/>
        </g>
      </g>
    </svg>`);
  }
  function gate(){dispatchEvent(new CustomEvent('native-flightgatechange',{detail:{at:performance.now()}}));}
  function close({restore=true}={}){
    if(reveal.hidden)return;
    transporter.stop();
    image.parentElement.querySelector('.r2-salvage-effect')?.remove();
    reveal.hidden=true;reveal.removeAttribute('data-phase');gate();
    for(const {node,inert} of background)node.inert=inert;background=[];
    if(restore){if(previousFocus?.isConnected&&!previousFocus.closest('[hidden]'))previousFocus.focus({preventScroll:true});else document.getElementById('space').focus({preventScroll:true});}
  }
  function present(label){
    reveal.setAttribute('aria-labelledby',label);reveal.hidden=false;reveal.querySelector('.collectable-reveal-card').scrollTop=0;gate();
    background=[stage,document.querySelector('body > footer'),document.querySelector('#ship-inventory')].filter(Boolean).map(node=>({node,inert:node.inert}));for(const {node} of background)node.inert=true;
    markers.hidden=true;action.hidden=true;reveal.querySelector('.collectable-dismiss').focus({preventScroll:true});
  }
  function complete(){
    transporter.stop();if(reveal.hidden||reveal.dataset.mode==='clue')return;reveal.dataset.phase='complete';eyebrow.textContent=inspecting?'COLLECTION ARCHIVE':'TRANSPORT COMPLETE';
    const progress=window.nativeCollectables.clueProgress(bridge?.getState());
    const unlocked=!inspecting&&progress.found>0&&progress.found<=progress.total-window.nativeCollectables.initialClues;
    saved.textContent=inspecting?'Preserved in your collection.':`Added to Inventory → Collectables${unlocked?` · Clue ${String(progress.unlocked).padStart(2,'0')} unlocked.`:''}`;
  }
  function showClue(id){
    const item=window.nativeCollectables.get(id),clues=window.nativeCollectables.clues(bridge?.getState(),id);if(!clues)return;
    if(!reveal.hidden)close({restore:false});
    previousFocus=document.activeElement;transporter.stop();image.removeAttribute('src');
    reveal.dataset.mode='clue';reveal.dataset.phase='clue';
    reveal.querySelector('#collectable-clue-title').textContent=`Undiscovered artifact ${String(item.index+1).padStart(2,'0')}`;
    const planet=reveal.querySelector('[data-clue-planet]');planet.hidden=true;planet.removeAttribute('src');
    planet.alt=clues.reference?.name||'';planet.onload=()=>{planet.hidden=false;};planet.onerror=()=>{planet.hidden=true;};
    if(clues.reference?.art)planet.src=clues.reference.art;
    reveal.querySelector('.collectable-clue-reference').hidden=!clues.available;
    reveal.querySelector('[data-clue-reference-label]').textContent=clues.reference?.label||'';
    reveal.querySelector('[data-clue-system]').textContent=clues.reference?.system||'';
    reveal.querySelector('[data-clue-place]').textContent=clues.reference?.name||'';
    reveal.querySelector('[data-clue-progress]').textContent=clues.available?'CLUE AVAILABLE':'CLUE LOCKED';
    reveal.querySelector('[data-clue-found]').textContent=`${clues.found} / ${clues.total} artifacts recovered`;
    const rumour=reveal.querySelector('[data-collectable-rumour]');rumour.hidden=!clues.available;rumour.textContent=clues.text||'';
    const locked=reveal.querySelector('.collectable-clue-locked');locked.hidden=clues.available;
    locked.textContent=clues.available?'':`Find ${clues.remaining} more ${clues.remaining===1?'artifact':'artifacts'} to reveal this clue.`;
    reveal.querySelector('.collectable-clue-help').textContent=clues.available?"A lead to investigate. The artifact's identity is still unknown.":'The first six clues are available from the start. Each recovered artifact reveals one more clue.';
    present('collectable-clue-title');
  }
  function show(id,{inspect=false}={}){
    const item=window.nativeCollectables.get(id);if(!item)return;
    if(!reveal.hidden)close({restore:false});
    inspecting=inspect;previousFocus=document.activeElement;reveal.dataset.mode='record';
    appendDroidEffect(image.parentElement,item,'archive');
    image.src=item.icon;reveal.querySelector('#collectable-title').textContent=item.name;
    reveal.querySelector('[data-record-kind]').textContent=item.kind;reveal.querySelector('[data-record-year]').textContent=item.dateLabel||`LAUNCHED ${item.year}`;
    reveal.querySelector('[data-record-history]').textContent=item.history;reveal.querySelector('.collectable-source').href=item.source;reveal.querySelector('.collectable-source').textContent=`Archive reference · ${item.sourceLabel||'NASA mission record'} ↗`;
    reveal.querySelector('[data-record-recovery]').textContent=item.site.recovery;
    reveal.querySelector('[data-record-location]').textContent=item.site.location;
    eyebrow.textContent='TRANSPORTER PATTERN LOCKED';saved.textContent='Materializing a recovered artifact…';
    reveal.dataset.phase=inspect||reducedMotion.matches?'complete':'transport';present('collectable-title');
    if(reveal.dataset.phase==='complete')complete();else transporter.start();
    markers.hidden=true;reveal.querySelector('[data-keep-exploring]').textContent=inspect?'Back to collection':'Continue exploring';reveal.querySelector('[data-open-collection]').hidden=inspect;
  }
  reducedMotion.addEventListener('change',()=>{if(reducedMotion.matches)transporter.finish();});
  image.addEventListener('error',()=>{if(!reveal.hidden)complete();});
  reveal.querySelector('.collectable-dismiss').onclick=()=>close();reveal.querySelector('[data-keep-exploring]').onclick=()=>close();
  reveal.querySelector('[data-close-clue]').onclick=()=>close();
  reveal.querySelector('[data-open-collection]').onclick=()=>{close({restore:false});bridge?.openCollection();};
  reveal.addEventListener('keydown',event=>{
    event.stopPropagation();if(event.key==='Escape'){event.preventDefault();close();return;}
    if(event.key==='Tab'){
      const nodes=[...reveal.querySelectorAll('button:not(:disabled),a[href]')].filter(node=>node.getClientRects().length),first=nodes[0],last=nodes[nodes.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  });
  function recover(id){
    const result=bridge?.transport(id)||{ok:false,error:'Transport unavailable.'};
    if(result.ok)show(id);else bridge?.notice(result.error);return result;
  }
  function visibility(value){visible=!!value;markers.hidden=!visible||!reveal.hidden;action.hidden=true;transporter.step();}
  function frame(state,{cx,cy,cameraX,cameraY,w,h,scale,safeBottom=0,paused=false}){
    action.hidden=true;
    if(!visible||!reveal.hidden)return;
    const entries=[],relicScale=Math.max(.7,Math.min(1.6,scale));
    for(const target of window.nativeCollectables.available(state)){
      const item=window.nativeCollectableMotion?.presentation(state,target)||target;
      const x=cx+item.x-cameraX,y=cy+item.y-cameraY,size=Math.max(item.minPixels,item.spaceSize*scale);
      const roll=reducedMotion.matches?0:item.roll,rotatedSize=size*(Math.abs(Math.cos(roll))+Math.abs(Math.sin(roll)));
      const hitSize=Math.max(44,48*relicScale,rotatedSize+12),margin=(hitSize/2+8)/Math.max(.1,scale);
      if(x<margin||x>w-margin||y<margin+35/scale||y>h-safeBottom-margin)continue;
      entries.push({item,x,y,size,roll,hitSize});
    }
    const items=entries.map(entry=>entry.item),key=items.map(item=>item.id).join('|');
    if(signature!==key){
      signature=key;markers.replaceChildren();buttons.clear();
      for(const item of items){
        const button=document.createElement('button');button.type='button';button.className='collectable-marker';button.dataset.collectableId=item.id;
        button.style.setProperty('--collectable-glow-delay',`${-item.index*.45}s`);
        const art=document.createElement('img');art.src=item.icon;art.alt='';art.draggable=false;
        const label=document.createElement('span');label.className='collectable-marker-label';label.textContent=item.name;
        const hint=document.createElement('small');button.append(art);
        appendDroidEffect(button,item,'flight');
        button.append(label,hint);
        button.onpointerdown=event=>event.stopPropagation();
        button.onclick=event=>{event.stopPropagation();const result=bridge?.select?.(item.id);if(result?.ok&&event.detail===2)recover(item.id);};
        markers.append(button);buttons.set(item.id,button);
      }
    }
    markers.dataset.paused=String(paused);markers.style.setProperty('--relic-scale',String(relicScale));
    const selected=bridge?.target?.(),ship=window.nativeManualFlight.position(state);
    for(const {item,x,y,size,roll,hitSize} of entries){
      const button=buttons.get(item.id);
        const targeted=selected===item.id,within=!!ship&&Math.hypot(item.gx-ship.x,item.gy-ship.y)<=window.nativeCollectables.range;
        button.dataset.targeted=String(targeted);button.dataset.preview=String(bridge?.preview?.()==='collectible:'+item.id);button.dataset.inRange=String(within);button.setAttribute('aria-current',String(targeted));
        button.setAttribute('aria-label',targeted?`Selected collectible: ${item.name}. Ctrl beams aboard. Protected from weapons.`:'Unidentified artifact. Shift or click to select.');
        button.title=targeted?`${item.name} · Ctrl to beam aboard · Indestructible`:'Unidentified artifact · Shift or click to select';
        button.querySelector('.collectable-marker-label').textContent=targeted?item.name:'Unidentified artifact';button.querySelector('small').textContent=targeted?'BEAM ABOARD [CTRL]':'SHIFT OR CLICK TO SELECT';
        button.style.left=x*scale+'px';button.style.top=y*scale+'px';
        button.style.setProperty('--collectable-size',size+'px');button.style.setProperty('--collectable-hit-size',hitSize+'px');
        button.style.setProperty('--collectable-roll',roll+'rad');
        if(targeted){
          action.textContent=within?'BEAM ABOARD [CTRL]':'MOVE CLOSER';action.disabled=!within;action.title=`Transporter range ${window.nativeCollectables.range} units · Collectible protected from weapons`;
          action.setAttribute('aria-label',`Beam ${item.name} aboard`);action.style.left=Math.max(8,Math.min(w*scale-148,x*scale-70))+'px';
          action.style.top=Math.min((h-safeBottom)*scale-36,(y+Math.max(32,size*.58)+30)*scale)+'px';action.hidden=false;
        }
    }
  }
  function paint(ctx,state,{ship,cx,cy,w,zoom=1,visible=false}){
    if(!visible||!state)return;
    const id=bridge?.target?.(),target=id&&window.nativeCollectables.target(state,id);if(!target)return;
    const item=window.nativeCollectableMotion?.presentation(state,target.item)||target.item;
    window.nativeAsteroidCombat.drawTargetFrame(ctx,{name:item.name,kind:'PROTECTED RELIC',size:Math.max(item.minPixels,item.spaceSize),color:'#d6b4ff',showVitals:false,rightEdge:w-15/zoom},cx+(item.x-ship.x)*zoom,cy+(item.y-ship.y)*zoom,zoom,cx);
  }
  document.addEventListener('visibilitychange',()=>{reveal.dataset.paused=String(document.hidden);markers.dataset.paused=String(document.hidden);transporter.suspend();});
  window.nativeCollectablesView=Object.freeze({attach(value){bridge=value;},visibility,frame,paint,recover,show,showClue,close,get active(){return !reveal.hidden;},get transport(){return {active:transporter.active,progress:transporter.progress};}});
})();
