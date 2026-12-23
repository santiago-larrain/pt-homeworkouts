"""Compone los movimientos multiarticulares (v1.36) a partir de los fotogramas ya existentes, sin generar imágenes nuevas.

Cada figura se arma como un títere: se recortan piezas (tronco, piernas, brazo, manos) de fotogramas del MISMO personaje en
docs/img/anim/<f|m>/, se giran/escalan sobre su articulación y se pegan en un lienzo común; mancuernas, banda, puerta, cajón, mat y
algunos músculos se dibujan en vectorial con el mismo contorno. build_anim.py lo usa cuando la entrada tiene "composed": true:

    python3 project/tools/build_anim.py db-rdl lunge-curl …

Las coordenadas de los polígonos son píxeles del fotograma de origen: si se regenera una tira usada como fuente, hay que revisarlas.
Si algún día se generan las tiras propias en Wonder, basta quitar "composed" y dejar la tira en project/references/anim/.
"""
import os, math
from functools import lru_cache
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
A = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'docs', 'img', 'anim', '')
@lru_cache(None)
def cut(model,mid,k,holes=60,mat=False):
    """figura sin fondo ni línea de suelo (RGBA)"""
    im=Image.open(f'{A}{model}/{mid}-{k}.webp').convert('RGB'); a=np.asarray(im).astype(int); h,w,_=a.shape
    mn,mx=a.min(2),a.max(2); white=(mn>236)
    grey=(mx-mn<26)&(mn>150)          # línea de suelo gris
    row=np.zeros((h,w),bool); row[int(h*.93):]=True
    bg=white|(grey&row)
    if mat: # mat lila
        r,g,b=a[...,0],a[...,1],a[...,2]; bg|=((b>r+8)&(b>g+25)&(mx>120))&(np.arange(h)[:,None]>h*.6)
    lab,n=nd.label(bg); edge=set(np.unique(np.r_[lab[0],lab[-1],lab[:,0],lab[:,-1]]))-{0}
    out=np.isin(lab,list(edge))
    if holes:
        sz=nd.sum(bg,lab,range(1,n+1)); wh=nd.mean(mn,lab,range(1,n+1))
        for i in range(n):
            if sz[i]>holes and wh[i]>250: out|=lab==i+1
    fg=~out; l2,n2=nd.label(fg); 
    if n2>1:
        s2=nd.sum(fg,l2,range(1,n2+1)); keep=[i+1 for i in range(n2) if s2[i]>400]; fg=np.isin(l2,keep)
    al=nd.gaussian_filter(nd.binary_erosion(fg,iterations=1,border_value=1).astype(float),.7)
    return Image.fromarray(np.dstack([a.astype('uint8'),(al*255).clip(0,255).astype('uint8')]),'RGBA')
W,H,FL=1100,1130,1030
def poly_mask(size,poly,feather=0.0):
    k=3; im=Image.new('L',(size[0]*k,size[1]*k),0); ImageDraw.Draw(im).polygon([(x*k+1,y*k+1) for x,y in poly],fill=255)
    m=np.asarray(im.resize(size,Image.LANCZOS)).astype(float)/255
    return nd.gaussian_filter(m,feather) if feather else m
def classes(a):
    r,g,b=[a[...,i].astype(int) for i in range(3)]; mx=np.max(a[...,:3],2).astype(int); mn=np.min(a[...,:3],2).astype(int)
    c={}
    c['skin']=(g-b>=22)&(r-b>45)&(r-b<168)&(r-g>25)&(mx>120)
    c['purple']=(b>r+12)&(b>g+25)&(mx>70)
    c['pink']=(r-g>95)&(b-g>15)&(r>150)
    c['shoe']=(mx-mn<30)
    c['dark']=(mx<125)
    c['muscle']=(r-b>=165)
    c['blue']=(b>r+25)&(g>r+8)
    return c
def piece(m,mid,k,poly=None,minus=(),keep=None,grow=3,feather=0,mat=False,tone=1.0,recolor=None):
    im=cut(m,mid,k,mat=mat); a=np.asarray(im).astype(float).copy(); al=a[...,3]/255
    if poly: al=al*poly_mask(im.size,poly,feather)
    for p in minus: al=al*(1-poly_mask(im.size,p,feather))
    if keep:
        c=classes(a); core=np.zeros(al.shape,bool)
        for n in keep: core|=c[n]
        core&=al>.5; lab,n=nd.label(nd.binary_opening(core,iterations=1)); 
        sz=nd.sum(np.ones_like(lab),lab,range(1,n+1)) if n else []
        core=np.isin(lab,[i+1 for i in range(n) if sz[i]>120])
        core=nd.binary_fill_holes(nd.binary_closing(core,iterations=4)|core)
        z=core|(nd.binary_dilation(core,iterations=grow)&(c['dark']|c['skin']))
        z=nd.binary_closing(z,iterations=2); al=al*nd.gaussian_filter(z.astype(float),.6).clip(0,1)
    if recolor: a[...,:3]=recolor(a[...,:3],classes(a))
    a[...,:3]=(a[...,:3]*tone).clip(0,255); a[...,3]=al*255
    return Image.fromarray(a.round().astype('uint8'),'RGBA')
def place(canvas,im,piv,to,rot=0,s=1.0,sx=None,flip=False):
    """pega im con su punto piv en to; rot en grados horario"""
    sx=s if sx is None else sx; 
    if flip: sx=-sx
    t=math.radians(rot); c,sn=math.cos(t),math.sin(t)
    A=np.array([[c*sx,-sn*s],[sn*sx,c*s]]); I=np.linalg.inv(A); o=np.array(piv)-I@np.array(to)
    # premultiplica para no ensuciar bordes
    a=np.asarray(im).astype(float); p=a.copy(); p[...,:3]*=a[...,3:]/255
    chans=[Image.fromarray(p[...,i].astype('float32')) for i in range(4)]
    q=np.dstack([np.asarray(ch.transform(canvas.size,Image.AFFINE,(I[0,0],I[0,1],o[0],I[1,0],I[1,1],o[1]),Image.BICUBIC)) for ch in chans]).clip(0,255)
    b=np.asarray(canvas).astype(float); al=q[...,3:]/255
    ba=b[...,3:]/255; oa=al+ba*(1-al); rgb=(q[...,:3]+b[...,:3]*ba*(1-al))/np.maximum(oa,1e-6)
    canvas.paste(Image.fromarray(np.dstack([rgb.clip(0,255),oa*255]).round().astype('uint8'),'RGBA'))
def new(): return Image.new('RGBA',(W,H),(0,0,0,0))
def heal(c,box,r,maxgap=None):
    """rellena rendijas entre piezas (cierre morfologico) con el color vecino"""
    x0,y0,x1,y1=[int(v) for v in box]; a=np.asarray(c).copy(); A=a[y0:y1,x0:x1]; on=A[...,3]>200
    yy,xx=np.mgrid[-r:r+1,-r:r+1]; disk=(xx*xx+yy*yy)<=r*r
    pad=np.pad(on,r+2,mode='edge'); z=nd.binary_closing(pad,structure=disk)[r+2:-r-2,r+2:-r-2]&~on
    dark=A[...,:3].max(2)<130; src=on&~nd.binary_dilation(dark,iterations=1)&(A[...,0].astype(int)-A[...,2]<165)
    if not src.any() or not z.any(): return
    i=nd.distance_transform_edt(~src,return_distances=False,return_indices=True)
    A[z,:3]=A[i[0][z],i[1][z],:3]; A[z,3]=255; a[y0:y1,x0:x1]=A; c.paste(Image.fromarray(a,'RGBA'))
