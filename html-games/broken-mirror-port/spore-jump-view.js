/* Bounded canvas-only spore-drive presentation. Never moves or damages ships. */
(() => {
  'use strict';
  const tau=Math.PI*2,duration=.58,motes=Array.from({length:76},(_,i)=>({angle:i*2.3999632297,spread:((i*37)%71)/71,speed:((i*19)%67)/67}));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  // Prewarm one tiny glow: no texture allocation/readback on the trigger frame.
  const glow=document.createElement('canvas');glow.width=glow.height=64;
  const g=glow.getContext('2d'),gradient=g.createRadialGradient(32,32,0,32,32,31);
  gradient.addColorStop(0,'#e7ffff');gradient.addColorStop(.12,'#84ffec');gradient.addColorStop(.38,'#47cfdc88');gradient.addColorStop(1,'#5866f000');
  g.fillStyle=gradient;g.fillRect(0,0,64,64);
  function age(state){
    const last=state?.sporeDrive?.last;if(!last||last.system!==state.system)return Infinity;
    return Math.max(0,window.nativeSimulation.seconds(state)-last.at+(window.nativeSimulation.blocked()?0:window.nativeSimulationFrame.alpha(state)*window.nativeSimulationFrame.fixedStep));
  }
  function appearance(state){const t=age(state);return t<.22?{alpha:Math.min(1,(t/.22)**.65)}:{};}
  function burst(ctx,point,{ship,cx,cy,zoom,w,h},t,asset,dimensions,arrival){
    const x=cx+(point.x-ship.x)*zoom,y=cy+(point.y-ship.y)*zoom,base=Math.max(38,dimensions.height*.72)*zoom;
    if(x+base*4<0||x-base*4>w||y+base*4<0||y-base*4>h)return;
    const p=Math.min(1,t/duration),ease=1-(1-p)**3,fade=(1-p)**1.6;
    ctx.save();ctx.translate(x,y);ctx.globalCompositeOperation='lighter';
    ctx.globalAlpha=.40*fade;const size=base*(arrival?2.8:2.1)*(1+ease*.65);
    ctx.drawImage(glow,-size/2,-size/2,size,size);
    if(!reduced.matches){
      ctx.save();ctx.rotate(point.heading+Math.PI/2+(arrival?-1:1)*Math.PI*1.65*(1-p)**3);
      ctx.globalAlpha=fade*(arrival?.34:.55);ctx.scale(.75+.25*ease,.75+.25*ease);
      if(asset?.art)ctx.drawImage(asset.art,-dimensions.width*zoom/2,-dimensions.height*zoom/2,dimensions.width*zoom,dimensions.height*zoom);
      ctx.restore();
    }
    // Counter-rotating saucer rings and expanding, anisotropic spore filaments.
    const spin=reduced.matches?0:ease*4.5;
    for(let ring=0;ring<3;ring++){
      const r=base*(.36+ring*.23)*(arrival?1.35-ease*.55:.55+ease*1.7);
      ctx.save();ctx.rotate(spin*(ring%2?-1:1));ctx.scale(1,.56);
      ctx.globalAlpha=fade*(.65-ring*.12);ctx.strokeStyle=ring===1?'#aa88ff':'#82fff1';ctx.lineWidth=(ring===1?2:1.2)*zoom;
      ctx.beginPath();ctx.arc(0,0,r,ring*.65,ring*.65+tau*.82);ctx.stroke();ctx.restore();
    }
    const count=reduced.matches?18:motes.length;
    for(let i=0;i<count;i++){
      const m=motes[i],a=m.angle+spin*(.3+m.spread*.4),r=base*(.25+m.spread*1.8)*(arrival?1.25-ease*.75:.2+ease*1.5);
      const px=Math.cos(a)*r,py=Math.sin(a)*r*.65,tail=(reduced.matches?2:7+14*m.speed)*(1-p)*zoom;
      ctx.globalAlpha=fade*(.28+.7*m.speed);ctx.strokeStyle=i%3?'#72f3de':'#ba87ff';ctx.lineWidth=(.65+m.speed)*zoom;
      ctx.beginPath();ctx.moveTo(px,py);ctx.quadraticCurveTo(px-Math.cos(a+.6)*tail*.55,py-Math.sin(a+.6)*tail*.55,px-Math.cos(a+1.1)*tail,py-Math.sin(a+1.1)*tail);ctx.stroke();
      if(i%4===0){const s=(4+8*m.speed)*zoom;ctx.drawImage(glow,px-s/2,py-s/2,s,s);}
    }
    ctx.restore();
  }
  function paint(ctx,state,view){
    const t=age(state);if(t>=duration||!state||state.hull<=0)return;
    const last=state.sporeDrive.last,dimensions=window.nativeShipDefinitions.dimensions(state),asset=view.asset;
    burst(ctx,last.from,view,t,asset,dimensions,false);burst(ctx,last.to,view,t,asset,dimensions,true);
  }
  function hud(ctx,state,{w,h,safeBottom=0,visible}){
    if(!visible||!state||!window.nativeShipDefinitions.forEntity(state,state,{category:'player'}).capabilities.sporeDrive)return;
    const status=window.nativeSporeDrive.status(state),remaining=status.remaining||0,label=status.ok?'SPORE DRIVE READY':status.reason==='cooldown'?`SPORE DRIVE  ${remaining.toFixed(1)}s`:status.reason==='fuel'?'SPORE DRIVE · LOW ANTIMATTER':'SPORE DRIVE OFFLINE';
    const x=w/2,y=h-safeBottom-104;
    ctx.save();ctx.textAlign='center';ctx.font='600 10px system-ui';ctx.fillStyle=status.ok?'#88eadb':'#8899b1';ctx.fillText(`V  ${label}`,x,y);
    ctx.font='9px system-ui';ctx.fillStyle='#6c8799';ctx.fillText('Target: jump behind  ·  Shift+V: escape',x,y+15);
    ctx.fillStyle='#182737';ctx.fillRect(x-75,y+24,150,2);ctx.fillStyle=status.ok?'#65dacb':'#927ce0';ctx.fillRect(x-75,y+24,150*(1-remaining/(status.spec?.cooldown||3)),2);ctx.restore();
  }
  window.nativeSporeJumpView=Object.freeze({appearance,paint,hud});
})();
