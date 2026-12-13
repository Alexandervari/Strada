"""STRADA / Segnali. Six families of die-formed reflective road signs.
Run with Blender 5.2 in background, using factory defaults and one thread.
Builds editable sheet metal, mounting clamps and posts, then exports local
meshes for use by the browser's synchronous road worker. No camera or render.
"""
from pathlib import Path
import bpy, json, math
from math import sin, cos, pi, tau, radians
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.name='Segnali / Passo Sera'
sc.unit_settings.system='METRIC'
sc.unit_settings.length_unit='MILLIMETERS'
swatches=[
 ('00 · Retroreflective foil',(0.89,0.88,0.77),0,.365),
 ('01 · Folded zinc alloy',(0.245,0.271,0.301),.67,.312),
 ('02 · Silver hem',(0.51,0.521,0.531),.78,.212),
 ('03 · Back stamp',(0.13,0.149,0.171),.57,.428),
 ('04 · Clamps',(0.08,0.089,0.099),.85,.275),
 ('05 · Fastener caps',(0.322,0.352,0.382),.79,.215),
 ('06 · Gasket',(0.009,0.012,0.013),.1,.57)]
materials=[]
for name,rgb,m,r in swatches:
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*rgb,1)
    mat.metallic=m
    mat.roughness=r
    materials.append(mat)
def create(name,vs,faces,indices,soft=()):
    me=bpy.data.meshes.new(name)
    me.from_pydata(vs,[],faces)
    if me.validate(): raise ValueError(name)
    for m in materials:me.materials.append(m)
    for i,face in enumerate(me.polygons):
        face.material_index=indices if type(indices)==int else indices[i]
        face.use_smooth=i in soft
    o=bpy.data.objects.new(name,me)
    collection.objects.link(o)
    o.location.x=slot
    me.update()
    return o
def box(name,x,y,z,w,d,h,kind):
    vs=[(x+i*w/2,y+j*d/2,z+k*h/2) for k in (-1,1) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    return create(name,vs,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],kind)
def cylinder(name,x,y,z,r,h,kind,n=10,head=False):
    vs=[]
    for j in [-1,1]:
        for i in range(n):
            angle=tau*i/n
            a=r*cos(angle);b=r*sin(angle)
            vs.append((x+a,y+j*h/2,z-b) if head else (x+a,y+b,z+j*h/2))
    fs=[(i,(i+1)%n,n+(i+1)%n,i+n) for i in range(n)]
    fs.extend([tuple(reversed(range(n))),tuple(range(n,n*2))])
    return create(name,vs,fs,kind,range(n) if n>=8 else ())
def rounded(poly,r,n=4):
    # Poly is CCW in the XZ plane. Offset neighbouring edges to find each
    # centre, then sweep the arc around it. The aluminium follows the foil.
    out=[]
    for i,point in enumerate(poly):
        a,b,c=map(Vector,(poly[i-1],point,poly[(i+1)%len(poly)]))
        u=(a-b).normalized();v=(c-b).normalized()
        ctr=b+(u+v).normalized()*r/sin(u.angle(v)/2)
        start=math.atan2(u.x,-u.y)
        end=math.atan2(-v.x,v.y)
        diff=(end-start)%tau
        for j in range(n+1):
            t=start+diff*j/n
            out.append((ctr.x+r*cos(t),ctr.y+r*sin(t)))
    return out
def outline(shape,w,h,offset):
    x=w/2-offset
    y=h/2-offset
    if shape=='round':
        return [(x*cos(tau*i/40),y*sin(tau*i/40)) for i in range(40)]
    if shape=='triangle':
        return rounded([(-x,-y),(x,-y),(0,y)],.051-offset*.56,6)
    return rounded([(-x,-y),(x,-y),(x,y),(-x,y)],.037-offset*.59,3)