OUT=(92,26,40)
def vec(c,fn):
    """dibuja vectorial con suavizado: fn(draw,k) con coords*k"""
    k=3; L=Image.new('RGBA',(W*k,H*k),(0,0,0,0)); fn(ImageDraw.Draw(L),k); L=L.resize((W,H),Image.LANCZOS); c.alpha_composite(L)
def dumbbell(c,ctr,ang,L=92,hw=44,col=(233,80,140)):
    """mancuerna hexagonal de lado (eje segun ang) en el estilo de las tiras"""
    dk=tuple(int(v*.72) for v in col); hi=tuple(int(v+(255-v)*.38) for v in col); t=math.radians(ang); u=(math.cos(t),math.sin(t)); v=(-u[1],u[0])
    def pt(a,b,k): return ((ctr[0]+u[0]*a+v[0]*b)*k,(ctr[1]+u[1]*a+v[1]*b)*k)
    def fn(d,k):
        def pg(P,fill): 
            Q=[pt(a,b,k) for a,b in P]; d.polygon(Q,fill=fill); d.line(Q+[Q[0],Q[1]],fill=OUT,width=int(3.4*k),joint='curve')
        h=hw/2; w=L*.30; g=L/2
        pg([(-g+w*.6,-7),(g-w*.6,-7),(g-w*.6,7),(-g+w*.6,7)],dk)
        for s in (-1,1):
            a0,a1=(s*(g-w),s*g); lo,hi_=min(a0,a1),max(a0,a1); e=w*.22
            P=[(lo+e,-h),(hi_-e,-h),(hi_,-h*.55),(hi_,h*.55),(hi_-e,h),(lo+e,h),(lo,h*.55),(lo,-h*.55)]
            pg(P,col)
            d.polygon([pt(a,b,k) for a,b in [(lo+e+2,-h+3),(hi_-e-1,-h+3),(hi_-3,-h*.5),(lo+3,-h*.5)]],fill=hi)
            d.polygon([pt(a,b,k) for a,b in [(lo+3,h*.5),(hi_-3,h*.5),(hi_-e-1,h-3),(lo+e+2,h-3)]],fill=dk)
    vec(c,fn)
def halves(p,q,up,ylim):
    dx,dy=q[0]-p[0],q[1]-p[1]; L=math.hypot(dx,dy); u=(dx/L,dy/L); n=(u[1],-u[0]); f=1200
    if up:
        e=7; a=(p[0]-u[0]*f-n[0]*e,p[1]-u[1]*f-n[1]*e); b=(q[0]+u[0]*f-n[0]*e,q[1]+u[1]*f-n[1]*e)
        return [a,b,(b[0]+n[0]*f,b[1]+n[1]*f),(a[0]+n[0]*f,a[1]+n[1]*f)]
    a=(p[0]-u[0]*f+n[0]*2,p[1]-u[1]*f+n[1]*2); b=(q[0]+n[0]*2,q[1]+n[1]*2)
    return [a,b,(b[0]+f,b[1]+1),(b[0]+f,b[1]+f),(a[0]-n[0]*f,a[1]-n[1]*f+f)]
def rdl(m,ks=(0,1,2,3)):
    out=[]
    if m=='f':
        G=[((338,315),(392,325)),((312,327),(357,365)),((308,352),(344,402)),((332,352),(342,425))]
        B=[((188,337),(238,349)),((147,340),(205,378)),((130,370),(163,420)),((130,390),(150,455))]
        gmcut=[[(280,200),(337,200),(337,346),(280,349)],[(230,250),(311,250),(311,327),(300,346),(225,349)],[(230,300),(330,300),(308,352),(285,358),(250,359),(225,360)],[(280,310),(345,310),(333,353),(300,359),(284,357)]]
        back=[[(105,200),(150,200),(152,362),(120,382),(105,380)],[(80,230),(185,230),(180,300),(147,340),(100,372),(80,372)],[(50,380),(215,270),(215,300),(130,370),(80,382)],[(50,370),(250,350),(250,372),(130,392),(60,393)]]
        arm=[[(125,170),(192,170),(195,300),(207,420),(215,440),(215,500),(170,500),(170,440),(150,350)],
             [(172,215),(250,215),(247,380),(245,460),(238,535),(190,535),(185,480),(180,330)],
             [(205,280),(290,280),(280,400),(265,540),(262,615),(215,615),(212,560),(205,400)],
             [(218,350),(300,350),(285,640),(270,705),(225,705),(222,640)]]
        dbs=[[(90,430,280,510)],[(150,475,275,545)],[(185,540,305,625)],[(185,630,320,710)]]
    else:
        G=[((115,382),(238,398)),((85,378),(205,430)),((65,388),(175,462)),((75,388),(168,490))]
        B=[((222,378),(343,412)),((218,372),(325,428)),((182,372),(296,452)),((160,386),(262,463))]
        gmcut=[[],[],[],[]]; back=[[(215,180),(246,180),(250,360),(222,386),(212,386)],None,None,None]
        arm=[[(235,200),(312,200),(312,300),(322,400),(335,470),(335,525),(300,525),(296,460),(235,290)],
             [(295,215),(372,215),(370,310),(362,480),(367,555),(322,555),(325,490),(295,300)],
             [(318,265),(390,265),(388,370),(378,545),(376,618),(338,618),(335,550),(322,370)],
             [(325,330),(395,330),(385,630),(378,695),(332,695),(330,630),(325,450)]]
        dbs=[[(255,445,395,540)],[(280,480,410,565)],[(295,540,420,630)],[(290,620,425,705)]]
    for k in ks:
        c=new(); g0,g1=G[k]; b0,b1=B[k]
        sg=1.03 if m=='f' else 1.0; gx,gy=(305,800) if m=='f' else (115,860)
        S=lambda p:(p[0]*sg+400-gx*sg,p[1]*sg+FL-gy*sg)
        ga=math.degrees(math.atan2(g1[1]-g0[1],g1[0]-g0[0])); ba=math.degrees(math.atan2(b1[1]-b0[1],b1[0]-b0[0]))
        rot=max(-6,min(6,ga-ba)) if m=='f' else 0
        mb=((b0[0]+b1[0])/2,(b0[1]+b1[1])/2); mg=S(((g0[0]+g1[0])/2,(g0[1]+g1[1])/2))
        up=halves(b0,b1,True,0); low=[(-50,b1[1]+3),(900,b1[1]+3),(900,1200),(-50,1200)]
        place(c,piece(m,'b-stance-rdl',k+1,up,minus=[low]),mb,mg,rot)
        if back[k]: place(c,piece(m,'b-stance-rdl',k+1,back[k]),mb,mg,rot)
        place(c,piece(m,'good-morning',k+1,halves(g0,g1,False,0),minus=[gmcut[k]] if gmcut[k] else []),(gx,gy),(400,FL),0,sg)
        for d in dbs[k]: x0,y0,x1,y1=d; place(c,piece(m,'b-stance-rdl',k+1,[(x0,y0),(x1,y0),(x1,y1),(x0,y1)],keep=['purple']),mb,mg,rot)
        place(c,piece(m,'b-stance-rdl',k+1,arm[k],keep=['skin','blue']),mb,mg,rot)
        if m=='f': heal(c,(mg[0]-160,mg[1]-60,mg[0]+20,mg[1]+40),9)
        out.append(c)
    return out

