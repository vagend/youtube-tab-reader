"""Draws made-up tab notes to train the number reader. Labels: 0-24 = fret, 25 = X, 26 = no note centered here."""
import numpy as np,cv2,random,subprocess
from PIL import Image,ImageDraw,ImageFont
Q=64;W,H=int(2.1*Q),int(1.3*Q);OW,OH=42,26  # Q = one string gap
fl=[f.split(':')[0] for f in subprocess.check_output(['fc-list',':','file'],text=True).split('\n')]
fl=[f for f in fl if f.endswith(('ttf','otf')) and not any(b in f for b in('Italic','Oblique','Thin','ExtraLight','unifont','moji','Symbol','Black','ipa','noto-cjk','CJK'))]
def ok(f):
    try:
        F=ImageFont.truetype(f,40);return F.getbbox('8')[2]>5 and F.getmask('1').getbbox()!=F.getmask('8').getbbox()
    except Exception:return False
fl=[f for f in fl if ok(f)];sans=[f for f in fl if 'Sans' in f or 'Inter' in f or 'Carlito' in f or 'Loma' in f and 'Mono' not in f]
def one(seed):
    r=random.Random(seed);u=r.uniform;npr=np.random.default_rng(seed)
    f=r.choice(sans if r.random()<.75 else fl);cap=u(.6,.88)*Q
    F=ImageFont.truetype(f,60);b=F.getbbox('8');F=ImageFont.truetype(f,max(8,int(60*cap/(b[3]-b[1]))));b=F.getbbox('8');hh=(b[1]+b[3])/2
    im=Image.new('L',(W*3,H*3));d=ImageDraw.Draw(im);cx,cy=W*1.5+u(-.07,.07)*Q,H*1.5+u(-.07,.07)*Q
    ink=int(255*u(.45,1));ln=int(ink*u(.12,1));sk=int(min(255,ink*u(.9,1.6)));lw=max(1,int(u(.03,.1)*Q))
    kind=r.random();lab=26
    for k in(-1,0,1):d.line([(0,H*1.5+k*Q),(W*3,H*1.5+k*Q)],fill=ln,width=lw)
    def put(s,x,stem=True):
        w=F.getlength(s);m=u(0,.15)*Q
        d.rectangle([x-w/2-m,cy-cap*.55,x+w/2+m,cy+cap*.55],fill=0);d.text((x-w/2,cy-hh),s,font=F,fill=ink)
        if stem and r.random()<.7:d.line([(x+u(-.1,.1)*Q,cy+u(.5,.8)*Q),(x+u(-.05,.05)*Q,H*3)],fill=sk,width=max(2,int(u(.06,.13)*Q)))
        return w
    rs=lambda:'X' if r.random()<.08 else str(r.randrange(25))
    if kind<.5:
        lab=r.randrange(26);s='X' if lab==25 else str(lab);w=put(s,cx)
        if r.random()<.12:
            d.text((cx-w/2-F.getlength('('),cy-hh),'(',font=F,fill=ink);d.text((cx+w/2,cy-hh),')',font=F,fill=ink)
        elif r.random()<.05:
            q=max(w*.75,cap*.8);d.ellipse([cx-q,cy-q,cx+q,cy+q],outline=ink,width=3)
        for sg in(-1,1):
            if r.random()<.6:
                t=rs();put(t,cx+sg*(w/2+F.getlength(t)/2+u(.3,1.2)*Q))
    elif kind<.75: # off center
        s=rs();w=F.getlength(s);o=u(.22,1.4)*Q;put(s,cx+r.choice((-1,1))*o)
    else:
        for _ in range(r.randrange(3)):
            x=W*1.5+u(-1,1)*Q;y0=r.choice((0,cy+u(-.6,.6)*Q));d.line([(x,y0),(x,H*3)],fill=sk,width=max(2,int(u(.05,.15)*Q)))
    if kind>.75 and r.random()<.35:
        x=cx+u(-1,1)*Q;d.rectangle([x-u(.2,.9)*Q,cy-cap*.55,x+u(.2,.9)*Q,cy+cap*.55],fill=0)
    if kind>.75 and r.random()<.3:put(rs(),cx+r.choice((-1,1))*u(1,1.6)*Q)
    if kind>.75 and r.random()<.3:
        x=cx+u(-.8,.8)*Q;d.line([(x,0),(x+u(-.3,.3)*Q,cy+u(-.5,.5)*Q)],fill=ink,width=5)
    if r.random()<(.15 if kind<.75 else .35):
        x,y,q=cx+u(-1,1)*Q,cy+r.choice((-1,1))*u(.6,1)*Q,u(.5,1)*Q;d.arc([x-q,y-q*.4,x+q,y+q*.4],0,180,fill=ink,width=4)
    if r.random()<.1:
        x=cx+r.choice((-1,1))*u(.8,1.2)*Q;d.line([(x-.2*Q,cy+.25*Q),(x+.2*Q,cy-.25*Q)],fill=ink,width=5)
    a=np.asarray(im,np.float32)[H:2*H,W:2*W]/255
    z=u(.5,1);a=cv2.resize(a,(int(OW*z),int(OH*z)),interpolation=cv2.INTER_AREA);a=cv2.resize(a,(OW,OH),interpolation=cv2.INTER_CUBIC)
    a=cv2.GaussianBlur(a,(3,3),u(.2,1));a=a+npr.normal(0,u(0,.03),a.shape)
    if r.random()<.5:  # video-like compression
        e=cv2.imencode('.jpg',np.clip(245-a*220,0,255).astype(np.uint8),[1,r.randrange(35,90)])[1]
        a=(245-cv2.imdecode(e,0).astype(np.float32))/220
    return nm(a),lab
def nm(a):return np.clip(a/max(a.max(),.3),0,1).astype(np.float32).ravel()
