# Unwraps the photo for the close-up head: old build.py, fed with this head's own positions.
import json,re,sys,os,numpy as np,cv2
from scipy.interpolate import RBFInterpolator
d=json.load(open('/tmp/head.json'));p=np.array(d['p'],np.float32).reshape(-1,3);nr=np.array(d['n'],np.float32).reshape(-1,3);uv=np.array(d['uv'],np.float32).reshape(-1,2);uv[:,1]=1-uv[:,1];ix=np.array(d['i']).reshape(-1,3)
N=1024;keep=(uv[ix]<.501).all((1,2));ix=ix[keep];X=np.zeros((N,N,6),np.float32);Z=np.full((N,N),-9,np.float32);have=np.zeros((N,N),bool)
for t in ix:
    q=uv[t]*2*N;a,b=np.floor(q.min(0)).astype(int)-1,np.ceil(q.max(0)).astype(int)+2;a=np.maximum(a,0);b=np.minimum(b,N)
    if (b<=a).any(): continue
    xs,ys=np.meshgrid(np.arange(a[0],b[0])+.5,np.arange(a[1],b[1])+.5);A,B,C=q;D=(B[1]-C[1])*(A[0]-C[0])+(C[0]-B[0])*(A[1]-C[1])
    if abs(D)<1e-9: continue
    w0=((B[1]-C[1])*(xs-C[0])+(C[0]-B[0])*(ys-C[1]))/D;w1=((C[1]-A[1])*(xs-C[0])+(A[0]-C[0])*(ys-C[1]))/D;w2=1-w0-w1;m=(w0>-.02)&(w1>-.02)&(w2>-.02)
    v=w0[...,None]*np.r_[p[t[0]],nr[t[0]]]+w1[...,None]*np.r_[p[t[1]],nr[t[1]]]+w2[...,None]*np.r_[p[t[2]],nr[t[2]]]
    s=X[a[1]:b[1],a[0]:b[0]];s[m]=v[m];have[a[1]:b[1],a[0]:b[0]]|=m
sys.argv=['x'];os.chdir('/home/claude/face-work');sys.path.insert(0,'work')
src=open('work/build.py').read()
# this head's landmarks -> the old head's
UV={'eyeL_out':(.498-.0875,.4895),'eyeL_in':(.498-.042,.4965),'eyeR_in':(.498+.042,.4965),'eyeR_out':(.498+.0875,.4895),'browL_out':(.498-.117,.4545),'browL_mid':(.498-.079,.4335),'browL_in':(.498-.027,.449),'browR_in':(.498+.027,.449),'browR_mid':(.498+.079,.4335),'browR_out':(.498+.117,.4545),'nose_tip':(.4985,.605),'nose_base':(.4985,.662),'nostL':(.483,.641),'nostR':(.5145,.641),'alaL':(.462,.628),'alaR':(.536,.628),'mouth_L':(.458,.757),'mouth_R':(.541,.757),'lip_bot':(.4995,.806)}
at=lambda u,v:X[int(v*N),int((.997-u)*N),:3] # the picture's left is the model's -x: the far half of the unwrapped head
T=eval(re.search(r"^T=(\{.*?\n.*?\n.*?\n.*?\})",src,re.M|re.S).group(1))
new={k:at(*v)[:2] for k,v in UV.items()}
new['mouth_c']=(new['mouth_L']+new['mouth_R'])/2-np.array([0,.0015])
if '--show' in os.environ.get('B',''): print({k:(v*1000).round(1).tolist() for k,v in new.items()})
XM0=X[...,0];YM0=X[...,1];front=have&(X[...,5]>.05)&(X[...,2]>.03)
f=front&(YM0<new['mouth_c'][1]-.02)&(np.abs(XM0)<.006);chin=YM0[f&(X[...,5]>.6)].min() if f.any() else 0
def edge(y): m=front&(np.abs(YM0-y)<.003);return np.abs(XM0[m]).max()
ey=(new['eyeL_in'][1]+new['eyeL_out'][1])/2
new['chin']=np.array([0,chin+.012]);new['jaw_bot']=np.array([0,chin])
for k in('jl2','jr2','jawL','jawR','cheekL','cheekR','templeL','templeR'):
    y=ey+(T[k][1]-1.6908);w=edge(max(y,chin+.006));new[k]=np.array([np.sign(T[k][0])*w*.97,y])
for x,y in((-.05,1.75),(0,1.75),(.05,1.75),(0,1.79),(-.03,1.79),(.03,1.79)): new[f'q{x}{y}']=np.array([x,ey+y-1.6908]);T[f'q{x}{y}']=(x,y)
new['fringe']=np.array([.0035,ey+.0287])
k=[q for q in new if q in T];g=RBFInterpolator(np.array([new[q] for q in k])*1000,np.array([T[q] for q in k])*1000,kernel='thin_plate_spline',smoothing=4)
XY=g(np.stack([XM0.ravel(),YM0.ravel()],1)*1000).reshape(N,N,2)/1000
XMn,Yn=XY[...,0].astype(np.float32),XY[...,1].astype(np.float32)
lines=src.split('\n');i=[n for n,l in enumerate(lines) if l.startswith('XM=np.sign')][0];lines[i]='XM=XMn;Y=Yn';lines[i+1]='front=front'
src='\n'.join(lines)
for a_,b_ in(('comp=1-np.clip(.52*sm+.45*sb+.18*plain,0,.6)','comp=1-np.clip(.08*sm+.25*sb+.12*plain,0,.6)'),('.5*sb+.35*sm','.35*sb+.05*sm'),('kc=.72+.28*','kc=.15+.85*'),('kl=.62+.38*','kl=.62+.38*'),('skinzone=1-ss(1.712,1.722,Y)','skinzone=1')):
    assert a_ in src,a_; src=src.replace(a_,b_)
src=src.replace("cv2.imwrite(OUT,","al=al*ss(.10,.42,X[...,5])*(1-ss(1.7150,1.7205,Y));np.save('/tmp/al.npy',al);out=np.dstack([rgb,al]);cv2.imwrite('/home/claude/star/img/joey-close.png',")
exec(src)