def box(x0,y0,x1,y1): return [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
def lunge_curl(m):
    out=[]
    seq=[(1,5),(2,3),(3,2),(4,1)]
    if m=='f':
        cy={1:349,2:393,3:437,4:492}; mid={1:(287,349),2:(266,393),3:(244,437),4:(206,492)}
        s=.90; sc=1.0; gx,gy=355,768; bm=(200,384); hem=386
        arm=box(135,170,460,540)
    else:
        cy={1:366,2:402,3:457,4:500}; mid={1:(358,381),2:(331,411),3:(313,473),4:(277,507)}
        s=.908; sc=.97; gx,gy=400,782; bm=(147,425); hem=431
        arm=box(15,190,258,550)
    for k,j in seq:
        c=new(); T=lambda p:((p[0]-gx)*sc+620,(p[1]-gy)*sc+FL)
        place(c,piece(m,'reverse-lunge',k,box(-10,cy[k],900,1200)),(gx,gy),(620,FL),0,sc)
        place(c,piece(m,'biceps-curl',j,box(-10,-10,900,hem)),bm,T(mid[k]),0,s*sc)
        if j in(1,2): place(c,piece(m,'biceps-curl',j,arm,keep=['skin','muscle','pink'],minus=[box(-10,-10,900,250)]),bm,T(mid[k]),0,s*sc)
        out.append(c)
    return out
def swing(m):
    out=[]
    H_={'f':[((62,512),(46,548)),((236,438),(247,476)),((318,195),(352,207)),((252,376),(281,406)),((62,520),(46,552))],
       'm':[((72,518),(50,553)),((237,445),(256,480)),((332,205),(372,210)),((272,392),(303,426)),((72,518),(50,553))]}[m]
    s=1.12
    for k in range(5):
        c=new(); h,b=H_[k]; gx,gy=(130,725) if m=='f' else (120,722); T=lambda p:((p[0]-gx)*s+450,(p[1]-gy)*s+FL)
        d=(b[0]-h[0],b[1]-h[1]); L=math.hypot(*d); u=(d[0]/L,d[1]/L)
        ang=math.degrees(math.atan2(u[1],u[0])); C=T((h[0]+u[0]*14,h[1]+u[1]*14))
        cut_=[(h[0]-u[0]*18-u[1]*48,h[1]-u[1]*18+u[0]*48),(h[0]-u[0]*18+u[1]*48,h[1]-u[1]*18-u[0]*48),(h[0]+u[0]*90+u[1]*48,h[1]+u[1]*90-u[0]*48),(h[0]+u[0]*90-u[1]*48,h[1]+u[1]*90+u[0]*48)]
        if k in(0,4): dumbbell(c,C,ang,102,48)
        body=piece(m,'kb-swing',k+1,minus=[cut_]); hand=piece(m,'kb-swing',k+1,cut_,keep=['skin'])
        place(c,body,(gx,gy),(450,FL),0,s)
        if k in(1,2,3): dumbbell(c,C,ang,102,48)
        place(c,hand,(gx,gy),(450,FL),0,s)
        out.append(c)
    return out
def squat_jump(m,arms=None):
    out=[]; gx,gy=(180,727); s=1.12
    foot={'f':((132,808),(118,658)),'m':((97,785),(0,0))}
    for k in (5,2,1,3):
        c=new()
        if k!=1: place(c,piece(m,'bodyweight-squat',k),(gx,gy),(450,FL),0,s)
        else: place(c,jump(m),(0,0),(0,0))
        out.append(c)
    return out
def jump(m,up=70,src=None):
    """cuerpo de pie en el aire, con los pies en punta (calf-raise-4)"""
    c=new()
    if src=='thr': mid,k=('db-thruster',6); s=1.16; cuff,an,g=((722,(112,720),(135,785)) if m=='f' else (703,(111,702),(140,781)))
    else: mid,k=('bodyweight-squat',1); s=1.12; g=(180,727); cuff,an=(660,(147,660)) if m=='f' else (645,(150,647))
    p,pa,sf=([(85,804),(300,804),(300,935),(80,935)],(127,806),.80) if m=='f' else ([(94,776),(150,776),(240,800),(240,930),(50,930),(60,810)],(122,780),.76)
    gx,gy=g; T=lambda q:((q[0]-gx)*s+450,(q[1]-gy)*s+FL-up)
    for dx,t in ((15,.88),(0,1)): place(c,piece(m,'calf-raise',4,p,tone=t),pa,T((an[0]+dx,an[1])),12,sf*s)
    mn=[box(-10,-10,900,72)] if src=='thr' else []
    if src=='thr':
        w=(350,204) if m=='f' else (358,208)
        for tx,tn in ((160,.9),(137,1)): place(c,piece(m,'bodyweight-squat',2,box(w[0]-6,150,460,260),tone=tn),w,T((tx,76)),-90,1.18*s*(1 if m=='f' else 1.1))
    place(c,piece(m,mid,k,box(-10,-10,900,cuff+3),minus=mn),(gx,gy),(450,FL-up),0,s)
    return c

def purple(rgb,c):
    out=rgb.copy(); L=rgb.mean(2,keepdims=True); p=c['pink']|((rgb[...,0]-rgb[...,1]>60)&(rgb[...,2]-rgb[...,1]>8)&(rgb[...,0]<=170))
    base=np.array([150,122,222.])/165; q=(L*base).clip(0,255); return np.where(p[...,None],q,out)
def rdl_row(m):
    out=rdl(m,(0,1,2))
    for j in (3,4):
        c=new()
        if m=='f':
            sg=1.03; gx,gy=305,800; s=.96; b=((100,297),(148,345)); g=((308,352),(344,402)); mb=(124,321); mgs=(326,377); rot=6
            gmcut=[(230,300),(330,300),(308,352),(285,358),(250,359),(225,360)]; back=[(40,316),(40,290),(100,235),(135,250),(104,297),(60,317)]
            arm=[(75,150),(265,150),(262,250),(245,262),(175,310),(203,330),(205,390),(150,390),(130,330),(75,250)]; db=[box(105,315,160,385),box(170,305,240,375)]
        else:
            sg=1.0; gx,gy=115,860; s=1.0; b=((72,312),(150,366)); g=((65,388),(175,462)); mb=(72,312); mgs=(69,389); rot=0
            gmcut=None; back=None
            arm=[(75,150),(265,150),(262,240),(235,255),(175,310),(205,330),(207,392),(150,392),(130,330),(75,250)]; db=[box(105,315,162,390),box(180,300,245,380)]
        T=lambda p:((p[0]-gx)*sg+400,(p[1]-gy)*sg+FL); to=T(mgs)
        low=box(-50,b[1][1]+3,900,1200)
        place(c,piece(m,'bent-over-row',j,halves(b[0],b[1],True,0),minus=[low],recolor=purple),mb,to,rot,s)
        if back: place(c,piece(m,'bent-over-row',j,back),mb,to,rot,s)
        place(c,piece(m,'good-morning',3,halves(g[0],g[1],False,0),minus=[gmcut] if gmcut else []),(gx,gy),(400,FL),0,sg)
        for d in db: place(c,piece(m,'bent-over-row',j,d,keep=['pink'],recolor=purple),mb,to,rot,s)
        place(c,piece(m,'bent-over-row',j,arm,keep=['skin','muscle']),mb,to,rot,s)
        if m=='f': heal(c,(to[0]-160,to[1]-60,to[0]+20,to[1]+40),9)
        out.append(c)
    return out
def door(c,x,ya):
    def fn(d,k):
        R=lambda a,f,w=4: d.rectangle([v*k for v in a],fill=f,outline=OUT,width=int(w*k))
        R((x,190,x+110,FL),(226,196,152)); R((x+14,204,x+110,FL),(196,140,88)); R((x+34,240,x+104,520),(210,156,102),3); R((x+34,600,x+104,930),(210,156,102),3)
        d.ellipse([(x+20)*k,(ya+130)*k,(x+40)*k,(ya+150)*k],fill=(222,190,90),outline=OUT,width=3*k)
        R((x-10,ya-12,x+16,ya+12),(92,92,104),3)
    vec(c,fn)
def bandline(c,p,q,col=(243,150,188),gap=9):
    def fn(d,k):
        for o in (-gap,gap):
            a=(p[0]*k,(p[1]+o*.4)*k); b=(q[0]*k,(q[1]+o*.4+0)*k)
            d.line([a,b],fill=OUT,width=14*k); d.line([a,b],fill=col if o<0 else tuple(int(v*.9) for v in col),width=9*k)
    vec(c,fn)
def bsr(m):
    out=[]; s=1.12; gx,gy=(140,785) if m=='f' else (135,783); T=lambda p:((p[0]-gx)*s+380,(p[1]-gy)*s+FL)
    if m=='f':
        L={1:((62,515),(108,556)),2:((85,452),(140,500)),3:((112,408),(168,440)),4:((114,384),(187,401))}; up=.93; ux=1.02
        w=((75,325),(142,328)); arm=[(92,150),(118,150),(160,165),(210,190),(360,220),(352,275),(300,255),(200,235),(150,228),(118,225),(98,205)]; sh=(118,186)
        chest=[(108,150),(122,146),(150,165),(172,210),(165,235),(158,248),(112,250),(118,230),(136,205),(130,175)]
        arm4=[(15,130),(112,150),(115,190),(105,225),(140,262),(178,240),(180,310),(15,320)]
    else:
        L={1:((45,515),(110,558)),2:((62,455),(125,498)),3:((85,418),(155,452)),4:((108,402),(186,424))}; up=.88; ux=.88
        w=((80,368),(172,370)); arm=[(105,165),(140,160),(180,175),(260,200),(375,225),(370,285),(300,265),(190,250),(150,235),(115,215)]; sh=(130,192)
        chest=[(120,150),(140,150),(165,165),(192,205),(188,262),(142,262),(138,235),(125,215),(130,180)]
        arm4=[]
    anchor=(850,480)
    for k in (1,2,3,4):
        c=new(); door(c,846,anchor[1]); p,q=L[k]; P,Q=T(p),T(q)
        a=math.degrees(math.atan2(Q[1]-P[1],Q[0]-P[0])); base=13 if m=='f' else 15; rot=(a-base)*.85
        mb=((w[0][0]+w[1][0])/2,(w[0][1]+w[1][1])/2); to=((P[0]+Q[0])/2,(P[1]+Q[1])/2)
        U=box(-10,-10,460,mb[1]+3); to=(to[0]-(7 if k==3 and m=='f' else 0),to[1]); LEG=box(w[1][0]+1,mb[1]-9,460,460); t=math.radians(rot)
        def M(pt): x,y=(pt[0]-mb[0])*ux*s,(pt[1]-mb[1])*up*s; return (to[0]+x*math.cos(t)-y*math.sin(t),to[1]+x*math.sin(t)+y*math.cos(t))
        purp=lambda im:im
        if k<4:
            tmp=new(); place(tmp,piece(m,'band-row',1,U,minus=[arm,box(250,150,460,460),LEG]),mb,to,rot,up*s,ux*s)
            place(tmp,piece(m,'band-row',4,[(x,y) for x,y in chest]),(mb[0]+(5 if m=='f' else 0),mb[1]),to,rot,up*s,ux*s)
            c.alpha_composite(tmp)
        else: place(c,piece(m,'band-row',4,U,minus=[box(172 if m=='f' else 193,215,460,460),LEG]),mb,to,rot,up*s,ux*s)
        place(c,piece(m,'db-thruster',k,halves(p,q,False,0)),(gx,gy),(380,FL),0,s)
        if k<4:
            ar=-15; a_im=piece(m,'band-row',1,arm,keep=['skin','muscle','blue']); S_=M(sh); hd=(338,235) if m=='f' else (358,248)
            r=math.radians(ar); hx,hy=(hd[0]-sh[0])*ux*s,(hd[1]-sh[1])*up*s; Hn=(S_[0]+hx*math.cos(r)-hy*math.sin(r),S_[1]+hx*math.sin(r)+hy*math.cos(r))
            bandline(c,Hn,(anchor[0]-6,anchor[1])); place(c,a_im,sh,S_,ar,up*s,ux*s); heal(c,(S_[0]-60,S_[1]-42,S_[0]+(18 if m=='f' else 40),S_[1]+70),16)
        else:
            Hn=M((160,282) if m=='f' else (180,300)); bandline(c,Hn,(anchor[0]-6,anchor[1]))
            place(c,piece(m,'band-row',4,box(140,235,176,310) if m=='f' else box(150,262,196,330),keep=['skin']),mb,to,rot,up*s,ux*s)
        out.append(c)
    return out
def boxstep(c,x0,x1,h):
    def fn(d,k):
        d.rectangle([x0*k,(FL-h)*k,x1*k,FL*k],fill=(196,130,78),outline=OUT,width=4*k)
        d.rectangle([(x0-8)*k,(FL-h)*k,(x1+8)*k,(FL-h+22)*k],fill=(222,164,108),outline=OUT,width=4*k)
        for y in (FL-h*.55,FL-h*.25): d.line([(x0+8)*k,y*k,(x1-8)*k,y*k],fill=(168,106,60),width=3*k)
    vec(c,fn)
def step_up(m):
    out=[]; h=140; X=520
    if m=='f':
        rem=[(-10,586),(150,584),(200,594),(262,591),(264,800),(-10,800)]; base=768; heel={1:232,2:318,3:307,4:312}; hip={4:(205,548),3:(238,498),2:(262,455)}
        leg=[(120,395),(262,395),(256,600),(209,680),(203,790),(215,822),(248,848),(235,875),(140,875),(130,780)]; lp=(200,440); ls=.885
        rem2=[(-10,425),(198,440),(205,462),(225,478),(245,487),(275,508),(268,560),(230,640),(120,720),(120,800),(-10,800)]; rem3=[(-10,500),(190,512),(210,525),(235,532),(264,543),(285,552),(268,640),(150,720),(120,800),(-10,800)]; h=152
    else:
        rem=[(-10,598),(160,596),(230,608),(268,604),(270,805),(-10,805)]; base=782; heel={1:246,2:315,3:320,4:322}; hip={4:(215,560),3:(238,510),2:(262,465)}
        leg=[(15,440),(150,440),(148,600),(108,680),(100,790),(112,830),(140,868),(20,875),(20,790)]; lp=(85,480); ls=.908
        rem2=[(-10,440),(205,462),(222,488),(243,502),(265,515),(285,532),(270,585),(190,660),(130,720),(130,810),(-10,810)]; rem3=[(-10,520),(198,532),(228,553),(262,567),(290,574),(290,700),(200,730),(130,810),(-10,810)]; h=134
    dark=.86
    for i,(k,mode) in enumerate(((4,'floor'),(3,'trail'),(2,'bent'),(1,'stand'))):
        c=new(); boxstep(c,X-30,X+190,h); D=(X,FL-h); P=(heel[k],base); T=lambda p:(p[0]-P[0]+D[0],p[1]-P[1]+D[1])
        if mode in('floor','trail'):
            r=2 if mode=='floor' else 16
            place(c,piece(m,'biceps-curl',4,leg,tone=dark),lp,T(hip[k]),r,ls if mode=='floor' else ls)
        if mode=='bent': place(c,piece(m,'reverse-lunge',4,[(-10,560),(140,560),(262,560),(264,805),(-10,805)],tone=.93),(200,560),(T(hip[2])[0]-6,T(hip[2])[1]+15),4)
        rm={4:[rem],3:[rem3],2:[rem2],1:[]}[k]
        place(c,piece(m,'reverse-lunge',k,minus=rm),P,D)
        out.append(c)
    return out

MT=(214,186,240)
def mat(c,y,h=44):
    b=Image.new('RGBA',(W,H),(0,0,0,0)); d=ImageDraw.Draw(b)
    d.rectangle([0,y,W,y+h],fill=(214,186,240,255)); d.rectangle([0,y+h*.32,W,y+h*.62],fill=(186,146,219,255)); d.line([(0,y),(W,y)],fill=(150,112,190,255),width=3); d.line([(0,y+h),(W,y+h)],fill=(128,88,172,255),width=5)
    b.alpha_composite(c); return b
def bridge(m):
    out=[]; s=2.0; O=(90,FL-370)
    T=lambda p:(p[0]*s+O[0],p[1]*s+O[1])
    if m=='f':
        rm=[(163,150),(176,160),(200,150),(330,156),(330,200),(140,200),(140,186)]; tgt=(135,172); a0=(140,272)
        P={1:[(112,95),(214,95),(214,195),(190,205),(192,262),(192,302),(140,302),(118,280),(112,235),(140,225),(143,196),(112,195)],
           2:[(88,50),(200,50),(196,140),(190,180),(178,205),(176,245),(196,250),(172,291),(130,291),(108,262),(118,232),(140,195),(130,135),(88,130)],
           3:[(80,-5),(200,-5),(190,82),(160,90),(164,200),(166,235),(196,250),(172,291),(130,291),(108,262),(118,225),(115,95),(80,85)],
           4:[(80,-5),(200,-5),(190,70),(155,75),(163,200),(166,235),(196,250),(172,291),(130,291),(108,262),(118,225),(112,80),(80,75)]}
        pe=([(160,190),(224,194),(224,252),(162,252)],(186,222),(163,112))
    else:
        rm=[(150,152),(162,158),(200,152),(340,150),(340,200),(130,200),(148,186)]; tgt=(133,166); a0=(143,268)
        P={1:[(108,95),(210,95),(210,190),(188,200),(190,262),(190,300),(140,300),(118,285),(112,245),(140,225),(142,192),(108,190)],
           2:[(85,50),(196,50),(192,140),(186,180),(174,205),(172,240),(186,246),(166,293),(130,292),(112,268),(114,232),(140,195),(130,135),(85,130)],
           3:[(80,-5),(200,-5),(190,82),(158,90),(163,200),(164,240),(184,246),(166,293),(130,292),(112,268),(114,225),(112,95),(80,85)],
           4:[(80,-5),(200,-5),(190,68),(153,75),(163,200),(164,240),(184,246),(166,293),(130,292),(112,268),(114,225),(110,80),(80,72)]}
        pe=([(160,190),(222,194),(222,252),(162,252)],(186,222),(160,112))
    for k in (1,2,3,4):
        c=new()
        place(c,piece(m,'glute-bridge',4,minus=[rm],mat=True),(0,0),O,0,s)
        place(c,piece(m,'floor-press',4 if k>1 else 4,pe[0],keep=['muscle']),pe[1],T(pe[2]),-32,s*.95)
        place(c,piece(m,'floor-press',k,P[k],mat=True),a0,T(tgt),0,s)
        if k>1:
            q=[T((p[0]-a0[0]+tgt[0],p[1]-a0[1]+tgt[1])) for p in ([(198,246),(190,268),(172,284),(150,290)] if m=='f' else [(186,244),(180,266),(166,284),(146,291)])]
            vec(c,lambda d,kk:d.line([(x*kk,y*kk) for x,y in q],fill=(96,44,32) if m=='f' else (40,60,96),width=5*kk,joint='curve'))
        out.append(mat(c,FL-370+164*s,38*s*1.0))
    return out
def upper_mc(m):
    # brazo (cerca+lejos) de mountain-climber-1
    if m=='f': return dict(arm=[(404,100),(446,100),(448,285),(492,290),(492,316),(410,316),(404,180)],sh=(425,120),el=(420,205),hand=310,waist=(326,160),line=((333,128),(318,196)))
    return dict(arm=[(320,100),(371,100),(372,285),(428,288),(428,322),(330,322),(320,180)],sh=(348,125),el=(338,212),hand=316,waist=(238,170),line=((228,140),(246,200)))
def tap(m):
    U=upper_mc(m); s=2.0; O=(-90,FL-622) if m=='f' else (70,FL-632); T=lambda p:(p[0]*s+O[0],p[1]*s+O[1]); out=[]
    for st in (0,1,2):
        c=new()
        if st==0: place(c,piece(m,'mountain-climber-slow',1,mat=True),(0,0),O,0,s)
        else:
            place(c,piece(m,'mountain-climber-slow',1,mat=True),(0,0),O,0,s)
            r1,r2,sx=((-22,48,.80) if st==1 else (-30,-112,.70)); S_=T(U['sh']); e=U['el']
            t=math.radians(r1); dx,dy=(e[0]-U['sh'][0])*s,(e[1]-U['sh'][1])*s; E=(S_[0]+dx*math.cos(t)-dy*math.sin(t),S_[1]+dx*math.sin(t)+dy*math.cos(t))
            el2,fa=((272,210),box(262,150,460,260)) if m=='f' else ((285,212),box(274,150,460,260))
            up=[p for p in U['arm']]; up=[(up[0][0],up[0][1]),(up[1][0],up[1][1]),(e[0]+(18 if st==1 else 10),e[1]+(8 if st==1 else -6)),(e[0]-(22 if st==1 else 14),e[1]+(8 if st==1 else -6))] if m=='f' else [(320,100),(368,100),(e[0]+(16 if st==1 else 10),e[1]+(8 if st==1 else -6)),(e[0]-(22 if st==1 else 14),e[1]+(8 if st==1 else -6))]
            R=17.5 if m=='f' else 20; cap=[(el2[0]+R*math.cos(math.radians(g))*.8,el2[1]+R*math.sin(math.radians(g))) for g in range(90,271,15)]+[(460,150),(460,260)]
            def fore():
                place(c,piece(m,'bodyweight-squat',2,cap),el2,E,r2,.86*s,sx*s)
                if st==2:
                    rr=math.radians(r2); pts=[]
                    for g in range(85,276,10):
                        x=(R-1)*math.cos(math.radians(g))*.8*sx*s; y=(R-1)*math.sin(math.radians(g))*.86*s; pts.append((E[0]+x*math.cos(rr)-y*math.sin(rr),E[1]+x*math.sin(rr)+y*math.cos(rr)))
                    vec(c,lambda d,k:d.line([(x*k,y*k) for x,y in pts],fill=(96,44,32),width=5*k,joint='curve'))
            if st==1: fore()
            place(c,piece(m,'mountain-climber-slow',1,up),U['sh'],S_,r1,s)
            if st==2: fore()
        out.append(mat(c,O[1]+(288 if m=='f' else 294)*s,46*s*.85))
    return out
def burpee(m):
    out=[]; U=upper_mc(m)
    c=new(); place(c,piece(m,'bodyweight-squat',1),(180,727),(330,FL),0,1.12); out.append(c)
    # agachada con manos al suelo
    def crouch():
        c=new(); s=1.12; g=(180,727); X=330; T=lambda p:((p[0]-g[0])*s+X,(p[1]-g[1])*s+FL); sm=1.32
        wl=((93,425),(135,466)) if m=='f' else ((50,462),(148,480))
        w=T((92,481)) if m=='f' else T((92,490)); rot=25
        t=math.radians(rot); d=((U['sh'][0]-U['waist'][0])*sm,(U['sh'][1]-U['waist'][1])*sm); S_=(w[0]+d[0]*math.cos(t)-d[1]*math.sin(t),w[1]+d[0]*math.sin(t)+d[1]*math.cos(t))
        ya=FL-S_[1]; sa=ya/(U['hand']-U['sh'][1])
        (a,b),(p,q)=U['line']; torso=[(a,b-300),(900,-300),(900,400),(p,q+60),(p,q),(a,b)]
        e=-4; torso=[(a-e,-10),(900,-10),(900,330),(p-e,330),(p-e,q),(a-e,b)]
        place(c,piece(m,'mountain-climber-slow',1,torso,minus=[U['arm']],mat=True),U['waist'],w,rot,sm)
        place(c,piece(m,'bodyweight-squat',5,([(-10,452),(40,450),(75,447),(100,440),(140,466),(300,470),(300,800),(-10,800)] if m=='f' else [(-10,455),(35,462),(60,466),(150,476),(300,480),(300,800),(-10,800)])),g,(X,FL),0,s)
        place(c,piece(m,'mountain-climber-slow',1,U['arm'],mat=True),U['sh'],S_,0,sa,sm)
        heal(c,(S_[0]-80,S_[1]-70,S_[0]+70,S_[1]+90),14); heal(c,(w[0]-60,w[1]-85,w[0]+110,w[1]+20),34)
        return c
    out.append(crouch())
    c=new(); s=1.42 if m=='f' else 1.5; hx=(440 if m=='f' else 370); 
    mn=[box(-10,235,72,345)] if m=='m' else []
    P=(hx,U['hand']); D=(560,FL)
    place(c,piece(m,'mountain-climber-slow',1,mat=True,minus=[[(0,225),(58,244),(76,262),(60,285),(95,300),(95,340),(0,340)]] if m=='m' else []),P,D,0,s)
    if m=='m': place(c,piece(m,'reverse-lunge',2,[(30,680),(105,650),(122,668),(105,700),(125,770),(120,792),(60,770),(30,720)]),(105,678),((68-P[0])*s+D[0],(252-P[1])*s+D[1]),16,.95)
    out.append(c); out.append(crouch())
    j=jump(m,70,'thr'); c=new(); place(c,j,(450,0),(330,0)); out.append(c)
    return out

PINK=(233,80,140); PURP=(150,124,222); OR=(255,116,22); YE=(252,194,52)
def spindle(c,p,q,w,col=OR,n=3):
    """musculo fusiforme con fibras, en el estilo de las tiras"""
    L=math.hypot(q[0]-p[0],q[1]-p[1]); u=((q[0]-p[0])/L,(q[1]-p[1])/L); v=(-u[1],u[0]); dk=tuple(int(x*.72) for x in col)
    def curve(f,k): 
        r=[]
        for i in range(25):
            t=i/24; h=math.sin(math.pi*t)**.75*w/2*f; r.append(((p[0]+u[0]*L*t+v[0]*h)*k,(p[1]+u[1]*L*t+v[1]*h)*k))
        return r
    def fn(d,k):
        P=curve(1,k)+curve(-1,k)[::-1]; d.polygon(P,fill=col); 
        for i in range(n): d.line(curve(-1+2*(i+1)/(n+1),k),fill=dk,width=int(1.8*k))
        d.line(P+[P[0]],fill=(110,42,16),width=int(3*k),joint='curve')
    vec(c,fn)
def swap(regs):
    """regs: lista (poly, modo) con modo 'y' (naranja->amarillo) u 'o' (amarillo->naranja)"""
    def f(rgb,c):
        out=rgb.copy(); h,w,_=rgb.shape; r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]; sat=(r-b>95)&(r>120)
        orange=sat&(g<r*.60)&(r-b>125); yellow=sat&(g>=r*.66)&(r-b>158)
        for p,mode in regs:
            m=poly_mask((w,h),p)>.5
            if mode=='y': z=m&orange; out[z]=np.stack([r*1.0,g*.35+r*.52,b*.6+r*.12],-1)[z]
            else: z=m&yellow; out[z]=np.stack([r*1.0,g*.58,b*.45],-1)[z]
        return out.clip(0,255)
    return f
