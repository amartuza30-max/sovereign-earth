'use strict';
function resource(raw){
 try{
   const u=new URL(raw);
   if(u.protocol!=='sovereign:'||u.host!=='game'||u.username||u.password)return null;
   const p=decodeURIComponent(u.pathname).slice(1);
   if(!p)return 'index.html';
   return p.split('/').every(part=>part!=='.'&&part!=='..'&&/^[a-zA-Z0-9_.-]+$/.test(part))?p:null;
 }catch{return null;}
}
function validateSave(text){
 if(typeof text!=='string'||Buffer.byteLength(text,'utf8')>4096)return false;
 try{
  const s=JSON.parse(text),p=s?.pos;
  return s.version===1&&s.generation===1&&s.seed===781273&&p&&
   Number.isFinite(p.x)&&p.x>=0&&p.x<=48280.32&&Number.isFinite(p.z)&&p.z>=0&&p.z<=24140.16&&
   Number.isFinite(p.y)&&Math.abs(p.y)<=2500&&Number.isFinite(s.yaw)&&Math.abs(s.yaw)<=Math.PI*3&&
   typeof s.bell==='boolean'&&
   (s.trial===undefined||(s.trial&&typeof s.trial.defeated==='boolean'&&typeof s.trial.relic==='boolean'&&(!s.trial.relic||s.trial.defeated)&&(!s.trial.defeated||s.bell)))&&
   Number.isFinite(s.time)&&s.time>=0&&s.time<=1e9;
 }catch{return false;}
}
module.exports={resource,validateSave};
