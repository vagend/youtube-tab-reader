"""Trains the number reader (web/model.*) , the marks reader (web/marks.*) or the time signature reader (web/times.*).
Usage: python train.py [synth|marks|times] [samples] [seconds]"""
import sys,time,json,os,numpy as np,cv2,importlib
from multiprocessing import get_context
def init():cv2.setNumThreads(1)
def main(which='synth',N=120000,secs=240):
    N=int(N);secs=int(secs);synth=importlib.import_module(which);name={'synth':'model','marks':'marks','times':'times'}[which]
    t=time.time()
    with get_context('spawn').Pool(os.cpu_count(),init) as p:D=p.map(synth.one,range(N),500)
    X=np.array([d[0] for d in D]).reshape(-1,26,42,1);Y=np.array([d[1] for d in D]);C=int(Y.max())+1;print('samples',N,'in',round(time.time()-t),'s',flush=True)
    import jax,jax.numpy as jnp,optax
    V=4000;k=jax.random.split(jax.random.PRNGKey(0),5);he=jax.nn.initializers.he_normal()
    W=dict(c1=he(k[0],(5,5,1,12)),b1=jnp.zeros(12),c2=he(k[1],(3,3,12,24)),b2=jnp.zeros(24),c3=he(k[2],(3,3,24,32)),b3=jnp.zeros(32),
           d1=he(k[3],(6*10*32,96)),e1=jnp.zeros(96),d2=he(k[4],(96,C)),e2=jnp.zeros(C))
    def net(W,x,key=None):
        cv=lambda x,w,b:jax.nn.relu(jax.lax.conv_general_dilated(x,w,(1,1),'SAME',dimension_numbers=('NHWC','HWIO','NHWC'))+b)
        mp=lambda x:jax.lax.reduce_window(x,-jnp.inf,jax.lax.max,(1,2,2,1),(1,2,2,1),'VALID')
        x=mp(cv(x,W['c1'],W['b1']));x=mp(cv(x,W['c2'],W['b2']));x=cv(x,W['c3'],W['b3']).reshape(x.shape[0],-1)
        if key is not None:x=x*jax.random.bernoulli(key,.75,x.shape)/.75
        return jax.nn.relu(x@W['d1']+W['e1'])@W['d2']+W['e2']
    B=256;est=6*(N-V)//B;opt=optax.adamw(optax.cosine_decay_schedule(2e-3,est,.02),weight_decay=1e-3);S=opt.init(W)
    @jax.jit
    def step(W,S,x,y,key):
        l,g=jax.value_and_grad(lambda W:optax.softmax_cross_entropy_with_integer_labels(net(W,x,key),y).mean())(W)
        u,S=opt.update(g,S,W);return optax.apply_updates(W,u),S,l
    pred=jax.jit(net);rng=np.random.default_rng(0);n=0;t=time.time();key=k[0]
    while n<est and time.time()-t<secs:
        for i in np.array_split(rng.permutation(N-V)[:(N-V)//B*B],(N-V)//B):
            key,q=jax.random.split(key);W,S,l=step(W,S,X[i],Y[i],q);n+=1
        print(n,'/',est,'check',float((np.array(pred(W,X[-V:])).argmax(1)==Y[-V:]).mean()),round(time.time()-t),'s',flush=True)
    out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','web')
    names=['c1','b1','c2','b2','c3','b3','d1','e1','d2','e2']
    np.concatenate([np.array(W[k],'<f4').ravel() for k in names]).tofile(out+f'/{name}.bin')
    json.dump([[k,list(W[k].shape)] for k in names],open(out+f'/{name}.json','w'))
if __name__=='__main__':main(*sys.argv[1:])