def marcher(m,arms,spread,muscles,db=False,lift=0,armrot=None):
    """figura de frente a partir de march-in-place: arms = 'down'|'mid'|'up'; spread = grados de apertura de cada pierna"""
    c=new(); s=1.05
    f=m=='f'; X2=353 if f else 400; cx=X2/2; g=(cx,872 if f else 884); T=lambda p:((p[0]-g[0])*s+550,(p[1]-g[1])*s+FL-lift)
    wd,ht=(346,895) if f else (385,903)
    mir=lambda P:[(X2-x,y) for x,y in P]
    quad=box(0,400,400,640); calf=box(0,640,400,794) if f else box(0,585,400,778)
    out_=[(0,360),(125 if f else 150,360),(118 if f else 138,520),(0,520)]
    rc=swap([(quad,'y'),(calf,'o')]) if muscles=='jack' else swap([(quad,'y'),(out_,'o'),(mir(out_),'o')])
    hip=(140,440) if f else (155,455); cr=462 if f else 470
    legL=[(0,425),(cx,425),(cx,905),(0,905)]
    for side in (0,1):
        P=legL if not side else mir(legL); h=hip if not side else (X2-hip[0],hip[1]); r=spread if not side else -spread
        place(c,piece(m,'march-in-place',1,P,recolor=rc),h,T(h),r,s)
    pc=356 if f else 374
    rmL=[(-5,-5),(112,-5),(112,372),(104,382),(-5,388)] if f else [(-5,-5),(142,-5),(142,392),(134,404),(-5,406)]
    if arms=='mid': place(c,piece(m,'march-in-place',1,box(-5,-5,400,cr),recolor=rc),g,(550,FL-lift),0,s)
    else:
        pelv=piece(m,'march-in-place',1,box(-5,pc-4,400,cr),minus=[rmL,mir(rmL)],recolor=rc); place(c,pelv,g,(550,FL-lift),0,s)
        a,b=(2,4) if arms=='down' else (4,2)
        armL=([(110,178),(110,215),(106,245),(100,290),(66,360),(66,440),(0,440),(0,330),(40,165),(90,172)] if f else [(126,176),(123,230),(122,290),(100,335),(92,385),(78,466),(0,466),(0,330),(55,176)])
        rmA=([(104,160),(104,215),(103,262),(103,290),(66,362),(66,445),(-5,445),(-5,160)] if f else [(118,160),(120,235),(121,300),(128,345),(136,380),(136,392),(100,470),(-5,470),(-5,160)])
        mn=[rmA] if armrot is not None else []; mn2=[mir(rmA)] if armrot is not None else []
        LH=[(-5,-5),(cx+1,-5),(cx+1,pc),(66 if f else 78,pc),(66 if f else 78,470),(-5,470)]
        place(c,piece(m,'march-in-place',a,LH,minus=mn),g,(550,FL-lift),0,s)
        place(c,piece(m,'march-in-place',b,mir(LH),minus=mn2),g,(550,FL-lift),0,s)
        if armrot is not None:
            pv=(96,206) if f else (106,218); pt=(88,188,74,252) if f else (86,196,72,268)
            for side in (0,1):
                P=armL if not side else mir(armL); h=pv if not side else (X2-pv[0],pv[1]); r=armrot if not side else -armrot
                place(c,piece(m,'march-in-place',a if not side else b,P),h,T(h),r,s)
                H=T(h); t=math.radians(r); q=[]
                for (x,y) in ((pt[0],pt[1]),(pt[2],pt[3])):
                    x=x if not side else X2-x; dx,dy=(x-h[0])*s,(y-h[1])*s; q.append((H[0]+dx*math.cos(t)-dy*math.sin(t),H[1]+dx*math.sin(t)+dy*math.cos(t)))
                spindle(c,q[0],q[1],32 if f else 38)
                0 if armrot==0 else heal(c,(H[0]-55,H[1]-(6 if armrot>120 else 30),H[0]+55,H[1]+75),14 if armrot>120 else 20)
    if muscles=='curl':
        bi=((90,222),(70,304)) if f else ((92,215),(66,306))
        if arms!='down': bi=((95,222),(76,300)) if f else ((99,222),(78,300))
        for side in (0,1):
            p,q=[T((x if not side else X2-x,y)) for x,y in bi]; spindle(c,p,q,27 if f else 32)
        fist={'down':(38,404,1) if f else (46,434,1),'mid':(86,352,1) if f else (110,366,1),'up':(124,262,1) if f else (144,266,1)}[arms]
        srcs={'down':(2,4),'mid':(1,1),'up':(4,2)}[arms]
        for side in (0,1):
            fx=fist[0] if not side else X2-fist[0]; fy=fist[1]; dumbbell(c,T((fx,fy)),0,84,42,PINK)
            R=30 if f else 34; place(c,piece(m,'march-in-place',srcs[side],[(fx-R,fy-R-4),(fx+R,fy-R-4),(fx+R,fy+R),(fx-R,fy+R)],keep=['skin']),g,(550,FL-lift),0,s)
        # mini banda sobre las rodillas
        ky=572 if f else 560; ends=[]
        for side in (0,1):
            ox=(98 if f else 100); x=ox if not side else X2-ox; h=hip if not side else (X2-hip[0],hip[1]); r=math.radians(spread if not side else -spread); H=T(h)
            dx,dy=(x-h[0])*s,(ky-h[1])*s; ends.append((H[0]+dx*math.cos(r)-dy*math.sin(r),H[1]+dx*math.sin(r)+dy*math.cos(r)))
        (x0,y0),(x1,y1)=ends
        vec(c,lambda d,k:(d.rounded_rectangle([(x0-4)*k,(y0-9)*k,(x1+4)*k,(y1+9)*k],radius=7*k,fill=(236,92,146),outline=(110,26,60),width=3*k),d.line([(x0+4)*k,(y0-3)*k,(x1-4)*k,(y1-3)*k],fill=(250,152,190),width=3*k)))
    return c
