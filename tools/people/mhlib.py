import numpy as np, json, gzip, os
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
D=os.environ['MH_DATA'].rstrip('/')+'/'; M=os.environ['MPFB_DATA'].rstrip('/')+'/'   # lihat README.md
def load(p):
    z=np.load(D+p,allow_pickle=True); g=b''.join(z['fgstr']).decode()
    return dict(v=z['coord'].astype(float),f=z['fvert'].astype(int),t=z['texco'].astype(float),ft=z['fuvs'].astype(int),g=z['group'],names=[g[a:b] for a,b in zip(z['fgidx'],list(z['fgidx'][1:])+[len(g)])])
base=load('3dobjs/base.npz'); NB=len(base['v'])
def target(n):
    o=np.zeros((NB,3)); p=M+'targets/'+n+'.target.gz'
    for l in gzip.open(p,'rt'):
        if l[0] in '#\n': continue
        a=l.split(); o[int(a[0])]=[float(x) for x in a[1:4]]
    return o
def clo(p):
    r=dict(refs=[],scale={},dele=np.zeros(NB,bool)); mode=None
    for l in open(D+p):
        a=l.split()
        if not a or a[0][0]=='#': continue
        if a[0]=='verts': mode='v'; continue
        if a[0]=='delete_verts': mode='d'; continue
        if a[0] in('x_scale','y_scale','z_scale'): r['scale']['xyz'.index(a[0][0])]=(int(a[1]),int(a[2]),float(a[3])); continue
        if a[0]=='obj_file': r['obj']=os.path.dirname(p)+'/'+a[1].replace('.obj','.npz'); continue
        if a[0][0].isalpha(): continue
        if mode=='v':
            if len(a)==1: r['refs'].append((int(a[0]),0,0,1,0,0,0,0,0))
            elif len(a)>=9: r['refs'].append((int(a[0]),int(a[1]),int(a[2]))+tuple(float(x) for x in a[3:9]))
            else: mode=None
        elif mode=='d':
            i=0
            while i<len(a):
                if i+1<len(a) and a[i+1]=='-': r['dele'][int(a[i]):int(a[i+2])+1]=True; i+=3
                else: r['dele'][int(a[i])]=True; i+=1
    R=np.array(r['refs']); r['ri']=R[:,:3].astype(int); r['rw']=R[:,3:6]; r['ro']=R[:,6:9]; r['m']=load(r['obj']); return r
def fit(c,V):
    s=np.ones(3)
    for k,(a,b,d) in c['scale'].items(): s[k]=abs(V[a,k]-V[b,k])/d
    return (V[c['ri']]*c['rw'][:,:,None]).sum(1)+c['ro']*s
def comps(f,n):
    e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,3]]]); g=coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(n,n)); return connected_components(g,directed=False)[1]
