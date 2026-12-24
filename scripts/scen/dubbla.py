"""Hittar ytor som ligger exakt i varandra. De flimrar på hemsidan och blir svarta i stillbilderna.

python dubbla.py <mapp med .hus-filer>

Skriver delarna, hur stor yta det gäller i kvadratmeter och var: axel (0 x, 1 höjd, 2 djup), läge i meter och ungefärlig plats.
Dubbla ytor inom samma del ligger ofta bakom en list och syns aldrig. Två olika delar ska aldrig finnas i listan."""
import sys, os, glob; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import husfil, numpy as np
A=[]  # axel, plan, rektangel, area, del, sort, normalens tecken
for f in sorted(glob.glob(sys.argv[1] + '/*.hus')):
    b,r=husfil.las(f); d=os.path.basename(f)[:-4]
    if d == 'gata': continue   # löv och buskar ligger om lott med flit
    for q in b:
        if not q.get('t') or 'min' not in q or q['namn'].startswith('d_'): continue
        P=np.frombuffer(r,'<u2',q['n']*3,q['p']).reshape(-1,3)/65535*q['om']+np.array(q['min']); I=np.frombuffer(r,'<u4' if q['i4'] else '<u2',q['t'],q['ix']).reshape(-1,3); T=P[I]
        n=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); a=np.linalg.norm(n,axis=1)/2
        for ax in range(3):
            m=(a>.004)&(np.ptp(T[:,:,ax],1)<.0015)
            for t,ar,nn in zip(T[m],a[m],n[m]): A.append((ax,t[:,ax].mean(),np.delete(t,ax,1),ar,d,q['namn'],np.sign(nn[ax])))
print(len(A),'plana trianglar')
rng=np.random.default_rng(1); W=rng.dirichlet((1,1,1),60)
def inne(p,t):
    a,b,c=t; d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    if abs(d)<1e-9: return np.zeros(len(p),bool)
    u=((b[1]-c[1])*(p[:,0]-c[0])+(c[0]-b[0])*(p[:,1]-c[1]))/d; v=((c[1]-a[1])*(p[:,0]-c[0])+(a[0]-c[0])*(p[:,1]-c[1]))/d
    return (u>.01)&(v>.01)&(u+v<.99)
R={}
for ax in range(3):
    L=sorted((q for q in A if q[0]==ax),key=lambda q:q[1]); Z=np.array([q[1] for q in L]); lo=np.array([q[2].min(0) for q in L]); hi=np.array([q[2].max(0) for q in L]); sg=np.array([q[6] for q in L])
    for i,q in enumerate(L):
        j2=np.searchsorted(Z,Z[i]+.0012,'right'); k=np.arange(i+1,j2)
        if not len(k): continue
        k=k[(lo[k]<hi[i]-.004).all(1)&(hi[k]>lo[i]+.004).all(1)&(sg[k]==sg[i])]
        for j in k:
            o=L[j]; s,l=(q,o) if q[3]<o[3] else (o,q); f=inne(W@s[2],l[2]).mean()*s[3]
            if f>.0015:
                n=tuple(sorted((q[4]+'/'+q[5],o[4]+'/'+o[5]))); e=R.setdefault(n,{}); c=(W@s[2]).mean(0).round(1); kk=(ax,round(q[1],2),tuple((c*2).round()/2)); e[kk]=e.get(kk,0)+f
for n,e in sorted(R.items(),key=lambda x:-sum(x[1].values())): print(n,round(sum(e.values()),3),[(k[0],float(k[1]),tuple(map(float,k[2])),round(float(v),3)) for k,v in sorted(e.items(),key=lambda x:-x[1])[:7]])