def jack(m): return [marcher(m,'down',-3,'jack',armrot=0),marcher(m,'down',6,'jack',lift=26,armrot=78),marcher(m,'down',13,'jack',armrot=146),marcher(m,'down',6,'jack',lift=26,armrot=78)]
def walk(m): return [marcher(m,'down',0,'curl'),marcher(m,'mid',10,'curl'),marcher(m,'up',10,'curl')]
def clasp(c,m,src,k,hand,g,to,rot,s,ang=90,col=PURP,flip=False,sx=None,L=96):
    sx=sx or s; x=(hand[0]-g[0])*sx*(-1 if flip else 1); C=(to[0]+x,to[1]+(hand[1]-g[1])*s); dumbbell(c,C,ang,L,46,col)
    R=26; place(c,piece(m,src,k,[(hand[0]-R,hand[1]-R),(hand[0]+R,hand[1]-R),(hand[0]+R,hand[1]+R),(hand[0]-R,hand[1]+R)],keep=['skin']),g,to,rot,s,sx,flip)
def twist(m):
    out=[]
    if m=='f':
        cy={1:349,3:437,4:492}; mid={1:(287,349),3:(244,437),4:(206,492)}; gx,gy=355,768; gm=(200,349); gs=1.07; hem=352; ll=(277,331); lh=334; lsx,ls=.93,1.02; hand=(277,184); ob=((238,268),(230,322))
    else:
        cy={1:366,3:457,4:500}; mid={1:(358,381),3:(313,473),4:(277,507)}; gx,gy=400,782; gm=(236,396); gs=.976; hem=402; ll=(378,358); lh=364; lsx,ls=.93,1.02; hand=(318,188); ob=((266,262),(264,345))
    for k,tw in ((1,0),(3,0),(4,0),(4,1)):
        c=new(); T=lambda p:(p[0]-gx+620,p[1]-gy+FL)
        if m=='m': place(c,piece(m,'biceps-curl',4,box(-10,408,900,446)),(147,425),T(mid[k]),0,.908)   # pretina bajo la polera
        place(c,piece(m,'reverse-lunge',k,box(-10,cy[k],900,1200)),(gx,gy),(620,FL))
        if not tw:
            if m=='f':
                place(c,piece(m,'biceps-curl',4,box(-10,345,900,386)),(200,384),T(mid[k]),0,.9); a=T(mid[k])
                place(c,piece(m,'goblet-squat',1,[(-10,-10),(900,-10),(900,330),(243,328),(150,314),(-10,314)]),(198,320),(a[0]-1,a[1]-20),0,gs)
            else:
                place(c,piece(m,'goblet-squat',1,[(-10,-10),(900,-10),(900,402),(240,401),(180,386),(120,375),(-10,372)]),gm,T(mid[k]),0,gs)
        else:
            to=T(mid[k]) ; place(c,piece(m,'lateral-lunge',1,box(-10,-10,900,lh)),ll,to,0,ls,lsx)
            A=2*(277 if m=='f' else 318)
            for sd in (0,1):
                p,q=[(to[0]+((x if not sd else A-x)-ll[0])*lsx,to[1]+(y-ll[1])*ls) for x,y in ob]; spindle(c,p,q,20 if m=='f' else 28)
            clasp(c,m,'lateral-lunge',1,hand,ll,to,0,ls,90,PURP,sx=lsx)
        out.append(c)
    return out+[out[2].copy(),out[1].copy()]   # vuelve por el mismo camino (ciclo de 6)
