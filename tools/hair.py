# Joey's own hair: a shape laid over the head of the close-up body, wearing the hair from the family photo. Writes img/joey-hair.jpg + assets/joey-hair.json
import json,numpy as np,cv2
from scipy.ndimage import gaussian_filter,gaussian_filter1d
rng=np.random.default_rng(4)
d=json.load(open('/tmp/head.json'));p=np.array(d['p'],float).reshape(-1,3);uv=np.array(d['uv']).reshape(-1,2);uv[:,1]=1-uv[:,1];ix=np.array(d['i']).reshape(-1,3)
t=ix[(uv[ix]<.501).all((1,2))];tri=p[t]; tri=tri[~((np.abs(tri[:,:,0])>.0835).any(1)&(tri[:,:,1]<1.69).any(1))] # without the ears
EY=1.667;C=np.array([0,EY+.035,.050]);NT,NV=128,44
ss=lambda a,b,x:(lambda q:q*q*(3-2*q))(np.clip((x-a)/(b-a),0,1))
def ray(o,D): # distance to the head along unit directions
    a=tri[:,0];e1=tri[:,1]-a;e2=tri[:,2]-a;s=o-a;q=np.cross(s,e1);e2q=(e2*q).sum(1);out=np.zeros(len(D))
    for i,v in enumerate(D):
        h=np.cross(v,e2);A=(e1*h).sum(1);A=np.where(np.abs(A)<1e-12,1e-12,A);u=(s*h).sum(1)/A;w=(q@v)/A;tt=e2q/A;m=(u>-.001)&(w>-.001)&(u+w<1.001)&(tt>0);out[i]=tt[m].max() if m.any() else np.nan
    return out
th=np.linspace(-np.pi,np.pi,NT+1) # 0 is straight ahead, + his left (x>0, picture right)
AT=np.abs(th)*180/np.pi
# lower edge of the hair, mm from the eyes, by angle: fringe, temple, sideburn, over the ear, nape
edge=np.interp(AT,[0,18,34,48,58,66,74,84,92,104,116,130,150,180],[24,24,23,20,14,5,-3,-9,3,16,6,-25,-48,-52])
edge=gaussian_filter1d(edge,1.2,mode='wrap')+gaussian_filter1d(rng.normal(0,3.2,NT+1),.8,mode='wrap')*(AT<60)
# by angle: how far down (polar angle) the edge lies
el=np.linspace(np.pi/2,-1.35,200)
def dirs(a,e): return np.stack([np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e)],-1)
G=np.zeros((NT+1,len(el)))
for i in range(NT): G[i]=ray(C,dirs(np.full(len(el),th[i]),el))
G[NT]=G[0]
for i in range(NT+1):
    b=np.isnan(G[i]); G[i,b]=np.interp(el[b][::-1],el[~b][::-1],G[i,~b][::-1])[::-1] if (~b).any() else .09
G=gaussian_filter(G,(2.0,3),mode=('wrap','nearest'))
low=np.zeros(NT+1)
for i in range(NT+1):
    y=C[1]+G[i]*np.sin(el)-EY;low[i]=np.interp(-edge[i]/1000,-y,el)
v=np.linspace(0,1,NV)
def thick(i,k): # metres of hair above the skin
    a=AT[i];top=.025;side=np.interp(a,[0,40,60,80,110,180],[.0195,.022,.0225,.020,.018,.018]);tip=np.interp(a,[0,40,56,70,84,110,180],[.0095,.0095,.0085,.0045,.002,.002,.0015])
    w=top+(side-top)*ss(.05,.5,k);return w+(tip-w)*ss(np.interp(a,[0,50,75,180],[.72,.66,.45,.55]),1,k)
def shell(extra): 
    P=np.zeros((NT+1,NV,3))
    for i in range(NT+1):
        e=np.pi/2+(low[i]-np.pi/2)*v;r=np.interp(-e,-el,G[i]);T=np.array([thick(i,k) for k in v])+extra*(1-.55*ss(.75,1,v))
        clump=.0012*np.sin(th[i]*19+2.1*np.sin(th[i]*7))*ss(.2,.7,v)
        P[i]=C+dirs(np.full(NV,th[i]),e)*(r+T+clump)[:,None]
    return P
P=shell(0)
def normals(P):
    a=np.gradient(np.concatenate([P[-3:-1],P,P[1:3]]),axis=0)[2:-2];b=np.gradient(P,axis=1);n=np.cross(b,a);l=np.linalg.norm(n,axis=2,keepdims=True);n=n/np.maximum(l,1e-9);n[:,0]=[0,1,0];o=((P-C)*n).sum(2,keepdims=True);return n*np.where(o<0,-1,1)
N=normals(P)
# ---- the picture on it. u: round the head, v: crown to edge
W,H=2048,1024;YAW,PIT,D=.17,-.035,.6
lev=cv2.imread('lev.png').astype(np.float32)/255
U,V=np.meshgrid((np.arange(W)+.5)/W*NT,(np.arange(H)+.5)/H*(NV-1))
samp=lambda A:np.stack([cv2.remap(A[...,k].astype(np.float32).T,U.astype(np.float32),V.astype(np.float32),cv2.INTER_LINEAR) for k in range(3)],-1)
X=samp(P);Nn=samp(N)
def cam(q,pt=True):
    r=q-np.array([0,EY,.135]) if pt else q;c,s=np.cos(YAW),np.sin(YAW);x=r[...,0]*c+r[...,2]*s;z=-r[...,0]*s+r[...,2]*c;y=r[...,1];c,s=np.cos(PIT),np.sin(PIT);return np.stack([x,y*c-z*s,y*s+z*c],-1)
