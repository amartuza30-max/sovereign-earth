'use strict';
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const home=fs.mkdtempSync(path.join(os.tmpdir(),'sovereign-test-'));app.setPath('userData',home);app.setAppPath(path.resolve(__dirname,'..'));
const sleep=t=>new Promise(r=>setTimeout(r,t));
let installed=false;
app.on('browser-window-created',(_,win)=>{
 if(installed)return;installed=true;
 const w=win.webContents;w.setBackgroundThrottling(false);
 const outbound=[];
 w.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(details,callback)=>{outbound.push(details.url);callback({cancel:true});});
 const js=s=>w.executeJavaScript(s);
 const wait=async(s,timeout=35000)=>{
  const limit=Date.now()+timeout;
  while(Date.now()<limit){if(await js(s))return;const err=await js('document.body.dataset.lastError');if(err)throw Error(err);await sleep(125);}
  throw Error('Timeout: '+s+' '+await js("document.body.innerText.slice(0,700)+' '+document.body.dataset.lastError"));
 };
 const key=(code,type='keydown')=>js('window.dispatchEvent(new KeyboardEvent('+JSON.stringify(type)+',{code:'+JSON.stringify(code)+'}))');
 const boot=async()=>{await js("document.querySelector('#enter').click()");await wait("['WebGL2','WebGPU'].includes(document.querySelector('#game').dataset.backend)");};
 w.on('console-message',e=>{if(e.level==='error')console.error('RENDERER',e.message);});
 w.once('did-finish-load',async()=>{try{
  await js("window.addEventListener('error',e=>{document.body.dataset.lastError=e.message+' '+e.error?.stack;});window.addEventListener('unhandledrejection',e=>{document.body.dataset.lastError=String(e.reason);});");await boot();await wait("Number(document.querySelector('#game').dataset.loaded)>=8 && document.querySelector('#game').dataset.originalAssets==='4'");
  const backend=await js("document.querySelector('#game').dataset.backend");console.log('Renderer',backend);
  if(process.env.SE_QA_SHOT)fs.writeFileSync(process.env.SE_QA_SHOT,(await w.capturePage()).toPNG());
  await js("document.querySelector('#art-open').click();document.querySelector('[data-art=\"3\"]').click();");
  await wait("document.querySelector('#art-caption').textContent==='Bell-keeper Armor'");
  await key('Escape');
  const start=await js("document.querySelector('#coords').textContent");
  await key('ShiftLeft');await key('KeyW');await wait("document.querySelector('#prompt').textContent.includes('Ring the warning bell')",45000);await key('KeyW','keyup');await key('ShiftLeft','keyup');
  assert.notEqual(await js("document.querySelector('#coords').textContent"),start);
  await key('KeyE');await wait("document.querySelector('#game').dataset.bell==='true'");
  await js("document.querySelector('#map-open').click()");await wait("!document.querySelector('#map').hidden");await js("document.querySelector('#map-close').click()");
  const file=path.join(home,'sovereign-save.json');
  for(let i=0;i<60&&(!fs.existsSync(file)||!JSON.parse(fs.readFileSync(file,'utf8')).bell);i++)await sleep(125);
  assert.equal(JSON.parse(fs.readFileSync(file,'utf8')).bell,true);
  const loaded=new Promise(r=>w.once('did-finish-load',r));win.reload();await loaded;await boot();
  await wait("document.querySelector('#game').dataset.bell==='true'");
  assert.deepEqual(outbound,[]);
  console.log('PASS: offline renderer, four local GLBs, art review, streamed terrain, walking, bell, map, IPC save, and restore.');
  app.exit(0);
 }catch(e){console.error(e);app.exit(1);}});
});
require('../desktop/main.cjs');
