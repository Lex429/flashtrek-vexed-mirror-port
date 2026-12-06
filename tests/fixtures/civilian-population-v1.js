/* Original population policy, retained only for old-save migration fixtures. */
(() => {
 'use strict';
 const version=1,total=1200,medicalTotal=100;
 const weight=s=>Number(s.populationBillions)>=8?50:Number(s.populationBillions)>=2?18:8;
 function allocate(rows,count,score){
  const values=new Map(),sum=rows.reduce((n,r)=>n+score(r),0),fractions=[];
  for(const r of rows){const q=count*score(r)/sum,n=Math.floor(q);values.set(r.id,n);fractions.push({id:r.id,f:q-n});}
  let extra=count-[...values.values()].reduce((a,b)=>a+b,0);
  for(const r of fractions.sort((a,b)=>b.f-a.f||a.id-b.id)){if(extra--<=0)break;values.set(r.id,values.get(r.id)+1);}
  return values;
 }
 function plan(s){
  const rows=window.VexedMirrorWorld.systems.filter(r=>window.nativeCivilianAccess.inhabited(s,r.id)),totals=allocate(rows,total,weight),medics=allocate(rows,medicalTotal,r=>r.id===1?8:weight(r)===50?4:1);
  return rows.map(r=>({system:r.id,total:totals.get(r.id),medical:medics.get(r.id),ordinary:totals.get(r.id)-medics.get(r.id)}));
 }
 const economyScale=id=>weight(window.VexedMirrorWorld.systems.find(r=>r.id===Number(id))||{})/4;
 const dockLimits=id=>{const n=economyScale(id),berths=Number(id)===1?6:n>=12?12:n>=4?6:4;return {berths,queue:berths*3};};
 window.nativeCivilianPopulation=Object.freeze({version,total,medicalTotal,eventBudget:8,simulation:Object.freeze({version:1,chunkSize:1024,buffer:1,lookAheadSeconds:2}),plan,economyScale,dockLimits});
})();
