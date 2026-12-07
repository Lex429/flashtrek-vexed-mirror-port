/* Read-only recovery leads. The collection and motion owners remain authoritative. */
(() => {
  'use strict';
  function snapshot(state){
    if(!state)return {ok:false,error:'Begin a game before looking for collectibles.'};
    const owner=window.nativeCollectables,ship=window.nativeManualFlight.position(state),progress=owner.clueProgress(state);
    const contacts=[];
    for(const item of owner.available(state)){
      const clue=owner.clues(state,item.id);if(!clue?.available)continue;
      // Archive reports reveal a lead, never an unrecovered artifact's identity or art.
      contacts.push({id:item.id,name:`Artifact lead ${String(item.index+1).padStart(2,'0')}`,system:window.nativeSystemCatalog.physicalId(item.site.system),systemName:clue.reference.system,landmark:clue.reference.name,clue:clue.text,x:item.gx,y:item.gy,distance:ship?Math.hypot(item.gx-ship.x,item.gy-ship.y):0,range:owner.range});
    }
    return {ok:true,contacts,...progress};
  }
  function resolve(state,id){
    const data=snapshot(state),contact=data.contacts?.find(row=>row.id===id);
    return contact?{ok:true,contact}:{ok:false,error:'This recovery lead is locked or already collected.'};
  }
  window.nativeCollectibleNavigation=Object.freeze({snapshot,resolve});
})();
