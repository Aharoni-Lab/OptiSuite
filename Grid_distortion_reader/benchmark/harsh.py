"""
Harsh copies of simulated images (grids or sector stars): dirt over the target, a lamp spot, little light, overexposure. The geometry and
the lens stay the same, so the truth does.

    python harsh.py images harsh 777 120        # folder of images with their .json, output folder, seed, how many
"""
import sys,json,cv2,numpy as np,shutil
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
def job(a):
    src,out,seed=a; cv2.setNumThreads(1); r=np.random.default_rng(seed); src=Path(src); j=json.loads(src.read_text())
    im=src.parent/j['image']; x=cv2.imread(str(im),-1); full=65535. if x.dtype==np.uint16 else 255.
    if x.dtype==np.uint16 and x.max()<4200: full=4095.
    f=x.astype(np.float32)/full; g=f if f.ndim==2 else f.mean(2); H,W=g.shape; m=np.ones((H,W),np.float32); D=min(H,W); kinds=[]
    if r.random()<.7:
        kinds.append('dirt'); n=int(r.integers(3,14))
        for _ in range(n):
            c=(int(r.integers(0,W)),int(r.integers(0,H)))
            if r.random()<.6: cv2.ellipse(m,c,(int(D*r.uniform(.005,.05)),int(D*r.uniform(.005,.05))),float(r.uniform(0,180)),0,360,float(r.uniform(0,.6)),-1)
            else:
                p=np.cumsum(np.vstack([c,r.normal(0,D*.06,(8,2))+r.normal(0,D*.04,2)]),0).astype(np.int32); cv2.polylines(m,[p],False,float(r.uniform(.1,.6)),max(1,int(D*r.uniform(.002,.008))))
        m=cv2.GaussianBlur(m,(0,0),max(.8,D*.0015))
    if r.random()<.5:
        kinds.append('spot'); Y,X=np.mgrid[0:H,0:W]; c=(W*r.uniform(.3,.7),H*r.uniform(.3,.7)); m*=np.exp(-((X-c[0])**2+(Y-c[1])**2)/(2*(D*r.uniform(.45,.9))**2)).astype(np.float32)
    g=g*m; hi=np.percentile(g,99.5); level=.75
    if r.random()<.35: kinds.append('overexposed'); level=float(r.uniform(1.05,1.3))
    g=g/max(hi,1e-6)*level; N=float(np.exp(r.uniform(np.log(150),np.log(20000)))); kinds.append('light %d'%N)
    g=r.poisson(np.clip(g,0,None)*N)/N+r.normal(0,2.5/N,g.shape); g=np.clip(g,0,1); name=src.stem+'.png'
    cv2.imwrite(str(Path(out)/name),np.round(g*255).astype(np.uint8)); j['image']=name; j['harsh']=kinds; (Path(out)/src.name).write_text(json.dumps(j)); return kinds
if __name__=='__main__':
    src,out,seed,n=Path(sys.argv[1]),Path(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]); out.mkdir(parents=True,exist_ok=True)
    F=sorted(src.glob('*.json'))[:n]
    with ProcessPoolExecutor(3) as ex: K=list(ex.map(job,[(str(f),str(out),seed+i) for i,f in enumerate(F)]))
    print(len(K),K[:4])
