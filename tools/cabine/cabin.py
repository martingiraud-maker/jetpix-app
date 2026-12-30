import bpy, math, random, sys
from mathutils import Vector, Matrix, Euler
A=dict(a.split('=') for a in sys.argv[1:])
STATE=A.get('state','new'); OUT=A['out']; W=int(A.get('w',1024)); SPP=int(A.get('spp',48)); VIEW=A.get('view','pano')
NEW=STATE!='old'; NIGHT=STATE=='night'
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; COL=S.collection
random.seed(4)
# ---------- materials ----------
def rgb(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple((x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4) for x in c)+(1,)
class M:
    def __init__(s,name):
        s.m=bpy.data.materials.new(name); s.m.use_nodes=True; s.t=s.m.node_tree; s.t.nodes.clear()
        s.o=s.n('ShaderNodeOutputMaterial'); s.b=s.n('ShaderNodeBsdfPrincipled'); s.l(s.b.outputs[0],s.o.inputs[0])
        s.co=s.n('ShaderNodeTexCoord').outputs['Object']
    def n(s,k,**kw):
        x=s.t.nodes.new(k)
        for a,v in kw.items(): setattr(x,a,v)
        return x
    def l(s,a,b): s.t.links.new(a,b)
    def set(s,**kw):
        for k,v in kw.items(): s.b.inputs[k.replace('_',' ')].default_value=v
        return s
    def noise(s,scale,detail=4,rough=.55,stretch=None,dist=0):
        x=s.n('ShaderNodeTexNoise'); x.inputs['Scale'].default_value=scale; x.inputs['Detail'].default_value=detail; x.inputs['Roughness'].default_value=rough; x.inputs['Distortion'].default_value=dist
        c=s.co
        if stretch:
            mp=s.n('ShaderNodeMapping'); mp.inputs['Scale'].default_value=stretch; s.l(s.co,mp.inputs[0]); c=mp.outputs[0]
        s.l(c,x.inputs['Vector']); return x.outputs[0]
    def ramp(s,f,stops):
        r=s.n('ShaderNodeValToRGB'); e=r.color_ramp.elements
        while len(e)<len(stops): e.new(.5)
        for q,(p,c) in zip(e,stops): q.position=p; q.color=c if len(c)==4 else (*c,1)
        s.l(f,r.inputs[0]); return r.outputs[0]
    def bump(s,f,strength,dist,prev=None):
        b=s.n('ShaderNodeBump'); b.inputs['Strength'].default_value=strength; b.inputs['Distance'].default_value=dist; s.l(f,b.inputs['Height'])
        if prev: s.l(prev,b.inputs['Normal'])
        return b.outputs[0]
G=lambda v:(v,v,v,1)
def leather(name,c1,c2,rough=.42,worn=0):
    m=M(name)
    col=m.ramp(m.noise(3.2,5),[(.3,rgb(c1)),(.72,rgb(c2))])
    if worn:
        w=m.ramp(m.noise(9,8,.7),[(.55,G(0)),(.75,G(.45))])
        mx=m.n('ShaderNodeMix',data_type='RGBA'); m.l(w,mx.inputs[0]); m.l(col,mx.inputs[6]); mx.inputs[7].default_value=rgb('#8f8474'); col=mx.outputs[2]
        w2=m.ramp(m.noise(4.3,6,.6),[(.6,G(0)),(.78,G(.3))])
        mx=m.n('ShaderNodeMix',data_type='RGBA'); m.l(w2,mx.inputs[0]); m.l(col,mx.inputs[6]); mx.inputs[7].default_value=rgb('#5b4c3c'); col=mx.outputs[2]
    m.l(col,m.b.inputs['Base Color'])
    v=m.n('ShaderNodeTexVoronoi',feature='DISTANCE_TO_EDGE'); v.inputs['Scale'].default_value=260; m.l(m.co,v.inputs['Vector'])
    g=m.ramp(v.outputs[0],[(0,G(0)),(.12,G(1))])
    b=m.bump(g,.22,.0006)
    b=m.bump(m.noise(14,3,.5,dist=.6),.35 if not worn else 1,.004 if not worn else .016,b)
    if worn: b=m.bump(m.noise(30,3,.6,(1,.35,1),1.5),.9,.006,b)
    m.l(b,m.b.inputs['Normal']); m.set(Roughness=rough)
    m.b.inputs['Specular IOR Level'].default_value=.45
    return m.m
def wood(name,a,b,c,axis=(1.2,14,14),coat=1.0,rough=.28):
    m=M(name)
    n=m.noise(1.7,8,.62,axis,1.4); n2=m.noise(9,6,.7,(axis[0]*.5,axis[1]*2,axis[2]*2))
    mm=m.n('ShaderNodeMath',operation='MULTIPLY_ADD'); m.l(n2,mm.inputs[0]); mm.inputs[1].default_value=.35; m.l(n,mm.inputs[2])
    m.l(m.ramp(mm.outputs[0],[(.42,rgb(a)),(.62,rgb(b)),(.86,rgb(c))]),m.b.inputs['Base Color'])
    m.set(Roughness=rough); m.b.inputs['Coat Weight'].default_value=coat; m.b.inputs['Coat Roughness'].default_value=.04 if NEW else .22
    return m.m
def plain(name,c,rough=.6,metal=0,bump=None):
    m=M(name).set(Base_Color=rgb(c),Roughness=rough,Metallic=metal)
    if bump: m.l(m.bump(m.noise(bump[0],3),bump[1],bump[2]),m.b.inputs['Normal'])
    return m.m
def emit(name,c,k):
    m=M(name); e=m.n('ShaderNodeEmission'); e.inputs[0].default_value=rgb(c); e.inputs[1].default_value=k; m.l(e.outputs[0],m.o.inputs[0]); return m.m
def carpet():
    m=M('carpet'); base=('#6d675d','#8b8478') if NEW else ('#6f665a','#857a69')
    col=m.ramp(m.noise(2.2 if NEW else 3,6),[(.3,rgb(base[0])),(.7,rgb(base[1]))])
    if not NEW:
        w=m.ramp(m.noise(2.4,5,.6),[(.6,G(0)),(.7,G(.5))]); mx=m.n('ShaderNodeMix',data_type='RGBA'); m.l(w,mx.inputs[0]); m.l(col,mx.inputs[6]); mx.inputs[7].default_value=rgb('#463a2c'); col=mx.outputs[2]
    m.l(col,m.b.inputs['Base Color'])
    b=m.bump(m.noise(420,2),.9,.004)
    if NEW:
        wv=m.n('ShaderNodeTexWave',bands_direction='DIAGONAL'); wv.inputs['Scale'].default_value=9; wv.inputs['Distortion'].default_value=2.5; m.l(m.co,wv.inputs['Vector']); b=m.bump(wv.outputs[0],.35,.006,b)
    m.l(b,m.b.inputs['Normal']); m.set(Roughness=.95); m.b.inputs['Sheen Weight'].default_value=.4
    return m.m
if NEW:
    LEA=leather('seat','#8a5a38','#9c6a45'); LEA2=leather('shell','#e4dccd','#ece5d8',.5)
    WAL=wood('wal','#2a170d','#4b2c19','#77492a',(1.1,13,13)); WALV=wood('walv','#2a170d','#4b2c19','#77492a',(13,13,1.1))
    HEAD=plain('head','#efe9dd',.75,0,(220,.15,.001)); LOW=leather('low','#d9cfbd','#e2d9c8',.55)
    PIPE=plain('pipe','#7d451d',.45); MET=plain('met','#d8c4a0',.22,1); DARK=plain('dark','#1b1a19',.4)
else:
    LEA=leather('seat','#a99b84','#bbad95',.6,1); LEA2=leather('shell','#aca089','#b9ad97',.65,.0)
    WAL=wood('wal','#5a2412','#8a3d1d','#a85a2c',(1.1,9,9),.5,.42); WALV=wood('walv','#5a2412','#8a3d1d','#a85a2c',(9,9,1.1),.5,.42)
    HEAD=plain('head','#cfc4ab',.85,0,(90,.3,.002)); LOW=leather('low','#b0a48c','#a59880',.7,1)
    PIPE=plain('pipe','#7b6f5a',.6); MET=plain('met','#c9a24c',.34,1); DARK=plain('dark','#26231f',.5)
CAR=carpet()
# ---------- mesh helpers ----------
def obj(name,v,f,mat,smooth=True,mods=None):
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],f); me.update()
    o=bpy.data.objects.new(name,me); COL.objects.link(o)
    if mat: me.materials.append(mat)
    if smooth: me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
    return o
