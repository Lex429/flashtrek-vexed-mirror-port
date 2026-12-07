/* The same four-row cartography shop in planetary services and ship trade. */
(() => {
  'use strict';
  const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function markup(state,seller,usable=true){
    const data=window.nativeMineralCharts.offers(state,seller);
    if(!data.ok)return `<p class="mineral-charts-empty">${safe(data.error)}</p>`;
    return `<section class="mineral-chart-shop" aria-label="Mineral star maps"><p class="mineral-chart-help">Buy coordinates to reveal rare deposits on your big map. No nearby scan needed.</p><div class="mineral-chart-items">${data.charts.map(chart=>`<article class="mineral-chart-item" data-chart="${safe(chart.id)}"><svg viewBox="0 0 32 32" aria-hidden="true" style="color:${window.nativeRegionalMinerals.ores[chart.type].color}"><path d="M 3 7 11 4 21 8 29 5 V 25 L 21 28 11 24 3 27 Z M 11 4 V 24 M 21 8 V 28"/><path d="m19 12 1.2 3.3 3.3 1.2-3.3 1.2-1.2 3.3-1.2-3.3-3.3-1.2 3.3-1.2 Z"/></svg><div class="mineral-chart-copy"><strong>${safe(chart.name)}</strong><span>${safe(chart.systemName)} · ${chart.bought?'Chart saved':`${chart.count} new ${chart.count===1?'deposit':'deposits'}`}</span><small>${chart.bought?'Coordinates added to Asteroids on your map.':chart.count?'Existing deposits · '+chart.price.toLocaleString()+' latinum':safe(chart.error)}</small></div><button type="button" ${chart.bought?`data-chart-show="${safe(chart.id)}" ${chart.ids.length?'':'disabled'}`:`data-chart-buy="${safe(chart.id)}" data-chart-price="${chart.price}" ${usable&&chart.canBuy?'':'disabled'}`} title="${safe(chart.bought?chart.ids.length?'Show these deposits on the map.':'These deposits have been depleted.':chart.error||'Purchase these deposit coordinates.')}" aria-label="${safe(chart.bought?'Show '+chart.name+' on map':'Buy '+chart.name+' for '+chart.price+' latinum')}">${chart.bought?'Show on map':'Buy chart'}</button></article>`).join('')}</div></section>`;
  }
  function bind(root,{state,seller,buy,show,result}){
    root.querySelectorAll('[data-chart-buy]').forEach(button=>button.onclick=()=>{
      if(button.disabled)return;result(buy(button.dataset.chartBuy,Number(button.dataset.chartPrice)));
    });
    root.querySelectorAll('[data-chart-show]').forEach(button=>button.onclick=()=>{
      const chart=window.nativeMineralCharts.offers(state(),seller()).charts?.find(row=>row.id===button.dataset.chartShow);
      if(chart?.ids.length)show(chart.ids);
    });
  }
  window.nativeMineralChartShop=Object.freeze({markup,bind});
})();
