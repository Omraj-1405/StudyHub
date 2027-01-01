'use strict';
const Vault=(()=>{
 const findNote=id=>find(data.notes,id);
 const permitted=n=>!!n&&(mine(n.author)||(live()&&me().isCreator===true));
 const gone=()=>['Study resource',blank('Material unavailable','It may have been removed by its uploader or the Creator.')];
 function filter(){
  const ids=[...new Set(Academics.noteList().map(n=>n.author))].filter(id=>who(id));
  if(!ids.includes(ui.uploader))ui.uploader='';
  const option=id=>`<option value="${esc(id)}" ${ui.uploader===id?'selected':''}>${esc(who(id).name)}${mine(id)?' (you)':''}</option>`;
  return `<label>Uploaded by<select name="uploader"><option value="">All uploaders</option>${ids.sort((a,b)=>who(a).name.localeCompare(who(b).name)).map(option).join('')}</select></label>`;
 }
 function byline(n){
  const u=who(n.author);
  const person=u?peerName(u):'<small>Former student</small>';
  return `<div class="vault-credit"><small>Uploaded by</small>${person}</div>`;
 }
 function downloadBtn(n){
  if(n.file)return btn('download',n.id,icon('download',16)+'Download '+VaultFiles.type(n.file.name).toUpperCase(),'primary');
  return ib('download',n.id,'download','Download notes as text');
 }
 function tools(n){
  return `${ib('share','vault/'+n.id,'share','Share material')}${permitted(n)?ib('vault','remove:'+n.id,'trash','Delete material','remove-material'):''}`;
 }
 function fileInfo(n){
  return n.file?`<div class="vault-file">${icon('vault',18)}<span>${esc(n.file.name)}</span><small>${VaultFiles.sizeLabel(n.file.size)}</small></div>`:'';
 }
 function card(n){
  const url=SharedLinks.safe(n.url);
  return `<article class="panel block note stack">
   <div class="between"><div class="row wrap">${tag(n.subject)}${tag(n.type,'slate')}</div>${ib('saveNote',n.id,'bookmark','Bookmark',me().saved.includes(n.id)?'engaged':'')}</div>
   <h3>${esc(n.title)}</h3>${fileInfo(n)}
   ${n.text?`<p class="clip muted">${esc(n.text)}</p>`:''}${url?SharedLinks.card(url):''}
   <div class="between vault-by">${byline(n)}${btn('noteUp',n.id,icon('upvote',16)+(n.base+n.ups.length),n.ups.includes(data.active)?'up':'text-btn','Upvote resource')}</div>
   <div class="row wrap vault-actions">${btn('resource',n.id,icon('vault',16)+'Open','secondary')}${downloadBtn(n)}${tools(n)}</div>
  </article>`;
 }
 function results(){
  const list=Academics.noteList().filter(n=>(!ui.uploader||ui.uploader===n.author)&&Academics.matchNote(n));
  return list.map(card).join('')||blank('No matching resources','Try another uploader or choose All semesters to browse the full Vault.');
 }
 function details(id){
  const n=findNote(id);if(!n)return gone();
  return ['Study resource',`<div class="stack">
    <div class="row wrap">${tag(n.subject)}${tag(n.type,'slate')}</div><h2>${esc(n.title)}</h2>
    <div class="between wrap">${byline(n)}${n.time?timeLabel(n.time):''}</div>
    ${fileInfo(n)}${n.text?`<div class="copy">${rich(n.text)}</div>`:''}${SharedLinks.card(n.url)}
    <div class="row wrap vault-actions">${n.file?downloadBtn(n):btn('download',id,icon('download')+'Download text','secondary')}${tools(n)}</div>
    ${n.file?'<small>Shared by a student. Open only files you trust and keep macros disabled.</small>':''}
   </div>`];
 }
 function formView(){
  const content=field('Title','title','','required maxlength="120" placeholder="e.g. Data Structures revision slides"')+
   `<div class="two form-grid">${select('Subject','subject',Campus.subjectsForForm(),ui.subject)}${select('Type','type',types,ui.type)}</div>
   <div class="vault-picker stack tight">
    <label class="file-btn">${icon('upload',17)}Choose PDF, slides or text
     <input id="textFile" type="file" aria-label="Choose study material" accept=".pdf,.ppt,.pptx,.txt,.md,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/plain,text/markdown"></label>
    <small>PDF, PPT or PPTX up to 6 MiB. TXT and MD import as text up to 60 KB.</small>
    <div id="attachment-info" aria-live="polite"></div>
   </div>`+
   field('Source link (optional)','url','','placeholder="Paste a web, Reel or Drive link" maxlength="1500" inputmode="url"')+
   area('Description or study text','text','','rows="4" maxlength="60000" placeholder="What does this cover?"')+
   `<small>${live()?'Anyone with a completed StudyHub account can open this material and see your name, even if your profile is private.':'Local demo · Materials stay on this browser.'} Add a file, link or text.</small>`;
  return ['Upload/Add Resource',form('newNote',content,'Add resource')];
 }
 function clearFile(){
  const input=$('#textFile',modal);
  if(input){input.value='';delete input.dataset.loading}
  const info=$('#attachment-info',modal);if(info)info.innerHTML='';
 }
 async function picked(input){
  const file=input.files?.[0],info=$('#attachment-info',input.form);
  if(!file){clearFile();return}
  const token=uid();
  try{
   if(/\.(txt|md)$/i.test(file.name)){
    if(file.size>60000)throw Error('Choose a TXT or MD file up to 60 KB.');
    input.dataset.loading=token;
    const body=await file.text();
    if(input.dataset.loading!==token)return;
    input.form.elements.namedItem('text').value=body;
    input.value='';info.innerHTML='<small>Imported into the study text field.</small>';
   }else{
    delete input.dataset.loading;
    const meta=VaultFiles.check(file);
    info.innerHTML=`<div class="row">${fileInfo({file:meta})}${ib('vault','clear','close','Remove attachment')}</div>`;
   }
   const title=input.form.elements.namedItem('title');
   if(!title.value.trim())title.value=file.name.replace(/\.[^.]+$/,'').slice(0,120);
  }catch(err){
   if(input.dataset.loading&&input.dataset.loading!==token)return;
   clearFile();toast(err.message||'Unable to read the selected file.');
  }finally{if(input.dataset.loading===token)delete input.dataset.loading}
 }
 function resetFilters(){
  Object.assign(ui,{type:'All',subject:'All',noteQuery:'',uploader:'',starred:false});
 }
 function canSubmit(formEl,n){
  const file=formEl.querySelector('#textFile')?.files?.[0];
  if(file){void upload(formEl,n,file);return false}
  if(n.text||n.url)return true;
  toast('Add a document, source link or study text.');return false;
 }
 async function upload(formEl,n,file){
  if(formEl.dataset.loading)return;
  const remote=live(),dialog=overlay,actor=data.active;
  const submit=$('[type=submit]',formEl);
  const original=submit?.textContent;
  formEl.dataset.loading='yes';
  if(submit){submit.disabled=true;submit.textContent='Saving file…'}
  try{
   const {meta,bytes}=await VaultFiles.read(file);
   if(overlay!==dialog||data.active!==actor||live()!==remote)return;
   n.file=meta;
   if(remote){
    if(navigator.onLine===false)throw Error('Reconnect before uploading your file.');
    await CampusStore.publishAttachment(n,bytes);
   }else{
    if(volatile)throw Error('Browser storage is unavailable. Please enable site storage for this demo.');
    await VaultFiles.local('put',n.id,bytes);
    if(live()||actor!==data.active||overlay!==dialog){await VaultFiles.local('delete',n.id);return}
    data.notes.unshift(n);
    if(!save()){await VaultFiles.local('delete',n.id);return}
   }
   if(actor!==data.active||live()!==remote)return;
   if(overlay===dialog){
    resetFilters();closeAll();rememberView();
    if(remote)CampusStore.state()?.refresh();else draw();
   }
   toast('Study material added.');
  }catch(err){
   if(dialog===overlay)toast(err.name==='QuotaExceededError'?'Storage is full. Try a smaller file or share a link.':
    err.code?'Couldn’t save the file. Check your connection and try again.':err.message||'Couldn’t add the file.');
  }finally{
   delete formEl.dataset.loading;
   if(submit){submit.disabled=false;submit.textContent=original}
  }
 }
 function confirmView(id){
  const n=findNote(id);if(!permitted(n))return gone();
  return ['Delete material?',`<div class="stack"><h3>${esc(n.title)}</h3>${byline(n)}
   <p>This removes the material${n.file?' and its file':''} from the Vault for everyone. This cannot be undone.</p>
   <div class="form-end">${btn('close','','Cancel','secondary')}${btn('vault','confirm:'+id,'Delete material','danger')}</div></div>`];
 }
 async function remove(id,el){
  const n=findNote(id),remote=live(),dialog=overlay,actor=data.active;
  if(!permitted(n)||dialog?.kind!=='deleteNote'||dialog.id!==id)return toast('You cannot delete this material.');
  if(el.disabled)return;
  el.disabled=true;
  try{
   if(remote){
    if(navigator.onLine===false)return toast('Reconnect to remove a material.');
    await CampusStore.removeNote(n);
   }else{
    data.notes=data.notes.filter(note=>note.id!==id);
    for(const p of data.people)p.saved=p.saved.filter(key=>key!==id);
    if(!save())return;
    if(n.file)await VaultFiles.local('delete',id);
   }
   if(data.active!==actor||remote!==live())return;
   if(overlay===dialog)closeAll();
   if(remote)CampusStore.state()?.refresh();else draw();
   toast('Material deleted.');
  }catch{toast('Unable to remove the material. Check your access and connection.')}
  finally{el.disabled=false}
 }
 function action(key,el){
  const [op,id]=key.split(':');
  if(op==='clear')return clearFile();
  if(op==='remove'&&permitted(findNote(id)))return openModal('deleteNote',id);
  if(op==='confirm')return remove(id,el);
  toast('Only the uploader or Creator can delete this material.');
 }
 return {filter,results,details,formView,picked,canSubmit,resetFilters,confirmView,action};
})();
