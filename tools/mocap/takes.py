# Falls, get-ups and the scrum push: real people from the CMU motion capture library (mocap.cs.cmu.edu, free to use with credit).
# BVH files come from github.com/una-dinosauria/cmu-mocap (data/090/90_17.bvh and so on), in the folder MOCAP. Writes assets/takes.json.
import base64, json, os, re, subprocess, sys
import numpy as np
from scipy.spatial.transform import Rotation as Rot
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '../..'); SRC = os.environ['MOCAP']; TMP = os.environ.get('TMP', '/tmp')
# name in the game, recording, from and to (seconds), turned by (degrees) so that he starts out facing ahead
TAKES = [('slip', '90_17', 2.42, 4.2, 0), ('sitback', '90_18', .50, 2.2, 0), ('flat', '90_16', 3.08, 5.2, 180), ('upface', '139_16', 1.25, 3.75, 180), ('upback', '140_09', .35, 3.2, 0), ('push', '81_06', 3.9, 9.6, 0), ('push2', '82_07', 3.0, 9.2, 0)]
open(f'{TMP}/players.bin', 'wb').write(base64.b64decode(json.load(open(f'{ROOT}/assets/players.json'))))
def length(n): t = open(f'{SRC}/{n}.bvh').read(8_000_000); return int(re.search(r'Frames:\s*(\d+)', t).group(1)) * float(re.search(r'Frame Time:\s*([\d.]+)', t).group(1))
names = sorted({t[1] for t in TAKES}); jobs = [[n, .05, length(n) - .1, 'roll'] for n in names]
subprocess.run([sys.executable, f'{HERE}/motion.py'], env={**os.environ, 'JOBS': json.dumps(jobs), 'OUT': f'{TMP}/takes.bin', 'PLAYERS': f'{TMP}/players.bin'}, check=True, stdout=subprocess.DEVNULL)
b = open(f'{TMP}/takes.bin', 'rb').read(); n = int.from_bytes(b[:4], 'little'); h = json.loads(b[4:4 + n]); F = h['frames']; at = 4 + n
Q = np.frombuffer(b, '<i2', F * 57, at).reshape(F, 19, 3) / 32767; O = np.frombuffer(b, '<i2', F * 6, at + F * 114).reshape(F, 6) / 2000; C = {c['name']: c for c in h['clips']}
# Stand or lay every frame on the grass: the lowest point of the body, flesh included, touches it. Frames in the air (AIR, seconds) rise and fall between.
PAR = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 0, 16, 17]; TH, SH, AN, HF, DR = .4335, .457, .0886, .1117, .04
OFF = np.array([[0, 0, 0], [0, .054, -.022], [0, .1236, 0], [0, .355, .041], [0, .0997, .037], [.0235, .278, .052], [.168, -.0043, -.0036], [0, -.2922, 0], [0, -.279, 0], [-.0235, .278, .052], [-.168, -.0043, -.0036], [0, -.2922, 0], [0, -.279, 0], [HF, -DR, 0], [0, -TH, 0], [0, -SH, 0], [-HF, -DR, 0], [0, -TH, 0], [0, -SH, 0]])
FLESH = [(0, (0, .02, -.02), .115), (1, (0, .06, .0), .12), (2, (0, .16, .02), .135), (4, (0, .1, .02), .1), (6, (0, -.02, 0), .06), (10, (0, -.02, 0), .06), (7, (0, 0, 0), .04), (11, (0, 0, 0), .04), (14, (0, 0, .0), .055), (17, (0, 0, 0), .055), (13, (0, -.2, 0), .08), (16, (0, -.2, 0), .08), (15, (0, -AN + .01, .15), .01), (15, (0, -AN + .01, -.06), .01), (18, (0, -AN + .01, .15), .01), (18, (0, -AN + .01, -.06), .01)]
AIR = {'slip': (.42, .98)}
from scipy.ndimage import gaussian_filter1d
def plant(name, q, o):
    T = len(q); W = np.zeros((T, 19, 3, 3)); P = np.zeros((T, 19, 3)); L = Rot.from_quat(q.reshape(-1, 4)).as_matrix().reshape(T, 19, 3, 3)
    for i, a in enumerate(PAR): W[:, i] = L[:, i] if a < 0 else W[:, a] @ L[:, i]; P[:, i] = 0 if a < 0 else P[:, a] + W[:, a] @ OFF[i]
    low = np.min([(P[:, b] + W[:, b] @ np.array(v))[:, 1] - r for b, v, r in FLESH], 0); y = -low
    if name in AIR: a, b = (int(x * 30) for x in AIR[name]); k = np.arange(a, b); u = (k - a) / (b - a); y[k] = np.maximum(y[k], y[a] * (1 - u) + y[b] * u + 4.905 * ((b - a) / 30) ** 2 * u * (1 - u))
    o[:, 1] = gaussian_filter1d(y, 1.0, mode='nearest'); return o
# The game moves him, not the recording: a push stays on the spot, a fall ends near where it began, and he gets up where he lay.
KEEP = {'slip': .3}
def stay(name, o):
    xz = o[:, [0, 2]]
    if name.startswith('push'): xz = (xz - gaussian_filter1d(xz, 14, axis=0, mode='nearest')) * .8
    elif name.startswith('up'): u = np.linspace(0, 1, len(o)); xz = xz - xz[-1] * (u * u * (3 - 2 * u))[:, None]
    else: xz = xz * KEEP.get(name, 1)
    o[:, [0, 2]] = xz; return o
head = {'fps': 30, 'bones': h['bones'], 'clips': []}; q_, o_ = [], []; k = 0
for name, rec, a, e, turn in TAKES:
    c = C[rec]; i, j = c['at'] + int(a * 30), min(c['at'] + int(e * 30), c['at'] + c['n']); q = np.concatenate([Q[i:j], np.sqrt(np.maximum(0, 1 - (Q[i:j] ** 2).sum(2, keepdims=True)))], 2); o = O[i:j].copy()
    f = Rot.from_quat(q[0, 0]).apply([0, 0, 1.]) if name not in ('flat', 'upface') else None
    Y = Rot.from_euler('y', turn, degrees=True) if f is None else Rot.from_euler('y', -np.arctan2(f[0], f[2])); q[:, 0] = (Y * Rot.from_quat(q[:, 0])).as_quat()
    o[:, :3] = Y.apply(o[:, :3]); o[:, [0, 2]] -= o[0, [0, 2]]; o[:, 3:] = 0; o = stay(name, plant(name, q, o)); q *= np.where(q[..., 3:] < 0, -1, 1)
    print(name, len(q), 'travel', o[-1, [0, 2]].round(2), 'hips', o[0, 1].round(2), o[:, 1].min().round(2), o[-1, 1].round(2), 'faces at the end', Rot.from_quat(q[-1, 0]).apply([0, 0, 1.]).round(1))
    head['clips'].append({'name': name, 'kind': name, 'at': k, 'n': len(q)}); k += len(q); q_.append(q[..., :3]); o_.append(o)
head['frames'] = k; H = json.dumps(head, separators=(',', ':')).encode(); H += b' ' * (-(4 + len(H)) % 4)
blob = len(H).to_bytes(4, 'little') + H + np.round(np.concatenate(q_) * 32767).astype('<i2').tobytes() + np.round(np.concatenate(o_) * 2000).clip(-32767, 32767).astype('<i2').tobytes() + bytes(k)
json.dump(base64.b64encode(blob).decode(), open(f'{ROOT}/assets/takes.json', 'w')); print(k, 'frames', os.path.getsize(f'{ROOT}/assets/takes.json'))
