"""Play the complete eleven-ship prestige sequence through the real stereo sound mixer."""
import functools
import http.server
import json
import os
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'test-results/shipyard-audio'
OUT.mkdir(parents=True, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
errors = []
try:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, channel=os.environ.get('BROWSER_CHANNEL', 'msedge'))
        page = browser.new_page(viewport={'width': 1366, 'height': 768})
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('response', lambda r: errors.append(f'{r.status} {r.url}') if r.status >= 400 else None)
        page.add_init_script('''(()=>{
         window.__prestigeProbes=[];window.__prestigeSources=[];
         const compressor=AudioContext.prototype.createDynamicsCompressor,source=AudioContext.prototype.createBufferSource;
         AudioContext.prototype.createDynamicsCompressor=function(...args){
          const node=compressor.apply(this,args),connect=node.connect.bind(node),ctx=this;
          node.connect=(target,...rest)=>{
           if(target!==ctx.destination)return connect(target,...rest);
           const splitter=ctx.createChannelSplitter(2),silent=ctx.createGain();silent.gain.value=0;silent.connect(target);
           connect(splitter);
           for(let channel=0;channel<2;channel++){const analyser=ctx.createAnalyser();analyser.fftSize=2048;splitter.connect(analyser,channel);analyser.connect(silent);__prestigeProbes.push({channel,analyser,peak:0});}
           return connect(target,...rest);
          };return node;
         };
         AudioContext.prototype.createBufferSource=function(...args){
          const node=source.apply(this,args),start=node.start.bind(node);
          node.start=(...params)=>{__prestigeSources.push({channels:node.buffer.numberOfChannels,duration:node.buffer.duration});return start(...params);};return node;
         };
         setInterval(()=>{for(const p of __prestigeProbes){const data=new Float32Array(2048);p.analyser.getFloatTimeDomainData(data);for(const v of data)p.peak=Math.max(p.peak,Math.abs(v));}},8);
        })();''')
        page.goto(f'http://127.0.0.1:{server.server_port}/html-games/broken-mirror-port/index.html')
        page.wait_for_function('()=>window.nativeShipyardUnlocks&&document.querySelector("#startup").hidden', timeout=120000)
        page.locator('#menu-sound-toggle').click()
        page.locator('#menu-sound-toggle').click()
        page.evaluate('nativeGameSounds.ready()')
        pack=page.evaluate('''async()=>{const c=await fetch('assets/game-sounds/manifest.json').then(r=>r.json());return c.shipyardSoundPack;}''')
        assert pack['id']=='industrial-recordings-v5'
        page.evaluate('''async()=>{
         const owner=nativeShipConstruction,catalog=await fetch('../flashtrek-broken-mirror/showcase-assets/catalog.json').then(r=>r.json());
         const ships=owner.branches.flatMap(b=>owner.catalog({}).filter(h=>owner.requiredLevel(h)===3&&owner.blueprint(h).branch===b.id).map(h=>({id:h.id,name:h.name,price:h.price,role:owner.blueprint(h).role,branch:b.name,color:b.color,artwork:'../flashtrek-broken-mirror/showcase-assets/'+(h.artwork.frames[0]||catalog.ships.find(s=>s.id===h.id).frames[0])})));
         window.__prestigeShipCount=ships.length;
         const root=document.querySelector('#ship-construction');root.hidden=false;
         root.innerHTML='<section class="build-rank-cinematic"><div data-rank-content></div></section>';
         const state={system:1,hull:100};nativeGameSounds.attach(()=>state);document.body.classList.add('playing');
         __prestigeSources.length=0;for(const p of __prestigeProbes)p.peak=0;
         window.__prestigeSequence=nativeShipyardUnlocks.start({root:root.firstElementChild,from:2,rank:owner.facilities[2],ships,prepare:Promise.resolve()});
         let last=performance.now();const tick=at=>{__prestigeSequence.advance(Math.max(0,(at-last)/1000));last=at;if(!__prestigeSequence.snapshot().complete)requestAnimationFrame(tick);};requestAnimationFrame(tick);
        }''')
        page.wait_for_function('()=>__prestigeSequence.snapshot().complete', timeout=15000)
        page.wait_for_function('()=>nativeGameSounds.snapshot().active===0', timeout=5000)
        result = page.evaluate('''()=>({sounds:nativeGameSounds.snapshot(),sources:__prestigeSources,peaks:__prestigeProbes.map(p=>({channel:p.channel,peak:p.peak})),sequence:__prestigeSequence.snapshot()})''')
        cues = [c for c in result['sounds']['recent'] if c['group'] == 'shipyard']
        expected_unlocks = page.evaluate('__prestigeShipCount')
        assert len(cues) == expected_unlocks+3 and len(result['sources']) == expected_unlocks+3, result
        assert sum(c['kind'] == 'yardOnline' for c in cues) == 1
        assert sum(c['kind'] == 'yardComplete' for c in cues) == 1
        assert sum(c['kind'] == 'yardUnlock' for c in cues) == expected_unlocks
        assert len({c['variant'] for c in cues if c['kind'] == 'yardUnlock'}) == min(5,expected_unlocks)
        assert all(s['channels'] == 2 for s in result['sources'])
        assert result['sequence']['unlocked'] == expected_unlocks
        assert result['sequence']['rank']==3
        assert any(c['profile']=='yardOnlineRank3' for c in cues)
        assert not result['sounds']['failed'], result['sounds']['failed']
        assert all(.12 < p['peak'] < .95 for p in result['peaks']), result['peaks']
        page.evaluate('nativeGameSounds.shipyard("online")')
        assert page.evaluate('nativeGameSounds.snapshot().active') > 0
        page.evaluate('nativeMenuSounds.setEnabled(false)')
        assert page.evaluate('nativeGameSounds.snapshot().active') == 0
        assert not page.evaluate('nativeGameSounds.shipyard("complete")')
        page.evaluate('nativeMenuSounds.setEnabled(true);nativeGameSounds.shipyard("online");nativeGameSounds.stopShipyard()')
        assert page.evaluate('nativeGameSounds.snapshot().active') == 0
        profiles=[]
        for rank in range(1,7):
            profile=page.evaluate('''rank=>{nativeGameSounds.shipyard('online',{rank});const cue=nativeGameSounds.snapshot().recent.at(-1);nativeGameSounds.stopShipyard();return {profile:cue.profile,variant:cue.variant};}''',rank)
            assert profile['profile']=='yardOnlineRank'+str(rank),profile
            assert profile['variant']==('yardOnline' if rank==1 else 'yardOnlineRank'+str(rank)),profile
            profiles.append(profile);page.wait_for_timeout(45)
        assert not errors, errors
        report = {'passed': True, 'soundPack':pack['id'],'recordedSources':len(pack['sourceMaterial']),'decodedClips': len(result['sounds']['decoded']), 'stereoSources': len(result['sources']),
                  'unlockVariants': 5, 'completeSequence': True, 'channelPeaks': result['peaks'],
                  'rankAudioProfiles':profiles,'muteStopsPlayback': True, 'skipStopsPlayback': True, 'errors': errors}
        (OUT / 'report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
        print(json.dumps(report), flush=True)
        browser.close()
finally:
    server.shutdown()