def rbox(name,size,r,mat,puff=(0,0,0),n=10,groove=None,ax=0):
    """boite arrondie; puff: gonflant par axe; groove=(u positions, v positions, depth,width) sur la face +ax"""
    hx=[s/2 for s in size]; r=min(r,min(hx)*.999); verts=[];faces=[];idx={}
    N=n if isinstance(n,(tuple,list)) else (n,n,n)
    def lin(h,k):
        # densifie vers les bords
        out=[]
        for i in range(k+1):
            t=-1+2*i/k; out.append(t*h)
        e=[-h+r*q for q in (.15,.4,.7,1)]+[h-r*q for q in (.15,.4,.7,1)]
        return sorted(set(round(x,5) for x in out+e))
    L=[lin(hx[i],N[i]) for i in range(3)]
    def add(p):
        k=tuple(round(x,5) for x in p)
        if k in idx: return idx[k]
        q=[max(-(hx[i]-r),min(hx[i]-r,p[i])) for i in range(3)]
        d=Vector([p[i]-q[i] for i in range(3)])
        if d.length>1e-9: d=d.normalized()*r
        P=[q[i]+d[i] for i in range(3)]
        for i in range(3):
            if puff[i]:
                a,b=[j for j in range(3) if j!=i]
                P[i]+=puff[i]*(1-(p[a]/hx[a])**2)*(1-(p[b]/hx[b])**2)*(p[i]/hx[i])
        if groove and p[ax]>hx[ax]-1e-4:
            a,b=[j for j in range(3) if j!=ax]; us,vs,dep,wd=groove; g=0
            for u in us: g=max(g,math.exp(-((p[a]-u)/wd)**2))
            for v in vs: g=max(g,math.exp(-((p[b]-v)/wd)**2))
            P[ax]-=dep*g
        idx[k]=len(verts); verts.append(P); return idx[k]
    for i in range(3):
        a,b=[(1,2),(2,0),(0,1)][i]
        for sg in (-1,1):
            for j in range(len(L[a])-1):
                for k in range(len(L[b])-1):
                    c=[]
                    for (x,y) in ((j,k),(j+1,k),(j+1,k+1),(j,k+1)):
                        p=[0,0,0]; p[i]=sg*hx[i]; p[a]=L[a][x]; p[b]=L[b][y]; c.append(add(p))
                    if sg<0: c.reverse()
                    if len(set(c))>2: faces.append(c)
    return obj(name,verts,faces,mat)
