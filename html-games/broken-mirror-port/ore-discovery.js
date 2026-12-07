/* Presents durable discovery receipts; mining remains the knowledge/ore owner. */
(() => {
 'use strict';
 const root=document.createElement('section');root.id='ore-discovery';root.hidden=true;
 root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');
 root.setAttribute('aria-labelledby','ore-discovery-title');root.setAttribute('aria-describedby','ore-discovery-detection');
 root.innerHTML=`<div class="ore-discovery-card">
  <p class="ore-discovery-kicker"><span aria-hidden="true">✦</span> NEW ORE DISCOVERED</p>
  <div class="ore-discovery-art" aria-hidden="true"><i class="ore-discovery-orbit"></i><i class="ore-discovery-orbit orbit-inner"></i><i class="ore-discovery-wave"></i><i class="ore-discovery-wave wave-late"></i>
   <div class="ore-discovery-sparks">${Array.from({length:12},(_,i)=>`<i style="--angle:${i*30}deg;--delay:${i%3*.07}s"></i>`).join('')}</div>
   <img alt="" decoding="async"><span class="ore-discovery-image-error" hidden>Ore image unavailable</span>
  </div>
  <p class="ore-discovery-specimen">MINERAL SIGNATURE IDENTIFIED</p>
  <h2 id="ore-discovery-title"></h2>
  <section class="ore-discovery-use"><h3>WHAT IT'S FOR</h3><p data-ore-use></p><p class="ore-discovery-trade" data-ore-trade></p></section>
  <section class="ore-discovery-unlock"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/><circle cx="12" cy="12" r="10"/></svg><div><h3>DETECTION UNLOCKED</h3><p id="ore-discovery-detection"></p></div></section>
  <button type="button" data-ore-discovery-continue>Continue exploring <span aria-hidden="true">→</span></button>
  <p class="ore-discovery-error" role="status" hidden></p>
 </div>`;
 document.body.append(root);
 const title=root.querySelector('h2'),image=root.querySelector('img'),button=root.querySelector('button'),error=root.querySelector('.ore-discovery-error');
 let bridge=null,state=null,receipt=null,inert=[],returnFocus=null,requestVersion=0;
 const gate=()=>dispatchEvent(new CustomEvent('native-flightgatechange',{detail:{at:performance.now()}}));
 function hide({restoreFocus=true}={}){
  if(root.hidden)return;
  root.hidden=true;root.classList.remove('is-ready');document.body.classList.remove('ore-discovery-open');state=null;receipt=null;
  for(const row of inert)if(row.element.isConnected)row.element.inert=row.inert;inert=[];
  gate();bridge?.clearInput();
  if(restoreFocus){const target=returnFocus?.isConnected&&!returnFocus.closest('[hidden]')?returnFocus:document.getElementById('space');target?.focus({preventScroll:true});}
  returnFocus=null;
 }
 function present(value){
  if(!root.hidden||value!==bridge?.state()||!bridge?.allowed())return false;
  const pending=window.nativeAsteroidCombat.nextDiscovery(value),ore=pending&&window.nativeRegionalMinerals.ores[pending.type];
  if(!ore)return false;
  state=value;receipt=pending;returnFocus=document.activeElement;bridge.clearInput();
  const name=ore.name.replace(/\s+ore$/i,'');
  root.dataset.ore=pending.type;root.style.setProperty('--ore-accent',ore.color||({trellium:'#bbcacb',tritanium:'#d3dfe7',dilithium:'#cfa8ff',gallicite:'#8de6a5',benamite:'#ffaaa4',deuranium:'#8ce7ff'}[pending.type])||'#8ce7ff');
  title.textContent=name;root.querySelector('[data-ore-use]').textContent=ore.use;
  root.querySelector('[data-ore-trade]').textContent=pending.type==='deuranium'?'At a planet market, choose Refine 1 for repairs to convert 1 raw ore into 1 repair supply. This gives supplies instead of latinum. You can also sell the raw ore.':'Sell raw ore at planet markets for the displayed sale total in latinum. The buyer handles refining automatically; there is no extra refining payment.';
  root.querySelector('#ore-discovery-detection').textContent=`Your ship now recognizes ${name} asteroids. Highlight one to identify it.`;
  image.alt=name+' ore';image.hidden=false;root.querySelector('.ore-discovery-image-error').hidden=true;
  image.onload=()=>{if(!root.hidden)root.classList.add('is-ready');};
  image.onerror=()=>{image.hidden=true;root.querySelector('.ore-discovery-image-error').hidden=false;root.classList.add('is-ready');};
  image.src=ore.icon||'../flashtrek-broken-mirror/showcase-assets/'+pending.oreImage;
  error.hidden=true;error.textContent='';button.disabled=false;root.classList.remove('is-ready');root.hidden=false;
  if(image.complete&&image.naturalWidth)root.classList.add('is-ready');
  inert=Array.from(document.body.children).filter(element=>element!==root&&element instanceof HTMLElement).map(element=>({element,inert:element.inert}));
  for(const row of inert)row.element.inert=true;
  document.body.classList.add('ore-discovery-open');gate();button.focus({preventScroll:true});
  dispatchEvent(new CustomEvent('native-orediscoverychange',{detail:{active:true,type:pending.type}}));
  return true;
 }
 function request(value){
  const version=++requestVersion;
  queueMicrotask(()=>{if(version===requestVersion)present(value);});
 }
 function close(){
  if(root.hidden||state!==bridge?.state())return {ok:false};
  const value=state,result=window.nativeAsteroidCombat.acknowledgeDiscovery(value,receipt.type,bridge.save);
  if(!result.ok){error.textContent=result.error;error.hidden=false;button.focus();return result;}
  hide();request(value);return result;
 }
 button.onclick=close;
 addEventListener('keydown',event=>{
  if(root.hidden)return;
  event.stopImmediatePropagation();
  if(event.key==='Tab'){event.preventDefault();button.focus();}
  if(['Enter','Escape','Space'].includes(event.code)||event.key==='Escape'){event.preventDefault();if(!event.repeat)close();}
 },true);
 addEventListener('keyup',event=>{if(!root.hidden)event.stopImmediatePropagation();},true);
 const retry=()=>{if(root.hidden&&bridge?.state())request(bridge.state());};
 for(const name of ['native-flightgatechange','native-pausechange','native-inventorychange'])addEventListener(name,retry);
 document.addEventListener('visibilitychange',retry);
 window.nativeOreDiscovery=Object.freeze({attach(value){bridge=value;},request,close,reset(){requestVersion++;hide({restoreFocus:false});},get active(){return !root.hidden;}});
})();
