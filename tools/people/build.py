from mhlib import *
import base64, sys
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, binary_dilation
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
SB=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'soldier_bones.json')))['bones']; BN=sorted(SB,key=lambda k:SB[k]['i']); BI={n:i for i,n in enumerate(BN)}
RIGJ=json.load(open(M+'rigs/standard/rig.mixamo.json'))['bones']; WJ=json.load(open(M+'rigs/standard/weights.mixamo.json'))['weights']
W=np.zeros((NB,len(BN)))
for k,v in WJ.items():
    n=k.split(':')[1]
    if n not in BI: print('no bone',n); n=RIGJ[k]['parent'].split(':')[1]
    for i,w in v: W[int(i),BI[n]]+=w
s=W.sum(1); print('unweighted',(s<1e-6).sum(),(s[:13380]<1e-6).sum()); W[s<1e-6,BI['Hips']]=1; W/=W.sum(1,keepdims=True)
def conv(p): return np.stack([-p[:,0],p[:,2],p[:,1]],1)
TOP=['kaos','kemeja','jaket']; BOT=['panjang','pendek','rok']
def img(p): return Image.open(D+p).convert('RGBA')
def uvmask(m,fs,size):
    from PIL import ImageDraw
    k=Image.new('L',(size,size)); d=ImageDraw.Draw(k)
    for f in m['ft'][fs]: d.polygon([(u*size,(1-v)*size) for u,v in m['t'][f]],fill=255)
    return np.array(k)>0
def gray(p,m,fs,size=1024,level=.9,contrast=1,delogo=False,ao=None,plain=0):
    a=np.asarray(img(p).convert('RGB').resize((size,size),Image.LANCZOS)).astype(float)/255
    k=uvmask(m,fs,size); L=a@[.3,.59,.11]
    if delogo:
        base=np.median(a[k],0); bad=(np.abs(a-base).sum(2)>.0)&(((a[...,0]-a[...,2])-(base[0]-base[2]))>.12); bad=binary_dilation(bad,iterations=5)
        good=(k&~bad).astype(float); bl=gaussian_filter(L*good,18)/np.maximum(gaussian_filter(good,18),1e-4); L=np.where(bad,bl,L); L=np.maximum(L,gaussian_filter(L*k,14)/np.maximum(gaussian_filter(k.astype(float),14),1e-4)-.015)
    if plain: g=k.astype(float); L=L*(1-plain)+plain*gaussian_filter(L*g,11)/np.maximum(gaussian_filter(g,11),1e-4)
    if ao: L=L*(.45+.55*np.asarray(Image.open(D+ao).convert('L').resize((size,size),Image.LANCZOS)).astype(float)/255)
    md=np.median(L[k]); L=level*np.clip(1+(L/md-1)*contrast,.12,1.35)
    # bleed the colour outside the islands
    g=k.astype(float); b=gaussian_filter(L*g,6)/np.maximum(gaussian_filter(g,6),1e-5); L=np.where(k,L,np.where(gaussian_filter(g,6)>1e-4,b,level))
    L=np.clip(L,0,1); o=np.stack([L,L,L,np.ones_like(L)],2); return Image.fromarray((o*255).astype('uint8'))
def hairimg(p,size=1024,level=.72):
    a=np.asarray(img(p).resize((size,size),Image.LANCZOS)).astype(float)/255; L=a[...,:3]@[.3,.59,.11]; al=a[...,3]
    md=np.median(L[al>.6]); L=np.clip(level*np.clip(.25+.75*L/md,.2,1.7),0,1)
    g=(al>.5).astype(float); b=gaussian_filter(L*g,8)/np.maximum(gaussian_filter(g,8),1e-5); L=np.where(al>.3,L,np.where(gaussian_filter(g,8)>1e-3,b,level*.7))
    return Image.fromarray((np.stack([L,L,L,al],2)*255).astype('uint8'))