def panel(shape,w,h):
    front=outline(shape,w,h,.006)
    sheet=create('Foil / sealed face',[(x,0,z) for x,z in front],[tuple(range(len(front)))],0)
    uv=sheet.data.uv_layers.new(name='Screenprint')
    for loop in sheet.data.loops:
        x,_,z=sheet.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv=(x/w+.5,z/h+.5)
    vs=[];fs=[];mi=[]
    n=len(front)
    for ring,(offset,depth,m) in enumerate([(.006,0,0),(.002,.0008,2),(0,.0031,2),(0,.018,1),(.004,.022,2),(.012,.022,1),(.015,.018,3),(.015,.006,3)]):
        vs.extend((x,depth,z) for x,z in outline(shape,w,h,offset))
        if ring:
            for i in range(n):
                j=(i+1)%n
                k=(ring-1)*n
                fs.append((k+i,k+n+i,k+n+j,k+j))
                mi.append(m)
    fs.append(tuple(reversed(range(7*n,8*n))));mi.append(3)
    create('Alloy / pressed hem and backpan',vs,fs,mi)
def mount(w,z,xs):
    for x in xs:
        box('Clamp / saddle',x,.029,z,min(w*.48,.744),.039,.042,1)
        box('Clamp / channel',x,.056,z,.12,.021,.061,4)
        box('Clamp / band',x,.141,z,.117,.013,.043,5)
        for side in (-1,1):
            cylinder('Clamp / threaded pin',x+.047*side,.107,z,.008,.113,2,6,True)
def export(name,w,h):
    # Groups are packetized by material and normal. Store tenths of a mm,
    # including exact control for the two cut ends of the telescoping posts.
    xyz=[];idx=[];keys={}
    for o in collection.objects:
        me=o.data
        me.calc_loop_triangles()
        for f in me.loop_triangles:
            for v_id in f.vertices:
                v=me.vertices[v_id].co
                key=tuple(round(q*10000) for q in (v.x,v.z,v.y))+(f.material_index,)
                if key not in keys:
                    keys[key]=len(keys)
                    xyz.extend(key)
                idx.append(keys[key])
    assert len(xyz)==len(keys)*4
    data[name]=dict(w=w,h=h,v=xyz,i=idx)
    print(name,len(keys),'positions',len(idx)//3,'triangles')
data={}
for slot,name,w,h,shape in [
    (-5,'chevron',.654,.802,'rect'),
    (-3.75,'warning',1.064,.928,'triangle'),
    (-2.60,'speed',.628,.628,'round'),
    (-1.64,'distance',.641,.252,'rect'),
    (-.44,'tunnel',.829,.967,'rect'),
    (1.69,'direction',2.815,.864,'rect')]:
    collection=bpy.data.collections.new('Lamina / '+name)
    sc.collection.children.link(collection)
    panel(shape,w,h)
    mounts=[-.88,.88] if w>2 else [0]
    for q in ([0] if name=='distance' else [-.223,.134] if name=='warning' else [-.228,.228]):
        mount(w,h*q,mounts)
    export(name,w,h)
slot=4.2
collection=bpy.data.collections.new('Sostegno / single galvanized post')
sc.collection.children.link(collection)
cylinder('Post / telescoping tube',0,.1,-.5,.034,1,1,12)
cylinder('Post / gasket',0,.1,-.008,.036,.016,6)
cylinder('Post / cap',0,.1,.001,.036,.005,2)
export('post',.068,1)
slot=4.62
collection=bpy.data.collections.new('Sostegno / foot')
sc.collection.children.link(collection)
cylinder('Foot / skirt',0,.1,.043,.058,.158,3)
cylinder('Foot / ring',0,.1,.131,.061,.018,2)
cylinder('Foot / collar',0,.1,.154,.041,.028,4)
cylinder('Foot / through-pin',0,.1,.067,.011,.141,5,6,True)
export('base',.121,.168)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art/Segnali.blend'),compress=True)
(ROOT/'src/sign-kits.js').write_text('// Generated from art/Segnali.blend by art/segni.py. Local integer units = 0.1 mm.\nexport const kits='+json.dumps(data,separators=(',',':'))+'\n',encoding='utf8')
