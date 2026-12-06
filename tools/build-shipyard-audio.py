"""Build the prestige pack from recorded machinery, steel impacts and electrical noise."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache
import hashlib
import json
from pathlib import Path
import subprocess
import wave

import numpy as np
from scipy import signal
from scipy.ndimage import median_filter

ASSETS = Path(__file__).resolve().parents[1] / 'html-games/broken-mirror-port/assets/game-sounds'
MANIFEST = ASSETS / 'manifest.json'
SOURCE_META = json.loads((ASSETS / 'source-material/provenance.json').read_text(encoding='utf-8'))
RATE = 48000
SPECS = {
    'yardCharge': ('facility-charge', 'Industrial pressure charge', .82, .25),
    'yardOnline': ('facility-online', 'Recorded steel strike and pressure shock', 2.10, .52),
    'yardUnlock': ('blueprint-unlock', 'Heavy clamp release 1', .29, .145),
    'yardComplete': ('facility-complete', 'Heavy chamber seal', 1.65, .33),
}
for index in range(1, 5):
    SPECS['yardUnlock' + str(index + 1)] = (
        'blueprint-unlock-' + str(index + 1), 'Heavy clamp release ' + str(index + 1), .29, .145)
UNLOCKS = ['yardUnlock'] + ['yardUnlock' + str(i) for i in range(2, 6)]
RANKED = ('yardCharge', 'yardOnline', 'yardComplete')
for rank in range(2, 7):
    for kind in RANKED:
        name, title, seconds, peak = SPECS[kind]
        gain_step = {'yardCharge': .012, 'yardOnline': .016, 'yardComplete': .020}[kind]
        SPECS[kind + 'Rank' + str(rank)] = (
            name + '-rank-' + str(rank), title + ' / Rank ' + str(rank),
            seconds, round(peak + gain_step * (rank - 1), 3))


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


@lru_cache(maxsize=1)
def recordings():
    def decode(item):
        name, meta = item
        path = ASSETS / meta['file']
        assert digest(path) == meta['sha256'], 'Source recording changed: ' + name
        result = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le',
                                 '-ac', '2', '-ar', str(RATE), '-'],
                                capture_output=True, check=True)
        values = np.frombuffer(result.stdout, dtype='<f4').reshape(-1, 2).astype(np.float64)
        audible = np.flatnonzero(np.max(np.abs(values), axis=1) > np.max(np.abs(values)) * .025)
        values = values[max(0, int(audible[0]) - round(.003 * RATE)):]
        # Keep a list of physically recorded contact transients for the clamp variations.
        hop = round(.025 * RATE)
        energy = np.array([np.mean(values[i:i + hop] ** 2)
                           for i in range(0, len(values) - hop, hop)])
        chosen = []
        for index in np.argsort(energy)[::-1]:
            if all(abs(int(index) - prior) >= 5 for prior in chosen):
                chosen.append(int(index))
            if len(chosen) == 8:
                break
        contacts = []
        for index in sorted(chosen):
            start = index * hop
            piece = np.max(np.abs(values[start:start + hop]), axis=1)
            crossing = np.flatnonzero(piece > max(.001, np.max(piece)) * .16)
            contacts.append(max(0, (start + int(crossing[0])) / RATE - .002))
        return name, (values, contacts)

    with ThreadPoolExecutor(max_workers=4) as pool:
        return dict(pool.map(decode, SOURCE_META.items()))


def band(values, low, high):
    return signal.sosfilt(signal.butter(2, [low, high], btype='bandpass',
                                        fs=RATE, output='sos'), values, axis=0)


def taper(values, attack=.003, release=.05):
    values = values.copy()
    front, back = min(round(attack * RATE), len(values) // 3), min(round(release * RATE), len(values) // 3)
    if front:
        values[:front] *= np.linspace(0, 1, front)[:, None]
    if back:
        values[-back:] *= np.linspace(1, 0, back)[:, None] ** 2
    return values


def suppress_whines(values):
    output = np.zeros_like(values)
    for channel in range(2):
        frequencies, times, spectrum = signal.stft(values[:, channel], RATE,
                                                   nperseg=2048, noverlap=1536)
        amplitude = np.abs(spectrum)
        bed = median_filter(amplitude, size=(17, 1), mode='reflect')
        gain = np.minimum(1, (np.maximum(1e-8, bed) * 2.2 / np.maximum(1e-8, amplitude)) ** 1.2)
        gain[frequencies < 400] = 1
        gain[:, times < .018] = 1
        _, reconstructed = signal.istft(spectrum * gain, RATE, nperseg=2048, noverlap=1536)
        output[:, channel] = reconstructed[:len(values)]
    return output


def render(kind, seconds):
    material = recordings()
    used = set()
    mix = np.zeros((round(seconds * RATE), 2))
    variant = UNLOCKS.index(kind) if kind in UNLOCKS else 0
    rank = int(kind.split('Rank')[1]) if 'Rank' in kind else 1
    base = kind.split('Rank')[0]
    depth = (rank - 1) / 5
    rng = np.random.default_rng(7790 + variant * 101 + rank * 409)

    def sample(name, length, offset=0, speed=1, low=35, high=4200, reverse=False, contact=None):
        used.add(name)
        original, contacts = material[name]
        if contact is not None:
            offset = contacts[contact % len(contacts)]
        positions = offset * RATE + np.arange(round(length * RATE)) * speed
        values = np.column_stack([np.interp(positions, np.arange(len(original)),
                                           original[:, channel], left=0, right=0)
                                  for channel in range(2)])
        if reverse:
            values = values[::-1]
        values = band(values, low, high)
        values /= max(.015, float(np.quantile(np.abs(values), .995)))
        return taper(values)

    def granular(name, length, offset=0, speed=.70, low=35, high=1800):
        # Irregular source grains break sustained periodic pitches without synthesizing new tones.
        out = np.zeros((round(length * RATE), 2))
        at = 0
        while at < length:
            grain_length = float(rng.uniform(.006, .018) if name == 'arc' else rng.uniform(.025, .052))
            piece = sample(name, grain_length, offset + float(rng.uniform(0, .60)),
                           speed=speed * float(rng.uniform(.90, 1.09)), low=low, high=high)
            piece *= np.hanning(len(piece))[:, None]
            start = round(at * RATE)
            count = min(len(piece), len(out) - start)
            out[start:start + count] += piece[:count]
            at += grain_length * float(rng.uniform(.37, .58))
        return taper(out, attack=.004)

    def add(values, at=0, level=1, pan=0, decay=0, swell=False):
        start = round(at * RATE)
        count = min(len(values), len(mix) - start)
        if count <= 0:
            return
        values = values[:count].copy()
        t = np.arange(count) / RATE
        if decay:
            values *= np.exp(-decay * t)[:, None]
        if swell:
            values *= (.20 + .80 * np.minimum(1, t / .70) ** 1.7)[:, None]
        # Stereo balance, retaining centered physical low frequencies.
        left, right = values[:, 0].copy(), values[:, 1].copy()
        cross, stay = np.sin(abs(pan) * np.pi / 2), np.cos(abs(pan) * np.pi / 2)
        if pan < 0:
            values[:, 0], values[:, 1] = left + right * cross, right * stay
        else:
            values[:, 0], values[:, 1] = left * stay, right + left * cross
        mix[start:start + count] += values * level

    if base == 'yardCharge':
        # Straining recorded machinery, a reverse pressure rush and irregular electrical grit.
        add(granular('engine', .82, .7 + rank * .17, .68 - depth * .13, 35, 350),
            level=.45, swell=True)
        add(granular('door', .80, .35, .74 - depth * .13, 65, 850),
            level=.28, pan=-.25, swell=True)
        add(sample('blast', .74, .2, .65, 35, 500, reverse=True), level=.24, swell=True)
        add(granular('arc', .74, .3, .76, 750, 4200), level=.13, pan=.25, swell=True)
        add(sample('hatch', .08, speed=.72, low=100, high=2400, contact=rank), level=.12)
        if rank >= 4:
            add(sample('cargo', .10, speed=.66, low=100, high=2300, contact=rank),
                at=.47, level=.055 + depth * .04, pan=-.20)
    elif base == 'yardOnline':
        # Dry steel contact leads. The long body comes from recorded blast and engine pressure.
        add(sample('hull', .31, speed=.72 - depth * .10, low=85, high=3300, contact=1),
            level=.80, decay=3)
        add(sample('cargo', .23, speed=.71, low=100, high=2700, contact=2),
            at=.006, level=.52, pan=-.18, decay=4)
        add(sample('hatch', .15, speed=.70, low=130, high=3400, contact=rank),
            at=.018, level=.28, pan=.25, decay=5)
        add(sample('blast', 2.1, speed=.64 - depth * .13, low=28, high=850, contact=0),
            level=.90, decay=1.5)
        add(granular('engine', 1.9, 1.2 + rank * .11, .60 - depth * .10, 40, 1400),
            at=.015, level=.15 + depth * .06, decay=2.1)
        add(granular('arc', .16, 1.1, .78, 1300, 5700), at=.014, level=.10, pan=.24, decay=9)
    elif kind in UNLOCKS:
        # Five source-contact edits, deliberately without a pitch ladder or electronic chirp.
        name = ['hatch', 'cargo', 'door', 'hatch', 'cargo'][variant]
        speed = [.66, .73, .62, .70, .64][variant]
        add(sample(name, .21, speed=speed, low=100, high=2900, contact=variant + 1),
            level=.65, decay=7)
        add(sample('hull', .14, speed=.68, low=70, high=1150, contact=variant),
            at=.002, level=.44, decay=9)
        add(granular('arc', .065, .35 + variant * .22, .82, 1200, 4200),
            at=.009, level=.06, pan=-.2 if variant % 2 else .2, decay=12)
    else:
        # A massive closing chamber: grind, hard latch and a low pressure tail into silence.
        add(sample('door', 1.30, .25, .64 - depth * .12, 65, 1600, reverse=True),
            level=.28, decay=1.5)
        add(sample('cargo', .28, speed=.65 - depth * .08, low=85, high=2700, contact=3),
            at=.025, level=.65, decay=5)
        add(sample('hull', .24, speed=.62, low=60, high=2200, contact=rank),
            at=.006, level=.48, decay=5)
        add(sample('blast', 1.65, speed=.54 - depth * .07, low=28, high=500, contact=0),
            level=.57, decay=2.7)
        add(granular('engine', 1.55, 2.3 + rank * .08, .58, 35, 650),
            level=.24 + depth * .04, decay=2.4)
        add(granular('arc', .10, 1.4, .76, 1000, 3800), at=.035, level=.06, decay=10)

    # Short, dull room reflections preserve the hard dry attack instead of a shimmering tail.
    reflection = band(mix, 180, 2100)
    for delay, gain in [(.017, .075), (.043, .045)]:
        offset = round(delay * RATE)
        mix[offset:] += reflection[:-offset, ::-1] * gain
    mix = np.tanh(mix * (1.15 + depth * .10))
    mix = band(mix, 28, 6800)
    mix = suppress_whines(mix)
    mix = taper(mix, attack=.001, release=.065)
    mix[0] = 0
    mix *= .84 / max(.001, float(np.max(np.abs(mix))))
    return np.asarray(mix * 32767, dtype='<i2'), sorted(used)


def read_wave(path):
    with wave.open(str(path), 'rb') as stream:
        assert stream.getnchannels() == 2 and stream.getframerate() == RATE and stream.getsampwidth() == 2
        return np.frombuffer(stream.readframes(stream.getnframes()), dtype='<i2').reshape(-1, 2).astype(np.float64) / 32767


def write_wave(path, values):
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = values if values.dtype == np.dtype('<i2') else np.asarray(values * 32767, dtype='<i2')
    with wave.open(str(path), 'wb') as stream:
        stream.setnchannels(2)
        stream.setsampwidth(2)
        stream.setframerate(RATE)
        stream.writeframes(pcm.tobytes())


def metrics(values):
    peak = float(np.max(np.abs(values)))
    audible = np.flatnonzero(np.max(np.abs(values), axis=1) > peak * .02)
    rms = float(np.sqrt(np.mean(values ** 2)))
    frequencies, _, spectrum = signal.stft(values.mean(axis=1), RATE, nperseg=1024, noverlap=768)
    power = np.abs(spectrum) ** 2
    high_band = (frequencies >= 450) & (frequencies <= 5000)
    energy = power[high_band].sum(axis=0)
    active = energy > max(1e-12, float(np.max(energy))) * .08
    # Require a narrow local peak: a dark low-pass slope is not a pitched whine.
    peaks = ((power > np.roll(power, 1, axis=0)) & (power >= np.roll(power, -1, axis=0)) &
             (power > median_filter(power, size=(11, 1), mode='reflect') * 8))
    narrow = np.where(peaks & high_band[:, None], power, 0).max(axis=0)
    concentration = narrow[active] / np.maximum(1e-12, energy[active])
    tonal_fraction = float(np.mean(concentration > .24)) if len(concentration) else 0
    return {'durationSeconds': len(values) / RATE, 'channels': 2, 'sampleRate': RATE,
            'onsetMs': round(float(audible[0]) / RATE * 1000, 3), 'peak': round(peak, 5),
            'truePeak': round(float(np.max(np.abs(signal.resample_poly(values, 4, 1, axis=0)))), 5),
            'rmsDb': round(float(20 * np.log10(max(1e-9, rms))), 2),
            'highBandTonalFrameFraction': round(tonal_fraction, 4)}


def build(manifest):
    for kind, (name, title, seconds, peak) in SPECS.items():
        target = ASSETS / 'generated' / (name + '.wav')
        samples, used = render(kind, seconds)
        write_wave(target, samples)
        manifest['clips'][kind] = {
            'file': 'generated/' + target.name, 'title': title,
            'generator': 'build-shipyard-audio.py', 'generatorVersion': 5,
            'derivedFrom': [dict(SOURCE_META[key]) for key in used],
            'sha256': digest(target), 'bytes': target.stat().st_size,
            'peak': peak, 'duration': None, 'offset': 0,
            'recipe': {'character': name, 'synthesis': 'recorded-industrial-contacts-pressure',
                       'seed': 7790, 'oscillators': 0, 'melodicLayers': 0,
                       'rank': int(kind.split('Rank')[1]) if 'Rank' in kind else None if kind in UNLOCKS else 1,
                       'variation': UNLOCKS.index(kind) + 1 if kind in UNLOCKS else None},
            'metrics': metrics(samples.astype(np.float64) / 32767)}
    manifest.setdefault('banks', {})['yardUnlock'] = UNLOCKS
    for rank in range(1, 7):
        for kind in RANKED:
            manifest['banks'][kind + 'Rank' + str(rank)] = [kind if rank == 1 else kind + 'Rank' + str(rank)]
    manifest['shipyardSoundPack'] = {'id': 'industrial-recordings-v5', 'sourceMaterial': SOURCE_META,
                                    'description': 'Recorded heavy doors, hatches, hull contact, pressure and electrical noise.'}
    MANIFEST.write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')


def check(manifest, preview=False):
    decoded = {}
    reference = np.sin(2 * np.pi * 700 * np.arange(RATE) / RATE)
    assert metrics(np.column_stack([reference, reference]))['highBandTonalFrameFraction'] > .90
    noise = signal.sosfilt(signal.butter(2, 300, fs=RATE, output='sos'),
                          np.random.default_rng(17).normal(size=RATE))
    assert metrics(np.column_stack([noise, noise]))['highBandTonalFrameFraction'] < .10
    for name, meta in SOURCE_META.items():
        assert digest(ASSETS / meta['file']) == meta['sha256'], 'Source recording changed: ' + name
    for kind, (_, _, seconds, _) in SPECS.items():
        clip = manifest['clips'][kind]
        assert digest(ASSETS / clip['file']) == clip['sha256']
        assert clip['derivedFrom'] and all(digest(ASSETS / parent['file']) == parent['sha256']
                                           for parent in clip['derivedFrom'])
        values = decoded[kind] = read_wave(ASSETS / clip['file'])
        actual = metrics(values)
        assert np.isfinite(values).all() and actual['onsetMs'] <= 10, (kind, actual)
        assert actual['truePeak'] < .95 and actual['rmsDb'] > -35, (kind, actual)
        assert actual['highBandTonalFrameFraction'] < .20, (kind, actual)
        assert abs(len(values) / RATE - seconds) < .001
        assert np.max(np.abs(values[-1])) < .001, 'Unfaded audio tail: ' + kind
        assert np.max(np.abs(values[:, 0] - values[:, 1])) > .01, 'Stereo width missing: ' + kind
        print(json.dumps({'cue': kind, **actual}))
    assert manifest['banks']['yardUnlock'] == UNLOCKS

    # Audit every rank's dense eleven-ship mix through the ordinary gains, before compression.
    for rank in range(1, 7):
        key = lambda kind: kind if rank == 1 else kind + 'Rank' + str(rank)
        timeline = [(key('yardCharge'), 0, 0), (key('yardOnline'), .72, 0), (key('yardComplete'), 4.6, 0)]
        timeline += [(UNLOCKS[i % len(UNLOCKS)], 2.41 + i * .14, (i / 10 - .5) * .6) for i in range(11)]
        combined = np.zeros((round(6.4 * RATE), 2))
        for kind, at, pan in timeline:
            values = decoded[kind].copy()
            left, right = values[:, 0].copy(), values[:, 1].copy()
            cross, stay = np.sin(abs(pan) * np.pi / 2), np.cos(abs(pan) * np.pi / 2)
            if pan < 0:
                values[:, 0], values[:, 1] = left + right * cross, right * stay
            else:
                values[:, 0], values[:, 1] = left * stay, right + left * cross
            values *= manifest['clips'][kind]['peak'] / np.max(np.abs(decoded[kind])) * .7
            start = round(at * RATE)
            count = min(len(values), len(combined) - start)
            combined[start:start + count] += values[:count]
        true_peak = float(np.max(np.abs(signal.resample_poly(combined, 4, 1, axis=0))))
        assert true_peak < .90, 'Full reveal mix needs more headroom'
        assert all(manifest['banks'][kind + 'Rank' + str(rank)] == [key(kind)] for kind in RANKED)
        print(json.dumps({'rank': rank, 'elevenShipMixTruePeak': round(true_peak, 5),
                          'uncompressedHeadroomDb': round(-20 * np.log10(true_peak), 2)}))
        if preview and rank == 6:
            target = ASSETS.parents[3] / 'test-results/shipyard-audio/industrial-rank-6-preview.wav'
            write_wave(target, combined)
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(target), '-map_metadata', '-1',
                            '-c:a', 'libmp3lame', '-b:a', '160k', str(target.with_suffix('.mp3'))],
                           capture_output=True, check=True)
            print(json.dumps({'preview': str(target.with_suffix('.mp3'))}))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    parser.add_argument('--preview', action='store_true')
    args = parser.parse_args()
    catalogue = json.loads(MANIFEST.read_text(encoding='utf-8'))
    if not args.check:
        build(catalogue)
    check(catalogue, preview=args.preview)
