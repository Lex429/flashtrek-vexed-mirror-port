/* Rank presentation data and compositions of the unchanged, original game artwork. */
(()=>{
 'use strict';
 const assetBase=new URL('startup/',document.currentScript.src);
 const assets=Object.freeze({skull:new URL('menu-skull.png',assetBase).href,flash:new URL('flash-trek.png',assetBase).href,mirror:new URL('vexed-mirror.png',assetBase).href});
 const themes=Object.freeze([
  {level:1,id:'gunmetal',name:'Cold steel',accent:'#aab9c7',secondary:'#52677e',highlight:'#e0eaf2',shadow:'#14212a'},
  {level:2,id:'ice',name:'Ice blade',accent:'#79c9ff',secondary:'#b5eeff',highlight:'#effaff',shadow:'#072234'},
  {level:3,id:'cyan',name:'Reactor cyan',accent:'#34f0f2',secondary:'#368dff',highlight:'#dcffff',shadow:'#03272d'},
  {level:4,id:'violet',name:'Void plasma',accent:'#ad79ff',secondary:'#e09dff',highlight:'#f1e4ff',shadow:'#160b2d'},
  {level:5,id:'crimson',name:'Crimson chrome',accent:'#ff3654',secondary:'#bd174e',highlight:'#ffd5dc',shadow:'#240711'},
  {level:6,id:'obsidian',name:'Obsidian core',accent:'#e8f8ff',secondary:'#ff173f',highlight:'#ffffff',shadow:'#0c101b'}
 ].map(Object.freeze));
 const get=level=>themes[Math.max(0,Math.min(5,(Math.trunc(Number(level))||1)-1))];
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 function apply(element,level){
  const theme=get(level);element.dataset.rank=String(theme.level);element.dataset.theme=theme.id;
  for(const key of ['accent','secondary','highlight','shadow'])element.style.setProperty('--rank-'+key,theme[key]);
  element.style.setProperty('--rank-rgb',rgb(theme.accent).join(','));element.style.setProperty('--rank-secondary-rgb',rgb(theme.secondary).join(','));
  return theme;
 }
 function grade(theme,key,wordmark=false){
  const mid=rgb(theme.accent).map(v=>v/255),light=rgb(theme.highlight).map(v=>v/255);
  const low=wordmark?.58:.20,high=wordmark?.78:.54,lift=wordmark?.08:0;
  return `<filter id="${key}-grade" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="0"/><feComponentTransfer>${['R','G','B'].map((c,i)=>`<feFunc${c} type="table" tableValues="0 ${(low*mid[i]+lift).toFixed(3)} ${(high*mid[i]+.08).toFixed(3)} ${light[i].toFixed(3)}"/>`).join('')}</feComponentTransfer></filter>`;
 }
 function emblem(level,key,small=false){
  const t=get(level),n=t.level,glow=n===1?.04:.20+n*.09;
  const chevrons=Array.from({length:Math.max(0,n-1)},(_,i)=>{
   const y=103+i*22;return `<path d="m46 ${y} 20 11v10l-20-11zm208 0-20 11v10l20-11z" fill="${t.accent}" opacity="${.3+i*.1}"/>`;
  }).join('');
  return `<svg class="rank-skull" viewBox="${small?'62 91 176 220':'0 0 300 360'}" role="img" aria-label="Rank ${n}, skull and sword insignia"><defs>${grade(t,key)}<linearGradient id="${key}-metal" x1="30" y1="25" x2="260" y2="330" gradientUnits="userSpaceOnUse"><stop stop-color="${t.highlight}"/><stop offset=".24" stop-color="${t.shadow}"/><stop offset=".49" stop-color="${t.accent}"/><stop offset=".56" stop-color="#151b23"/><stop offset=".82" stop-color="${t.secondary}"/><stop offset="1" stop-color="${t.highlight}"/></linearGradient><filter id="${key}-glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="3.2"/></filter></defs>
   <path d="m150 27 76 32 30 78-22 124-84 67-84-67-22-124 30-78z" fill="${t.shadow}" fill-opacity=".36" stroke="url(#${key}-metal)" stroke-width="${1.2+n*.28}"/>
   <path d="m150 40 66 28 27 72-21 114-72 58-72-58-21-114 27-72z" fill="#030609" fill-opacity=".70" stroke="${t.accent}" stroke-opacity=".25"/>
   ${n>=3?`<path d="m69 89-33 28 15 125 33 35-14-72zM231 89l33 28-15 125-33 35 14-72z" fill="${t.shadow}" stroke="url(#${key}-metal)" stroke-width="1.5"/>`:''}
   ${n>=4?`<g fill="none" stroke="${t.secondary}" stroke-opacity=".48"><path d="m39 136-11 27 13 17-5 31 17 23m208-98 11 27-13 17 5 31-17 23"/><path d="M82 58 116 39m68 0 34 19" stroke-width="2"/></g>`:''}
   ${n>=5?`<path d="m27 122 12-25 9 55-9 58zm246 0-12-25-9 55 9 58z" fill="${t.secondary}" fill-opacity=".55"/>`:''}
   ${n===6?`<g fill="none" stroke="${t.secondary}" stroke-width="1.4"><path d="M89 31 53 49 28 100m183-69 36 18 25 51M36 270l53 51m175-51-53 51"/><circle cx="150" cy="178" r="122" stroke-dasharray="9 30" stroke-opacity=".7"/></g>`:''}
   ${chevrons}
   <svg x="96" y="11" width="108" height="338" viewBox="428 0 400 1254"><image data-rank-logo href="${assets.skull}" width="1254" height="1254" filter="url(#${key}-grade)"/></svg>
   <g class="rank-core-light" opacity="${glow}" fill="${t.secondary}"><g filter="url(#${key}-glow)"><ellipse cx="129" cy="173" rx="8" ry="4.5"/><ellipse cx="170" cy="173" rx="8" ry="4.5"/><path d="M148 223h4v105h-4z"/></g><ellipse cx="129" cy="173" rx="3.4" ry="1.8"/><ellipse cx="170" cy="173" rx="3.4" ry="1.8"/></g>
   <g fill="${t.accent}">${Array.from({length:n},(_,i)=>`<path d="m${150+(i-(n-1)/2)*9} 326 2 3-2 3-2-3z"/>`).join('')}</g></svg>`;
 }
 function brand(level,key){
  const t=get(level);
  return `<svg class="rank-wordmarks" viewBox="0 0 360 112" role="img" aria-label="Flash Trek: Vexed Mirror"><defs>${grade(t,key,true)}</defs><svg x="55" y="0" width="250" height="66" viewBox="33 78 2113 561"><image data-rank-wordmark="flash" href="${assets.flash}" width="2172" height="724" filter="url(#${key}-grade)"/></svg><svg x="6" y="73" width="348" height="41" viewBox="18 241 2135 252"><image data-rank-wordmark="mirror" href="${assets.mirror}" width="2172" height="724" filter="url(#${key}-grade)"/></svg></svg>`;
 }
 let prepared;
 const prepare=()=>prepared||=Promise.all(Object.values(assets).map(src=>{const image=new Image();image.src=src;return image.decode();}));
 window.nativeShipyardRanks=Object.freeze({themes,get,apply,emblem,brand,prepare,assets});
})();
