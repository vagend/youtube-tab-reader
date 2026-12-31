"""Draws made-up rests in the middle of the staff. Labels: whole, half, quarter, 8th, 16th, 32nd, something else."""
import numpy as np,cv2,random
from PIL import Image,ImageDraw,ImageFont
from synth import nm,sans
from marks import fl
from times import BR
OW,OH=42,26;K=4;G=OH*K/2.6   # the picture is 2.6 string gaps tall, centered on the middle of the staff
def one(seed):
    r=random.Random(seed);u=r.uniform;npr=np.random.default_rng(seed);W,H=OW*K,OH*K;ink=int(255*u(.6,1));lab=6
    im=Image.new('L',(W*3,H*3));d=ImageDraw.Draw(im);cx=W*1.5+u(-.12,.12)*G;cy=H*1.5;top=cy-2.5*G
    line=int(ink*u(.1,.7));lw=max(1,int(u(.03,.1)*G))
    for k in range(6):d.line([(0,top+k*G),(W*3,top+k*G)],fill=line,width=lw)
    def text(s,f,h,x,y,box='H'):
        F=ImageFont.truetype(f,100);b=F.getbbox(box);F=ImageFont.truetype(f,max(8,int(100*h/(b[3]-b[1]))));b=F.getbbox(s);d.text((x-(b[0]+b[2])/2,y-(b[1]+b[3])/2),s,font=F,fill=ink)
    q=r.random();space=u(.5,.95)*G
    if q<.62:
        lab=r.randrange(6)
        if lab<2: # a block hanging from a string, or sitting on one
            y=top+r.choice((1,2,2,2,3))*G;w=u(.5,.95)*G;h=u(.22,.5)*G
            d.rectangle([cx-w/2,y-h if lab else y,cx+w/2,y if lab else y+h],fill=ink)
        else:
            F=ImageFont.truetype(BR,int(4*space));s=chr(0xE4E3+lab);b=F.getbbox(s);d.text((cx-(b[0]+b[2])/2,cy+u(-.45,.45)*G-(b[1]+b[3])/2),s,font=F,fill=ink)
    elif q<.82: # numbers on their strings
        for _ in range(r.randrange(1,4)):
            x=cx+u(-.5,.5)*G*(r.random()<.5);k=r.randrange(1,5);s=str(r.randrange(25));F=ImageFont.truetype(r.choice(sans),int(G));w=F.getlength(s);d.rectangle([x-w/2,top+k*G-.4*G,x+w/2,top+k*G+.4*G],fill=0);text(s,r.choice(sans),u(.6,.85)*G,x,top+k*G,'8')
    elif q<.9:text(r.choice('TAB()<>XxPHM'),r.choice(fl),u(.6,1.8)*G,cx,cy+u(-1,1)*G)
    if q>.55 and lab==6 or r.random()<.15:
        for _ in range(r.randrange(3)):
            a=u(.5,3)*G;y=cy+u(-1.6,1.6)*G;x=cx+u(-1.5,1.5)*G;d.arc([x-a,y,x+a,y+u(.3,1.5)*G],r.choice((0,180)),r.choice((180,360)),fill=ink,width=r.randrange(3,8))
        if r.random()<.5:
            x=cx+u(-1,1)*G;y=cy+u(-1,1)*G;d.line([(x,y),(x+u(-.8,.8)*G,y+u(-.6,.6)*G)],fill=ink,width=r.randrange(4,9))
    if r.random()<.35: # a neighbor off to the side
        x=cx+r.choice((-1,1))*u(1.1,2)*G;text(str(r.randrange(25)),r.choice(sans),u(.6,.85)*G,x,top+r.randrange(1,5)*G,'8')
    if r.random()<.15:x=cx+r.choice((-1,1))*u(1,2)*G;d.line([(x,0),(x,H*3)],fill=ink,width=r.randrange(4,12))
    a=np.asarray(im,np.float32)[H:2*H,W:2*W]/255;z=u(.45,1);a=cv2.resize(a,(int(OW*z),int(OH*z)),interpolation=cv2.INTER_AREA);a=cv2.resize(a,(OW,OH),interpolation=cv2.INTER_CUBIC)
    a=cv2.GaussianBlur(a,(3,3),u(.2,1))+npr.normal(0,u(0,.03),a.shape)
    if r.random()<.5:
        e=cv2.imencode('.jpg',np.clip(245-a*220,0,255).astype(np.uint8),[1,r.randrange(35,90)])[1];a=(245-cv2.imdecode(e,0).astype(np.float32))/220
    return nm(a),lab