def chop(m):
    out=[]; f=m=='f'; s=1.1; g=(262,750) if f else (265,760); X=560; D=(X,FL)
    TT=lambda p:(X-(p[0]-g[0])*s,FL+(p[1]-g[1])*s)       # espejo
    # 1 abajo: piernas lateral-lunge-4 en espejo + tronco low-impact-skater-2
    c=new(); us=.95*s
    if f: legp=[(-10,440),(190,428),(238,428),(330,446),(420,446),(530,440),(530,760),(-10,760)]; w=(288,437); u=(278,424); uh=428; hands=(78,412)
    else: legp=[(-10,462),(225,452),(262,470),(385,470),(530,462),(530,770),(-10,770)]; w=(322,472); u=(300,436); uh=446; hands=(82,424)
    place(c,piece(m,'lateral-lunge',4,legp),g,D,0,s,s,True)
    Uto=TT(w); H=(Uto[0]+(hands[0]-u[0])*us,Uto[1]+(hands[1]-u[1])*us)
    place(c,piece(m,'low-impact-skater',2,[(-10,-10),(540,-10),(540,uh),(205,uh),(205,470),(-10,470)] if f else [(-10,-10),(540,-10),(540,uh),(225,uh),(205,470),(-10,470)],minus=[]),u,Uto,0,us)
    ang=6; dumbbell(c,(H[0],H[1]),ang,118,50,PINK)
    hp=[[(5,370),(75,370),(75,430),(5,430)],[(90,375),(150,375),(150,432),(90,432)]] if f else [[(10,380),(78,380),(78,440),(10,440)],[(92,385),(160,385),(160,450),(92,450)]]
    for p in hp: place(c,piece(m,'low-impact-skater',2,p,keep=['skin']),u,Uto,0,us)
    out.append(c)
    # 2 y 3: subiendo con las manos juntas
    for k,hand in ((3,(271,250) if f else (325,265)),(1,(277,184) if f else (318,188))):
        c=new(); place(c,piece(m,'lateral-lunge',k),g,D,0,s,s,True); clasp(c,m,'lateral-lunge',k,hand,g,D,0,s,75 if k==3 else 60,PINK,True); out.append(c)
    # 4 arriba
    c=new(); sb=.86*s
    lw=(277,333) if f else (316,360); cutl=334 if f else 361; sw=(113,484) if f else (122,472); cs=487 if f else 474; hand=(238,52) if f else (262,58)
    place(c,piece(m,'lateral-lunge',1,box(-10,cutl,900,900)),g,D,0,s,s,True); to=TT(lw)
    place(c,piece(m,'standing-side-bend',3,box(-10,-10,900,cs)),sw,to,0,sb)
    C=(to[0]+(hand[0]-sw[0])*sb,to[1]+(hand[1]-sw[1])*sb); dumbbell(c,C,25,128,52,PINK)
    hx=[(188,20),(300,20),(300,95),(188,95)] if f else [(205,20),(318,20),(318,98),(205,98)]
    place(c,piece(m,'standing-side-bend',3,hx,keep=['skin']),sw,to,0,sb); out.append(c)
    return out

