/* Stations share the compact map category rail; browsing never moves its camera. */
(() => {
  'use strict';
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const number=value=>Math.round(value).toLocaleString();
  const colors={shipyard:'#dfc789',construction:'#9dbfff',station:'#9bd9ce'};
  // Small chart silhouettes follow the existing 280 / 278 / 274 facility artwork.
  const shapes={
    shipyard:`<path class="map-station-frame" d="M -6 -6 -11 -11 M 6 -6 11 -11 M -6 6 -11 11 M 6 6 11 11 M -4 0 H 4 M 0 -4 V 4"/><path class="map-station-glyph" fill-rule="evenodd" d="M -7 -4 -4 -7 H 4 L 7 -4 V 4 L 4 7 H -4 L -7 4 Z M -5 -3 V 3 L -3 5 H 3 L 5 3 V -3 L 3 -5 H -3 Z"/><circle class="map-station-core" r="2.6"/>`,
    construction:`<path class="map-station-frame" d="M -4 -8 -8 -12 M 4 -8 8 -12 M -5 -5 H -10 M 5 -5 H 10 M -2 0 V 12 H 2 V 0 M -7 4 H 7 M -7 9 H 7"/><path class="map-station-glyph" fill-rule="evenodd" d="M -5 -8 -3 -10 H 3 L 5 -8 V -2 L 3 0 H -3 L -5 -2 Z M -3 -7 V -3 L -2 -2 H 2 L 3 -3 V -7 L 2 -8 H -2 Z"/><path class="map-station-glyph" d="M -8 3 H -4 V 5 H -8 Z M 4 3 H 8 V 5 H 4 Z M -7 8 H -4 V 10 H -7 Z M 4 8 H 7 V 10 H 4 Z"/><circle class="map-station-core" cy="-5" r="1.7"/>`,
    station:`<g transform="rotate(18)"><path class="map-station-frame" d="M -5 0 H 5 M 0 -5 V 5"/><path class="map-station-glyph" d="M -2 -4 -2 -8 0 -11 2 -8 2 -4 Z M 4 -2 8 -2 11 0 8 2 4 2 Z M 2 4 2 8 0 11 -2 8 -2 4 Z M -4 2 -8 2 -11 0 -8 -2 -4 -2 Z"/><circle class="map-station-core" r="2.7"/></g>`
  };
  function create({root,redraw,onSelect,getSelection,isMarked}){
    const container=root.querySelector('.map-asteroids'),rail=container.querySelector('.map-layer-rail');
    const button=document.createElement('button');button.type='button';button.className='map-category-toggle map-station-toggle';
    button.title='Stations';button.setAttribute('aria-label','Stations');button.setAttribute('aria-expanded','false');button.setAttribute('aria-pressed','false');button.setAttribute('aria-controls','map-station-content');
    button.innerHTML='<svg viewBox="-13 -13 26 26" aria-hidden="true"><circle r="3"/><path d="M -2 -4 -2 -8 0 -11 2 -8 2 -4 Z M 4 -2 8 -2 11 0 8 2 4 2 Z M 2 4 2 8 0 11 -2 8 -2 4 Z M -4 2 -8 2 -11 0 -8 -2 -4 -2 Z"/></svg>';
    rail.append(button);
    const menu=document.createElement('section');menu.id='map-station-content';menu.className='map-layer-panel';menu.hidden=true;menu.setAttribute('aria-label','Station filters');
    menu.innerHTML=`<header class="map-layer-panel-head"><h3>Stations</h3><button type="button" data-station-close aria-label="Close station filters">×</button></header><div class="map-layer-panel-body"><fieldset class="map-mineral-filters map-station-filters"><legend>Show on map</legend><div data-station-filters></div></fieldset><p class="map-survey-status map-station-status" role="status" aria-live="polite"></p></div>`;
    container.append(menu);
    let expanded=false,enabled=false,data=null,filters=null;
    let filtersSignature='';
    const selected=()=>getSelection?.()??null;
    const call=(action,value)=>window.nativeNavigation.call(action,value);
    const matching=()=>data?.stations.filter(row=>!filters||filters.has(row.type))||[];
    const focusLayer=()=>root.dispatchEvent(new CustomEvent('map-layer-focus',{detail:{category:'stations'}}));
    function toggle(value=!expanded,focus=false){
      expanded=value;menu.hidden=!expanded;root.dataset.stations=expanded?'open':'closed';button.setAttribute('aria-expanded',String(expanded));button.setAttribute('aria-pressed',String(expanded));
      if(expanded){enabled=true;focusLayer();refresh();}
      if(focus)(expanded?menu.querySelector('[data-station-filter]'):button)?.focus({preventScroll:true});
      redraw();
    }
    function refresh(){
      if(!enabled)return;
      const result=call('station-state');if(!result?.ok)return;data=result;
      const counts={all:data.stations.length};for(const row of data.stations)counts[row.type]=(counts[row.type]||0)+1;
      const options=[{id:'all',name:'All stations'},...data.types],signature=JSON.stringify([counts,filters&&[...filters]]);
      if(signature!==filtersSignature){
        const focused=document.activeElement?.dataset.stationFilter;filtersSignature=signature;
        menu.querySelector('[data-station-filters]').innerHTML=options.map(({id,name})=>`<label class="map-mineral-filter" style="--mineral-color:${colors[id]||'#b6ded4'}"><input type="checkbox" data-station-filter="${id}" ${id==='all'?!filters?'checked':'':!filters||filters.has(id)?'checked':''}><span class="map-mineral-check" aria-hidden="true"></span><span>${escape(name)}</span><small>${counts[id]||0}</small></label>`).join('');
        if(focused)menu.querySelector(`[data-station-filter="${focused}"]`)?.focus({preventScroll:true});
      }
      const rows=matching();
      menu.querySelector('.map-station-status').textContent=rows.length?'Select a station icon to cruise or warp there.':'No stations shown. Enable a type above.';
    }
    function select(id){
      const row=data?.stations.find(row=>row.id===id);if(!row)return;
      focusLayer();onSelect(row);redraw();
    }
    button.addEventListener('click',()=>toggle());
    menu.addEventListener('change',event=>{
      const input=event.target.closest('[data-station-filter]');
      if(input){const id=input.dataset.stationFilter;if(id==='all')filters=input.checked?null:new Set();else{if(!filters)filters=new Set(data.types.map(row=>row.id));if(input.checked)filters.add(id);else filters.delete(id);}}
      refresh();redraw();
    });
    menu.addEventListener('click',event=>{
      if(event.target.closest('[data-station-close]')){toggle(false,true);return;}
    });
    root.addEventListener('map-layer-focus',event=>{if(event.detail?.category==='stations')return;toggle(false);});
    function draw({project,camera,width,height,ship}){
      if(!enabled||!data)return '';
      const units=window.nativeManualFlight.unitsPerChartPoint,earth=window.nativeManualFlight.chartPosition(1),chart=row=>({x:earth.x+row.x/units,y:earth.y+row.y/units}),rows=matching();let markup='';
      const groups=new Map();for(const row of rows){const group=groups.get(row.system)||[];group.push(row);groups.set(row.system,group);}
      for(const row of rows){
        const point=project(chart(row)),p={...point};
        if(camera.span>95){const group=groups.get(row.system);p.x+=-26+(group.indexOf(row)-(group.length-1)/2)*34;p.y-=24;}
        if(p.x<-18||p.x>width+18||p.y<-18||p.y>height+18)continue;
        const active=row.id===selected(),tracked=row.id===data.target,marked=isMarked?.(row.id);
        if(camera.span>95)markup+=`<path class="map-station-leader" d="M ${point.x} ${point.y} L ${p.x} ${p.y}"/>`;
        markup+=`<g class="map-station-node${active?' selected':''}${tracked?' tracked':''}" data-station="${escape(row.id)}" role="button" tabindex="0" aria-label="${escape(row.name)} · ${escape(row.services)} · ${number(row.distance)} units" aria-pressed="${active}" transform="translate(${p.x},${p.y})" style="--station-color:${colors[row.type]}"><circle class="map-station-hit" r="16"/><g class="map-station-silhouette" data-marker-shape="${row.type}" aria-hidden="true">${shapes[row.type]||shapes.station}</g>${active||tracked?'<circle class="map-station-selected" r="15"/>':''}${marked?'<path class="map-saved-marker" d="M 8 -14 v -8 h 8 v 5 h -8"/>':''}${active?`<text class="map-label" x="21" y="-12">${escape(row.name)}</text>`:''}</g>`;
      }
      const tracked=rows.find(row=>row.id===data.target);if(tracked&&ship){const start=project(ship),end=project(chart(tracked));markup+=`<path class="map-station-route" d="M ${start.x} ${start.y} L ${end.x} ${end.y}"/>`;}
      return markup;
    }
    function controller(input){
      if(!expanded||!container.contains(document.activeElement))return false;
      if(input.pressed.includes(1)){toggle(false,true);return true;}
      const controls=[...rail.querySelectorAll('button'),...menu.querySelectorAll('button:not(:disabled),input')].filter(node=>node.getClientRects().length);
      if(input.direction){const direction=['up','left'].includes(input.direction)?-1:1,index=controls.indexOf(document.activeElement);controls[(index+direction+controls.length)%controls.length]?.focus({preventScroll:true});}
      if(input.pressed.includes(0))document.activeElement?.click();return true;
    }
    return {refresh,toggle,select,draw,controller,get:id=>data?.stations.find(row=>row.id===id),ownsBody:(system,id)=>enabled&&!!data?.stations.some(row=>row.body&&row.system===system&&row.bodyId===id),get target(){return data?.target;},inspect:()=>({expanded,enabled,selected:selected(),filters:filters?[...filters]:null,count:matching().length,target:data?.target??null})};
  }
  window.nativeMapStations=Object.freeze({create});
})();