def place(o,loc,rot=(0,0,0),par=None):
    o.location=loc; o.rotation_euler=rot
    if par: o.parent=par
    return o
def tube(name,pts,rad,mat,closed=False):
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_depth=rad; c.bevel_resolution=3
    s=c.splines.new('POLY'); s.points.add(len(pts)-1)
    for q,p in zip(s.points,pts): q.co=(*p,1)
    s.use_cyclic_u=closed; s.use_smooth=True
    o=bpy.data.objects.new(name,c); COL.objects.link(o); c.materials.append(mat); return o
def lathe(name,prof,mat,n=48):
    v=[];f=[]
    for i in range(n):
        a=2*math.pi*i/n
        for r,z in prof: v.append((r*math.cos(a),r*math.sin(a),z))
    m=len(prof)
    for i in range(n):
        for j in range(m-1):
            a=i*m+j;b=((i+1)%n)*m+j; f.append((a,b,b+1,a+1))
    return obj(name,v,f,mat)
def extr(name,prof,x0,x1,mat,smooth=False,seg=1,closed=True):
    v=[];f=[];m=len(prof)
    for i in range(seg+1):
        x=x0+(x1-x0)*i/seg
        v+= [(x,y,z) for y,z in prof]
    for i in range(seg):
        for j in range(m if closed else m-1):
            a=i*m+j;b=i*m+(j+1)%m; f.append((a,a+m,b+m,b))
    if closed: f.append(tuple(range(m))[::-1]); f.append(tuple(range(seg*m,seg*m+m)))
    return obj(name,v,f,mat,smooth)
# ---------- fuselage ----------
X0,X1=-3.75,2.35; ZC,RY,RZ,EX=.80,1.17,1.10,2.35
def wy(z): return RY*max(0,1-abs((z-ZC)/RZ)**EX)**(1/EX)
def prof(n=90,off=0,zmin=-.02):
    p=[]
    for i in range(n+1):
        t=-math.pi/2+2*math.pi*i/n*1.0
        a=math.radians(-48)+ (math.pi+2*math.radians(48))*i/n
        c,s=math.cos(a),math.sin(a)
        y=math.copysign(abs(c)**(2/EX),c)*(RY+off); z=ZC+math.copysign(abs(s)**(2/EX),s)*(RZ+off)
        p.append((y,z))
    return p
CUT=VIEW=='plan'
WX=[-3.25+.79*i for i in range(7)]; WZ=1.0
def shell():
    pi,po=prof(),prof(off=.13)
    if CUT:
        pi=[p for p in pi if p[1]<1.22]; 
    n=len(pi); v=[];f=[]; X=[X0,X1]
    if CUT:
        L=[p for p in prof() if p[0]>0 and p[1]<1.2]; Lo=[p for p in prof(off=.13) if p[0]>0 and p[1]<1.2]
        out=[]
        for sg in(1,-1):
            pr=[(sg*y,z) for y,z in L]+[(sg*y,z) for y,z in reversed(Lo)]
            out.append(extr('shell',pr,X0-.1,X1+.1,HEAD,False))
        return out
    pr=pi+po[::-1]
    return [extr('shell',pr,X0-.1,X1+2.4,HEAD,False)]
sh=shell()
def oval(a,b,n=56,e=2.7):
    P=[]
    for i in range(n):
        t=2*math.pi*i/n; c,s=math.cos(t),math.sin(t)
        P.append((math.copysign(abs(c)**(2/e),c)*a,math.copysign(abs(s)**(2/e),s)*b))
    return P
