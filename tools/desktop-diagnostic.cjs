'use strict';
const {app}=require('electron'),os=require('node:os'),fs=require('node:fs'),path=require('node:path');
app.setPath('userData',fs.mkdtempSync(path.join(os.tmpdir(),'sovereign-diagnostic-')));app.setAppPath(path.resolve(__dirname,'..'));
let once=false;
app.on('browser-window-created',(_,win)=>{
 if(once)return;once=true;
 const w=win.webContents;w.setBackgroundThrottling(false);
 w.on('render-process-gone',(_,details)=>console.log('RENDER-PROCESS',details));
 app.on('child-process-gone',(_,details)=>console.log('CHILD-PROCESS',details));
 w.on('console-message',(...args)=>{const [,level,message]=args;if(typeof message==='string')console.log('CONSOLE',level,message);});
 w.once('did-finish-load',async()=>{
 const js=p=>w.executeJavaScript(p);
 await js(`window.__diag={raf:0,errors:[],events:[]};requestAnimationFrame(function loop(){window.__diag.raf++;requestAnimationFrame(loop)});
  window.addEventListener('error',e=>window.__diag.errors.push(e.message));
  const canvas=document.querySelector('#game');for(const evt of ['webglcontextlost','webglcontextrestored','webglcontextcreationerror'])canvas.addEventListener(evt,e=>window.__diag.events.push(evt+':'+e.statusMessage));
  document.querySelector('#enter').click();`);
 for(let i=0;i<5;i++){
   await new Promise(r=>setTimeout(r,2000));
   const state=await js(`(()=>{const c=document.querySelector('#game');return {...window.__diag,visibility:document.visibilityState,backend:c.dataset.backend,loaded:c.dataset.loaded,width:c.width,height:c.height,inner:[innerWidth,innerHeight],css:getComputedStyle(c).width,client:[c.clientWidth,c.clientHeight],ratio:devicePixelRatio,boot:document.querySelector('#boot').textContent,glLost:c.getContext('webgl2')?.isContextLost()}})()`);
   console.log(JSON.stringify(state));
 }
 app.exit(0);
 });
});
require('../desktop/main.cjs');
