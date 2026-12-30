"""Records the commentary box into sound/voice/*.json (each: where every call is, and the mp3 as text).
Two Australian men: the caller is speaker p374 and the ex-player beside him is p326 of the CSTR VCTK Corpus (University of Edinburgh, CC BY 4.0).
Piper (en_GB-vctk-medium) gives a sample of each; it is lifted to four moods, from calm to shouting, and Kyutai's Pocket TTS (CC BY 4.0) speaks the
script in that voice and mood. Nobody is imitated. Each call is said several times: speech recognition throws out what is not clear, and the take
with the most life in it is kept.
pip install piper-tts pyworld scipy sherpa-onnx "setuptools<80"; VOICE_MODEL, WHISPER and POCKET are folders with the models from
github.com/k2-fsa/sherpa-onnx/releases (vits-piper-en_GB-vctk-medium, sherpa-onnx-whisper-small.en, sherpa-onnx-pocket-tts-int8). ffmpeg makes the mp3.
Usage: record.py [lines] [box] [team-id ...]   (nothing = everything), or record.py mend: only what is unclear or new in the lines and the box. Words: script.json. How to say a name: names.json."""
import base64, difflib, json, os, re, subprocess, sys, unicodedata, warnings
from pathlib import Path
warnings.filterwarnings('ignore')
import numpy as np, pyworld as pw, sherpa_onnx as so
from scipy.signal import butter, resample_poly, sosfilt
from piper import PiperVoice, SynthesisConfig
HERE = Path(__file__).parent; ROOT = HERE.parents[1]; OUT = ROOT / 'sound/voice'; M = Path(os.environ['VOICE_MODEL']); SR, TOP = 22050, 400
V = PiperVoice.load(str(M / 'en_GB-vctk-medium.onnx'), config_path=str(M / 'en_GB-vctk-medium.onnx.json'))
SCRIPT, NAMES = (json.loads((HERE / f).read_text()) for f in ('script.json', 'names.json'))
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
# Who speaks and in what mood: speaker, semitones up, wider melody, brighter, speed; then the pitch (Hz) and length (s) a take should have.
MOOD = {'calm': (25, 0, 1.15, 0, 1.05, 118), 'mid': (25, 3.5, 1.35, 1.5, 1.2, 165), 'up': (25, 7, 1.3, 3, 1.2, 225), 'goal': (25, 9, 1.25, 4, 1.2, 300), 'box': (71, 1.5, 1.3, .5, 1.14, 125)}
SAMPLE = {'calm': ['He places it down, and he takes a few steps back.', 'It is a long way out, and he has all the time in the world today.'], 'box': ["That's the way to play, mate. They came a long way today, and they are playing some great footy.", 'He takes it away from the line, and look at the space out there.'], 'loud': ["He's gone through! He's away down the left side! Look at him go!", "There is nobody in front of him! He's going to score! What a try!"]}
K = os.environ['POCKET'] + '/'; TTS = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(pocket=so.OfflineTtsPocketModelConfig(lm_flow=K + 'lm_flow.int8.onnx', lm_main=K + 'lm_main.int8.onnx', encoder=K + 'encoder.onnx', decoder=K + 'decoder.int8.onnx', text_conditioner=K + 'text_conditioner.onnx', vocab_json=K + 'vocab.json', token_scores_json=K + 'token_scores.json'), num_threads=int(os.environ.get('THREADS', 2)))))
REF = {}
def sample(mood):
    if mood not in REF:
        sid, semis, spread, press, speed, _ = MOOD[mood]; x = np.concatenate([c.audio_float_array for t in SAMPLE.get(mood, SAMPLE['loud']) for c in V.synthesize(t, SynthesisConfig(speaker_id=sid, length_scale=1 / speed, noise_scale=.6))]); REF[mood] = polish(lift(x, semis, spread, 0, 1, press), 1.2)
    return REF[mood]
def raw(text, mood):
    g = so.GenerationConfig(); g.reference_audio = sample(mood); g.reference_sample_rate = SR; g.reference_text = ''; g.speed = 1.0; g.num_steps = 6; a = TTS.generate(text, g); return resample_poly(np.array(a.samples, np.float64), 147, 160)
def pitch(x): f, _ = pw.harvest(np.asarray(x, np.float64), SR, f0_floor=60, f0_ceil=600); v = f[f > 0]; return float(np.median(v)) if len(v) > 8 else 60.
# How far a take is from its mood: pitch, too slow, or dragging on. Louder moods may go higher but not lower.
def dull(x, text, mood): f = 12 * np.log2(pitch(x) / MOOD[mood][5]); return (abs(f) if f < 0 else f * .5) + 4 * max(0, len(x) / SR - .45 - .3 * len(text.split()))
def air(x): x = sosfilt(butter(2, 110, 'high', fs=SR, output='sos'), x); return polish(x + .55 * sosfilt(butter(2, [1800, 5200], 'band', fs=SR, output='sos'), x), 1.35)  # a headset microphone and the broadcast's compressor
# A line is said a few times; speech recognition listens, and the clearest take is kept.
_r = None
def heard(x):
    global _r
    W = os.environ['WHISPER'] + '/small.en-'; _r = _r or so.OfflineRecognizer.from_whisper(encoder=W + 'encoder.int8.onnx', decoder=W + 'decoder.int8.onnx', tokens=W + 'tokens.txt', num_threads=int(os.environ.get('THREADS', 2)))
    s = _r.create_stream(); s.accept_waveform(SR, np.concatenate([np.zeros(4000, np.float32), x, np.zeros(8000, np.float32)])); _r.decode_stream(s); return s.result.text.strip()