cut_v=[];cut_f=[]
for sg in(1,-1):
    for x in WX:
        b=len(cut_v); rings=[(sg*.95,.205,.265),(sg*1.13,.175,.235),(sg*1.5,.150,.205)]
        for y,a,h in rings: cut_v+=[(x+p,y,WZ+q) for p,q in oval(a,h)]
        n=56
        for r in range(2):
            for i in range(n):
                q=(b+r*n+i,b+r*n+(i+1)%n,b+(r+1)*n+(i+1)%n,b+(r+1)*n+i); cut_f.append(q if sg<0 else q[::-1])
        c0=tuple(range(b,b+n)); c1=tuple(range(b+2*n,b+3*n)); cut_f+= [c0[::-1],c1] if sg<0 else [c0,c1[::-1]]
if not CUT or True:
    cutter=obj('cut',cut_v,cut_f,None,False); cutter.hide_render=True
    for s in sh:
        m=s.modifiers.new('b','BOOLEAN'); m.object=cutter; m.solver='EXACT'
        e=s.modifiers.new('s','NODES') if False else None
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    for s in sh:
        me=bpy.data.meshes.new_from_object(s.evaluated_get(dg)); s.modifiers.clear(); s.data=me
        me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
        me.set_sharp_from_angle(angle=math.radians(35))
for sg in(1,-1):
    for x in WX:
        ring=[]
        for p,q in oval(.198,.258): ring.append((x+p,sg*(wy(WZ+q)-.004),WZ+q))
        tube('wr',ring,.011,LEA2 if NEW else HEAD,True)
        # vitre interieure : cadre sombre + rideau
        tube('wi',[(x+p,sg*1.215,WZ+q) for p,q in oval(.158,.212)],.006,DARK,True)
        shade=.0 if NEW else random.choice([0,.18,.3,0,.42])
        if NEW: shade=.05
        if shade:
            v=[];f=[];k=14
            for i in range(k+1):
                z=WZ+.24-shade*i/k; v+=[(x-.19,sg*(1.185+(.006 if i%2 else 0)),z),(x+.19,sg*(1.185+(.006 if i%2 else 0)),z)]
            for i in range(k): f.append((2*i,2*i+1,2*i+3,2*i+2))
            obj('shade',v,f,LEA2 if NEW else LOW,False)
# joints verticaux des panneaux
for x in [WX[0]-.395+.79*i for i in range(8)]:
    if X0<x<X1:
        for sg in(1,-1):
            tube('joint',[(x,sg*(wy(z)-.0005),z) for z in [.66+.02*i for i in range(47 if not CUT else 27)]],.0022,DARK if not NEW else PIPE)
# plancher
o=obj('floor',[(X0-.1,-1.1,0),((X1+2.4 if not CUT else X1+.05),-1.1,0),((X1+2.4 if not CUT else X1+.05),1.1,0),(X0-.1,1.1,0)],[(0,1,2,3)],CAR,False)
# habillage bas + tablette laterale
for sg in(1,-1):
    y0=wy(.30)
    pr=[(sg*.93,0),(sg*.985,.10),(sg*1.0,.52),(sg*1.2,.52),(sg*1.2,0)]
    if sg<0: pr=pr[::-1]
    extr('low',pr,X0,X1,LOW)
    top=[(.955,.525),(.948,.54),(.952,.565),(.965,.575),(1.19,.575),(1.19,.525)]
    pr=[(sg*a,b) for a,b in top]
    if sg<0: pr=pr[::-1]
    extr('ledge',pr,X0,X1,WAL)
    tube('ltrim',[(X0,sg*.955,.519),(X1,sg*.955,.519)],.0045,MET)
    for x in (-.42,.42):
        r=place(lathe('cup',[(.0,.0),(.036,.0),(.036,.004),(.042,.006),(.046,.003),(.046,-.002)],MET),(x,sg*1.045,.5765))
        place(lathe('cupd',[(0,0),(.034,0)],DARK),(x,sg*1.045,.5815))
