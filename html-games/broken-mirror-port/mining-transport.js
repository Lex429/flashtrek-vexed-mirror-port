/* Purchased ore automation. Collection, range and cargo belong to asteroid-combat. */
(() => {
 'use strict';
 const model=Object.freeze({id:'mining-transport',name:'Mining Transport',category:'utility',builtIn:true,price:400,icon:'assets/equipment/mining-transport.svg',description:'Unlocks an OFF / ON toggle beside repair-drone controls in Inventory and in flight. Automatically transports ore from your completed mining cuts within 360 units. Uses available cargo space; no equipment bay required.'});
 const polls=new WeakMap();
 const owned=state=>state?.miningTransport?.version===1&&state.miningTransport.owned===true;
 const enabled=state=>owned(state)&&state.miningTransport.enabled===true;
 function install(state){
  if(owned(state))return {ok:false,error:'Mining Transport is already owned.'};
  state.miningTransport={version:1,owned:true,enabled:false,pending:[]};
  return {ok:true,message:'Mining Transport purchased. Switch it ON in Inventory or in flight. No equipment bay required.'};
 }
 function setEnabled(state,value,{save}={}){
  if(!owned(state))return {ok:false,error:'Buy Mining Transport at an orbital shipyard first.'};
  const previous=state.miningTransport.enabled;state.miningTransport.enabled=!!value;
  if(save){let result;try{result=save();}catch(error){result={ok:false,error:error.message};}if(!result?.ok){state.miningTransport.enabled=previous;return {ok:false,error:result?.error||'Unable to save Mining Transport setting.'};}}
  polls.delete(state);return {ok:true,message:'Mining Transport '+(enabled(state)?'ON.':'OFF.')};
 }
 function record(state,rock){
  if(!owned(state))return;
  const pending=state.miningTransport.pending||=([]);
  if(!pending.some(entry=>entry.id===rock.slotId))pending.push({id:rock.slotId,system:rock.system??state.system});
 }
 function advance(state,dt){
  if(window.nativeShipDefinitions?.isPhased?.(state))return null;
  if(!(dt>0)||!enabled(state)||window.nativeSimulation.blocked()||state.landed||state.hull<=0||state.phase==='destroyed')return null;
  const now=window.nativeSimulation.now(state);if(now<(polls.get(state)||0))return null;polls.set(state,now+200);
  const config=state.miningTransport;
  config.pending=(config.pending||[]).filter(entry=>(state.asteroidOreDrops?.[entry.id]||0)>0);
  for(const entry of config.pending){
   if(entry.system!==state.system||!state.minedAsteroids?.includes(entry.id))continue;
   const rock=window.nativeSolAsteroids.find(entry.id,entry.system);if(!rock)continue;
   const result=window.nativeAsteroidCombat.takeOre(state,rock,[0,1,2,3],{partial:true});
   if(result.ok){config.pending=config.pending.filter(entry=>(state.asteroidOreDrops?.[entry.id]||0)>0);return result;}
  }
  return null;
 }
 function controls(state){
  if(!owned(state))return '';
  return `<div class="inventory-drone-controls inventory-mining-transport"><img src="${model.icon}" alt="" width="32" height="32"><strong>Mining Transport</strong><div class="inventory-repair-mode" role="group" aria-label="Mining Transport">${[false,true].map(on=>`<button type="button" data-mining-transport="${on?'on':'off'}" data-focus-key="mining-transport-${on}" aria-pressed="${enabled(state)===on}">${on?'ON':'OFF'}</button>`).join('')}</div><span>Auto-collect mined ore · 360 units</span></div>`;
 }
 window.nativeMiningTransport=Object.freeze({model,owned,enabled,install,setEnabled,record,advance,controls});
})();
