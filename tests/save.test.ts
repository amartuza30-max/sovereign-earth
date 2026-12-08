import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, decode } from '../src/save.ts';
test('shared schema round-trips exact position, time and discovered state',()=>{
 const s={...initial(),pos:{x:48054.901582,y:452.25,z:23931.15009},yaw:-1.25,time:120,bell:true};
 assert.deepEqual(decode(JSON.stringify(s)),s);
 assert.equal(decode(JSON.stringify({...s,generation:4})),null);
 assert.equal(decode(JSON.stringify({...s,pos:{x:-5,y:0,z:1}})),null);
 assert.equal(decode('{invalid'),null);
});
