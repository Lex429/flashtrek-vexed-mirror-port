/* Shared chart/radar silhouettes. These render metadata and never request world artwork. */
(() => {
  'use strict';
  const selectionColor='#b1efdb';
  const colors=Object.freeze({
    collectible:'#d6b4ff',
    facilities:Object.freeze({shipyard:'#dfc789',construction:'#9dbfff',station:'#9bd9ce'}),
    minerals:Object.freeze({unknown:'#aebac5',trellium:'#80d2ba',tritanium:'#b0bacb',dilithium:'#8cbcff',gallicite:'#e0af78',benamite:'#c2a4f1',deuranium:'#dfc77c',iridium:'#a9d9ff','void-crystal':'#c487ff',aetherium:'#6af6f1',stellarium:'#ffe6a1'}),
    planets:Object.freeze(['#f3c468','#bcb7ac','#dabd87','#7ebbdc','#c5cbd2','#df9475','#a69a86','#d7c3a1','#dfc892','#8acdd5','#6d94d0','#b5bdc8'])
  });
  const p=(role,d)=>({role,d}),c=(role,r,cx=0,cy=0)=>({role,r,cx,cy});
  const facilities={
    shipyard:[p('frame','M -6 -6 -11 -11 M 6 -6 11 -11 M -6 6 -11 11 M 6 6 11 11 M -4 0 H 4 M 0 -4 V 4'),p('glyph','M -7 -4 -4 -7 H 4 L 7 -4 V 4 L 4 7 H -4 L -7 4 Z M -5 -3 V 3 L -3 5 H 3 L 5 3 V -3 L 3 -5 H -3 Z'),c('core',2.6)],
    construction:[p('frame','M -4 -8 -8 -12 M 4 -8 8 -12 M -5 -5 H -10 M 5 -5 H 10 M -2 0 V 12 H 2 V 0 M -7 4 H 7 M -7 9 H 7'),p('glyph','M -5 -8 -3 -10 H 3 L 5 -8 V -2 L 3 0 H -3 L -5 -2 Z M -3 -7 V -3 L -2 -2 H 2 L 3 -3 V -7 L 2 -8 H -2 Z'),p('glyph','M -8 3 H -4 V 5 H -8 Z M 4 3 H 8 V 5 H 4 Z M -7 8 H -4 V 10 H -7 Z M 4 8 H 7 V 10 H 4 Z'),c('core',1.7,0,-5)],
    station:[p('frame','M -5 0 H 5 M 0 -5 V 5'),p('glyph','M -2 -4 -2 -8 0 -11 2 -8 2 -4 Z M 4 -2 8 -2 11 0 8 2 4 2 Z M 2 4 2 8 0 11 -2 8 -2 4 Z M -4 2 -8 2 -11 0 -8 -2 -4 -2 Z'),c('core',2.7)]
  };
  const rocks=['M -7 -3 -4 -7 2 -8 6 -4 8 1 4 6 -2 7 -7 3 Z','M -8 -1 -6 -6 -1 -7 3 -5 7 -3 6 3 2 7 -4 6 -7 3 Z','M -7 -5 -2 -7 4 -6 7 -1 5 5 0 7 -5 5 -8 0 Z','M -8 -3 -3 -7 1 -6 5 -7 8 -2 6 4 1 6 -5 7 -7 2 Z'];
  const rockParts=id=>[p('glyph',rocks[id%rocks.length]),p('facet','M -5 -2 -2 -5 2 -4 M 2 5 5 2'),c('crater',1.7,-2,0),c('crater',1,3,2)];
  const collectible=[p('glyph','M 0 -10 3 -3 10 0 3 3 0 10 -3 3 -10 0 -3 -3 Z'),p('frame','M 8 -11 V -5 M 5 -8 H 11')];
  const rotation=(icon,id)=>icon==='station'?18:icon==='asteroid'?Math.floor(id/rocks.length)%8*45:0;
  function svgParts(parts,prefix){return parts.map(part=>part.d?`<path class="${prefix}-${part.role}" fill-rule="evenodd" d="${part.d}"/>`:`<circle class="${prefix}-${part.role}" r="${part.r}" cx="${part.cx}" cy="${part.cy}"/>`).join('');}
  const svgStation=type=>`<g class="map-station-silhouette" data-marker-shape="${type}" aria-hidden="true" transform="rotate(${rotation(type,0)})">${svgParts(facilities[type]||facilities.station,'map-station')}</g>`;
  const svgAsteroid=id=>`<g class="map-survey-silhouette" aria-hidden="true" transform="rotate(${rotation('asteroid',id)})">${svgParts(rockParts(id),'map-survey')}</g>`;
  const svgCollectible=()=>`<g class="map-collectible-silhouette" data-marker-shape="collectible" aria-hidden="true">${svgParts(collectible,'map-collectible')}</g>`;
  const planetColor=id=>colors.planets[id]||'#9cbdcf';
  function color(icon,point={}){return icon==='collectible'?colors.collectible:colors.facilities[icon]||(icon==='asteroid'?colors.minerals[point.type]||colors.minerals.unknown:point.color||planetColor(point.bodyId));}
  const paths=new Map();
  function paint(ctx,icon,point={}){
    const tint=color(icon,point),selected=!!point.selected,parts=icon==='asteroid'?rockParts(point.id||0):icon==='collectible'?collectible:facilities[icon];
    ctx.save();ctx.lineJoin='round';ctx.lineCap='round';ctx.rotate(rotation(icon,point.id||0)*Math.PI/180);
    if(!parts){
      ctx.beginPath();ctx.arc(0,0,icon==='star'?7:5,0,Math.PI*2);ctx.fillStyle=point.known===false?'#061a29':selected?'#e5fff4':tint;ctx.strokeStyle=selected&&point.known!==false?'#e5fff4':tint;ctx.lineWidth=1;ctx.fill();ctx.stroke();
    }else for(const part of parts){
      const rock=icon==='asteroid';
      ctx.lineWidth=part.role==='frame'?1.45:part.role==='core'||part.role==='crater'?.65:part.role==='facet'?.8:rock?1.3:1.15;
      ctx.strokeStyle=selected&&['glyph','frame'].includes(part.role)?'#e6fff7':part.role==='core'?'#e4f7f4':tint;
      ctx.fillStyle=part.role==='core'?tint:part.role==='crater'?'#101a20':icon==='collectible'?selected?'#574565':'#30283d':selected?rock?'#415951':'#496776':rock?'#29343b':'#24363b';
      ctx.globalAlpha=part.role==='facet'?.5:1;
      if(part.d){if(!paths.has(part.d))paths.set(part.d,new Path2D(part.d));const path=paths.get(part.d);if(!['frame','facet'].includes(part.role))ctx.fill(path,'evenodd');ctx.stroke(path);}
      else{ctx.beginPath();ctx.arc(part.cx,part.cy,part.r,0,Math.PI*2);ctx.fill();ctx.stroke();}
    }
    ctx.restore();
  }
  function ring(ctx,radius=15,width=1.3){ctx.save();ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.strokeStyle=selectionColor;ctx.lineWidth=width;ctx.setLineDash([2,2]);ctx.stroke();ctx.restore();}
  window.nativeMapMarkers=Object.freeze({colors,selectionColor,svgStation,svgAsteroid,svgCollectible,planetColor,color,paint,ring});
})();
