import numpy as np
from PIL import Image
import sys, os # python3 maps.py <folder with earth-blue-marble.jpg and earth-night.jpg, from the npm package three-globe (NASA pictures)>
B=sys.argv[1]+'/'; OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../assets/'); W,H=2048,1024
day=Image.open(B+'earth-blue-marble.jpg').convert('RGB').resize((W,H),Image.LANCZOS); day.save(OUT+'earth.jpg',quality=80,optimize=True,progressive=True)
night=np.asarray(Image.open(B+'earth-night.jpg').convert('RGB').resize((W,H),Image.LANCZOS)).astype(float); n=np.clip((night[...,0]*.6+night[...,1]*.4-45)*1.7,0,255)
# clouds of our own: noise on the sphere, bent into swirls, thicker along the equator and in the storm belts
lat=np.linspace(np.pi/2,-np.pi/2,H)[:,None]*np.ones((1,W)); lon=np.linspace(-np.pi,np.pi,W,endpoint=False)[None,:]*np.ones((H,1))
P=np.stack([np.cos(lat)*np.cos(lon),np.sin(lat),np.cos(lat)*np.sin(lon)],-1); rng=np.random.default_rng(4); G=rng.random((48,48,48)).astype(np.float32)
def noise(p):
    i=np.floor(p).astype(int); f=p-i; f=f*f*(3-2*f); r=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1): r=r+G[(i[...,0]+a)%48,(i[...,1]+b)%48,(i[...,2]+c)%48]*(f[...,0] if a else 1-f[...,0])*(f[...,1] if b else 1-f[...,1])*(f[...,2] if c else 1-f[...,2])
    return r
def fbm(p,o): return sum(noise(p*2**k+k*7.3)*.5**k for k in range(o))/sum(.5**k for k in range(o))
q=np.stack([fbm(P*2.1+s,4) for s in (3,17,31)],-1)-.5; q2=np.stack([fbm(P*4+q*3+s,4) for s in (5,23,41)],-1)-.5
d=fbm(P*np.array([3,5.5,3])+q*2.6+q2*1.6+9,7); belt=.045*np.exp(-(lat/.16)**2)+.05*np.exp(-((np.abs(lat)-.95)/.28)**2)-.03*np.exp(-((np.abs(lat)-.42)/.16)**2)
aus=np.sin(lat)*np.sin(np.radians(-28))+np.cos(lat)*np.cos(np.radians(-28))*np.cos(lon-np.radians(140)); belt=belt-.17*np.clip((aus-np.cos(np.radians(30)))/(1-np.cos(np.radians(30)))*2.4,0,1) # fine weather at home, so Australia is seen
c=np.clip((d+belt-.53)/.17,0,1)**1.2*255
Image.fromarray(np.stack([c,n,np.zeros_like(c)],-1).astype(np.uint8)).save(OUT+'earth-sky.jpg',quality=78,optimize=True,subsampling=0)
