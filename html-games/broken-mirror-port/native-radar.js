/* Local flight radar, using the shared faction artwork and live world positions. */
(() => {
  'use strict';
  const canvas = document.createElement('canvas');
  canvas.id = 'native-radar';
  canvas.width = 320;
  canvas.height = 240;
  canvas.setAttribute('role', 'button');
  canvas.setAttribute('aria-label', 'Local flight radar');
  canvas.tabIndex = 0;
  canvas.title = 'Double-click to open map [M]';
  const stage = document.getElementById('game');
  stage.append(canvas);
  const footer = document.querySelector('body > footer');
  new ResizeObserver(() => stage.style.setProperty('--native-radar-bottom', `${footer.getBoundingClientRect().height + 8}px`)).observe(footer);
  const ctx = canvas.getContext('2d');
  const backdrop = document.createElement('canvas'), backdropContext = backdrop.getContext('2d');
  const counters = {frames:0, backdropBuilds:0};
  const coordinateFormat = new Intl.NumberFormat('en-US', {maximumFractionDigits:0});
  const coordinate = value => coordinateFormat.format(Math.round(Number(value) || 0) || 0);
  const factionNames = ['Non-Aligned', 'Earth Empire', 'Klingon Empire', 'Ferengi', 'Romulan Empire', 'Vulcan', 'Cardassian Order', 'Borg Collective'];
  const emblemBounds = new Array(8);
  const emblems = Array.from({length: 8}, (_, index) => {
    const image = new Image();
    image.onload = () => {
      const sample = document.createElement('canvas');
      sample.width = 128;
      sample.height = 128;
      const sampleCtx = sample.getContext('2d', {willReadFrequently:true});
      sampleCtx.drawImage(image, 0, 0, 128, 128);
      const pixels = sampleCtx.getImageData(0, 0, 128, 128).data;
      let left = 128, top = 128, right = -1, bottom = -1;
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
        if (pixels[(y * 128 + x) * 4 + 3] < 64) continue;
        left = Math.min(left, x); top = Math.min(top, y);
        right = Math.max(right, x); bottom = Math.max(bottom, y);
      }
      emblemBounds[index] = right < left ? {x:0,y:0,w:image.naturalWidth,h:image.naturalHeight} : {
        x:left * image.naturalWidth / 128,
        y:top * image.naturalHeight / 128,
        w:(right - left + 1) * image.naturalWidth / 128,
        h:(bottom - top + 1) * image.naturalHeight / 128
      };
    };
    image.src = `startup/factions/faction-${index + 1}.png`;
    return image;
  });
  const centerX = 80, centerY = 57, unitsPerPixel = 25;
  let lastLabel = '';
  let hitMarkers = [];
  let clickTimer;
  let mapSelection=null,paintedRocks=[];

  function pointedMarker(event) {
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * 160 / bounds.width;
    const y = (event.clientY - bounds.top) * 120 / bounds.height;
    return hitMarkers.map(marker => ({marker, distance:Math.hypot(marker.x-x, marker.y-y)})).filter(entry => entry.distance <= (entry.marker.selected?7:5)).sort((a,b) => a.distance-b.distance||Number(b.marker.selected)-Number(a.marker.selected))[0]?.marker;
  }
  canvas.addEventListener('pointermove', event => {
    const marker = pointedMarker(event);
    canvas.style.cursor = marker ? 'pointer' : 'zoom-in';
    canvas.title = marker ? `Click to ${marker.remote||['planet','asteroid','system','collectible'].includes(marker.kind)?'select':['shipyard','heavy-shipyard'].includes(marker.kind)?'contact':'target'} ${marker.name}; double-click to open map [M]` : 'Double-click to open map [M]';
  });
  canvas.addEventListener('click', event => {
    clearTimeout(clickTimer);
    if (event.detail > 1) return;
    const marker = pointedMarker(event);
    if (!marker) return;
    clickTimer = setTimeout(() => {
      if (canvas.hidden) return;
      if(marker.reference){
        const selected=window.nativeNavigation.call('map-select',marker.reference);if(!selected.ok)return;
        if(marker.remote||['planet','asteroid','system','collectible'].includes(marker.kind))return;
      }
      if (marker.kind === 'heavy-shipyard') {
        window.nativeShipConstructionUI?.open();
      } else if (marker.kind === 'shipyard') {
        window.nativeShipyardServices?.select();
      } else if (marker.kind === 'planet') {
        return;
      } else {
        window.nativeAsteroidCombat?.deselect();
        window.nativeSolEconomy?.select(marker.kind === 'tug' ? marker.id : null);
        window.nativeCivilianTraffic?.select(marker.kind === 'civilian' ? marker.id : null);
        document.getElementById('space').focus({preventScroll:true});
      }
    }, 300);
  });
  function openMap() {
    clearTimeout(clickTimer);
    document.getElementById('mapBtn').click();
  }
  canvas.addEventListener('dblclick', event => {
    event.preventDefault();
    openMap();
  });
  canvas.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    openMap();
  });

  function radarPoint(x, y,reachX=69,reachY=35) {
    const dx = x / unitsPerPixel, dy = y / unitsPerPixel;
    const scale = Math.min(1, reachX / Math.max(.001, Math.abs(dx)), reachY / Math.max(.001, Math.abs(dy)));
    return {x:centerX + dx * scale, y:centerY + dy * scale, edge:scale < 1};
  }
  function chartMarker(dx,dy,icon,options={}){
    const point=radarPoint(dx,dy,options.selected?64:69,options.selected?31:35),scale=icon==='asteroid'?.5:icon==='planet'||icon==='star'||icon==='system'?.5:.48;
    ctx.save();ctx.translate(point.x,point.y);
    if(options.selected&&point.edge)destinationArrow(dx,dy,false,true);
    ctx.scale(scale,scale);window.nativeMapMarkers.paint(ctx,icon,options);
    if(options.selected){const pixels=canvas.width/(160*Math.min(window.devicePixelRatio||1,2));window.nativeMapMarkers.ring(ctx,icon==='asteroid'?12:icon==='planet'||icon==='star'||icon==='system'?13:15,Math.max(1.3,1.15/(scale*pixels)));}
    ctx.restore();
    if(options.reference)hitMarkers.push({...options,...point,icon,selected:!!options.selected});
    return point;
  }

  function marker(x, y, selected, id, name) {
    const {x:px, y:py, edge} = radarPoint(x, y);
    ctx.beginPath();
    ctx.arc(px, py, selected ? 3.6 : edge ? 2.9 : 2.5, 0, Math.PI * 2);
    ctx.fillStyle = selected ? '#f3d77e' : edge ? '#b9d9ed' : '#e9f5ff';
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = selected ? '#fff4c6' : '#78b6d3';
    ctx.stroke();
    if (id !== undefined) hitMarkers.push({x:px, y:py, id, name, kind:'planet'});
  }

  function shipMarker(contact, player, selected) {
    const dx = contact.x - player.x, dy = contact.y - player.y;
    const point = radarPoint(dx, dy);
    ctx.save();
    ctx.translate(point.x, point.y);
    if (selected) {
      ctx.strokeStyle = '#ffdc78';
      ctx.lineWidth = 1.1;
      ctx.strokeRect(-5, -5, 10, 10);
    }
    ctx.rotate(Number(contact.heading) || 0);
    ctx.fillStyle = contact.hostile ? '#ff6570' : selected ? '#ffdc78' : contact.faction ? '#75bfff' : '#82e5bd';
    ctx.strokeStyle = '#061a29';
    ctx.lineWidth = .7;
    ctx.beginPath();
    ctx.moveTo(3.5, 0);
    ctx.lineTo(-2.5, -2.5);
    ctx.lineTo(-1.3, 0);
    ctx.lineTo(-2.5, 2.5);
    ctx.closePath();
    ctx.fill();ctx.stroke();
    ctx.restore();
    hitMarkers.push({...point, id:contact.id, name:contact.name, kind:contact.kind});
  }

  function routeLine(dx, dy) {
    const scale = Math.min(64 / Math.abs(dx || .001), 31 / Math.abs(dy || .001));
    ctx.save();
    ctx.strokeStyle = 'rgba(109, 228, 242, .75)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.lineDashOffset = -performance.now() / 120;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(centerX + dx * scale, centerY + dy * scale);
    ctx.stroke();
    ctx.restore();
  }

  function destinationArrow(dx, dy, combatTarget = false,sharedSelection=false) {
    if (Math.hypot(dx, dy) < 1) return;
    const scale = Math.min(64 / Math.abs(dx || .001), 31 / Math.abs(dy || .001));
    ctx.save();
    if(!sharedSelection)ctx.translate(centerX + dx * scale, centerY + dy * scale);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.shadowColor = sharedSelection?window.nativeMapMarkers.selectionColor:combatTarget ? '#ffce5e' : '#72e6f5';
    ctx.shadowBlur = 7;
    ctx.fillStyle = sharedSelection?window.nativeMapMarkers.selectionColor:combatTarget ? '#ffdc78' : '#9af0f8';
    ctx.strokeStyle = sharedSelection?window.nativeMapMarkers.selectionColor:combatTarget ? '#fff3c8' : '#e2ffff';
    ctx.lineWidth = .8;
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -4.5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function playerMarker(angle) {
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.fillStyle = '#051c2b';
    ctx.strokeStyle = '#75e3f4';
    ctx.lineWidth = 1.2;
    ctx.shadowColor = '#5cdeef';
    ctx.shadowBlur = 7;
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.rotate((Number(angle) || 0) + Math.PI / 2);
    ctx.fillStyle = '#edffff';
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(2.7, 3);
    ctx.lineTo(0, 1.2);
    ctx.lineTo(-2.7, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.font = '700 7px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#a6f1fa';
    ctx.fillText('YOU', centerX, centerY + 14);
    ctx.textAlign = 'left';
  }

  function factionEmblem(faction) {
    const image = emblems[faction];
    if (!image.complete || !image.naturalWidth) return;
    const source = emblemBounds[faction] || {x:0,y:0,w:image.naturalWidth,h:image.naturalHeight};
    const scale = Math.min(25 / source.w, 23 / source.h);
    const width = source.w * scale, height = source.h * scale;
    ctx.drawImage(image, source.x, source.y, source.w, source.h,
      140 - width / 2, 15 - height / 2, width, height);
  }

  function paintBackdrop(){
    const ctx=backdropContext;ctx.setTransform(backdrop.width/160,0,0,backdrop.height/120,0,0);
    const background = ctx.createLinearGradient(0, 0, 160, 120);
    background.addColorStop(0, '#102e40');
    background.addColorStop(.55, '#061a29');
    background.addColorStop(1, '#091f32');
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 160, 120);
    ctx.strokeStyle = '#3e829d';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(.8, .8, 158.4, 118.4);
    ctx.strokeStyle = '#82c9dc';
    ctx.lineWidth = .5;
    ctx.strokeRect(3.8, 3.8, 152.4, 112.4);
    ctx.fillStyle = 'rgba(3, 15, 26, .76)';
    ctx.fillRect(4, 99, 152, 17);
    ctx.strokeStyle = 'rgba(130, 201, 220, .65)';
    ctx.beginPath();ctx.moveTo(4, 99);ctx.lineTo(156, 99);ctx.stroke();
    ctx.strokeStyle = 'rgba(120, 174, 200, .17)';
    ctx.beginPath();
    ctx.moveTo(centerX, 19);ctx.lineTo(centerX, 95);
    ctx.moveTo(6, centerY);ctx.lineTo(154, centerY);
    ctx.stroke();
  }

  function paint(state, active) {
    canvas.hidden = !active || !state || state.landed;
    if (canvas.hidden) return;
    hitMarkers = [];mapSelection=null;paintedRocks=[];
    if(window.nativeView?.fit)window.nativeView.fit(canvas,ctx);
    else {
      const bounds=canvas.getBoundingClientRect(),density=Math.min(window.devicePixelRatio||1,2);
      const pixelWidth=Math.max(1,Math.round(bounds.width*density)),pixelHeight=Math.max(1,Math.round(bounds.height*density));
      if(canvas.width!==pixelWidth||canvas.height!==pixelHeight){canvas.width=pixelWidth;canvas.height=pixelHeight;}
    }
    ctx.setTransform(canvas.width / 160, 0, 0, canvas.height / 120, 0, 0);
    ctx.clearRect(0, 0, 160, 120);
    if(backdrop.width!==canvas.width||backdrop.height!==canvas.height||!counters.backdropBuilds){
      backdrop.width=canvas.width;backdrop.height=canvas.height;
      paintBackdrop();counters.backdropBuilds++;
    }
    ctx.drawImage(backdrop,0,0,160,120);counters.frames++;
    const stationRoute=state.localCruise?.station||state.arrivalApproach?.station;
    const cruiseBody = !stationRoute && state.localCruise && window.vexedSolFlight?.forSystem(state).find(body => body.id === Number(state.localCruise.to));
    const stationGoal=stationRoute&&window.nativePlayerCruise.target(state);
    const manual = stationGoal?.ok?stationGoal:!cruiseBody && window.nativeManualFlight?.guidance(state);
    const player = state.system === 1 ? window.vexedSolFlight.shipPosition(state) : state;
    const galaxyPosition = window.nativeManualFlight.position(state);
    const shared=window.nativeMapSelection?.resolve(state);
    const coordinates = `X: ${coordinate(galaxyPosition.x)}  Y: ${coordinate(galaxyPosition.y)}`;
    const tugTarget = state.system === 1 ? window.nativeSolEconomy?.target(state) : null;
    const civilianTarget = window.nativeCivilianTraffic?.target(state);
    const shipTarget = tugTarget || civilianTarget;
    const targetKind = tugTarget ? 'tug' : 'civilian';
    const nearby = [];
    const addContact = (ship, kind, name) => {
      if(window.nativeShipCloak?.canTrack(state,{id:'player',entity:state},{id:ship.id,entity:ship})===false)return;
      if (!Number.isFinite(ship.x) || !Number.isFinite(ship.y)) return;
      if (!(shipTarget && kind === targetKind && ship.id === shipTarget.id) && radarPoint(ship.x-player.x, ship.y-player.y).edge) return;
      // Radar needs only this small presentation record, never a copy of the
      // ship's cargo, equipment, route, reservations or other simulation data.
      nearby.push({id:ship.id, x:ship.x, y:ship.y, heading:ship.heading, name, kind,
        faction:!!window.nativeFactionDefence?.isFaction(ship),hostile:!!window.nativeFactionDefence?.hostileToPlayer(state,ship)});
    };
    if (state.system === 1 && !window.nativeDevTraffic?.active(state)) for (const ship of state.solEconomy?.freighters || []) {
      if (ship.phase !== 'destroyed') addContact(ship, 'tug', `Tug II #${ship.id + 1}`);
    }
    for (const ship of window.nativeCivilianTraffic?.localShips(state) || []) addContact(ship, 'civilian', ship.name);
    ctx.font = '600 7px system-ui';
    ctx.fillStyle = '#91d1df';
    ctx.fillText(coordinates, 10, 14, 110);

    const faction = Math.max(0, Math.min(7, Number(state.faction) || 0));

    let target;
    let contactCount = 0;
    if (window.vexedSolFlight) {
      const ship = player;
      for (const body of window.vexedSolFlight.forSystem(state)) {
        if(body.render===false||body.occludedBy)continue;
        const x = body.x - 220 - ship.x, y = body.y + 75 - ship.y;
        const selected = !shared&&!manual && body.id === window.vexedSolFlight.targetId;
        const same=shared?.reference.body===body.id&&window.nativeSystemCatalog?.sameSystem(shared.reference.system,state.system);
        const icon=['station','starbase','outpost'].includes(body.kind)?'station':body.kind==='star'?'star':'planet';
        if(!same)chartMarker(x,y,icon,{bodyId:body.id,kind:'planet',id:body.id,name:body.name,reference:{system:state.system,body:body.id},selected});
        if (selected) target = {name:body.name, dx:x, dy:y};
        contactCount++;
      }
      if (cruiseBody) {
        const goal = window.vexedSolFlight.bodyPosition(cruiseBody);
        routeLine(goal.x - ship.x, goal.y - ship.y);
      }
    } else {
      const dx = -220 - Number(state.x || 0), dy = 75 - Number(state.y || 0);
      marker(dx, dy, !manual, 'local', state.planet || 'Planet');
      target = {name:state.planet || 'Planet', dx, dy};
      contactCount = 1;
    }
      const mined=new Set([...(state.minedAsteroids||[]),...(state.destroyedAsteroids||[])]),asteroids=[],distances=[];
      for(const rock of window.nativeSolAsteroids?.nearby?.(state.system,player,2500)||[]){
        if(mined.has(rock.slotId))continue;const distance=Math.hypot(rock.x-player.x,rock.y-player.y);if(!(distance<2500))continue;
        let at=distances.length;while(at>0&&distances[at-1]>distance)at--;
        if(at>=5)continue;distances.splice(at,0,distance);asteroids.splice(at,0,rock);if(asteroids.length>5){asteroids.pop();distances.pop();}
      }
      const scanned=new Set((state.asteroidSurvey?.contacts||[]).map(row=>row.id)),knownTypes=new Set([...(state.asteroidKnowledge?.knownTypes||[]),...(state.asteroidSurvey?.contacts||[]).filter(row=>row.chart).map(row=>row.ore)]);
      for(const rock of asteroids){
        const x=centerX+(rock.x-player.x)/unitsPerPixel,y=centerY+(rock.y-player.y)/unitsPerPixel;
        if(x<9||x>151||y<21||y>94)continue;
        paintedRocks.push(rock.slotId);if(shared?.reference.asteroid===rock.slotId)continue;
        chartMarker(rock.x-player.x,rock.y-player.y,'asteroid',{id:rock.slotId,kind:'asteroid',name:'Asteroid',type:knownTypes.has(rock.oreType)?rock.oreType:'unknown',...(scanned.has(rock.slotId)?{reference:{system:state.system,asteroid:rock.slotId}}:{})});
      }
    if(manual){
      routeLine(manual.dx,manual.dy);
      if(!shared){marker(manual.dx,manual.dy,true);target={name:manual.name,dx:manual.dx,dy:manual.dy};}
    }
    for(const row of window.nativeCollectibleNavigation?.snapshot(state).contacts||[]){
      if(shared?.reference.collectible===row.id)continue;
      const dx=row.x-galaxyPosition.x,dy=row.y-galaxyPosition.y;
      // Unselected leads stay local; a chosen distant lead gets the shared edge pointer.
      if(Math.abs(dx)>64*unitsPerPixel||Math.abs(dy)>31*unitsPerPixel)continue;
      chartMarker(dx,dy,'collectible',{id:row.id,kind:'collectible',name:row.name,reference:{system:row.system,collectible:row.id}});
    }
    const yard=window.nativeMarsShipyard?.definitionFor(state),yardPosition=yard&&window.nativeMarsShipyard.position(state);
    if(yardPosition){
      if(shared?.reference.station!=='yard:'+yard.id)chartMarker(yardPosition.x-player.x,yardPosition.y-player.y,'shipyard',{kind:'shipyard',id:yard.id,name:yard.name,reference:{system:state.system,station:'yard:'+yard.id}});
    }
    const heavy=window.nativeShipConstruction?.position(state);
    if(heavy&&shared?.reference.station!=='earth-heavy-shipyard')chartMarker(heavy.x-player.x,heavy.y-player.y,'construction',{kind:'heavy-shipyard',id:'earth-heavy-shipyard',name:'Earth Heavy Shipyard',reference:{system:state.system,station:'earth-heavy-shipyard'}});
    const selectedShip = nearby.find(ship => shipTarget && ship.kind === targetKind && ship.id === shipTarget.id);
    for (const ship of nearby) if (ship !== selectedShip) shipMarker(ship, player, false);
    if (selectedShip) {
      shipMarker(selectedShip, player, true);
      target = {name:selectedShip.name, dx:selectedShip.x-player.x, dy:selectedShip.y-player.y, combat:true};
    }
    factionEmblem(faction);
    if(shared){
      const dx=shared.x-galaxyPosition.x,dy=shared.y-galaxyPosition.y,reference=shared.reference;
      const kind=shared.kind==='station'?shared.icon==='construction'?'heavy-shipyard':'shipyard':shared.kind==='body'?'planet':shared.kind;
      const point=chartMarker(dx,dy,shared.icon,{...shared,id:reference.collectible??reference.asteroid??reference.station??reference.body??reference.system,kind,reference,selected:true,remote:!window.nativeSystemCatalog.sameSystem(reference.system,state.system)});
      mapSelection={reference:{...reference},name:shared.name,icon:shared.icon,color:window.nativeMapMarkers.color(shared.icon,shared),ringColor:window.nativeMapMarkers.selectionColor,x:point.x,y:point.y,edge:point.edge};
      if(!target?.combat)target={name:shared.name,dx,dy,map:true};
    }
    if (target) {
      if(!target.map)destinationArrow(target.dx, target.dy, target.combat);
      const distance = Math.round(Math.hypot(target.dx, target.dy));
      ctx.font = '600 9px system-ui';
      ctx.fillStyle = target.combat ? '#ffdc78' : '#dbf6f9';
      ctx.fillText(`${target.combat ? 'TARGET ' : ''}${target.name.toUpperCase()}`, 10, 111, 95);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#9ce7f0';
      ctx.fillText(`${distance.toLocaleString()} u`, 149, 111, 44);
      ctx.textAlign = 'left';
    }
    playerMarker(state.angle);
    const label = `${factionNames[faction]} local radar. Galactic coordinates ${coordinates}. Your ship is at the center, heading ${Math.round((Number(state.angle) || 0) * 180 / Math.PI)} degrees. ${contactCount} planet markers. ${nearby.length} ship contacts: green civilians, blue faction vessels and red hostile faction vessels; your targeted ship has a gold box and direction pointer. ${yardPosition?`Shipyard symbol: ${yard.name}, ${Math.round(Math.hypot(yardPosition.x-player.x,yardPosition.y-player.y)).toLocaleString()} units away. Click to contact the shipyard. `:''}${mapSelection?`Shared map selection: ${mapSelection.name}${mapSelection.edge?', at the radar edge':''}. `:''}${target?.combat ? 'Targeted ship' : 'Destination'}: ${target?.name || 'None'}, ${Math.round(Math.hypot(target?.dx || 0, target?.dy || 0)).toLocaleString()} units away. Click a ship to target it or a charted object to select it on both maps; double-click the radar to open map, same as M.`;
    if (label !== lastLabel) {
      canvas.setAttribute('aria-label', label);
      lastLabel = label;
    }
  }
  window.nativeRadar = {paint,snapshot:()=>({...counters,backdropBytes:backdrop.width*backdrop.height*4,asteroids:[...paintedRocks],selection:mapSelection?{...mapSelection,reference:{...mapSelection.reference}}:null,markers:hitMarkers.filter(marker=>marker.reference).map(({x,y,kind,id,name,reference,selected})=>({x,y,kind,id,name,reference:{...reference},selected}))})};
})();
