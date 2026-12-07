/* Floating map category rail. World queries and saved observations belong to asteroid-survey. */
(() => {
  'use strict';
  const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const number=value=>Math.round(value).toLocaleString();
  const colors=window.nativeMapMarkers.colors.minerals;
  const rockGlyph=id=>window.nativeMapMarkers.svgAsteroid(id);
  function create({root,viewport,redraw,onSelect,getSelection,isMarked}){
    const body=document.createElement('div');body.className='map-body';viewport.before(body);
    const panel=document.createElement('aside');panel.className='map-asteroids';panel.setAttribute('aria-label','Map categories and asteroid scanner');
    panel.innerHTML=`<nav class="map-layer-rail" aria-label="Map categories"><button type="button" class="map-category-toggle map-asteroid-toggle" aria-label="Asteroids" aria-expanded="false" aria-controls="map-asteroid-content" title="Asteroids"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 4 8-1 6 6-2 9-8 3-6-7Z"/><path d="m7 8 4-1 3 3-1 4-4 1-2-3m10-8 3-1 2 3-1 3"/></svg></button></nav>
      <section id="map-asteroid-content" class="map-layer-panel" aria-label="Asteroid filters" hidden><header class="map-layer-panel-head"><h3>Asteroids</h3><button type="button" data-survey-close aria-label="Close asteroid filters">×</button></header><div class="map-layer-panel-body">
      <div class="map-survey-scan"><button type="button" data-survey-scan>Scan nearby <span aria-hidden="true">⌁</span></button><p class="map-survey-range"></p></div>
      <fieldset class="map-mineral-filters"><legend>Minerals</legend><div data-survey-filters></div></fieldset>
      <p class="map-survey-knowledge">Mine a first sample to identify a mineral.</p>
      <p class="map-survey-status" role="status" aria-live="polite">Scan to locate nearby asteroids.</p>
      </div></section>`;
    body.append(viewport,panel);
    let expanded=false,data=null,filters=null;
    let filtersSignature='',message='',lastTarget=null;
    const selected=()=>getSelection?.()??null;
    const content=panel.querySelector('#map-asteroid-content'),toggleButton=panel.querySelector('.map-asteroid-toggle');
    const call=(action,value)=>window.nativeNavigation.call(action,value);
    const matching=()=>data?.contacts.filter(row=>!row.depleted&&(!filters||filters.has(row.type)))||[];
    function toggle(value=!expanded,focus=false){
      if(value)root.dispatchEvent(new CustomEvent('map-layer-focus',{detail:{category:'asteroids'}}));
      expanded=value;root.dataset.asteroids=expanded?'open':'closed';content.hidden=!expanded;
      toggleButton.setAttribute('aria-expanded',String(expanded));
      toggleButton.setAttribute('aria-pressed',String(expanded));
      if(focus)(expanded?panel.querySelector('[data-survey-scan]'):toggleButton).focus({preventScroll:true});
      redraw();
    }
    // Set initial geometry without invoking the map's not-yet-initialized draw loop.
    root.dataset.asteroids=expanded?'open':'closed';content.hidden=!expanded;
    toggleButton.setAttribute('aria-expanded',String(expanded));
    toggleButton.setAttribute('aria-pressed',String(expanded));
    function refresh(){
      const next=call('asteroid-state');if(!next?.ok)return;
      data=next;
      const counts={all:0,unknown:0};for(const row of data.contacts)if(!row.depleted){counts.all++;counts[row.type]=(counts[row.type]||0)+1;}
      const options=[{type:'all',name:'All minerals'},{type:'unknown',name:'Unknown'},...data.minerals];
      const signature=JSON.stringify([options,counts,filters&&[...filters]]);
      if(signature!==filtersSignature){
        const focused=document.activeElement?.dataset.oreFilter;filtersSignature=signature;
        panel.querySelector('[data-survey-filters]').innerHTML=options.map(({type,name})=>`<label class="map-mineral-filter" style="--mineral-color:${colors[type]||'#91d4c8'}"><input type="checkbox" data-ore-filter="${type}" ${type==='all'?!filters?'checked':'':!filters||filters.has(type)?'checked':''}><span class="map-mineral-check" aria-hidden="true"></span><span>${escape(name)}</span><small>${counts[type]||0}</small></label>`).join('');
        if(focused)panel.querySelector(`[data-ore-filter="${focused}"]`)?.focus({preventScroll:true});
      }
      panel.querySelector('.map-survey-range').textContent=`${number(data.range)} units · around your ship`;
      panel.querySelector('.map-survey-knowledge').hidden=data.minerals.length===Object.keys(colors).length-1;
      panel.querySelector('.map-survey-knowledge').textContent=data.contacts.some(row=>row.chart)?'Charts label mapped deposits. Mine a sample to detect more.':'Mine a first sample to identify a mineral.';
      const rows=matching();
      const currentRows=rows.filter(row=>row.inRange);
      panel.querySelector('.map-survey-status').textContent=message||(!data.scanned&&!rows.length?'Scan nearby or buy a star map to locate asteroids.':!rows.length?'No matching contacts shown.':`${currentRows.length} in range${rows.length>currentRows.length?` · ${rows.length-currentRows.length} saved contacts`:''}. Select a map icon.`);
      lastTarget=data.target;
    }
    function select(id){
      const row=data?.contacts.find(row=>row.id===Number(id));if(!row)return;
      root.dispatchEvent(new CustomEvent('map-layer-focus',{detail:{category:'asteroids'}}));
      message='';onSelect(row);redraw();
    }
    toggleButton.addEventListener('click',()=>toggle());
    panel.addEventListener('change',event=>{
      const input=event.target.closest('[data-ore-filter]');if(!input)return;
      if(input.dataset.oreFilter==='all')filters=input.checked?null:new Set();
      else{
        if(!filters)filters=new Set(['unknown',...data.minerals.map(row=>row.type)]);
        if(input.checked)filters.add(input.dataset.oreFilter);else filters.delete(input.dataset.oreFilter);
      }
      message='';refresh();redraw();
    });
    panel.addEventListener('click',event=>{
      if(event.target.closest('[data-survey-close]')){toggle(false,true);return;}
      if(event.target.closest('[data-survey-scan]')){
        const result=call('asteroid-scan');message=result?.ok?'':result?.error||'Unable to scan here.';
        refresh();
        if(result?.ok){const scan=panel.querySelector('[data-survey-scan]');scan.classList.remove('survey-complete');void scan.offsetWidth;scan.classList.add('survey-complete');}
        redraw();return;
      }
    });
    function draw({project,camera,view,width,height}){
      if(!data?.ok)return '';
      const units=window.nativeManualFlight.unitsPerChartPoint||1000;
      const earth=window.nativeManualFlight.chartPosition(1),chart=row=>({x:earth.x+row.x/units,y:earth.y+row.y/units});
      const origin=project(chart(data.origin)),rx=data.range/units*view.scaleX,ry=data.range/units*view.scaleY;
      let markup=expanded&&camera.span<85?`<ellipse class="map-survey-radius" cx="${origin.x}" cy="${origin.y}" rx="${rx}" ry="${ry}"/>`:'';
      const rows=matching();
      if(camera.span>35){
        const groups=new Map();for(const row of rows){const key=row.system+(camera.span>95?'':':'+row.region),group=groups.get(key)||{x:0,y:0,count:0,first:row.id,selected:false,region:camera.span>95?'Scanned asteroid fields':row.region};group.x+=row.x;group.y+=row.y;group.count++;group.selected||=row.id===selected();groups.set(key,group);}
        for(const group of groups.values()){const p=project(chart({x:group.x/group.count,y:group.y/group.count}));if(p.x<0||p.x>width||p.y<0||p.y>height)continue;
          markup+=`<g class="map-survey-cluster${group.selected?' selected':''}" data-asteroid="${group.first}" role="button" tabindex="0" aria-pressed="${group.selected}" aria-label="${escape(group.region)} · ${group.count} charted asteroids · Select nearest contact" transform="translate(${p.x},${p.y})" style="--mineral-color:#a8c9bc"><path class="map-survey-cluster-leader" d="M 0 0 L 26 -24"/><rect class="map-survey-cluster-badge" x="1" y="-36" width="50" height="24" rx="10"/><g transform="translate(13,-24) scale(.72)">${rockGlyph(group.first)}</g><text text-anchor="middle" x="35" y="-20">${group.count}</text><title>${escape(group.region)} · ${group.count} charted asteroids. Zoom in to select individual rocks.</title></g>`;}
      }else for(const row of rows){
        const p=project(chart(row));if(p.x<-20||p.x>width+20||p.y<-20||p.y>height+20)continue;
        const active=row.id===selected(),tracked=row.id===data.target,marked=isMarked?.(row.id);
        markup+=`<g class="map-survey-rock${active?' selected':''}${tracked?' tracked':''}" data-asteroid="${row.id}" role="button" tabindex="0" aria-label="${escape(row.name)} · ${number(row.distance)} units · ${escape(row.status)}" aria-pressed="${active}" style="--mineral-color:${colors[row.type]}" transform="translate(${p.x},${p.y})"><circle class="map-survey-hit" r="15"/>${rockGlyph(row.id)}${active||tracked?'<circle class="map-survey-selected" r="12"/>':''}${marked?'<path class="map-saved-marker" d="M 7 -13 v -8 h 8 v 5 h -8"/>':''}${active?`<text class="map-label" x="18" y="-12">${escape(row.name)}</text>`:''}</g>`;
      }
      if(data.target!==null){const target=rows.find(row=>row.id===data.target);if(target){const p=project(chart(target));markup+=`<path class="map-survey-route" d="M ${origin.x} ${origin.y} L ${p.x} ${p.y}"/>`;}}
      return markup;
    }
    function controller(input){
      if(!expanded||!panel.contains(document.activeElement))return false;
      if(input.pressed.includes(1)){toggle(false,true);return true;}
      const targets=[...panel.querySelectorAll('button:not(:disabled),input')].filter(node=>node.getClientRects().length);
      if(input.direction){const direction=['up','left'].includes(input.direction)?-1:1,index=targets.indexOf(document.activeElement);targets[(index+direction+targets.length)%targets.length]?.focus({preventScroll:true});}
      if(input.pressed.includes(0))document.activeElement?.click();return true;
    }
    root.addEventListener('map-layer-focus',event=>{if(event.detail?.category==='asteroids')return;toggle(false);});
    function reveal(ids){if(filters)for(const row of data?.contacts||[])if(ids.includes(row.id))filters.add(row.type);toggle(true);refresh();}
    return {refresh,draw,select,toggle,reveal,controller,get:id=>data?.contacts.find(row=>row.id===Number(id)),get target(){return lastTarget;},inspect:()=>({expanded,selected:selected(),filters:filters?[...filters]:null,count:matching().length,target:data?.target??null})};
  }
  window.nativeMapAsteroids=Object.freeze({create});
})();
