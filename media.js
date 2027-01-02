'use strict';
// Device access is requested only by explicit controls. Late streams are released on arrival.
const Studio=(()=>{
const types={camera:'Camera',microphone:'Microphone',notifications:'Notifications',storage:'Persistent storage'};
 const last={camera:'prompt',microphone:'prompt',notifications:'prompt',storage:'prompt'};
 const watched={},pending=new Set();
 let session=null,recording=null,sequence=0;
 const command=(id,html,cls='secondary',extra='')=>btn('media',id,html,cls,'',extra);
 const stop=stream=>stream?.getTracks().forEach(track=>track.stop());
 const available=()=>typeof navigator.mediaDevices?.getUserMedia==='function';
 function reason(e,kind){
  const name=types[kind]||'Device';
  if(!window.isSecureContext)return 'Use HTTPS or localhost for '+name.toLowerCase()+'. Check the browser’s site settings after reopening.';
  if(['NotAllowedError','SecurityError'].includes(e?.name))return name+' was blocked. Open browser site settings, choose Allow for this site and try again.';
  if(e?.name==='NotFoundError'||e?.name==='OverconstrainedError')return 'No matching '+name.toLowerCase()+' found. Check your device and the browser’s site settings.';
  if(e?.name==='NotReadableError')return name+' is busy. Close other apps using it and try again.';
  if(e?.name==='NotSupportedError')return name+' is unavailable in this browser. Try an updated browser over HTTPS.';
  return name+' could not start. Check browser and device permissions, then try again.';
 }
 function checkDevice(){
  if(!window.isSecureContext||!available())throw new DOMException('Unavailable','NotSupportedError');
 }
 function problem(e,kind){
  if(e?.name==='NotAllowedError')last[kind]='denied';
  const message=reason(e,kind);toast(message);refresh();return message;
 }
 function tools(){
  return `<div class="voice" data-voice><input type="hidden" name="audio">
   <div class="row wrap">${command('record',icon('mic',16)+'Record Voice Note','secondary record')}
   ${command('stop',icon('stop',14)+'Stop','danger stop','hidden')}
   <span class="voice-status" role="status"></span>
   ${command('clearVoice','Clear','text-btn clear-voice','hidden')}</div>
   <audio hidden controls preload="metadata" aria-label="Voice note preview"></audio></div>`;
 }
 function playback(value){
  if(!value||!/^data:audio\/[\w.+-]+(?:;[^,]*)?;base64,/i.test(value))return '';
  return `<audio class="audio" aria-label="Voice note" controls preload="metadata" src="${esc(value)}"></audio>`;
 }
 function cameraMarkup(){
  return `<div class="dialog-head between"><h2 id="camera-title">Take Photo</h2>${ib('media','cancelCamera','close','Close camera')}</div>
  <div class="dialog-body stack"><div class="lens">
  <video muted autoplay playsinline aria-label="Live camera preview"></video>
  <img hidden alt="Captured photo"><span class="camera-hint" role="status">Connecting to your camera…</span>
  <canvas hidden></canvas></div>
  <div class="camera-live row wrap">${command('flipCamera',icon('repost',17)+'Flip Camera')}${command('capture',icon('camera')+'Capture','primary','disabled')}</div>
  <div class="camera-review row wrap" hidden>${command('retake','Retake')}${command('usePhoto',icon('check',17)+'Use Photo','primary')}</div>
  <label class="file-btn fallback">${icon('image',16)}Use device camera or choose a photo<input aria-label="Device camera or photo file" type="file" accept="image/*" capture="environment" data-fallback></label>
  <small>Photos stay on this device. The camera turns off after capture or when you close this window.</small></div>`;
 }
 function haltCamera(){
  if(!session)return;
  session.ticket++;stop(session.stream);session.stream=null;
  $('video',session.el).srcObject=null;
  $('[data-id="capture"]',session.el).disabled=true;
 }
 function closeCamera(){
  if(!session)return;
  const {el}=session;haltCamera();session=null;
  if($('#toast',el))document.body.append($('#toast',el));
  if(el.open)el.close();el.innerHTML='';
 }
 function state(s,text='',photo=''){
  const live=$('.camera-live',s.el),review=$('.camera-review',s.el),img=$('img',s.el);
  s.photo=photo;live.hidden=!!photo;review.hidden=!photo;img.hidden=!photo;
  if(photo)img.src=photo;else img.removeAttribute('src');
  const hint=$('.camera-hint',s.el);hint.textContent=text;hint.hidden=!text;
  $('video',s.el).hidden=!!photo;
 }
 async function start(){
  const s=session;if(!s)return;
  haltCamera();const ticket=s.ticket;
  const video=$('video',s.el),capture=$('[data-id="capture"]',s.el);
  state(s,'Connecting to your camera…');
  try{
   checkDevice();
   const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:s.facing},audio:false});
   if(s!==session||ticket!==s.ticket){stop(stream);return}
   s.stream=stream;last.camera='granted';refresh();
   video.muted=true;video.srcObject=stream;
   await video.play();
   if(s!==session||ticket!==s.ticket)return;
   const ready=()=>{
    if(session!==s||ticket!==s.ticket||!video.videoWidth)return;
    capture.disabled=false;state(s);
    video.classList.toggle('mirror',s.facing==='user');
   };
   video.onloadeddata=ready;video.onplaying=ready;ready();
   stream.getVideoTracks()[0]?.addEventListener('ended',()=>{
    if(s===session&&s.ticket===ticket){haltCamera();state(s,'Camera stopped. Use Flip Camera to retry or choose a photo.')}
   });
  }catch(e){
   if(s!==session||ticket!==s.ticket)return;
   haltCamera();state(s,problem(e,'camera'));
  }
 }
 function openCamera(target){
  if(recording){toast('Stop recording before taking a photo.');return}
  closeCamera();
  const el=$('#camera');el.innerHTML=cameraMarkup();
  session={target,el,facing:'environment',photo:'',ticket:0,stream:null};
  el.oncancel=e=>{e.preventDefault();closeCamera()};
  el.onclick=e=>{if(e.target===el&&e.clientX!=null){
   const r=el.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeCamera();
  }};
  el.showModal();return start();
 }
 function drawFrame(s,source,w,h){
  if(!w||!h)throw Error('No frame yet');
  const canvas=$('canvas',s.el),ratio=Math.min(1,800/Math.max(w,h));
  canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
  const context=canvas.getContext('2d');context.drawImage(source,0,0,canvas.width,canvas.height);
  return canvas;
 }
 function capture(){
  const s=session;if(!s?.stream)return;
  const video=$('video',s.el);
  try{
   const canvas=drawFrame(s,video,video.videoWidth,video.videoHeight);
   haltCamera();
   state(s,'',uploadJPEG(canvas,s.target));
  }catch{haltCamera();state(s,'Unable to capture a frame. Try Flip Camera or choose a photo.')}
 }
 async function fallback(input){
  const s=session,file=input.files[0];if(!s||!file)return;
  haltCamera();const ticket=s.ticket;
  state(s,'Preparing photo…');
  try{
   if(!file.type.startsWith('image/')||file.size>20000000)throw Error('Invalid photo');
   const image=await createImageBitmap(file);
   try{
    if(session===s&&ticket===s.ticket)state(s,'',uploadJPEG(drawFrame(s,image,image.width,image.height),s.target));
   }finally{image.close()}
  }catch{if(session===s&&ticket===s.ticket)state(s,'Choose a readable photo up to 20 MB.')}
  finally{input.value=''}
 }
 function usePhoto(){
  const s=session;if(!s?.photo)return;
  const box=s.target;
  if(!box.isConnected){closeCamera();toast('Reopen the composer to take another photo.');return}
  const url=$('[name=imageUrl]',box);if(url){clearTimeout(url.delay);url.value=''}
  delete box.dataset.loading;$('[data-photo]',box).value='';
  $('[name=upload]',box).value=s.photo;preview(box,s.photo);closeCamera();
 }