# ---------- plafond ----------
LEDC=('#fff0dc' if not NIGHT else '#ffdcae') if NEW else '#eef4ff'
LED=emit('led',LEDC,(26 if not NIGHT else 34) if NEW else 13); SPOT=emit('spot','#ffe2bd' if NEW else '#f2f6ff',60 if NEW else 30)
if not CUT:
    c=[(-.40,1.80),(-.40,1.815),(.40,1.815),(.40,1.80),(.36,1.785),(-.36,1.785)]
    extr('ceil',c,X0,X1+2.4,LEA2)
    for sg in(1,-1):
        # bandeau PSU incline
        P=[(.44,1.735),(.47,1.70),(.80,1.545),(.835,1.55),(.84,1.575),(.50,1.755),(.46,1.76)]
        pr=[(sg*a,b) for a,b in P]
        if sg<0: pr=pr[::-1]
        extr('psu',pr,X0,X1,LEA2)
        tube('ptrim',[(X0,sg*.835,1.548),(X1,sg*.835,1.548)],.004,MET)
        for (ya,za,yb,zb) in ((.40,1.828,.43,1.828),(.86,1.585,.875,1.578)):
            obj('ledm',[(X0+.02,sg*ya,za),(X1-.02,sg*ya,za),(X1-.02,sg*yb,zb),(X0+.02,sg*yb,zb)],[(0,1,2,3)],LED,False)
        ang=math.atan2(1.70-1.545,.33)
        for cx in (-3.1,-2.3,-1.05,1.05,1.9):
            pan=rbox('ppan',(.42,.20,.006),.0028,HEAD if NEW else LOW,n=3); place(pan,(cx,sg*.635,1.619),(sg*ang*-1*-1 if sg<0 else -ang,0,0))
            for dx,kind in ((-.13,'g'),(.0,'s'),(.13,'g')):
                q=lathe('gasp',[(0,-.012),(.012,-.012),(.016,-.006),(.026,-.008),(.029,0)] if kind=='g' else [(.017,-.004),(.026,-.006),(.029,0)],MET); place(q,(cx+dx,sg*.635,1.6155),(sg*ang if sg<0 else -ang,0,0))
                q.rotation_euler=((ang if sg<0 else -ang),0,0)
                if kind=='s':
                    d=lathe('sp',[(0,-.003),(.017,-.003)],SPOT); place(d,(cx+dx,sg*.635,1.6155),q.rotation_euler)
            L=bpy.data.lights.new('read','SPOT'); L.energy=9 if NEW else 4; L.color=rgb('#ffd9ae' if NEW else '#f0f4ff')[:3]; L.spot_size=1.0; L.spot_blend=.8; L.shadow_soft_size=.02
            lo=bpy.data.objects.new('read',L); COL.objects.link(lo); lo.location=(cx,sg*.63,1.59); lo.rotation_euler=(0,0,0)
if not CUT:
    for x in(-2.6,-.7,1.2):
        L=bpy.data.lights.new('fill','AREA'); L.shape='RECTANGLE'; L.size=1.6; L.size_y=.5; L.energy=(7 if not NIGHT else 2.5) if NEW else 6; L.color=(1,.95,.88) if NEW else (.93,.97,1)
        for up in(0,1):
            lo=bpy.data.objects.new('fill',L); COL.objects.link(lo); lo.location=(x,0,1.77 if not up else .9); lo.rotation_euler=(math.pi*up,0,0); lo.visible_camera=False; lo.visible_glossy=False
            if up:
                L2=L.copy(); L2.energy=L.energy*.55; lo.data=L2
# ---------- cloisons ----------
def bulkhead(x,th,door,mat):
    out=[]
    for sg in(1,-1):
        L=[(p[0],p[1]) for p in prof(120) if p[0]>door and p[1]>-.05]
        if CUT: L=[p for p in L if p[1]<1.2]
        zt=max(z for y,z in L)
        pr=[(door,-.02)]+L+([(door,zt)])
        pr=[(sg*y,z) for y,z in pr]
        if sg>0: pr=pr
        else: pr=pr[::-1]
        out.append(extr('bulk',pr,x,x+th,mat))
    return out
bulkhead(X1,.05,.33,WALV)
if not CUT:
    extr('lint',[(-.34,1.76),(.34,1.76),(.34,1.95),(-.34,1.95)],X1,X1+.05,WALV)
    for sg in(1,-1): tube('dt',[(X1-.004,sg*.33,0),(X1-.004,sg*.33,1.76)],.007,MET)
    tube('dt',[(X1-.004,-.33,1.76),(X1-.004,.33,1.76)],.007,MET)
    # office : meubles + lumiere + cockpit
    for sg in(1,-1):
        place(rbox('gal',(1.5,.62,1.9),.02,WALV if sg>0 else LEA2,n=2),(X1+.95,sg*.78,.95))
        obj('gl',[(X1+.25,sg*.46,1.52),(X1+1.65,sg*.46,1.52),(X1+1.65,sg*.44,1.52),(X1+.25,sg*.44,1.52)],[(0,1,2,3)],LED,False)
    L=bpy.data.lights.new('gal','AREA'); L.energy=16 if NEW else 9; L.size=.5; L.color=rgb(LEDC)[:3]; lo=bpy.data.objects.new('gal',L); COL.objects.link(lo); lo.location=(X1+.9,0,1.75)
    # cockpit
    place(rbox('cw',(.03,2,2),.004,WALV,n=2),(X1+1.75,0,1)); place(rbox('cwd',(.02,.5,1.55),.008,LEA2,n=2),(X1+1.73,0,.8))
