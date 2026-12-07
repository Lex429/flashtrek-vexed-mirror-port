/* A single collectible toggle in the existing compact category rail. */
(() => {
  'use strict';
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  function create({root,redraw,onSelect,getSelection,isMarked}){
    const container=root.querySelector('.map-asteroids'),rail=container.querySelector('.map-layer-rail');
    const button=document.createElement('button');button.type='button';button.className='map-category-toggle map-collectible-toggle';
    button.title='Collectibles';button.setAttribute('aria-label','Collectibles');button.setAttribute('aria-expanded','false');button.setAttribute('aria-pressed','false');button.setAttribute('aria-controls','map-collectible-content');
    button.innerHTML='<svg viewBox="-13 -13 26 26" aria-hidden="true"><path d="M 0 -10 3 -3 10 0 3 3 0 10 -3 3 -10 0 -3 -3 Z M 8 -11 V -5 M 5 -8 H 11"/></svg>';rail.append(button);
    const menu=document.createElement('section');menu.id='map-collectible-content';menu.className='map-layer-panel';menu.hidden=true;menu.setAttribute('aria-label','Collectible filters');
    menu.innerHTML='<header class="map-layer-panel-head"><h3>Collectibles</h3><button type="button" data-collectible-close aria-label="Close collectible filters">×</button></header><div class="map-layer-panel-body"><fieldset class="map-mineral-filters"><legend>Show on map</legend><label class="map-mineral-filter" style="--mineral-color:'+window.nativeMapMarkers.colors.collectible+'"><input type="checkbox" data-collectible-filter checked><span class="map-mineral-check" aria-hidden="true"></span><span>Collectibles</span><small data-collectible-count></small></label></fieldset><p class="map-survey-knowledge" data-collectible-progress></p><p class="map-survey-status" role="status" aria-live="polite"></p></div>';container.append(menu);
    let expanded=false,enabled=false,shown=true,data=null,lastSelection=null;
    const selected=()=>getSelection?.()??null;
    function toggle(value=!expanded,focus=false){
      expanded=value;menu.hidden=!expanded;button.setAttribute('aria-expanded',String(expanded));button.setAttribute('aria-pressed',String(expanded));
      if(expanded){enabled=true;root.dispatchEvent(new CustomEvent('map-layer-focus',{detail:{category:'collectibles'}}));refresh();}
      if(focus)(expanded?menu.querySelector('input'):button).focus({preventScroll:true});redraw();
    }
    function refresh(){
      const id=selected();if(id&&id!==lastSelection){enabled=true;shown=true;}lastSelection=id;
      if(!enabled&&!expanded)return;
      const result=window.nativeNavigation.call('collectible-state');if(!result?.ok)return;data=result;
      menu.querySelector('input').checked=shown;menu.querySelector('[data-collectible-count]').textContent=data.contacts.length;
      menu.querySelector('[data-collectible-progress]').textContent=`${data.found} / ${data.total} recovered · ${data.total-data.unlocked} clues locked`;
      menu.querySelector('.map-survey-status').textContent=!shown?'Collectible markers hidden.':data.contacts.length?'Zoom out to find leads. Select an icon to follow it on the radar.':'Collection complete. All artifacts recovered.';
    }
    function select(id){const row=data?.contacts.find(row=>row.id===id);if(row)onSelect(row);}
    button.addEventListener('click',()=>toggle());
    menu.querySelector('input').addEventListener('change',event=>{shown=event.target.checked;refresh();redraw();});
    menu.querySelector('[data-collectible-close]').addEventListener('click',()=>toggle(false,true));
    root.addEventListener('map-layer-focus',event=>{if(event.detail?.category!=='collectibles')toggle(false);});
    function draw({project,camera,width,height}){
      if(!enabled||!shown||!data)return '';
      const earth=window.nativeManualFlight.chartPosition(1),units=window.nativeManualFlight.unitsPerChartPoint;let markup='';
      for(const row of data.contacts){
        const point=project({x:earth.x+row.x/units,y:earth.y+row.y/units}),p={...point};
        if(camera.span>95){p.x+=25;p.y+=23;}
        if(p.x<-18||p.x>width+18||p.y<-18||p.y>height+18)continue;
        const active=row.id===selected();
        if(camera.span>95)markup+=`<path class="map-collectible-leader" d="M ${point.x} ${point.y} L ${p.x} ${p.y}"/>`;
        markup+=`<g class="map-collectible-node${active?' selected':''}" data-collectible="${escape(row.id)}" role="button" tabindex="0" aria-label="${escape(row.name)} · ${escape(row.systemName)} · ${escape(row.landmark)}" aria-pressed="${active}" transform="translate(${p.x},${p.y})"><title>${escape(row.clue)}</title><circle class="map-collectible-hit" r="17"/>${window.nativeMapMarkers.svgCollectible()}${active?'<circle class="map-collectible-selected" r="15"/>':''}${isMarked?.(row.id)?'<path class="map-saved-marker" d="M 8 -14 v -8 h 8 v 5 h -8"/>':''}${active?`<text class="map-label" x="20" y="-12">${escape(row.name)}</text>`:''}</g>`;
      }
      return markup;
    }
    function controller(input){
      if(!expanded||!container.contains(document.activeElement))return false;
      if(input.pressed.includes(1)){toggle(false,true);return true;}
      const controls=[...rail.querySelectorAll('button'),...menu.querySelectorAll('button,input')].filter(node=>node.getClientRects().length);
      if(input.direction){const direction=['up','left'].includes(input.direction)?-1:1,index=controls.indexOf(document.activeElement);controls[(index+direction+controls.length)%controls.length]?.focus({preventScroll:true});}
      if(input.pressed.includes(0))document.activeElement?.click();return true;
    }
    return {refresh,toggle,select,draw,controller,get:id=>data?.contacts.find(row=>row.id===id),inspect:()=>({expanded,enabled,shown,selected:selected(),count:shown?data?.contacts.length||0:0})};
  }
  window.nativeMapCollectibles=Object.freeze({create});
})();
