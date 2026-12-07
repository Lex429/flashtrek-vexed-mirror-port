"""Check showcase baseline pixels and the enhanced cloak's owner readability.

Use --reference http://127.0.0.1:7788 to audit the user's actual reference.
The default uses the imported source so this check also runs without that server.
"""
import argparse
import base64
import functools
import hashlib
import http.server
import json
import os
from pathlib import Path
import threading
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'test-results/cloak-showcase'
OUT.mkdir(parents=True,exist_ok=True)
parser=argparse.ArgumentParser()
parser.add_argument('--reference')
args=parser.parse_args()
shared=ROOT/'html-games/flashtrek-broken-mirror'
local=(shared/'cinematic-cloak.js').read_text(encoding='utf-8')
signatures=(shared/'cloak-signatures.js').read_text(encoding='utf-8')
renderer=local.replace('window.CinematicCloakRenderer=','window.CinematicCloak=')
if args.reference:
    def read(name):
        with urlopen(args.reference.rstrip('/')+'/html-games/flashtrek-broken-mirror/'+name,timeout=15) as response:
            return response.read().decode('utf-8').replace('\r\n','\n')
    renderer=read('cinematic-cloak.js')
    assert read('cloak-signatures.js')==signatures,'Imported signatures differ from installed showcase'

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory=str(ROOT)))
threading.Thread(target=server.serve_forever,daemon=True).start()
report={'passed':False,'errors':[],'reference':args.reference or 'imported showcase source',
        'rendererSha256':hashlib.sha256(renderer.encode()).hexdigest()}
