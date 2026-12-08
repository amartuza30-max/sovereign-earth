const test=require('node:test'),assert=require('node:assert/strict'),g=require('../desktop/guard.cjs');
test('desktop protocol rejects external origins and path escapes',()=>{
 assert.equal(g.resource('sovereign://game/'),'index.html');
 assert.equal(g.resource('sovereign://game/assets/main.js'),'assets/main.js');
 for(const s of ['https://game/index.html','sovereign://else/a','sovereign://game/a/%2e%2e%2fwin','sovereign://game/assets/%5csecret','sovereign://me@game/a'])assert.equal(g.resource(s),null);
});
test('desktop refuses save payloads outside bounds or wrong version',()=>{
 const s={version:1,generation:1,seed:781273,pos:{x:48280.32,z:24140.16,y:90},yaw:0,bell:true,time:3};
 assert.ok(g.validateSave(JSON.stringify(s)));
 assert.equal(g.validateSave(JSON.stringify({...s,pos:{x:48280.321,z:1,y:90}})),false);
 assert.equal(g.validateSave(JSON.stringify({...s,version:2})),false);
 assert.equal(g.validateSave('x'.repeat(4100)),false);
});
