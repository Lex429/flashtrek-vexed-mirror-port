/* Paged, in-window transport controls. The transaction owner validates every click. */
(()=>{
 'use strict';
 let active=null,selected=null,pages=[0,0],sizes=[4,4],query='',filter='stored',side=0,quantity=1,note='',failed=false,receipt=null;
 const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const fmt=n=>Number(n||0).toLocaleString(undefined,{maximumFractionDigits:3});
 function reset(){active=null;selected=null;pages=[0,0];query='';filter='stored';side=0;quantity=1;note='';failed=false;receipt=null;}
 function render(root,s,id,{save,close,render:rerender}){
  if(active!==String(id)){reset();active=String(id);}
  const api=window.nativeFleetTransfers,manifest=api.manifest(s,id);if(manifest.ships.length!==2){close();return;}
  const options=()=>({direction:side===0?'to-fleet':'to-player',key:selected,quantity});
  const filtered=i=>manifest.ships[i].items.filter(v=>(filter!=='stored'||!v.fitted)&&(filter!=='equipment'||v.equipment)&&(filter!=='supplies'||!v.equipment)&&(!query||v.name.toLowerCase().includes(query.toLowerCase())));
  const capacities=manifest.ships.map((ship,i)=>`<div class="fleet-transport-capacity ${receipt?.side===i?'just-received':''}" data-transfer-capacity="${i}"><span>${i?'FLEET SHIP':'YOUR SHIP'}</span><strong>${safe(ship.name)}</strong><div class="fleet-transport-meter"><i style="width:${Math.min(100,ship.used/Math.max(1,ship.capacity)*100)}%"></i></div><small><b>${fmt(ship.free)} t free</b> &#183; ${fmt(ship.used)} / ${fmt(ship.capacity)} t</small></div>`).join('');
  const panels=manifest.ships.map((ship,i)=>{
   const items=filtered(i),count=Math.max(1,Math.ceil(items.length/sizes[i]));pages[i]=Math.min(pages[i],count-1);
   return `<section class="fleet-transport-hold" data-transfer-side="${i}"><header><h4>${i?'Remove from '+safe(ship.name):'Add from your ship'}</h4><small>${items.length} items</small></header><div class="fleet-transport-items" style="--transfer-rows:${sizes[i]}">${items.slice(pages[i]*sizes[i],(pages[i]+1)*sizes[i]).map(row=>`<button type="button" class="fleet-transport-item" data-transfer-item="${safe(row.key)}" data-transfer-source="${i}" aria-pressed="${side===i&&selected===row.key}"><span class="fleet-transport-art">${row.equipment?window.nativeOutfittingView.art(row.model):`<img src="${safe(row.icon)}" alt="">`}</span><span><strong>${safe(row.name)}</strong><small>${row.blocked?safe(row.fitted?'Installed &#183; unequip first':row.blocked):row.equipment?'Stored equipment':'Available to transfer'}</small></span><b>${fmt(row.amount)}${safe(row.unit||'')}</b></button>`).join('')||'<p class="fleet-transport-empty">No matching stored items.</p>'}</div><nav class="fleet-transport-pages"><span>${pages[i]+1} / ${count}</span><div><button type="button" data-transfer-page="-1" data-transfer-source="${i}" aria-label="Previous ${i?'fleet':'flagship'} items" ${pages[i]?'':'disabled'}>&lsaquo;</button><button type="button" data-transfer-page="1" data-transfer-source="${i}" aria-label="Next ${i?'fleet':'flagship'} items" ${pages[i]<count-1?'':'disabled'}>&rsaquo;</button></div></nav></section>`;
  }).join('');
  const offer=selected?api.quote(s,id,options()):null;
  const panel=document.createElement('section');panel.className='fleet-logistics';panel.dataset.activeSide=side;panel.setAttribute('aria-label','Transfer items between ships');
  panel.innerHTML=`<header class="fleet-transport-heading"><div><span>SHIP TO SHIP TRANSPORT</span><h3>Transfer items</h3></div><button type="button" data-transfer-close>Back to inventory &#8599;</button></header><div class="fleet-transport-capacities">${capacities}</div><div class="fleet-transport-tools"><input type="search" data-transfer-search aria-label="Find transferable items" placeholder="Find equipment or supplies" value="${safe(query)}"><select data-transfer-filter aria-label="Transfer item category">${[['stored','Stored items'],['equipment','Equipment & fitted items'],['supplies','Cargo & supplies']].map(([v,label])=>`<option value="${v}" ${filter===v?'selected':''}>${label}</option>`).join('')}</select></div><nav class="fleet-transport-side-tabs" aria-label="Choose transfer source"><button type="button" data-transfer-tab="0" aria-pressed="${side===0}">Add to fleet ship</button><button type="button" data-transfer-tab="1" aria-pressed="${side===1}">Remove to your ship</button></nav><div class="fleet-transport-holds">${panels}</div><footer class="fleet-transport-controls"><div class="fleet-transport-selection"><strong>${safe(offer?.row?.name||'Choose an item above')}</strong><span>${selected?safe(manifest.ships[side].name)+' &#8594; '+safe(manifest.ships[1-side].name):'Select an item from either ship to choose its direction.'}</span></div><div class="fleet-transport-quantity"><label>Quantity<input type="number" data-transfer-quantity min="0.001" step="any" value="${quantity}" ${offer?.row?.equipment?'readonly':''} ${selected?'':'disabled'}></label><button type="button" data-transfer-all ${offer?.maximum>0&&!offer.row?.blocked?'':'disabled'}>All that fits</button></div><button type="button" class="fleet-transport-send" data-transfer-confirm ${offer?.ok?'':'disabled'}>${side?'Move to your ship':'Move to this ship'} <span aria-hidden="true">&#8594;</span></button><p class="fleet-transport-feedback ${failed?'is-error':''}" role="status" aria-live="polite">${safe(note||(!manifest.ok?manifest.error:offer&&!offer.ok?offer.error:'Choose a quantity. Transfers save automatically.'))}</p></footer>`;
  root.querySelector('.fleet-vessel-panel').append(panel);root.dataset.transferring='true';
  const updateQuote=()=>{const q=api.quote(s,id,options()),confirm=panel.querySelector('[data-transfer-confirm]'),hint=panel.querySelector('.fleet-transport-feedback');confirm.disabled=!q.ok;hint.classList.toggle('is-error',!q.ok);hint.textContent=q.ok?fmt(quantity)+(q.row.unit||'')+' will move to '+manifest.ships[1-side].name+'.':q.error;};
  panel.querySelector('[data-transfer-close]').onclick=close;
  panel.querySelector('[data-transfer-search]').oninput=e=>{query=e.target.value;pages=[0,0];rerender();const input=root.querySelector('[data-transfer-search]');input.focus();input.setSelectionRange(query.length,query.length);};
  panel.querySelector('[data-transfer-filter]').onchange=e=>{filter=e.target.value;pages=[0,0];rerender();};
  panel.querySelectorAll('[data-transfer-tab]').forEach(b=>b.onclick=()=>{side=Number(b.dataset.transferTab);selected=null;quantity=1;note='';rerender();});
  panel.querySelectorAll('[data-transfer-item]').forEach(b=>b.onclick=()=>{side=Number(b.dataset.transferSource);selected=b.dataset.transferItem;quantity=1;note='';failed=false;receipt=null;rerender();});
  panel.querySelectorAll('[data-transfer-page]').forEach(b=>b.onclick=()=>{pages[Number(b.dataset.transferSource)]+=Number(b.dataset.transferPage);rerender();});
  panel.querySelector('[data-transfer-quantity]').oninput=e=>{quantity=Number(e.target.value);note='';updateQuote();};
  panel.querySelector('[data-transfer-all]').onclick=()=>{const q=api.quote(s,id,options());quantity=q.maximum||0;panel.querySelector('[data-transfer-quantity]').value=quantity;updateQuote();};
  panel.querySelector('[data-transfer-confirm]').onclick=()=>{
   const result=api.move(s,id,options(),save);note=result.message||result.error;failed=!result.ok;
   if(result.ok){receipt={side:1-side};selected=null;quantity=1;}else receipt=null;
   window.nativeMenuSounds?.inventory(result.ok?'equip':'reject');rerender();
   root.querySelector('.fleet-transport-feedback')?.focus({preventScroll:true});
  };
  requestAnimationFrame(()=>{
   if(!panel.isConnected)return;let changed=false;
   panel.querySelectorAll('.fleet-transport-items').forEach((list,i)=>{if(!list.getClientRects().length)return;const next=Math.max(1,Math.min(10,Math.floor((list.clientHeight+8)/70)));if(next!==sizes[i]){sizes[i]=next;changed=true;}});
   if(changed)rerender();
  });
 }
 function begin(id,key=null,source=0){reset();active=String(id);selected=key;side=source;}
 window.nativeFleetTransferView=Object.freeze({render,reset,begin});
})();
