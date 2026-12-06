/* Planetary cargo markets and funded ore refining. */
(() => {
  'use strict';
  const goods=['Deuranium','Antimatter','Dilithium','Food'];
  const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=value=>Math.floor(Number(value)||0).toLocaleString();
  let category='goods',quantity=1;
  function reset(){category='goods';quantity=1;}
  function mineralPanel(state,place,usable){
    const geology=window.nativeRegionalMinerals;if(!geology)return '';
    const sales=Object.entries(geology.ores).map(([type,ore])=>{
      const held=geology.held(state,type),quote=window.nativeNpcLives.mineralQuote(state,type,place.id),canSell=usable&&held>0&&quote.funded&&quote.room;
      return `<article class="encounter-repair"><strong>${ore.icon?`<img src="${safe(ore.icon)}" alt="" width="30" height="30" style="vertical-align:middle;object-fit:contain;margin-right:6px">`:''}${safe(ore.name)} · ${fmt(held)} aboard</strong><span>Local refinery offers ${fmt(quote.unit)} L per unit${ore.rare?' · Rare mineral':''}</span><button data-sell-mineral="${type}" ${canSell?'':'disabled'}>Sell 1</button>${type==='deuranium'?`<button data-refine-deuranium ${usable&&held>0?'':'disabled'}>Refine 1 for repairs</button>`:''}</article>`;
    }).join('');
    return `<section class="regional-mining"><h3>Ores &amp; refinery</h3><p>Sell raw minerals at local refinery prices. Deuranium ore refines one-for-one into repair supplies. Other minerals refine into industrial ore.</p>${sales}</section>`;
  }
  function tradeControls(state,place,bridge,usable){
    return `<div class="encounter-trade-top"><span><strong>${state.devMode?'∞':fmt(state.latinum)}</strong> latinum</span><div class="encounter-trade-quantity"><span>Units</span>${[1,5,10].map(n=>`<button data-trade-quantity="${n}" aria-pressed="${quantity===n}">${n}</button>`).join('')}</div></div><div class="encounter-trade-list">${goods.map(good=>{
      const buy=bridge.price(good,place.id),sell=Math.max(1,buy-4),held=Number(state[good.toLowerCase()]||0),stock=Number(state.stocks?.[good]||0);
      return `<article class="encounter-trade-item"><div><strong>${good}</strong><small>Aboard ${state.devMode?'∞':fmt(held)} · Stock ${state.devMode?'∞':fmt(stock)}</small></div><div class="encounter-trade-prices"><span>Buy <b>${buy} L</b></span><span>Sell <b>${sell} L</b></span></div><div class="encounter-trade-buttons"><button data-trade-buy="${good}" ${usable&&(state.devMode||state.latinum>=buy*quantity&&stock>=quantity)?'':'disabled'}>Buy</button><button data-trade-sell="${good}" ${usable&&(state.devMode||held>=quantity)?'':'disabled'}>Sell</button></div></article>`;
    }).join('')}</div>`;
  }
  function shop(state,place,bridge,notice,usable){
    return `<div class="encounter-service-controls"><div class="encounter-service-heading"><span>PORT EXCHANGE</span><h2>Shop at ${safe(place.name)}</h2><p>Trade cargo, supplies and ores.</p></div><div class="encounter-service-tabs">${[['goods','Trade goods'],['ores','Ores & refinery']].map(([id,label])=>`<button data-shop-category="${id}" aria-pressed="${category===id}">${safe(label)}</button>`).join('')}</div>${category==='ores'?`<div class="encounter-mining-scroll">${mineralPanel(state,place,usable)}</div>`:tradeControls(state,place,bridge,usable)}<p class="encounter-service-notice" role="status">${safe(notice||'Prices vary by port. Purchases and sales save immediately.')}</p></div>`;
  }
  function trade(state,place,bridge,notice,usable){
    return `<div class="encounter-service-controls"><div class="encounter-service-heading"><span>INTERPLANETARY EXCHANGE</span><h2>Trade at ${safe(place.name)}</h2><p>Buy here, travel, then sell where prices are higher.</p></div>${tradeControls(state,place,bridge,usable)}<p class="encounter-service-notice" role="status">${safe(notice||'Prices vary by port. Transactions save immediately.')}</p></div>`;
  }
  function bind(root,bridge,place,update){
    const act=result=>update(result?.message||result?.error||'');
    root.querySelectorAll('[data-shop-category]').forEach(button=>button.onclick=()=>{if(!['goods','ores'].includes(button.dataset.shopCategory))return;category=button.dataset.shopCategory;update('');});
    root.querySelectorAll('[data-refine-deuranium]').forEach(button=>button.onclick=()=>act(bridge.refineDeuranium(place.id,1)));
    root.querySelectorAll('[data-sell-mineral]').forEach(button=>button.onclick=()=>act(bridge.sellMineral(button.dataset.sellMineral,place.id,1)));
    root.querySelectorAll('[data-trade-quantity]').forEach(button=>button.onclick=()=>{const n=Number(button.dataset.tradeQuantity);if(![1,5,10].includes(n))return;quantity=n;update('');});
    root.querySelectorAll('[data-trade-buy]').forEach(button=>button.onclick=()=>act(bridge.trade(button.dataset.tradeBuy,true,place.id,quantity)));
    root.querySelectorAll('[data-trade-sell]').forEach(button=>button.onclick=()=>act(bridge.trade(button.dataset.tradeSell,false,place.id,quantity)));
  }
  window.nativePlanetServices={reset,shop,trade,bind,mineralPanel};
})();