def build(sex):
    male=sex=='male'; S=1.075 if male else 1.05
    V=base['v'].copy()
    for r,w in(('asian',.62),('caucasian',.2),('african',.18)): V+=w*target(f'macrodetails/{r}-{sex}-young')
    if male: V+=.55*target(f'macrodetails/universal-male-young-averagemuscle-averageweight')+.45*target('macrodetails/universal-male-young-maxmuscle-averageweight')
    else: V+=target('macrodetails/universal-female-young-averagemuscle-averageweight')
    for n,w in ((('breast/female-young-averagemuscle-averageweight-averagecup-averagefirmness',1),) if not male else ()):
        if os.path.exists(M+'targets/'+n+'.target.gz'): V+=w*target(n)
    variants=[{},{'nose/nose-scale-horiz-incr':.45,'nose/nose-hump-incr':.0,'head/head-square':.45,'chin/chin-width-incr':.35,'mouth/mouth-scale-horiz-incr':.3,'cheek/l-cheek-bones-incr':.4,'cheek/r-cheek-bones-incr':.4},
      {'nose/nose-scale-horiz-decr':.35,'nose/nose-hump-incr':.35,'head/head-oval':.55,'nose/nose-scale-vert-incr':.3,'mouth/mouth-scale-horiz-decr':.25,'chin/chin-jaw-drop-incr':.25,'head/head-fat-decr':.3}]
    VV=[]
    for vr in variants:
        q=V.copy()
        for n,w in vr.items():
            if os.path.exists(M+'targets/'+n+'.target.gz'): q+=w*target(n)
            else: print('missing',n)
        VV.append(q)
    gy=V[:13380][:,1].min(); EY=0 if male else -1.30; WY=0 if male else -.9
    parts=[]   # name, faces(quads into P), positions list by variant, uv, uvfaces, weights, source image id
    imgs={}
    def add(name,P,f,t,ft,w,im,delb=None,variant=None):
        keep=np.unique(f); parts.append(dict(name=name,P=P,f=f,t=t,ft=ft,w=w,im=im,bits=delb,var=variant)); print('  part',name,len(f))
    bits=np.zeros(NB,int)
    def cl(p): c=clo(p); c['w']=(W[c['ri']]*c['rw'][:,:,None]).sum(1); c['w']=np.clip(c['w'],0,None); c['w']/=c['w'].sum(1,keepdims=True); c['v']=fit(c,V); c['cc']=comps(c['m']['f'],len(c['v'])); return c
    def pickc(c,fn):
        m=c['m']; ids=c['cc'][m['f'][:,0]]; ok=np.zeros(len(ids),bool)
        for k in np.unique(ids):
            q=c['v'][m['f'][ids==k]][...,1]
            if fn(q.min(),q.max()): ok|=ids==k
        return np.where(ok)[0]
    isTop=lambda a,b:b>2; isBot=lambda a,b:b<=2 and b-a>.6
    y=V[:,1]
    def cloth(name,p,fn,bit,kind,deltop=None,**kw):
        c=cl(f'clothes/{p}/{p}.mhclo'); fs=kw.pop('fs',None); fs=pickc(c,fn) if fs is None else fs(c)
        P=c['v'];
        if 'push' in kw: 
            pu=kw.pop('push'); n=vnorm(P,c['m']['f'][fs]); P=P+n*pu
        dif=f'clothes/{p}/{p}_diffuse.png'; ao=f'clothes/{p}/{p}_ao.png'; ao=ao if os.path.exists(D+ao) else None
        if name=='pendek' and male: P=P.copy(); P[:,1]=np.maximum(P[:,1],cut)
        if name=='panjang': P=P+vnorm(P,c['m']['f'][fs])*(.02+.07*np.clip((-6.2-P[:,1])/.8,0,1))[:,None]
        key='c_'+name; imgs[key]=gray(dif,c['m'],fs,ao=ao,**kw)
        add(name,P,c['m']['f'][fs],c['m']['t'],c['m']['ft'][fs],c['w'],key)
        lo,hi=(.55+WY,99) if kind=='top' else (-99,1.0+WY)
        if deltop: lo,hi=deltop
        d=c['dele']&(y>lo)&(y<hi); bits[d]|=1<<bit; return c
    if male:
        cloth('kaos','male_casualsuit06',isTop,0,'top',delogo=True,push=.035)
        cloth('kemeja','male_casualsuit03',isTop,1,'top',contrast=.8,plain=.93,push=.02)
        cloth('jaket','male_casualsuit05',lambda a,b:b>2,2,'top',contrast=.8)
        cloth('panjang','male_casualsuit06',isBot,3,'bot',level=.7,contrast=.75)
        cut=-2.9
        cloth('pendek','male_casualsuit06',None,4,'bot',deltop=(cut+.25,1.0),fs=lambda c:[i for i in pickc(c,isBot) if c['v'][c['m']['f'][i]][:,1].max()>cut],push=.05,level=.7,contrast=.75)
    else:
        cloth('kaos','female_casualsuit01',isTop,0,'top',delogo=True,push=.035)
        cloth('kemeja','female_elegantsuit01',isTop,1,'top',contrast=.8,plain=.93)
        cloth('jaket','male_casualsuit05',lambda a,b:b>2,2,'top',contrast=.8)
        cloth('panjang','female_casualsuit01',isBot,3,'bot',level=.7,contrast=.75)
        cloth('pendek','female_casualsuit02',isBot,4,'bot',deltop=(-1.75,.1),level=.7,contrast=.75)
        c=cloth('rok','female_elegantsuit01',lambda a,b:b<=2,5,'bot',deltop=(-3.2,.1)); print('rok y',c['v'][c['m']['f'][pickc(c,lambda a,b:b<=2)]][...,1].min(), 'top',c['v'][c['m']['f'][pickc(c,lambda a,b:b<=2)]][...,1].max())
        hy=c['v'][c['m']['f'][pickc(c,lambda a,b:b<=2)]][...,1].min()
        # ankle-length skirt: the hem is continued downwards
        fs=pickc(c,lambda a,b:b<=2); f=c['m']['f'][fs]; ft=c['m']['ft'][fs]; P=list(c['v']); T=list(c['m']['t']); ww=list(c['w']); E={}
        for q,qt in zip(f,ft):
            for k in range(4): e=(q[k],q[(k+1)%4]); E[e]=(qt[k],qt[(k+1)%4])
        hem=[e for e in E if (e[1],e[0]) not in E and max(P[e[0]][1],P[e[1]][1])<hy+.5]
        nf=[];nt=[];mp={}
        ys=list(np.linspace(hy-.6,gy+.8,6))
        def ext(v,j):
            if j<0: return v
            if (v,j) in mp: return mp[(v,j)]
            p0=P[v]; t_=(p0[1]-ys[j])/4.5; an=np.arctan2(p0[2],p0[0]); fl=1+.20*t_+.035*t_*np.sin(an*9); o=np.array([p0[0]*fl,ys[j],p0[2]*fl]); r=np.clip(p0[0]/1.5*.5+.5,0,1); r=r*r*(3-2*r)
            kn=np.clip((-2.9-ys[j])/1.9,0,.92); w=np.zeros(len(BN)); w[BI['Hips']]=.12; w[BI['LeftUpLeg']]=.88*r*(1-kn); w[BI['RightUpLeg']]=.88*(1-r)*(1-kn); w[BI['LeftLeg']]=.88*r*kn; w[BI['RightLeg']]=.88*(1-r)*kn
            P.append(o); ww.append(w/w.sum()); mp[(v,j)]=len(P)-1; return len(P)-1
        for e in hem:
            ta=E[e]
            for j in range(len(ys)): nf.append([ext(e[1],j-1),ext(e[0],j-1),ext(e[0],j),ext(e[1],j)]); nt.append([ta[1],ta[0],ta[0],ta[1]])
        # skirt weights: smooth left/right split so that both legs carry the cloth
        ww=np.array(ww); 
        add('rokp',np.array(P),np.concatenate([f,np.array(nf)]),np.array(T),np.concatenate([ft,np.array(nt)]),ww,'c_rok')
    c=cl('clothes/shoes02/shoes02.mhclo'); imgs['c_shoe']=gray('clothes/shoes02/'+[x for x in os.listdir(D+'clothes/shoes02') if x.endswith('diffuse.png') or x.endswith('texture.png')][0],c['m'],np.arange(len(c['m']['f'])),size=512,contrast=.8)
    add('shoes',c['v'],c['m']['f'],c['m']['t'],c['m']['ft'],c['w'],'c_shoe'); bits[c['dele']]|=1<<6
    # ---- head and skin ----
    bodyf=np.where(base['g']==0)[0]; uvc=base['t'][base['ft'][bodyf]].mean(1); hf=bodyf[(uvc[:,0]>.63)&(uvc[:,1]>.12)&(uvc[:,1]<.85)&(V[base['f'][bodyf]][...,1].min(1)>5.0+EY)]; of=np.setdiff1d(bodyf,hf)
    im=img('skins/textures/young_lightskinned_%s_diffuse%s.png'%(sex,'2' if male else '')); imgs['skin']=im
    topb=(1<<0|1<<1|1<<2); 
    hidden=lambda f,msk,need:((bits[f]&msk)==need).all(1)
    F=base['f'][of]; never=hidden(F,topb,topb)|(hidden(F,(1<<3|1<<4),(1<<3|1<<4)))|hidden(F,1<<6,1<<6); of=of[~never]
    ref=lambda q:q
    # hair
    HA={'pendek':'short01','cepak':'short04'} if male else {'panjang':'long01','cepol':'ponytail01','pendek':'bob02'}
    hc={}
    for k,p in HA.items():
        c=cl(f'hair/{p}/{p}.mhclo'); hc[k]=c; dn=[x for x in os.listdir(D+f'hair/{p}') if 'diffuse' in x][0]; imgs['h_'+k]=hairimg(f'hair/{p}/{dn}'); add('h_'+k,c['v'],c['m']['f'],c['m']['t'],c['m']['ft'],c['w'],'h_'+k)
    headv=np.unique(base['f'][hf]); hw=W.copy()
    # ---- cloth shapes made here: hijab and cap ----
    HP=V[headv]; HP=HP[HP[:,1]>6.05+EY]; cen=np.array([0,7.45+EY,.35])
    def radial(P,dirs,spread):   # farthest surface along each direction
        u=P-cen; r=np.linalg.norm(u,axis=1); u=u/r[:,None]; o=[]
        for d in dirs:
            c_=u@d; k=c_>np.cos(spread); o.append((r[k]*c_[k]).max() if k.any() else np.nan)
        return np.array(o)
    tree=cKDTree(V[:13380])
    def wnear(P,k=6):
        d,i=tree.query(P,k=k); q=1/(d+.05); return (W[i]*q[:,:,None]).sum(1)/q.sum(1,keepdims=True)
    fore=V[headv][:,2].max()
    def grid(R,C,rows,closed=True):
        f=[];t=[]
        for j in range(R-1):
            for i in range(C if closed else C-1): f.append([j*C+i,j*C+(i+1)%C,(j+1)*C+(i+1)%C,(j+1)*C+i])
        return np.array(f)
    print('head y',V[headv][:,1].min(),V[headv][:,1].max(),'z',fore,'chin?')
    if not male:
        NBt=40;NA=14; dirs=[];al=[]
        for j in range(NA):
            for i in range(NBt):
                b=i/NBt*2*np.pi; a0=np.radians(52-4*np.sin(b)+ (9*max(0,-np.sin(b))) ); a=a0+(np.pi-a0)*(j/(NA-1))**.9
                dirs.append([np.sin(a)*np.cos(b),np.sin(a)*np.sin(b),np.cos(a)]); al.append(j)
        dirs=np.array(dirs); al=np.array(al); r=radial(HP,dirs,.30); r=np.where(np.isnan(r),np.nanmedian(r),r); g=r.reshape(NA,NBt)
        for _ in range(3): g=(np.roll(g,1,1)+2*g+np.roll(g,-1,1))/4; g[1:-1]=(g[:-2]+2*g[1:-1]+g[2:])/4
        g=g+.10; g[0]-=.07; g+= .018*np.sin(np.arange(NBt)/NBt*2*np.pi*7)[None,:]*np.linspace(0,1,NA)[:,None]
        P1=cen+dirs*g.reshape(-1)[:,None]; f1=grid(NA,NBt,None); w1=wnear(P1); w1[P1[:,1]>6.35+EY]=0; w1[P1[:,1]>6.35+EY,BI['Head']]=1
        # drape
        tops=[p for p in parts if p['name'] in('kemeja',)][0]['P']; Q=np.concatenate([V[:13380],tops]); NR=13; rows=[]; pr=None
        A_=np.arange(NBt)/NBt*2*np.pi; ln=.50+.50*np.abs(np.sin(A_))**1.3; ln=np.where(np.sin(A_)>0,ln,ln*.9)
        for j in range(NR):
            k=j/(NR-1); cz=.12+.12*max(0,1-j/5); row=[]; ys=6.70+EY-2.53*k*ln
            for i in range(NBt):
                sl=Q[(np.abs(Q[:,1]-ys[i])<.2)&(np.abs(Q[:,0])<2.0)]; d=np.abs((np.arctan2(sl[:,2]-cz,sl[:,0])-A_[i]+np.pi)%(2*np.pi)-np.pi); q=d<.26; row.append(np.hypot(sl[q,0],sl[q,2]-cz).max() if q.any() else np.nan)
            row=np.array(row); row=np.where(np.isnan(row),np.nanmedian(row),row)
            for _ in range(5): row=(np.roll(row,1)+2*row+np.roll(row,-1))/4
            row=np.maximum(row+.12*min(1,j/3),.54)
            if pr is not None: row=np.maximum(row,pr*1.004)
            pr=row; rf=row*(1+.05*k*np.sin(A_*9+.6)+.02*k*np.sin(A_*14))
            rows.append(np.stack([np.cos(A_)*rf,ys,cz+np.sin(A_)*rf],1))
        P2=np.concatenate(rows); f2=grid(NR,NBt,None)[:,::-1]; w2=wnear(P2,10)
        for s_ in('Left','Right'):
            q=w2[:,BI[s_+'Arm']]*.6; w2[:,BI[s_+'Arm']]-=q; w2[:,BI[s_+'Shoulder']]+=q
        P=np.concatenate([P1,P2]); f=np.concatenate([f1,f2+len(P1)]); t=np.concatenate([np.stack([al/NA,np.tile(np.arange(NBt)/NBt,NA)],1),np.stack([np.repeat(np.arange(NR)/NR,NBt),np.tile(np.arange(NBt)/NBt,NR)],1)])*.9+.05
        n0=vnorm(P1,f1); 
        if ((P1-cen)*n0).sum()<0: f[:len(f1)]=f[:len(f1),::-1]
        ax=np.zeros_like(P2); ax[:,1]=P2[:,1]; n2=vnorm(P2,f2)
        if ((P2-ax)*n2).sum()<0: f[len(f1):]=f[len(f1):,::-1]
        add('h_hijab',P,f,t,f,np.concatenate([w1,w2]),'plain')
        u=V[headv]-cen; ang=np.degrees(np.arccos(u[:,2]/np.linalg.norm(u,axis=1))); bits[headv[(ang>66)|(V[headv][:,1]<6.1+EY)]]|=1<<7
        bits[np.where((V[:,1]>5.0+EY)&(V[:,1]<6.4+EY)&(np.arange(NB)<13380)&(np.abs(V[:,0])<1.2))[0]]|=1<<7
    # cap: dome over the hair, with a curved peak
    if True:
        hh=hc['cepak' if male else 'cepol']['v']; hh=hh[(hh[:,1]>7.2+EY)&(hh[:,2]>-.75)] ; hp=np.concatenate([HP,hh]); NBt=32;NA=8; dirs=[]
        for j in range(NA):
            for i in range(NBt):
                b=i/NBt*2*np.pi; el=np.radians(17+(15 if np.sin(b)>0 else -10)*np.abs(np.sin(b))); e=el+(np.pi/2-el)*j/(NA-1); dirs.append([np.cos(e)*np.cos(b),np.sin(e),np.cos(e)*np.sin(b)])
        dirs=np.array(dirs); r=radial(hp,dirs,.26); r=np.where(np.isnan(r),np.nanmedian(r),r).reshape(NA,NBt)
        for _ in range(3): r=(np.roll(r,1,1)+2*r+np.roll(r,-1,1))/4
        r[-1]=r[-1].mean(); r+=.06+.03*np.sin(np.linspace(0,np.pi,NA))[:,None]; P=cen+dirs*r.reshape(-1)[:,None]; f=grid(NA,NBt,None)
        if ((P-cen)*vnorm(P,f)).sum()<0: f=f[:,::-1]
        n0=len(P); PV=[];fv=[]; K=13
        for lay in(0,-.05):
            for j in range(4):
                for i in range(K):
                    b=np.pi*(.17+.66*i/(K-1)); idx=b/(2*np.pi)*NBt; i0=int(idx); q=P[i0%NBt]*(1-idx+i0)+P[(i0+1)%NBt]*(idx-i0); s=j/3; ln=.95*np.sin(np.pi*i/(K-1))**.55; PV.append([q[0]*(1-.06*s),q[1]-.20*s*s-.12*s*((i/(K-1)-.5)*2)**2+lay+.02,q[2]+ln*s])
        o=n0
        for l in range(2):
            for j in range(3):
                for i in range(K-1): a=o+l*4*K+j*K+i; q=[a,a+1,a+K+1,a+K]; fv.append(q if l else q[::-1])
        for i in range(K-1): a=o+3*K+i; b=a+4*K; fv.append([a,a+1,b+1,b][::-1])
        PP=np.concatenate([P,np.array(PV)]); ff=np.concatenate([f,np.array(fv)]); w=np.zeros((len(PP),len(BN))); w[:,BI['Head']]=1
        t=np.concatenate([np.stack([np.repeat(np.arange(NA)/NA,NBt),np.tile(np.arange(NBt)/NBt,NA)],1),np.random.RandomState(1).rand(len(PV),2)*.1+.4])*.9+.05
        nv=vnorm(np.array(PV),np.array(fv)-n0); 
        if nv[:4*K,1].mean()<0: ff[len(f):]=ff[len(f):,::-1]
        add('h_topi',PP,ff,t,ff,w,'plain')
    rs=np.random.RandomState(3); pl=gaussian_filter(rs.rand(256,256),(.6,3),mode='wrap')+gaussian_filter(rs.rand(256,256),(3,.6),mode='wrap'); pl=(pl-pl.mean())/pl.std()*.025+.9; imgs['plain']=Image.fromarray((np.stack([pl,pl,pl,np.ones_like(pl)],2).clip(0,1)*255).astype('uint8'))
    add('head',V,base['f'][hf],base['t'],base['ft'][hf],W,'skin',bits,[q for q in VV]); add('body',V,base['f'][of],base['t'],base['ft'][of],W,'skin',bits)
    for nm,p,k in(('eyes','eyes/low-poly/low-poly.mhclo','eyes/materials/brown_eye.png'),('brows','eyebrows/eyebrow0%s/eyebrow0%s.mhclo'%(('01','01') if male else ('01','01')),None),('lash','eyelashes/eyelashes0%d/eyelashes0%d.mhclo'%((1,1) if male else (2,2)),None)):
        c=cl(p); k=k or p.replace('.mhclo','.png'); w=np.zeros_like(c['w']); w[:,BI['Head']]=1; i_=img(k)
        if nm!='eyes':
            a=np.asarray(i_).copy(); a[...,:3]=235 if nm=='brows' else 25; i_=Image.fromarray(a)
        imgs[nm]=i_; add(nm,c['v'],c['m']['f'],c['m']['t'],c['m']['ft'],w,nm,None,[fit(c,q) for q in VV])
    # ---- atlas ----
    A=2048; atlas=np.zeros((A,A,4),'uint8'); atlas[...,:3]=128; 
    want={'skin#h':(900,1),'skin#b':(560,1),'c_kaos':(560,1),'c_kemeja':(560,1),'c_jaket':(600,1),'c_panjang':(520,1),'c_pendek':(330,1),'c_rok':(300,1),'c_shoe':(300,1),'h_pendek':(420,1),'h_cepak':(420,1),'h_panjang':(560,1),'h_cepol':(480,1),'plain':(128,1),'eyes':(140,1),'brows':(200,1),'lash':(128,1)}
    G={}
    for p in parts:
        k=p['im']+('#h' if p['name']=='head' else '#b' if p['name']=='body' else ''); p['g']=k; t=p['t'][p['ft']].reshape(-1,2); lo,hi=t.min(0),t.max(0)
        if k in G: lo=np.minimum(lo,G[k][0]); hi=np.maximum(hi,G[k][1])
        G[k]=(lo,hi)
    boxes=[]
    for k,(lo,hi) in G.items():
        sz=(hi-lo)*np.array(imgs[k.split('#')[0]].size); m=want[k][0]/max(sz); boxes.append([k,int(np.ceil(sz[0]*m)),int(np.ceil(sz[1]*m))])
    rot={}
    for tryk in range(40):
        sc=1.6*(.97**tryk); L=sorted([[k,max(8,int(w*sc)),max(8,int(h*sc))] for k,w,h in boxes],key=lambda b:-b[2]); pos={}; free=[(0,0,A,A)]; ok=True
        for k,w,h in L:
            best=None
            for fr in free:
                if fr[2]>=w+8 and fr[3]>=h+8:
                    sco=min(fr[2]-w,fr[3]-h)
                    if best is None or sco<best[0]: best=(sco,fr)
            if best is None: ok=False;break
            fr=best[1]; pos[k]=(fr[0]+4,fr[1]+4,w,h); U=(fr[0],fr[1],w+8,h+8); nfree=[]
            for x,y_,w_,h_ in free:
                if U[0]>=x+w_ or U[0]+U[2]<=x or U[1]>=y_+h_ or U[1]+U[3]<=y_: nfree.append((x,y_,w_,h_)); continue
                if U[0]>x: nfree.append((x,y_,U[0]-x,h_))
                if U[0]+U[2]<x+w_: nfree.append((U[0]+U[2],y_,x+w_-U[0]-U[2],h_))
                if U[1]>y_: nfree.append((x,y_,w_,U[1]-y_))
                if U[1]+U[3]<y_+h_: nfree.append((x,U[1]+U[3],w_,y_+h_-U[1]-U[3]))
            free=[a for i,a in enumerate(nfree) if not any(j!=i and b[0]<=a[0] and b[1]<=a[1] and b[0]+b[2]>=a[0]+a[2] and b[1]+b[3]>=a[1]+a[3] and (b!=a or j<i) for j,b in enumerate(nfree))]
        if ok: break
    print(sex,'atlas scale',round(sc,2),ok)
    skinavg=None
    for k,(x,y_,w,h) in pos.items():
        lo,hi=G[k]; I=imgs[k.split('#')[0]]; s_=np.array(I.size); pad=4; px=(hi-lo)*s_; u0=lo[0]*s_[0]-pad*px[0]/w; u1=hi[0]*s_[0]+pad*px[0]/w; v0=(1-hi[1])*s_[1]-pad*px[1]/h; v1=(1-lo[1])*s_[1]+pad*px[1]/h
        o=I.transform((w+8,h+8),Image.EXTENT,(u0,v0,u1,v1),Image.BICUBIC) if px[0]<=w*1.2 else I.crop((int(u0),int(v0),int(np.ceil(u1)),int(np.ceil(v1)))).resize((w+8,h+8),Image.LANCZOS)
        o=np.asarray(o.convert('RGBA')).copy()
        if k.startswith('skin'):
            o[...,3]=255
            # only skin that some outfit shows is kept in the texture; the rest is painted over with plain skin
            fs=hf if k.endswith('h') else of; from PIL import ImageDraw; mk=Image.new('L',(w+8,h+8)); d=ImageDraw.Draw(mk)
            for q in base['ft'][fs]: d.polygon([((u-lo[0])/(hi[0]-lo[0])*w+4,(hi[1]-v_)/(hi[1]-lo[1])*h+4) for u,v_ in base['t'][q]],fill=255,outline=255)
            mk=binary_dilation(np.array(mk)>0,iterations=5); 
            if skinavg is None or k.endswith('h'): pass
            av=np.median(o[mk][:,:3],0); o[~mk,:3]=av
            if k.endswith('#h'): skinavg=av
        atlas[y_-4:y_+h+4,x-4:x+w+4]=o
    Image.fromarray(atlas).save(f'{sex}.png')
    # ---- skeleton ----
    def jp(n,Vx):
        h=RIGJ['mixamorig:'+n]['head']; return Vx[h['vertex_indices']].mean(0) if h.get('vertex_indices') else Vx[[i for g_,nm in enumerate(base['names']) if nm==h['cube_name'] for i in np.unique(base['f'][base['g']==g_])]].mean(0)
    cm=lambda P:conv((P-[0,gy,0])*10*S)
    MJ={}
    for n in BN:
        if 'mixamorig:'+n in RIGJ: MJ[n]=cm(jp(n,V)[None])[0]
    SJ={n:np.array(SB[n]['m'][12:15]) for n in BN}; SR={n:np.array(SB[n]['m']).reshape(4,4).T[:3,:3] for n in BN}; SR={n:r/np.linalg.norm(r,axis=0) for n,r in SR.items()}
    nxt={}
    for s_ in('Left','Right'):
        nxt.update({s_+'Arm':s_+'ForeArm',s_+'ForeArm':s_+'Hand',s_+'UpLeg':s_+'Leg',s_+'Leg':s_+'Foot'})
        for f_ in('Thumb','Index','Middle','Ring','Pinky'):
            for k in(1,2): nxt[s_+f'Hand{f_}{k}']=s_+f'Hand{f_}{k+1}'
    def minrot(a,b):
        a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); v=np.cross(a,b); c_=a@b; K_=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K_+K_@K_/(1+c_)
    Gm={};N={}
    for n in BN:
        p=SB[n]['parent']; 
        if p not in Gm: Gm[n]=np.eye(3); N[n]=MJ.get(n,SJ[n]).copy(); continue
        if n not in MJ: MJ[n]=MJ[p]+np.linalg.inv(Gm[p])@(SJ[n]-SJ[p])
        N[n]=N[p]+Gm[p]@(MJ[n]-MJ[p]); pg=Gm[p]
        if n.endswith('Hand'):
            ks=[n+f_+'1' for f_ in('Index','Middle','Ring','Pinky') if n+f_+'1' in MJ and n+f_+'1' in SJ]; a=np.array([MJ[k]-MJ[n] for k in ks]);b=np.array([SJ[k]-SJ[n] for k in ks]); u,_,vt=np.linalg.svd(b.T@a) ; Gm[n]=u@np.diag([1,1,np.linalg.det(u@vt)])@vt
        elif n in nxt and nxt[n] in MJ and nxt[n] in SJ: Gm[n]=minrot(pg@(MJ[nxt[n]]-MJ[n]),SJ[nxt[n]]-SJ[n])@pg if 'Hand' in n or 'Fore' in n else minrot(MJ[nxt[n]]-MJ[n],SJ[nxt[n]]-SJ[n])
        elif 'Hand' in n: Gm[n]=pg
        else: Gm[n]=np.eye(3)
    off=np.array([0,0,(MJ['LeftFoot'][2])-N['LeftFoot'][2]]); N={n:p+off for n,p in N.items()}
    inv=[];loc=[]
    for n in BN:
        R=SR[n]; B4=np.eye(4); B4[:3,:3]=R; B4[:3,3]=N[n]; A4=np.eye(4); A4[:3,:3]=Gm[n]; A4[:3,3]=N[n]-Gm[n]@MJ[n]; inv.append((np.linalg.inv(B4)@A4).T.reshape(-1).round(6).tolist())
        p=SB[n]['parent']; loc.append((SR[p].T@(N[n]-N[p])).round(4).tolist() if p in N else None)
    print(sex,'hips',N['Hips'].round(1),'height',cm(V[:13380]).max(0)[2].round(1),'arm',N['LeftArm'].round(1),N['LeftHand'].round(1))
    # ---- vertices ----
    out=[]
    for p in parts:
        lo,hi=G[p['g']]; x,y_,w,h=pos[p['g']]; keys={}; vi=[];ti=[];F=[]
        for q,qt in zip(p['f'],p['ft']):
            r=[]
            for a,b in zip(q,qt):
                if (a,b) not in keys: keys[(a,b)]=len(vi); vi.append(a); ti.append(b)
                r.append(keys[(a,b)])
            if r[0]!=r[1] and r[1]!=r[2] : F.append([r[0],r[1],r[2]])
            if r[2]!=r[3] and r[3]!=r[0] and q[3]!=q[0]: F.append([r[0],r[2],r[3]])
        vi=np.array(vi); T=p['t'][ti]; uv=np.stack([(x+(T[:,0]-lo[0])/(hi[0]-lo[0])*w)/A,(y_+(hi[1]-T[:,1])/(hi[1]-lo[1])*h)/A],1)
        Wv=p['w'][vi]; o=np.argsort(-Wv,1)[:,:4]; ww=np.take_along_axis(Wv,o,1); ww/=ww.sum(1,keepdims=True)
        ps=p['var'] or [p['P']]
        allf=p['f']
        if p['name'] in('head','body'): allf=base['f'][bodyf]
        def nr(P): return conv(vnorm(P,allf))[vi]
        P=[cm(q)[vi] for q in ps]; Nn=[nr(q) for q in ps]
        if p['name'] in('brows','lash'): Nn=[n*0+np.array([0,.94,.34]) for n in Nn]
        out.append(dict(name=p['name'],n=len(vi),pos=[a.round(3).tolist() for a in P],nor=[a.round(3).tolist() for a in Nn],uv=uv.round(5).tolist(),si=o.tolist(),sw=ww.round(4).tolist(),bits=(bits[vi].tolist() if p['bits'] is not None else None),idx=np.array(F).reshape(-1).tolist()))
    json.dump(dict(parts=out,inv=inv,loc=loc,hips=N['Hips'].tolist(),bones=BN,skin=[int(v) for v in skinavg]),open(f'{sex}_raw.json','w'))
def vnorm(P,f):
    P=np.asarray(P); n=np.cross(P[f[:,2]]-P[f[:,0]],P[f[:,3]]-P[f[:,1]]); o=np.zeros_like(P)
    for k in range(4): np.add.at(o,f[:,k],n)
    return o/np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-9)
for s in ('male','female'): build(s)
