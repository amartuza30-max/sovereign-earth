"""Sovereign Earth: original Phase 1 GLB factory. Blender 4.3.2, no input assets."""
import bpy, bmesh, hashlib, json, math, os, random, struct, sys
from pathlib import Path
from mathutils import Vector
from math import sin, cos, pi

ROOT = Path(__file__).resolve().parents[1]
args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
OUT = Path(args[0]).resolve() if args else ROOT / "public/assets"
OUT.mkdir(parents=True, exist_ok=True)
SEED = 781273

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    bpy.context.scene.unit_settings.scale_length = 1.0

def pixel_height(x, y, pattern):
    a = 2*pi*x
    b = 2*pi*y
    grit = sin(23*a+17*b)*cos(19*b-5*a)*.13 + sin(11*a+4*sin(3*b))*sin(14*b-2*cos(a))*.23
    spall = sin(3*a+7*b+1.6*sin(4*a))*cos(2*b+a)
    if pattern == 'cloth': return grit + .32*cos(31*a)*cos(31*b)
    if pattern == 'bark': return grit*.42 + .62*sin(7*a+2*sin(b))*cos(b)
    if pattern == 'metal': return grit*.32 + .30*cos(23*a+sin(2*b)) + .25*spall
    return grit + spall*.56

def textures(name, rgb, pattern):
    def limit(v): return min(1., max(0., v))
    n = 128
    color, normals = [], []
    for j in range(n):
        for i in range(n):
            x,y=i/n,j/n
            h=pixel_height(x,y,pattern)
            fleck=(.5+.5*sin(41*pi*x+53*pi*y+.7*sin(20*pi*y)))**11
            p = min(1.16,.88+.24*h+.12*fleck)
            color.extend([limit(v*p+.015*h) for v in rgb]+[1])
            dx=(pixel_height(x-1/n,y,pattern)-pixel_height(x+1/n,y,pattern))*.52
            dy=(pixel_height(x,y-1/n,pattern)-pixel_height(x,y+1/n,pattern))*.52
            norm=Vector((dx,dy,1)).normalized()
            normals.extend([(v+1)*.5 for v in norm]+[1])
    out=[]
    for tag,pixels in [('base',color),('normal',normals)]:
        image=bpy.data.images.new(name+'-'+tag,width=n,height=n,alpha=False)
        image.colorspace_settings.name='Non-Color' if tag=='normal' else 'sRGB'
        image.pixels.foreach_set(pixels)
        image.pack()
        out.append(image)
    return out

def material(name,rgb,rough,metal=0,pattern='stone',maps=True,emission=0):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*rgb,1)
    m.use_nodes=True
    nodes=m.node_tree.nodes; p=nodes.get('Principled BSDF');links=m.node_tree.links
    p.inputs['Base Color'].default_value=(*rgb,1)
    p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    if maps:
        base,normal=textures(name,rgb,pattern)
        a=nodes.new('ShaderNodeTexImage');a.image=base
        b=nodes.new('ShaderNodeTexImage');b.image=normal
        n=nodes.new('ShaderNodeNormalMap');n.inputs['Strength'].default_value=.72
        links.new(a.outputs['Color'],p.inputs['Base Color'])
        links.new(b.outputs['Color'],n.inputs['Color']);links.new(n.outputs['Normal'],p.inputs['Normal'])
    if emission:
        p.inputs['Emission Color'].default_value=(*rgb,1);p.inputs['Emission Strength'].default_value=emission
    return m

def uv(mesh, scale):
    layer=mesh.uv_layers.new(name='Atlas')
    for poly in mesh.polygons:
        a=max(range(3),key=lambda k:abs(poly.normal[k]))
        b,c=[k for k in range(3) if k!=a]
        for li in poly.loop_indices:
            v=mesh.vertices[mesh.loops[li].vertex_index].co
            layer.data[li].uv=(v[b]/scale,v[c]/scale)

