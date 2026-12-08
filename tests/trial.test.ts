import test from 'node:test';
import assert from 'node:assert/strict';
import {combat,ARENA,battle,begin,queue,advance,claim} from '../src/trial.ts';
import {decode,initial} from '../src/save.ts';

test('the Custodian wakes only near the trial and after the warning bell',()=>{
 const f=battle();assert.equal(begin(f,ARENA.x,ARENA.z-4,false,false),false);
 assert.equal(begin(f,ARENA.x+45,ARENA.z,true,false),false);
 assert.equal(begin(f,ARENA.x,ARENA.z-4,true,true),false);
 assert.equal(begin(f,ARENA.x,ARENA.z-4,true,false),true);
 assert.equal(f.state,'active');
});

test('a windup is not an instant hit and one swing cannot hit twice',()=>{
 const f=battle();begin(f,ARENA.x,ARENA.z+4.9,true,false);
 assert.ok(queue(f,'light'));
 advance(f,.18,{dx:0,dz:0,yaw:0,guard:false});
 assert.equal(f.boss.hp,combat.boss.hp);
 advance(f,.27,{dx:0,dz:0,yaw:0,guard:false});
 assert.equal(f.boss.hp,combat.boss.hp-combat.playerAttacks.light.damage);
});

test('invulnerability and guard affect real incoming hits and spending stamina',()=>{
 const play=(action:'none'|'dodge'|'guard')=>{
  const f=battle();begin(f,ARENA.x,ARENA.z+4.7,true,false);
  f.boss.mode='windup';f.boss.attack='sweep';f.boss.t=.71;f.boss.yaw=Math.PI;f.boss.hit=false;
  if(action==='dodge')queue(f,'dodge');
  advance(f,.16,{dx:0,dz:0,yaw:0,guard:action==='guard'});
  return f.player;
 };
 const v=play('none'),d=play('dodge'),g=play('guard');
 assert.equal(v.hp,72);assert.equal(d.hp,100);
 assert.ok(d.stamina<100);assert.ok(g.hp>v.hp&&g.hp<100&&g.stamina<100);
});

test('victory requires actually landing hits; reward can be collected once',()=>{
 const f=battle();begin(f,ARENA.x,ARENA.z+5.5,true,false);
 let phase2=false;
 for(let j=0;j<850&&f.state==='active';j++){
  const yaw=Math.atan2(f.boss.x-f.player.x,f.boss.z-f.player.z);
  if(f.boss.hp<=combat.boss.hp*combat.boss.phase2At)phase2=true;
  const d=Math.hypot(f.boss.x-f.player.x,f.boss.z-f.player.z);
  if(f.boss.mode==='recover'&&f.boss.t<.46&&d<2.76)queue(f,'light');
  advance(f,.04,{dx:d>2.05?Math.sin(yaw)*2:0,dz:d>2.05?Math.cos(yaw)*2:0,yaw,guard:f.boss.mode==='windup'||f.boss.mode==='active'});
 }
 assert.equal(f.state,'won');assert.equal(phase2,true);
 assert.equal(claim(f,ARENA.x+70,ARENA.z),false);
 assert.equal(claim(f,ARENA.x,ARENA.z+7.1),true);
 assert.equal(claim(f,ARENA.x,ARENA.z+7.1),false);
});

test('losing a fight and leaving it are distinct and it can be replayed',()=>{
 const f=battle();begin(f,ARENA.x,ARENA.z+4.7,true,false);
 f.player.hp=4;
 f.boss.mode='windup';f.boss.attack='sweep';f.boss.t=.765;f.boss.yaw=Math.PI;f.boss.hit=false;
 advance(f,.1,{dx:0,dz:0,yaw:0,guard:false});
 assert.equal(f.state,'lost');assert.ok(begin(f,ARENA.x,ARENA.z-5,true,false));
 f.player.x=ARENA.x+20;advance(f,.1,{dx:0,dz:0,yaw:0,guard:false});assert.equal(f.state,'idle');
});

test('old saves remain readable; a claimed key cannot exist with no victory',()=>{
 const old=JSON.stringify({...initial(),trial:undefined});
 assert.deepEqual(decode(old)?.trial,{defeated:false,relic:false});
 const s={...initial(),bell:true,trial:{defeated:true,relic:true}};
 assert.deepEqual(decode(JSON.stringify(s))?.trial,s.trial);
 assert.equal(decode(JSON.stringify({...s,trial:{defeated:false,relic:true}})),null);
});
