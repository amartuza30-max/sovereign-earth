'use strict';
const {app,BrowserWindow,ipcMain,net,protocol}=require('electron');
const path=require('node:path'),fs=require('node:fs/promises'),{pathToFileURL}=require('node:url');
const {resource,validateSave}=require('./guard.cjs');
protocol.registerSchemesAsPrivileged([{scheme:'sovereign',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}]);
app.whenReady().then(()=>{
 const dist=path.join(app.getAppPath(),'dist');
 protocol.handle('sovereign',async req=>{
  const file=resource(req.url);
  if(!file||!['GET','HEAD'].includes(req.method))return new Response('Not found',{status:404});
  const full=path.join(dist,file),rel=path.relative(dist,full);
  if(rel.startsWith('..')||path.isAbsolute(rel))return new Response('Not found',{status:404});
  const resp=await net.fetch(pathToFileURL(full).href,{method:req.method});
  const headers=new Headers(resp.headers);
  headers.set('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self'; worker-src 'self' blob:; font-src 'self'; base-uri 'none'; frame-ancestors 'none'");
  return new Response(resp.body,{status:resp.status,statusText:resp.statusText,headers});
 });
 const dir=app.getPath('userData'),file=path.join(dir,'sovereign-save.json'),backup=path.join(dir,'sovereign-save.backup.json');
 const trusted=e=>Boolean(e.senderFrame===e.sender.mainFrame&&resource(e.senderFrame.url)==='index.html');
 let queue=Promise.resolve();
 const read=async name=>{try{const stat=await fs.stat(name);if(stat.size>4096)return null;const v=await fs.readFile(name,'utf8');return validateSave(v)?v:null;}catch{return null;}};
 ipcMain.handle('sovereign-save:read',async e=>trusted(e)?(await read(file)??await read(backup)):null);
 ipcMain.handle('sovereign-save:write',(e,s)=>{
  if(!trusted(e)||!validateSave(s))return false;
  const wait=queue.then(async()=>{
   try{
    const old=await read(file);
    if(old){await fs.writeFile(backup+'.tmp',old,{encoding:'utf8',mode:0o600});await fs.rename(backup+'.tmp',backup);}
    await fs.writeFile(file+'.tmp',s,{encoding:'utf8',mode:0o600});await fs.rename(file+'.tmp',file);return true;
   }catch{return false;}
  });
  queue=wait.then(()=>undefined);return wait;
 });
 const open=()=>{
  const offscreen=app.commandLine.hasSwitch('sovereign-offscreen');
  const w=new BrowserWindow({title:'Sovereign Earth — The Bell Below',width:1320,height:860,show:!offscreen,backgroundColor:'#101a1d',
   webPreferences:{offscreen,backgroundThrottling:!offscreen,preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,sandbox:true,nodeIntegration:false,webSecurity:true}});
  w.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  w.webContents.on('will-navigate',(event,url)=>{if(resource(url)!=='index.html')event.preventDefault();});
  w.webContents.session.setPermissionRequestHandler((_web,_permission,callback)=>callback(false));
  if(offscreen){w.webContents.setFrameRate(30);w.webContents.startPainting();}
  void w.loadURL('sovereign://game/');
 };
 open();app.on('activate',()=>{if(!BrowserWindow.getAllWindows().length)open();});
});
app.on('window-all-closed',()=>{if(process.platform!=='darwin')app.quit();});