def mesh(name, vertices, faces, mat, bevel=0, smooth=False, uv_scale=1.8):
    data=bpy.data.meshes.new(name);data.from_pydata(vertices,[],faces);data.update()
    bm=bmesh.new();bm.from_mesh(data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(data);bm.free();data.update()
    uv(data,uv_scale)
    obj=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(obj);obj.data.materials.append(mat)
    if smooth:
        for p in data.polygons:p.use_smooth=True
    if bevel:
        b=obj.modifiers.new('Tool-cut bevel','BEVEL');b.width=bevel;b.segments=2
        b.limit_method='ANGLE';b.harden_normals=True
        n=obj.modifiers.new('Weighted normals','WEIGHTED_NORMAL');n.keep_sharp=True;n.weight=38
    return obj

def stone(name,x,y,z,sx,sy,sz,mat,rng,bevel=.045):
    verts=[]
    for u,v,w in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]:
        verts.append((x+sx*(u*.5+rng.uniform(-.039,.039)),y+sy*(v*.5+rng.uniform(-.039,.039)),z+sz*(w*.5+rng.uniform(-.039,.039))))
    return mesh(name,verts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat,bevel)

def between(name,start,end,radii,mat,sides=9,bend=0):
    start,end=Vector(start),Vector(end)
    d=end-start;n=d.normalized()
    a=n.cross(Vector((0,0,1)) if abs(n.z)<.95 else Vector((0,1,0))).normalized()
    b=n.cross(a).normalized()
    vertices=[]
    for i,r in enumerate(radii):
        t=i/(len(radii)-1)
        p=start+d*t+a*(sin(pi*t)*bend)
        for j in range(sides):
            turn=j*2*pi/sides+i*.08
            vertices.append(tuple(p+(a*cos(turn)+b*sin(turn))*r*(1+.09*sin(j*3.1+i))))
    faces=[tuple(reversed(range(sides)))]
    for i in range(len(radii)-1):
        for j in range(sides):
            u=i*sides+j;v=i*sides+(j+1)%sides
            faces.append((u,v,v+sides,u+sides))
    faces.append(tuple(range((len(radii)-1)*sides,len(radii)*sides)))
    return mesh(name,vertices,faces,mat,smooth=True,uv_scale=.65)

def wedge(name,a,b,r0,r1,z,y,depth,mat,rng):
    def p(t,r,side):
        return (cos(t)*r,side*depth+rng.uniform(-.026,.026)+y,z+sin(t)*r)
    verts=[p(a,r0,-1),p(b,r0,-1),p(b,r1,-1),p(a,r1,-1),p(a,r0,1),p(b,r0,1),p(b,r1,1),p(a,r1,1)]
    return mesh(name,verts,[(0,1,2,3),(4,7,6,5),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],mat,.032)

def gate(rng):
    slate=[material('Marl '+str(i),c,.84,pattern='stone') for i,c in enumerate([(.45,.40,.31),(.33,.36,.31),(.49,.45,.36)])]
    plinth=material('Wet foundation',(.25,.29,.245),.62)
    iron=material('Patinated bell bronze',(.47,.28,.10),.39,.72,'metal')
    amber=material('Lantern enamel',(.9,.39,.075),.32,.16,'metal',False,.7)
    for side in [-1,1]:
        x=side*3.52
        for j in range(15):
            taper=1-j*.016
            stone('Dressed pier',x,0,.19+(j+.5)*.41,1.62*taper,1.70*taper,.40,slate[j%3],rng)
            if j%3==0:
                stone('Raised facade band',x,-.87,.22+(j+.5)*.41,1.42*taper,.27,.19,slate[2],rng,.021)
        for h,w,d in [(0.19,2.50,2.46),(.48,2.11,2.03),(.76,1.85,1.82),(6.43,1.52,1.46)]:
            stone('Bearing course',x,0,h,w,d,.24,plinth if h<.8 else slate[2],rng,.045)
        for level in range(9):
            wid=1.48-level*.124
            stone('Tower finial tier',x,.09,6.52+level*.23,wid,wid,.23,slate[level%3],rng,.049)
        between('Finial spire',(x,.09,8.4),(x+.064,.09,9.15),[.37,.28,.12,.027],slate[1],5)
        stone('Lantern socket',x,-.93,2.47,.36,.38,.13,iron,rng,.018)
        between('Lantern enamel',(x,-1.14,2.43),(x,-1.14,2.73),[.07,.13,.11,.07],amber,6)
    for layer,(r0,r1,depth,offset) in enumerate([(2.73,3.72,.76,0),(2.60,2.87,.092,-.80),(3.55,3.86,.15,-.69)]):
        for j in range(25 if layer==0 else 21):
            n=25 if layer==0 else 21
            a=pi*j/n+.008;b=pi*(j+1)/n-.008
            wedge('Cut wedge %d-%02d'%(layer,j),a,b,r0,r1+rng.uniform(-.029,.039),5.01,offset,depth,slate[(j+layer)%len(slate)],rng)
    for j in range(5):
        stone('Bell suspension',0,0,7.54+j*.15,3.6-j*.24,.38,.13,iron,rng,.024)
    between('Bell bronze body',(0,0,6.41),(0,0,7.55),[.71,.68,.51,.43,.37,.31,.30],iron,28)
    between('Bell rim',(0,0,6.38),(0,0,6.52),[.76,.73,.72],iron,28)
    between('Bell clapper',(0,-.014,6.21),(0,-.014,6.86),[.10,.17,.08,.035],iron,12)
    for j in range(11):
        x=(-1 if j%2 else 1)*rng.uniform(3.8,4.8);y=rng.uniform(-1.8,1.7)
        stone('Weathered base spall',x,y,.14,rng.uniform(.24,.72),rng.uniform(.23,.75),rng.uniform(.16,.33),plinth,rng,.043)