const limit=60;
 function resetVoice(box,value=''){
  const player=$('audio',box);player.pause();
  if(value)player.src=value;else player.removeAttribute('src');
  player.hidden=!value;$('[name=audio]',box).value=value;
  $('.clear-voice',box).hidden=!value;$('.stop',box).hidden=true;
  $('.record',box).hidden=!!value;$('.voice-status',box).textContent=value?'Voice note ready':'';
  box.classList.remove('recording');delete box.dataset.loading;
 }
 function cancelVoice(){
  const r=recording;if(!r)return;
  recording=null;clearInterval(r.timer);
  try{if(r.device?.state==='recording')r.device.stop()}catch{}finally{stop(r.stream)}
  resetVoice(r.box);
 }
 function stopVoice(){
  const r=recording;if(!r)return;
  if(!r.device)return cancelVoice();
  clearInterval(r.timer);r.box.classList.remove('recording');
  $('.stop',r.box).hidden=true;$('.voice-status',r.box).textContent='Preparing audio…';
  try{if(r.device.state!=='inactive')r.device.stop()}
  catch{cancelVoice();toast('Unable to finish this recording. Please try again.')}
  finally{stop(r.stream)}
 }
 function finish(r){
  if(r!==recording)return;
  clearInterval(r.timer);stop(r.stream);
  const type=r.device.mimeType||r.chunks[0]?.type||'audio/webm';
  const blob=new Blob(r.chunks,{type});
  if(!blob.size||blob.size>r.budget){
   cancelVoice();toast(!blob.size?'No audio received. Try recording again.':'This recording is too large. Try a shorter note.');return;
  }
  const reader=new FileReader();
  reader.onload=()=>{
   if(recording!==r)return;
   recording=null;resetVoice(r.box,reader.result);
  };
  reader.onerror=()=>{if(r===recording){cancelVoice();toast('Could not prepare the recording.')}};
  reader.readAsDataURL(blob);
 }
 async function record(box){
  if(recording||session)return;
  const direct=box.closest?.('form')?.dataset.form==='dmSend';
  const r=recording={box,chunks:[],bytes:0,budget:direct?449900:1000000};
  box.dataset.loading='voice';
  const status=$('.voice-status',box);
  $('.record',box).hidden=true;$('.stop',box).hidden=false;
  status.textContent='Waiting for microphone…';
  try{
   checkDevice();
   if(typeof MediaRecorder==='undefined')throw new DOMException('Unavailable','NotSupportedError');
   const stream=await navigator.mediaDevices.getUserMedia({audio:true});
   if(recording!==r){stop(stream);return}
   r.stream=stream;last.microphone='granted';refresh();
   const format=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(m=>MediaRecorder.isTypeSupported?.(m));
   const config={audioBitsPerSecond:32000};if(format)config.mimeType=format;
   r.device=new MediaRecorder(stream,config);
   r.device.ondataavailable=e=>{
    if(recording!==r||!e.data.size)return;
    r.chunks.push(e.data);r.bytes+=e.data.size;
    if(r.bytes>r.budget*.85&&r.device.state==='recording')stopVoice();
   };
   r.device.onerror=e=>{if(r===recording){cancelVoice();problem(e.error,'microphone')}};
   r.device.onstop=()=>finish(r);
   const started=Date.now();
   const tick=()=>{
    const t=Math.floor((Date.now()-started)/1000);
    status.textContent=`Recording · ${pad(Math.floor(t/60))}:${pad(t%60)} / 01:00`;
    if(t>=limit)stopVoice();
   };
   r.device.start(1000);box.classList.add('recording');r.timer=setInterval(tick,250);tick();
  }catch(e){if(recording===r){cancelVoice();problem(e,'microphone')}}
 }
 function privacy(){
  return `<section class="panel block stack privacy" data-privacy>
   ${heading(icon('shield',20)+'Permissions &amp; Privacy',ib('media','refresh','repost','Refresh statuses'))}
   <p class="muted">You decide what to enable. Access checks briefly open the device and release it immediately.</p>
   ${Object.entries(types).map(([key,title])=>`<div class="permission-row"><div class="grow"><h3>${title}</h3><span class="tag slate" data-perm="${key}">Checking…</span></div>${command(key,key==='storage'?'Request storage':key==='notifications'?'Enable':'Check access','secondary',`aria-label="Request ${title}"`)}</div>`).join('')}
   <small class="storage-estimate">Checking storage estimate…</small>
   ${command('test',icon('bell',16)+'Send Test Notification')}
   <small>Storage estimates cover this site. The localStorage limit can be much smaller. File uploads use the standard file picker and need no separate browser permission.</small>
   <small>To change a blocked permission, open the site controls next to the address bar, choose Site settings, then allow the device. Camera, microphone and notifications work best on HTTPS or localhost.</small>
  </section>`;
 }
 async function inspect(key){
  if(!window.isSecureContext)return 'unsupported';
  if(key==='storage'){
   if(!navigator.storage?.persist)return 'unsupported';
   try{if(await navigator.storage.persisted?.())return 'granted'}catch{}
   return last.storage==='denied'?'denied':'prompt';
  }
  if(key==='notifications'){
   if(typeof Notification==='undefined'||!Notification.requestPermission)return 'unsupported';
   return Notification.permission==='default'?'prompt':Notification.permission;
  }
  if(!available())return 'unsupported';
  try{
   if(!watched[key]){
    watched[key]=await navigator.permissions.query({name:key});
    watched[key].onchange=()=>refresh();
   }
   return watched[key].state;
  }catch{return last[key]}
 }
 async function refresh(){
  const panels=$$('[data-privacy]');if(!panels.length)return;
  const run=++sequence;
  await Promise.all(Object.keys(types).map(async key=>{
   const status=await inspect(key);
   if(sequence!==run)return;
   for(const box of panels){
    const label=$(`[data-perm="${key}"]`,box);
    label.textContent=status[0].toUpperCase()+status.slice(1);
    label.className='tag '+({granted:'green',prompt:'gold',denied:'rose',unsupported:'slate'})[status];
    $(`[data-id="${key}"]`,box).disabled=pending.has(key);
   }
  }));
  let message='This browser does not expose a site storage estimate.';
  try{
   const {usage,quota}=await navigator.storage.estimate();
   const mb=b=>(b/1048576).toFixed(2);
   if(Number.isFinite(usage)&&Number.isFinite(quota))message=`${mb(usage)} MB used · ${mb(Math.max(0,quota-usage))} MB available · ${mb(quota)} MB total`;
  }catch{}
  if(sequence===run)for(const panel of panels)$('.storage-estimate',panel).textContent=message;
 }
 async function request(key){
  if(pending.has(key))return;
  pending.add(key);
  try{
   if(!window.isSecureContext)throw new DOMException('Requires HTTPS','SecurityError');
   if(key==='notifications'){
    if(typeof Notification==='undefined'||!Notification.requestPermission)throw new DOMException('Unavailable','NotSupportedError');
    const v=await Notification.requestPermission();
    last[key]=v==='default'?'prompt':v;
   }else if(key==='storage'){
    if(!navigator.storage?.persist)throw new DOMException('Unavailable','NotSupportedError');
    last.storage=await navigator.storage.persist()?'granted':'denied';
   }else{
    checkDevice();
    const stream=await navigator.mediaDevices.getUserMedia(key==='camera'?{video:true}:{audio:true});
    stop(stream);last[key]='granted';
   }
   if(last[key]==='denied')toast(key==='storage'?'The browser kept best-effort storage. Your existing data was left intact.':reason({name:'NotAllowedError'},key));
   else toast(types[key]+(last[key]==='granted'?' access granted.':' permission left unchanged.'));
  }catch(e){problem(e,key)}
  finally{pending.delete(key);refresh()}
 }
 async function testNotification(){
  if(!window.isSecureContext||typeof Notification==='undefined')return toast(reason({name:'NotSupportedError'},'notifications'));
  if(Notification.permission!=='granted')return toast(Notification.permission==='denied'?reason({name:'NotAllowedError'},'notifications'):'Enable notifications first, then send a test.');
  const title='StudyHub · JUET Guna',options={body:'Your test notification is working.',tag:'studyhub-test'};
  try{
   const registration=await navigator.serviceWorker?.getRegistration();
   if(registration?.active&&registration.showNotification){
    await registration.showNotification(title,options);toast('Test notification sent.');return;
   }
  }catch{/* Fall back to the desktop API. */}
  try{new Notification(title,options);toast('Test notification sent.')}
  catch(e){problem(e,'notifications')}
 }
 function action(id,el){
  if(Object.hasOwn(types,id))return request(id);
  switch(id){
   case 'refresh':return refresh();
   case 'test':return testNotification();
   case 'openCamera':return openCamera(el.closest('.photo-field'));
   case 'cancelCamera':return closeCamera();
   case 'flipCamera':if(session){session.facing=session.facing==='environment'?'user':'environment';return start()}break;
   case 'capture':return capture();
   case 'retake':if(session)return start();break;
   case 'usePhoto':return usePhoto();
   case 'record':return record(el.closest('[data-voice]'));
   case 'stop':return stopVoice();
   case 'clearVoice':return resetVoice(el.closest('[data-voice]'));
  }
 }
 function dispose(){closeCamera();cancelVoice()}
 function pause(){
  if(session&&!session.photo){haltCamera();state(session,'Camera paused. Use Flip Camera to start it again or choose a photo.')}
  if(recording)stopVoice();
 }
 function init(){
  window.addEventListener('pagehide',dispose);
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',()=>document.hidden?pause():refresh());
  $('#camera').addEventListener('close',()=>{if(session&&!session.el.open)closeCamera()});
 }
 return {init,action,tools,playback,privacy,refresh,dispose,pause,fallback,cameraMarkup,active:()=>!!session};

})();
