/* Storage-container markers. The host owns transport actions and simulation time. */
(() => {
  'use strict';
  const stage=document.querySelector('.stage'),markers=document.createElement('div'),effects=document.createElement('div'),action=document.createElement('button');
  markers.id='cargo-container-markers';markers.hidden=true;markers.setAttribute('aria-label','Floating storage containers');
  effects.id='cargo-container-effects';effects.setAttribute('aria-hidden','true');action.id='cargo-transport-action';action.type='button';action.hidden=true;stage.append(markers,effects,action);
  const buttons=new Map(),transports=new WeakMap(),reduced=matchMedia('(prefers-reduced-motion: reduce)');let bridge=null,currentState=null;
  const size=256,clock=state=>window.nativeSimulation.now(state);
  const fmt=n=>Number(n).toLocaleString(undefined,{maximumFractionDigits:3});
  function pending(state){let rows=transports.get(state);if(!rows)transports.set(state,rows=new Map());return rows;}
  function begin(state,item,materialize,image=null,button=null){
    if(!state||!item||reduced.matches)return;
    const rows=pending(state);rows.get(item.id)?.canvas?.remove();
    rows.set(item.id,{id:item.id,gx:item.gx,gy:item.gy,heading:item.roll,src:item.art,image,materialize,born:clock(state),delay:materialize?0:650,
      index:Number(item.id.split(':').at(-1))||0,offsetY:button?image.offsetTop+image.offsetHeight/2-button.offsetHeight/2:null});
    if(button){button.hidden=true;button.disabled=true;}
    while(rows.size>12){const id=rows.keys().next().value;rows.get(id).canvas?.remove();rows.delete(id);}
  }
  function paintTransports(state,rows,{cx,cy,cameraX,cameraY,w,h,scale}){
    const origin=window.nativeManualFlight.anchor(state.system);if(!origin)return;
    for(const row of rows.values()){
      const x=(cx+row.gx-origin.x-cameraX)*scale,y=(cy+row.gy-origin.y-cameraY)*scale+(row.offsetY??0);
      if(x< -size/2||x>w*scale+size/2||y< -size/2||y>h*scale+size/2){if(row.canvas)row.canvas.hidden=true;continue;}
      if(!row.image){row.image=new Image();row.image.src=row.src;}
      if(!row.image.complete||!row.image.naturalWidth)continue;
      if(!row.canvas){row.canvas=document.createElement('canvas');row.canvas.className='cargo-container-transport';row.canvas.dataset.cargoTransport=row.id;row.canvas.dataset.transportDirection=row.materialize?'out':'in';}
      const canvas=row.canvas,density=Math.min(2,devicePixelRatio||1),pixels=Math.round(size*density);
      if(canvas.width!==pixels||canvas.height!==pixels){canvas.width=canvas.height=pixels;}
      if(canvas.parentNode!==effects)effects.append(canvas);
      canvas.hidden=false;canvas.style.left=x+'px';canvas.style.top=y+'px';
      const ctx=canvas.getContext('2d');ctx.setTransform(density,0,0,density,0,0);ctx.clearRect(0,0,size,size);
      // Use the ore's actual alpha-sampled shimmer, timing and dematerialization.
      window.nativeAsteroidCombat.drawTransport(ctx,{...row,art:row.image,size:60,position:{x:0,y:0}},
        {ship:{x:0,y:0},cx:size/2,cy:size/2,now:clock(state),zoom:1,w:size,h:size});
      canvas.dataset.progress=String(Math.max(0,Math.min(1,(clock(state)-row.born-row.delay)/1350)));
    }
  }
  function hide(){markers.hidden=true;effects.hidden=true;action.hidden=true;}
  action.onclick=event=>{event.stopPropagation();const id=bridge?.target?.();if(id)recover(id);};
  action.onkeydown=event=>{if(event.code==='Space')event.preventDefault();};
  function recover(id){
    const state=bridge?.getState(),item=state&&window.nativeCargoContainers.available(state).find(row=>row.id===id);
    const waiting=state&&pending(state).has(id);
    const result=waiting?{ok:false,error:'Wait for the container transport to finish.'}:bridge?.recover(id)||{ok:false,error:'Cargo transport unavailable.'};
    if(result.ok){const button=buttons.get(id);begin(state,item,false,button?.querySelector('img')||null,button||null);}
    else bridge?.notice(result.error);
    return result;
  }
  function frame(state,{cx,cy,cameraX,cameraY,w,h,scale,safeBottom=0,visible=false,paused=false}){
    if(!state){hide();return;}
    if(currentState!==state){currentState=state;markers.replaceChildren();effects.replaceChildren();buttons.clear();}
    const rows=pending(state);
    for(const [id,row] of rows)if(reduced.matches||clock(state)-row.born>=row.delay+1350){row.canvas?.remove();rows.delete(id);}
    markers.hidden=!visible;effects.hidden=!visible;action.hidden=true;if(!visible)return;
    markers.dataset.paused=String(paused);const shown=new Set(),position=window.nativeManualFlight.position(state),selectedId=bridge?.target?.(),previewKey=bridge?.preview?.();
    for(const item of window.nativeCargoContainers.available(state)){
      const x=cx+item.x-cameraX,y=cy+item.y-cameraY;
      if(x<42/scale||x>w-42/scale||y<70/scale||y>h-safeBottom-58/scale)continue;
      shown.add(item.id);let button=buttons.get(item.id);
      if(!button){
        button=document.createElement('button');button.type='button';button.className='cargo-container-marker';button.dataset.cargoContainer=item.id;
        const image=document.createElement('img');image.src=item.art;image.alt='';image.draggable=false;
        button.append(image);
        button.onclick=event=>{event.stopPropagation();const result=bridge?.select?.(item.id);if(result?.ok&&event.detail===2)recover(item.id);};
        button.onpointerdown=event=>event.stopPropagation();markers.append(button);buttons.set(item.id,button);
      }
      const distance=Math.hypot(item.gx-position.x,item.gy-position.y),within=distance<=window.nativeCargoContainers.range;
      const selected=selectedId===item.id;button.dataset.targeted=String(selected);button.dataset.preview=String(previewKey==='cargo-container:'+item.id);
      const label=`${item.name} × ${fmt(item.amount)}`;
      button.setAttribute('aria-current',String(selected));
      button.setAttribute('aria-label',selected?`Selected container: ${label}. Ctrl teleports aboard; Space fires weapons.`:'Unidentified object. Select to identify.');button.dataset.inRange=String(within);
      button.title=selected?`${label} · ${Math.ceil(distance)} units away · Ctrl to teleport · Space to fire`:'Unidentified object · Shift or click to select';
      button.style.left=x*scale+'px';button.style.top=y*scale+'px';button.style.setProperty('--cargo-roll',(reduced.matches?0:item.roll)+'rad');
      const transport=rows.get(item.id);
      if(transport){
        if(transport.materialize){transport.gx=item.gx;transport.gy=item.gy;transport.heading=item.roll;}
        if(transport.offsetY===null){button.hidden=false;const image=button.querySelector('img');transport.offsetY=image.offsetTop+image.offsetHeight/2-button.offsetHeight/2;}
      }
      button.hidden=!!transport;button.disabled=!!transport;
      if(selected&&!transport){
        const radius=Math.max(32,Math.hypot(30,30)*.41);
        action.textContent=within?'TELEPORT [CTRL]':'MOVE CLOSER';action.disabled=!within;
        action.title=`${label} · Transporter range ${window.nativeCargoContainers.range} units`;
        action.setAttribute('aria-label',`Teleport ${label} aboard`);
        action.style.left=Math.max(8,Math.min(w*scale-136,x*scale-64))+'px';
        action.style.top=Math.min((h-safeBottom)*scale-36,(y+radius+28)*scale)+'px';action.hidden=false;
      }
    }
    for(const [id,button] of buttons)if(!shown.has(id)){button.remove();buttons.delete(id);}
    paintTransports(state,rows,{cx,cy,cameraX,cameraY,w,h,scale});
  }
  function paint(ctx,state,{ship,cx,cy,zoom=1,visible=false}){
    if(!visible||!state)return;
    const id=bridge?.target?.();if(!id||pending(state).has(id))return;
    const item=window.nativeCargoContainers.available(state).find(item=>item.id===id);if(!item)return;
    window.nativeAsteroidCombat.drawTargetFrame(ctx,{name:`${item.name} × ${fmt(item.amount)}`,kind:'STORAGE CONTAINER',size:30,hull:item.hull/item.maxHull,shield:0},
      cx+(item.x-ship.x)*zoom,cy+(item.y-ship.y)*zoom,zoom,cx);
  }
  window.nativeCargoContainersView=Object.freeze({attach(value){bridge=value;},frame,paint,hide,recover,materialize(state,id){begin(state,window.nativeCargoContainers.available(state).find(row=>row.id===id),true);}});
})();