def finish(c):
    """quita restos sueltos y cierra con contorno los bordes que quedaron cortados"""
    a=np.asarray(c).copy(); on=a[...,3]>110; lab,n=nd.label(on)
    if n>1:
        sz=nd.sum(on,lab,range(1,n+1)); bad=np.isin(lab,[i+1 for i in range(n) if sz[i]<700]); a[nd.binary_dilation(bad,iterations=3)&~np.isin(lab,[i+1 for i in range(n) if sz[i]>=700]),3]=0; on&=~bad
    full=nd.binary_fill_holes(on); edge=full&~nd.binary_erosion(full,iterations=3); dark=nd.binary_dilation(on&(a[...,:3].max(2)<135),iterations=4)
    z=edge&~dark; lab,n=nd.label(z,np.ones((3,3)))
    if n: sz=nd.sum(z,lab,range(1,n+1)); z=np.isin(lab,[i+1 for i in range(n) if sz[i]>30])
    k=nd.gaussian_filter(z.astype(float),.8)[...,None].clip(0,1); a[...,:3]=(a[...,:3]*(1-k)+np.array([88,40,30])*k).round()
    return Image.fromarray(a,'RGBA')
ON_MAT={'bridge-press','plank-shoulder-tap'}
MOVES={'db-rdl':rdl,'lunge-curl':lunge_curl,'bridge-press':bridge,'rdl-row':rdl_row,'band-squat-row':bsr,'step-up':step_up,'db-swing':swing,'burpee':burpee,
 'band-walk-curl':walk,'lunge-twist':twist,'plank-shoulder-tap':tap,'jumping-jack':jack,'squat-jump':squat_jump,'woodchop':chop}
