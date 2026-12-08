import * as pc from 'playcanvas';
import * as w from './world.ts';
import { BELL, abbey, finish, model, scrub, stoneMaterial, walker, marchUnderstory } from './art.ts';
import { galleryLabels, loadAuthored } from './authored.ts';
import { createTrialScene, skinnedTraveler } from './trial-scene.ts';
import { ARENA, CHECKPOINT, REWARD, advance, battle, begin, claim, combat, queue } from './trial.ts';
import type { Action } from './trial.ts';
import { load, save } from './save.ts';
import './style.css';
const ui=<T extends HTMLElement=HTMLElement>(s:string)=>document.getElementById(s) as T;
const game=ui<HTMLCanvasElement>('game'),enter=ui<HTMLButtonElement>('enter'),panel=ui('map');
const keys=new Set<string>();let running=false,drag=-1,aimDelta=0,bellIntent=false,saveIntent=false,mapDirty=true,artFocus=-1;
let queuedAction:Action|null=null,lockIntent=false;
const tone=new pc.Color(.34,.423,.408);
function drawMap(s:w.Position){
 const canvas=ui<HTMLCanvasElement>('chart'),ctx=canvas.getContext('2d')!;
 const grid=ctx.createImageData(140,70);
 for(let j=0;j<70;j++)for(let i=0;i<140;i++){
  const p=w.fromMap(i/139,j/69),y=w.height(p.x,p.z),v=w.clamp(y/390,0,1),k=(j*140+i)*4;
  grid.data.set([Math.round(51+121*v),Math.round(79+91*v),Math.round(69+59*v),255],k);
 }
 const copy=document.createElement('canvas');copy.width=140;copy.height=70;copy.getContext('2d')!.putImageData(grid,0,0);
 ctx.drawImage(copy,0,0,canvas.width,canvas.height);
 const dot=w.mapPoint(s.x,s.z);ctx.fillStyle='#f5cf7f';ctx.beginPath();ctx.arc(dot.u*canvas.width,dot.v*canvas.height,5,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#191c16';ctx.stroke();mapDirty=false;
}
function map(show:boolean){panel.hidden=!show;if(show){keys.clear();mapDirty=true;ui('map-close').focus();}else game.focus();}
ui('map-open').onclick=()=>{showArt(false);map(panel.hidden);};
function showArt(open:boolean){
 const menu=ui('art-menu');
 menu.hidden=!open;artFocus=open?0:-1;
 ui('art-open').setAttribute('aria-expanded',String(open));
 keys.clear();
 if(open){map(false);ui('art-caption').textContent=galleryLabels[artFocus];for(const el of document.querySelectorAll('[data-art]'))el.setAttribute('aria-pressed',String(el.getAttribute('data-art')==='0'));}
 else if(running)game.focus();
}
ui('art-open').onclick=()=>showArt(artFocus<0);
ui('art-close').onclick=()=>showArt(false);
for(const b of document.querySelectorAll<HTMLButtonElement>('[data-art]'))b.onclick=()=>{
 const pick=Number(b.dataset.art);if(!galleryLabels[pick])return;
 artFocus=pick;ui('art-caption').textContent=galleryLabels[pick];
 for(const el of document.querySelectorAll('[data-art]'))el.setAttribute('aria-pressed',String(el===b));
};
ui('map-close').onclick=()=>map(false);
ui('save').onclick=()=>{saveIntent=true;};
ui('use-touch').onclick=()=>{bellIntent=true;};
ui('light-touch').onclick=()=>{queuedAction='light';};
ui('heavy-touch').onclick=()=>{queuedAction='heavy';};
ui('dodge-touch').onclick=()=>{queuedAction='dodge';};
ui('lock-touch').onclick=()=>{lockIntent=true;};
window.addEventListener('keydown',e=>{
 if(!running)return;
 if(e.code==='KeyG'||(e.code==='Escape'&&artFocus>=0)){e.preventDefault();if(!e.repeat)showArt(artFocus<0);return;}
 if(artFocus>=0)return;
 if(e.code==='KeyM'||(e.code==='Escape'&&!panel.hidden)){e.preventDefault();if(!e.repeat)map(!panel.hidden);return;}
 if(!panel.hidden)return;
 if(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowRight','KeyE','KeyR','F3','ShiftLeft','ShiftRight','KeyF','KeyH','Space','KeyC','KeyQ'].includes(e.code))e.preventDefault();
 keys.add(e.code);
 if(!e.repeat&&e.code==='KeyE')bellIntent=true;
 if(!e.repeat&&e.code==='KeyR')saveIntent=true;
 if(!e.repeat&&e.code==='KeyF')queuedAction='light';
 if(!e.repeat&&e.code==='KeyH')queuedAction='heavy';
 if(!e.repeat&&e.code==='Space')queuedAction='dodge';
 if(!e.repeat&&e.code==='KeyQ')lockIntent=true;
 if(!e.repeat&&e.code==='F3')ui('stats').hidden=!ui('stats').hidden;
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',()=>keys.clear());
for(const b of document.querySelectorAll<HTMLButtonElement>('[data-hold]')){
 const k=b.dataset.hold!;
 b.addEventListener('pointerdown',ev=>{ev.preventDefault();b.setPointerCapture(ev.pointerId);keys.add(k);b.dataset.pressed='true';});
 for(const ev of ['pointerup','lostpointercapture','pointercancel'])b.addEventListener(ev,()=>{keys.delete(k);delete b.dataset.pressed;});
}
game.addEventListener('pointerdown',e=>{if(running&&e.button===0){drag=e.pointerId;game.setPointerCapture(drag);}});
game.addEventListener('pointermove',e=>{if(drag===e.pointerId)aimDelta+=e.movementX*.006;});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])game.addEventListener(ev,()=>{drag=-1;});
function ring(){
 try{
  const ctx=new AudioContext(),gain=ctx.createGain(),t=ctx.currentTime;
  gain.connect(ctx.destination);
  for(const [hz,mix] of [[186,.08],[303,.047],[429,.029],[645,.018],[872,.01]]){
   const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=hz;
   g.gain.setValueAtTime(mix,t);g.gain.exponentialRampToValueAtTime(.0001,t+2.7);o.connect(g).connect(gain);o.start(t);o.stop(t+2.8);
  }
  setTimeout(()=>void ctx.close(),2900);
 }catch{/* Audio is optional. */}
}
async function start(){
 enter.disabled=true;ui('boot').textContent='Preparing the renderer…';
 try{
 const force=new URLSearchParams(location.search).get('renderer')==='webgl';
 const device=await pc.createGraphicsDevice(game,{deviceTypes:force?[pc.DEVICETYPE_WEBGL2]:[pc.DEVICETYPE_WEBGPU,pc.DEVICETYPE_WEBGL2],antialias:true,alpha:false,powerPreference:'high-performance'});
 const app=new pc.Application(game,{graphicsDevice:device});
 app.setCanvasFillMode(pc.FILLMODE_FILL_WINDOW);app.setCanvasResolution(pc.RESOLUTION_AUTO);
 device.maxPixelRatio=Math.min(device.isWebGPU?1.65:.80,window.devicePixelRatio||1);
 app.resizeCanvas();window.addEventListener('resize',()=>app.resizeCanvas());
 const world=new pc.Entity('World render frame');app.root.addChild(world);
 const camera=new pc.Entity('Third person camera');app.root.addChild(camera);
 camera.addComponent('camera',{clearColor:tone,nearClip:.12,farClip:775,fov:59,toneMapping:pc.TONEMAP_ACES});
 const sun=new pc.Entity('Western sunlight');app.root.addChild(sun);
 sun.addComponent('light',{type:'directional',color:new pc.Color(1,.87,.70),intensity:1.41,castShadows:true,shadowResolution:1024,shadowDistance:48,normalOffsetBias:.03,shadowBias:.11});
 sun.setLocalEulerAngles(42,25,-15);
 const fill=new pc.Entity('Cool sky fill');app.root.addChild(fill);fill.addComponent('light',{type:'directional',color:new pc.Color(.61,.78,.92),intensity:.50,castShadows:false});fill.setLocalEulerAngles(48,212,0);
 app.scene.ambientLight=new pc.Color(.50,.57,.54);
 app.scene.fog.type=pc.FOG_LINEAR;app.scene.fog.color=tone;app.scene.fog.start=155;app.scene.fog.end=470;
 const groundMat=stoneMaterial(device),scrubMat=finish('Original leaf and flint tint',[1,1,1],{vertex:true,double:true});
 const waterMat=finish('The Silt River',[.19,.33,.34],{gloss:.86,metal:.34,opacity:.81});
 const authored=await loadAuthored(app,world,msg=>ui('boot').textContent=msg);
 const rig=await skinnedTraveler(app),person=rig??walker(app);
 const shrine=abbey(app,world,authored.hasGate),yard=createTrialScene(app,world),fight=battle();
 game.dataset.rigBones=String(rig?.count??0);
 marchUnderstory(app,shrine.root);
 game.dataset.originalAssets=String(authored.amount);ui('art-open').hidden=authored.amount===0;
 let state=await load(),frame=w.origin(state.pos),velocity=[0,0],clock=0,lastUi=0,saveAt=0,buildAt=0,notifyUntil=0,drawn=0;
 state.pos={...state.pos,y:w.contact(state.pos.x,state.pos.z,state.seed)};
 if(state.trial.defeated)fight.state=state.trial.relic?'claimed':'won';
 let rateAverage=0,locked=false;
 const chunks=new Map<string,{shape:pc.Entity;meshes:pc.Mesh[];x:number;z:number;tri:number}>();
 const radius=2;
 let currentCell='',pending:w.Cell[]=[];
 const translateAll=()=>{
  shrine.root.setPosition(BELL.x-frame.x,0,BELL.z-frame.z);authored.reposition(frame);yard.translate(frame);
  for(const item of chunks.values())item.shape.setPosition(item.x-frame.x,0,item.z-frame.z);
 };
 const add=(c:w.Cell)=>{
  const patch=w.buildPatch(c.x,c.z,state.seed);
  const shape=new pc.Entity('Terrain '+c.id);world.addChild(shape);shape.setPosition(patch.x0-frame.x,0,patch.z0-frame.z);
  const surface=model(app,shape,'Terrain mesh '+c.id,patch.positions,patch.indices,groundMat,{n:patch.normal,uv:patch.uv,rgba:patch.color,tangent:true});
  const meshes=[surface.m,...scrub(app,shape,patch.x0,patch.z0,patch.x1,patch.z1,scrubMat)];
  const wp:number[]=[],wi:number[]=[];
  for(let i=0;i<32;i++){
   const za=w.mix(patch.z0,patch.z1,i/32),zb=w.mix(patch.z0,patch.z1,(i+1)/32);
   const a=w.riverX(za),b=w.riverX(zb),width=10.6;
   if(Math.max(a,b)+width<=patch.x0||Math.min(a,b)-width>=patch.x1)continue;
   const u=wp.length/3;
   wp.push(w.clamp(a-width,patch.x0,patch.x1)-patch.x0,w.waterLevel(za)+.03,za-patch.z0,w.clamp(a+width,patch.x0,patch.x1)-patch.x0,w.waterLevel(za)+.03,za-patch.z0,
   w.clamp(b-width,patch.x0,patch.x1)-patch.x0,w.waterLevel(zb)+.03,zb-patch.z0,w.clamp(b+width,patch.x0,patch.x1)-patch.x0,w.waterLevel(zb)+.03,zb-patch.z0);
   wi.push(u,u+2,u+1,u+1,u+2,u+3);
  }
  if(wp.length)meshes.push(model(app,shape,'Downhill river ribbon',wp,wi,waterMat).m);
  chunks.set(c.id,{shape,meshes,x:patch.x0,z:patch.z0,tri:patch.indices.length/3});
 };
 const request=(x:number,z:number)=>{
  const id=w.cell(x,z)!.join(':');
  if(id===currentCell)return;
  currentCell=id;const desired=w.resident(x,z,radius),keep=new Set(desired.map(c=>c.id));
  for(const [id,a] of chunks)if(!keep.has(id)){a.shape.destroy();for(const m of a.meshes)m.destroy();chunks.delete(id);}
  pending=desired.filter(c=>!chunks.has(c.id));
 };
 request(state.pos.x,state.pos.z);
 for(let i=0;i<Math.min(5,pending.length);i++)add(pending.shift()!);
 translateAll();
 const eyes=new pc.Vec3();
 let snap=true;
 const notify=(s:string)=>{ui('notice').textContent=s;notifyUntil=clock+3.5;};
 let lastPos=state.pos;
 app.on('update',(raw:number)=>{
  const dt=Math.min(raw,.12);clock+=dt;rateAverage=w.mix(rateAverage||raw,raw,.042);
  if(pending.length&&clock-buildAt>.028){add(pending.shift()!);buildAt=clock;}
  if(!panel.hidden){if(mapDirty)drawMap(state.pos);return;}
  if(artFocus>=0){
    person.root.enabled=false;
    const view=authored.inspect(artFocus,frame,clock);
    if(view){camera.setPosition(view.position);camera.lookAt(view.look);snap=true;}
    return;
  }
  person.root.enabled=true;
  let gp:Gamepad|null=null;try{gp=navigator.getGamepads?.()[0]??null;}catch{/* Host permission: keyboard and touch still work. */}
  const ax=gp?.axes?.[0]??0,ay=gp?.axes?.[1]??0;
  const dead=(a:number)=>Math.abs(a)>.16?a:0;
  const turn=Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight'))-dead(gp?.axes?.[2]??0);
  if(lockIntent){lockIntent=false;locked=fight.state==='active'&&!locked;}
  const yaw=locked?Math.atan2(fight.boss.x-state.pos.x,fight.boss.z-state.pos.z):state.yaw+turn*dt*1.6+aimDelta;
  aimDelta=0;state.yaw=Math.atan2(Math.sin(yaw),Math.cos(yaw));
  const fw=Number(keys.has('KeyW'))-Number(keys.has('KeyS'))-dead(ay),side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+dead(ax);
  const mult=(keys.has('ShiftLeft')||keys.has('ShiftRight')?6.4:3.65)/Math.max(1,Math.hypot(fw,side));
  const sx=Math.sin(state.yaw),sz=Math.cos(state.yaw),a=1-Math.exp(-dt*10);
  velocity[0]=w.mix(velocity[0],(fw*sx-side*sz)*mult,a);
  velocity[1]=w.mix(velocity[1],(fw*sz+side*sx)*mult,a);
  lastPos=state.pos;
  let x=w.clamp(lastPos.x+dt*velocity[0],0,w.EXTENT.x),z=w.clamp(lastPos.z+dt*velocity[1],0,w.EXTENT.z);
  let y=w.contact(x,z,state.seed);
  if(fight.state==='active'){
    if(queuedAction)queue(fight,queuedAction);
    advance(fight,dt,{dx:velocity[0],dz:velocity[1],yaw:state.yaw,guard:keys.has('KeyC')});
    x=fight.player.x;z=fight.player.z;y=w.contact(x,z,state.seed);
    if(fight.notice){notify(fight.notice);fight.notice='';}
    const result=fight.state as string;
    if(result==='won'){state.trial.defeated=true;locked=false;saveIntent=true;}
    if(result==='idle'){locked=false;velocity=[0,0];}
    if(result==='lost'){
     x=CHECKPOINT.x;z=CHECKPOINT.z;y=w.contact(x,z,state.seed);
     velocity=[0,0];locked=false;snap=true;saveIntent=true;
    }
  }else if(y-lastPos.y>dt*Number(Math.hypot(...velocity))*.9+.065){x=lastPos.x;z=lastPos.z;y=lastPos.y;}
  queuedAction=null;
  state.pos={x,y,z};state.time+=dt;request(x,z);
  const target=w.origin(state.pos);if(target.x!==frame.x||target.z!==frame.z){frame=target;translateAll();snap=true;}
  const p=w.local(state.pos,frame),v=Math.hypot(...velocity);
  const dueling=fight.state==='active';
  person.root.setPosition(p.x,p.y+.018,p.z);person.root.lookAt(p.x+(dueling||v<.2?sx:velocity[0]),p.y+.018,p.z+(dueling||v<.2?sz:velocity[1]));
  if(rig)rig.pose(clock,dueling?Math.hypot(fight.player.travelX,fight.player.travelZ):v,dueling?fight.player:undefined);
  else person.pose(clock,v);
  yard.update(fight,frame,clock,state.bell,state.trial.relic);
  const cx=w.clamp(x-sx*6.6,0,w.EXTENT.x),cz=w.clamp(z-sz*6.6,0,w.EXTENT.z);
  const targetEye=new pc.Vec3(cx-frame.x,Math.max(y+3.23,w.contact(cx,cz,state.seed)+1.13),cz-frame.z);
  if(snap){eyes.copy(targetEye);snap=false;}else eyes.lerp(eyes,targetEye,1-Math.exp(-dt*8.5));
  camera.setPosition(eyes);camera.lookAt(p.x+sx*2.75,p.y+1.54,p.z+sz*2.75);
  const close=Math.hypot(x-BELL.x,z-BELL.z)<12;
  const atArena=Math.hypot(x-ARENA.x,z-ARENA.z)<ARENA.radius-1;
  const canWake=state.bell&&!state.trial.defeated&&!dueling&&atArena;
  const canRelic=state.trial.defeated&&!state.trial.relic&&Math.hypot(x-REWARD.x,z-REWARD.z)<3.2;
  if(bellIntent){
   bellIntent=false;
   if(canRelic&&claim(fight,x,z)){state.trial.relic=true;notify(fight.notice);fight.notice='';ring();saveIntent=true;}
   else if(canWake&&begin(fight,x,z,state.bell,state.trial.defeated)){locked=true;notify(fight.notice);fight.notice='';}
   else if(close&&!dueling){state.bell=true;ring();notify('The bell answers. Follow the stones north to the trial.');saveIntent=true;}
   else if(!dueling)notify(state.bell?'Follow the path north to the stone circle.':'Follow the causeway to the warning bell.');
  }
  if(saveIntent){saveIntent=false;void save(state).then(ok=>notify(ok?'Position and progress saved.':'Save unavailable.'));}
  if(clock-saveAt>=5){saveAt=clock;void save(state);}
  if(clock-lastUi>.13){
   lastUi=clock;ui('coords').textContent=x.toFixed(1)+' E / '+z.toFixed(1)+' N · '+Math.round(y)+' m';
   ui('prompt').textContent=canRelic?'E / Use · Claim the Key of the Lower Weir':canWake?'E / Use · Challenge the Siltbound Custodian':close&&!dueling?'E / Use · Ring the warning bell':'';
   ui('trial-objective').textContent=state.trial.relic?'Trial complete · Key of the Lower Weir recovered':state.trial.defeated?'Claim the key at the raised stone':state.bell?'Follow the path north to challenge the Custodian':'Ring the warning bell';
   ui('boss-hud').hidden=!dueling;ui('player-combat').hidden=!dueling;
   for(const b of document.querySelectorAll<HTMLButtonElement>('[data-battle]'))b.hidden=!dueling;
   ui('life-meter').style.transform='scaleX('+fight.player.hp/combat.player.hp+')';
   ui('stamina-meter').style.transform='scaleX('+fight.player.stamina/combat.player.stamina+')';
   ui('boss-meter').style.transform='scaleX('+fight.boss.hp/combat.boss.hp+')';
   ui('boss-cue').textContent=fight.boss.mode==='windup'?('WINDUP · '+fight.boss.attack.toUpperCase()):fight.boss.mode==='active'?'IMPACT':fight.boss.mode==='recover'?'OPENING':'';
   game.dataset.battle=fight.state;game.dataset.bossMode=fight.boss.mode;
   game.dataset.bossHP=String(fight.boss.hp);game.dataset.playerHP=String(fight.player.hp);
   game.dataset.stamina=String(Math.round(fight.player.stamina));
   game.dataset.distance=String(Math.hypot(x-fight.boss.x,z-fight.boss.z).toFixed(2));
   game.dataset.relic=String(state.trial.relic);
   if(clock>=notifyUntil)ui('notice').textContent='';
   if(!ui('stats').hidden){
    drawn=0;for(const c of chunks.values())drawn+=c.tri;
    ui('stats').textContent='Resident chunks '+chunks.size+' / 25\nQueued '+pending.length+'\nTerrain triangles '+drawn+'\nMeasured frame interval '+(rateAverage*1000).toFixed(1)+' ms\nGenerated world grid '+w.CELLS.x+' × '+w.CELLS.z;
   }
   game.dataset.loaded=String(chunks.size);game.dataset.bell=String(state.bell);
  }
 });
 document.addEventListener('visibilitychange',()=>{
   app.autoRender=!document.hidden;if(document.hidden)void save(state);else app.renderNextFrame=true;
 });
 const backend=device.isWebGPU?'WebGPU':'WebGL2';ui('renderer').textContent=backend+' / 1 m per unit';game.dataset.backend=backend;
 ui('intro').hidden=true;ui('hud').hidden=false;ui('touch').hidden=false;
 running=true;app.start();game.focus();
 }catch(e){console.error(e);ui('boot').textContent='Render start failed: '+String(e);enter.disabled=false;}
}
enter.onclick=()=>{void start();};
