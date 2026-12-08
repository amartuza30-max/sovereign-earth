import * as pc from 'playcanvas';
import * as w from './world.ts';
import {Batch, finish, primitive} from './art.ts';
import {ARENA,combat,playerActionDuration,REWARD} from './trial.ts';
import type {Battle,Fighter} from './trial.ts';
type Container={instantiateRenderEntity:(options:{castShadows:boolean;receiveShadows:boolean})=>pc.Entity};
const cap=(x:number)=>w.clamp(x,0,1);
export async function skinnedTraveler(app:pc.Application){
 const file=new URL('assets/traveler-rig.glb',document.baseURI).href;
 const model=await new Promise<pc.Entity|null>(done=>app.assets.loadFromUrl(file,'container',(err,a)=>{
  if(err||!a?.resource){console.warn('Original traveler rig unavailable',err);done(null);return;}
  done((a.resource as Container).instantiateRenderEntity({castShadows:true,receiveShadows:true}));
 }));
 if(!model)return null;
 const group=new pc.Entity('The jointed bell-keeper');app.root.addChild(group);group.addChild(model);model.setLocalEulerAngles(0,180,0);
 const joints=new Map<string,{node:pc.GraphNode;rest:pc.Quat}>();
 for(const name of ['Pelvis','Thorax','Head','UpperArm_L','UpperArm_R','Forearm_L','Forearm_R','Thigh_L','Thigh_R','Shin_L','Shin_R']){
  const node=model.findByName(name);if(node)joints.set(name,{node,rest:node.getLocalRotation().clone()});
 }
 const rot=new pc.Quat(),out=new pc.Quat();
 const angle=(name:string,x:number,y:number,z:number)=>{
  const b=joints.get(name);if(!b)return;
  rot.setFromEulerAngles(x,y,z);out.mul2(b.rest,rot);b.node.setLocalRotation(out);
 };
 return {root:group,count:joints.size,pose(time:number,speed:number,f?:Fighter){
  const gait=Math.sin(time*(speed>4?13:8))*Math.min(1,speed/3.2),bounce=Math.sin(time*(speed>4?26:16))*.025*Math.min(1,speed/3);
  model.setLocalPosition(0,bounce,0);model.setLocalEulerAngles(0,180,0);
  angle('Pelvis',0,0,gait*.8);angle('Head',2*Math.sin(time*1.6),0,0);
  angle('Thigh_L',gait*26,0,1);angle('Thigh_R',-gait*26,0,-1);
  angle('Shin_L',Math.max(0,-gait)*24,0,0);angle('Shin_R',Math.max(0,gait)*24,0,0);
  angle('UpperArm_L',-gait*20,0,5);angle('UpperArm_R',gait*20,0,-5);
  angle('Forearm_L',-8,0,0);angle('Forearm_R',-7,0,0);angle('Thorax',gait*2,1.3*Math.cos(time*1.8),gait*1.4);
  if(!f)return;
  if(f.guard){
   angle('Thorax',-5,10,4);angle('UpperArm_L',-48,0,34);angle('Forearm_L',-46,-31,6);angle('UpperArm_R',-36,0,-24);angle('Forearm_R',-30,0,0);
  }
  if(f.action==='dodge'){
   const t=cap(f.t/combat.player.dodgeDuration),c=Math.sin(Math.PI*t);
   model.setLocalPosition(0,-c*.33,0);model.setLocalEulerAngles(c*-34,180,c*23);
   angle('Thigh_L',-38*c,0,10*c);angle('Thigh_R',-31*c,0,-10*c);
   angle('Shin_L',49*c,0,0);angle('Shin_R',51*c,0,0);
  }else if(f.action){
   const a=combat.playerAttacks[f.action],t=f.t,o=cap(t/a.windup),r=cap((t-a.windup-a.active)/a.recovery);
   const sweep=cap((t-a.windup)/a.active),angleArc=t<a.windup? -64*o: (-64+133*sweep)*(1-r);
   angle('Thorax',8*Math.sin(Math.PI*t/playerActionDuration(f.action)),0,angleArc*.31);
   angle('UpperArm_L',f.action==='heavy'?-88*(1-r):angleArc*.65,-23*(1-r),angleArc);
   angle('Forearm_L',-29*(1-r),25*sweep*(1-r),-24*(1-r));
   angle('UpperArm_R',12,0,22*(1-r));
  }else if(f.hurt>.04){
   angle('Thorax',-35*f.hurt/.29,0,9);angle('Head',12,0,-8);
  }
 }};
}
export function createTrialScene(app:pc.Application,world:pc.Entity){
 const yard=new pc.Entity('Flooded Weir dais');world.addChild(yard);
 const grey=finish('Dais stones',[.264,.283,.207],{vertex:true}), iron=finish('Siltbound iron',[.19,.245,.24],{metal:.48,gloss:.53}),
 patina=finish('Tarnished buckles',[.50,.37,.13],{metal:.42,gloss:.52}), clay=finish('Brittle earth armor',[.25,.191,.126],{gloss:.23}),
 waterAmber=finish('Bronze ember',[1,.44,.095],{emit:[1,.38,.07]}),phaseBlue=finish('Flooded aether',[.24,.75,.92],{emit:[.16,.63,1]}),
 cueMat=finish('Custodian warning pattern',[.95,.17,.071],{emit:[.99,.08,.027],opacity:.67,double:true}),
 idleMat=finish('Dais arc',[.67,.54,.31],{vertex:true});
 const rocks=new Batch(),border=new Batch();
 const y=(x:number,z:number)=>w.contact(ARENA.x+x,ARENA.z+z);
 for(let i=0;i<36;i++){
  const a=i*Math.PI/18,b=(i+1)*Math.PI/18;
  const p=(r:number,t:number):[number,number,number]=>[r*Math.cos(t),y(r*Math.cos(t),r*Math.sin(t))+.11,r*Math.sin(t)];
  border.quad([p(13.96,a),p(13.96,b),p(14.34,b),p(14.34,a)],[202,151,91]);
  if(i%3===0&&i!==27){
    const x=Math.cos(a)*13.1,z=Math.sin(a)*13.1,g=y(x,z);
    for(let j=0;j<4;j++)rocks.box(x,g+j*.53+.16,z,1.1-(j%2)*.13,.48,.68,[116+j*12,114+j*8,92+j*9],(i*.143+j*.034));
  }
 }
 for(let j=0;j<9;j++){
  const z= -20+j*1.73, shade:[number,number,number]=[137-j%3*5,117-j%5*5,84-j%2*7];
  rocks.quad([[-1.05,y(-1.05,z-.6)+.05,z-.6],[-1.05,y(-1.05,z+.6)+.05,z+.6],[1.05,y(1.05,z+.6)+.05,z+.6],[1.05,y(1.05,z-.6)+.05,z-.6]],shade);
 }
 const py=y(0,REWARD.z-ARENA.z);
 rocks.box(0,py+.20,REWARD.z-ARENA.z,2.35,.37,1.43,[147,128,99]);
 rocks.box(0,py+.46,REWARD.z-ARENA.z,1.80,.15,1.10,[167,146,109]);
 rocks.finish(app,yard,grey,'Worked weir stones',true);border.finish(app,yard,idleMat,'Worn bronze floor compass');
 const prize=new pc.Entity('Key of the Lower Weir');yard.addChild(prize);prize.setLocalPosition(0,py+1.23,REWARD.z-ARENA.z);
 primitive(prize,'box',waterAmber,0,.03,0,.07,.53,.082,0,0,33);
 primitive(prize,'sphere',patina,-.105,.21,0,.163,.177,.071);
 primitive(prize,'box',patina,.145,-.133,0,.16,.072,.069,0,0,30);
 const root=new pc.Entity('The Siltbound Custodian');world.addChild(root);
 const torso=new pc.Entity('Custodian spine');root.addChild(torso);
 primitive(torso,'capsule',clay,0,1.27,-.01,1.16,1.24,.96);
 primitive(torso,'sphere',iron,0,1.72,.02,1.55,.86,.77);
 primitive(torso,'sphere',iron,0,2.32,-.054,.66,.59,.68);
 primitive(torso,'cone',patina,0,2.70,.0,.44,.71,.47,0,0,-7);
 const iris=primitive(torso,'box',waterAmber,0,2.37,-.33,.48,.085,.052,0,0,2);
 for(let k=0;k<8;k++){
  const a=k*Math.PI/4;primitive(torso,'sphere',clay,.52*Math.cos(a),1.92+.10*Math.sin(k*1.6),.31*Math.sin(a),.31,.32,.34);
 }
 const arms:pc.Entity[]=[],legs:pc.Entity[]=[];
 for(const s of [-1,1]){
  const a=new pc.Entity('Jointed custodian arm');torso.addChild(a);a.setLocalPosition(s*.72,1.74,0);arms.push(a);
  primitive(a,'sphere',patina,0,0,0,.51,.46,.54);primitive(a,'capsule',iron,0,-.29,.03,.39,.66,.39);
  primitive(a,'capsule',clay,0,-.65,-.06,.38,.60,.38);primitive(a,'sphere',iron,.035,-.90,-.045,.31,.27,.28);
  if(s===-1){
   primitive(a,'box',patina,-.094,-.93,-.42,.12,.10,1.31,0,0,4);
   primitive(a,'box',iron,-.09,-.95,-1.04,.70,.37,.49,11,5,11);
   primitive(a,'box',waterAmber,-.09,-.95,-1.291,.46,.075,.033,0,0,10);
  }
  const l=new pc.Entity('Jointed custodian leg');root.addChild(l);l.setLocalPosition(s*.38,1.08,0);legs.push(l);
  primitive(l,'capsule',clay,0,-.36,0,.48,.84,.43);primitive(l,'box',iron,0,-.87,-.14,.46,.34,.66);
 }
 const warning=new pc.Entity('Visible attack radius');world.addChild(warning);
 const warningModes=new Map<string,pc.Entity>();
 for(const mode of ['sweep','pulse','charge'] as const){
  const b=new Batch(),r=combat.boss.moves[mode].reach;
  const angular=mode==='pulse'?Math.PI:Math.acos(combat.boss.moves[mode].arc),n=35;
  for(let i=0;i<n;i++){
   const a=-angular+2*angular*i/n,z=-angular+2*angular*(i+1)/n;
   const at=(theta:number,h:number):[number,number,number]=>[Math.sin(theta)*h,.055,-Math.cos(theta)*h];
   b.quad([at(a,r*.91),at(z,r*.91),at(z,r),at(a,r)],[246,91,31]);
  }
  const n1=b.finish(app,warning,cueMat,mode+' warning').e;warningModes.set(mode,n1);
 }
 return {translate(frame:w.Position){yard.setPosition(ARENA.x-frame.x,0,ARENA.z-frame.z);},
  update(f:Battle,frame:w.Position,time:number,ready:boolean,relic:boolean){
   const b=f.boss;
   root.enabled=ready&&f.state!=='claimed'&&f.state!=='won';
   prize.enabled=f.state==='won'&&!relic;if(prize.enabled)prize.setLocalEulerAngles(0,time*38,12);
   warning.enabled=f.state==='active'&&(b.mode==='windup'||b.mode==='active');
   if(!root.enabled)return;
   const ex=b.x-frame.x,ez=b.z-frame.z,ey=w.contact(b.x,b.z)+.01;
   root.setPosition(ex,ey,ez);root.lookAt(ex+Math.sin(b.yaw),ey,ez+Math.cos(b.yaw));
   const stride=f.state==='active'&&b.mode==='idle'?Math.sin(time*8)*19:0;
   legs.forEach((l,i)=>l.setLocalEulerAngles(i?stride:-stride,0,0));
   const lift=b.mode==='windup'?1:b.mode==='active'?-1:b.mode==='recover'?-0.47:0;
   torso.setLocalEulerAngles(lift*10,0,0);arms[0].setLocalEulerAngles(lift*66,0,lift*23-12);arms[1].setLocalEulerAngles(lift*34,0,-lift*17+10);
   if(iris.render)iris.render.material=b.hp<=combat.boss.hp*combat.boss.phase2At?phaseBlue:waterAmber;
   if(warning.enabled){
      warning.setPosition(ex,ey,ez);warning.lookAt(ex+Math.sin(b.yaw),ey,ez+Math.cos(b.yaw));
      for(const [k,n] of warningModes)n.enabled=k===b.attack;
   }
  }};
}