_mat=mat
def mat(c,y,h=44):   # la figura se termina antes de poner el mat debajo
    c=finish(c); m=np.asarray(c)[...,3]>128; r=_mat(c,y,h); r.info['mask']=m; return r
def build(mid,model):
    """{'frames': [RGB], 'masks': [bool]} con lienzo y suelo comunes, listo para build_anim.save / arrows.compute"""
    fr=MOVES[mid](model); on=mid in ON_MAT; masks=[]; ims=[]
    for c in fr:
        if not on: c=finish(c); m=np.asarray(c)[...,3]>128
        else: m=c.info['mask']
        b=Image.new('RGB',c.size,(255,255,255))
        if not on: ImageDraw.Draw(b).line([(0,FL-1),(W,FL-1)],fill=(196,196,208),width=3)
        b.paste(c,(0,0),c); ims.append(b); masks.append(m)
    u=np.any(masks,0); ys,xs=np.where(u); x0,x1=max(0,xs.min()-18),min(W,xs.max()+19); y0=max(0,ys.min()-18)
    y1=min(H,(max(np.where((np.asarray(i)<250).any(2).any(1))[0].max() for i in ims) if on else FL)+14); s=min(1,640/(x1-x0),880/(y1-y0)); sz=(round((x1-x0)*s),round((y1-y0)*s))
    return {'frames':[i.crop((x0,y0,x1,y1)).resize(sz,Image.LANCZOS) for i in ims],
            'masks':[np.asarray(Image.fromarray(m[y0:y1,x0:x1]).resize(sz,Image.NEAREST)) for m in masks]}