bulkhead(X0-.05,.05,.0 if True else .3,WALV)
if not CUT:
    dr=place(rbox('door',(.03,.62,1.68),.012,LEA2,n=2),(X0+.01,0,.86))
    for sg in(1,-1): tube('dt2',[(X0+.012,sg*.33,0),(X0+.012,sg*.33,1.72)],.007,MET)
    tube('hd',[(X0+.05,.24,.85),(X0+.05,.24,1.05)],.007,MET)
    # ecran arriere
    place(rbox('tv',(.02,.62,.37),.009,DARK,n=2),(X0+.03,-.68,1.22)) if False else None
# ---------- sieges ----------
def ringpts(sx,sz,r,n=8):
    P=[]
    for cx,cz,a0 in((sx-r,sz-r,0),(-sx+r,sz-r,90),(-sx+r,-sz+r,180),(sx-r,-sz+r,270)):
        for i in range(n+1):
            a=math.radians(a0+90*i/n); P.append((cx+r*math.cos(a),cz+r*math.sin(a)))
    return P
def seat(loc,rot):
    e=bpy.data.objects.new('seat',None); COL.objects.link(e); e.location=loc; e.rotation_euler=(0,0,rot)
    P=lambda o,l,r=(0,0,0): place(o,l,r,e)
    P(rbox('ped',(.40,.36,.20),.02,DARK,n=3),(0,0,.10))
    P(rbox('base',(.60,.60,.17),.055,LEA2,n=8),(.0,0,.265))
    sag=.018 if NEW else -.012
    P(rbox('cush',(.56,.475,.19),.06,LEA,(0,0,sag+.012),n=(110,90,6),groove=([-.075,.03,.135,.225],[],.011,.0075),ax=2),(.035,0,.425),(0,math.radians(-4),0))
    b=math.radians(-13)
    P(rbox('back',(.15,.475,.62),.055,LEA,(.022 if NEW else .005,0,0),n=(6,90,120),groove=([],[-.2,-.105,-.01,.085,.18],.011,.0075),ax=0),(-.275,0,.80),(0,b,0))
    P(rbox('shellb',(.10,.62,.74),.048,LEA2,n=12),(-.355,0,.765),(0,b,0))
    for sg in(1,-1):
        P(rbox('wing',(.17,.075,.56),.036,LEA,n=12),(-.235,sg*.255,.82),(0,b,sg*math.radians(-14)))
        P(rbox('arm',(.56,.085,.235),.036,LEA2,n=12),(.0,sg*.29,.485))
        P(rbox('cap',(.40,.058,.012),.0055,WAL,n=3),(.035,sg*.29,.606))
        pts=[(x,sg*.247,z) for x,z in ringpts(.268,.105,.035)]
        P(tube('pipe',pts,.0032,PIPE,True),(0,0,.485))
    P(rbox('head',(.125,.40,.215),.055,LEA,(.016,0,.0),n=14),(-.375,0,1.16),(0,math.radians(-9),0))
    for sg in(1,-1): P(rbox('hw',(.13,.06,.19),.029,LEA,n=8),(-.345,sg*.205,1.155),(0,math.radians(-9),sg*math.radians(-22)))
    pts=[(0,y,z) for y,z in ringpts(.305,.365,.05)]
    P(tube('pipeb',pts,.0035,PIPE,True),(-.307,0,.778),(0,b,0))
    # ceinture
    for sg in(1,-1):
        o=rbox('belt',(.045,.17,.004),.0018,PIPE if NEW else DARK,n=3); P(o,(-.09+.03*sg,sg*.13,.545),(0,math.radians(-4),sg*.25))
    P(rbox('bk',(.05,.062,.012),.005,MET,n=3),(-.085,.015,.55))
    if not NEW:
        e.rotation_euler[2]+=random.uniform(-.05,.05)
    return e
YS=.62
for y in(YS,-YS):
    seat((-1.12,y,0),0); seat((1.12,y,0),math.pi)
seat((-2.35,-YS,0),0)
# divan cote gauche arriere
for i,x in enumerate((-3.32,-2.72,-2.12)):
    place(rbox('dv',(.60,.60,.20),.05,LEA,(0,0,.016),n=(60,60,6),groove=([-.1,.1],[-.1,.1],.008,.008),ax=2),(x,.68,.40))
    place(rbox('dvb',(.60,.17,.46),.05,LEA,(0,.0,0),n=(30,8,30)),(x,.95,.68),(math.radians(-14),0,0))
place(rbox('dvp',(1.86,.62,.30),.03,LEA2,n=6),(-2.72,.69,.16))
for x in(-3.68,-1.76): place(rbox('dva',(.10,.66,.36),.04,LEA2,n=8),(x,.70,.44))
for x,c,rz in((-3.4,'#23474a',.25),(-2.1,'#e9e0cf',-.3)):
    place(rbox('pil',(.40,.13,.40),.06,plain('pil'+c,c if NEW else '#6f5140',.9,0,(300,.6,.002)),(0,.045,0),n=16),(x,.80,.69),(math.radians(-20),math.radians(8 if rz>0 else -10),rz))
