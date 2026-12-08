import test from 'node:test';
import assert from 'node:assert/strict';
import * as w from '../src/world.ts';
test('exact integer world area and 1:1 unit',()=>{
 assert.equal(w.SIZE_MM.x*w.SIZE_MM.z,450n*1609344n**2n);
 assert.equal(w.EXTENT.x,48280.32); assert.equal(w.EXTENT.z,24140.16);
 assert.equal(w.CELLS.x,189); assert.equal(w.CELLS.z,95);
});
test('extent consumes real partial border chunks without overflow',()=>{
 const b=w.bounds(188,94);
 assert.ok(b);
 assert.equal(b.x1,w.EXTENT.x);assert.equal(b.z1,w.EXTENT.z);
 assert.ok(Math.abs(b.x1-b.x0-152.32)<1e-8);
 assert.ok(Math.abs(b.z1-b.z0-76.16)<1e-8);
 assert.deepEqual(w.cell(w.EXTENT.x,w.EXTENT.z),[188,94]);
 assert.equal(w.bounds(189,94),null);
 assert.equal(w.cell(-.1,0),null);
});
test('origin rebases preserve global coordinate and map round trips',()=>{
 const p={x:47991.123456789,y:482.234,z:23999.987654321};
 const a=w.origin(p), local=w.local(p,a);
 assert.ok(Math.abs(local.x)<256&&Math.abs(local.z)<256);
 assert.deepEqual(w.global(local,a),p);
 const m=w.mapPoint(p.x,p.z),r=w.fromMap(m.u,m.v);
 assert.ok(Math.abs(r.x-p.x)<1e-9&&Math.abs(r.z-p.z)<1e-9);
});
test('terrain is deterministic and neighbouring chunks share heights and normals',()=>{
 for(const [x,z] of [[0,0],[94,47],[187,94]]){
   const a=w.buildPatch(x,z,17),b=w.buildPatch(x+1,z,17);
   assert.deepEqual(a,w.buildPatch(x,z,17));
   for(let row=0;row<=w.RES;row++){
     const i=(row*(w.RES+1)+w.RES)*3,j=row*(w.RES+1)*3;
     assert.equal(a.positions[i+1],b.positions[j+1]);
     assert.deepEqual(a.normal.slice(i,i+3),b.normal.slice(j,j+3));
   }
   assert.ok([...a.indices].every(n=>n<a.positions.length/3));
 }
});
test('terrain contact uses exactly the matching mesh triangle',()=>{
 const p=w.buildPatch(188,94,17);
 for(const [x,z] of [[0,0],[w.EXTENT.x,w.EXTENT.z],[48000.119,24099.18]]){
  assert.ok(Number.isFinite(w.contact(x,z,17)));
 }
 const [x,y,z]=p.positions.slice(3,6);
 assert.ok(Math.abs(w.contact(p.x0+x,p.z0+z,17)-y)<1e-4);
});
test('resident queue is bounded, stable near corners and never requests an invalid chunk',()=>{
 const a=w.resident(w.SPAWN.x,w.SPAWN.z,2);
 assert.equal(a.length,25);assert.equal(new Set(a.map(k=>k.id)).size,25);
 const a0=w.resident(0,0,2);assert.equal(a0.length,9);assert.equal(a0[0].id,'0:0');
 assert.ok(a0.every(c=>w.bounds(c.x,c.z)));
});
