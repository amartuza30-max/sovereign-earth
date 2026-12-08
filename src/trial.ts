import combat from '../config/combat.json' with {type:'json'};
export {combat};
export const ARENA=combat.trial;
export const REWARD={x:ARENA.x,z:ARENA.z+7.1};
export const CHECKPOINT={x:ARENA.x,z:ARENA.z-12};
export type Action='light'|'heavy'|'dodge';
export type Cue='sweep'|'pulse'|'charge';
export type Pose={x:number;z:number;yaw:number;hp:number};
export type Fighter=Pose&{stamina:number;action:Action|null;t:number;hit:boolean;hurt:number;guard:boolean;vx:number;vz:number;travelX:number;travelZ:number};
export type Guardian=Pose&{mode:'idle'|'windup'|'active'|'recover'|'fallen';attack:Cue;t:number;hit:boolean;sequence:number};
export type Battle={state:'idle'|'active'|'won'|'lost'|'claimed';player:Fighter;boss:Guardian;notice:string;fraction:number;pending:Action|null};
export type Input={dx:number;dz:number;yaw:number;guard:boolean};
const length=Math.hypot;
const near=(x:number,z:number)=>length(x-ARENA.x,z-ARENA.z);
const tick=1/120;
function wrap(x:number){return Math.atan2(Math.sin(x),Math.cos(x));}
export function battle():Battle{
 return {state:'idle',pending:null,fraction:0,notice:'',player:{...CHECKPOINT,yaw:0,hp:combat.player.hp,
  stamina:combat.player.stamina,action:null,t:0,hit:false,hurt:0,guard:false,vx:0,vz:0,travelX:0,travelZ:0},
  boss:{x:ARENA.x,z:ARENA.z+ARENA.bossOffset,yaw:Math.PI,hp:combat.boss.hp,mode:'idle',attack:'sweep',t:0,hit:false,sequence:0}};
}
export function begin(f:Battle,x:number,z:number,bell:boolean,cleared:boolean){
 if(!bell||cleared||f.state==='active'||near(x,z)>ARENA.radius-1)return false;
 Object.assign(f,battle());f.state='active';f.player.x=x;f.player.z=z;
 f.player.yaw=Math.atan2(f.boss.x-x,f.boss.z-z);
 f.notice='The Siltbound Custodian awakens.';
 return true;
}
export function queue(f:Battle,why:Action){
 if(f.state!=='active'||f.player.action||f.pending||f.player.hurt>.13)return false;
 if(f.player.stamina<(why==='dodge'?combat.player.dodgeCost:combat.playerAttacks[why].cost))return false;
 f.pending=why;return true;
}
export function claim(f:Battle,x:number,z:number){
 if(f.state!=='won'||length(x-REWARD.x,z-REWARD.z)>3.2)return false;
 f.state='claimed';f.notice='Recovered the '+ARENA.reward+'.';return true;
}
function facing(a:Pose,b:Pose,arc:number){
 if(arc===-1)return true;
 const dx=b.x-a.x,dz=b.z-a.z,d=length(dx,dz);
 return d<.04||(Math.sin(a.yaw)*dx+Math.cos(a.yaw)*dz)/d>=arc;
}
function confineBoss(b:Guardian){
 const x=b.x-ARENA.x,z=b.z-ARENA.z,d=length(x,z),limit=ARENA.radius-2.5;
 if(d>limit){b.x=ARENA.x+x/d*limit;b.z=ARENA.z+z/d*limit;}
}
function pushApart(p:Fighter,b:Guardian){
 const x=p.x-b.x,z=p.z-b.z,d=length(x,z),r=combat.boss.bodyRadius;
 if(d<r){p.x=b.x+(d>.001?x/d:0)*r;p.z=b.z+(d>.001?z/d:-1)*r;}
}
function step(f:Battle,dt:number,input:Input){
 const p=f.player,b=f.boss;
 if(near(p.x,p.z)>ARENA.radius){f.state='idle';f.notice='The Custodian returns to the circle.';return;}
 p.yaw=wrap(input.yaw);p.hurt=Math.max(0,p.hurt-dt);
 if(f.pending&&!p.action){
  p.action=f.pending;f.pending=null;p.t=0;p.hit=false;p.guard=false;
  p.stamina-=p.action==='dodge'?combat.player.dodgeCost:combat.playerAttacks[p.action].cost;
  if(p.action==='dodge'){
   const d=length(input.dx,input.dz);
   p.vx=d>.10?input.dx/d:-Math.sin(p.yaw);p.vz=d>.10?input.dz/d:-Math.cos(p.yaw);
  }
 }
 p.guard=!p.action&&input.guard&&p.stamina>1;
 const old=p.t;
 if(p.action)p.t+=dt;
 let mx=0,mz=0;
 if(p.action==='dodge'){
   const speed=combat.player.dodgeSpeed*(p.t>.26?.60:1);
   mx=p.vx*speed;mz=p.vz*speed;
   if(p.t>=combat.player.dodgeDuration){p.action=null;p.t=0;}
 }else{
   const mult=p.action ? .29 : p.guard ? .52 : p.hurt>.1 ? .31 : 1;
   mx=input.dx*mult;mz=input.dz*mult;
 }
 const speed=length(mx,mz);
 if(speed>7){mx*=7/speed;mz*=7/speed;}
 p.x+=mx*dt;p.z+=mz*dt;p.travelX=mx;p.travelZ=mz;
 pushApart(p,b);
 const dist=length(b.x-p.x,b.z-p.z);
 if(p.action&&p.action!=='dodge'){
  const a=combat.playerAttacks[p.action];
  if(!p.hit&&old<a.windup+a.active&&p.t>=a.windup&&dist<=a.reach&&facing(p,b,a.arc)){
   p.hit=true;
   b.hp=Math.max(0,b.hp-a.damage);f.notice='Hit · '+a.damage;
   if(!b.hp){b.mode='fallen';f.state='won';f.notice='Custodian defeated. Claim the key at the raised stone.';return;}
   if(p.action==='heavy'&&b.mode==='recover')b.t=Math.max(0,b.t-.19);
  }
  if(p.t>=a.windup+a.active+a.recovery){p.action=null;p.t=0;}
 }else if(!p.action&&!p.guard){
  p.stamina=Math.min(combat.player.stamina,p.stamina+dt*combat.player.staminaPerSecond);
 }
 const late=b.hp<=combat.boss.hp*combat.boss.phase2At;
 const toward=Math.atan2(p.x-b.x,p.z-b.z);
 if(b.mode==='idle'){
  b.yaw=toward;
  if(dist<combat.boss.strikeDistance){
   const list:Cue[]=late?['charge','pulse','sweep']:['sweep','pulse'];
   b.attack=list[b.sequence++%list.length];b.mode='windup';b.t=0;b.hit=false;
  }else{
   const r=late?combat.boss.phase2Speed:combat.boss.moveSpeed;
   b.x+=Math.sin(b.yaw)*r*dt;b.z+=Math.cos(b.yaw)*r*dt;confineBoss(b);
  }
 }else{
  b.t+=dt;
  const a=combat.boss.moves[b.attack];
  if(b.mode==='windup'&&b.t>=a.windup){b.t=0;b.mode='active';}
  if(b.mode==='active'){
   if(b.attack==='charge'){
    b.x+=Math.sin(b.yaw)*dt*5.3;b.z+=Math.cos(b.yaw)*dt*5.3;confineBoss(b);pushApart(p,b);
   }
   const left=length(b.x-p.x,b.z-p.z);
   if(!b.hit&&left<a.reach&&facing(b,p,a.arc)){
    b.hit=true;
    const immune=p.action==='dodge'&&p.t>=combat.player.invulnerableStart&&p.t<=combat.player.invulnerableEnd;
    if(!immune){
     const guarded=p.guard&&p.stamina>9&&facing(p,b,combat.player.guardArc);
     const damage=guarded?Math.ceil(a.damage*combat.player.guardMultiplier):a.damage;
     p.hp=Math.max(0,p.hp-damage);
     if(guarded){p.stamina=Math.max(0,p.stamina-19);f.notice='Guarded · −'+damage+' vitality';}
     else{p.hurt=.29;p.action=null;p.t=0;f.notice='Wounded · −'+damage+' vitality';}
     if(!p.hp){f.state='lost';f.notice='You fell. The bell has recalled you.';return;}
    }else f.notice='Evaded.';
   }
   if(b.t>=a.active){b.t=0;b.mode='recover';}
  }else if(b.mode==='recover'&&b.t>=a.recovery){b.t=0;b.mode='idle';}
 }
}
export function advance(f:Battle,dt:number,input:Input){
 if(f.state!=='active')return;
 f.fraction+=Math.min(.40,Math.max(0,dt));
 while(f.fraction>=tick-1e-10&&f.state==='active'){f.fraction-=tick;step(f,tick,input);}
}
export function playerActionDuration(a:Action){
 if(a==='dodge')return combat.player.dodgeDuration;
 const r=combat.playerAttacks[a];return r.windup+r.active+r.recovery;
}
