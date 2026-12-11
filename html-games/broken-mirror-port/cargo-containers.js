/* Persistent player storage in space. Transactions own cargo; views only sample. */
(() => {
  'use strict';
  const range=350,selectionRange=1800,qty=n=>Math.max(0,Number(n)||0),equipment=()=>window.nativeShipEquipment;
  const art=Object.freeze({equipment:'assets/cargo-containers/equipment-container.png',cargo:'assets/cargo-containers/resource-container.png'});
  const clock=s=>window.nativeSimulation.seconds(s);
  const records=s=>s?.cargoContainers?.version===1&&Array.isArray(s.cargoContainers.items)?s.cargoContainers.items:[];
  const fmt=n=>Number(n).toLocaleString(undefined,{maximumFractionDigits:3});
  const definition=Object.freeze({hull:3,shields:0,damageStages:[],capabilities:Object.freeze({disableRatio:0}),geometry:Object.freeze({hull:Object.freeze({width:.45,height:.45})})});
  function flightError(s){
    if(!s||!(s.hull>0)||s.phase==='destroyed'||s.landed||s.journey||s.localCruise||s.arrivalApproach||window.vexedWarp?.active)return 'Launch and return to local flight to use the cargo transporter.';
    if(!window.nativeManualFlight.position(s))return 'Cargo transport is unavailable at these coordinates.';
    if(s.cargoContainers&&s.cargoContainers.version!==1)return 'This cargo storage version cannot be changed.';
    return null;
  }
  function stack(s,key){
    const [kind,...rest]=String(key).split(':'),field=rest.join(':');
    if(kind==='supply'&&['antimatter','dilithium','deuranium','food'].includes(field))return {bucket:s,field,name:field[0].toUpperCase()+field.slice(1)};
    if(kind==='mineral'&&/^[a-z][a-z0-9_-]*$/i.test(field)&&!['constructor','__proto__','prototype'].includes(field))return {bucket:s.minerals,field,name:field[0].toUpperCase()+field.slice(1)+' ore',parent:'minerals'};
    if(kind==='freight'&&/^\d+$/.test(field)&&window.nativeSolEconomy.goods[Number(field)])return {bucket:s.solFreightHold,field,name:window.nativeSolEconomy.goods[Number(field)],parent:'solFreightHold'};
    return null;
  }
  function quote(s,key){
    const error=flightError(s);if(error)return {ok:false,error};
    if(String(key).startsWith('iou:')){
      const row=window.nativeDebtNotes?.rows(s,s).find(v=>v.key===key);
      return row?{ok:true,...row}:{ok:false,error:'That signed note is no longer aboard.'};
    }
    if(String(key).startsWith('contract:'))return {ok:false,error:'Delivery cargo must stay aboard until its contract is completed.'};
    if(String(key).startsWith('equipment:')){
      const eq=equipment().ensure(s),id=key.slice(10),item=eq.instances[id];
      if(!item)return {ok:false,error:'That equipment is no longer aboard.'};
      const assigned=Object.values(s.prometheusLoadouts?.plans||{}).some(plan=>plan.weapon?.includes(id));
      if(!eq.locker.includes(id)||assigned)return {ok:false,error:'Unequip this item before transporting it out.'};
      if(item.category==='repairDrone'&&(!['stowed','destroyed'].includes(item.phase)||item.missionId))return {ok:false,error:'Recover the deployed drone first.'};
      return {ok:true,key,name:equipment().forInstance(item)?.name||item.modelId,amount:1,equipment:true};
    }
    const row=stack(s,key),amount=qty(row?.bucket?.[row.field]);
    return row&&amount>0?{ok:true,key,name:row.name,amount,equipment:false}:{ok:false,error:'Select stored equipment, supplies, minerals or trade cargo.'};
  }
  function sample(s,pod){
    const pose={...pod.pose},elapsed=Math.max(0,clock(s)-pose.at);
    if(elapsed)window.nativeShipMotion.step(pose,{coast:true,turn:Math.sign(pose.spin)},{maxSpeed:Infinity,damping:0,turnRate:Math.abs(pose.spin)},elapsed);
    return pose;
  }
  function available(s){
    const origin=s&&window.nativeManualFlight.anchor(s.system);if(!origin)return [];
    return records(s).map(pod=>{const pose=sample(s,pod);return {id:pod.id,name:pod.name,key:pod.key,amount:pod.amount,equipment:!!pod.holder,art:pod.noteId?window.nativeDebtNotes.icon:pod.holder?art.equipment:art.cargo,
      gx:pose.x,gy:pose.y,x:pose.x-origin.x,y:pose.y-origin.y,roll:pose.heading,system:pod.system,hull:pod.hull??definition.hull,maxHull:definition.hull};});
  }
  function target(s,id,system=s.system){
    const key=String(id).replace(/^cargo-container:/,''),pod=records(s).find(p=>p.id===key),origin=window.nativeManualFlight.anchor(system);
    if(!pod||!origin)return null;
    const pose=sample(s,pod),dimensions={width:18,height:30},radii=window.nativeShipDefinitions.surfaceRadii(dimensions,false,definition);
    return {state:s,id:'cargo-container:'+pod.id,containerId:pod.id,category:'cargo-container',system,x:pose.x-origin.x,y:pose.y-origin.y,heading:pose.heading-Math.PI/2,
      vx:pose.vx,vy:pose.vy,previousX:pose.x-origin.x,previousY:pose.y-origin.y,dimensions,radii,hull:pod.hull??definition.hull,shields:0,definition,targetable:true};
  }
  function room(s,key){
    const capacity=window.nativeShipDefinitions.forEntity(s).cargo,free=Math.max(0,capacity-equipment().cargoUsed(s));
    if(key.startsWith('supply:'))return key==='supply:deuranium'&&!s.devMode?free:Infinity;
    const row=stack(s,key),kit=s.devMode?s.devCargoKit:null;
    const allowance=key.startsWith('mineral:')?kit?.minerals?.[row?.field]:kit?.freight?.[row?.field];
    return free+Math.max(0,qty(allowance)-qty(row?.bucket?.[row?.field]));
  }
  function status(s,id){
    const error=flightError(s);if(error)return {ok:false,error};
    const item=available(s).find(p=>p.id===id);if(!item)return {ok:false,error:'This container has already been recovered.'};
    const position=window.nativeManualFlight.position(s),distance=Math.hypot(item.gx-position.x,item.gy-position.y);
    const out={item,distance,range,quantity:item.equipment||item.key.startsWith('iou:')?1:Math.min(item.amount,room(s,item.key))};
    if(distance>range)return {...out,ok:false,error:`Move within ${range} units to transport this container aboard.`};
    if(!(out.quantity>0))return {...out,ok:false,error:'Your cargo hold is full. The container remains in space.'};
    return {...out,ok:true};
  }
  function transaction(s,mutate,save){
    const undos=[],set=(object,key,value)=>{const had=Object.hasOwn(object,key),old=object[key];undos.push(()=>{if(had)object[key]=old;else delete object[key];});object[key]=value;};
    try{
      const result=mutate(set,undos);
      if(!result.ok){for(const undo of undos.reverse())undo();return result;}
      // Layout is presentation state, but must commit or roll back with ownership.
      const had=Object.hasOwn(s,'inventoryLayout'),old=s.inventoryLayout;
      undos.push(()=>{if(had)s.inventoryLayout=old;else delete s.inventoryLayout;});equipment().inventoryLayout(s);
      const written=(save||window.nativeSaveStorage?.write)?.(s);
      if(written?.ok!==true)throw Error(written?.error||'Unable to save the cargo transport.');
      window.nativeShipSystems?.refreshDestructibles?.(s);
      return result;
    }catch(error){for(const undo of undos.reverse())undo();return {ok:false,error:error.message};}
  }
  function drop(s,key,amount,{save}={}){
    const row=quote(s,key);if(!row.ok)return row;
    if(!Number.isFinite(amount)||!(amount>0))return {ok:false,error:'Choose a positive quantity.'};
    if(amount>row.amount)return {ok:false,error:'That quantity is no longer aboard.'};
    const previous=s.cargoContainers,next=previous?.nextId||1,position=window.nativeManualFlight.position(s);
    const heading=(Number(s.angle)||0)+Math.PI*.5+(next-1)*2.399963229728653;
    const pod={id:'cargo:'+next,key,name:row.name,amount:row.equipment?1:amount,system:s.system,
      pose:{x:position.x+Math.cos(heading)*145,y:position.y+Math.sin(heading)*145,heading,vx:Math.cos(heading)*.12,vy:Math.sin(heading)*.12,spin:next%2?.025:-.025,at:clock(s)}};
    return transaction(s,(set,undos)=>{
      if(row.note){
        const move=window.nativeDebtNotes.stage(s,s,'pod:'+pod.id,key,amount);if(!move.ok)return move;undos.push(move.undo);pod.noteId=key;
      }else if(row.equipment){
        // An empty equipment owner prevents starter equipment being fabricated.
        const holder=pod.holder={storageContainer:true,id:pod.id,shipType:s.shipType,system:s.system,shields:0,
          shipEquipment:{version:2,owner:pod.id,nextId:1,slots:Object.fromEntries(equipment().kinds.map(k=>[k,[]])),locker:[],instances:{}}};
        const moved=equipment().transfer(s,{from:s,to:holder,id:key.slice(10)});if(!moved.ok)return moved;
        undos.push(moved.undo);pod.equipmentId=moved.instance.id;
      }else{const source=stack(s,key);set(source.bucket,source.field,qty(source.bucket[source.field])-amount);}
      set(s,'cargoContainers',{version:1,nextId:next+1,items:[...records(s),pod]});
      return {ok:true,id:pod.id,item:pod,quantity:pod.amount,message:`${fmt(pod.amount)} ${pod.name} transported out in a storage container.`};
    },save);
  }
  function recover(s,id,{save}={}){
    if(window.nativeShipDefinitions?.isPhased?.(s))return {ok:false,error:'Release B before recovering cargo.'};
    const current=status(s,id);if(!current.ok)return current;
    const pod=records(s).find(p=>p.id===id),amount=current.quantity;
    return transaction(s,(set,undos)=>{
      if(pod.noteId){
        const move=window.nativeDebtNotes.recover(s,pod,s);if(!move.ok)return move;undos.push(move.undo);
      }else if(pod.holder){
        const moved=equipment().transfer(s,{from:pod.holder,to:s,id:pod.equipmentId});if(!moved.ok)return moved;
        undos.push(moved.undo);
      }else{
        const dest=stack(s,pod.key);if(!dest)return {ok:false,error:'The container contents cannot be recovered by this version.'};
        if(!dest.bucket){set(s,dest.parent,{});dest.bucket=s[dest.parent];}
        set(dest.bucket,dest.field,qty(dest.bucket[dest.field])+amount);
      }
      const remaining=Math.max(0,pod.amount-amount);
      set(s,'cargoContainers',{...s.cargoContainers,items:records(s).flatMap(p=>p.id!==id?[p]:remaining>0?[{...p,amount:remaining}]:[])});
      return {ok:true,item:pod,quantity:amount,remaining,message:`${fmt(amount)} ${pod.name} transported aboard.${remaining>0?' '+fmt(remaining)+' remains in the container.':''}`};
    },save);
  }
  function hit(s,id,amount,impact={},options={}){
    const current=target(s,id);if(!current)return {ok:false,error:'This container is no longer in space.'};
    if(!Number.isFinite(amount)||!(amount>0))return {ok:false,error:'Damage must be positive.'};
    const before={hull:current.hull,shields:0,phase:'flight'},body={...before};
    const damage=window.nativeShipDamage.apply({...current,entity:body},amount,impact,{publish:false,feedback:false,hardware:false});
    if(!damage.ok||!(damage.amount>0))return damage;
    const result=transaction(s,(set,undos)=>{
      const pod=records(s).find(p=>p.id===current.containerId);if(pod?.noteId&&damage.destroyed)undos.push(window.nativeDebtNotes.burn(s,pod));
      const root=s.cargoContainers,items=records(s).flatMap(p=>p.id!==current.containerId?[p]:damage.destroyed?[]:[{...p,hull:damage.hull}]);
      set(s,'cargoContainers',{...root,items,...(damage.destroyed?{destroyed:(root.destroyed||0)+1}:{})});
      return damage;
    },options.save);
    if(result.ok){
      // Reuse shared hull sparks, blast and sound; no replacement cargo or ore.
      const descriptor={...current,entity:before};
      window.nativeShipEffects?.visualImpact(s,descriptor,{...impact,damage:result.hullDamage,energy:result.destroyed?1.2:.65});
      window.nativeGameSounds?.impact(descriptor,result,impact);
      if(result.destroyed)window.nativeEnvironmentalImpacts?.explode(s,{...current,size:30},{radius:70,duration:650,sourceKey:current.id});
    }
    return result;
  }
  window.nativeCargoContainers=Object.freeze({range,selectionRange,art,quote,available,status,target,drop,recover,hit});
  window.nativeShipSystems?.register('cargo-container',{destructible:true,
    collect:(s,system)=>records(s).map(p=>target(s,p.id,system)).filter(Boolean),
    resolve:(s,id,system)=>String(id).startsWith('cargo-container:')?target(s,id,system):null,
    hit:(s,t,amount,impact)=>hit(s,t.id,amount,impact)});
})();
