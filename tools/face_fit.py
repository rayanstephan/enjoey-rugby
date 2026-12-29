# Fits the star's head shape (sliders in assets/faces.bin) to landmarks measured on the family photo, then writes the values.
import json,struct,sys,numpy as np
sys.path.insert(0,'/home/claude/face-work/work')
from lm import LM
A='/home/claude/star/assets/'
import base64
T={'int16':'<i2','uint16':'<u2','uint8':'u1','int8':'i1'}
def op(f):
    b=base64.b64decode(json.load(open(A+f.replace('.bin','.json'))));n=struct.unpack('<I',b[:4])[0];h=json.loads(b[4:4+n]);at=4+n
    def g(o):
        for k,v in list(o.items()):
            if isinstance(v,list) and len(v)==3 and isinstance(v[0],str) and v[0] in T: o[k]=np.frombuffer(b,T[v[0]],v[2],at+v[1])
        return o
    return h,g
P,g=op('players.bin');L=g(P['levels'][0]);F,g2=op('faces.bin');FL=g2(F['levels'][0])
pos=L['pos'].reshape(-1,3)/18000.;uv=L['uv'].reshape(-1,2)/65535.;pt=L['point'];idx=L['index'].reshape(-1,3)
names=F['names'];K=len(names);n=len(FL['ids']);row=-(-n//8);mv=np.zeros((K,len(pos),3));at=0
for k in range(K):
    bits=np.unpackbits(FL['has'][k*row:(k+1)*row],bitorder='little')[:n].astype(bool);c=int(FL['count'][k]);mv[k,FL['ids'][bits]]=FL['move'][at:at+c*3].reshape(-1,3)/F['scale'];at+=c*3
hd=(uv[idx]<.5).all((1,2));tri=idx[hd];tuv=uv[tri]*2
def locate(u,v): # barycentric weights over points
    a,b,c=tuv[:,0],tuv[:,1],tuv[:,2];p=np.array([u,v]);d=(b[:,1]-c[:,1])*(a[:,0]-c[:,0])+(c[:,0]-b[:,0])*(a[:,1]-c[:,1]);d[d==0]=1e-12
    w0=((b[:,1]-c[:,1])*(p[0]-c[:,0])+(c[:,0]-b[:,0])*(p[1]-c[:,1]))/d;w1=((c[:,1]-a[:,1])*(p[0]-c[:,0])+(a[:,0]-c[:,0])*(p[1]-c[:,1]))/d;w=np.stack([w0,w1,1-w0-w1],1);i=np.argmax(w.min(1));return pt[tri[i]],w[i]
S=lambda u,v:(u,v)
UV={'eyeL_out':(.498-.0875,.4895),'eyeL_in':(.498-.042,.4965),'eyeR_in':(.498+.042,.4965),'eyeR_out':(.498+.0875,.4895),
'browL_out':(.498-.117,.4545),'browL_mid':(.498-.079,.4335),'browL_in':(.498-.027,.449),'browR_in':(.498+.027,.449),'browR_mid':(.498+.079,.4335),'browR_out':(.498+.117,.4545),
'nose_tip':(.4985,.605),'nose_base':(.4985,.662),'nostL':(.483,.641),'nostR':(.5145,.641),'alaL':(.462,.628),'alaR':(.536,.628),
'mouth_L':(.458,.757),'mouth_R':(.541,.757),'lip_bot':(.4995,.806)}
W={k:locate(*v) for k,v in UV.items()}
# the photo, turned level and in metres (eye centres 62 mm apart), y up from the eyes
a=np.array(LM['eyeL'],float);b=np.array(LM['eyeR'],float);s=.062/np.hypot(*(b-a));th=np.arctan2(*(b-a)[::-1]);c=(a+b)/2
R=np.array([[np.cos(th),np.sin(th)],[-np.sin(th),np.cos(th)]])
lev=lambda p:(lambda q:np.array([q[0],-q[1]]))(R@(np.array(p,float)-c)*s)
ph={k:lev(v) for k,v in LM.items()}
# average left and right: the head model is even
def even(l,r): x=(ph[r][0]-ph[l][0])/2;y=(ph[r][1]+ph[l][1])/2;ph[l]=np.array([-x,y]);ph[r]=np.array([x,y])
for l in list(ph):
    r=l.replace('L','R')
    if 'L' in l and r in ph: even(l,r)
even('jl2','jr2')
for k in('nose_tip','nose_base','lip_bot','chin','jaw_bot'): ph[k][0]=0
for k in ph: ph[k][0]*=-1 # the left of the picture is his right... of the head model, whose x runs the other way
def silhouette(p,y): # half width of the face at a height, ears left out
    f=p[np.unique(pt[tri])];m=(np.abs(f[:,1]-y)<.006)&(f[:,2]>.055);return np.abs(f[m][:,0]).max()
x=np.zeros(K);reg=np.array([.02 if n in('african','caucasian','asian','age','eyeBag') else .004 for n in names]);reg[[names.index(q) for q in('fat','neckWide','cheekFull','round')]]=.0015
keys=list(UV);wt={k:1. for k in keys};wt.update({k:.5 for k in keys if 'brow' in k})
allp=np.unique(pt[tri])
for it in range(14):
    p=pos+np.tensordot(x,mv,1);e0=(p[W['eyeL_in'][0]].T@W['eyeL_in'][1]+p[W['eyeR_out'][0]].T@W['eyeR_out'][1]+p[W['eyeL_out'][0]].T@W['eyeL_out'][1]+p[W['eyeR_in'][0]].T@W['eyeR_in'][1])/4
    rows=[];rhs=[]
    # scale: the model may be a little larger than 62 mm between the eyes; use its own eye distance
    ed=((p[W['eyeL_out'][0]].T@W['eyeL_out'][1])[0]+(p[W['eyeL_in'][0]].T@W['eyeL_in'][1])[0]);sc=1.0 if it==0 else sc; sc=np.clip(ed/.062,.97,1.04)
    for k in keys:
        i,w=W[k];cur=p[i].T@w;J=np.tensordot(mv[:,i],w,axes=([1],[0]))
        tgt=ph[k]*sc+np.array([0,e0[1]])
        for d in(0,1): rows.append(J[:,d]*wt[k]);rhs.append((tgt[d]-cur[d])*wt[k]+J[:,d]@x*wt[k])
    f=allp[p[allp,2]>.05]
    m=f[(np.abs(p[f,0])<.004)&(p[f,1]<e0[1]-.075)&(p[f,2]>.09)]
    if len(m): i=m[np.argmin(p[m,1])];y=(ph['chin'][1]*.35+ph['jaw_bot'][1]*.65)*sc+e0[1];rows.append(mv[:,i,1]*1.4);rhs.append((y-p[i,1])*1.4+mv[:,i,1]@x*1.4)
    M=np.vstack([np.array(rows),np.diag(reg)]);r=np.r_[rhs,np.zeros(K)];nx=np.linalg.lstsq(M,r,rcond=None)[0];x=x*.4+np.clip(nx,-.75,.75)*.6
p=pos+np.tensordot(x,mv,1)
err=[np.hypot(*((p[W[k][0]].T@W[k][1])[:2]-ph[k]*sc-np.array([0,e0[1]])))*1000 for k in keys];print('scale',round(sc,3),'eye y',e0[1],'landmark miss mm: mean',np.mean(err).round(2),'max',np.max(err).round(2))
print({k:round(float(v),2) for k,v in zip(names,x) if abs(v)>.12})
for n_,v_ in {'mouthCorners':.75,'round':.35,'cheekFull':.45,'jawBones':-.35,'square':-.2,'browTilt':-.25,'lipTopFull':.2}.items(): x[names.index(n_)]+=v_ # what the landmarks do not show: his soft jaw, full cheeks and slight smile
json.dump([round(float(v),3) for v in x],open('/tmp/sliders.json','w'))

wide=[[1.535,0,.03],[1.5686,.0125,.026],[1.5916,.0175,.043],[1.6335,.0150,.058],[1.6707,.0070,.06],[1.705,0,.06]] # height, metres further out, half width before: read off the first fit against the photo's outline
q='/home/claude/star/src/star/look.js'
open(q,'w').write("// Joey's looks on the close-up body. face: how the head differs from the plain one, fitted to the family photo (tools/face_fit.py);\n// wide: how much further out his cheeks and jaw go, [height, metres]; build: how solid his frame is.\nexport const LOOK = {\n  skin: '#c4917b', hair: '#30211a', eyes: '#3a2318', style: 'joey', beard: 0, build: 1.2, chin: 0.008, lids: 0.2, smooth: 1,\n  face: ["+', '.join(f'{v:.3g}' for v in x)+"],\n  wide: "+json.dumps(wide)+",\n};\n// His own face and hair, unwrapped for this head from the family photo.\nimport { mane } from './mane.js';\nconst face = new Promise((done) => { const i = new Image(); i.onload = () => { LOOK.photo = i; done(i); }; i.onerror = () => done(null); i.src = new URL('../../img/joey-close.png', import.meta.url).href; });\nexport const faceReady = Promise.all([face, mane.then((m) => { LOOK.mane = m; })]);\n")