def rib(name,x,y,r,h,mat,rng,n=7):
    levels=12
    verts=[];angles=[j*2*pi/n+rng.uniform(-.11,.11) for j in range(n)]
    ring0=[r*rng.uniform(.77,1.21) for _ in angles]
    for k in range(levels):
        t=k/(levels-1)
        for j,a in enumerate(angles):
            p=ring0[j]*(1-.21*t)*rng.uniform(.94,1.06)+sin(k*.88+j*1.6)*r*.027
            zz=h*t+rng.uniform(-.055,.055)*min(1,h)
            if k==levels-1:zz+=r*sin(j*1.31)*.36
            verts.append((x+cos(a)*p+.30*t*t,y+sin(a)*p-.14*t,zz))
    fs=[tuple(reversed(range(n)))]
    for k in range(levels-1):
        for j in range(n):
            a=k*n+j;b=k*n+(j+1)%n
            if rng.random()<.38: fs.extend([(a,b,a+n),(b,b+n,a+n)])
            else: fs.append((a,b,b+n,a+n))
    fs.append(tuple(range((levels-1)*n,levels*n)))
    return mesh(name,verts,fs,mat,r*.014)

def basalt(rng):
    mats=[material('Basalt '+str(i),c,.78-i*.09) for i,c in enumerate([(.28,.30,.305),(.31,.335,.34),(.37,.342,.31)])]
    for n,(x,y,r,h) in enumerate([(-2.1,0,.95,7.1),(-.6,.1,.89,8.6),(1.05,.19,.89,6.8),(2.55,.09,.75,4.9),(-2.65,1.5,.62,5.4),(-1.12,1.55,.81,7.12),(.63,1.49,.77,5.65),(1.91,1.3,.61,4.85),(-1.8,-1.3,.72,5.2),(-.2,-1.28,.71,6.7),(1.43,-1.12,.66,3.86)]):
        rib('Jointed accretion %02d'%n,x,y,r,h,mats[n%3],rng)
    for j in range(31):
        a=j*2.40; r=rng.uniform(2.0,4.6)
        rib('Basalt talus',r*cos(a),r*.53*sin(a),rng.uniform(.12,.5),rng.uniform(.21,.91),mats[j%3],rng,6)

