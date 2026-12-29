# Bundles logos/ and photos/ into packs/ (one file for the logos, one for each team's photos), which is what the play link serves.
# Run it from the repository's folder after adding or changing pictures: python3 tools/pack-images.py   (needs Pillow)
import base64, glob, hashlib, io, json, os
from PIL import Image
# Crops that missed the player: the drawn card is shown for them. Take a line out once the picture is replaced.
MISSED = ['eels/kitione-kautoga', 'new-zealand/jahrome-hughes', 'panthers/liam-henry', 'raiders/jayden-brailey', 'roosters/daniel-tupou']
digest = lambda f: hashlib.md5(open(f, 'rb').read()).hexdigest()
skip = {digest(f) for m in MISSED for f in glob.glob(f'photos/{m}.*')}
def data(f, size, quality):
    im = Image.open(f); im = im.convert('RGBA' if 'A' in im.getbands() or im.mode == 'P' else 'RGB'); im.thumbnail((size, size), Image.LANCZOS)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=quality, method=6); return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
pictures = lambda d: sorted(f for f in glob.glob(d + '/*') if f.lower().endswith(('.png', '.jpg', '.webp')))
stem = lambda f: os.path.splitext(os.path.basename(f))[0]
os.makedirs('packs', exist_ok=True)
for f in glob.glob('packs/*.json'): os.remove(f)
json.dump({stem(f): data(f, 176, 84) for f in pictures('logos')}, open('packs/logos.json', 'w'), separators=(',', ':'))
n = 0
for d in sorted(glob.glob('photos/*/')):
    p = {stem(f): data(f, 224, 80) for f in pictures(d.rstrip('/')) if digest(f) not in skip}; n += len(p)
    if p: json.dump(p, open(f'packs/{os.path.basename(d.rstrip("/"))}.json', 'w'), separators=(',', ':'))
print(n, 'photos,', len(glob.glob('packs/*.json')), 'packs')