q=cam(X);nq=cam(Nn,False);f=4000*D/(D-q[...,2]);px=(600+f*q[...,0]).astype(np.float32);py=(560-f*q[...,1]).astype(np.float32)
toC=np.array([0,0,D])-q;toC/=np.linalg.norm(toC,axis=-1,keepdims=True);face=(nq*toC).sum(-1)
shot=cv2.remap(lev,px,py,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
lum=lambda a:a@np.array([.114,.587,.299],np.float32)
hsv=cv2.cvtColor(shot,cv2.COLOR_BGR2HSV);dark=lum(shot)<.36
# only real hair: the dark mass between fringe and crown
lm=(lum(lev)<.33).astype(np.uint8);m=np.zeros_like(lm);cv2.fillPoly(m,[np.array([(262,500),(245,420),(255,300),(310,215),(420,150),(520,118),(640,118),(740,160),(810,240),(850,330),(838,440),(815,500),(790,470),(700,425),(600,432),(480,440),(360,452),(330,500),(300,540)],np.int32)],1);lm=cv2.erode(cv2.morphologyEx(lm&m,cv2.MORPH_CLOSE,np.ones((13,13))),np.ones((9,9)))
good=cv2.remap(lm.astype(np.float32),px,py,cv2.INTER_LINEAR)*ss(.22,.5,face);good=cv2.GaussianBlur(good.astype(np.float32),(0,0),6)*ss(.5,.95,cv2.remap(lm.astype(np.float32),px,py,cv2.INTER_LINEAR))
# elsewhere: strands drawn in the colours of his own hair
pal=lev[lm>0];pl=lum(pal);o_=np.argsort(pl);pal=pal[o_];pal=cv2.GaussianBlur(pal[::50][None].astype(np.float32),(0,0),25)[0];pal=pal[(np.linspace(.03,.97,256)*(len(pal)-1)).astype(int)]
def st(sig,seed,rows): r=np.random.default_rng(seed).normal(0,1,(rows,W));r=cv2.resize(r.astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC);r=np.roll(cv2.GaussianBlur(np.hstack([r,r,r]),(0,0),sigmaX=sig,sigmaY=.1)[:,W:2*W],0);return (r-r.mean())/r.std()
xx,yy=np.meshgrid(np.arange(W),np.arange(H));bx=lambda a,sx,sy,seed:cv2.resize(cv2.GaussianBlur(np.random.default_rng(seed).normal(0,1,(16,32)).astype(np.float32),(0,0),1),(W,H),interpolation=cv2.INTER_CUBIC)*a
flow=(xx+bx(60,1,1,5)+bx(25,1,1,6)*yy/H).astype(np.float32)%W
bend=lambda a:cv2.remap(np.hstack([a,a[:,:2]]),flow,yy.astype(np.float32),cv2.INTER_LINEAR)
h_=.55*bend(st(1.0,11,5))+.6*bend(st(3,12,6))+.5*bend(st(9,13,7))+.25*bx(2.2,1,1,8)
rk=np.clip(.5+.2*h_/h_.std(),0,1);syn=pal[(rk*255).astype(int)]
hot=ss(.30,.42,lum(shot))*ss(.35,.8,V/(NV-1));skinny=ss(.10,.2,shot[...,2]-shot[...,0])*ss(.5,.9,V/(NV-1));good=good*(1-np.maximum(hot,skinny)) # forehead that shows between the hairs
good=cv2.GaussianBlur(good.astype(np.float32),(0,0),2)
gm=0
def even(a,w,sig=60): L=lum(a);lo=cv2.GaussianBlur(L*w,(0,0),sig)/np.maximum(cv2.GaussianBlur(w,(0,0),sig),1e-3);return a*(.115/np.maximum(lo,.03))[...,None]**.8
shot2=even(shot,good+1e-3);g_=cv2.GaussianBlur(shot2,(0,0),45);grey=np.median(pal,0);shot2=shot2*(.4+.6*(grey/grey.mean())/(g_/np.maximum(g_.mean(-1,keepdims=True),1e-3)))
syn=even(syn,np.ones((H,W),np.float32))
img=syn*(1-good[...,None])+shot2*good[...,None];img=np.clip(img*1.25,0,1)
# strands stand out as a normal-free height for the shader and let the edge end in single hairs: alpha
hpass=lum(img)-cv2.GaussianBlur(lum(img),(0,0),5)
def streak(sig,seed): r=np.random.default_rng(seed).normal(0,1,(9,W));r=cv2.resize(r.astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC);r=cv2.GaussianBlur(r,(0,0),sig,sigmaY=.1);return (r-r.mean())/r.std()
s1=streak(5,1);s2=streak(1.6,2);vv=(np.arange(H)+.5)[:,None]/H
alpha=ss(-.6,.6,(1-vv)*30-1.2-.4*s1-.7*s2)
np.save('/tmp/hairtex.npy',np.dstack([img,alpha]))
cv2.imwrite('/home/claude/star/img/joey-hair.png',(np.dstack([img,alpha])*255+.5).astype(np.uint8))
cv2.imwrite('hairtex.jpg',(np.vstack([img,np.repeat(good[...,None],3,2)])*255)[::2,::2])
O=np.array([0,1.63063,.0491])
R=lambda a,k=5:[round(float(z),k) for z in np.asarray(a).ravel()]
idx=[]
for i in range(NT):
    for j in range(NV-1): a=i*NV+j;b=a+NV;idx+=[a,a+1,b,b,a+1,b+1]
UVs=np.stack(np.meshgrid(np.arange(NT+1)/NT,1-v,indexing='ij'),-1)
json.dump({'n':NV,'pos':R(P-O),'nor':R(N,3),'uv':R(UVs,4),'index':idx},open('/home/claude/star/assets/joey-hair.json','w'),separators=(',',':'));print('ok',P.min((0,1)),P.max((0,1)),low.min())