# credence arriere droite
place(rbox('cred',(.62,.42,.72),.012,WALV,n=3),(-3.36,-.80,.36)); place(rbox('credt',(.66,.46,.025),.008,DARK,n=3),(-3.36,-.79,.735))
# ---------- tables ----------
def table(y):
    sg=1 if y>0 else -1
    place(rbox('tab',(.62,.56,.028),.011,WAL,n=6),(0,sg*.665,.665))
    pts=[(px,py,0) for px,py in ringpts(.312,.282,.012)]
    place(tube('ted',pts,.0045,MET,True),(0,sg*.665,.665))
    place(rbox('tleg',(.30,.05,.14),.01,MET,n=2),(0,sg*.93,.60))
table(1);table(-1)
glass=M('glass').set(Roughness=0,IOR=1.45); glass.b.inputs['Transmission Weight'].default_value=1; glass.set(Base_Color=(1,1,1,1))
wat=M('wat').set(Roughness=0,IOR=1.33); wat.b.inputs['Transmission Weight'].default_value=1; wat.set(Base_Color=(1,1,1,1) if NEW else rgb('#d9a55a'))
gp=[(0,0),(.030,0),(.034,.004),(.037,.095),(.0345,.095),(.031,.016),(0,.014)]
wp=[(0,.0145),(.0308,.0165),(.0335,.062),(0,.062)]
def thin(name,c,k):
    m=M(name); tr=m.n('ShaderNodeBsdfTransparent'); tr.inputs[0].default_value=rgb(c); g=m.n('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value=.02
    lw=m.n('ShaderNodeLayerWeight'); lw.inputs[0].default_value=k; mx=m.n('ShaderNodeMixShader'); m.l(lw.outputs[1],mx.inputs[0]); m.l(tr.outputs[0],mx.inputs[1]); m.l(g.outputs[0],mx.inputs[2]); m.l(mx.outputs[0],m.o.inputs[0]); return m
glass=thin('glass2','#eef4f3',.28); wat=thin('wat2','#dfeceb' if NEW else '#c98f45',.2)
def tumbler(x,y): place(lathe('gl',gp,glass.m),(x,y,.6795)); place(lathe('wt',wp,wat.m),(x,y,.6795))
por=plain('por','#f3efe8',.18); cof=plain('cof','#1e0f07',.08)
if NEW:
    tumbler(.16,.52); tumbler(-.17,-.50)
    # tasse
    place(lathe('sau',[(0,.004),(.03,.004),(.066,.013),(.067,.011),(.03,0),(0,0)],por),(-.14,.56,.679))
    place(lathe('cupx',[(0,.006),(.021,.006),(.034,.03),(.038,.056),(.0355,.056),(.031,.03),(0,.012)],por),(-.14,.56,.683))
    place(lathe('cofx',[(0,.046),(.0345,.046)],cof),(-.14,.56,.683))
    # carnet + stylo
    place(rbox('nb',(.155,.21,.014),.004,plain('nb','#0d3a40',.5,0,(300,.3,.001)),n=3),(.12,-.62,.687),(0,0,.22))
    tube('pen',[(.02,-.52,.699),(.19,-.60,.699)],.0042,MET)
    # orchidee basse / branche en vase
    place(lathe('vase',[(0,0),(.035,0),(.055,.03),(.05,.085),(.016,.13),(.014,.16),(.018,.165)],por),(-3.36,-.80,.748))
    for k in range(5):
        a=random.uniform(-.5,.5);b=random.uniform(-.35,.35); pts=[(-3.36+a*.35*t**1.5,-.80+b*.35*t**1.5,.90+.34*t) for t in[i/8 for i in range(9)]]
        tube('st',pts,.0022,PIPE)
        for t in range(3,9): place(rbox('fl',(.03,.03,.022),.0105,por,n=4),(pts[t][0]+random.uniform(-.015,.015),pts[t][1]+random.uniform(-.015,.015),pts[t][2]),(a,b,k))
else:
    tumbler(.10,.50)
    place(rbox('mag',(.21,.28,.006),.002,plain('mag','#8d8578',.5),n=3),(-.12,-.60,.683),(0,0,.5)); place(rbox('mag2',(.21,.28,.006),.002,plain('mag2','#5c6f7a',.5),n=3),(-.10,-.61,.689),(0,0,.1))
# plaque d'immatriculation : socle metal, texte ajoute dans la page
if not CUT:
    place(rbox('plate',(.008,.40,.125),.003,plain('plate','#d3bd95' if NEW else '#b8954a',.33,1),n=3),(X1-.005,.60,1.33))
# ---------- exterieur + lumiere ----------
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; t=w.node_tree; t.nodes.clear()
o=t.nodes.new('ShaderNodeOutputWorld'); bg=t.nodes.new('ShaderNodeBackground'); t.links.new(bg.outputs[0],o.inputs[0])
tc=t.nodes.new('ShaderNodeTexCoord'); sp=t.nodes.new('ShaderNodeSeparateXYZ'); r=t.nodes.new('ShaderNodeValToRGB'); mr=t.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value=-.3; mr.inputs[2].default_value=.8
t.links.new(tc.outputs['Generated'],sp.inputs[0]); t.links.new(sp.outputs[2],mr.inputs[0]); t.links.new(mr.outputs[0],r.inputs[0]); t.links.new(r.outputs[0],bg.inputs[0])
if NIGHT: st=[(0,'#0a0f18'),(.268,'#121a28'),(.274,'#5a4a55'),(.33,'#33405e'),(.5,'#172440'),(1,'#0a1226')]; k=.55
elif NEW: st=[(0,'#b39b85'),(.262,'#a99a8c'),(.274,'#ffc893'),(.31,'#f5d3b4'),(.42,'#a9c4da'),(1,'#4f82bb')]; k=1.25
else: st=[(0,'#8b8f90'),(.262,'#a6abac'),(.274,'#d8dcde'),(.4,'#d3d9dd'),(.6,'#c2cad0'),(1,'#aeb8c0')]; k=2.2
e=r.color_ramp.elements
while len(e)<len(st): e.new(.5)
for q,(p,c) in zip(e,st): q.position=p; q.color=rgb(c)
bg.inputs[1].default_value=k if not CUT else .9
if not CUT:
    lp=t.nodes.new('ShaderNodeLightPath'); mm=t.nodes.new('ShaderNodeMath'); mm.operation='MULTIPLY_ADD'; mm.inputs[1].default_value=-k*(.45 if not NIGHT else 0); mm.inputs[2].default_value=k; t.links.new(lp.outputs[0],mm.inputs[0]); t.links.new(mm.outputs[0],bg.inputs[1])
if CUT:
    for q in e: q.color=rgb('#fff1df')
if NEW and not NIGHT:
    L=bpy.data.lights.new('sun','SUN'); L.energy=20 if not CUT else 4; L.color=rgb('#ffc489')[:3]; L.angle=math.radians(.6 if not CUT else 6)
    lo=bpy.data.objects.new('sun',L); COL.objects.link(lo)
    d=Vector((.62,-1,-.46)) if not CUT else Vector((.45,-.35,-1)); lo.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
if not CUT:
    for sg in(1,-1):
        for x in WX:
            L=bpy.data.lights.new('p','AREA'); L.shape='RECTANGLE'; L.size=.34; L.size_y=.46; L.cycles.is_portal=True
            lo=bpy.data.objects.new('p',L); COL.objects.link(lo); lo.location=(x,sg*1.33,WZ); lo.rotation_euler=Vector((0,-sg,0)).to_track_quat('-Z','Y').to_euler()
# ---------- camera ----------
c=bpy.data.cameras.new('c'); cam=bpy.data.objects.new('c',c); COL.objects.link(cam); S.camera=cam; c.clip_start=.02
S.render.engine='CYCLES'; C=S.cycles; C.samples=SPP; C.use_adaptive_sampling=True; C.adaptive_threshold=.02; C.use_denoising=True; C.denoiser='OPENIMAGEDENOISE'
C.max_bounces=8; C.diffuse_bounces=5; C.glossy_bounces=4; C.transmission_bounces=8; C.caustics_reflective=False; C.caustics_refractive=False; C.sample_clamp_indirect=6; C.blur_glossy=.6
S.render.threads_mode='AUTO'; S.render.use_persistent_data=False
S.view_settings.view_transform='AgX'; S.view_settings.look='AgX - Medium High Contrast'; S.view_settings.exposure=float(A.get('ev',0))
def look(p,q): cam.location=p; cam.rotation_euler=(Vector(q)-Vector(p)).to_track_quat('-Z','Y').to_euler()
S.render.resolution_x=W
if VIEW=='pano':
    c.type='PANO'; c.panorama_type='EQUIRECTANGULAR'; S.render.resolution_y=W//2; look((-.28,0,1.24),(5,0,1.24)); S.render.use_border=True; S.render.use_crop_to_border=True; S.render.border_min_x=0; S.render.border_max_x=1; S.render.border_min_y=1/6; S.render.border_max_y=5/6
elif VIEW=='still':
    S.render.resolution_y=W*2//3; c.lens=30; look((-.42,.05,1.17),(1.35,-.66,.72)); 
elif VIEW=='fin':
    S.render.resolution_y=W*9//16; c.lens=17.5; look((-1.0,0,1.36),(2.3,0,.93))
elif VIEW=='plan':
    S.render.resolution_y=int(W*.42); c.type='ORTHO'; c.ortho_scale=6.75; look(((X0+X1)/2,0,8),((X0+X1)/2,0.0001,0)); cam.rotation_euler=(0,0,0); S.render.film_transparent=True
S.render.resolution_percentage=100
S.render.image_settings.file_format='PNG'; S.render.filepath=OUT
bpy.ops.render.render(write_still=True)
