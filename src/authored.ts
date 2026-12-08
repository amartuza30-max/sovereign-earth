import * as pc from 'playcanvas';
import { BELL } from './art.ts';
import { SPAWN, contact } from './world.ts';
import type { Position } from './world.ts';

const sets=[
 {key:'march-gate',name:'The Flood Gate',x:BELL.x,z:BELL.z,distance:17,rise:4.0,look:4.05,spin:0,sink:.24},
 {key:'basalt-ribs',name:'Basalt Ribs',x:SPAWN.x+14,z:SPAWN.z+29,distance:15,rise:3.2,look:3.8,spin:32,sink:1.15},
 {key:'silver-willow',name:'Silver Willow',x:SPAWN.x-11,z:SPAWN.z+20,distance:11,rise:2.3,look:3.15,spin:28,sink:.24},
 {key:'armored-traveler',name:'Bell-keeper Armor',x:SPAWN.x+2.8,z:SPAWN.z+11.5,distance:4.1,rise:.80,look:1.0,spin:-28,sink:.04}
] as const;
export const galleryLabels=sets.map(p=>p.name);
type ContainerLike={instantiateRenderEntity:(options:{castShadows:boolean;receiveShadows:boolean})=>pc.Entity};
export async function loadAuthored(app:pc.Application,parent:pc.Entity,status:(msg:string)=>void){
 const loaded:(pc.Entity|null)[]=await Promise.all(sets.map(spec=>new Promise<pc.Entity|null>(resolve=>{
   const href=new URL('assets/'+spec.key+'.glb',document.baseURI).href;
   app.assets.loadFromUrl(href,'container',(error,asset)=>{
    if(error||!asset?.resource){console.warn('Original asset unavailable:',spec.key,error);resolve(null);return;}
    const resource=asset.resource as ContainerLike;
    const entity=resource.instantiateRenderEntity({castShadows:true,receiveShadows:true});
    entity.name=spec.name;
    entity.setLocalEulerAngles(0,spec.spin,0);
    parent.addChild(entity);resolve(entity);
   });
 })));
 const amount=loaded.filter(Boolean).length;
 status(amount===sets.length?'Setting up the Marches…':'Some original models could not load; using the existing world geometry.');
 return {
  amount,
  hasGate:!!loaded[0],
  reposition(frame:Position){
   sets.forEach((spec,i)=>{
    let y=contact(spec.x,spec.z)-spec.sink;
    if(i===0)y=Math.min(y,contact(spec.x-3.52,spec.z),contact(spec.x+3.52,spec.z))-.12;
    loaded[i]?.setPosition(spec.x-frame.x,y,spec.z-frame.z);
   });
  },
  inspect(index:number,frame:Position,time:number){
   const spec=sets[index],entity=loaded[index];
   if(!spec||!entity)return null;
   const pos=entity.getPosition(),theta=.47+Math.sin(time*.39)*.25;
   const x=spec.x-frame.x+Math.sin(theta)*spec.distance,z=spec.z-frame.z-Math.cos(theta)*spec.distance;
   const ground=contact(x+frame.x,z+frame.z);
   return {position:new pc.Vec3(x,Math.max(ground+1.7,pos.y+spec.look+spec.rise),z),look:new pc.Vec3(pos.x,pos.y+spec.look,pos.z)};
  }
 };
}
