/* Optional traffic isolation for the local development site. Fleet saves and
 * analytical jobs remain owned by their existing systems. */
(() => {
  'use strict';
  const address=window.location||globalThis.location;
  const local=!!address&&['127.0.0.1','localhost','[::1]'].includes(address.hostname)&&address.port==='7790';
  const mode=new URLSearchParams(address?.search||'').get('devTraffic');
  const isolate=mode==='off'||mode==='reduced',fleetLimit=2;
  const active=state=>local&&isolate&&!!state?.devMode;
  const limited=state=>active(state)&&mode!=='off';
  const allowsSource=(state,id)=>!active(state)||id==='player'||!!window.nativePrometheus?.isSource?.(id)||limited(state)&&(state.devFleet?.ships||[]).slice(0,fleetLimit).some(ship=>String(ship)===String(window.nativeNpcPrometheus?.sourceOwner(id)??id)||`civilian:${ship}`===String(id));
  const allowsCategory=(state,category)=>!active(state)||!['civilian','tug'].includes(category)||limited(state)&&category==='civilian';
  function excludes(state,target,category=target?.category){
    if(!active(state)||!target)return false;
    const entity=target.entity||target;
    if(entity===state||category==='player'||category==='asteroid'||target.rockId!=null||entity.slotId!=null&&entity.size!=null)return false;
    if(category==='repair-drone'||String(entity.id||'').startsWith('dot:'))return entity.carrier?.category!=='player'&&!allowsSource(state,entity.carrier?.id)&&!String(entity.id||'').startsWith('dot:player:');
    if(entity.carrier&&entity.shipType!=null)return !allowsSource(state,entity.carrier.id);
    if(allowsSource(state,entity.carrier?.id??entity.id))return false;
    if(category&&!['civilian','tug'].includes(category))return false;
    return category==='civilian'||category==='tug'||entity.shipType!=null;
  }
  window.nativeDevTraffic=Object.freeze({active,limited,fleetLimit,allowsSource,allowsCategory,excludes});
})();