def willow(rng):
    bark=material('Willow ridged bark',(.30,.257,.16),.84,pattern='bark')
    leaves=[material('Leaf '+str(k),col,.64, maps=False) for k,col in enumerate([(.22,.36,.19),(.34,.44,.22),(.47,.51,.27)])]
    between('Willow trunk',(0,0,-.18),(.55,-.23,4.7),[.52,.41,.31,.24,.13,.058],bark,12,.26)
    for i in range(9):
        a=i*2*pi/9
        between('Silt-exposed root',(.91*cos(a),.83*sin(a),.02),(.03*cos(a),.01,1.08),[.04,.12,.22],bark,7,.09)
    for j in range(12):
        a=j*2.3999;h=2.03+j*.19;r=1.8+sin(j*1.18)*.38
        start=(.25,-.12,h)
        tip=(r*cos(a)+.55,r*sin(a)-.23,h+1.73)
        between('Willow live limb',start,tip,[.16,.105,.052,.019],bark,8,-.21)
        for s in range(5):
            ang=a+(s-2)*.22
            t=.29+s*.14
            p=tuple(start[k]+t*(tip[k]-start[k]) for k in range(3))
            dest=(p[0]+cos(ang)*rng.uniform(.52,1.36),p[1]+sin(ang)*rng.uniform(.64,1.08),p[2]-rng.uniform(.52,1.1))
            between('Willow downshoot',p,dest,[.045,.024,.014,.006],bark,6,.08)
            verts=[];faces=[]
            for step in range(22):
                f=step/22
                x,y,z=[p[k]+f*(dest[k]-p[k]) for k in range(3)]
                angle=ang+(1 if step%2 else -1)*rng.uniform(.35,1.4)
                length=rng.uniform(.17,.27);w=length*.24
                a0=len(verts);u=(cos(angle),sin(angle));v=(-sin(angle),cos(angle))
                mid=(x+length*u[0]*.56,y+length*u[1]*.56,z-.047)
                verts.extend([(x,y,z),(mid[0]+w*v[0],mid[1]+w*v[1],mid[2]),(mid[0],mid[1],mid[2]+.026),(mid[0]-w*v[0],mid[1]-w*v[1],mid[2]),(x+length*u[0],y+length*u[1],z-.11)])
                faces.extend([(a0,a0+1,a0+2),(a0,a0+2,a0+3),(a0+1,a0+4,a0+2),(a0+2,a0+4,a0+3)])
            mesh('Original narrow willow leaves',verts,faces,leaves[(j+s)%3],smooth=True,uv_scale=.36)

def oval(name, center, size, mat, levels=10, sides=16):
    x,y,z=center;a,b,c=size
    vertices=[(x,y,z-c)]
    for i in range(1,levels):
        p=-pi/2+i*pi/levels
        for j in range(sides):
            a0=j*2*pi/sides
            vertices.append((x+a*cos(p)*cos(a0),y+b*cos(p)*sin(a0),z+c*sin(p)))
    vertices.append((x,y,z+c))
    faces=[(0,1+j,1+(j+1)%sides) for j in range(sides)]
    for i in range(levels-2):
        for j in range(sides):
            a0=1+i*sides+j;b0=1+i*sides+(j+1)%sides
            faces.append((a0,b0,b0+sides,a0+sides))
    faces.extend([(len(vertices)-1,1+(levels-2)*sides+j,1+(levels-2)*sides+(j+1)%sides) for j in range(sides)])
    return mesh(name,vertices,faces,mat,smooth=True,uv_scale=.38)

