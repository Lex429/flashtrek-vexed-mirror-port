/* Rolling hull disintegration and reassembly. Presentation never moves ships. */
(() => {
  'use strict';
  const tau=Math.PI*2,duration=.88,departure=.18,arrival=.17,formed=.64;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');let currentAsset=null;
  const clamp=value=>Math.max(0,Math.min(1,value)),smooth=value=>{const p=clamp(value);return p*p*(3-2*p);};
  const glow=document.createElement('canvas');glow.width=glow.height=96;
  const g=glow.getContext('2d'),gradient=g.createRadialGradient(48,48,0,48,48,47);
  gradient.addColorStop(0,'#e0ffff');gradient.addColorStop(.08,'#81efff');gradient.addColorStop(.28,'#3295d377');gradient.addColorStop(.65,'#18658b22');gradient.addColorStop(1,'#13507000');
  g.fillStyle=gradient;g.fillRect(0,0,96,96);
  const mist=document.createElement('canvas');mist.width=mist.height=128;
  const mg=mist.getContext('2d'),pixels=mg.createImageData(128,128),lattice=Float32Array.from({length:289},(_,i)=>{const n=Math.sin(i*31.73+450)*9173.13;return n-Math.floor(n);});
  const cloudNoise=(x,y)=>{const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),at=(x,y)=>lattice[((y%17)*17+x%17+289)%289];return (at(ix,iy)*(1-u)+at(ix+1,iy)*u)*(1-v)+(at(ix,iy+1)*(1-u)+at(ix+1,iy+1)*u)*v;};
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const dx=(x-64)/64,dy=(y-64)/64,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx)+r*3,px=8+Math.cos(a)*r*6,py=8+Math.sin(a)*r*6;
    const value=.68*cloudNoise(px,py)+.32*cloudNoise(x/10,y/10),i=(y*128+x)*4,falloff=Math.max(0,1-r)**1.2;
    pixels.data[i]=27;pixels.data[i+1]=116;pixels.data[i+2]=170;pixels.data[i+3]=Math.min(235,Math.max(0,(value-.20)*falloff*430));
  }
  mg.putImageData(pixels,0,0);
  function prepare(asset){
    if(!asset||!window.nativeShipDefinitions.get(asset.type).capabilities.sporeDrive)return;
    currentAsset=asset;window.nativeSporeDissolve.prepare(asset);
  }
  function age(state){
    const last=state?.sporeDrive?.last;if(!last||last.system!==state.system||state.shipType!==currentAsset?.type||state.hull<=0||state.landed||window.vexedWarp?.active)return Infinity;
    return Math.max(0,window.nativeSimulation.seconds(state)-last.at+(window.nativeSimulation.blocked()?0:window.nativeSimulationFrame.alpha(state)*window.nativeSimulationFrame.fixedStep));
  }
  function appearance(state){
    if(state?.sporeDrive?.phase)return {alpha:0};
    const t=age(state)+(state?.sporeDrive?.last?.mode==='phase-arrival'?arrival:0);
    return t<formed+.10?{alpha:smooth((t-formed)/.10)}:{};
  }
  function camera(state,pose){
    if(state?.sporeDrive?.phase||state?.sporeDrive?.last?.mode==='phase-arrival')return pose;
    const t=age(state),from=state?.sporeDrive?.last?.from;
    // Simulation is already at arrival; briefly retain the departure view.
    return pose&&t<departure&&!reduced.matches?{...pose,x:from.x,y:from.y,sporeDeparture:true}:pose;
  }
  function motion(t,arrivalPhase=false){
    if(reduced.matches)return {angle:0,roll:0};
    if(arrivalPhase){const p=smooth((t-arrival)/(formed-arrival)),left=1-p;return {angle:-Math.PI*.8*left*left,roll:-tau*1.3*left*left};}
    const p=smooth(t/departure);return {angle:Math.PI*.65*p,roll:tau*1.15*p};
  }
  function project(x,y,roll,angle,distance){const depth=(x+y*.10)*Math.sin(roll),scale=1/(1+depth/distance),px=x*Math.cos(roll)*scale,py=y*scale,c=Math.cos(angle),s=Math.sin(angle);return {x:px*c-py*s,y:px*s+py*c};}
  function lightning(ctx,base,t,power,arrivalPhase){
    const phase=reduced.matches?0:t*10*(arrivalPhase?-1:1),reach=base*(1.05+t*.7);
    ctx.beginPath();
    for(let branch=0;branch<7;branch++){
      const a=branch*2.39996+phase*.1,dx=Math.cos(a),dy=Math.sin(a)*.75;
      ctx.moveTo(dx*base*.12,dy*base*.12);
      for(let i=1;i<=12;i++){
        const p=i/12,wrinkle=(Math.sin(i*6.7+branch*4.1+phase)+Math.sin(i*13.3-phase*1.7))*.08*base*Math.sin(p*Math.PI);
        const x=dx*reach*p-dy*wrinkle,y=dy*reach*p+dx*wrinkle;ctx.lineTo(x,y);
        if(i===6){ctx.moveTo(x-dy*base*.2,y+dx*base*.2);ctx.lineTo(x,y);}
      }
    }
    ctx.globalAlpha=power*.12;ctx.strokeStyle='#168bc7';ctx.lineWidth=4;ctx.stroke();
    ctx.globalAlpha=power*.75;ctx.strokeStyle='#8ae7ff';ctx.lineWidth=.75;ctx.stroke();
  }
  function cloud(ctx,asset,dimensions,t,arrivalPhase,alpha){
    const record=window.nativeSporeDissolve.record(asset);if(!record)return;
    const count=reduced.matches?Math.min(42,record.points.length):record.points.length,twist=motion(t,arrivalPhase),distance=Math.hypot(dimensions.width,dimensions.height)*1.45*300/320;
    for(let i=0;i<count;i++){
      const p=record.points[i],birth=.025+p.field*.12;
      let travel,visibility,spin,spread,roll;
      if(arrivalPhase){
        const q=clamp((t-arrival)/(formed-arrival)),merge=1-p.field*.72;
        travel=clamp((merge-q)/Math.max(.18,merge));visibility=clamp(travel*6)*clamp(q*8+.3);spin=-travel*(3.5+p.seed*3);spread=travel*travel;roll=motion(t,true).roll;
      }else{
        travel=clamp((t-birth)/.48);if(t<birth)continue;
        visibility=(1-travel)**1.5;spin=travel*(4+p.seed*4);spread=travel**.8;roll=motion(Math.min(departure,t)).roll;
      }
      if(visibility<.015)continue;
      if(reduced.matches)spin=0;
      const basePoint=project(p.x*dimensions.width,p.y*dimensions.height,roll,twist.angle,distance),a=Math.atan2(basePoint.y,basePoint.x)+spin;
      const reach=dimensions.height*(.35+p.seed*1.2)*spread,r=Math.hypot(basePoint.x,basePoint.y)*(1-spread*.6)+reach;
      const px=Math.cos(a)*r,py=Math.sin(a)*r*.78,tail=(3+10*p.seed)*(spread+.15);
      ctx.globalAlpha=visibility*alpha*(.5+p.seed*.5);ctx.fillStyle=i%5?'#a3f3ff':'#71b4f0';
      const dot=.65+p.seed*1.15;ctx.fillRect(px-dot/2,py-dot/2,dot,dot);
      if(!reduced.matches&&i%2===0){ctx.strokeStyle=i%5?'#49c9ed':'#7799eb';ctx.lineWidth=.5+p.seed*.6;
        ctx.beginPath();ctx.moveTo(px,py);ctx.quadraticCurveTo(px+Math.sin(a)*tail*.6,py-Math.cos(a)*tail*.6,px+Math.sin(a+.4)*tail,py-Math.cos(a+.4)*tail);ctx.stroke();}
      if(i%7===0){const s=4+p.seed*7;ctx.drawImage(glow,px-s/2,py-s/2,s,s);}
    }
  }
  function burst(ctx,point,view,t,asset,dimensions,arrivalPhase){
    const {ship,cx,cy,zoom,w,h}=view,x=cx+(point.x-ship.x)*zoom,y=cy+(point.y-ship.y)*zoom,base=dimensions.height*.85;
    if(x+base*3*zoom<0||x-base*3*zoom>w||y+base*3*zoom<0||y-base*3*zoom>h)return;
    if(arrivalPhase&&t<arrival)return;
    const phase=arrivalPhase?clamp((t-arrival)/(duration-arrival)):clamp(t/.64),fade=arrivalPhase?(1-phase)**1.5:(1-phase)**1.2;
    ctx.save();ctx.translate(x,y);ctx.scale(zoom,zoom);ctx.globalCompositeOperation='lighter';
    const swell=arrivalPhase?Math.sin(Math.PI*clamp((t-arrival)/.53)):Math.sin(Math.PI*clamp(t/.32));
    const halo=base*(1.8+swell*.8);ctx.globalAlpha=fade*(.18+.15*swell);ctx.drawImage(glow,-halo/2,-halo/2,halo,halo);
    ctx.save();ctx.rotate(reduced.matches?0:t*(arrivalPhase?-.65:.8));ctx.globalAlpha=fade*(.55+.25*swell);ctx.drawImage(mist,-base*1.65,-base*1.4,base*3.3,base*2.8);ctx.restore();
    lightning(ctx,base,t,fade*(arrivalPhase?.65:1),arrivalPhase);
    // Thin corkscrews read as a twisting spatial tear, rather than a HUD ring.
    for(let strand=0;strand<(reduced.matches?1:4);strand++){
      ctx.beginPath();
      for(let i=0;i<=30;i++){
        const f=i/30,a=f*tau*1.6+strand*1.57+t*(arrivalPhase?-11:13),r=base*(.12+.65*Math.sin(f*Math.PI))*(arrivalPhase?1-phase*.5:.5+phase);
        const px=Math.cos(a)*r,py=(f-.5)*base*2+Math.sin(a)*r*.28;
        if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);
      }
      ctx.globalAlpha=fade*.21;ctx.strokeStyle=strand%2?'#2877b1':'#65d7ee';ctx.lineWidth=.8;ctx.stroke();
    }
    ctx.rotate(point.heading+Math.PI/2);cloud(ctx,asset,dimensions,t,arrivalPhase,fade);ctx.restore();
    const pose=motion(t,arrivalPhase),progress=arrivalPhase?1-smooth((t-arrival)/(formed-arrival)):smooth((t-.035)/(departure-.035));
    const hullAlpha=arrivalPhase?1-smooth((t-formed)/.10):1;
    if((arrivalPhase?t<formed+.10:t<departure)&&hullAlpha>0)window.nativeSporeDissolve.draw(ctx,asset,{x,y,width:dimensions.width*zoom,height:dimensions.height*zoom,angle:point.heading+Math.PI/2+pose.angle,roll:pose.roll,progress,alpha:hullAlpha});
  }
  function paint(ctx,state,view){
    const t=age(state);if(!state||state.hull<=0||!currentAsset||!state.sporeDrive?.last)return;
    const last=state.sporeDrive.last,dimensions=window.nativeShipDefinitions.dimensions(state),asset=currentAsset;
    if(state.sporeDrive.phase){
      if(t<duration)burst(ctx,last.from,view,t,asset,dimensions,false);
      const p=view.player||window.nativeShipDefinitions.describe(state),x=view.cx+(p.x-view.ship.x)*view.zoom,y=view.cy+(p.y-view.ship.y)*view.zoom;
      ctx.save();ctx.globalCompositeOperation='screen';
      window.nativeSporeDissolve.draw(ctx,asset,{x,y,width:dimensions.width*view.zoom,height:dimensions.height*view.zoom,angle:p.heading+Math.PI/2,alpha:.26});
      ctx.globalAlpha=.10;const r=dimensions.height*view.zoom*1.6;ctx.drawImage(glow,x-r/2,y-r/2,r,r);ctx.restore();return;
    }
    if(t>=duration)return;
    if(last.mode==='phase-arrival'){
      const p=view.player||window.nativeShipDefinitions.describe(state);burst(ctx,p,view,t+arrival,asset,dimensions,true);return;
    }
    burst(ctx,last.from,view,t,asset,dimensions,false);
    const moving=view.player||window.nativeShipDefinitions.describe(state);
    burst(ctx,{x:moving.x,y:moving.y,heading:moving.heading},view,t,asset,dimensions,true);
  }
  window.nativeSporeJumpView=Object.freeze({prepare,appearance,camera,paint,age,duration,departure,formed});
})();
