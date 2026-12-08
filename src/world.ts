import cfg from '../config/world.json' with {type:'json'};
import combatCfg from '../config/combat.json' with {type:'json'};
export const SIZE_MM={x:BigInt(cfg.widthMillimetres),z:BigInt(cfg.heightMillimetres)} as const;
export const EXTENT={x:cfg.widthMillimetres/1000,z:cfg.heightMillimetres/1000} as const;
export const CHUNK=cfg.chunkMetres;
export const CELLS={x:Math.ceil(EXTENT.x/CHUNK),z:Math.ceil(EXTENT.z/CHUNK)} as const;
export const SEED=cfg.seed, GEN=cfg.generationVersion, RES=32;
export const SPAWN={...cfg.spawn};
export type Position=Readonly<{x:number;y:number;z:number}>;
export type Cell=Readonly<{x:number;z:number;id:string}>;
export const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
export const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
export function bounds(x:number,z:number){
 if(!Number.isInteger(x)||!Number.isInteger(z)||x<0||z<0||x>=CELLS.x||z>=CELLS.z)return null;
 return {x0:x*CHUNK,z0:z*CHUNK,x1:Math.min((x+1)*CHUNK,EXTENT.x),z1:Math.min((z+1)*CHUNK,EXTENT.z)};
}
export function cell(x:number,z:number):[number,number]|null{
 if(!Number.isFinite(x)||!Number.isFinite(z)||x<0||z<0||x>EXTENT.x||z>EXTENT.z)return null;
 return [Math.min(CELLS.x-1,Math.floor(x/CHUNK)),Math.min(CELLS.z-1,Math.floor(z/CHUNK))];
}
export function origin(p:Position):Position{
 return {x:Math.floor(p.x/CHUNK)*CHUNK,y:0,z:Math.floor(p.z/CHUNK)*CHUNK};
}
export function local(p:Position,o:Position):Position{return{x:p.x-o.x,y:p.y-o.y,z:p.z-o.z};}
export function global(p:Position,o:Position):Position{return{x:p.x+o.x,y:p.y+o.y,z:p.z+o.z};}
export function mapPoint(x:number,z:number){return{u:x/EXTENT.x,v:1-z/EXTENT.z};}
export function fromMap(u:number,v:number){return{x:u*EXTENT.x,z:(1-v)*EXTENT.z};}
export function hash(i:number){i=Math.imul(i^(i>>>16),0x7feb352d);i=Math.imul(i^(i>>>15),0x846ca68b);return(i^(i>>>16))>>>0;}
export function seeded(x:number,z:number,k:number){return hash(k^Math.imul(x,73856093)^Math.imul(z,19349663))/4294967295;}
const smooth=(v:number)=>v*v*(3-2*v);
export function noise(x:number,z:number,k:number){
 const a=Math.floor(x),b=Math.floor(z),u=smooth(x-a),v=smooth(z-b);
 return mix(mix(seeded(a,b,k),seeded(a+1,b,k),u),mix(seeded(a,b+1,k),seeded(a+1,b+1,k),u),v);
}
const ridge=(v:number)=>1-Math.abs(v*2-1);
export function riverX(z:number){return 24115+263*Math.sin((z-12000)/1980)+47*Math.sin((z-12000)/324);}
export function waterLevel(z:number){return 21+z*.0043;}
export function height(x:number,z:number,seed=SEED){
 const d=Math.abs(x-riverX(z)), slope=1-Math.exp(-((d/405)**1.45));
 const plate=noise(x/7800,z/6100,seed)*.65+.35*noise(x/3200,z/4100,seed^28709);
 const ridgeBelt=145+plate*515;
 const crests=ridge(noise(x/530,z/755,seed^18013))**3;
 const hill=(120+ridgeBelt*.54)*crests+(noise(x/350,z/263,seed^12345)-.29)*72;
 const rough=(noise(x/70,z/83,seed^888)-.5)*11+(noise(x/22,z/26,seed^292)-.5)*2.4;
 const riverCut=4.05*Math.exp(-((d/13.5)**2));
 const terraces=11*(1-Math.exp(-((d/65)**2)));
 const base=waterLevel(z)+terraces+Math.max(-7,hill)*slope+rough*(.10+.90*slope)-riverCut;
 // Explicit hand-formed arena terrace on top of the original seeded landform.
 const r=Math.hypot(x-combatCfg.trial.x,z-combatCfg.trial.z),edge=smooth(clamp((r-12)/13,0,1));
 return mix(119.2+(z-combatCfg.trial.z)*.015,base,edge);
}
function normal(x:number,z:number,k:number):[number,number,number]{
 const ax=(height(x-2,z,k)-height(x+2,z,k))/4,az=(height(x,z-2,k)-height(x,z+2,k))/4;
 const n=Math.hypot(ax,1,az);return [ax/n,1/n,az/n];
}
export function buildPatch(cx:number,cz:number,key=SEED){
 const b=bounds(cx,cz);if(!b)throw new RangeError('Invalid terrain patch');
 const n=(RES+1)**2,positions=new Float32Array(n*3),nrm=new Float32Array(n*3),color=new Uint8Array(n*4),uv=new Float32Array(n*2),indices=new Uint16Array(6*RES*RES);
 let ii=0;
 for(let j=0;j<=RES;j++)for(let i=0;i<=RES;i++){
  const dx=i===RES?b.x1-b.x0:(b.x1-b.x0)*i/RES,dz=j===RES?b.z1-b.z0:(b.z1-b.z0)*j/RES;
  const x=i===RES?b.x1:b.x0+dx,z=j===RES?b.z1:b.z0+dz,y=height(x,z,key),no=normal(x,z,key);
  const a=j*(RES+1)+i;positions.set([dx,y,dz],a*3);nrm.set(no,a*3);uv.set([x/14,z/14],a*2);
  const moss=noise(x/50,z/50,key^1181)*.68+noise(x/8,z/8,key^9212)*.32;
  const bank=Math.exp(-Math.pow(Math.abs(x-riverX(z))/29,2));
  const stone=clamp((.91-no[1])*2.75,0,1)*.85+clamp((y-260)/390,0,.14);
  color.set([Math.round(mix(mix(89,148,moss),145,stone)+bank*24),
  Math.round(mix(mix(97,143,moss),137,stone)+bank*12),Math.round(mix(mix(58,85,moss),124,stone)+bank*6),255],a*4);
  if(i<RES&&j<RES){const c=a+RES+1;indices.set([a,c,a+1,a+1,c,c+1],ii);ii+=6;}
 }
 return {...b,positions,normal:nrm,color,uv,indices};
}
export function contact(x:number,z:number,key=SEED){
 const pos=cell(x,z);if(!pos)throw new RangeError('Outside sovereign boundary');
 const b=bounds(...pos)!;
 const stepX=(b.x1-b.x0)/RES,stepZ=(b.z1-b.z0)/RES;
 const u=(x-b.x0)/stepX,v=(z-b.z0)/stepZ;
 const i=Math.min(RES-1,Math.floor(u)),j=Math.min(RES-1,Math.floor(v));
 const a=u-i,c=v-j;
 const y=(m:number,n:number)=>height(m===RES?b.x1:b.x0+m*stepX,n===RES?b.z1:b.z0+n*stepZ,key);
 return a+c<=1?y(i,j)*(1-a-c)+y(i+1,j)*a+y(i,j+1)*c:y(i+1,j)*(1-c)+y(i,j+1)*(1-a)+y(i+1,j+1)*(a+c-1);
}
export function resident(x:number,z:number,r:number):Cell[]{
 const pos=cell(x,z);if(!pos)return [];
 const [a,b]=pos,items:Cell[]=[];
 r=clamp(Math.floor(r),0,5);
 for(let j=b-r;j<=b+r;j++)for(let i=a-r;i<=a+r;i++)if(bounds(i,j))items.push({x:i,z:j,id:i+':'+j});
 return items.sort((l,q)=>(l.x-a)**2+(l.z-b)**2-((q.x-a)**2+(q.z-b)**2)||l.z-q.z||l.x-q.x);
}
