"""Build a short spore-drive rupture entirely from archived physical recordings."""
import argparse, importlib.util, json
from pathlib import Path
import numpy as np
spec=importlib.util.spec_from_file_location('shipyard_audio',Path(__file__).with_name('build-shipyard-audio.py'))
audio=importlib.util.module_from_spec(spec);spec.loader.exec_module(audio)
ASSETS,MANIFEST,RATE,SOURCE_META=audio.ASSETS,audio.MANIFEST,audio.RATE,audio.SOURCE_META
recordings,band,taper,suppress_whines,write_wave,read_wave,digest,metrics=(getattr(audio,k) for k in ['recordings','band','taper','suppress_whines','write_wave','read_wave','digest','metrics'])

def build():
 material=recordings();seconds=.78;mix=np.zeros((round(seconds*RATE),2));rng=np.random.default_rng(450)
 def sample(name,length,speed,offset,low,high):
  source=material[name][0];positions=offset*RATE+np.arange(round(length*RATE))*speed
  values=np.column_stack([np.interp(positions,np.arange(len(source)),source[:,c],left=0,right=0) for c in range(2)])
  values=band(values,low,high);values/=max(.01,np.quantile(np.abs(values),.995))
  return taper(values,attack=.002,release=.07)
 def add(values,at,gain,decay=0):
  start=round(at*RATE);count=min(len(values),len(mix)-start)
  envelope=np.exp(-np.arange(count)/RATE*decay)[:,None]
  mix[start:start+count]+=values[:count]*gain*envelope
 # Immediate steel rupture, low pressure collapse, then a second spatial crack.
 add(sample('hull',.30,.58,0,45,2200),0,.65,9)
 add(sample('blast',.76,.53,.04,28,360),0,.65,4)
 add(sample('door',.30,.64,.14,80,1800),.075,.32,8)
 add(sample('hatch',.26,.69,.08,90,2800),.115,.45,10)
 # Irregular recorded electrical grains avoid sustained musical or cute tones.
 for at in np.arange(.008,.42,.017):
  add(sample('arc',.04,float(rng.uniform(.47,.73)),float(rng.uniform(0,.7)),500,4600),float(at),.17*(1-at/.5))
 mix=suppress_whines(mix);mix=taper(np.tanh(mix*.9),attack=.002,release=.12)
 mix*=.68/max(.01,np.max(np.abs(mix)))
 target=ASSETS/'generated/spore-jump.wav';write_wave(target,mix)
 measured=metrics(read_wave(target))
 catalogue=json.loads(MANIFEST.read_text(encoding='utf8'))
 catalogue['clips']['sporeJump']={'file':'generated/spore-jump.wav','title':'Spore drive · spatial rupture',
  'generator':'build-spore-audio.py','generatorVersion':1,'derivedFrom':[SOURCE_META[n] for n in ['hull','blast','door','hatch','arc']],
  'sha256':digest(target),'bytes':target.stat().st_size,'peak':.55,'duration':None,'offset':0,
  'recipe':{'synthesis':'recorded-industrial-contacts-pressure','seed':450,'oscillators':0,'melodicLayers':0},'metrics':measured}
 MANIFEST.write_text(json.dumps(catalogue,indent=2)+'\n',encoding='utf8')

def check():
 clip=json.loads(MANIFEST.read_text(encoding='utf8'))['clips']['sporeJump'];target=ASSETS/clip['file'];values=read_wave(target);m=metrics(values)
 assert digest(target)==clip['sha256']
 assert all(digest(ASSETS/p['file'])==p['sha256'] for p in clip['derivedFrom'])
 assert m['onsetMs']<10 and m['truePeak']<.9 and m['rmsDb']>-35 and m['highBandTonalFrameFraction']<.2,m
 assert np.isfinite(values).all() and np.max(np.abs(values[-1]))<.001
 print(json.dumps(m))

if __name__=='__main__':
 parser=argparse.ArgumentParser();parser.add_argument('--check',action='store_true');args=parser.parse_args()
 if not args.check:build()
 check()