try:
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,channel=os.environ.get('BROWSER_CHANNEL','msedge'))
        page=browser.new_page(viewport={'width':1440,'height':1000})
        page.on('pageerror',lambda e:report['errors'].append(str(e)))
        page.on('response',lambda r:report['errors'].append(f'{r.status} {r.url}') if r.status>=400 else None)
        page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
        page.wait_for_function('()=>!!window.CinematicCloakRenderer&&!!window.nativeShipEffects&&!!window.vexedFlightAssets',timeout=120000)
        page.evaluate('''({renderer,signatures})=>{
          const reference={starterShips};Function('window',signatures)(reference);Function('window',renderer)(reference);
          window.__referenceCloak=reference.CinematicCloak;
          for(const name of ['set','reset','snapshot'])if(__referenceCloak[name].toString()!==CinematicCloakRenderer[name].toString())throw Error('Showcase timing changed: '+name);
        }''',{'renderer':renderer,'signatures':signatures})
        cases=page.evaluate('''async()=>{
          const cases=[];
          const canvas=()=>{const c=document.createElement('canvas');c.width=960;c.height=640;const g=c.getContext('2d');
            const gradient=g.createLinearGradient(0,0,960,640);gradient.addColorStop(0,'#071927');gradient.addColorStop(.5,'#274663');gradient.addColorStop(1,'#160b29');g.fillStyle=gradient;g.fillRect(0,0,960,640);
            for(let i=0;i<120;i++){g.fillStyle=i%3?'#b6c6e4':'#f7e2b1';g.fillRect((i*137)%958,(i*73)%638,2,2);}g.setTransform(1.1,0,0,1.1,17,9);return c;};
          for(const id of [7,29,39,44])for(const health of [100,40]){
            const s={system:43,shipType:id,x:1200,y:-500,angle:.63,hull:100,shields:0,speed:0,antimatter:80,phase:'flight',shipSimulation:{version:1,seconds:0}};
            const maximum=nativeShipDefinitions.forEntity(s).hull;s.hull=maximum*health/100;
            const art=await vexedFlightAssets.loadShip(id,s.hull,{showcase:true,visible:true});if(!art)throw Error('Missing artwork '+id);
            const ratio=art.width/art.height,width=Math.min(260,260*ratio),dimensions={width,height:width/ratio};
            for(const zoom of [1,.65])for(const [target,progress]of [[true,.2],[true,.55],[true,1],[false,.5],[false,1]]){
              s.cloak={active:!target,change:null};
              const owner=nativeShipCloak.presentation(s);__referenceCloak.set(owner,target,0);
              const tr=owner.cloakTransition,time=tr.duration*progress;s.shipSimulation.seconds=time/1000;
              s.cloak={active:target,change:{from:tr.from,to:tr.to,at:0,duration:tr.duration/1000}};
              const pose=nativeShipDefinitions.describe(s),view={ship:{x:1165,y:-480},cx:430,cy:290,w:960,h:640,zoom,dimensions,asset:art,appearance:{light:{x:-.3,y:-.8}},cloakPresentation:{enhanced:false,visibility:.018}};
              const actual=canvas(),expected=canvas(),before=JSON.stringify(s);
              nativeShipEffects.paintShip(actual.getContext('2d'),pose,view);
              __referenceCloak.render(expected.getContext('2d'),{owner,time,layout:{x:view.cx+(pose.x-view.ship.x)*zoom,y:view.cy+(pose.y-view.ship.y)*zoom,w:dimensions.width*zoom,h:dimensions.height*zoom},angle:pose.heading+Math.PI/2,
                paint:g=>{const saved=s.cloak;s.cloak=null;try{nativeShipEffects.paintShip(g,pose,{...view,cloak:true,bodyOnly:true});}finally{s.cloak=saved;}}});
              const a=actual.getContext('2d').getImageData(0,0,960,640).data,b=expected.getContext('2d').getImageData(0,0,960,640).data;
              let different=0,maximumDifference=0;for(let i=0;i<a.length;i++){if(a[i]!==b[i])different++;maximumDifference=Math.max(maximumDifference,Math.abs(a[i]-b[i]));}
              const snapshot=CinematicCloakRenderer.snapshot(nativeShipCloak.presentation(s),time);
              const item={ship:id,health,zoom,target,progress,different,maximumDifference,signature:snapshot.signature.name,phase:snapshot.phase,readOnly:before===JSON.stringify(s)};
              if(id===7&&health===100&&zoom===1&&target&&progress===.55){window.__cloakActual=actual.toDataURL();window.__cloakExpected=expected.toDataURL();}
              if(different||!item.readOnly)throw Error(JSON.stringify(item));cases.push(item);
            }
          }
          return cases;
        }''')
        readability=page.evaluate('''async()=>{
          const results=[];
          for(const id of [7,29,39,44]){
            const s={system:43,shipType:id,x:0,y:0,angle:.36,hull:100,shields:0,speed:0,phase:'flight',shipSimulation:{version:1,seconds:3}};
            s.hull=nativeShipDefinitions.forEntity(s).hull;
            const art=await vexedFlightAssets.loadShip(id,s.hull,{showcase:true,visible:true}),ratio=art.width/art.height,width=Math.min(260,260*ratio);
            const view={ship:{x:0,y:0},cx:320,cy:250,w:640,h:500,dimensions:{width,height:width/ratio},asset:art,appearance:{light:{x:-.3,y:-.8}}};
            const blank=()=>{const c=document.createElement('canvas');c.width=640;c.height=500;const g=c.getContext('2d');g.fillStyle='#091521';g.fillRect(0,0,640,500);for(let i=0;i<60;i++){g.fillStyle=i%2?'#67829c':'#d1e2f4';g.fillRect(i*127%638,i*71%498,2,2);}return c;};
            const background=blank().getContext('2d').getImageData(0,0,640,500).data;
            s.cloak={active:true,change:{from:0,to:1,at:0,duration:1.6}};
            const pose=nativeShipDefinitions.describe(s),before=JSON.stringify(s);
            const paint=extra=>{const c=blank();nativeShipEffects.paintShip(c.getContext('2d'),pose,{...view,...extra});return c;};
            const self=paint({}),other=paint({cloakPresentation:CinematicCloakRenderer.appearance(false)}),legacy=paint({cloakPresentation:{enhanced:false,visibility:.018}});
            const contrast=c=>{const pixels=c.getContext('2d').getImageData(0,0,640,500).data;let total=0;for(let i=0;i<pixels.length;i+=4)for(let j=0;j<3;j++)total+=Math.abs(pixels[i+j]-background[i+j]);return total;};
            const solid=s.cloak;s.cloak=null;const visible=paint({});s.cloak=solid;
            const stats={ship:id,self:contrast(self),other:contrast(other),visible:contrast(visible),readOnly:before===JSON.stringify(s),frozenPixels:self.toDataURL()===paint({}).toDataURL()};
            if(stats.self<stats.other*1.4||stats.self>stats.visible*.65||!stats.readOnly||!stats.frozenPixels)throw Error(JSON.stringify(stats));
            s.shipSimulation.seconds+=.45;stats.shimmerMoves=self.toDataURL()!==paint({}).toDataURL();if(!stats.shimmerMoves)throw Error('Shimmer stopped '+id);
            s.shipSimulation.seconds=.8;s.cloak.change.duration=1.6;
            const animated=paint({}),expected=blank(),owner=nativeShipCloak.presentation(s),look=CinematicCloakRenderer.appearance(true);
            CinematicCloakRenderer.render(expected.getContext('2d'),{owner,time:800,...look,layout:{x:320,y:250,w:view.dimensions.width,h:view.dimensions.height},angle:pose.heading+Math.PI/2,
              paint:g=>{const saved=s.cloak;s.cloak=null;try{nativeShipEffects.paintShip(g,pose,{...view,cloak:true,bodyOnly:true});}finally{s.cloak=saved;}}});
            stats.enhancedIntegrationMatches=animated.toDataURL()===expected.toDataURL();if(!stats.enhancedIntegrationMatches)throw Error(JSON.stringify(stats));
            // The ordinary NPC presentation keeps the subtle camouflage floor.
            s.playerOwned=false;pose.category='civilian';const npc=paint({});s.playerOwned=true;const owned=paint({});delete s.playerOwned;pose.category='player';
            stats.npcUsesOtherStyle=npc.toDataURL()===paint({cloakPresentation:CinematicCloakRenderer.appearance(false)}).toDataURL();
            stats.ownedUsesSelfStyle=owned.toDataURL()===animated.toDataURL();
            if(!stats.npcUsesOtherStyle||!stats.ownedUsesSelfStyle)throw Error(JSON.stringify(stats));
            if(id===7){window.__cloakSelf=self.toDataURL();window.__cloakOther=other.toDataURL();window.__cloakBefore=legacy.toDataURL();window.__cloakEnhanced=animated.toDataURL();}
            results.push(stats);
          }
          return results;
        }''')
        for name,key in [('game-cloaking.png','__cloakActual'),('showcase-cloaking.png','__cloakExpected')]:
            (OUT/name).write_bytes(base64.b64decode(page.evaluate(key).split(',')[1]))
        for name,key in [('self-cloaked.png','__cloakSelf'),('other-cloaked.png','__cloakOther'),('before-cloaked.png','__cloakBefore'),('enhanced-cloaking.png','__cloakEnhanced')]:
            (OUT/name).write_bytes(base64.b64decode(page.evaluate(key).split(',')[1]))
        assert len(cases)==80,cases
        assert not report['errors'],report['errors']
        report.update(passed=True,exactPixelComparisons=len(cases),comparisons=cases,
                      includesRotationZoomAndCanvasTransform=True,includesDamagedFlickerAndDecloak=True,readability=readability)
        browser.close()
finally:
    server.shutdown()
    (OUT/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps({key:value for key,value in report.items() if key!='comparisons'}))
