'use strict';
const {app}=require('electron'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const home=fs.mkdtempSync(path.join(os.tmpdir(),'sovereign-trial-'));
app.setPath('userData',home);app.setAppPath(path.resolve(__dirname,'..'));
const nap=ms=>new Promise(r=>setTimeout(r,ms));let one=false;
app.on('browser-window-created',(_,win)=>{
 if(one)return;one=true;
 const wc=win.webContents,outbound=[];wc.setBackgroundThrottling(false);
 wc.session.webRequest.onBeforeRequest({urls:['http://*/*','https://*/*']},(d,cb)=>{outbound.push(d.url);cb({cancel:true});});
 const js=code=>wc.executeJavaScript(code);
 const line=()=>js("document.body.innerText.slice(0,800)");
 const wait=async(expr,ms=42000)=>{const end=Date.now()+ms;while(Date.now()<end){if(await js(expr))return;await nap(110);}throw Error('Timed out: '+expr+' / '+await line());};
 const tap=(k,down=true)=>js('window.dispatchEvent(new KeyboardEvent('+JSON.stringify(down?'keydown':'keyup')+',{code:'+JSON.stringify(k)+'}))');
 const boot=async()=>{await js("document.querySelector('#enter').click()");await wait("Number(document.querySelector('#game').dataset.rigBones)===11&&Number(document.querySelector('#game').dataset.loaded)>=6");};
 const state=()=>js("Object.fromEntries(Object.entries(document.querySelector('#game').dataset))");
 const button=id=>js('document.getElementById('+JSON.stringify(id)+').click()');
 const forwardUntil=async text=>{await tap('ShiftLeft');await tap('KeyW');await wait('document.querySelector("#prompt").textContent.includes('+JSON.stringify(text)+')');await tap('KeyW',false);await tap('ShiftLeft',false);};
 wc.once('did-finish-load',async()=>{try{
   await boot();
   assert.equal((await state()).originalAssets,'4');
   await forwardUntil('Ring the warning bell');await tap('KeyE');await wait("document.querySelector('#game').dataset.bell==='true'");
   await forwardUntil('Challenge the Siltbound Custodian');await tap('KeyE');await wait("document.querySelector('#game').dataset.battle==='active'");
   console.log('Opened challenge');
   await tap('KeyW');await wait("Number(document.querySelector('#game').dataset.distance)<2.1",35000);await tap('KeyW',false);
   await wait("document.querySelector('#game').dataset.battle==='lost'",85000);
   console.log('Verified defeat and recall');
   await tap('KeyE');await wait("document.querySelector('#game').dataset.battle==='active'");
   let guard=false,motion=false,phase2=false,minHP=147;
   for(let i=0;i<990;i++){
    const d=await state();
    if(d.battle==='won')break;
    if(d.battle!=='active')throw Error('Unexpected battle state '+JSON.stringify(d));
    const hp=Number(d.bossHP),near=Number(d.distance),guardNow=['windup','active'].includes(d.bossMode);
    const moveNow=near>2.12&&(!guardNow||near>3.1);
    minHP=Math.min(minHP,hp);if(hp<=74)phase2=true;
    if(i%60===0)console.log('Battle progress',hp,d.playerHP,d.bossMode,near);
    if(guardNow!==guard){await tap('KeyC',guardNow);guard=guardNow;}
    if(moveNow!==motion){await tap('KeyW',moveNow);motion=moveNow;}
    if(d.bossMode==='recover'&&near<2.76)await tap('KeyF');
    await nap(58);
   }
   await tap('KeyC',false);await tap('KeyW',false);
   await wait("document.querySelector('#game').dataset.battle==='won'",10000);
   assert.ok(phase2&&minHP<80);
   console.log('Won both phases');
   await forwardUntil('Claim the Key');await tap('KeyE');
   await wait("document.querySelector('#game').dataset.relic==='true'");
   const file=path.join(home,'sovereign-save.json');
   for(let i=0;i<80&&(!fs.existsSync(file)||!JSON.parse(fs.readFileSync(file,'utf8')).trial?.relic);i++)await nap(80);
   assert.deepEqual(JSON.parse(fs.readFileSync(file,'utf8')).trial,{defeated:true,relic:true});
   const reload=new Promise(r=>wc.once('did-finish-load',r));win.reload();await reload;await boot();
   await wait("document.querySelector('#game').dataset.relic==='true'&&document.querySelector('#game').dataset.battle==='claimed'");
   assert.deepEqual(outbound,[]);
   console.log('PASS: rigged traveler, genuine defeat and retry, both boss phases, claimed and restored the key in offline Electron.');
   app.exit(0);
 }catch(e){console.error(e);app.exit(1);}});
});
require('../desktop/main.cjs');
