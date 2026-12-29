"""Records the Australian commentary into sound/voice/*.json (each: where every call is, and the mp3 as text).
Voice: speaker p374, an Australian man, of the CSTR VCTK Corpus (University of Edinburgh, CC BY 4.0), through the Piper voice en_GB-vctk-medium.
pip install piper-tts pyworld scipy sherpa-onnx "setuptools<80"; VOICE_MODEL and WHISPER are folders with the models from
github.com/k2-fsa/sherpa-onnx/releases (vits-piper-en_GB-vctk-medium, sherpa-onnx-whisper-small.en). ffmpeg makes the mp3.
Usage: record.py [lines] [team-id ...]   (nothing = everything). Words: script.json. How to say a name: names.json."""
import base64, difflib, json, os, re, subprocess, sys, unicodedata, warnings
from pathlib import Path
warnings.filterwarnings('ignore')
import numpy as np, pyworld as pw
from scipy.signal import butter, sosfilt
from piper import PiperVoice, SynthesisConfig
HERE = Path(__file__).parent; ROOT = HERE.parents[1]; OUT = ROOT / 'sound/voice'; M = Path(os.environ['VOICE_MODEL']); SID, SR, TOP = 25, 22050, 360
V = PiperVoice.load(str(M / 'en_GB-vctk-medium.onnx'), config_path=str(M / 'en_GB-vctk-medium.onnx.json'))
SCRIPT, NAMES = (json.loads((HERE / f).read_text()) for f in ('script.json', 'names.json'))
STYLES = {'calm': dict(speed=1.08, semis=.5, spread=1.15), 'mid': dict(speed=1.18, semis=2, spread=1.25, warp=1.01, press=1), 'up': dict(speed=1.16, semis=4.5, spread=1.3, warp=1.03, press=2.2, arc=1.5, drive=1.25), 'goal': dict(speed=1.04, semis=6.5, spread=1.25, hold=.35, warp=1.045, press=3, arc=2.5, drive=1.45)}
def lift(x, semis=0, spread=1.0, hold=0, warp=1.0, press=0.0, arc=0.0):  # raises and widens the melody, brightens the voice: somebody calling a game, not reading
    x = np.asarray(x, np.float64); f0, t = pw.harvest(x, SR, f0_floor=60, f0_ceil=500, frame_period=5)
    if not (f0 > 0).any(): return x
    sp = pw.cheaptrick(x, f0, t, SR); ap = pw.d4c(x, f0, t, SR); v = f0 > 0; at = np.arange(len(f0), dtype=float)
    if hold:
        e = np.sqrt(sp.sum(1)) * v; runs = np.split(np.arange(len(v)), np.where(np.diff(v.astype(int)))[0] + 1); r = max((r for r in runs if v[r[0]]), key=lambda r: e[r].sum()); a, b = r[0] + len(r) // 4, r[0] + len(r) // 2
        at = np.concatenate([at[:a], np.linspace(a, b, b - a + int(hold * 200)), at[b:]])
    lo = np.clip(at.astype(int), 0, len(f0) - 1); hi = np.minimum(lo + 1, len(f0) - 1); w = (at - lo)[:, None]
    sp = np.exp((1 - w) * np.log(sp[lo]) + w * np.log(sp[hi])); ap = (1 - w) * ap[lo] + w * ap[hi]; f0 = f0[lo]; v = f0 > 0; n = len(f0)
    m = np.log(f0[v]).mean(); l = np.zeros(n); l[v] = m + (np.log(f0[v]) - m) * spread + semis * np.log(2) / 12
    f0 = np.where(v, np.exp(l + arc * np.log(2) / 12 * np.sin(np.pi * np.linspace(0, 1, n) ** .8)), 0); f0 = np.where(f0 > TOP, TOP * (f0 / TOP) ** .35, f0)
    hz = np.arange(sp.shape[1]) * SR / 2 / (sp.shape[1] - 1)
    if warp != 1: sp = np.stack([np.interp(hz / warp, hz, s) for s in sp])
    if press: sp = sp * (10 ** (press * np.clip(np.log2(np.maximum(hz, 1) / 700), 0, 2.3) / 10))[None]
    return pw.synthesize(f0, sp.copy(order='C'), np.clip(ap, 0, 1).copy(order='C'), SR, 5)
def polish(x, drive=1.0):
    x = sosfilt(butter(2, 90, 'high', fs=SR, output='sos'), x); x = x / np.sqrt((x[np.abs(x) > .02 * np.abs(x).max()] ** 2).mean()) * .16
    env = np.sqrt(np.convolve(x ** 2, np.ones(480) / 480, 'same')) + 1e-4; x = x * np.minimum(1, .14 / env) ** (.35 * drive); x = np.tanh(x * 1.5 * drive) / 1.5; x = x / np.abs(x).max() * .85
    x = x[max(0, np.where(np.abs(x) > .004)[0][0] - 440):np.where(np.abs(x) > .014)[0][-1] + 700]; k = min(480, len(x)); x[-k:] *= np.linspace(1, 0, k); return x.astype(np.float32)
