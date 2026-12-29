
import glob,numpy as np,cv2
f=sorted(glob.glob('/tmp/pano/p-*.png')); o=np.concatenate([cv2.imread(x) for x in f],1); cv2.imwrite('/tmp/pano/all.png',o); H,W=o.shape[:2]; print(W,H)
W2=4096*2; H2=int(round(H*W2/W)); a=cv2.resize(o,(W2,H2),interpolation=cv2.INTER_AREA).astype(np.float32)/255; lin=a**2.2
# people in clothes of many colours: only the pale grey bits in the stands
hsv=cv2.cvtColor((a*255).astype(np.uint8),cv2.COLOR_BGR2HSV).astype(np.float32); yy=np.arange(H2)[:,None]/H2; hor=0.56/0.76; stand=((yy<hor-0.005)&(yy>0.28)).astype(np.float32); m=stand*(hsv[...,1]<70)*(hsv[...,2]>45); m=cv2.GaussianBlur(m.astype(np.float32),(0,0),1.2)
rng=np.random.default_rng(3); pal=np.float32([[1,1,1],[1,1,1],[.95,.93,.9],[.75,.22,.2],[.2,.45,.8],[.25,.6,.3],[.9,.75,.25],[.35,.35,.4],[.75,.6,.5],[.55,.35,.65],[.2,.25,.35]])[:, ::-1]
c=pal[rng.integers(0,len(pal),(H2//9+1,W2//7+1))]; c=cv2.resize(c,(W2+7,H2+9),interpolation=cv2.INTER_NEAREST)[:H2,:W2]; big=cv2.resize(rng.random((6,90)).astype(np.float32),(W2,H2),interpolation=cv2.INTER_CUBIC)[...,None]
lin=lin*(1-m[...,None]*.75)+lin*c**1.4*1.35*(0.8+0.5*big)*m[...,None]*.75
lum=lin.max(-1,keepdims=True); lin=lin*(1+9*np.clip((lum-.8)/.2,0,1)) # lamps are far brighter than paper white
r=7; p=np.concatenate([lin[:,-64:],lin,lin[:,:64]],1); g=np.mgrid[-r-1:r+2,-r-1:r+2]; d=np.hypot(*g); k=np.clip(r+.5-d,0,1); k*=0.8+0.35*(d/r)**2; k/=k.sum()
b=cv2.filter2D(p.astype(np.float32),-1,k.astype(np.float32),borderType=cv2.BORDER_REPLICATE)[:,64:-64]; b=cv2.resize(b,(4096,H2//2),interpolation=cv2.INTER_AREA)
b=np.clip(b,0,None); b=b/(1+np.clip(b-0.75,0,None)*0.9); q=(np.clip(b,0,1)**(1/2.2)*255+rng.random(b.shape)-.5).clip(0,255).astype(np.uint8); cv2.imwrite('/home/claude/enjoey-rugby/assets/arena.jpg',q,[cv2.IMWRITE_JPEG_QUALITY,86]); print(q.shape)
v=np.zeros((2*q.shape[0],2048,3),np.uint8); v[:q.shape[0]]=q[:,:2048]; v[q.shape[0]:]=q[:,2048:]; cv2.imwrite('/tmp/pano/see.png',v)
