"""Build the jointed traveler skin from this project's own original armor master."""
import bpy, hashlib, json, math, struct, sys
from pathlib import Path
from mathutils import Vector

root=Path(__file__).resolve().parents[1]
out=Path(sys.argv[sys.argv.index('--')+1]).resolve() if '--' in sys.argv else root/'public/assets'
armor=out/'armored-traveler.glb'
manifest=out/'art-manifest.json'
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(armor))
src=[o for o in bpy.context.scene.objects if o.type=='MESH']
bpy.ops.object.select_all(action="DESELECT")
steel=next((m for m in bpy.data.materials if 'Blackened forged' in m.name),None)
def part(name,verts,faces,mat):
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
 uv=mesh.uv_layers.new()
 for poly in mesh.polygons:
  for i in poly.loop_indices:
   p=mesh.vertices[mesh.loops[i].vertex_index].co;uv.data[i].uv=(p.y/.3,p.z/.6)
 o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o)
 if mat:o.data.materials.append(mat)
 return o
# Original broad, asymmetrical ceremonial blade, geometry only.
verts=[]
for z,w,shift in [(.08,.001,.023),(.22,.052,.016),(.47,.046,.008),(.79,.037,0),(.84,.055,0)]:
 for x,y in [(-w,0),(0,.012),(w,0),(0,-.012)]: verts.append((-.389+x+shift,.112+y,z))
faces=[(0,3,2,1)]
for k in range(4):
 for j in range(4):
  t=k*4+j;n=k*4+(j+1)%4;faces.append((t,n,n+4,t+4))
faces.append((16,17,18,19))
weapon=part('Ceremonial blade',verts,faces,steel)
def block(name,x,y,z,sx,sy,sz,mat):
 v=[(x+a*sx*.5,y+b*sy*.5,z+c*sz*.5) for a,b,c in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
 return part(name,v,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],mat)
guard=block('Cross guard',-.389,.111,.848,.20,.037,.046,steel)
hilt=block('Riveted sword grip',-.389,.112,.932,.043,.038,.169,steel)
data=bpy.data.armatures.new('Traveler skeleton')
rig=bpy.data.objects.new('Traveler rig',data);bpy.context.collection.objects.link(rig);bpy.context.view_layer.objects.active=rig;rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
def bone(name,head,tail,parent=None):
 b=data.edit_bones.new(name);b.head=head;b.tail=tail
 if parent:b.parent=data.edit_bones[parent]
bone('Pelvis',(0,0,.95),(0,0,1.10))
bone('Thorax',(0,0,1.10),(0,0,1.46),'Pelvis')
bone('Head',(0,0,1.48),(0,0,1.78),'Thorax')
for s,label in [(-1,'L'),(1,'R')]:
 bone('UpperArm_'+label,(s*.258,.01,1.45),(s*.335,.02,1.185),'Thorax')
 bone('Forearm_'+label,(s*.335,.02,1.185),(s*.382,.065,.958),'UpperArm_'+label)
 bone('Thigh_'+label,(s*.122,0,1.01),(s*.117,.01,.54),'Pelvis')
 bone('Shin_'+label,(s*.117,.01,.54),(s*.117,.015,.145),'Thigh_'+label)
bpy.ops.object.mode_set(mode='OBJECT')
def smooth(x,a,b):
 x=min(1,max(0,(x-a)/(b-a)));return x*x*(3-2*x)
for o in [*src,weapon,guard,hilt]:
 world=o.matrix_world.copy();o.parent=rig;o.matrix_world=world
 groups={b.name:o.vertex_groups.new(name=b.name) for b in data.bones}
 for v in o.data.vertices:
  x,y,z=world@v.co;ls='L' if x<0 else 'R'
  if o in [weapon,guard,hilt]: weights=[('Forearm_L',1)]
  elif z>1.51 and abs(x)<.21:
   a=smooth(z,1.51,1.64);weights=[('Head',a),('Thorax',1-a)]
  elif abs(x)>.255 and z>.82:
   a=smooth(z,1.13,1.25);weights=[('UpperArm_'+ls,a),('Forearm_'+ls,1-a)]
  elif z<.96:
   a=smooth(z,.49,.62);p=smooth(z,.865,.96)
   weights=[('Thigh_'+ls,a*(1-p)),('Shin_'+ls,(1-a)*(1-p)),('Pelvis',p)]
  else:
   a=smooth(z,1.05,1.28);weights=[('Thorax',a),('Pelvis',1-a)]
  for g,value in weights:
   if value>.000001:groups[g].add([v.index],value,'REPLACE')
 m=o.modifiers.new('Original skin','ARMATURE');m.object=rig
path=out/'traveler-rig.glb'
bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_animations=False,export_yup=True,export_extras=False)
raw=path.read_bytes();length=struct.unpack_from('<I',raw,12)[0];tree=json.loads(raw[20:20+length])
assert len(tree['skins'])>=1
triangles=sum(tree['accessors'][p['indices']]['count']//3 for m in tree['meshes'] for p in m['primitives'])
m=json.loads(manifest.read_text());m['assets']=[a for a in m['assets'] if a['id']!='traveler-rig']
m['assets'].append({'id':'traveler-rig','file':path.name,'seed':781273,'triangles':triangles,'bytes':len(raw),'sha256':hashlib.sha256(raw).hexdigest(),'generator':'generators/rig_traveler.py','generatorSha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest()})
manifest.write_text(json.dumps(m,indent=2)+'\n')
print('Rigged GLB:',len(tree['skins']),'skins,',len(tree['skins'][0]['joints']),'joints,',triangles,'triangles')
