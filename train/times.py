"""Draws made-up halves of time signatures: one number, 1-17, filling the picture from top to bottom. The last label means it is something else."""
import numpy as np,cv2,random,os
from PIL import Image,ImageDraw,ImageFont
from synth import nm
from marks import up,fl
OW,OH=42,26;K=4;BR=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../web/vendor/alphatab/font/Bravura.otf')
bold=[f for f in fl if 'Bold' in f] or up
def one(seed):
    r=random.Random(seed);u=r.uniform;npr=np.random.default_rng(seed);W,H=OW*K,OH*K;ink=int(255*u(.6,1))
    def glyph(text,font,h,shear=0,wide=1):  # drawn alone, cut to its ink, then set to height h
        F=ImageFont.truetype(font,120);b=F.getbbox(text);im=Image.new('L',(b[2]-b[0]+20,b[3]-b[1]+20));ImageDraw.Draw(im).text((10-b[0],10-b[1]),text,font=F,fill=255);a=np.array(im);y,x=np.nonzero(a>40)
        if not len(y):return np.zeros((int(h),4),np.uint8)
        a=a[y.min():y.max()+1,x.min():x.max()+1];n=a.shape[0];w=int(a.shape[1]+abs(shear)*n)+2
        a=cv2.warpAffine(a,np.float32([[1,-shear,max(0,shear)*n],[0,1,0]]),(w,n));return cv2.resize(a,(max(3,int(w*h/n*wide)),max(3,int(h))),interpolation=cv2.INTER_AREA)
    def number(n):
        if r.random()<.55:return ''.join(chr(0xE080+int(c)) for c in str(n)),BR
        return str(n),r.choice(bold if r.random()<.7 else up)
    a=np.zeros((H*3,W*3),np.uint8)
    def paste(g,cx,top):
        x=int(W*1.5+cx-g.shape[1]/2);y=int(H+top);h=min(g.shape[0],a.shape[0]-y);w=min(g.shape[1],a.shape[1]-x)
        if x>=0 and y>=0 and h>0 and w>0:a[y:y+h,x:x+w]=np.maximum(a[y:y+h,x:x+w],g[:h,:w])
    lab=17;sh=r.choice((0,0,u(0,.35)));wd=u(.8,1.25)
    if r.random()<.72:
        n=r.choice((1,2,2,3,3,4,4,4,5,5,6,6,7,7,8,8,9,9,10,11,12,12,13,14,15,16,16,17));t,f=number(n);lab=n-1;h=H*u(.84,1.06);top=u(-.06,.08)*H;paste(glyph(t,f,h,sh,wd),u(-.07,.07)*W,top)
        if r.random()<.8: # the other number of the signature, just outside
            t,f2=number(r.choice((2,4,4,8,16,3,6)));g=glyph(t,f,h,sh,wd) if (f==BR)==(ord(t[0])>999) else glyph(t,f2,h,sh,wd);paste(g,0,top+h*u(.98,1.08) if r.random()<.5 else top-g.shape[0]*u(.98,1.08))
    else:
        q=r.random()
        if q<.35: # letters of the word TAB, and other letters
            s=r.choice('TTTAAABBBEGCPHxX');h=H*u(.5,1);y=u(-.3,.5)*H;paste(glyph(s,r.choice(fl),h),u(-.1,.1)*W,y)
            if r.random()<.7:paste(glyph(r.choice('TAB'),r.choice(fl),h),u(-.1,.1)*W,y+h*u(1.05,1.3))
        elif q<.65: # fret numbers, much smaller
            h=H*u(.25,.5)
            for k in range(r.randrange(1,3)):paste(glyph(str(r.randrange(25)),r.choice(up),h),u(-.12,.12)*W,u(-.2,.9)*H)
        elif q<.8: # half of a number
            t,f=number(r.randrange(1,17));paste(glyph(t,f,H*u(1.7,2.3),sh,wd),u(-.1,.1)*W,-H*r.choice((0,1))*u(.85,1.15))
        else:
            for _ in range(r.randrange(1,5)):cv2.line(a,(int(W*u(1,2)),int(H*u(1,2))),(int(W*u(1,2)),int(H*u(1,2))),255,r.randrange(2,12))
    a=a.astype(np.float32)/255*ink
    gap=H*u(.36,.9);y=H*u(.6,1.2);line=ink*u(.1,.7);th=r.randrange(2,8)
    while y<2*H: # the strings
        a[int(y):int(y)+th]=np.maximum(a[int(y):int(y)+th],line);y+=gap
    if r.random()<.25:a[:,int(W*(1.5+r.choice((-1,1))*u(.38,.5)))-4:][:,:r.randrange(3,10)]=ink  # a bar line close by
    a=a[H:2*H,W:2*W]/255;z=u(.45,1);a=cv2.resize(a,(int(OW*z),int(OH*z)),interpolation=cv2.INTER_AREA);a=cv2.resize(a,(OW,OH),interpolation=cv2.INTER_CUBIC)
    a=cv2.GaussianBlur(a,(3,3),u(.2,1))+npr.normal(0,u(0,.03),a.shape)
    if r.random()<.5:
        e=cv2.imencode('.jpg',np.clip(245-a*220,0,255).astype(np.uint8),[1,r.randrange(35,90)])[1];a=(245-cv2.imdecode(e,0).astype(np.float32))/220
    return nm(a),lab