plain = lambda s: re.sub(r'[^a-z ]', '', s.lower().replace("he's", 'he is').replace('40', 'forty ').replace('20', 'twenty ').replace('10', 'ten').replace('4th', 'fourth').replace('2nd', 'second').replace(' 2', ' two').replace(' 3', ' three').replace(' 4', ' four')).split()
def like(h, text): return difflib.SequenceMatcher(None, ''.join(plain(h)), ''.join(plain(text))).ratio()
def best(text, mood, tries=9, want=4):
    good, top = [], (-1, None, '')
    for i in range(tries):
        x = air(raw(text, mood)); h = heard(x); s = like(h, text)
        if s > top[0]: top = (s, x, h)
        if s > .92: good.append((dull(x, text, mood), i, x))
        if len(good) >= want: break
    if not good and top[0] < .85: print(f'  doubtful {top[0]:.2f}: "{text}" heard as "{top[2]}"', flush=True)
    return min(good)[2] if good else top[1]
# A surname, or a call with one in it. Speech recognition cannot judge a surname, so the length and the pitch do, and the words round it.
def called(tpl, who, mood, tries=4):
    text = tpl.format(*[who] * 2); fixed = plain(tpl.replace('{}', '')); out = []
    for i in range(tries):
        x = air(raw(text, mood)); long = len(x) / SR - (.25 + .17 * sum(max(1, len(re.findall('[aeiouy]+', w.lower()))) for w in text.split())); miss = 0
        if len(fixed) > 1 and tries > 3: h = plain(heard(x)); miss = sum(w not in h for w in fixed)
        out.append((3 * miss + 5 * max(0, abs(long) - .25) + .5 * dull(x, text, mood), i, x))
        if min(out)[0] < 2.2: break
    return min(out)[2]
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
calls = {}
def name(s, n=[0]):  # quietly as the ball moves, loud, taking a run, scoring
    if s not in calls:
        w = sound(s); k = sum(map(ord, s)); calls[s] = (called(SCRIPT['now'][k % 4], w, 'mid', 3), called(SCRIPT['loud'][k // 2 % 4], w, 'up', 3), called(SCRIPT['carry'][k // 3 % 4], w, 'mid', 3), called(SCRIPT['score'][k // 4 % 4], w, 'goal', 3))
    return calls[s]
if __name__ == '__main__':
    want = sys.argv[1:]
    if want == ['mend']:
        for f, part in (('lines', 'caller'), ('box', 'expert')):
            if not (OUT / f'{f}.json').exists(): continue
            d = json.loads((OUT / f'{f}.json').read_text()); a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'], input=base64.b64decode(d['mp3']), check=True, capture_output=True).stdout, np.float32); cut = lambda at, n: a[int(at * SR):int((at + n) * SR)].copy(); have = {t: cut(at, n) for L in d['lines'].values() for at, n, t in L}; r = Reel(); L = {}
            for k, v in SCRIPT[part].items():
                st, ts = v if part == 'caller' else ('box', v); L[k] = []
                for t in ts:
                    x = have.get(t); s = like(heard(x), t) if x is not None else 0
                    if s < .9: y = best(t, st, 16, 2); print(f'{s:.2f} "{t}"', flush=True); x = y if x is None or like(heard(y), t) > s else x
                    L[k].append([*r.add(x), t])
            out = {'lines': L}; j = d.get('joey')
            if j: out['joey'] = [y for i in range(0, len(j), 2) for y in r.add(cut(j[i], j[i + 1]))]
            r.save(f, out)
        sys.exit()
    if not want or 'lines' in want:
        r = Reel(); L = {k: [[*r.add(best(t, st)), t] for t in ts] for k, (st, ts) in SCRIPT['caller'].items()}; j = [y for x in name('Joey') for y in r.add(x)]; r.save('lines', {'lines': L, 'joey': j})
    if not want or 'box' in want:
        r = Reel(); r.save('box', {'lines': {k: [[*r.add(best(t, 'box')), t] for t in ts] for k, ts in SCRIPT['expert'].items()}})
    for f in sorted((ROOT / 'data/leagues').glob('*.json'), key=lambda f: f.stem != 'nrl'):
        lg = json.loads(f.read_text())
        for t in lg['teams']:
            if want and t['id'] not in want and lg['id'] + ':' not in want: continue
            c = t['nick'] if lg['id'] == 'nrl' else t['name'].replace('Māori', 'Maori'); the = 'the ' if lg['id'] == 'nrl' or c.endswith('Blues') or c.endswith('Maroons') else ''; C = the + c; C = C[0].upper() + C[1:]; r = Reel()
            T = {k: [*r.add(called(s, C, st, 5)), s.format(C)] for k, st, s in (('name', 'mid', '{}.'), ('ball', 'mid', '{} with the ball.'), ('lead', 'goal', '{} hit the front!'), ('level', 'goal', '{} are level!'), ('win', 'goal', '{} win it!'), ('up', 'mid', '{} are in front at the break.'), ('good', 'mid', '{} on the attack here.'))}
            N = {}
            for p in t['squad']: N[p['name']] = [y for x in name(last(p)) for y in r.add(x)]
            r.save(t['id'], {'team': T, 'names': N})
