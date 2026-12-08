import { GEN, SEED, SPAWN, cell, contact } from './world.ts';
import type { Position } from './world.ts';
export type State={version:1;generation:number;seed:number;pos:Position;yaw:number;bell:boolean;time:number;trial:{defeated:boolean;relic:boolean}};
type DesktopStore={read:()=>Promise<string|null>;write:(text:string)=>Promise<boolean>};
const KEY='sovereign-earth.save.v1';
function desktop(){return (window as Window&{sovereignSave?:DesktopStore}).sovereignSave;}
export function initial():State{
 return {version:1,generation:GEN,seed:SEED,pos:{...SPAWN,y:contact(SPAWN.x,SPAWN.z)},yaw:0,bell:false,time:0,trial:{defeated:false,relic:false}};
}
export function decode(raw:string|null):State|null{
 if(!raw||raw.length>4096)return null;
 try{
  const s=JSON.parse(raw);
  if(s?.version!==1||s.generation!==GEN||s.seed!==SEED||!s.pos||
     !cell(s.pos.x,s.pos.z)||!Number.isFinite(s.pos.y)||Math.abs(s.pos.y)>2500||
     !Number.isFinite(s.yaw)||Math.abs(s.yaw)>Math.PI*3||typeof s.bell!=='boolean'||
     !Number.isFinite(s.time)||s.time<0||s.time>1e9)return null;
  const trial=s.trial===undefined?{defeated:false,relic:false}:s.trial;
  if(!trial||typeof trial.defeated!=='boolean'||typeof trial.relic!=='boolean'||(trial.relic&&!trial.defeated)||(trial.defeated&&!s.bell))return null;
  return {version:1,generation:GEN,seed:SEED,pos:{x:s.pos.x,y:s.pos.y,z:s.pos.z},yaw:s.yaw,bell:s.bell,time:s.time,trial:{defeated:trial.defeated,relic:trial.relic}};
 }catch{return null;}
}
export async function load(){
 try{
  const bridge=desktop();
  return decode(bridge?await bridge.read():localStorage.getItem(KEY))??initial();
 }catch{return initial();}
}
export async function save(s:State){
 try{
  const raw=JSON.stringify(s);const bridge=desktop();
  if(bridge)return await bridge.write(raw);
  localStorage.setItem(KEY,raw);return true;
 }catch{return false;}
}
