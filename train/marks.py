"""Draws made-up marks from above a tab: H, P, sl, T and bend amounts. The last label means nothing is centered here."""
import numpy as np,cv2,random,subprocess
from PIL import Image,ImageDraw,ImageFont
from synth import nm
NAMES=['H','P','sl','T','full','1/4','1/2','3/4','1 1/4','1 1/2','2','none']
TEXT=['H','P','sl','T','full','¼','½','¾','1¼','1½','2']
Q=64;W,H=int(2.1*Q),int(1.3*Q);OW,OH=42,26
fl=[f.split(':')[0] for f in subprocess.check_output(['fc-list',':','file'],text=True).split('\n')]
fl=[f for f in fl if f.endswith(('ttf','otf')) and not any(b in f for b in('Mono','Thin','ExtraLight','unifont','moji','Symbol','Black','ipa','CJK'))]
def ok(f):
    try:
        F=ImageFont.truetype(f,40);return F.getmask('½').getbbox() is not None and bytes(F.getmask('½'))!=bytes(F.getmask('¾')) and F.getmask('H').getbbox() is not None
    except Exception:return False
fl=[f for f in fl if ok(f)];up=[f for f in fl if not any(k in f for k in('Italic','Oblique'))];it=[f for f in fl if f not in up]
serif=[f for f in up if 'Serif' in f];sit=[f for f in it if 'Serif' in f]
def one(seed):
    r=random.Random(seed);u=r.uniform;npr=np.random.default_rng(seed)
    im=Image.new('L',(W*3,H*3));d=ImageDraw.Draw(im);cx,cy=W*1.5+u(-.12,.12)*Q,H*1.5+u(-.12,.12)*Q;ink=int(255*u(.4,1))
    def put(k,x,y):
        i=(k==2 and r.random()<.8) or r.random()<.08
        f=r.choice((sit if r.random()<.7 and sit else it) if i else (serif if r.random()<.7 else up))
        s=u(.42,.62) if k<4 else u(.55,.85);F=ImageFont.truetype(f,60);b=F.getbbox('H');F=ImageFont.truetype(f,max(8,int(60*s*Q/(b[3]-b[1]))))
        b=d.textbbox((0,0),TEXT[k],font=F);d.text((x-(b[0]+b[2])/2,y-(b[1]+b[3])/2),TEXT[k],font=F,fill=ink);return (b[2]-b[0])/2,(b[3]-b[1])/2
    def built(k,x,y):  # fractions made of two tiny digits and a long slash
        whole,a,b={5:('','1','4'),6:('','1','2'),7:('','3','4'),8:('1','1','4'),9:('1','1','2')}[k];f=r.choice(serif if r.random()<.8 else up);h=u(.6,.85)*Q
        small=ImageFont.truetype(f,max(8,int(h*u(.6,.82))));big=ImageFont.truetype(f,int(h*1.45));w=h*u(.85,1.2);o=big.getlength('1')*.95 if whole else 0;l=x-(w+o)/2+o;t=y-h/2
        if whole:
            q=big.getbbox('1');d.text((l-o,y+h/2-q[3]),'1',font=big,fill=ink)
        q=small.getbbox(a);d.text((l,t-q[1]),a,font=small,fill=ink);q=small.getbbox(b);d.text((l+w-q[2],t+h-q[3]),b,font=small,fill=ink)
        d.line([(l+w*.22,t+h),(l+w*.8,t)],fill=int(ink*u(.5,1)),width=r.randrange(3,6));return (w+o)/2,h/2
    kind=r.random();lab=11;hw=hh=.3*Q
    if kind<.65:lab=r.choice((0,1,2,3,4,4,5,5,6,6,6,7,7,8,9,9,10));hw,hh=(built if 5<=lab<=9 and r.random()<.6 else put)(lab,cx,cy)
    elif kind<.8:put(r.randrange(11),cx+r.choice((-1,1))*u(.45,1.3)*Q,cy+u(-.2,.2)*Q)
    elif kind<.86:put(r.randrange(11),cx+u(-.3,.3)*Q,cy+r.choice((-1,1))*u(.45,.8)*Q)
    elif kind<.93: # other text and bar numbers
        F=ImageFont.truetype(r.choice(up),int(u(.5,1.1)*Q));s=''.join(r.choice('abcdeghijkmnoqrstuvwxyzABCDEFGIJKLMNO0123456789=.') for _ in range(r.randrange(2,6)));d.text((cx-d.textlength(s,font=F)/2,cy-.5*Q),s,font=F,fill=ink)
    if r.random()<.35: # arrow below
        x=cx+u(-.25,.25)*Q;y=cy+hh+u(.12,.35)*Q;d.polygon([(x,y),(x-.13*Q,y+.3*Q),(x+.13*Q,y+.3*Q)],fill=ink);d.line([(x,y),(x+u(-.1,.1)*Q,H*3)],fill=ink,width=4)
    if r.random()<.3: # slur below
        y=cy+hh+u(.15,.6)*Q;q=u(.5,3)*Q;d.arc([cx-q+u(-.4,.4)*Q,y,cx+q,y+u(.5,1.4)*Q],180,360,fill=ink,width=4)
    if r.random()<.3:put(r.randrange(11),cx+r.choice((-1,1))*(hw+u(.45,1.1)*Q),cy+u(-.1,.1)*Q)
    if r.random()<.08:put(4,cx+hw+u(-.1,.3)*Q,cy) if lab in(4,11) and kind<.65 else None
    a=np.asarray(im,np.float32)[H:2*H,W:2*W]/255;z=u(.5,1);a=cv2.resize(a,(int(OW*z),int(OH*z)),interpolation=cv2.INTER_AREA);a=cv2.resize(a,(OW,OH),interpolation=cv2.INTER_CUBIC)
    a=cv2.GaussianBlur(a,(3,3),u(.2,1))+npr.normal(0,u(0,.03),a.shape)
    if r.random()<.5:
        e=cv2.imencode('.jpg',np.clip(245-a*220,0,255).astype(np.uint8),[1,r.randrange(35,90)])[1];a=(245-cv2.imdecode(e,0).astype(np.float32))/220
    return nm(a),lab
