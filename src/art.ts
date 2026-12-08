import * as pc from 'playcanvas';
import { clamp, mix, seeded, contact, SPAWN, SEED } from './world.ts';
type P=[number,number,number];
const rgb=(r:number,g:number,b:number)=>new pc.Color(r,g,b);
export function finish(name:string,col:P,opt:{metal?:number;gloss?:number;emit?:P;vertex?:boolean;opacity?:number;double?:boolean}={}){
 const m=new pc.StandardMaterial();m.name=name;m.diffuse=rgb(...col);
 m.useMetalness=true;m.metalness=opt.metal??0;m.gloss=opt.gloss??.38;
 m.diffuseVertexColor=opt.vertex??false;
 if(opt.emit){m.emissive=rgb(...opt.emit);m.emissiveIntensity=1.44;}
 if(opt.opacity!==undefined){m.opacity=opt.opacity;m.blendType=pc.BLEND_NORMAL;m.depthWrite=false;}
 if(opt.double){m.cull=pc.CULLFACE_NONE;m.twoSidedLighting=true;}
 m.update();return m;
}
export function stoneMaterial(device:pc.GraphicsDevice){
 const out=finish('Sovereign Earth / original heath grit',[1,1,1],{vertex:true});
 const width=128;const diffuse=new pc.Texture(device,{name:'Seeded stone grain',width,height:width,format:pc.PIXELFORMAT_SRGBA8,mipmaps:true});
 const rough=new pc.Texture(device,{name:'Seeded stone roughness',width,height:width,format:pc.PIXELFORMAT_RGBA8,mipmaps:true});
 const normal=new pc.Texture(device,{name:'Seeded stone relief normals',width,height:width,format:pc.PIXELFORMAT_RGBA8,mipmaps:true});
 const bend=(a:number,b:number)=>{
  const x=(a%width+width)%width*Math.PI/64,z=(b%width+width)%width*Math.PI/64;
  return .42*Math.sin(x*11+Math.sin(3*z))*Math.sin(z*13+Math.cos(x*2))
    +.31*Math.sin(21*x+19*z)*Math.cos(17*z-13*x)+.16*Math.cos(x*37-z*29);
 };
 const d=diffuse.lock() as Uint8Array,r=rough.lock() as Uint8Array,n=normal.lock() as Uint8Array;
 for(let y=0;y<width;y++)for(let x=0;x<width;x++){
   const i=(y*width+x)*4,v=bend(x,y);
   d.set([Math.round(207+v*36),Math.round(208+v*36),Math.round(190+v*38),255],i);
   const k=Math.round(211+v*23);r.set([k,k,k,255],i);
   const dx=(bend(x-1,y)-bend(x+1,y))*.56,dy=(bend(x,y-1)-bend(x,y+1))*.56,len=Math.hypot(dx,dy,1);
   n.set([Math.round(128+127*dx/len),Math.round(128+127*dy/len),Math.round(128+127/len),255],i);
 }
 diffuse.unlock();rough.unlock();normal.unlock();
 for(const t of [diffuse,rough,normal]){t.addressU=t.addressV=pc.ADDRESS_REPEAT;t.anisotropy=Math.min(8,device.maxAnisotropy||1);}
 out.diffuseMap=diffuse;out.glossMap=rough;out.glossMapChannel='r';out.glossInvert=true;
 out.normalMap=normal;out.bumpiness=.24;out.update();return out;
}
export function model(app:pc.Application,parent:pc.Entity,name:string,p:ArrayLike<number>,indices:ArrayLike<number>,material:pc.Material,
 options:{n?:ArrayLike<number>;uv?:ArrayLike<number>;rgba?:Uint8Array;tangent?:boolean;cast?:boolean}={}){
 const m=new pc.Mesh(app.graphicsDevice),v=Float32Array.from(p),f=Uint16Array.from(indices);
 const normals=options.n?Float32Array.from(options.n):pc.calculateNormals(v,f);
 m.setPositions(v);m.setNormals(normals);m.setIndices(f);
 if(options.uv){const u=Float32Array.from(options.uv);m.setUvs(0,u);if(options.tangent)m.setVertexStream(pc.SEMANTIC_TANGENT,pc.calculateTangents(v,normals,u,f),4);}
 if(options.rgba)m.setColors32(options.rgba);
 m.update(pc.PRIMITIVE_TRIANGLES);
 const e=new pc.Entity(name);e.addComponent('render',{meshInstances:[new pc.MeshInstance(m,material)],castShadows:options.cast??false,receiveShadows:true});parent.addChild(e);return {e,m};
}
export class Batch {
 pos:number[]=[];indices:number[]=[];uv:number[]=[];color:number[]=[];
 quad(vertices:[P,P,P,P],c:P){
  const i=this.pos.length/3;
  vertices.forEach((p,k)=>{this.pos.push(...p);this.uv.push(k===1||k===2?1:0,k>=2?1:0);this.color.push(...c,255);});
  this.indices.push(i,i+1,i+2,i,i+2,i+3);
 }
 box(x:number,y:number,z:number,w:number,h:number,d:number,c:P,s=0){
  const p=(u:number,v:number,k:number):P=>[x+u*Math.cos(s)+k*Math.sin(s),y+v,z+k*Math.cos(s)-u*Math.sin(s)];
  const a=w/2,b=h/2,l=d/2;
  this.quad([p(-a,-b,-l),p(-a,b,-l),p(a,b,-l),p(a,-b,-l)],c);
  this.quad([p(-a,-b,l),p(a,-b,l),p(a,b,l),p(-a,b,l)],c);
  this.quad([p(-a,-b,-l),p(-a,-b,l),p(-a,b,l),p(-a,b,-l)],c);
  this.quad([p(a,-b,-l),p(a,b,-l),p(a,b,l),p(a,-b,l)],c);
  this.quad([p(-a,b,-l),p(-a,b,l),p(a,b,l),p(a,b,-l)],c);
  this.quad([p(-a,-b,-l),p(a,-b,-l),p(a,-b,l),p(-a,-b,l)],c);
 }
 arch(x:number,y:number,z:number,r:number,t:number,d:number,c:P){
  const p=(rad:number,a:number,l:number):P=>[x+rad*Math.cos(a),y+rad*Math.sin(a),z+d*l];
  for(let i=0;i<17;i++){
   const a=i*Math.PI/17+.004,b=(i+1)*Math.PI/17-.004;
   const A=p(r,a,1),B=p(r,b,1),C=p(r+t,a,1),D=p(r+t,b,1),E=p(r,a,-1),F=p(r,b,-1),G=p(r+t,a,-1),H=p(r+t,b,-1);
   this.quad([A,C,D,B],c);this.quad([E,F,H,G],c);this.quad([A,B,F,E],c);this.quad([C,G,H,D],c);
   this.quad([A,E,G,C],c);this.quad([B,D,H,F],c);
  }
 }
 tube(x:number,z:number,r0:number,r1:number,base:number,top:number,sides:number,c:P,twist=0,bend=0){
  const p=(t:number,r:number,y:number,ox:number):P=>[x+r*Math.cos(t)+ox,y,z+r*Math.sin(t)];
  for(let i=0;i<sides;i++){
   const a=i*Math.PI*2/sides,b=(i+1)*Math.PI*2/sides;
   this.quad([p(a,r0,base,0),p(a+twist,r1,top,bend),p(b+twist,r1,top,bend),p(b,r0,base,0)],c);
  }
 }
 finish(app:pc.Application,parent:pc.Entity,material:pc.Material,name:string,cast=false){
  return model(app,parent,name,this.pos,this.indices,material,{uv:this.uv,rgba:Uint8Array.from(this.color),cast});
 }
}
export function primitive(parent:pc.Entity,type:'box'|'sphere'|'cylinder'|'capsule'|'cone',mat:pc.Material,
 x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,rz=0){
 const e=new pc.Entity(type);e.addComponent('render',{type,material:mat,castShadows:true});parent.addChild(e);
 e.setLocalPosition(x,y,z);e.setLocalScale(w,h,d);e.setLocalEulerAngles(rx,ry,rz);return e;
}
export const BELL={x:SPAWN.x+2,z:SPAWN.z+35};
export function abbey(app:pc.Application,world:pc.Entity,hideCenter=false){
 const root=new pc.Entity('Mourning arch, original stonework');world.addChild(root);
 const walls=new Batch(),brass=new Batch(),brick=finish('Banded sandstone',[1,1,1],{vertex:true}),iron=finish('Worked bronze',[1,.74,.38],{metal:.48,gloss:.51,vertex:true});
 const g=(x:number,z:number)=>contact(BELL.x+x,BELL.z+z),t:P=[166,147,117],gilt:P=[170,127,74];
 for(const z of (hideCenter?[-18,12]:[-18,0,12])){
  const s=z===0?1:z<0?.58:.77,sz=4.2*s,h=5.3*s,y=g(0,z);
  walls.arch(0,y+h,z,sz*.70,1.04*s,.75*s,t);
  walls.arch(0,y+h,z-.8*s,sz*.70-.19,.31,.095,[196,170,130]);
  for(const sign of [-1,1]){
   const x=sign*(sz*.7+.69),at=g(x,z);
   for(let j=0;j<12;j++)walls.box(x+(j%3-1)*.027,mix(at-.25,y+h,(j+.5)/12),z,1.66*s+(j%2)*.16,(y+h-at+.31)/12-.016,1.9*s,[155+j%4*9,136+j%5*5,105+j%6*4],j%3*.022);
   walls.box(x,at+.12,z,2.13*s,.39,2.45*s,[135,124,108]);
   walls.box(x,y+h-.38,z,1.95*s,.26,2.06*s,[184,160,125]);
   if(z===0){walls.tube(x,z,1.06,.62,y+h+.02,y+h+3.6,8,[158,145,117],.08);walls.tube(x,z,.62,.04,y+h+3.6,y+h+5.5,8,[137,123,97],.10);}
  }
 }
 for(let j=0;j<24;j++){
  const z=-29+j*1.8;
  for(let i=-1;i<=1;i++){
   const x=i*1.21+(j%2)*.17;
   const dx=.61,dz=.80;
   const on=(xx:number,zz:number):P=>[xx,g(xx,zz)+.061,zz];
   const shade:P=[104+j%7*7,99+j%6*5,78+i*4+j%5*4];
   walls.quad([on(x-dx,z-dz),on(x-dx,z+dz),on(x+dx,z+dz),on(x+dx,z-dz)],shade);
  }
 }
 const y=g(0,0);
 brass.tube(0,0,.63,.31,y+5.55,y+6.92,17,gilt,.04);
 brass.tube(0,0,.83,.63,y+5.36,y+5.59,17,gilt,.04);
 brass.tube(0,0,.10,.11,y+5.06,y+5.65,9,[116,74,47]);
 brass.box(0,y+6.95,0,3.8,.22,.38,[112,84,51]);
 const architecture=walls.finish(app,root,brick,'Jointed voussoirs, piers and processional stone',true);
 const bell=hideCenter?null:brass.finish(app,root,iron,'Cast warning bell',true);
 const flame=finish('Amber wick',[1,.43,.07],{emit:[1,.26,.028]});
 for(const x of [-2.9,2.9]){
  primitive(root,'sphere',flame,x,g(x,-5)+1.3,-5,.18,.35,.19);
  const lamp=new pc.Entity('Bell wick');lamp.addComponent('light',{type:'omni',color:rgb(1,.49,.16),intensity:2.1,range:15,castShadows:false});
  root.addChild(lamp);lamp.setLocalPosition(x,g(x,-5)+1.25,-5);
 }
 return {root,meshes:[architecture.m,...(bell?[bell.m]:[])]};
}
export function scrub(app:pc.Application,parent:pc.Entity,x0:number,z0:number,x1:number,z1:number,mat:pc.Material){
 const b=new Batch(),rock=new Batch();const siteX=SPAWN.x,siteZ=SPAWN.z;
 for(let k=0;k<38;k++){
   const x=x0+seeded(k,x0,SEED)*(x1-x0),z=z0+seeded(k,z0,SEED^98)*(z1-z0);
   const y=contact(x,z),xx=x-x0,zz=z-z0;
   if(Math.abs(x-siteX)<8&&Math.abs(z-siteZ-10)<63)continue;
   if(y<27+z*.0043)continue;
   const radius=.22+seeded(k,x0^z0,SEED^88)*.77;
   const s:P=[84+k%5*9,103+k%10*6,51+k%6*4];
   if(k%7===0){
    const h=3.8+seeded(k,x0+z0,SEED)*6.0;
    rock.tube(xx,zz,radius*.32,radius*.06,y-.16,y+h,7,[91,77,62],.24,radius*.93);
    for(let i=0;i<4;i++)b.tube(xx+radius*.9,zz,h*(.25-.041*i),.025,y+h*(.46+i*.12),y+h*(.69+i*.12),8,[57+i*5,86+i*6,58+i*5],i*.12);
   }else if(k%7===1){
    rock.tube(xx,zz,.92*radius,.55*radius,y-.25,y+radius,7,[108+k%23,103+k%17,86],.54,radius*.14);
    rock.tube(xx+.14*radius,zz,.55*radius,.015,y+radius,y+1.4*radius,7,[122,112,94],.19,-.11);
   }else{
    for(let i=0;i<6;i++){
     const a=Math.PI*i/3,out=radius*(.12+i*.07),rx=Math.cos(a)*out,rz=Math.sin(a)*out,h=.24+i*.041;
     b.quad([[xx+rx-rz*.35,y-.06,zz+rz+rx*.35],[xx+rx*1.6,y+h,zz+rz*1.6],[xx+rx*2,y+h*.81,zz+rz*2],[xx+rx+rz*.31,y-.03,zz+rz-rx*.31]],s);
    }
   }
 }
 const meshes:pc.Mesh[]=[];
 if(rock.pos.length)meshes.push(rock.finish(app,parent,mat,'Original conifer bark and rock clusters').m);
 if(b.pos.length)meshes.push(b.finish(app,parent,mat,'Original heath vegetation').m);
 return meshes;
}
export function marchUnderstory(app:pc.Application,parent:pc.Entity){
 const b=new Batch(), mat=finish('Original rushes and seed heads',[1,1,1],{vertex:true,double:true});
 for(let i=0;i<560;i++){
  const x=(seeded(i,31,SEED)-.5)*67,z=seeded(i,691,SEED)*80-30;
  if(Math.abs(x)<1.96||Math.abs(x)<4.7&&Math.abs(z)<1.3)continue;
  const y=contact(BELL.x+x,BELL.z+z);
  const tint=(i%9===0?[167,133,77]:i%7===0?[132,123,72]:[54+i%20,79+i%37,47+i%16]) as P;
  for(let j=0;j<3+(i%3);j++){
   const a=seeded(j,i,SEED)*Math.PI*2,h=.17+seeded(i,j,SEED^23)*.51;
   const t=[Math.cos(a),Math.sin(a)],w=.032+(i%4)*.006;
   const ox=x+t[0]*j*.033,oz=z+t[1]*j*.033;
   b.quad([[ox-t[1]*w,y-.06,oz+t[0]*w],[ox+t[0]*.10-t[1]*w*.40,y+h*.62,oz+t[1]*.10+t[0]*w*.40],[ox+t[0]*.21,y+h,oz+t[1]*.21],[ox+t[1]*w,y-.06,oz-t[0]*w]],tint);
  }
 }
 return b.finish(app,parent,mat,'Hand-sized riverside rushes');
}
export function walker(app:pc.Application){
 const root=new pc.Entity('The bell-keeper');app.root.addChild(root);
 const coat=finish('Dyed wool and leather',[.12,.226,.187]),shell=finish('Riveted shoulder plates',[.44,.36,.25],{metal:.45,gloss:.52}),boot=finish('Travel boots',[.17,.115,.09]),skin=finish('Face',[.58,.37,.251]);
 primitive(root,'capsule',coat,0,1.17,0,.53,.70,.41);primitive(root,'sphere',coat,0,1.65,.012,.44,.44,.43);
 primitive(root,'sphere',skin,0,1.65,-.165,.26,.29,.12);primitive(root,'box',boot,0,1.26,.24,.34,.45,.19);
 primitive(root,'box',shell,0,.94,.02,.49,.076,.41);
 const legs:pc.Entity[]=[],arms:pc.Entity[]=[];
 for(const sign of [-1,1]){
  const l=new pc.Entity('Hip'),a=new pc.Entity('Shoulder');root.addChild(l);root.addChild(a);legs.push(l);arms.push(a);
  l.setLocalPosition(sign*.122,.91,0);a.setLocalPosition(sign*.34,1.40,.018);
  primitive(l,'capsule',coat,0,-.33,0,.17,.70,.196);primitive(l,'box',boot,0,-.79,-.055,.22,.22,.34);
  primitive(a,'capsule',boot,0,-.27,0,.18,.61,.21);primitive(a,'sphere',shell,0,-.05,0,.28,.19,.32);
  primitive(a,'sphere',skin,0,-.54,0,.13,.14,.135);
 }
 return {root,pose:(time:number,speed:number)=>{
  const gait=clamp(speed/3,0,1)*32*Math.sin(time*(speed>4?13:8));
  legs.forEach((e,i)=>e.setLocalEulerAngles(i?gait:-gait,0,0));arms.forEach((e,i)=>e.setLocalEulerAngles(i?-gait*.66:gait*.66,0,i?8:-8));
 }};
}
