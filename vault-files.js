'use strict';
// Binary attachments never enter the campus listener or the localStorage profile.
// Eight parts fit in one atomic write together with the public catalogue entry.
const VaultFiles=(()=>{
 const partSize=768*1024,maxParts=8,limit=partSize*maxParts;
 const formats={pdf:'application/pdf',ppt:'application/vnd.ms-powerpoint',pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation'};
 const type=name=>String(name||'').split('.').at(-1).toLowerCase();
 const sizeLabel=n=>n>=1048576?(n/1048576).toFixed(2)+' MiB':Math.max(1,Math.ceil(n/1024))+' KB';
 function descriptor(value){
  const ext=type(value?.name);
  if(!Object.hasOwn(formats,ext)||!Number.isInteger(value?.size)||value.size<1||value.size>limit)return;
  const stem=String(value.name).slice(0,-ext.length-1).replace(/[\x00-\x1f\\/:*?"<>|\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,116);
  return {name:(stem||'StudyHub')+'.'+ext,size:value.size};
 }
 function validate(meta,bytes){
  if(!meta||bytes?.byteLength!==meta.size)throw Error('This file is incomplete. Choose it again or retry the download.');
  const head=(...prefix)=>prefix.every((b,i)=>bytes[i]===b),ext=type(meta.name);
  // Basic format checks on both upload and download. Files are never executed or converted to HTML.
  if(ext==='pdf'&&head(37,80,68,70,45)&&new TextDecoder().decode(bytes.subarray(-4096)).includes('%%EOF'))return;
  if(ext==='ppt'&&head(208,207,17,224,161,177,26,225)&&new TextDecoder('utf-16le').decode(bytes).includes('PowerPoint Document'))return;
  if(ext==='pptx'&&head(80,75,3,4)){
   const entries=new TextDecoder('latin1').decode(bytes);
   if(entries.includes('[Content_Types].xml')&&entries.includes('ppt/presentation.xml')&&!entries.includes('vbaProject.bin'))return;
  }
  throw Error('The file doesn’t match its format. Choose a valid PDF, PPT or PPTX file.');
 }
 function check(file){
  if(file.size>limit)throw Error('This file is over 6 MiB. Share a Drive or other file link instead.');
  const meta=descriptor(file);
  if(!meta)throw Error('Choose a non-empty PDF, PPT or PPTX file.');
  return meta;
 }
 async function read(file){
  const meta=check(file),bytes=new Uint8Array(await file.arrayBuffer());
  validate(meta,bytes);
  return {meta,bytes};
 }
 // Demo documents use browser storage only. The same file never gets copied to the live workspace.
 let opening;
 function database(){
  if(!opening)opening=new Promise((resolve,reject)=>{
   const req=indexedDB.open('studyhub-vault-demo-v1',1);
   req.onupgradeneeded=()=>req.result.createObjectStore('files');
   req.onerror=()=>reject(req.error);
   req.onsuccess=()=>{
    const db=req.result;
    db.onversionchange=()=>{db.close();opening=null};
    resolve(db);
   };
  }).catch(err=>{opening=null;throw err});
  return opening;
 }
 async function local(op,id,bytes){
  const db=await database();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('files',op==='get'?'readonly':'readwrite'),store=tx.objectStore('files');
   const req=op==='clear'?store.clear():op==='put'?store.put(bytes,id):store[op](id);
   tx.oncomplete=()=>resolve(req.result);
   tx.onabort=()=>reject(tx.error||Error('Local storage unavailable.'));
  });
 }
 function reset(){if(typeof indexedDB!=='undefined')local('clear').catch(()=>toast('Unable to clear demo attachments.'))}
 function saveAs(blob,filename){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=filename;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 }
 const loading=new Set();
 async function download(note){
  if(!note)return toast('This material is no longer available.');
  if(loading.has(note.id))return toast('Download already in progress.');
  if(!note.file){
   const source=[note.title,note.subject+' · '+note.type,'',note.text,SharedLinks.safe(note.url)].join('\n');
   saveAs(new Blob([source],{type:'text/plain;charset=utf-8'}),(note.title.replace(/[^a-z0-9_-]/gi,'-').slice(0,60)||'StudyHub')+'.txt');
   return toast('Resource text and source saved.');
  }
  const account=data.active,remote=live();
  try{
   loading.add(note.id);toast('Preparing '+note.file.name+'…');
   const meta=descriptor(note.file);
   if(!meta)throw Error('This attachment is invalid.');
   const bytes=remote?await CampusStore.readAttachment(note):await local('get',note.id);
   if(account!==data.active||remote!==live())return;
   validate(meta,bytes);
   saveAs(new Blob([bytes],{type:formats[type(meta.name)]}),meta.name);
   toast('Download started.');
  }catch{toast('Couldn’t download the complete file. Check your connection or reopen the Vault.')}
  finally{loading.delete(note.id)}
 }
 return {partSize,maxParts,limit,type,sizeLabel,descriptor,validate,check,read,local,reset,download};
})();