def say(text, style, noise=.6):
    o = dict(STYLES[style]); speed, drive = o.pop('speed'), o.pop('drive', 1.0)
    x = np.concatenate([c.audio_float_array for c in V.synthesize(text, SynthesisConfig(speaker_id=SID, length_scale=1 / speed, noise_scale=noise, noise_w_scale=.7))]); return polish(lift(x, **o), drive)
# A line is said a few times; speech recognition listens, and the clearest take is kept.
_r = None
def heard(x):
    global _r; import sherpa_onnx as so
    W = os.environ['WHISPER'] + '/small.en-'; _r = _r or so.OfflineRecognizer.from_whisper(encoder=W + 'encoder.int8.onnx', decoder=W + 'decoder.int8.onnx', tokens=W + 'tokens.txt', num_threads=2)
    s = _r.create_stream(); s.accept_waveform(SR, np.concatenate([np.zeros(4000, np.float32), x, np.zeros(8000, np.float32)])); _r.decode_stream(s); return s.result.text.strip()
plain = lambda s: re.sub(r'[^a-z ]', '', s.lower().replace("he's", 'he is').replace('40', 'forty ').replace('20', 'twenty ').replace('10', 'ten').replace('4th', 'fourth')).split()
def best(text, style):
    top = (-1, None, '')
    for i in range(4):
        x = say(text, style, .45 + .1 * i); h = heard(x); s = difflib.SequenceMatcher(None, ''.join(plain(h)), ''.join(plain(text))).ratio()
        if s > top[0]: top = (s, x, h)
        if s > .93: break
    if top[0] < .85: print(f'  doubtful {top[0]:.2f}: "{text}" heard as "{top[2]}"', flush=True)
    return top[1]
PAC = {'a': 'ah', 'e': 'eh', 'i': 'ee', 'o': 'oh', 'u': 'oo'}
def sound(name):
    if name in NAMES: return NAMES[name]
    s = unicodedata.normalize('NFD', name.replace('Ł', 'W').replace('ł', 'w')); return ''.join(c for c in s if not unicodedata.combining(c)).replace('-', ' ')
def last(p):
    s = re.sub(r'^[A-Z][A-Za-z]*\. ', '', p['shirt']); tail = ' '.join(p['name'].split()[-len(s.split()):]); return tail if tail.lower() == s.lower() else next((w for w in p['name'].split() if w.lower() == s.lower()), s.title())
class Reel:
    def __init__(self): self.parts, self.n = [np.zeros(2205, np.float32)], 2205
    def add(self, x): at = [round(self.n / SR, 3), round(len(x) / SR, 3)]; self.parts += [x, np.zeros(2205, np.float32)]; self.n += len(x) + 2205; return at
    def save(self, name, info):
        OUT.mkdir(parents=True, exist_ok=True); mp3 = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '40k', '-f', 'mp3', '-'], input=np.concatenate(self.parts).tobytes(), check=True, capture_output=True).stdout
        (OUT / f'{name}.json').write_text(json.dumps({**info, 'mp3': base64.b64encode(mp3).decode()}, ensure_ascii=False, separators=(',', ':'))); print(name, f'{self.n / SR:.0f}s', len(mp3) // 1024, 'KB', flush=True)
two = {}
def name(s):
    if s not in two: two[s] = (say(sound(s) + '.', 'mid', .5), say(sound(s) + '!', 'up', .5))
    return two[s]
if __name__ == '__main__':
    want = sys.argv[1:]
    if not want or 'lines' in want:
        r = Reel(); L = {k: [[*r.add(best(t, st)), t] for t in ts] for k, (st, ts) in SCRIPT.items()}; j = [y for x in name('Joey') for y in r.add(x)]; r.save('lines', {'lines': L, 'joey': j})
    for f in sorted((ROOT / 'data/leagues').glob('*.json')):
        lg = json.loads(f.read_text())
        for t in lg['teams']:
            if want and t['id'] not in want: continue
            c = t['nick'] if lg['id'] == 'nrl' else t['name'].replace('Māori', 'Maori'); the = ('the ' if lg['id'] == 'nrl' or c.endswith('Blues') or c.endswith('Maroons') else ''); C = the + c; C = C[0].upper() + C[1:]; r = Reel(); many = the != ''
            T = {k: [*r.add(say(s, st)), s.replace('Wests', 'Wests')] for k, st, s in (('name', 'mid', C + '.'), ('ball', 'mid', C + (' have' if many else ' have') + ' the ball.'), ('lead', 'up', C + (' hit' if many else ' hit') + ' the front!'), ('level', 'up', C + ' are level!'), ('win', 'up', C + ' win it!'), ('up', 'mid', C + ' are in front at the break.'))}
            N = {}
            for p in t['squad']: a, b = name(last(p)); N[p['name']] = [*r.add(a), *r.add(b)]
            r.save(t['id'], {'team': T, 'names': N})
