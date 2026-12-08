'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('sovereignSave',{
 read:()=>ipcRenderer.invoke('sovereign-save:read'),
 write:text=>typeof text==='string'&&text.length<=4096?ipcRenderer.invoke('sovereign-save:write',text):Promise.resolve(false)
});
