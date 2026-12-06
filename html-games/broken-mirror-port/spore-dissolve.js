/* Small, prewarmed ship-only dissolve. No gameplay state or physical fragments. */
(() => {
  'use strict';
  const size=320,prepared=new WeakMap(),stats={prepared:0,uploads:0,draws:0,fallbackDraws:0,readbacks:0},canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const vertex=`
    attribute vec2 corner;
    uniform vec2 hullSize;
    uniform float yaw,roll;
    varying vec2 uv;
    void main(){
      vec2 p=corner*hullSize;float c=cos(roll),s=sin(roll);
      vec3 twisted=vec3(p.x*c,p.y,p.x*s+p.y*.10*s);
      vec2 projected=twisted.xy*(300./(300.+twisted.z));
      vec2 q=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*projected;
      gl_Position=vec4(q/160.*vec2(1.,-1.),0.,1.);uv=corner+.5;
    }`;
  const fragment=`
    precision highp float;
    uniform sampler2D artwork;
    uniform float progress,roll;
    varying vec2 uv;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);}
    void main(){
      vec4 art=texture2D(artwork,uv);if(art.a<.004)discard;
      float field=.32*uv.y+.20*noise(uv*vec2(8.,18.))+.48*noise(uv*vec2(45.,100.));
      float cut=mix(-.12,1.12,progress);
      float keep=1.-smoothstep(field-.018,field+.018,cut);
      float edge=(1.-smoothstep(.008,.085,abs(field-cut)))*step(.005,progress)*step(progress,.995);
      float shade=.48+.52*abs(cos(roll));
      vec3 body=min(vec3(1.),art.rgb*1.35)*keep*shade;
      vec3 energy=vec3(.22,.85,1.)*edge*art.a*1.4;
      float alpha=art.a*max(keep,edge*.95);
      gl_FragColor=vec4(min(vec3(alpha),body+energy),alpha);
    }`;
  let gl=null,program=null,uniforms=null,lost=false;
  try{
    gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,premultipliedAlpha:true,preserveDrawingBuffer:true});
    if(gl){
      const compile=(type,source)=>{const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));return shader;};
      const v=compile(gl.VERTEX_SHADER,vertex),f=compile(gl.FRAGMENT_SHADER,fragment);program=gl.createProgram();gl.attachShader(program,v);gl.attachShader(program,f);gl.linkProgram(program);gl.deleteShader(v);gl.deleteShader(f);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-.5,-.5,.5,-.5,-.5,.5,-.5,.5,.5,-.5,.5,.5]),gl.STATIC_DRAW);
      const a=gl.getAttribLocation(program,'corner');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);
      uniforms=Object.fromEntries(['hullSize','yaw','roll','progress','artwork'].map(key=>[key,gl.getUniformLocation(program,key)]));
      gl.uniform1i(uniforms.artwork,0);gl.viewport(0,0,size,size);gl.clearColor(0,0,0,0);
      canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;});
    }
  }catch(_){gl=null;}
  const fract=x=>x-Math.floor(x),random=(x,y)=>fract(Math.sin(x*127.1+y*311.7)*43758.5453);
  function noise(x,y){const ix=Math.floor(x),iy=Math.floor(y),u=fract(x),v=fract(y),a=u*u*(3-2*u),b=v*v*(3-2*v);return (random(ix,iy)*(1-a)+random(ix+1,iy)*a)*(1-b)+(random(ix,iy+1)*(1-a)+random(ix+1,iy+1)*a)*b;}
  const field=(x,y)=>.32*y+.20*noise(x*8,y*18)+.48*noise(x*45,y*100);
  function prepare(asset){
    if(!asset?.art||prepared.has(asset))return prepared.get(asset);
    const art=asset.art,w=art.width||art.naturalWidth,h=art.height||art.naturalHeight;if(!(w>0&&h>0))return null;
    const sample=document.createElement('canvas');sample.width=96;sample.height=216;
    const g=sample.getContext('2d',{willReadFrequently:true});g.drawImage(art,0,0,96,216);
    let pixels;try{pixels=g.getImageData(0,0,96,216).data;stats.readbacks++;}catch(_){pixels=null;}
    const seeds=[];
    for(let y=2;y<216;y+=3)for(let x=2;x<96;x+=3){
      if(pixels&&pixels[(y*96+x)*4+3]<90)continue;
      seeds.push({x:x/96-.5,y:y/216-.5,field:field(x/96,y/216),seed:random(x,y)});
    }
    const points=[];for(let i=0;i<Math.min(280,seeds.length);i++)points.push(seeds[Math.floor(i*seeds.length/Math.min(280,seeds.length))]);
    const record={points,tiles:[],texture:null};
    for(let y=0;y<22;y++)for(let x=0;x<10;x++)record.tiles.push({x:x/10,y:y/22,value:field((x+.5)/10,(y+.5)/22)});
    if(gl&&!lost){
      record.texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,record.texture);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,art);
      for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
      for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
      stats.uploads++;
    }
    prepared.set(asset,record);stats.prepared++;
    // Warm the real program before a key press can need its first hull draw.
    if(record.texture){surface(asset,{width:37,height:83});gl.finish();}
    return record;
  }
  function surface(asset,{width,height,angle=0,roll=0,progress=0}){
    const record=prepared.get(asset);if(!record?.texture||!gl||lost)return null;
    const extent=Math.hypot(width,height)*1.45;
    gl.useProgram(program);gl.bindTexture(gl.TEXTURE_2D,record.texture);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniforms.hullSize,width/extent*size,height/extent*size);gl.uniform1f(uniforms.yaw,angle);gl.uniform1f(uniforms.roll,roll);gl.uniform1f(uniforms.progress,Math.max(0,Math.min(1,progress)));
    gl.drawArrays(gl.TRIANGLES,0,6);stats.draws++;return {canvas,extent};
  }
  function draw(ctx,asset,{x=0,y=0,width,height,angle=0,roll=0,progress=0,alpha=1}){
    const record=prepared.get(asset);if(!record||alpha<=0)return false;
    const plate=surface(asset,{width,height,angle,roll,progress});
    ctx.save();ctx.globalAlpha*=alpha;
    if(plate)ctx.drawImage(plate.canvas,x-plate.extent/2,y-plate.extent/2,plate.extent,plate.extent);
    else{
      // Fragmented source tiles keep the hull visibly dissolving on 2D-only devices.
      ctx.translate(x,y);ctx.rotate(angle);ctx.scale(Math.cos(roll),1);const art=asset.art,sw=art.width||art.naturalWidth,sh=art.height||art.naturalHeight,cut=-.12+1.24*progress;
      for(const tile of record.tiles)if(tile.value>=cut)ctx.drawImage(art,tile.x*sw,tile.y*sh,sw/10,sh/22,(tile.x-.5)*width,(tile.y-.5)*height,width/10+.2,height/22+.2);
      stats.fallbackDraws++;
    }
    ctx.restore();return true;
  }
  window.nativeSporeDissolve=Object.freeze({prepare,draw,surface,record:asset=>prepared.get(asset),snapshot:()=>({...stats,renderer:gl&&!lost?'webgl':'canvas',size})});
})();
