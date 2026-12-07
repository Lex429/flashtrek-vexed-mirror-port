"""Real keyboard input before/after a ram, speed/offset torque and native rendering."""
import functools
import http.server
import json
import math
import os
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT/'test-results'/'impact-controls'
OUTPUT.mkdir(parents=True, exist_ok=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

server = None
if len(sys.argv) > 1:
    base = sys.argv[1].rstrip('/')
else:
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
errors, failed = [], []
try:
    with sync_playwright() as p:
        channel = os.environ.get('BROWSER_CHANNEL', 'msedge')
        browser = p.chromium.launch(headless=True, **({'channel': channel} if channel else {}))
        host = browser.new_page(viewport={'width': 1280, 'height': 850})
        page = host
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('response', lambda response: failed.append(response.url)
                if response.status >= 400 and '/html-games/broken-mirror-port/' in response.url else None)
        page.add_init_script('''(()=>{
          // Hold the independent physical service with RAF, so real key events
          // cannot be consumed between the fixture's synthetic display frames.
          Object.defineProperty(window,'nativeSimulationFrame',{configurable:true,set(api){
            const descriptors=Object.getOwnPropertyDescriptors(api),create=api.createService,createHost=api.createHostTime;
            const fixtureTime=()=>window.__impactHold&&Number.isFinite(window.__impactStamp)?window.__impactStamp:performance.now();
            descriptors.createHostTime={...descriptors.createHostTime,value:options=>{
              const host=createHost({...options,now:fixtureTime});
              return Object.freeze({...host,checkpoint:time=>host.checkpoint(window.__impactHold?fixtureTime():time)});
            }};
            descriptors.createService={...descriptors.createService,value:options=>create({...options,postTask:service=>{
              if(window.__impactHold)window.__impactService=service;
              else setTimeout(()=>{if(window.__impactHold)window.__impactService=service;else service();},0);
            }})};
            Object.defineProperty(window,'nativeSimulationFrame',{configurable:true,writable:true,value:Object.defineProperties({},descriptors)});
          }});
          const raf=requestAnimationFrame;window.requestAnimationFrame=fn=>raf(t=>{
            if(fn.name==='draw'){window.__impactDraw=fn;window.__impactStamp=t;if(window.__impactHold)return;}
            fn(t);
          });
        })();''')
        if '--hub' in sys.argv:
            host.goto(base+'/games.html?game=broken-mirror-port')
            page = host.locator('#gameFrame').element_handle().content_frame()
        else:
            page.goto(base+'/html-games/broken-mirror-port/index.html')
        page.locator('[data-menu="dev"]').click(timeout=30000)
        page.wait_for_function('()=>nativeNpcDev.getState()?.shipSimulation?.schedule&&window.__impactDraw&&nativeSolAsteroids.placements.length&&!nativeMenuTransition.snapshot().active')
        page.evaluate('window.__impactHold=true;window.requestAnimationFrame=()=>0')
        host.wait_for_timeout(100)
        page.evaluate(r'''()=>{
          // This fixture isolates keyboard/ram controls from the Dev cloud's
          // independent plasma forces, which can turn a clear hull passage.
          window.nativePlasmaVortices?.setEnabled(false);
          // Pay the startup world's accepted physical debt before cloning it.
          // Otherwise a few synthetic display frames may advance the ram by
          // hundreds of milliseconds while an old startup backlog is serviced.
          const initial=nativeNpcDev.getState(),debt=initial.shipSimulation.schedule.pendingSeconds,clock=nativeSimulation.seconds(initial);
          let turns=0;while(!nativeSimulationFrame.transitionReady(initial)&&turns++<1000){
            __impactDraw(__impactStamp);const service=window.__impactService;if(service){window.__impactService=null;service();}
          }
          if(!nativeSimulationFrame.transitionReady(initial))throw Error('Startup physical debt did not settle');
          window.__impactStartup={before:debt,after:initial.shipSimulation.schedule.pendingSeconds,advanced:nativeSimulation.seconds(initial)-clock};
          const copy=v=>JSON.parse(JSON.stringify(v));window.__impactBase=copy(nativeNpcDev.getState());
          const template=copy(__impactBase.solEconomy.freighters[0]);
          const check=(v,m)=>{if(!v)throw Error(m);};
          window.__impactCheck=check;
          // Real input/gate events checkpoint wall time between synthetic RAFs.
          // The next test RAF must follow that boundary, retaining saved debt.
          window.__impactTick=n=>{for(let i=0;i<n;i++){__impactStamp=Math.max(__impactStamp,nativeSimulationHost.snapshot().at);__impactStamp+=1000/60;__impactDraw(__impactStamp);const service=window.__impactService;if(service){window.__impactService=null;service();}}};
          window.__impactPlayer=(s,x,y)=>{const p=vexedSolFlight.shipPosition(s);s.x+=x-p.x;s.y+=y-p.y;};
          window.__impactActivate=(speed=null)=>{
            const s=copy(__impactBase);Object.assign(s,{system:1,localBody:3,x:6000,y:6000,angle:0,speed:0,vx:0,vy:0,landed:false,localCruise:null,arrivalApproach:null});
            for(const k of ['motionKick','motionSpin','pendingTransit'])delete s[k];
            s.civilianTraffic.ships=[];s.civilianTraffic.disputes=[];s.civilianTraffic.retaliations=[];s.solEconomy.freighters=[];
            s.minedAsteroids=nativeSolAsteroids.forSystem(1).map(r=>r.slotId);s.destroyedAsteroids=[];
            // Keep this ship/ship fixture clear of the physical Dev exhibit;
            // collectable contacts have their own real-key browser regression.
            s.collectables=nativeCollectables.catalog.map(item=>({id:item.id}));
            if(speed!==null){
              nativeShipDefinitions.register(s.shipType,{mass:1,geometry:{hull:{rx:5,ry:10},shield:{rx:20,ry:25}}});
              nativeShipDefinitions.register(10,{mass:12,geometry:{hull:{rx:12,ry:60},shield:{rx:24,ry:70}}});
              Object.assign(s,{angle:Math.PI/2,speed,vx:0,vy:speed,hull:1000,shields:1000,dimensions:{width:10,height:20}});__impactPlayer(s,40,-90);
              const tug=copy(template);for(const k of ['motionKick','motionSpin','lifeLeg','journey'])delete tug[k];
              Object.assign(tug,{x:0,y:0,previousX:0,previousY:0,heading:0,speed:0,vx:0,vy:0,phase:'waiting',hull:1000,shields:1000,lifeEventAt:1e8,dimensions:{width:24,height:120},tons:4});
              s.solEconomy.freighters=[tug];
            }
            nativeSaveStorage.write(s);resumeNativeGame();
            // Each restored world begins a new synthetic host clock. Keep its
            // saved physical debt; elapsed timestamps from the previous test
            // world are not active flight time in this newly loaded fixture.
            const restored=nativeNpcDev.getState(),pending=restored.shipSimulation.schedule.pendingSeconds,previousHost=nativeSimulationHost.snapshot();
            __impactStamp=Math.max(__impactStamp,previousHost.at,performance.now());
            nativeSimulationHost.reset(__impactStamp);
            check(restored.shipSimulation.schedule.pendingSeconds===pending,'Fixture host reset discarded saved physical debt');
            window.__impactActivation={stamp:__impactStamp,previousHostAt:previousHost.at,host:nativeSimulationHost.snapshot()};
            __impactTick(1);__impactActivation.debt=nativeNpcDev.getState().shipSimulation.schedule.pendingSeconds;return nativeNpcDev.getState();
          };
          window.__impactSnapshot=()=>{const s=nativeNpcDev.getState();return copy({x:s.x,y:s.y,angle:s.angle,speed:s.speed,vx:s.vx,vy:s.vy,kick:s.motionKick,spin:s.motionSpin,clock:nativeSimulation.seconds(s)});};
          __impactActivate();
        }''')

        def drive(key, frames):
            host.keyboard.down(key)
            page.evaluate('__impactTick('+str(frames)+')')
            host.keyboard.up(key)
            return page.evaluate('__impactSnapshot()')

        report = {'keys': {}, 'startupDebt': page.evaluate('__impactStartup')}
        # Real key events while rendering is deliberately held: release the tap
        # before any simulation step, then prove it is consumed once on resume.
        page.evaluate('__impactActivate()')
        host.keyboard.down('w');host.keyboard.up('w')
        page.evaluate('__impactTick(1)')
        tapped=page.evaluate('__impactSnapshot()')
        assert tapped['speed']>0,tapped
        page.evaluate('__impactTick(10)')
        coasted=page.evaluate('__impactSnapshot()')
        assert abs(coasted['speed']-tapped['speed'])<.001,(tapped,coasted)
        angle=coasted['angle']
        host.keyboard.down('a');host.keyboard.up('a')
        page.evaluate('__impactTick(1)')
        assert page.evaluate('__impactSnapshot().angle')<angle
        page.evaluate('__impactActivate()')
        host.keyboard.down('w');host.keyboard.up('w')
        page.evaluate('()=>{dispatchEvent(new Event("blur"));__impactTick(1);}')
        assert page.evaluate('__impactSnapshot().speed')==0
        report['betweenFrameTaps']={'thrust':True,'turn':True,'consumedOnce':True,'blurClearsPending':True}
        page.evaluate('__impactActivate()')
        page.locator('#devToolsBtn').click()
        page.locator('#galaxy-map-button').click()
        page.evaluate('__impactTick(1)')
        page.locator('#dev-galaxy-return').click()
        start = page.evaluate('__impactSnapshot()')
        up = drive('w', 60)
        right = drive('d', 30)
        stop = drive('x', 120)
        arrow_up = drive('ArrowUp', 60)
        left = drive('ArrowLeft', 30)
        arrow_right = drive('ArrowRight', 15)
        arrow_stop = drive('x', 120)
        assert up['speed'] > 0 and up['x'] > start['x']
        assert right['angle'] > up['angle']+.2
        assert stop['speed'] == 0
        assert arrow_up['speed'] > 0 and left['angle'] < arrow_up['angle']-.2
        assert arrow_right['angle'] > left['angle']+.2
        assert arrow_stop['speed'] == 0
        report['keys'] = {'W': up, 'D': right, 'X': stop, 'ArrowUp': arrow_up, 'ArrowLeft': left, 'ArrowRight': arrow_right, 'XAfterArrows': arrow_stop}

        page.evaluate('''()=>{
          const s=__impactActivate(40),t=s.solEconomy.freighters[0];
          Object.assign(s,{angle:0,speed:0,vx:0,vy:0});delete s.motionKick;delete s.motionSpin;__impactPlayer(s,5800,6000);
          Object.assign(t,{x:6000,y:5980,previousX:6000,previousY:5980,heading:0});
          const second=JSON.parse(JSON.stringify(t));Object.assign(second,{id:99999,y:6020,previousY:6020});s.solEconomy.freighters.push(second);
          window.__passStart=nativeShipTraffic.snapshot(s).contacts.length;
        }''')
        passage_start = page.evaluate('__impactSnapshot()')
        page.evaluate("async()=>{await nativeShipEffects.prepare(10,'tug');}")
        drive('w', 120)
        host.screenshot(path=str(OUTPUT/'hull-clear-shield-overlap.png'))
        passage_end = drive('w', 120)
        assert passage_end['x'] > 6200 and abs(passage_end['y']-passage_start['y']) < .01
        report['hullPassage'] = page.evaluate('''()=>{
          const s=nativeNpcDev.getState(),t=s.solEconomy.freighters;
          __impactCheck(nativeShipTraffic.snapshot(s).contacts.length===__passStart,'Shield overlap blocked the clear passage');
          __impactCheck(t.every(e=>e.x===6000&&!e.motionKick),'Clear passage pushed parked tugs');
          return {contacts:0,shieldOverlapAllowed:true,parkedTugs:t.length};
        }''')
        report['hullPassage'].update(start=passage_start, end=passage_end)

        impacts = []
        for speed in (40, 150):
            # Warm before releasing a moving ship: the independent simulation
            # service can otherwise complete the ram during artwork loading.
            page.evaluate('''async()=>{
              const s=nativeNpcDev.getState();await nativeShipEffects.prepare(s.shipType,'player');await nativeShipEffects.prepare(10,'tug');
            }''')
            page.evaluate('(speed)=>__impactActivate(speed)', speed)
            impact = page.evaluate('''(speed)=>{
              const s=nativeNpcDev.getState(),t=s.solEconomy.freighters[0];let steps=0;
              while((!t.motionSpin||!nativeShipTraffic.snapshot(s).contacts.length)&&steps++<600)__impactTick(1);
              __impactCheck(Math.abs(t.motionSpin?.velocity||0)>.01,'Actual keyboard-frame ram did not twist tug '+JSON.stringify({activation:__impactActivation,steps,player:__impactSnapshot(),tug:{x:t.x,y:t.y,vx:t.vx,vy:t.vy,spin:t.motionSpin},debt:s.shipSimulation.schedule.pendingSeconds,traffic:nativeShipTraffic.snapshot(s)}));
              return {speed,heading:t.heading,angularVelocity:t.motionSpin.velocity,vx:t.vx,vy:t.vy,cargo:t.tons,hull:t.hull,shields:t.shields};
            }''', speed)
            assert impact['cargo'] == 4 and impact['hull'] == 1000 and impact['shields'] == 1000
            impacts.append(impact)
        assert abs(impacts[1]['angularVelocity']) > abs(impacts[0]['angularVelocity'])*3
        assert impacts[1]['vy'] > impacts[0]['vy']*3
        report['impacts'] = impacts
        page.evaluate('''()=>{
          window.__impactFlashes=[];window.__contactPixels=[];const render=drawShowcaseShieldFlash,canvas=document.querySelector('#space'),ctx=canvas.getContext('2d'),arc=ctx.arc.bind(ctx);
          ctx.arc=(x,y,r,...args)=>{if(r>0&&r<=5){const m=ctx.getTransform(),p=new DOMPoint(x,y).matrixTransform(m);__contactPixels.push({x:p.x,y:p.y,radius:r*Math.hypot(m.a,m.b)});}return arc(x,y,r,...args);};
          window.drawShowcaseShieldFlash=(context,image,w,h,flash,...rest)=>{
            if(context===ctx)__impactFlashes.push(new DOMPoint(flash.x,flash.y).matrixTransform(context.getTransform()));
            return render(context,image,w,h,flash,...rest);
          };
          __impactTick(3);__impactFlashes=[];__contactPixels=[];__impactTick(1);
          const s=nativeNpcDev.getState(),t=s.solEconomy.freighters[0],d=nativeShipDefinitions.describe(s,t,{category:'tug'}),v=nativeShipEffects.snapshot(d),player=vexedSolFlight.shipPosition(s);
          __impactCheck(!!v.contact&&!v.flash,'Hull contact should show a local glint without a shield bubble');
          __impactCheck(__impactFlashes.length===0,'Physical contact painted the whole shield');
          const world=nativeCombatShots.worldPoint(d,v.contact),view=nativeView.measure(canvas),x=(view.w/2+world.x-player.x)*canvas.width/view.w,y=(view.h/2+world.y-player.y)*canvas.height/view.h;
          __impactCheck(__contactPixels.some(p=>Math.hypot(p.x-x,p.y-y)<2),'Twisting ship contact glint is detached from rendered hull');
          __impactCheck(__contactPixels.filter(p=>Math.hypot(p.x-x,p.y-y)<2).every(p=>p.radius<=3.001),'Contact glint grew too large at flight display scale');
        }''')
        host.screenshot(path=str(OUTPUT/'fast-off-center-contact.png'))
        page.evaluate('''()=>{const s=nativeNpcDev.getState();__impactPlayer(s,6000,6000);s.previousX=6000;s.previousY=6000;}''')
        coast_before = page.evaluate('__impactSnapshot()')
        page.evaluate('__impactTick(360)')
        coast_after = page.evaluate('__impactSnapshot()')
        # Free collision impulse settles; the commanded engine velocity remains.
        kick=coast_before.get('kick') or {}
        assert abs(coast_after['vx']-(coast_before['vx']-kick.get('vx',0))) < .051,(coast_before,coast_after)
        assert abs(coast_after['vy']-(coast_before['vy']-kick.get('vy',0))) < .051,(coast_before,coast_after)
        assert not coast_after.get('kick'),coast_after
        if coast_before.get('spin'):
            assert abs((coast_after.get('spin') or {}).get('velocity', 0)) < abs(coast_before['spin']['velocity'])*.0001
        report['handsOffAfterRealImpact'] = {'before': coast_before, 'afterSixSeconds': coast_after, 'engineVelocityPreserved': True,'collisionImpulseSettled': True}
        host.screenshot(path=str(OUTPUT/'hands-off-post-impact-coasting.png'))
        before = page.evaluate('__impactSnapshot()')
        thrust = drive('w', 30)
        steer = drive('a', 30)
        stopped = drive('x', 180)
        wrap = lambda angle: math.atan2(math.sin(angle), math.cos(angle))
        assert wrap(steer['angle']-thrust['angle']) < -.2
        kick_size = lambda sample: sum(abs(v) for k, v in (sample.get('kick') or {}).items() if k in ('vx', 'vy'))
        assert kick_size(thrust) <= kick_size(before), (before,thrust)
        assert stopped['speed'] == 0 and not stopped.get('kick')
        assert not stopped.get('spin') or abs(stopped['spin']['velocity']) < .0001
        report['afterRealImpact'] = {'before': before, 'thrust': thrust, 'steer': steer, 'stopped': stopped}
        assert not errors, errors
        assert not failed, failed
        report.update(javascriptErrors=errors, failedResponses=failed, passed=True)
        (OUTPUT/'browser-report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
        print(json.dumps(report, indent=2))
        browser.close()
finally:
    if server:
        server.shutdown()
