/* Planetary cargo markets and funded ore refining. */
(() => {
  'use strict';
  const goods=['Deuranium','Antimatter','Dilithium','Food'];
  const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=value=>Math.floor(Number(value)||0).toLocaleString();
  let category='goods',quantity=1;
  const oreAmounts=new Map(),oreKey=(state,place,type)=>`${state.system}:${place.id}:${type}`;
  const whole=amount=>Number.isSafeInteger(amount)&&amount>=1;
  const sellable=(quote,amount)=>whole(amount)&&amount<=quote.maximum;
  function saleNotice(quote,amount){
    if(quote.held<1)return 'No ore aboard to sell.';
    if(quote.maximum<1)return 'The refinery cannot buy this ore right now.';
    if(!sellable(quote,amount))return `Choose a whole amount from 1 to ${fmt(quote.maximum)}.`;
    return `Total: ${fmt(amount*quote.unit)} latinum. Can sell up to ${fmt(quote.maximum)}.`;
  }
  function reset(){category='goods';quantity=1;oreAmounts.clear();}
  function refreshMineral(row,state,place){
    const type=row.dataset.mineralRow,input=row.querySelector('[data-mineral-amount]'),sell=row.querySelector('[data-sell-mineral]'),max=row.querySelector('[data-mineral-max]'),total=row.querySelector('[data-mineral-total]'),usable=row.dataset.refineryUsable==='true';
    const quote=window.nativeNpcLives.mineralQuote(state,type,place.id),amount=Number(input.value),valid=sellable(quote,amount);
    oreAmounts.set(oreKey(state,place,type),input.value);
    input.max=quote.maximum;input.disabled=max.disabled=!usable||quote.maximum<1;
    input.setAttribute('aria-invalid',String(quote.maximum>0&&!valid));sell.disabled=!usable||!valid;
    const label=`Sell ${whole(amount)?fmt(amount):'ore'}`,notice=saleNotice(quote,amount);
    if(sell.textContent!==label)sell.textContent=label;
    if(total.textContent!==notice)total.textContent=notice;
  }
  function refreshMinerals(root,state,place){root.querySelectorAll('[data-mineral-row]').forEach(row=>refreshMineral(row,state,place));}
  function mineralPanel(state,place,usable){
    const geology=window.nativeRegionalMinerals;if(!geology)return '';
    const sales=Object.entries(geology.ores).map(([type,ore])=>{
      const held=geology.held(state,type),quote=window.nativeNpcLives.mineralQuote(state,type,place.id),raw=oreAmounts.get(oreKey(state,place,type))??'1',amount=Number(raw),canSell=usable&&sellable(quote,amount),editable=usable&&quote.maximum>0;
      return `<article class="encounter-repair" data-mineral-row="${type}" data-refinery-usable="${!!usable}"><div class="port-item">${window.nativeOutfittingView.mineralIcon(type)}<strong>${safe(ore.name)} · ${fmt(held)} aboard</strong></div><span>Local refinery offers ${fmt(quote.unit)} L per unit${ore.rare?' · Rare mineral':''}</span><div class="refinery-sale-controls"><label>Amount<input data-mineral-amount="${type}" type="number" min="1" max="${quote.maximum}" step="1" inputmode="numeric" value="${safe(raw)}" aria-label="Amount of ${safe(ore.name)} to sell" aria-invalid="${quote.maximum>0&&!sellable(quote,amount)}" ${editable?'':'disabled'}></label><button data-mineral-max="${type}" ${editable?'':'disabled'}>Max</button><button data-sell-mineral="${type}" ${canSell?'':'disabled'}>Sell ${whole(amount)?fmt(amount):'ore'}</button></div><small data-mineral-total="${type}" role="status">${safe(saleNotice(quote,amount))}</small>${type==='deuranium'?`<button data-refine-deuranium ${usable&&held>0?'':'disabled'}>Refine 1 for repairs</button>`:''}</article>`;
    }).join('');
    return `<section class="regional-mining"><h3>Ores &amp; refinery</h3><p>Choose an amount to sell. You receive the displayed sale total in latinum. The buyer handles refining after the sale; there is no extra refining payment.</p><p><strong>Deuranium only:</strong> Refine 1 for repairs converts 1 raw ore into 1 repair supply. This gives supplies instead of latinum.</p>${sales}</section>`;
  }
  function tradeControls(state,place,bridge,usable){
    return `<div class="encounter-trade-top"><span><strong>${state.devMode?'∞':fmt(state.latinum)}</strong> latinum</span><div class="encounter-trade-quantity"><span>Units</span>${[1,5,10].map(n=>`<button data-trade-quantity="${n}" aria-pressed="${quantity===n}">${n}</button>`).join('')}</div></div><div class="encounter-trade-list">${goods.map(good=>{
      const buy=bridge.price(good,place.id),sell=Math.max(1,buy-4),held=Number(state[good.toLowerCase()]||0),stock=Number(state.stocks?.[good]||0);
      return `<article class="encounter-trade-item"><div class="port-item">${window.nativeOutfittingView.resourceIcon(good)}<div><strong>${good}</strong><small>Aboard ${state.devMode?'∞':fmt(held)} · Stock ${state.devMode?'∞':fmt(stock)}</small></div></div><div class="encounter-trade-prices"><span>Buy <b>${buy} L</b></span><span>Sell <b>${sell} L</b></span></div><div class="encounter-trade-buttons"><button data-trade-buy="${good}" ${usable&&(state.devMode||state.latinum>=buy*quantity&&stock>=quantity)?'':'disabled'}>Buy</button><button data-trade-sell="${good}" ${usable&&(state.devMode||held>=quantity)?'':'disabled'}>Sell</button></div></article>`;
    }).join('')}</div>`;
  }
  function shop(state,place,bridge,notice,usable){
    return `<div class="encounter-service-controls"><div class="encounter-service-heading"><span>PORT EXCHANGE</span><h2>Shop at ${safe(place.name)}</h2><p>Trade cargo, supplies, ores and star maps.</p></div><div class="encounter-service-tabs">${[['goods','Trade goods'],['ores','Ores & refinery'],['charts','Star maps']].map(([id,label])=>`<button data-shop-category="${id}" aria-pressed="${category===id}">${safe(label)}</button>`).join('')}</div>${category==='charts'?window.nativeMineralChartShop.markup(state,{kind:'planet',system:state.system,body:place.id},usable):category==='ores'?`<div class="encounter-mining-scroll">${mineralPanel(state,place,usable)}</div>`:tradeControls(state,place,bridge,usable)}<p class="encounter-service-notice" role="status">${safe(notice||'Prices vary by port. Purchases and sales save immediately.')}</p></div>`;
  }
  function trade(state,place,bridge,notice,usable){
    return `<div class="encounter-service-controls"><div class="encounter-service-heading"><span>INTERPLANETARY EXCHANGE</span><h2>Trade at ${safe(place.name)}</h2><p>Buy here, travel, then sell where prices are higher.</p></div>${tradeControls(state,place,bridge,usable)}<p class="encounter-service-notice" role="status">${safe(notice||'Prices vary by port. Transactions save immediately.')}</p></div>`;
  }
  function bind(root,bridge,place,update){
    const act=(result,received=0)=>{
      const top=root.querySelector('.encounter-mining-scroll')?.scrollTop;
      update(result?.message||result?.error||'');
      const scroll=root.querySelector('.encounter-mining-scroll');if(scroll&&top!==undefined)scroll.scrollTop=top;
      if(result?.ok&&received>0)window.nativePortPayment.show(root,{host:root.querySelector('.encounter-service-controls,.hub-shell'),state:bridge.getState(),amount:received,destination:place.name,title:'Sale complete'});
    };
    const sale=callback=>{const before=Number(bridge.getState().latinum)||0,result=callback();act(result,Math.max(0,(Number(bridge.getState().latinum)||0)-before));};
    root.querySelectorAll('[data-shop-category]').forEach(button=>button.onclick=()=>{if(!['goods','ores','charts'].includes(button.dataset.shopCategory))return;category=button.dataset.shopCategory;update('');});
    window.nativeMineralChartShop.bind(root,{state:bridge.getState,seller:()=>({kind:'planet',system:bridge.getState().system,body:place.id}),buy:(id,price)=>bridge.buyStarMap(id,place.id,price),show:ids=>window.nativeGalaxyMap.showChart(ids),result:act});
    root.querySelectorAll('[data-refine-deuranium]').forEach(button=>button.onclick=()=>act(bridge.refineDeuranium(place.id,1)));
    root.querySelectorAll('[data-mineral-row]').forEach(row=>{
      const type=row.dataset.mineralRow,input=row.querySelector('[data-mineral-amount]'),sell=row.querySelector('[data-sell-mineral]'),max=row.querySelector('[data-mineral-max]'),total=row.querySelector('[data-mineral-total]'),usable=row.dataset.refineryUsable==='true';
      const quote=()=>window.nativeNpcLives.mineralQuote(bridge.getState(),type,place.id);
      const refresh=()=>refreshMineral(row,bridge.getState(),place);
      input.oninput=refresh;
      max.onclick=()=>{input.value=quote().maximum;refresh();};
      sell.onclick=()=>{
        const amount=Number(input.value);if(!usable||!sellable(quote(),amount)){refresh();return;}
        sale(()=>{
          const result=bridge.sellMineral(type,place.id,amount);
          if(result?.ok)oreAmounts.set(oreKey(bridge.getState(),place,type),String(Math.max(1,Math.min(amount,quote().maximum))));
          return result;
        });
      };
    });
    root.querySelectorAll('[data-trade-quantity]').forEach(button=>button.onclick=()=>{const n=Number(button.dataset.tradeQuantity);if(![1,5,10].includes(n))return;quantity=n;update('');});
    root.querySelectorAll('[data-trade-buy]').forEach(button=>button.onclick=()=>act(bridge.trade(button.dataset.tradeBuy,true,place.id,quantity)));
    root.querySelectorAll('[data-trade-sell]').forEach(button=>button.onclick=()=>sale(()=>bridge.trade(button.dataset.tradeSell,false,place.id,quantity)));
  }
  window.nativePlanetServices={reset,shop,trade,bind,mineralPanel,refreshMinerals};
})();