def armor(rng):
    steel=material('Blackened forged steel',(.31,.34,.36),.42,.71,'metal')
    bronze=material('Bell-keeper clasp',(.55,.34,.13),.38,.62,'metal')
    cloth=material('Pine dyed gambeson',(.16,.30,.235),.86,pattern='cloth')
    leather=material('Waxed leather',(.30,.205,.136),.76,pattern='cloth')
    shade=material('Helmet interior',(.039,.045,.044),.87,maps=False)
    oval('Gambeson lower body',(0,0,1.05),(.23,.137,.25),cloth)
    oval('Hardened breastplate',(0,.05,1.29),(.247,.137,.225),steel)
    for j in range(5):
        for s in [-1,1]:
            between('Riveted tasset %s-%s'%(s,j),(s*.122,.065,1.14-j*.045),(s*.182,.105,1.12-j*.054),[.057,.058,.037],steel,7)
    between('Waist belt',(0,0,1.014),(0,0,1.068),[.232,.235,.224],leather,16)
    stone('Belt clasp',0,.203,1.04,.095,.043,.071,bronze,rng,.012)
    for side in [-1,1]:
        x=side*.117
        between('Quilted breech',(x,0,.48),(side*.121,0,1.08),[.078,.10,.11,.126],cloth,13)
        oval('Knee cup',(x,.087,.51),(.091,.067,.089),steel)
        between('Greave',(x,.012,.115),(x,.037,.502),[.070,.079,.077,.084],steel,12)
        oval('Shod boot',(x,.055,.097),(.079,.156,.081),leather)
        oval('Riveted shoulder',(side*.267,.014,1.425),(.132,.132,.112),steel)
        for j in range(3):
            oval('Shoulder lames',(side*(.279+j*.019),.012,1.407-j*.039),(.103,.115,.040),steel)
        between('Arming sleeve',(side*.298,.013,1.40),(side*.339,.025,1.15),[.083,.080,.070],cloth,12)
        between('Vambrace',(side*.34,.025,1.18),(side*.38,.068,.96),[.078,.074,.061],steel,12)
        oval('Leather hand',(side*.387,.076,.917),(.061,.054,.083),leather)
        for j in range(4):oval('Gauntlet knuckle',(side*.397,(j-1.5)*.021+.09,.896),(.036,.016,.033),steel,5,8)
        for j in range(3):oval('Pauldron rivet',(side*(.23+j*.033),.132,1.426),(.018,.012,.018),bronze,5,8)
    oval('Visored steel helmet',(0,0,1.661),(.135,.127,.159),steel)
    stone('Dark visor aperture',0,.117,1.68,.178,.034,.025,shade,rng,.006)
    stone('Gilt visor brow',0,.132,1.709,.204,.030,.021,bronze,rng,.008)
    between('Nasal visor ridge',(0,.141,1.59),(0,.158,1.685),[.020,.027,.016],steel,8)
    between('Bell token strap',(.15,.145,1.43),(-.14,.169,1.12),[.015,.014,.013],leather,8)
    oval('Forged bell token',(-.142,.188,1.122),(.049,.025,.056),bronze,8,14)

def merge_material_groups():
    # Batch by surface for the browser; apply geometry modifiers before joining.
    bpy.ops.object.select_all(action='SELECT')
    if bpy.context.selected_objects:
        bpy.context.view_layer.objects.active=bpy.context.selected_objects[0]
        bpy.ops.object.convert(target='MESH')
    groups={}
    for o in bpy.context.scene.objects:
        if o.type=='MESH': groups.setdefault(o.data.materials[0].name,[]).append(o)
    for name,items in sorted(groups.items()):
        bpy.ops.object.select_all(action='DESELECT')
        for o in items:o.select_set(True)
        bpy.context.view_layer.objects.active=items[0]
        if len(items)>1:bpy.ops.object.join()
        bpy.context.view_layer.objects.active.name=name

def metadata(fp):
    raw=fp.read_bytes()
    assert raw[:4]==b'glTF'
    length=struct.unpack_from('<I',raw,12)[0]
    model=json.loads(raw[20:20+length])
    triangles=sum(model['accessors'][p['indices']]['count']//3 for m in model['meshes'] for p in m['primitives'])
    return {'triangles':triangles,'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest()}
manifest={'generatorVersion':1,'generator':'generators/march_assets.py','generatorSha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),'blender':bpy.app.version_string,'seed':SEED,'assets':[]}
for idx,(key,fn) in enumerate([('march-gate',gate),('basalt-ribs',basalt),('silver-willow',willow),('armored-traveler',armor)]):
    reset();fn(random.Random(SEED+idx*97));merge_material_groups();f=OUT/(key+'.glb')
    bpy.ops.export_scene.gltf(filepath=str(f),export_format='GLB',export_animations=False,export_extras=False,export_materials='EXPORT',export_yup=True)
    manifest['assets'].append({'id':key,'file':f.name,'seed':SEED+idx*97,**metadata(f)})
(OUT/'art-manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print(json.dumps(manifest))
