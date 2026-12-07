/* Shared cloak presentation. All timing comes from the caller's simulation clock.
   This renderer changes pixels only; callers own shields, visibility and damage. */
(() => {
  'use strict';
  const clamp=v=>Math.max(0,Math.min(1,v)),smooth=v=>{v=clamp(v);return v*v*(3-2*v);},layers=new WeakMap(),rankCache=new Map();
  const profile=owner=>window.CloakSignatures?.forOwner(owner)||null;
  const stress=owner=>window.CloakSignatures?.damageStage(owner)||0;
  const faults=owner=>window.CloakSignatures?.damageSites(owner)||[];
  const selfAppearance=Object.freeze({enhanced:true,visibility:.16}),otherAppearance=Object.freeze({enhanced:true,visibility:.018});
  const appearance=self=>self?selfAppearance:otherAppearance;
  function snapshot(owner,time){
    const target=owner.cloaked?1:0,tr=owner.cloakTransition,signature=profile(owner),damageStage=stress(owner),damagePatches=faults(owner).length;
    if(!tr||tr.to!==target)return {amount:target,active:false,phase:target?'cloaked':'visible',progress:1,signature,damageStage,damagePatches};
    const progress=clamp((time-tr.born)/tr.duration),amount=tr.from+(tr.to-tr.from)*smooth(progress);
    return {amount,active:progress<1,phase:progress<1?(target?'cloaking':'decloaking'):target?'cloaked':'visible',progress,signature,damageStage,damagePatches};
  }
  function set(owner,target,time){
    target=!!target;const from=snapshot(owner,time).amount;owner.cloaked=target;
    const p=profile(owner),base=target?(p?.duration||2600):(p?.decloakDuration||2100);
    const to=target?1:0;owner.cloakTransition=Math.abs(to-from)<.0001?null:{from,to,born:time,duration:Math.max(160,base*(1+stress(owner)*.09)*Math.abs(to-from))};
  }
  function reset(owner,target=false){owner.cloaked=!!target;owner.cloakTransition=null;}
  function buffers(ctx,size){
    let cache=layers.get(ctx);if(!cache){cache=new Map();layers.set(ctx,cache);}if(cache.has(size))return cache.get(size);
    if(cache.size>=8){const oldest=cache.keys().next().value;for(const layer of Object.values(cache.get(oldest)))if(layer?.canvas)layer.canvas.width=layer.canvas.height=1;cache.delete(oldest);}
    const entry={size};for(const key of ['body','visible','background','refraction','field','rim']){const canvas=document.createElement('canvas');canvas.width=canvas.height=size;entry[key]={canvas,ctx:canvas.getContext('2d')};}
    cache.set(size,entry);return entry;
  }
  function clear(layer,size){const g=layer.ctx;g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.filter='none';g.clearRect(0,0,size,size);return g;}
  function ranks(p,l,size){
    const key=`${p.id}:${size}:${l.w.toFixed(1)}:${l.h.toFixed(1)}`;if(rankCache.has(key))return rankCache.get(key);
    if(rankCache.size>=32)rankCache.delete(rankCache.keys().next().value);
    const resolution=128,values=new Float32Array(resolution*resolution),ratio=l.w/l.h;
    const radial=(x,y)=>Math.min(...p.origins.map(([ox,oy])=>Math.hypot((x-ox)*ratio,y-oy)));
    const distance=(x,y)=>{
      if(p.pattern==='spine')return Math.min(...p.origins.map(([ox,oy])=>Math.abs(x-ox)*1.7+Math.abs(y-oy)*.42));
      if(p.pattern==='wings')return Math.min(...p.origins.map(([ox,oy])=>Math.abs(x-ox)*1.6+Math.abs(y-oy)*.55));
      if(p.pattern==='grid'){const cellX=Math.floor(x*9),cellY=Math.floor(y*9),order=((cellX*7+cellY*13+p.id)%11+11)%11;return Math.max(Math.abs(x-.5)*ratio,Math.abs(y-.5))*.9+order*.012;}
      let d=radial(x,y);
      if(p.pattern==='liquid')d+=Math.sin(x*13+p.seed)*Math.sin(y*11-p.seed)*.055;
      if(p.pattern==='organic')d+=Math.sin(x*12+y*5+p.seed)*.045+Math.cos(y*19)*.02;
      if(p.pattern==='fracture')d+=Math.sin(x*37+p.seed)*.045+Math.sin(x*81+y*23)*.025;
      if(p.pattern==='facets')d=Math.floor(d*14)/14+((Math.floor(x*12)+Math.floor(y*12))%2)*.025;
      return d;
    };
    const max=Math.max(.1,...[[0,0],[0,1],[1,0],[1,1]].map(([x,y])=>distance(x,y)));
    for(let y=0;y<resolution;y++)for(let x=0;x<resolution;x++)values[y*resolution+x]=clamp(distance((x/resolution*size-size/2)/l.w+.5,(y/resolution*size-size/2)/l.h+.5)/max);
    const entry={resolution,values};for(const key of ['mask','band']){const canvas=document.createElement('canvas');canvas.width=canvas.height=resolution;const ctx=canvas.getContext('2d'),data=ctx.createImageData(resolution,resolution);for(let i=0;i<data.data.length;i+=4){data.data[i]=data.data[i+1]=data.data[i+2]=255;}entry[key]={canvas,ctx,data};}
    rankCache.set(key,entry);return entry;
  }
  function updateMasks(entry,amount,soft,visibility=.018,enhanced=false,direction=1){
    const front=amount*1.3-.15,mask=entry.mask.data.data,band=entry.band.data.data;
    for(let i=0;i<entry.values.length;i++){
      const distance=entry.values[i]-front;mask[i*4+3]=Math.round(255*(visibility+(1-visibility)*smooth((distance+soft)/(soft*2))));
      const wave=enhanced?Math.max(0,1-Math.abs(distance)/(soft*.9))**2+.28*Math.max(0,1-Math.abs(distance+direction*soft)/(soft*2.8))**2:Math.max(0,1-Math.abs(distance)/(soft*2))**2;
      band[i*4+3]=Math.round(255*Math.min(1,wave));
    }
    entry.mask.ctx.putImageData(entry.mask.data,0,0);entry.band.ctx.putImageData(entry.band.data,0,0);
  }
  function drawFaults(g,body,owner,time,amount,l,half){
    const stage=stress(owner);if(!stage||!amount)return;const p=profile(owner);
    for(const [i,site] of faults(owner).entries()){
      const flicker=Math.max(0,Math.sin(time*.017+(p?.seed||0)+i*2))*Math.max(0,Math.sin(time*.033+i*.7));
      const alpha=amount*(.08+stage*.045)*flicker;if(alpha<.003)continue;
      const x=half+(site.x-.5)*l.w,y=half+(site.y-.5)*l.h,r=Math.max(7,site.r*Math.max(l.w,l.h)*(1+stage*.18));
      g.save();g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.clip();g.globalAlpha=alpha;g.drawImage(body,0,0);g.restore();
    }
  }
  function technologyLines(g,p,l,half,time){
    g.save();g.globalCompositeOperation='source-atop';g.globalAlpha=.62;g.strokeStyle=p.accent;g.lineWidth=.9;
    if(p.pattern==='grid'||p.pattern==='facets'){
      const step=Math.max(8,Math.min(l.w,l.h)/(p.pattern==='grid'?9:7));
      for(let x=half-l.w/2;x<=half+l.w/2;x+=step){g.beginPath();g.moveTo(x,half-l.h/2);g.lineTo(x+(p.pattern==='facets'?l.h*.4:0),half+l.h/2);g.stroke();}
      for(let y=half-l.h/2;y<=half+l.h/2;y+=step){g.beginPath();g.moveTo(half-l.w/2,y);g.lineTo(half+l.w/2,y);g.stroke();}
    }else if(p.pattern==='organic'||p.pattern==='liquid'){
      for(const [i,[x,y]] of p.origins.entries()){const r=(.14+.02*Math.sin(time*.002+i))*Math.max(l.w,l.h);g.beginPath();g.ellipse(half+(x-.5)*l.w,half+(y-.5)*l.h,r*.7,r,Math.sin(time*.001+i)*.2,0,Math.PI*2);g.stroke();}
    }else if(p.pattern==='fracture'){
      for(let i=0;i<6;i++){const x=half+(i/5-.5)*l.w,y=half+Math.sin(i+p.seed)*l.h*.3;g.beginPath();g.moveTo(x,y);g.lineTo(x+5,y-9);g.lineTo(x-3,y-18);g.lineTo(x+6,y-30);g.stroke();}
    }
    g.restore();
  }
  function render(ctx,{owner,time,layout:l,angle=0,paint,enhanced=false,visibility=.018}){
    const state=snapshot(owner,time);if(state.amount<=.00001&&!state.active){paint(ctx);return;}
    const size=Math.ceil(Math.hypot(l.w,l.h)+100),half=size/2,b=buffers(ctx,size),body=clear(b.body,size);
    body.save();body.translate(half,half);body.rotate(-angle);body.translate(-l.x,-l.y);paint(body);body.restore();
    const p=state.signature,color=p?.color||'#94dfff',accent=p?.accent||'#d3e8ff',tempo=p?.tempo||1,distortion=p?.distortion||1;
    const amount=state.amount,front=half-l.h*.66+amount*l.h*1.32,soft=Math.max(12,l.h*.09),fieldStrength=state.active?Math.sin(amount*Math.PI):.18;
    visibility=clamp(visibility);
    const rank=p?ranks(p,l,size):null;if(rank)updateMasks(rank,amount,p.pattern==='grid'?.022:p.pattern==='liquid'||p.pattern==='organic'?.11:.075,visibility,enhanced,owner.cloaked?1:-1);
    const g=clear(b.visible,size);g.drawImage(b.body.canvas,0,0);g.globalCompositeOperation='destination-in';
    if(rank)g.drawImage(rank.mask.canvas,0,0,size,size);else{const mask=g.createLinearGradient(0,front-soft,0,front+soft);mask.addColorStop(0,`rgba(255,255,255,${visibility})`);mask.addColorStop(1,'#fff');g.fillStyle=mask;g.fillRect(0,0,size,size);}g.globalCompositeOperation='source-over';drawFaults(g,b.body.canvas,owner,time,amount,l,half);
    // Sample the scene through the ship's current pose, including camera transforms.
    const bg=clear(b.background,size),inverse=ctx.getTransform().inverse();bg.save();bg.translate(half,half);bg.rotate(-angle);bg.translate(-l.x,-l.y);bg.transform(inverse.a,inverse.b,inverse.c,inverse.d,inverse.e,inverse.f);bg.drawImage(ctx.canvas,0,0);bg.restore();
    const refract=clear(b.refraction,size),amplitude=(state.active?5+7*fieldStrength:2.2)*amount*distortion;
    const refractionStep=enhanced?2:4;
    for(let y=0;y<size;y+=refractionStep){const h=Math.min(refractionStep,size-y);let wave=Math.sin(y*.095-time*.006*tempo+(p?.seed||0))*amplitude+Math.sin(y*.032+time*.004*tempo)*amplitude*.4;if(p?.pattern==='grid')wave=Math.round(wave/3)*3;refract.drawImage(b.background.canvas,0,y,size,h,wave,y,size,h);}
    refract.globalCompositeOperation='destination-in';refract.drawImage(b.body.canvas,0,0);refract.globalCompositeOperation='source-over';
    const field=clear(b.field,size);
    const fieldStep=enhanced?2:3;
    for(let y=0;y<size;y+=fieldStep){const h=Math.min(fieldStep,size-y),wave=Math.sin(time*.014*tempo-y*.17+(p?.seed||0))*fieldStrength*6*distortion;field.drawImage(b.body.canvas,0,y,size,h,wave,y,size,h);}
    field.globalCompositeOperation='source-in';const tint=field.createLinearGradient(half-l.w/2,half-l.h/2,half+l.w/2,half+l.h/2);tint.addColorStop(0,color);tint.addColorStop(.68,color);tint.addColorStop(1,accent);field.fillStyle=tint;field.fillRect(0,0,size,size);if(p)technologyLines(field,p,l,half,time);field.globalCompositeOperation='destination-in';
    if(state.active&&rank)field.drawImage(rank.band.canvas,0,0,size,size);
    else if(state.active){const band=field.createLinearGradient(0,front-soft*2,0,front+soft*2);band.addColorStop(0,'#fff0');band.addColorStop(.4,'#bfe9ff55');band.addColorStop(.5,'#fff');band.addColorStop(.6,'#bfe9ff66');band.addColorStop(1,'#fff0');field.fillStyle=band;field.fillRect(0,0,size,size);}
    else{field.globalAlpha=.045;field.drawImage(b.body.canvas,0,0);field.globalAlpha=1;}
    field.globalCompositeOperation='source-over';
    // The owner's ghost has a restrained hull rim, independent of detection.
    if(enhanced&&visibility>.018){
      const rim=clear(b.rim,size),edge=Math.max(.8,Math.min(1.6,Math.min(l.w,l.h)*.01));
      for(let i=0;i<8;i++){const a=i*Math.PI/4;rim.drawImage(b.body.canvas,Math.cos(a)*edge,Math.sin(a)*edge);}
      rim.globalCompositeOperation='destination-out';rim.drawImage(b.body.canvas,0,0);
      rim.globalCompositeOperation='source-in';rim.fillStyle=accent;rim.fillRect(0,0,size,size);rim.globalCompositeOperation='source-over';
    }
    ctx.save();ctx.translate(l.x,l.y);ctx.rotate(angle);
    ctx.globalAlpha*=amount*(state.active?.8:.58);ctx.drawImage(b.refraction.canvas,-half,-half);ctx.restore();
    ctx.save();ctx.translate(l.x,l.y);ctx.rotate(angle);ctx.drawImage(b.visible.canvas,-half,-half);
    ctx.globalCompositeOperation='screen';ctx.globalAlpha*=state.active?(.45+.5*fieldStrength):.055;ctx.shadowColor=color;ctx.shadowBlur=state.active?12:3;ctx.drawImage(b.field.canvas,-half,-half);ctx.shadowBlur=0;
    if(state.active){
      // A narrow wave catches the hull silhouette as the camouflage passes it.
      ctx.globalAlpha*=.8;ctx.drawImage(b.field.canvas,-half-2*Math.sin(time*.02*tempo),-half);ctx.strokeStyle=accent;ctx.lineWidth=.8;
      if(!rank)for(let i=0;i<12;i++){const phase=(time*.0008+i*.083)%1,x=(i/11-.5)*l.w*.8,y=front-half+(phase-.5)*soft*3;ctx.globalAlpha=Math.sin(phase*Math.PI)*fieldStrength*.45;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+Math.sin(i*2.1+time*.004)*4,y-3);ctx.stroke();}
    }
    ctx.restore();
    if(enhanced){
      ctx.save();ctx.translate(l.x,l.y);ctx.rotate(angle);ctx.globalCompositeOperation='screen';const opacity=ctx.globalAlpha;
      if(visibility>.018){ctx.globalAlpha*=amount*(.16+.02*Math.sin(time*.0018*tempo+(p?.seed||0)));ctx.shadowColor=color;ctx.shadowBlur=3;ctx.drawImage(b.rim.canvas,-half,-half);ctx.shadowBlur=0;}
      // A short power-up glint starts at the hull's actual field emitters.
      const ignition=state.active?Math.sin(Math.PI*clamp(state.progress/.36)):0;
      if(ignition>.001){
        ctx.globalAlpha=opacity*ignition*.5;const radius=Math.max(3,Math.min(10,Math.min(l.w,l.h)*.055));
        for(const [x,y] of p?.origins||[[.5,.68]]){
          const px=(x-.5)*l.w,py=(y-.5)*l.h,glow=ctx.createRadialGradient(px,py,0,px,py,radius);
          glow.addColorStop(0,accent);glow.addColorStop(.24,color);glow.addColorStop(1,'#ffffff00');
          ctx.fillStyle=glow;ctx.fillRect(px-radius,py-radius,radius*2,radius*2);
        }
      }
      ctx.restore();
    }
  }
  window.CinematicCloakRenderer=Object.freeze({set,reset,snapshot,render,appearance});
})();
