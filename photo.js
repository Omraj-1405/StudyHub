'use strict';
// Decode and crop locally. Only the final small JPEG is included in a profile save.
const Photo=(()=>{
 let session;
 function cancel(){
  if(!session)return;
  const {box,url,dialog}=session;
  session=null;delete box.dataset.loading;
  URL.revokeObjectURL(url);
  if(dialog.open)dialog.close();
  dialog.innerHTML='';
 }
 async function pick(input){
  const file=input.files[0];input.value='';
  if(!file)return;
  if(!file.type.startsWith('image/')||file.type==='image/svg+xml'||file.size>25*1024*1024)return toast('Choose a camera photo or image up to 25 MB.');
  cancel();
  const box=input.closest('.photo-field'),dialog=$('#crop'),img=new Image();
  const task=session={box,dialog,url:URL.createObjectURL(file)};
  box.dataset.loading='photo';
  try{
   img.src=task.url;await img.decode();
   if(session!==task)return;
   if(!box.isConnected||!modal.open)return cancel();
   dialog.innerHTML=`<div class="between dialog-head"><h2 id="crop-title">Adjust profile photo</h2>
    <button type="button" class="icon-btn" aria-label="Close cropper" data-dismiss>${icon('close')}</button></div>
    <div class="dialog-body stack">
    <canvas width="256" height="256" tabindex="0" aria-label="Drag or use arrow keys to position your photo"></canvas>
    <small>Drag or use the arrow keys to position your photo.</small>
    <label>Zoom<input type="range" min="1" max="4" value="1" step="0.01"></label>
    <div class="form-end"><button type="button" class="secondary" data-dismiss>Cancel</button>
    <button type="button" class="primary" data-use>Use photo</button></div></div>`;
   const canvas=$('canvas',dialog),ctx=canvas.getContext('2d'),slider=$('input',dialog);
   const cover=256/Math.min(img.naturalWidth,img.naturalHeight);
   let x=0,y=0,zoom=1,drag;
   const clamp=(v,max)=>Math.max(-max,Math.min(max,v));
   function paint(){
    const w=img.naturalWidth*cover*zoom,h=img.naturalHeight*cover*zoom;
    x=clamp(x,Math.max(0,(w-256)/2));y=clamp(y,Math.max(0,(h-256)/2));
    ctx.imageSmoothingQuality='high';ctx.fillStyle='#181c27';ctx.fillRect(0,0,256,256);
    ctx.drawImage(img,128-w/2+x,128-h/2+y,w,h);
   }
   function scale(){
    const next=+slider.value;
    x*=next/zoom;y*=next/zoom;zoom=next;paint();
   }
   slider.oninput=scale;
   canvas.onwheel=e=>{e.preventDefault();slider.value=zoom-Math.sign(e.deltaY)*.1;scale()};
   canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};
   };
   canvas.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const ratio=256/canvas.getBoundingClientRect().width;
    x+=ratio*(e.clientX-drag.x);y+=ratio*(e.clientY-drag.y);
    drag.x=e.clientX;drag.y=e.clientY;paint();
   };
   canvas.onlostpointercapture=()=>{drag=null};
   canvas.onkeydown=e=>{
    const delta={ArrowLeft:[-4,0],ArrowRight:[4,0],ArrowUp:[0,-4],ArrowDown:[0,4]}[e.key];
    if(!delta)return;
    e.preventDefault();x+=delta[0];y+=delta[1];paint();
   };
   dialog.oncancel=e=>{e.preventDefault();cancel()};
   for(const b of $$('[data-dismiss]',dialog))b.onclick=cancel;
   $('[data-use]',dialog).onclick=()=>{
    let url;
    for(const q of [.84,.72,.6,.48,.34]){
     url=canvas.toDataURL('image/jpeg',q);
     if(url.length<=119000)break;
    }
    if(!url.startsWith('data:image/jpeg;base64,')||url.length>119000){cancel();return toast('Choose a different photo. This image was too large.')}
    $('[name=upload]',box).value=url;
    const remove=$('[name=remove]',box.closest('form'));if(remove)remove.checked=false;
    preview(box,url);cancel();
   };
   paint();dialog.showModal();canvas.focus();
  }catch{
   if(session===task){cancel();toast('Unable to open this photo. Try a JPEG, PNG or WebP image.')}
  }
 }
 return {pick,cancel};
})();
