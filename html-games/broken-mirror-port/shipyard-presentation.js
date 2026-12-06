/* Shipyard presentation. Shared artwork/effects; no economy or simulation writes. */
(()=>{
 'use strict';
 const clamp=n=>Math.max(0,Math.min(1,n));
 function backdrop(g,w,h,time,color='#31597e'){
  g.clearRect(0,0,w,h);g.fillStyle='#030a13';g.fillRect(0,0,w,h);
  const glow=g.createRadialGradient(w*.48,h*.5,0,w*.48,h*.5,w*.65);glow.addColorStop(0,color+'77');glow.addColorStop(1,color+'00');g.fillStyle=glow;g.fillRect(0,0,w,h);
  for(let i=0;i<76;i++){g.globalAlpha=.2+(i%5)*.12;g.fillStyle=i%9?'#7dabc5':'#f5dec0';g.fillRect((i*193.47+17)%w,(i*89.31+13)%h,i%9?1:2,1);}g.globalAlpha=1;
  g.save();g.translate(w*.5,h*.51);g.scale(1,.35);g.strokeStyle='#5ca4c62c';g.lineWidth=1;
  for(const size of [.23,.34,.46]){g.beginPath();g.arc(0,0,w*size,0,Math.PI*2);g.stroke();}
  g.rotate(time*.025);g.strokeStyle='#8fd5e47a';g.beginPath();g.arc(0,0,w*.34,.2,1.15);g.stroke();g.restore();
 }
 function preview(g,asset,{width:w,height:h,time=0,motion=true,fallback=null}={}){
  const t=motion?time:0;backdrop(g,w,h,t);
  const source=asset?.art||fallback?.image;if(!source)return null;
  const aw=asset?.width||fallback.w,ah=asset?.height||fallback.h,angle=-.22+(motion?Math.sin(t*.14)*.09:0),c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle));
  const scale=Math.min(w*.76/(aw*c+ah*s),h*.72/(ah*c+aw*s)),sw=aw*scale,sh=ah*scale,x=w*.5,y=h*.49+(motion?Math.sin(t*.35)*h*.008:0);
  if(asset)window.vexedFlightAssets.drawShip(g,asset,x,y,sw,angle,t*1000,{height:sh,damage:false,lights:true,light:{x:w*.15,y:-h*.2,color:0xb4d8ff}});
  else{g.save();g.translate(x,y);g.rotate(angle);g.drawImage(source,-sw/2,-sh/2,sw,sh);g.restore();}
  const rw=(sw*c+sh*s)/2,rh=(sh*c+sw*s)/2;
  return {ship:asset?.type||fallback.id,sharedRenderer:!!asset,bounds:{left:x-rw,right:x+rw,top:y-rh,bottom:y+rh},width:w,height:h};
 }
 function upgrade(g,entry,{width:w,height:h,time=0,progress=0,level=1}={}){
  const p=clamp(progress),view=window.shipConstructionView;
  if(entry&&view.yard)view.paintScene(g,entry,{width:w,height:h,seconds:entry.plan.seconds*(.1+.78*p),time});
  else{
   backdrop(g,w,h,time,'#275269');const image=view.yard;
   if(image){const scale=Math.min(w*.66/image.width,h*.85/image.height);g.drawImage(image,w*.5-image.width*scale/2,h*.5-image.height*scale/2,image.width*scale,image.height*scale);}
  }
  g.save();g.globalCompositeOperation='screen';
  const camera=entry?view.fitScene(entry,{width:w,height:h,seconds:entry.plan.seconds*(.1+.78*p)}):null;
  if(camera){
   const cx=camera.x,cy=camera.y-camera.span*(1421/1107)*.27,radius=camera.span*.17;
   const power=g.createRadialGradient(cx,cy,0,cx,cy,radius);power.addColorStop(0,`rgba(193,244,255,${(.13+level*.025)*p})`);power.addColorStop(.25,`rgba(101,205,255,${.18*p})`);power.addColorStop(1,'#56bfff00');g.fillStyle=power;g.fillRect(cx-radius,cy-radius,radius*2,radius*2);
   g.strokeStyle=`rgba(150,227,255,${p*.36})`;g.lineWidth=1;g.beginPath();g.moveTo(cx-radius*1.8,cy);g.lineTo(cx+radius*1.8,cy);g.stroke();
  }
  const flash=Math.max(0,1-Math.abs(p-.65)/.2),r=Math.max(w,h)*.55,glow=g.createRadialGradient(w*.5,h*.5,0,w*.5,h*.5,r);
  glow.addColorStop(0,`rgba(114,220,255,${.06+flash*.3})`);glow.addColorStop(.4,`rgba(57,122,177,${flash*.12})`);glow.addColorStop(1,'#8ad8ff00');g.fillStyle=glow;g.fillRect(0,0,w,h);
  g.strokeStyle=`rgba(149,225,255,${.25+flash*.5})`;g.lineWidth=1.5;
  for(let i=0;i<level;i++){const radius=Math.min(w,h)*(.19+i*.033)+p*26;g.beginPath();g.ellipse(w*.5,h*.52,radius*1.3,radius*.4,-.18,0,Math.PI*2);g.stroke();}
  const scan=h*(.13+.72*p);g.fillStyle='#a6edff44';g.fillRect(w*.17,scan,w*.66,1);g.restore();
 }
 window.nativeShipyardPresentation=Object.freeze({preview,upgrade});
})();
