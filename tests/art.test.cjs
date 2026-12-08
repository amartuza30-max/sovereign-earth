const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const root=path.join(__dirname,'../public/assets');
const glb=(buffer)=>{
 assert.equal(buffer.toString('ascii',0,4),'glTF');
 assert.equal(buffer.readUInt32LE(4),2);assert.equal(buffer.readUInt32LE(8),buffer.length);
 assert.equal(buffer.toString('ascii',16,20),'JSON');
 return JSON.parse(buffer.toString('utf8',20,20+buffer.readUInt32LE(12)).trim());
};
test('authored masters match SHA-256 provenance and contain validated mesh attributes',()=>{
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'art-manifest.json'),'utf8'));
 assert.equal(manifest.generatorVersion,1);
 assert.deepEqual(manifest.assets.map(x=>x.id),['march-gate','basalt-ribs','silver-willow','armored-traveler','traveler-rig']);
 for(const a of manifest.assets){
  const bytes=fs.readFileSync(path.join(root,a.file));
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),a.sha256);
  const scene=glb(bytes);
  assert.ok(scene.meshes.length>0&&scene.nodes.length>0);
  assert.equal(scene.buffers.length,1);assert.equal(scene.buffers[0].uri,undefined);
  assert.ok(scene.images?.every(i=>i.uri===undefined&&i.bufferView>=0));
  let faceCount=0;for(const m of scene.meshes)for(const p of m.primitives){
   assert.ok(Number.isInteger(p.attributes.POSITION)&&Number.isInteger(p.attributes.NORMAL)&&Number.isInteger(p.attributes.TEXCOORD_0));
   faceCount+=scene.accessors[p.indices].count/3;
  }
  assert.equal(faceCount,a.triangles);
  assert.ok(faceCount>100&&faceCount<=47000);
  if(a.id==='traveler-rig'){
   assert.equal(scene.skins.length,1);
   assert.ok(scene.skins[0].joints.length>=11);
   assert.ok(scene.meshes.some(m=>m.primitives.some(p=>Number.isInteger(p.attributes.WEIGHTS_0)&&Number.isInteger(p.attributes.JOINTS_0))));
  }
  assert.ok(bytes.length<5e6);
 }
});
