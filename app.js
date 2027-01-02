'use strict';
// Shared rendering, URL validation and durable browser data.
const $=(sel,root=document)=>root.querySelector(sel);
const $$=(sel,root=document)=>[...root.querySelectorAll(sel)];
const main=$('#content'), modal=$('#modal'), KEY='studyhub.juet.v1';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nl=s=>esc(s).replace(/\n/g,'<br>');
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,9);
const find=(list,id)=>list.find(o=>o.id===id);
const flip=(a,x)=>a.includes(x)?a.splice(a.indexOf(x),1):a.push(x);
const contains=(s,q)=>s.toLowerCase().includes(q.toLowerCase().trim());
const fmt=(d,opts)=>new Date(d).toLocaleDateString('en-IN',opts);
const asDate=key=>new Date(key+'T12:00:00');
const byDate=(a,b)=>(a.date+a.time).localeCompare(b.date+b.time);
const relative=ms=>CampusTime.relative(ms);
function toast(msg){
 const el=$('#toast');
 if($('#camera')?.open)$('#camera').append(el);else if(modal.open)modal.append(el);else document.body.append(el);
 el.textContent=msg;el.classList.add('show');
 clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),3200);
}
let data,previous='',volatile=false;
// Corrupt demo data must never prevent a Firebase account from starting.
// Keep the original value untouched so it can be recovered separately.
function parseDemo(raw){
 try{
  const d=JSON.parse(raw);
  if(!d||typeof d.active!=='string'||!['people','posts','threads','notes','items','cards'].every(k=>Array.isArray(d[k])))return null;
  const u=d.people.find(p=>p?.id===d.active);
  if(!u||typeof u.name!=='string'||!u.links||!['courses','events','friends','labs','cards','saved'].every(k=>Array.isArray(u[k])))return null;
  for(const p of d.posts)for(const [i,r] of (p.replies||[]).entries())r.id??='reply'+i;
  // Older demo saves recorded accepted friends on the demo owner's card only.
  // Repair the sample accounts in memory. Firebase relationships never use this code.
  const sample=d.people.find(p=>p.id==='om');
  for(const friendId of sample?.friends||[]){
   const peer=d.people.find(p=>p.id===friendId);
   if(!peer||peer===sample||!Array.isArray(peer.friends)||peer.friends.includes(sample.id))continue;
   const pair=r=>(r.from===sample.id&&r.to===friendId)||(r.from===friendId&&r.to===sample.id);
   if(d.dmBlocks?.some(pair)||d.requests?.some(r=>r.status==='pending'&&pair(r)))continue;
   peer.friends.push(sample.id);
  }
  return d;
 }catch{return null}
}
try{
 previous=localStorage.getItem(KEY)||'';
 const earlier=!previous&&localStorage.getItem('studyhub_juet_guna_os_v5');
 data=previous?parseDemo(previous):earlier?fromEarlierVersion(earlier):seed();
 if(!data)throw Error('Invalid local account data');
}catch{
 previous='';data=seed();volatile=true;
 toast('Local data is unavailable. Your original storage has been left intact.');
}
const who=id=>find(data.people,id), me=()=>who(data.active);
const post=id=>data.posts.find(p=>p.id===id&&Campus.allowed(p)), thread=id=>find(data.threads,id);
const mine=id=>data.active===id, isFriend=id=>me().friends.includes(id);
const score=o=>o.base+Object.values(o.votes).reduce((a,b)=>a+b,0);
const ownPosts=id=>data.posts.filter(p=>p.author===id&&Campus.allowed(p));
function karma(id){
 const contributions=data.threads.flatMap(t=>[t,...t.comments]).filter(c=>c.author===id);
 return who(id).karma+ownPosts(id).reduce((a,p)=>a+p.hearts.length,0)+contributions.reduce((a,c)=>a+score(c),0)+data.notes.filter(n=>n.author===id).reduce((a,n)=>a+n.ups.length,0);
}
const live=()=>typeof Cloud!=='undefined'&&Cloud.live();
function save(){
 if(live())return Cloud.persist();
 if(volatile)return true;
 try{const json=JSON.stringify(data);localStorage.setItem(KEY,json);previous=json;return true}
 catch{if(previous)data=parseDemo(previous)||data;toast('Storage is full. Try a smaller image or remove an old upload.');return false}
}
if(!previous&&!volatile)save();
// View preferences are per account. Date-sensitive choices reset on the next day.
const defaults=()=>({feed:'For You',directory:'All Students',peerQuery:'',sort:'For You',channel:'All',subject:'All',type:'All',noteQuery:'',uploader:'',noteScope:'My semester',starred:false,lab:'All',card:0,deck:[],date:dateKey(),item:'All',itemQuery:'',marketTab:'Browse',marketQuery:'',marketSort:'Newest first',marketCategory:'All',marketThread:'',marketCount:12,marketLimit:40,day:(new Date().getDay()+6)%7});
let ui=defaults(), current='dashboard', overlay=null, backStack=[], collapsed=new Set(), paletteIndex=0, otp=null;
function rememberView(){
 if(volatile||live())return;
 try{
  const key=KEY+'.views',views=JSON.parse(localStorage.getItem(key)||'{}');
  views[data.active]={day:dateKey(),state:ui};localStorage.setItem(key,JSON.stringify(views));
 }catch{toast('Storage is full. View preferences could not be saved. Free some space and try again.')}
}
function restoreView(){
 ui=defaults();
 if(volatile||live())return;
 try{
  const current=JSON.parse(localStorage.getItem(KEY+'.views')||'{}')[data.active];
  if(current?.day===dateKey()&&current.state){
   const restored={...ui,...current.state};
   if(restored.feed==='Friends Only')restored.feed='Friends';
   if(restored.sort==='Hot')restored.sort='For You';
   if(restored.sort==='New')restored.sort='Latest';
   if(['For You','Latest','Friends','Bookmarks'].includes(restored.feed)&&Object.keys(ui).every(k=>typeof restored[k]===typeof ui[k])&&Array.isArray(restored.deck)&&
      ['For You','Latest','Friends','Top','Bookmarks'].includes(restored.sort)&&restored.day>=0&&restored.day<7&&Number.isInteger(restored.day)&&
      /^\d{4}-\d\d-\d\d$/.test(restored.date)&&!isNaN(asDate(restored.date)))ui=restored;
  }
 }catch{/* Invalid preferences can safely be ignored. */}
}
restoreView();
function normalise(raw){return SharedLinks.normalise(raw)}
function external(href,inner,title,cls=''){
 href=SharedLinks.safe(href);if(!href)return '';
 return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" class="${cls}" aria-label="${esc(title)}" title="${esc(title)}">${inner}</a>`;
}
function socials(u,cls=''){
 if(Campus.locked(u))return '';
 return `<div class="social ${cls}">${Object.entries(services).map(([k,[name,home]])=>external(u.links[k]||home,icon(k,16),u.links[k]?`${u.name} · ${name}`:`${name} · ${k==='portfolio'?'portfolio hosting':'platform home'} (profile not set)`)).join('')}</div>`;
}
function btn(action,id,html,cls='',label='',extra=''){
 return `<button type="button" class="${cls}" data-action="${action}" data-id="${esc(id)}" ${label?`title="${esc(label)}" aria-label="${esc(label)}"`:''} ${extra}>${html}</button>`;
}
const ib=(action,id,i,label,cls='')=>btn(action,id,icon(i),`icon-btn ${cls}`,label);
const addBtn=(id,label)=>btn('open',id,icon('plus',17)+label,'primary');
const tag=(text,color='blue')=>`<span class="tag ${color}">${esc(text)}</span>`;
const blank=(label,hint='')=>`<div class="empty">${icon('search',24)}<strong>${esc(label)}</strong>${esc(hint)}</div>`;
const opts=(arr,val)=>arr.map(a=>`<option ${String(a)===String(val)?'selected':''} value="${esc(a)}">${esc(a)}</option>`).join('');
function tabs(key,arr,active,cls=''){
 return `<div class="tabs ${cls}">${arr.map((a,i)=>btn('choose',key+':'+a,esc(a),a===active?'selected':'','',`aria-pressed="${a===active}"`)).join('')}</div>`;
}
const field=(label,name,value='',attr='')=>`<label>${esc(label)}<input name="${name}" value="${esc(value)}" ${attr}></label>`;
const area=(label,name,value='',attr='')=>`<label>${label}<textarea name="${name}" ${attr}>${esc(value)}</textarea></label>`;
const select=(label,name,arr,val)=>`<label>${label}<select name="${name}">${opts(arr,val)}</select></label>`;
const form=(kind,content,submit,id='')=>`<form data-form="${kind}" data-id="${esc(id)}" class="stack">${content}<div class="form-end">${btn('close','', 'Cancel','secondary')}<button class="primary" type="submit">${submit}</button></div></form>`;
const searchBox=(key,placeholder)=>`<label class="searchbox">${icon('search')}<input data-search="${key}" type="search" aria-label="${placeholder}" placeholder="${placeholder}" value="${esc(ui[key])}"></label>`;
const heading=(name,side='')=>`<div class="between section-head"><h2>${name}</h2>${side}</div>`;
const timeLabel=value=>{
 const t=CampusTime.ms(value);
 if(!t||!Number.isFinite(new Date(t).getTime()))return '';
 return `<time data-since="${t}" datetime="${new Date(t).toISOString()}" title="${esc(new Date(t).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'}))} IST">${relative(t)}</time>`;
};
const peerName=u=>btn('peer',u.id,esc(u.name)+Campus.badge(u),'person-name');
function avatar(u,size=40){
 const initials=u.name.trim().split(/\s+/).slice(0,2).map(a=>a[0]).join('').toUpperCase();
 const color=['#3e7df1','#ac61b3','#138c9f','#d16454','#9666d8','#3e9471','#6478ad','#ad6569','#64863e'][u.portrait??0];
 let body=esc(initials);
 if(!Campus.locked(u)&&u.photo)body=`<img src="${esc(u.photo)}" alt="">`;
 else if(u.portrait!=null){
 const i=u.portrait, long=[1,3,5,7].includes(i), skin=['#d99c71','#f1bf91','#b8754d','#df9a65'][i%4];
 body=`<svg aria-hidden="true" width="100%" height="100%" viewBox="0 0 64 64"><path fill="white" opacity=".23" d="M0 0h64v64H0z"/>
 ${long?'<rect x="11" y="6" width="42" height="54" rx="21" fill="#2b1d28"/>':''}
 <path d="M5 68q2-19 27-20t27 20" fill="${['#24395b','#f7dbbd','#262039','#642147','#12394d'][i%5]}"/>
 <path d="M25 41h14v10q-6 9-14 0z" fill="${skin}"/><ellipse cx="32" cy="30" rx="17" ry="19" fill="${skin}"/>
 <path d="${long?'M13 35C8 1 31 4 32 7 46 4 54 16 50 36Q40 28 36 15 25 27 13 28Z':'M15 34Q6 15 17 13C13 5 36 1 46 7l-3 3q13 3 6 22l-6-13q-10 6-23 3Z'}" fill="#251e28"/>
 <path fill="none" stroke="#38202a" stroke-width="2" stroke-linecap="round" d="M24 30v2m15-2v2m-11 7q4 4 8 0"/>${i%3===2?'<g stroke="#282032" stroke-width="1.6" fill="none"><circle cx="24" cy="31" r="6"/><circle cx="40" cy="31" r="6"/><path d="M30 31h4"/></g>':''}</svg>`;
 }
 return btn('peer',u.id,body,'avatar',`Open ${u.name}’s profile`,`style="--size:${size}px;--avatar:${color}"`);
}
function author(u,sub='',size=40){
 return `<div class="author">${avatar(u,size)}<div class="identity">${peerName(u)}<small>${u.username?'@'+esc(u.username)+' · ':''}${sub||(Campus.locked(u)?'Private account':esc(u.branch)+' · Year '+esc(u.year))}</small></div></div>`;
}
const friendBtn=(id,compact=false)=>Campus.friendButton(id,compact);
function rich(s){
 return s.split('```').map((piece,i)=>{
  if(i%2)return `<pre><code>${esc(piece.replace(/^(cpp|c\+\+|js|javascript|python|sql|java|c)\s*\n/i,''))}</code></pre>`;
  // Parse code and link spans separately so Markdown cannot rewrite escaped URLs.
  const format=v=>nl(v).replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/(^|[\s>])(#[\w]+)/g,'$1<span class="hash">$2</span>');
  return piece.split(/(`[^`]+`)/g).map((v,j)=>j%2?'<code>'+esc(v.slice(1,-1))+'</code>':SharedLinks.richText(v,format)).join('');
 
 }).join('');
}
function shell(){
 const u=me();
 document.body.dataset.accent=u.accent;Campus.applyTheme();
 const group=(name,keys)=>`<div class="nav-group"><div class="eyebrow">${name}</div>${keys.map(k=>btn('nav',k,icon(k,19)+`<span>${esc(pages[k])}</span>`,current===k?'active':'','',current===k?'aria-current="page"':'')).join('')}</div>`;
 $('#rail').innerHTML=`<div class="brand">${btn('nav','dashboard','<img src="./assets/mark.svg" width="38" height="38" alt=""><span>StudyHub<small>Campus OS</small></span>')}${ib('drawer','','close','Close menu','mobile')}</div>
 <nav>${group('Workspace',['dashboard','feed','friends','messages','discuss'])}${group('Academics',['vault','labs','calendar','grades'])}${group('Campus',['lost','marketplace','rides','mess','profile'])}</nav>
 <div class="rail-card panel"><div class="between"><span class="eyebrow">JUET Guna ID</span>${icon('profile',17)}</div>${author(u,esc(u.branch)+' · '+esc(u.roll||'Year '+u.year),36)}${socials(u)}</div>`;
 $('#top').innerHTML=`${ib('drawer','','menu','Open menu','mobile')}<h1>${esc(pages[current])}</h1>
 ${btn('open','palette',icon('search',17)+'<span>Search StudyHub…</span><kbd>'+(navigator.platform.includes('Mac')?'⌘ K':'Ctrl K')+'</kbd>','trigger','Search StudyHub')}
 ${typeof Cloud==='undefined'?'':Cloud.syncTag()}${socials(u,'top-social')}<div class="top-tools"><span id="dm-bell">${Messages.bell()}</span>${ib('open','privacy','shield','Permissions & Privacy')}${ib('accent','','theme','Change accent colour','paint')}${ib('light','','sun','Theme · '+Campus.mode()+' · Switch mode','theme-mode')}</div>
 <div class="chip">${avatar(u,34)}${btn('open','accountMenu',`<span>${esc(u.name.split(' ')[0])}</span>${icon('down',14)}`,'','Profile and accounts')}</div>`;
}
function draw(){
 const position=SmartFeed.anchor();
 const foodMenu=$('.directory-food');
 if(foodMenu)ui.foodOpen=foodMenu.open;
 const composerBefore=current==='messages'&&main.dataset.owner===data.active?$('#dm-form'):null;
 Messages.sync();
 const keep=current==='feed'&&main.dataset.owner===data.active&&main.dataset.page==='feed'?$('#composer'):null;
 shell();main.dataset.page=current;main.dataset.owner=data.active;
 Marketplace.sync();
 main.innerHTML=views[current]();
 Marketplace.drawn();
 if(current==='messages'){
  const next=$('#dm-form');
  if(next&&composerBefore&&next.dataset.id===composerBefore.dataset.id)next.replaceWith(composerBefore);
  Messages.renderLog();
 }
 if(keep&&$('#composer'))$('#composer').replaceWith(keep);
 if(overlay&&!['feedback','editItem','newItem','changeText'].includes(overlay.kind))paintModal();
 if(overlay?.kind==='feedback'&&feedbackUntil()<=CampusTime.now())closeModal();
 if(overlay?.kind==='editItem'&&!activeReport(find(data.items,overlay.id)))closeModal();
 if(current==='profile'&&!Activity.visible())Studio.refresh();
 SmartFeed.drawn(position);refreshExpiry();
}
function commit(msg=''){if(save()){draw();if(msg)toast(msg);return true}return false}
function drawer(on){
 document.body.classList.toggle('drawer',on);
 if(on)$('#rail .active')?.focus();else if(matchMedia('(max-width: 960px)').matches)$('#top .mobile')?.focus();
}
function nav(key,id=''){
 closeAll();drawer(false);
 const hash='#'+key+(id?'/'+id:'');
 if(location.hash!==hash)location.hash=hash;else route();
}
function route(){
 Photo.cancel();
 Studio.dispose();
 // A history change already supplies the destination. Never rewrite its fragment.
 overlay=null;backStack=[];if(modal.open)modal.close();drawer(false);
 const [key,id]=location.hash.slice(1).split('/');
 current=Object.hasOwn(pages,key)?key:'dashboard';
 if(current==='messages')ui.dmPeer=id||'';
 if(current==='calendar'&&/^\d{4}-\d{2}-\d{2}$/.test(id)&&Number.isFinite(Date.parse(id))){
  ui.date=id;
  const sem=Number(location.hash.split('/')[2]);if(sem>=1&&sem<=8)ui.collegeSemester=sem;
 }
 Activity.route();
 document.title=pages[current]+' · StudyHub - Campus OS (JUET Guna)';
 draw();window.scrollTo(0,0);main.focus({preventScroll:true});
 if(current==='messages')return;
 if(Activity.visible()){void Activity.load();return}
 if(current==='calendar'&&id)return;
 if(current==='rides'&&id){
  const target=$$('[data-ride]',main).find(x=>x.dataset.ride===id);
  if(target){target.closest('article')?.classList.add('activity-focus');target.scrollIntoView?.({block:'center'})}
  else toast('This ride is no longer available.');
  return;
 }
 if(!id){Academics.welcome();return}
 const kind=({feed:post(id)&&'post',discuss:thread(id)&&'thread',friends:who(id)&&'peer',vault:find(data.notes,id)&&'resource'})[current];
 if(kind)openModal(kind,id,true);
 else if(live()&&['feed','discuss'].includes(current)&&/^[\w-]{1,150}$/.test(id)){
  const requested=location.hash;
  CampusStore.state()?.timeline?.direct(current,id).then(found=>{
   if(location.hash!==requested||overlay)return;
   if(found&&(current==='feed'?post(id):thread(id)))openModal(current==='feed'?'post':'thread',id,true);
   else toast('This item is unavailable.');
  }).catch(()=>toast('Couldn’t open the link. Check your connection.'));
 }
 else if(!live()&&id.includes('_')&&typeof Cloud!=='undefined'&&!Cloud.completing())Cloud.action('home');
 else toast('This item is unavailable.');
}
function openModal(kind,id='',deep=false){
 if(Studio.active())return;
 Studio.pause();
 if(kind==='post'||kind==='thread')SmartFeed.mark(id);
 if(overlay){rememberReplies();backStack.push(overlay)}
 overlay={kind,id,deep};paintModal(true);
}
// Keep the current reply when votes, branch toggles or student profiles repaint the dialog.
const replyInputs='form[data-form="reply"] textarea, form[data-form="comment"] input[name="body"]';
const draftKey=el=>el.form.elements.namedItem('parent')?.value||'root';
function rememberReplies(){
 if(!overlay)return;
 overlay.drafts??={};
 for(const el of $$(replyInputs,modal))overlay.drafts[draftKey(el)]=el.value;
}
function paintModal(fresh=false){
 if(!fresh)rememberReplies();
 const pos=fresh?0:modal.scrollTop;
 const [title,html,cls='']=modalView(overlay);
 if($('#toast',modal))document.body.append($('#toast',modal));
 modal.className=cls;
 modal.innerHTML=`<div class="between dialog-head"><h2 id="modal-title">${title}</h2>${ib('close','','close','Close dialog')}</div><div class="dialog-body">${html}</div>`;
 for(const el of $$(replyInputs,modal))el.value=overlay.drafts?.[draftKey(el)]||'';
 if(!modal.open)modal.showModal();
 modal.scrollTop=pos;
 if(fresh)$('[autofocus]',modal)?.focus();
 if(overlay.kind==='privacy')Studio.refresh();
}
function closeModal(){
 if(['newItem','editItem'].includes(overlay?.kind))Studio.dispose();
 if(overlay?.deep)history.replaceState(null,'','#'+current);
 overlay=backStack.pop()||null;
 if(overlay)paintModal(true);else if(modal.open)modal.close();
 Messages.resume();
}
function closeAll(){
 Photo.cancel();
 Studio.dispose();
 if(overlay?.deep||backStack.some(o=>o.deep))history.replaceState(null,'','#'+current);
 overlay=null;backStack=[];if(modal.open)modal.close();
}
// Attachments are downsampled on the device before they enter localStorage.
function reportJPEG(canvas){
 // 199,998 bytes encode to 266,664 characters plus the 23-character Data URL header.
 for(let edge=800;edge>=100;edge=Math.floor(edge*.75)){
  for(const quality of [.7,.58,.45,.32]){
   const url=canvas.toDataURL('image/jpeg',quality);
   if(url.startsWith('data:image/jpeg;base64,')&&url.length<=266687)return url;
  }
  const smaller=document.createElement('canvas');
  smaller.width=Math.max(1,Math.floor(canvas.width*.75));smaller.height=Math.max(1,Math.floor(canvas.height*.75));
  smaller.getContext('2d').drawImage(canvas,0,0,smaller.width,smaller.height);canvas=smaller;
 }
 throw Error('Choose a smaller photo.');
}
function uploadJPEG(canvas,el){
 return ['newItem','editItem','dmSend'].includes(el.closest('form')?.dataset.form)?reportJPEG(canvas):canvas.toDataURL('image/jpeg',.7);
}
function imageField(url=true){
 return `<div class="photo-field stack tight"><div class="row wrap"><label class="file-btn">${icon('image',17)}Upload Image<input aria-label="Upload image" type="file" accept="image/*" data-photo></label>
 ${url?btn('media','openCamera',icon('camera',17)+'Take Photo','secondary'):`<label class="file-btn">${icon('camera',17)}Take Photo<input aria-label="Take profile photo" type="file" accept="image/*" capture="user" data-photo></label>`}
 ${url?'<input aria-label="Image URL" placeholder="Or paste image URL" name="imageUrl" maxlength="1500">':''}</div>
 <input type="hidden" name="upload"><div class="preview" hidden><img referrerpolicy="no-referrer" alt="Upload preview">${ib('clearImage','','close','Remove image')}</div></div>${url?Studio.tools():''}`;
}
function preview(box,url){
 const el=$('.preview',box);el.hidden=!url;
 if(url)$('img',el).src=url;else $('img',el).removeAttribute('src');
}
async function loadPhoto(input){
 const box=input.closest('.photo-field'),file=input.files[0];if(!file)return;
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12582912){input.value='';return toast('Choose a JPG, PNG or WebP up to 12 MB.')}
 const token=uid();box.dataset.loading=token;
 const remote=$('[name=imageUrl]',box);if(remote)clearTimeout(remote.delay);
 try{
  const img=await createImageBitmap(file);
  const canvas=document.createElement('canvas'),limit=input.closest('form').dataset.form==='edit'?384:800;
  const scale=Math.min(1,limit/Math.max(img.width,img.height));
  canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#151822';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close();
  if(box.dataset.loading!==token)return;
  const url=input.form?.dataset.form==='market'?Marketplace.thumbnail(canvas):uploadJPEG(canvas,input);
  $('[name=upload]',box).value=url;
  if($('[name=imageUrl]',box))$('[name=imageUrl]',box).value='';
  preview(box,url);
 }catch{toast('This image could not be read. Try another photo.')}
 finally{if(box.dataset.loading===token)delete box.dataset.loading}
}
function picture(url,alt){
 if(url&&!/^data:image\/(jpeg|png|webp);base64,|^\.\/assets\//i.test(url))url=SharedLinks.safe(url);
 return url?`<img class="picture" loading="lazy" referrerpolicy="no-referrer" src="${esc(url)}" alt="${esc(alt)}">`:'';
}

// Student identity, timelines, directory and discussions.
function sharedPosts(id){
 const user=who(id);
 return data.posts.filter(Campus.allowed).filter(p=>p.shares.includes(id)&&p.author!==id).map(p=>
  '<small class="row">'+icon('repost',15)+esc(mine(id)?'You':user.name)+' reposted</small>'+postCard(p)).join('');
}
function idCard(u){
 const self=mine(u.id);
 return `<section class="panel id-card"><div class="between"><span class="eyebrow">JUET Guna &nbsp; / &nbsp; Student ID</span>${icon('cap',26)}</div>
 <div class="id-main">${avatar(u,86)}<div><h2>${esc(u.name)}${Campus.badge(u)}</h2>${u.username?`<div class="public-handle">@${esc(u.username)}</div>`:''}<div>${esc(u.branch)} · Year ${esc(u.year)}${self&&Academics.term()?` · Semester ${Academics.planFor().semester}`:''}</div><small>${esc(u.roll||(live()&&!self?'Private roll number':'Roll number not set'))}</small></div></div>
 <p>${esc(campus)}</p><p class="bio">${nl(u.bio)}</p>${socials(u)}
 <div class="id-stats">${[[u.friendCount??u.friends.length,'Friends'],[ownPosts(u.id).length,'Posts'],[karma(u.id),'Karma']].map(([v,n])=>`<div><b>${v}</b><small>${n}</small></div>`).join('')}</div>
 ${self?btn('open','edit',icon('edit',16)+'Edit Profile &amp; Links','primary'):`<div class="row wrap">${Messages.shortcut(u.id)}${friendBtn(u.id)}</div>`}</section>`;
}
function profilePage(){
 if(Activity.visible())return Activity.page();
 const u=me();
 return `<div class="two"><div class="stack">${idCard(u)}${Activity.settings()}${Academics.card()}${Campus.settings()}${Studio.privacy()}<section class="panel block stack">${typeof Cloud==='undefined'?'':Cloud.panel()}
 ${live()?'':`<div class="stack">${heading('Local accounts')}
 <div>${esc(u.email)}<small>Demo sign-in on this device</small></div>
 ${btn('open','accounts',icon('user')+'Switch account / Sign up','secondary')}
 ${btn('open','reset','Reset Demo Data','text-btn quiet')}</div>`}

 </section></div>
 <div class="stack"><section class="panel block stack">${heading('Social links',ib('open','edit','edit','Edit profile and links'))}
 <p class="muted">Unconfigured icons open the platform home page. Add a profile URL to personalise them.</p>
 ${Object.entries(services).map(([k,[label,home]])=>external(u.links[k]||home,icon(k)+`<span>${label}</span><small>${esc(u.links[k]?new URL(SharedLinks.safe(u.links[k])||home).hostname:'Default')}</small>`+icon('external',15),label,'service')).join('')}</section></div></div>
 <div class="stack sub-section">${heading('My posts')}${sharedPosts(u.id)+ownPosts(u.id).map(p=>postCard(p)).join('')||blank('No posts yet','Create your first post in Campus Feed.')}</div>`;
}
function editProfile(){
 const u=me();
 return form('edit',`<div class="row wrap">${avatar(u,54)}${imageField(false)}</div>
 ${u.photo?'<label class="row"><input name="remove" type="checkbox"> Restore default avatar</label>':''}
 <div class="two form-grid">${field('Display Name','name',u.name,'required maxlength="50" autocomplete="name"')}${field(live()?'Roll number (private)':'Roll number','roll',u.roll,'maxlength="24"')}
 ${Academics.profileFields(u)}</div>
 ${field('Username (optional)','username',u.username?'@'+u.username:'','maxlength="25" autocomplete="off" autocapitalize="none" placeholder="@username" spellcheck="false"')}
 <small>Start with a letter. Use 3–24 letters, digits or underscores. Your handle is visible in the directory. Clear it to release it.</small>
 ${area('Bio','bio',u.bio,'maxlength="380" rows="3"')}${field('Skills, separated by commas','skills',u.skills.join(', '),'maxlength="140"')}
 <h3>Social profiles</h3><small>Paste full URLs or omit https://. Blank fields use the platform home page.</small>
 ${Object.entries(services).map(([k,[label,home]])=>field(label,k,u.links[k]||'',`placeholder="${home}…" maxlength="1000" inputmode="url"`)).join('')}`,'Save changes');
}
function composer(){
 return `<form data-form="post" id="composer" class="panel block stack">
 <div class="row start">${avatar(me(),42)}<textarea name="body" rows="3" maxlength="4000" aria-label="Write a post" placeholder="What’s happening on campus, ${esc(me().name.split(' ')[0])}?"></textarea></div>
 <label class="share-address">${icon('link',17)}<input aria-label="Share a link" name="link" type="text" inputmode="url" maxlength="1500" placeholder="Share a link, Instagram Reel or video"></label>
 ${imageField()}${live()?'<small>'+(me().isPrivate?'Only accepted friends can see this post.':'Visible to all verified StudyHub accounts.')+'</small>':''}<div class="between"><select name="tag" aria-label="Post category">${opts(categories,'Update')}</select>
 <button type="submit" class="primary">Post ${icon('arrow',16)}</button></div></form>`;
}
// Authors keep control of their own posts and replies. Moderators use the separate owner panel.
function writtenObject(key){
 const [type,id,child]=key.split(':');
 const root=type==='feed'?post(id):thread(id),list=type==='feed'?'replies':'comments';
 const entry=child?find(root?.[list]||[],child):root;
 if(!entry||!mine(entry.author))return;
 return {type,id,child,root,list,entry,what:child?'comment':type==='feed'?'post':'discussion'};
}
function writtenControls(type,id,x){
 if(!mine(x.author))return '';
 const key=type+':'+id+(x.id===id?'':':'+x.id);
 const what=x.id!==id?'comment':type==='feed'?'post':'discussion';
 return `<span class="row edit-pair">${ib('changeText',key,'edit','Edit '+what)}${ib('dropText',key,'trash','Delete '+what)}</span>`;
}
function textDialog(kind,key){
 const ref=writtenObject(key);
 if(!ref)return ['Item unavailable',btn('close','','Close')];
 const {entry:x,what,child,type}=ref;
 if(kind==='dropText')return ['Delete this '+what+'?',`<div class="stack"><p>${child?'This removes your comment. Other students’ replies remain.':'The original and its conversation will disappear from StudyHub.'}</p><div class="form-end">${btn('close','','Cancel','secondary')}${btn('removeText',key,'Delete '+what,'danger')}</div></div>`];
 const discussion=type==='discuss'&&!child;
 const title=discussion?field('Title','title',x.title,'required maxlength="155"'):'';
 const link=!child&&!discussion?field('Shared link','link',x.link||'','maxlength="1500"')+select('Category','tag',categories,x.tag):'';
 return ['Edit '+what,form('changeText',title+area('Text','body',x.body,`rows="6" maxlength="${discussion?7000:child&&type==='feed'?1200:4000}" ${child||discussion?'required':''}`)+link,'Save changes',key)];
}
function modifyText(key,f){
 const ref=writtenObject(key);
 if(!ref)return toast('You can only change your own content.');
 const {entry:x,id,type,child,root,list}=ref;
 if(f){
  if(!child&&type==='feed'){
   const link=normalise(f.link||'');
   if(!f.body&&!link&&!x.image&&!x.audio)return toast('Write something or add a link.');
   x.link=link;x.tag=f.tag;
  }
  if(!child&&type==='discuss')x.title=f.title;
  x.body=f.body||'';
 }else if(child){
  root[list]=root[list].filter(c=>c.id!==child);
  for(const c of root[list])if(c.parent===child)c.parent='';
 }else{
  if(type==='feed'){data.posts=data.posts.filter(p=>p.id!==id)}
  else data.threads=data.threads.filter(t=>t.id!==id);
  me().saved=me().saved.filter(k=>k!==id);delete me().savedInfo?.[id];
 }
 if(!save())return;
 if(!f&&!child)closeAll();else closeModal();
 draw();toast(f?'Changes saved.':'Removed.');
}
function postCard(p,context=''){
 const u=who(p.author),compact=context==='home',expanded=context==='detail';
 const act=(a,i,count,label,on)=>btn(a,p.id,icon(i,17)+`<span>${count}</span>`,on?'engaged':'',label,`aria-pressed="${!!on}"`);
 return `<article class="panel post block" ${context==='stream'?`data-timeline="${esc(p.id)}"`:''}>
 <div class="between post-head">${author(u,esc(u.branch)+' · '+timeLabel(p.time))}
 ${compact?'':socials(u,'post-social')}${mine(p.author)?writtenControls('feed',p.id,p):friendBtn(p.author,true)}</div>
 ${p.tag==='Update'?'':tag(p.tag,'purple')}<div class="copy">${rich(p.body)}</div>${SharedLinks.card(p.link)}
 ${picture(p.image,`Post by ${u.name}`)}${Studio.playback(p.audio)}
 <div class="actions">
 ${act('heart','heart',p.likes+p.hearts.length,'Like',p.hearts.includes(data.active))}
 ${btn('comments',p.id,icon('comment',17)+p.replies.length,'','Comments')}
 ${act('repost','repost',p.boosts+p.shares.length,'Repost',p.shares.includes(data.active))}
 ${ib('share','feed/'+p.id,'share','Share post')}
 ${act('savePost','bookmark','','Bookmark',me().saved.includes(p.id))}</div>
 ${expanded?`<section class="stack replies"><h3>Comments · ${p.replies.length}</h3>${p.replies.map(r=>`<div data-response="${esc(r.id)}"><div class="between">${author(who(r.author),timeLabel(r.time),30)}${writtenControls('feed',p.id,r)}</div><div class="copy">${rich(r.body)}</div></div>`).join('')}
  ${SmartFeed.activity('feed',p.id)}<form data-form="comment" data-id="${p.id}" class="row"><input name="body" aria-label="Comment" placeholder="Add a comment…" required maxlength="1200"><button class="primary">Reply</button></form></section>`:''}</article>`;
}
function feed(){
 const list=SmartFeed.list('feed');
 const hint=ui.feed==='Bookmarks'?'Bookmark a post to see it here.':ui.feed.startsWith('Friends')?'Only accepted friends appear here.':'Share the first update with your campus.';
 return `<div class="narrow stack timeline">${SmartFeed.controls('feed')}${composer()}${SmartFeed.bar('feed')}
 ${list.map(p=>(p.shares.includes(data.active)?`<small class="row">${icon('repost',15)}You reposted</small>`:'')+postCard(p,'stream')).join('')||blank('No posts in this view',hint)}
 ${SmartFeed.more('feed')}</div>`;
}
function directory(){
 return `<div class="stack">${searchBox('peerQuery','Search name, branch, year or skill…')}
 ${tabs('directory',['All Students','Incoming Requests','Sent','Friends','Top Contributors Leaderboard'],ui.directory)}
 <div id="results" class="cards">${peerResults()}</div></div>`;
}
function peerResults(){
 const ranked=ui.directory.startsWith('Top');
 const peers=data.people.filter(u=>(ranked||!mine(u.id))&&Campus.directoryMatch(u.id));
 if(ranked)peers.sort((a,b)=>karma(b.id)-karma(a.id));
 return peers.map((u,i)=>{
 if(Campus.locked(u))return contains([u.name,u.username?'@'+u.username:''].join(' '),ui.peerQuery)?Campus.lockCard(u):'';
 if(!contains([u.name,u.username?'@'+u.username:'',u.branch,'Year '+u.year,u.roll,...u.skills].join(' '),ui.peerQuery))return '';
 return `<article class="panel block student stack"><div class="between">${author(u,'',46)}${ranked?tag('#'+(i+1),'gold'):''}</div>
 <div class="row wrap">${u.skills.map(s=>tag(s,'slate')).join('')}</div>
 <p class="muted">${esc(u.bio)}</p>${socials(u)}
 <div class="between"><small class="row">${icon('star',15)}${karma(u.id)} karma</small>${friendBtn(u.id)||tag('You')}</div>${Messages.shortcut(u.id)}</article>`;
 }).join('')||blank('No students found',live()&&data.people.length===1?'New students appear here once they complete their profiles.':'Try another name or skill.');
}
const hot=t=>score(t)/Math.pow(2+(Date.now()-t.time)/3600000,1.15);
const compareThreads={New:(a,b)=>b.time-a.time,Top:(a,b)=>score(b)-score(a),Hot:(a,b)=>hot(b)-hot(a)};
function voteBar(o,tid){
 const v=o.votes[data.active],id=tid+':'+o.id;
 return `<div class="vote">${ib('upvote',id,'upvote','Upvote',v===1?'up':'')}<b>${score(o)}</b>${ib('downvote',id,'downvote','Downvote',v===-1?'down':'')}</div>`;
}
function threadCard(t,full=false){
 return `<article class="panel block thread" ${full?'':`data-timeline="${esc(t.id)}"`}>${voteBar(t,t.id)}<div class="grow">
 <div class="row wrap meta">${tag('r/'+t.channel)}${t.flair?tag(t.flair,'purple'):''}${peerName(who(t.author))}${timeLabel(t.time)}${writtenControls('discuss',t.id,t)}</div>
 ${btn('thread',t.id,esc(t.title),'thread-title')}<div class="copy ${full?'':'clip'}">${rich(t.body)}</div>
 <div class="row"><button data-action="thread" data-id="${t.id}" class="text-btn">${icon('comment',16)}${t.comments.length} comments</button>${ib('saveThread',t.id,'bookmark','Bookmark thread',me().saved.includes(t.id)?'engaged':'')}${btn('share','discuss/'+t.id,icon('share',15)+'Share','text-btn')}</div></div></article>`;
}
function forum(){
 const list=SmartFeed.list('discuss');
 return `<div class="stack timeline">${SmartFeed.controls('discuss')}
 ${tabs('channel',['All',...channels.map(c=>'r/'+c)],ui.channel,'wrap-tabs')}
 ${SmartFeed.bar('discuss')}${list.map(t=>threadCard(t)).join('')||blank('No discussions here','Try another channel or start a new thread.')}
 ${SmartFeed.more('discuss')}</div>`;
}
function replyForm(t,parent=''){
 return `<form class="stack tight" data-form="reply" data-id="${t.id}"><input type="hidden" name="parent" value="${parent}">
 <textarea name="body" aria-label="${parent?'Nested reply':'Reply to thread'}" placeholder="${parent?'Reply to this comment…':'Join the discussion…'}" maxlength="4000" required rows="2"></textarea>
 <div class="row">${parent?btn('cancelReply','','Cancel','secondary'):''}<button class="primary">Post reply</button></div></form>`;
}
function commentTree(t,parent='',depth=0){
 return t.comments.filter(c=>c.parent===parent).map(c=>{
  const hidden=collapsed.has(c.id),isReply=overlay.reply===c.id;
  return `<div class="comment-node ${depth>4?'flat':''}" data-response="${esc(c.id)}"><div class="row wrap meta">${btn('collapse',c.id,hidden?'[+]':'[–]','fold',hidden?'Expand branch':'Collapse branch')}${peerName(who(c.author))}${timeLabel(c.time)}${writtenControls('discuss',t.id,c)}${hidden?tag(score(c)+' votes'):''}</div>
  ${hidden?'':`<div class="copy">${rich(c.body)}</div><div class="row">${voteBar(c,t.id)}${btn('reply',c.id,icon('comment',15)+'Reply','text-btn')}</div>
  ${isReply?replyForm(t,c.id):''}${commentTree(t,c.id,depth+1)}`}</div>`;
 }).join('');
}
function threadDetail(t){
 return `<div class="stack">${threadCard(t,true)}${replyForm(t)}<h3>Replies · ${t.comments.length}</h3>${SmartFeed.activity('discuss',t.id)}<div>${commentTree(t)||'<small>Be the first to reply.</small>'}</div></div>`;
}

// Academic and campus tools. Shared resources are separate from personal coursework.
function vault(){
 return `<div class="stack"><div class="between wrap">${searchBox('noteQuery','Search title, subject or uploader…')}${addBtn('newNote','Upload/Add Resource')}</div>
 ${Academics.card(true)}
 ${Academics.resourceFilters()}${select('Type','type',['All',...types],ui.type)}${Vault.filter()}
 ${btn('starred','',icon('bookmark',16)+'Bookmarked',ui.starred?'primary':'secondary')}</div>
 <div class="cards" id="results">${noteResults()}</div></div>`;
}
function noteResults(){return Vault.results()}
function highlight(src){
 const token=/(\/\/[^\n]*|#[^\n]*|--[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+\b|\b(?:if|while|else|def|void|true|false|nullptr|int|struct|class|return|for|const|let|var|function|public|include|new|select|count|from|as|group|by|having|order|join|where|insert|into|values|create|table|and|or|not|import|print|len|self|None)\b)/gi;
 return src.split(token).map((v,i)=>i%2?`<span class="${/^([#]|\/\/|--)/.test(v)?'comment-code':/^["']/.test(v)?'string-code':/^\d/.test(v)?'num-code':'word-code'}">${esc(v)}</span>`:esc(v)).join('');
}
function deck(){
 const set=Academics.cards();if(!set.length)return null;
 if(ui.deck.length!==set.length||ui.deck.some(id=>!find(set,id)))ui.deck=set.map(c=>c.id);
 ui.card=(ui.card+set.length)%set.length;return find(set,ui.deck[ui.card]);
}
function flash(){
 const c=deck();if(!c)return blank('No cards for this semester yet','Start a deck with your first question.')+addBtn('newCard','Add Custom Flashcard');
 return `<div class="between"><span class="row">${tag(c.subject)}<small>${ui.card+1} of ${ui.deck.length}</small></span>${btn('shuffle','',icon('shuffle',16)+'Shuffle','text-btn')}</div>
 ${btn('flip','',`<span class="card-inner"><span class="front"><small>QUESTION</small><strong>${esc(c.q)}</strong><small>Tap to reveal</small></span><span class="back"><small>ANSWER</small><span>${esc(c.a)}</span><small>Tap to flip back</small></span></span>`,'flash','Flip flashcard','aria-pressed="false"')}
 <div class="between">${btn('card','-1',icon('prev',15)+'Prev','secondary')}${btn('card','1','Next'+icon('next',15),'secondary')}</div>
 ${addBtn('newCard','Add Custom Flashcard')}`;
}
function labs(){
 return `${Academics.card()}<div class="two lab-grid sub-section"><section class="stack">${heading('Lab checklist',addBtn('newLab','Add Lab'))}
 ${tabs('lab',['All','Pending','Done'],ui.lab)}
 ${Academics.labs().filter(l=>ui.lab==='All'||l.done===(ui.lab==='Done')).map(l=>`<article class="panel block stack"><div class="row wrap">${tag(l.subject)}${tag(l.lang,'slate')}${l.due?tag('Due '+l.due,'gold'):''}</div>
 <h3 class="${l.done?'strike':''}">${esc(l.title)}</h3><div class="between">${btn('done',l.id,icon('check',16)+(l.done?'Done':'Pending'),'tag '+(l.done?'green':'gold'),'Toggle lab status',`aria-pressed="${l.done}"`)}
 ${btn('code',l.id,icon('code',16)+'Preview code','text-btn')}</div></article>`).join('')||blank('No labs here','Add a lab or select another status.')}</section>
 <section class="stack"><h2>Viva flashcards</h2><div id="deck" class="panel block stack">${flash()}</div></section></div>`;
}
function collegeTerm(){
 return +ui.collegeSemester||+Academics.planFor()?.semester||1;
}
function campusAgenda(){
 const all=live()?CampusStore.state()?.data.collegeEvents||[]:[];
 const events=all.filter(e=>!e.semester||e.semester===collegeTerm()).map(e=>({...e,id:e.key,kind:'College',college:true}));
 return Academics.events().concat(events);
}
function collegeControls(){
 const term=collegeTerm(),enrolled=live()?CampusStore.subscribed():0;
 return `<section class="panel block stack">
  <div class="between wrap"><div class="stack tight"><h3>College calendar</h3><small>JUET Guna · India time · ${live()?'Includes your personal events':'Sign in for college events and reminders'}</small></div>
  ${select('Semester','collegeSemester',[1,2,3,4,5,6,7,8],term)}</div>
  ${live()?`<div class="between wrap"><small>${enrolled?'Reminders on for semester '+enrolled:'Opt in on this device'} · 8 PM the night before and 8 AM on the day</small>
   ${btn('reminders',String(enrolled===term?0:term),enrolled===term?'Turn off reminders':enrolled?'Switch to semester '+term:'Enable reminders','secondary')}</div>`:''}
 </section>`;
}
async function reminderChoice(value,el){
 el.disabled=true;
 try{
  if(value){
   if(!('Notification' in window)||!window.isSecureContext)return toast('Open StudyHub over HTTPS in a browser with notification support.');
   if(await Notification.requestPermission()!=='granted')return toast('Allow notifications in your browser’s site settings to enable reminders.');
  }
  await CampusStore.reminders(value);
  draw();toast(value?'This device is registered for semester '+value+'.':'Reminders turned off on this device.');
 }catch(err){toast(err.message?.startsWith('Open the installed')?err.message:'Could not update reminders. Check site permissions and your connection.')}
 finally{el.disabled=false}
}
function feedbackUntil(){
 const w=live()&&CampusTime.synced()&&CampusStore.state()?.data.feedbackWindows?.find(r=>r.key==='current');
 return w?.openedAt?CampusTime.ms(w.openedAt)+3*CampusTime.day:0;
}
const indiaMoment=t=>new Date(t).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})+' IST';
function feedbackCard(){
 const end=feedbackUntil(),on=end>CampusTime.now();
 return `<section class="panel block stack" id="feedback-card">${heading('Campus feedback',tag(on?'Open':'Closed',on?'green':'slate'))}
 <small>${on?'Send the campus admin a suggestion by '+indiaMoment(end)+'. Only the admin can read it.':'The admin can open feedback for three days each month.'}</small>
 ${on?btn('open','feedback','Give feedback','secondary'):''}</section>`;
}
const splitWords=s=>s.match(/\S+/gu)||[];
async function sendFeedback(body,formEl){
 if(CampusTime.now()>=feedbackUntil())return toast('The feedback window is closed.');
 const words=splitWords(body);
 if(!words.length||words.length>100)return toast('Write between 1 and 100 words.');
 formEl.dataset.loading='1';
 try{
  await CampusStore.act('feedback','',words.join(' '));
  if(overlay?.kind==='feedback')closeModal();
  toast('Thank you. Your feedback expires in 48 hours.');
 }catch{toast('Unable to send feedback. Check the closing time and your connection.')}
 finally{delete formEl.dataset.loading}
}
let expiryTimer;
const activeReport=o=>!!o&&(!live()||CampusTime.synced())&&CampusTime.valid(o.time,7*CampusTime.day);
function refreshExpiry(){
 clearTimeout(expiryTimer);
 const times=[feedbackUntil()],now=CampusTime.now();
 if(current==='lost')for(const o of data.items)times.push(o.time+7*CampusTime.day);
 if(current==='marketplace'&&ui.marketTab==='Messages'){
  const inbox=live()?MarketDB.state():null;
  for(const c of [...(inbox?.chats||data.marketChats||[]),...(inbox?.history||[])])times.push(c.createdAt+CampusTime.day);
  for(const c of data.marketChats||[])for(const m of c.messages||[])times.push(m.createdAt+CampusTime.day);
 }
 const next=Math.min(...times.filter(t=>t>now));
 if(Number.isFinite(next))expiryTimer=setTimeout(expireVisible,Math.max(1,next-now));
}
function expireVisible(){
 if(current==='lost'){
  const list=$('#results');if(list)list.innerHTML=itemResults();
  if(['editItem','dropItem'].includes(overlay?.kind)&&!activeReport(find(data.items,overlay.id)))closeAll();
 }
 if(current==='marketplace'&&ui.marketTab==='Messages')Marketplace.receive();
 if(overlay?.kind==='feedback'&&feedbackUntil()<=CampusTime.now())closeModal();
 const card=$('#feedback-card');if(card)card.outerHTML=feedbackCard();
 refreshExpiry();
}
// Phone clocks can change while asleep. Clear expired views when the browser resumes.
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')expireVisible()});
const kindColor=k=>k==='College'?'purple':['rose','blue','gold','green'][kinds.indexOf(k)];
function calendar(){
 const date=asDate(ui.date),y=date.getFullYear(),m=date.getMonth(),start=(new Date(y,m,1).getDay()+6)%7,last=new Date(y,m+1,0).getDate();
 const grid=Array.from({length:Math.ceil((last+start)/7)*7},(_,i)=>{
  const d=i-start+1;
  if(d<1||d>last)return '<div class="day outside"></div>';
  const key=dateKey(new Date(y,m,d)),events=campusAgenda().filter(e=>e.date===key).sort(byDate);
  return btn('date',key,`<b>${d}</b><span class="dots">${events.slice(0,2).map(e=>`<span class="badge ${kindColor(e.kind)}"><span>${esc(Academics.eventTitle(e))}</span></span>`).join('')}${events.length>2?`<small>+${events.length-2}</small>`:''}</span>`,`day ${key===ui.date?'chosen':''} ${key===dateKey()?'today':''}`,`${key} · ${events.length} events`);
 }).join('');
 const events=campusAgenda().filter(e=>e.date===ui.date).sort(byDate);
 return `<div class="stack">${Academics.card()}${collegeControls()}<div class="between wrap"><div class="row">${ib('month','-1','prev','Previous month')}<h2>${fmt(date,{month:'long',year:'numeric'})}</h2>${ib('month','1','next','Next month')}</div>
 <div class="row">${btn('date',dateKey(),'Today','secondary')}${addBtn('newEvent','Add Event')}</div></div>
 <div class="row wrap">${[...kinds,'College'].map(k=>tag(k,kindColor(k))).join('')}</div>
 <div class="panel month">${days.map(day=>`<div class="weekday">${day}</div>`).join('')}${grid}</div>
 <div class="panel block stack">${heading(fmt(date,{weekday:'long',day:'numeric',month:'long'}))}
 ${events.map(e=>`<div class="row event">${tag(e.kind,kindColor(e.kind))}<b>${esc(e.time)}</b><span class="grow">${esc(Academics.eventTitle(e))}${e.college?`<small class="event-detail">${esc(e.description)} · ${e.semester?'Semester '+e.semester:'All semesters'} · ${timeLabel(CampusTime.ms(e.createdAt)||CampusTime.now())}</small>`:''}</span>${e.college?'':ib('deleteEvent',e.id,'trash','Delete event')}</div>`).join('')||'<p class="muted">No events scheduled for this day.</p>'}</div></div>`;
}
const gradesFor=u=>Academics.summaryFor(u);
const percent=(a,t)=>t?(100*a/t).toFixed(1).replace(/\.0$/,'')+'%':'—';
function advice(a,t){
 if(t===0)return 'Enter held and attended classes.';
 // With x attended classes, 4(a+x) >= 3(t+x). With x missed, 4a >= 3(t+x).
 const gap=4*a-3*t;
 const n=gap>=0?Math.floor(gap/3):-gap;
 const count=n+' '+(n===1?'class':'classes');
 return gap>=0?`You can miss ${count} and stay at or above 75%.`:`Attend the next ${count} to reach 75%.`;
}
function gradeSummary(){
 const g=gradesFor(me());
 return `<div class="panel block stack tight"><small>Semester GPA · ${g.gradedCredits} graded credits</small><strong class="metric">${g.sgpa}</strong></div>
 <div class="panel block stack tight"><small>Cumulative GPA</small><strong class="metric">${g.cgpa}</strong></div>
 <div class="panel block stack tight"><small>Overall attendance · ${g.attended}/${g.total}</small><strong class="metric">${g.attendance}</strong><p>${advice(g.attended,g.total)}</p></div>`;
}
function grades(){
 const u=me(),base=Academics.baseline(u);
 return `<div class="stack">${Academics.card()}<div class="grade-stats" id="grade-stats">${gradeSummary()}</div>
 <div class="panel block stack">${heading(Academics.term()?'Additional previous credits':'Previous semesters')}<div class="row wrap">${field('Credits earned','priorCredits',base.priorCredits,'type="number" step="0.5" min="0" max="10000" required')}
 ${field('Previous CGPA','priorGpa',base.priorGpa,'type="number" step="0.01" min="0" max="10" required')}</div>
 ${Academics.baselineNote()}</div>
 ${heading('Current subjects',addBtn('newCourse','Add subject'))}
 ${Academics.courseFields('type="number" step="1" min="0" max="10000" required')}</div>`;
}
const recalc=el=>Academics.update(el);
function lost(){
 return `<div class="stack"><div class="between wrap">${searchBox('itemQuery','Search items and locations…')}${addBtn('newItem','Report Item')}</div>
 ${tabs('item',['All','Lost','Found'],ui.item)}<div class="cards" id="results">${itemResults()}</div></div>`;
}
function itemResults(){
 return data.items.filter(o=>activeReport(o)&&(ui.item==='All'||o.type===ui.item)&&contains([o.title,o.where,o.info,o.contact].join(' '),ui.itemQuery)).map(o=>`<article class="panel block stack">${picture(o.image,o.title)}${Studio.playback(o.audio)}
 <div class="between">${tag(o.resolved?'Resolved':o.type,o.resolved?'green':o.type==='Lost'?'rose':'blue')}${timeLabel(o.time)}</div><h3>${esc(o.title)}</h3>
 <p class="row">${icon('lost',16)}${esc(o.where)}</p><p class="muted">${SharedLinks.richText(o.info,nl)}</p><p>Contact · ${SharedLinks.richText(o.contact,nl)}</p>
 <div class="between">${peerName(who(o.author))}${mine(o.author)?`<div class="row wrap">${ib('editItem',o.id,'edit','Edit report')}${ib('dropItem',o.id,'trash','Delete report')}${btn('resolve',o.id,o.resolved?'Reopen':'Mark Resolved','secondary')}</div>`:''}</div><div><small>Expires ${indiaMoment(o.time+7*CampusTime.day)}</small></div></article>`).join('')||blank('No matching items');
}
function mess(){
 const votes=(data.voteBase||[38,29,44]).map((n,i)=>n+data.people.filter(u=>u.poll===i).length),sum=votes.reduce((a,b)=>a+b);
 return `<div class="stack">${tabs('day',days,days[ui.day],'week')}
 <div class="two"><section class="panel block stack">${Campus.menuPanel()}</section>
 <section class="panel block stack">${heading('Sunday dessert',tag('Live poll','green'))}<p class="muted">${sum} votes · Choose one option. Tap again to withdraw.</p>
 ${desserts.map((item,i)=>{const pct=sum?Math.round(votes[i]*100/sum):0,on=i===me().poll;return btn('poll',i,`<span class="between"><span>${on?'✓ ':''}${item}</span><b>${pct}%</b></span><span class="bar"><span style="width:${pct}%"></span></span><small>${votes[i]} votes</small>`,on?'poll chosen':'poll','',`aria-pressed="${on}"`)}).join('')}
 <small>${live()?'One vote per verified account. Totals update live.':'Demo totals include votes from accounts on this browser.'}</small></section></div>${Campus.food()}</div>`;
}

// Overview, command palette and modal templates.
function dashboard(){
 const u=me(),g=gradesFor(u),pending=Academics.labs().filter(l=>!l.done).length;
 const hour=new Date().getHours(),hello=hour<12?'morning':hour<17?'afternoon':'evening';
 const stats=[['friends','Friends',u.friends.length,'blue'],['feed','Posts',ownPosts(u.id).length,'purple'],['labs','Pending labs',pending,'gold'],['calendar','Attendance',g.attendance,'green'],['cap','CGPA',g.cgpa,'rose']];
 const recent=data.posts.filter(Campus.allowed).filter(p=>isFriend(p.author)).slice(0,2);
 const next=campusAgenda().filter(e=>e.date>=dateKey()).sort(byDate).slice(0,3);
 const more=(key,title)=>btn('nav',key,'View all'+icon('arrow',15),'more',title);
 return `<section class="hero">
 <div class="hero-date">${icon('calendar',16)}${fmt(Date.now(),{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</div>
 <h2>Good ${hello}, ${esc(u.name.split(' ')[0])}<span>.</span>${Campus.badge(u)}</h2>
 <div class="summary">${esc(u.branch)} <i></i> Year ${esc(u.year)} <i></i> ${esc(u.roll||'JUET Guna')}</div>
 ${socials(u)}${typeof Cloud==='undefined'?'':Cloud.badge()}<div class="place">${icon('lost',14)}JUET Guna</div>
 </section>
 <div class="stats">${stats.map(([key,name,value,color],i)=>btn('nav',i>2?'grades':key,`<span class="tile ${color}">${icon(key,21)}</span><span><b>${value}</b><small>${name}</small></span>`,'panel stat',name+' · '+value)).join('')}</div>
 ${Academics.card(true)}
 <div class="home-grid sub-section">
 <section class="stack">${heading(icon('feed',20)+'Friends’ posts',more('feed','View campus feed'))}
 ${recent.map(p=>postCard(p,'home')).join('')||blank('No recent posts from friends','Visit the directory to add friends.')}</section>
 <div class="stack home-right">
 <section class="panel block stack agenda">${heading(icon('calendar',19)+'Up next',more('calendar','View study calendar'))}
 ${next.map(e=>btn('eventJump',e.date,`<span class="event-date ${kindColor(e.kind)}">${fmt(asDate(e.date),{month:'short'})}<b>${asDate(e.date).getDate()}</b></span><span class="grow"><strong>${esc(Academics.eventTitle(e))}</strong><small>${e.kind} · ${e.time}</small></span>`+icon('next',15),'event-link')).join('')||btn('open','newEvent','Add an event','secondary')}</section>
 <section class="panel block stack trending">${heading(icon('trend',20)+'Trending',more('discuss','View discussions'))}
 ${!data.threads.length?btn('open','newThread','Start a discussion','secondary'):[...data.threads].sort(compareThreads.Hot).slice(0,3).map(t=>btn('thread',t.id,`<span class="grow"><small>r/${t.channel}</small><strong>${esc(t.title)}</strong></span><span class="row">${icon('upvote',15)}${score(t)}</span>`,'trend-row')).join('')}</section>
 </div></div>
 <section class="stack sub-section">${heading('Quick actions')}<div class="quick">${Object.keys(pages).slice(1).map(k=>btn('nav',k,icon(k)+esc(pages[k]),'panel')).join('')}</div></section>`;
}
// Keep direct chat state separate from feed drafts and other accounts.
const Messages=(()=>{
  let key='',peer='',query='',section='All',limit=20,life=0,timer,observer;
  const bodies=new Map(),waiting=new Set(),reading=new Set(),failed=new Set();
  const backend=()=>live()?CampusStore.state()?.dm:null;
  const ready=()=>!live()||!!backend()?.loaded&&CampusTime.synced();
  const blocks=()=>live()?backend()?.blocks||[]:data.dmBlocks||[];
  const ownBlock=id=>blocks().some(r=>mine(r.from)&&r.to===id);
  const blocked=id=>ownBlock(id)||blocks().some(r=>mine(r.to)&&r.from===id);
  function linked(id){
   if(!id||!ready()||!who(id)||mine(id)||blocked(id))return false;
   if(!live())return isFriend(id)&&who(id).friends?.includes(data.active);
   return CampusStore.state().friends.some(r=>r.status==='accepted'&&((mine(r.from)&&r.to===id)||(mine(r.to)&&r.from===id)));
  }
  const other=r=>mine(r.from)?r.to:r.from;
  const visible=r=>(mine(r.from)||mine(r.to))&&CampusTime.valid(r.createdAt,CampusTime.day);
  const all=()=>ready()?(live()?backend().index:data.directMail||[]).filter(visible).sort((a,b)=>b.createdAt-a.createdAt||b.key.localeCompare(a.key)):[];
  const incoming=r=>mine(r.to)&&!r.readAt;
  const unread=()=>all().filter(r=>incoming(r)&&linked(r.from));
  const command=(op,id,content,cls='secondary',label='')=>btn('dm',op+':'+id,content,cls,label);
  const count=n=>n?`<span class="dm-count">${n>99?'99+':n}</span>`:'';
  function bell(){
   const n=unread().length;
   return command('inbox','',icon('bell',19)+count(n),'icon-btn dm-bell','Message notifications'+(n?' · '+n+' unread':''));
  }
  function shortcut(id){
   return linked(id)?command('open',id,icon('messages',16)+'Message','secondary','Message '+who(id).name):'';
  }
  function reset(){
   life++;observer?.disconnect();clearTimeout(timer);bodies.clear();waiting.clear();reading.clear();failed.clear();
   limit=20;peer='';key='';query='';section='All';
  }
  function sync(){
   const account=(live()?'live':'demo')+':'+data.active;
   if(key!==account){reset();key=account}
   const next=current==='messages'&&linked(ui.dmPeer)?ui.dmPeer:'';
   if(next!==peer){
    life++;observer?.disconnect();bodies.clear();failed.clear();waiting.clear();reading.clear();
    peer=next;limit=20;
    if(peer){section='All';query=''}
   }
   backend()?.presence(peer);
   expire();
  }
  function expire(){
   clearTimeout(timer);
   const list=all();
   const validIds=new Set(list.map(r=>r.key));
   for(const id of bodies.keys())if(!validIds.has(id))bodies.delete(id);
   if(!list.length)return;
   timer=setTimeout(()=>{
    if(!live()&&data.directMail){data.directMail=data.directMail.filter(r=>CampusTime.valid(r.createdAt,CampusTime.day));save()}
    changed(false);
   },Math.max(1,list.at(-1).createdAt+CampusTime.day-CampusTime.now()+1));
  }
  function changed(newMail=false){
   if(!me())return;
   const old=peer;sync();
   const place=$('#dm-bell');if(place)place.innerHTML=bell();
   if(newMail&&unread().some(r=>r.from!==peer)&&document.visibilityState==='visible')toast('New message · Open Messages to read it.');
   if(current==='marketplace'&&ui.marketTab==='Messages')Marketplace.receive();
   if(current==='friends'&&!overlay&&$('#results'))$('#results').innerHTML=peerResults();
   if(current!=='messages')return;
   if(old!==peer||!$('#dm-people')||!!peer!==!!$('#dm-form')){
    if(old&&!peer){Studio.dispose();if(overlay?.kind==='dmDialog')closeAll()}
    draw();return;
   }
   updatePeople();renderLog();
  }
  function status(){
   const el=$('#dm-presence');if(!el)return;
   const active=live()&&ready()&&CampusTime.valid(backend()?.seenAt,135000);
   el.classList.toggle('online',active);
   el.textContent=live()?(active?'Online':'Offline'):'Local demo';
  }
  function contacts(){
   if(backend()?.fault)return blank('Inbox unavailable','Reload StudyHub to reconnect.');
   if(!ready())return blank('Connecting to your inbox…');
   const recent=new Map(),totals=new Map();
   for(const r of all()){
    const id=other(r);
    if(!recent.has(id))recent.set(id,r);
    if(incoming(r))totals.set(id,(totals.get(id)||0)+1);
   }
   const list=data.people.filter(u=>!mine(u.id)&&(section==='Blocked'?ownBlock(u.id):linked(u.id)&&(section!=='Unread'||totals.has(u.id)))&&contains(u.name+' '+(u.username||''),query))
    .sort((a,b)=>(recent.get(b.id)?.createdAt||0)-(recent.get(a.id)?.createdAt||0)||a.name.localeCompare(b.name));
   return list.map(u=>{
    const r=recent.get(u.id),blockedHere=ownBlock(u.id);
    const initials=u.name.split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase();
    const photo=u.photo&&!Campus.locked(u)?`<img alt="" src="${esc(u.photo)}">`:esc(initials);
    const summary=blockedHere?'Unblock':!r?'Start a chat':mine(r.from)?r.readAt?'Read ✓✓':'Sent ✓':r.readAt?'Conversation':'New message';
    return command(blockedHere?'unblock':'open',u.id,`<span class="dm-pic">${photo}</span><span class="dm-ident"><strong>${esc(u.name)}</strong><small>${summary}</small></span><span class="dm-trail">${r&&!blockedHere?timeLabel(r.createdAt):''}${!blockedHere?count(totals.get(u.id)):icon('shield',16)}</span>`,'dm-person'+(peer===u.id?' selected':''));
   }).join('')||blank(query?'No matches':section==='Blocked'?'Nobody blocked':section==='Unread'?'You’re all caught up':'No accepted friends yet',section==='All'&&!query?'Add friends in the directory to start a chat.':'');
  }
  function updatePeople(){
   const list=$('#dm-people');if(list)list.innerHTML=contacts();
   const dot=$('#dm-unread');if(dot)dot.innerHTML=count(unread().length);
  }
  function compose(){
   return `<form id="dm-form" class="dm-form stack tight" data-form="dmSend" data-id="${esc(peer)}">
    <details><summary>${icon('image',16)} Photo ${icon('mic',16)} Voice note</summary>
     <div class="dm-attachments stack tight"><div class="photo-field stack tight">
     <div class="row wrap"><label class="file-btn">${icon('image',15)}Upload photo<input type="file" data-photo accept="image/*" aria-label="Upload chat photo"></label>
     ${btn('media','openCamera',icon('camera',15)+'Take photo','secondary')}</div>
     <input type="hidden" name="upload"><div class="preview" hidden><img alt="Chat photo preview">${ib('clearImage','','close','Remove photo')}</div></div>
     ${Studio.tools()}</div></details>
    <div class="dm-write"><textarea maxlength="2000" rows="1" aria-label="Private message" name="body" placeholder="Write a message…"></textarea>
     <button type="submit" aria-label="Send message" class="primary">${icon('send',19)}<span>Send</span></button></div>
    <small>Each message disappears after 24 hours.</small></form>`;
  }
  function page(){
   const u=peer?who(peer):null;
   const selected=live()&&CampusStore.chatPush()&&globalThis.Notification?.permission==='granted';
   return `<div class="dm-grid ${u?'dm-open':''}">
    <section class="panel dm-inbox stack">
     <div class="between"><h2>Messages <span id="dm-unread">${count(unread().length)}</span></h2>${ib('nav','friends','friends','Find friends')}</div>
     <label class="searchbox">${icon('search',16)}<input type="search" id="dm-query" aria-label="Search friends" placeholder="Search friends" value="${esc(query)}"></label>
     <div class="tabs">${['All','Unread','Blocked'].map(t=>command('tab',t,t,t===section?'selected':'')).join('')}</div>
     <div id="dm-people">${contacts()}</div>
     <div class="dm-settings">${live()?command('alerts',selected?'off':'on',icon('bell',16)+(selected?'Turn off message alerts':'Enable message alerts'),'secondary'):'<small>Demo chats stay in this browser. Sign in for private messaging.</small>'}
     ${live()?'<small>Device alerts omit names and message content. Delivery may take a few minutes.</small>':''}</div>
    </section>
    <section class="panel dm-room">${u?`<header class="dm-head">
     ${ib('dm','back:','prev','Back to inbox','dm-back')}
     ${author(u,'<span id="dm-presence">Checking status…</span>',40)}
     <div class="row">${ib('dm','report:'+u.id,'flag','Report user')}${ib('dm','block:'+u.id,'shield','Block user')}</div>
    </header><div role="log" aria-label="Private conversation" aria-live="polite" id="dm-log"></div>${compose()}`:
    `<div class="dm-empty"><span>${icon('messages',35)}</span><h2>${ui.dmPeer&&!ready()?'Connecting…':ui.dmPeer?'Chat unavailable':'Message a friend'}</h2><p class="muted">Choose an accepted friend to share a photo, send a voice note or chat. Messages expire in 24 hours.</p>${btn('nav','friends','Find friends','secondary')}</div>`}</section></div>`;
  }
  function bubble(r){
   const v=live()?bodies.get(r.key):r,out=mine(r.from);
   if(!v)return failed.has(r.key)?command('retry',r.key,'Retry loading message','text-btn'):'<small class="dm-wait">Loading message…</small>';
   return `<article class="dm-bubble ${out?'out':'in'}" data-letter="${esc(r.key)}">
     ${v.image?picture(v.image,'Private chat photo'):''}${Studio.playback(v.audio)}
     ${v.body?`<p>${SharedLinks.richText(v.body,nl)}</p>`:''}
     <footer>${timeLabel(r.createdAt)}${out?`<span class="${r.readAt?'dm-read':''}">${r.readAt?'✓✓ Read':'✓ Sent'}</span>${ib('dm','remove:'+r.key,'trash','Delete my message')}`:''}</footer></article>`;
  }
  const activeRows=()=>all().filter(r=>other(r)===peer);
  function acknowledge(ids){
   if(overlay||document.visibilityState==='hidden'||!linked(peer)||!ids.length)return;
   const rows=activeRows().filter(r=>ids.includes(r.key)&&incoming(r)&&!reading.has(r.key));
   if(!rows.length)return;
   if(!live()){
    rows.forEach(r=>r.readAt=CampusTime.now());save();changed();return;
   }
   rows.forEach(r=>reading.add(r.key));
   const token=life;
   backend().mark(rows).catch(()=>{if(token===life)toast('Read receipts will retry when you reopen this chat.')})
    .finally(()=>{if(token===life)rows.forEach(r=>reading.delete(r.key))});
  }
  function observe(log){
   observer?.disconnect();
   const token=life;
   if(!log||!peer||typeof IntersectionObserver==='undefined')return;
   observer=new IntersectionObserver(entries=>{
    if(token!==life||!log.isConnected)return;
    acknowledge(entries.filter(e=>e.isIntersecting&&e.target.isConnected).map(e=>e.target.dataset.letter));
   },{threshold:0.1});
   for(const el of $$('.dm-bubble.in',log))observer.observe(el);
  }
  function renderLog(){
   if(!peer||!linked(peer))return;
   status();
   const log=$('#dm-log');if(!log)return;
   const list=activeRows(),items=list.slice(0,limit).reverse(),token=life;
   if(live()){
    const need=items.filter(r=>!bodies.has(r.key)&&!waiting.has(r.key)&&!failed.has(r.key));
    if(need.length){
     need.forEach(r=>waiting.add(r.key));
     Promise.all(need.map(async r=>{
      let message;
      try{message=await backend().read(r,peer)}catch{}
      if(token!==life)return;
      waiting.delete(r.key);
      if(!activeRows().some(x=>x.key===r.key))return;
      if(message)bodies.set(r.key,message);else failed.add(r.key);
     })).then(()=>{if(token===life)renderLog()});
    }
   }
   const down=log.scrollHeight-log.scrollTop-log.clientHeight<90;
   const html=(list.length>limit?command('older','','Earlier messages','text-btn'):'')+
    (items.map(bubble).join('')||'<div class="dm-empty"><span>'+icon('messages',27)+'</span><strong>Start a conversation</strong><small>Only you and your friend can open this chat in StudyHub.</small></div>');
   if(log.dmContent!==html){
    // Preserve a playing voice note and the reader's scroll position when receipts arrive.
    const scroll=log.scrollHeight-log.scrollTop;
    const prior=new Map($$('audio',log).map(a=>[a.closest('[data-letter]')?.dataset.letter,a]));
    log.innerHTML=html;log.dmContent=html;
    for(const a of $$('audio',log)){
     const old=prior.get(a.closest('[data-letter]')?.dataset.letter);
     if(old&&!old.paused)a.replaceWith(old);
    }
    if(down||!log.dataset.started)log.scrollTop=log.scrollHeight;else log.scrollTop=log.scrollHeight-scroll;
    log.dataset.started='1';
   }
   observe(log);
  }
  function dialog(id){
   const [op,to]=id.split(':'),u=who(to);
   if(op==='report'&&u)return ['Report '+esc(u.name),form('dmReport',
    '<p>Only the owner receives the account names and reason. No conversation, photos or audio are attached.</p>'+
    select('Reason','reason',['Spam','Harassment','Scam','Inappropriate content','Other'],'Spam'),'Submit report',to)];
   const labels={block:['Block '+(u?.name||'this account')+'?','This removes your friendship and stops new messages across StudyHub. You can unblock this person from Messages.','Block'],
    unblock:['Unblock this account?','You’ll be able to send friend requests again. A new request is needed to chat.','Unblock'],
    remove:['Delete this message?','This removes your message and any attachments for both people.','Delete']};
   const [title,text,label]=labels[op];
   return [esc(title),`<div class="stack"><p>${text}</p><div class="form-end">${btn('close','','Cancel','secondary')}${command('confirm',id,label,op==='unblock'?'primary':'danger')}</div></div>`];
  }
  async function submitMessage(el,f){
   const to=el.dataset.id,from=data.active,report=el.dataset.form==='dmReport';
   if(!linked(to)||!report&&to!==peer)return toast('Messaging requires an accepted friendship.');
   const body=f.body||'',image=f.upload||'',audio=f.audio||'';
   if(!report){
    SharedLinks.check(body);
    if(!body&&!image&&!audio)return toast('Write a message or add a photo or voice note.');
    if(body.length>2000||image.length>266687||audio.length>600000)return toast('Try a shorter message or recording.');
   }
   const generation=life;
   el.dataset.loading='1';
   const controls=[...(el.elements||[])].filter(i=>!i.disabled);
   controls.forEach(c=>c.disabled=true);
   try{
    if(report){
     if(live())await backend().report(to,f.reason);
     else{data.localReports??=[];data.localReports.push({from,to,reason:f.reason});if(!save())return}
     if(generation===life){closeModal();toast(live()?'Report sent to the StudyHub owner.':'Demo report saved on this device.')}
     return;
    }
    if(live())await backend().send(to,body,image,audio);
    else{
     data.directMail??=[];
     data.directMail.push({key:uid(),from,to,body,image,audio,createdAt:CampusTime.now(),readAt:0});
     if(!save())return;
    }
    if(life!==generation)return;
    if(el.isConnected)el.outerHTML=compose();
    changed();
    const log=$('#dm-log');if(log)log.scrollTop=log.scrollHeight;
   }catch{toast('Could not send. Check your connection and friendship status.')}
   finally{delete el.dataset.loading;controls.forEach(c=>c.disabled=false)}
  }
  async function action(id,el){
   const [op,target,value]=id.split(':');
   if(op==='inbox'||op==='back'){section=op==='inbox'&&unread().length?'Unread':'All';query='';return nav('messages')}
   if(op==='open'&&linked(target))return nav('messages',target);
   if(op==='tab'){section=target;query='';return draw()}
   if(op==='older'){limit+=20;return renderLog()}
   if(op==='retry'){failed.delete(target);return renderLog()}
   if(['block','unblock','remove','report'].includes(op))return openModal('dmDialog',id);
   if(el)el.disabled=true;
   try{
    if(op==='alerts'&&live()){
     const yes=target==='on';
     if(yes&&(!globalThis.Notification||await Notification.requestPermission()!=='granted'))return toast('Enable notifications in site settings to receive message alerts.');
     await CampusStore.reminders(CampusStore.subscribed(),yes);
     draw();return toast(yes?'Message alerts enabled on this device.':'Message alerts turned off.');
    }
    if(op!=='confirm'||overlay?.kind!=='dmDialog'||overlay.id!==target+':'+value)return;
    if(target==='remove'){
     if(!activeRows().some(r=>r.key===value&&mine(r.from)))return closeModal();
     if(live())await backend().remove(value);
     else{data.directMail=data.directMail.filter(r=>r.key!==value);if(!save())return}
     bodies.delete(value);closeAll();changed();return toast('Message deleted.');
    }
    if(mine(value)||!who(value)&&!ownBlock(value))return;
    const yes=target==='block';
    if(live())await backend().block(value,yes);
    else{
     const u=me(),v=who(value);
     data.dmBlocks=(data.dmBlocks||[]).filter(b=>!(mine(b.from)&&b.to===value));
     if(yes){
      data.dmBlocks.push({from:u.id,to:value});
      u.friends=u.friends.filter(x=>x!==value);v.friends=v.friends.filter(x=>x!==u.id);
      data.requests=(data.requests||[]).filter(x=>!((mine(x.from)&&x.to===value)||(mine(x.to)&&x.from===value)));
     }
     if(!save())return;
    }
    section=yes?'All':'Blocked';query='';closeAll();
    if(current==='messages')nav('messages');else draw();
    toast(yes?'Account blocked.':'Account unblocked.');
   }catch{toast('Could not finish that action. Check your connection or device permissions.')}
   finally{if(el)el.disabled=false}
  }
  function filter(value){query=value;updatePeople()}
  function resume(){if(current==='messages'&&peer)observe($('#dm-log'))}
  return {page,dialog,action,filter,submitMessage,reset,changed,sync,renderLog,linked,blocked,ownBlock,shortcut,bell,status,resume,acknowledge};
})();
const views={dashboard,feed,friends:directory,messages:Messages.page,discuss:forum,vault,labs,calendar,grades,lost,marketplace:Marketplace.page,rides:Campus.rides,mess,profile:profilePage};
function suggestions(q=''){
 const items=[
 ...Object.entries(pages).map(([id,t])=>[id,t,'Page',id,'']),
 ...Academics.rows().map(c=>['vault',Curriculum.label(c.code,c.name),'Subject','course/'+c.slot,(Curriculum.aliases[c.code]||[]).join(' ')]),
 ['clock','Your Activity','Profile','profile/activity','likes comments saved my posts listings'],
 ...data.people.map(p=>['profile',p.name,'Student','friends/'+p.id,[p.username?'@'+p.username:'',...(Campus.locked(p)?[]:[p.roll,p.branch,p.skills.join(' ')])].join(' ')]),
 ...data.notes.map(n=>['vault',n.title,'Resource','vault/'+n.id,[n.subject,n.type,n.text,n.file?.name,who(n.author)?.name].join(' ')]),
 ...data.posts.filter(Campus.allowed).map(p=>['feed',p.body.slice(0,90)||p.link||'Post by '+who(p.author).name,'Post','feed/'+p.id,[p.body,p.link,who(p.author).name].join(' ')]),
 ...data.threads.map(t=>['discuss',t.title,'Thread','discuss/'+t.id,t.channel+' '+t.body])
 ];
 paletteIndex=0;
 return items.filter(([,title,type,id,more])=>contains([title,type,id,more].join(' '),q)).map(([i,title,type,id],j)=>btn('jump',id,icon(i,17)+`<span>${esc(title)}</span><small>${type}</small>`,j===0?'current':'')).join('')||blank('No results for this search');
}
function modalView({kind,id}){
 const u=me();
 switch(kind){
 case 'feedback':return ['Campus feedback',form('feedback','<small>Only the admin will see your name and feedback. Your submission expires after 48 hours.</small>'+area('Your suggestion','body','','required rows="5" maxlength="6000" autofocus')+'<small id="word-meter" aria-live="polite">0 / 100 words</small>','Send feedback')];
 case 'changeText':case 'dropText':return textDialog(kind,id);
 case 'dmDialog':return Messages.dialog(id);
 case 'activityDelete':return Activity.confirm(id);
 case 'privacy':return ['Device access',Studio.privacy()];
 case 'palette':return ['Search StudyHub',`<div class="stack"><label class="searchbox">${icon('search')}<input autofocus type="search" id="cmd" placeholder="Pages, subjects, people, notes, posts or discussions…" aria-label="Search everything"></label><div id="suggestions">${suggestions()}</div><small>↑ ↓ to navigate · Enter to open · Esc to close</small></div>`,'palette'];
 case 'cloud':return Cloud.dialog(id);
 case 'campus':return Campus.dialog(id);
 case 'market':return Marketplace.dialog(id);
 case 'semester':return Academics.dialog();
 case 'accountMenu':return ['Your account',`<div class="stack">${author(u)}${socials(u)}${btn('nav','profile','Profile &amp; Socials','secondary')}${btn('open','edit','Edit Profile &amp; Links','secondary')}${btn('activity','open','Your Activity','secondary')}${btn('cloud','security','Security &amp; Password','secondary')}${typeof Cloud==='undefined'?'':btn('cloud','home',live()?'Account &amp; sync':'Sign in or create account','primary')}${live()?'':btn('open','accounts','Switch account / Sign up','secondary')}</div>`];
 case 'accounts':return ['Switch account / Sign up',`<div class="stack"><p class="muted">Local demo only. A simulated code appears here. No email is sent.</p>
 ${data.people.filter(p=>p.email).map(p=>btn('switch',p.id,`${esc(p.name)}${mine(p.id)?' · Current':''}<small>${esc(p.email)}</small>`,'secondary wrap')).join('')}
 ${form('signup',field('Email address','email','','type="email" required maxlength="120"')+field('Name for a new account','name','','maxlength="50"'),'Get demo code')}</div>`];
 case 'otp':return ['Verify email',form('otp',`<p>${esc(otp.email)}</p><p class="muted">Your simulated verification code is <b>${otp.code}</b>.</p>${field('Six-digit code','code','','required autofocus inputmode="numeric" pattern="[0-9]{6}" maxlength="6"')}`,'Verify &amp; switch')];
 case 'reset':return ['Reset demo data?',`<div class="stack"><p>This restores the original sample content and removes all StudyHub accounts, photos, entries and changes saved in this browser. This cannot be undone.</p><div class="form-end">${btn('close','','Cancel','secondary')}${btn('confirmReset','','Reset Demo Data','danger')}</div></div>`];
 case 'edit':return ['Edit Profile &amp; Links',editProfile()];
 case 'peer':if(Campus.locked(who(id)))return ['Student profile',Campus.lockCard(who(id))];return ['Student profile',`<div class="stack">${idCard(who(id))}<h3>Posts</h3>${sharedPosts(id)+ownPosts(id).map(p=>postCard(p)).join('')||blank('No posts yet')}</div>`,'wide'];
 case 'post':return ['Post &amp; comments',postCard(post(id),'detail'),'wide'];
 case 'delete':return ['Delete your post?',`<div class="stack"><p>This will remove the post and its comments.</p><div class="form-end">${btn('close','','Cancel','secondary')}${btn('deletePost',id,'Delete post','danger')}</div></div>`];
 case 'copy':return ['Share link',`<p>${live()?'Share this link with a verified StudyHub user.':'Copy the address below. Local entries are only available in the same browser.'}</p><input readonly autofocus value="${esc(id)}" aria-label="Share link">`];
 case 'thread':return ['Discussion',threadDetail(thread(id)),'wide'];
 case 'newThread':return ['New Thread',form('newThread',select('Channel','channel',channels.map(c=>'r/'+c),ui.channel)+field('Title','title','','required maxlength="155"')+area('Body','body','','rows="6" required maxlength="7000" placeholder="Use **bold**, `inline code` or triple backticks for a code block."')+field('Flair (optional)','flair','','maxlength="25"'),'Create thread')];
 case 'resource':return Vault.details(id);
 case 'deleteNote':return Vault.confirmView(id);
 case 'newNote':return Vault.formView();
 case 'newLab':return ['Add Lab',form('newLab',field('Title','title','','required maxlength="125"')+select('Subject','subject',Campus.subjectsForForm(true))+select('Language','lang',['C++','C','Python','Java','SQL','JavaScript','Other'])+field('Due date (optional)','due','','type="date"')+area('Source code','code','','required rows="8" maxlength="40000" spellcheck="false"'),'Save lab')];
 case 'code':{const l=find(u.labs,id);return ['Code preview',`<div class="stack"><h3>${esc(l.title)}</h3><div>${tag(l.lang)}</div><pre><code>${highlight(l.code)}</code></pre></div>`,'wide']}
 case 'newCard':return ['Add Custom Flashcard',form('newCard',select('Subject','subject',Campus.subjectsForForm())+area('Question','q','','required maxlength="160"')+area('Answer','a','','required maxlength="340" rows="4"'),'Add card')];
 case 'newEvent':return ['Add Event',form('newEvent',field('Event name','title','','required maxlength="100"')+select('Type','kind',kinds)+Academics.eventSubject()+field('Date','date',ui.date,'required type="date" min="1900-01-01" max="2200-12-31"')+field('Time','time','10:00','type="time" required'),'Save event')];
 case 'newCourse':return ['Add subject',form('newCourse',field('Subject','name','','required maxlength="60" list="term-subjects"')+'<datalist id="term-subjects">'+opts(Campus.subjectsForForm())+'</datalist>'+`<div class="two form-grid">${field('Credits','credits',3,'type="number" step="0.5" required min="0" max="100"')}${field('Grade points','grade',8,'type="number" step="0.01" required min="0" max="10"')}${field('Classes attended','attended',0,'type="number" required min="0" max="10000"')}${field('Classes held','total',0,'type="number" required min="0" max="10000"')}</div>`,'Add subject')];
 case 'dropItem':return ['Delete report?',`<div class="stack"><p>This removes the item and its photo from Lost &amp; Found.</p><div class="form-end">${btn('close','','Cancel','secondary')}${btn('eraseItem',id,'Delete report','danger')}</div></div>`];
 case 'editItem':case 'newItem':{
  const edit=kind==='editItem',o=edit?find(data.items,id):{};
  if(edit&&(!activeReport(o)||!mine(o.author)))return ['Report unavailable',btn('close','','Close')];
  return [edit?'Edit report':'Report Item',form(kind,
   '<small>Reports expire seven days after posting. Share only public contact details. Uploaded photos are compressed to 200 KB or less.</small>'+
   select('Status','type',['Lost','Found'],o.type||ui.item)+field('Item','title',o.title||'','required maxlength="100"')+
   field('Location','where',o.where||'','required maxlength="100"')+area('Description','info',o.info||'','maxlength="500"')+
   field('Contact information','contact',o.contact||'','required maxlength="150"')+
   (o.image?picture(o.image,o.title)+'<label class="row"><input type="checkbox" name="removePhoto">Remove current photo</label>':'')+
   (o.audio?Studio.playback(o.audio)+'<label class="row"><input type="checkbox" name="removeVoice">Remove voice note</label>':'')+
   imageField(),edit?'Save changes':'Report item',id)];
 }
 }
}

// All controls use delegated events so dynamically rendered content remains interactive.
function switchTo(id){
 data.active=id;restoreView();otp=null;collapsed.clear();
 if(save()){closeAll();nav('dashboard');toast('Signed in as '+me().name)}
}
async function share(target){
 const url=location.href.split('#')[0]+'#'+target;
 try{await navigator.clipboard.writeText(url);toast(live()?'Campus link copied':'Link copied. New entries are local to this browser.')}
 catch{
 const area=document.createElement('textarea');area.value=url;(modal.open?modal:document.body).append(area);area.select();
 let ok=false;try{ok=document.execCommand('copy')}catch{}area.remove();
 if(ok)toast('Link copied');else openModal('copy',url);
 }
}
function handle(action,id,el){
 const u=me();
 if(live()&&(['switch','confirmReset'].includes(action)||(action==='open'&&['accounts','reset','otp'].includes(id))))return;
 if(['heart','comments','repost','savePost','saveThread','thread'].includes(action))SmartFeed.mark(id);
 if(action==='upvote'||action==='downvote')SmartFeed.mark(id.split(':')[0]);
 if(action==='share'&&/^(feed|discuss)\//.test(id))SmartFeed.mark(id.split('/')[1]);
 switch(action){
 case 'changeText':case 'dropText':if(writtenObject(id))return openModal(action,id);return;
 case 'reminders':return reminderChoice(Number(id),el);
 case 'removeText':return modifyText(id);
 case 'dm':return Messages.action(id,el);
 case 'activity':return Activity.action(id,el);
 case 'timeline':return SmartFeed.action(id,el);
 case 'cloud':return Cloud.action(id);
 case 'campus':return Campus.action(id,el);
 case 'market':return Marketplace.action(id,el);
 case 'vault':return Vault.action(id,el);
 case 'study':return Academics.action(id,el);
 case 'media':return Studio.action(id,el);
 case 'light':return Campus.chooseTheme(({System:'Dark',Dark:'Light',Light:'System'})[Campus.mode()]);
 case 'drawer':return drawer(!document.body.classList.contains('drawer'));
 case 'nav':return nav(id);
 case 'open':return openModal(id);
 case 'close':return closeModal();
 case 'peer':if(mine(id))return nav('profile');if(overlay?.kind==='peer'&&overlay.id===id)return closeModal();return openModal('peer',id);
 case 'jump':{
  const [page,key]=id.split('/');
  if(page!=='course')return nav(page,key);
  const subject=Academics.rows().find(row=>row.slot===key);
  if(!subject)return toast('Choose your semester to view this subject.');
  Object.assign(ui,{noteScope:'My semester',noteQuery:'',uploader:'',type:'All',subject:subject.name,starred:false});
  return nav('vault');
 }
 case 'accent':u.accent=(u.accent+1)%4;return commit(['Ocean blue','Lavender','Mint','Sunset'][u.accent]+' accent');
 case 'choose':{
 const [key,value]=id.split(':');if(key==='noteScope'){ui.subject='All';ui.uploader=''}ui[key]=key==='day'?days.indexOf(value):value;
 if((key==='feed'||key==='sort')&&value==='Bookmarks')void SmartFeed.bookmarks(key==='feed'?'feed':'discuss');
 return draw()}

 case 'saveThread':case 'savePost':case 'saveNote':{
  flip(u.saved,id);const on=u.saved.includes(id);
  Activity.bookmark(u,id,action,on);
  if(commit(on?'Bookmarked':'Bookmark removed')&&live()&&action!=='saveNote')return CampusStore.state().timeline.saveSignal(id,on);
  return}
 case 'heart':flip(post(id).hearts,u.id);Activity.liked(id,post(id).hearts.includes(u.id));return commit();
 case 'repost':flip(post(id).shares,u.id);return commit(post(id).shares.includes(u.id)?'Reposted to your profile':'Repost removed');
 case 'comments':
 if(overlay?.kind==='post'&&overlay.id===id){$('.replies input',modal)?.focus();return}
 openModal('post',id);$('.replies input',modal)?.focus();return;
 case 'openDelete':return openModal('delete',id);
 case 'deletePost':
 if(!mine(post(id).author))return;
 data.posts=data.posts.filter(p=>p.id!==id);for(const p of data.people){p.saved=p.saved.filter(x=>x!==id);delete p.savedInfo?.[id];delete p.likedAt?.[id]}
 closeAll();return commit('Post deleted');
 case 'clearImage':{
 const box=el.closest('.photo-field');delete box.dataset.loading;clearTimeout($('[name=imageUrl]',box)?.delay);$$('input',box).forEach(i=>i.value='');return preview(box,'')}
 case 'share':return share(id);
 case 'thread':
 if(overlay?.kind==='thread'&&overlay.id===id){$('form textarea',modal).focus();return}
 return openModal('thread',id);
 case 'reply':overlay.reply=id;paintModal();$$('textarea',modal).at(-1)?.focus();return;
 case 'cancelReply':overlay.reply=null;return paintModal();
 case 'collapse':if(collapsed.has(id))collapsed.delete(id);else collapsed.add(id);return paintModal();
 case 'upvote':case 'downvote':{
 const [tid,cid]=id.split(':'),t=thread(tid),target=tid===cid?t:find(t.comments,cid),v=action==='upvote'?1:-1;
 target.votes[u.id]=target.votes[u.id]===v?0:v;Activity.liked(cid,target.votes[u.id]===1);return commit()}
 case 'starred':ui.starred=!ui.starred;return draw();
 case 'noteUp':{const n=find(data.notes,id);if(!n)return toast('Material unavailable.');flip(n.ups,u.id);return commit()}
 case 'download':return VaultFiles.download(find(data.notes,id));
 case 'resource':case 'code':return openModal(action,id);
 case 'done':{const l=find(u.labs,id);l.done=!l.done;return commit(l.done?'Lab completed':'Marked pending')}
 case 'flip':el.setAttribute('aria-pressed',el.classList.toggle('flipped'));return;
 case 'card':ui.card+=Number(id);$('#deck').innerHTML=flash();return;
 case 'shuffle':{
 const first=deck().id;
 for(let i=ui.deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[ui.deck[i],ui.deck[j]]=[ui.deck[j],ui.deck[i]]}
 ui.card=ui.deck[0]===first?1:0;$('#deck').innerHTML=flash();return toast('Deck shuffled')}
 case 'date':ui.date=id;return draw();
 case 'month':{const d=asDate(ui.date);d.setDate(1);d.setMonth(d.getMonth()+Number(id));ui.date=dateKey(d);return draw()}
 case 'eventJump':ui.date=id;return nav('calendar');
 case 'deleteEvent':u.events=u.events.filter(e=>e.id!==id);return commit('Event deleted');
 case 'removeCourse':return Academics.remove(id);
 case 'dropItem':case 'editItem':case 'eraseItem':{
  const o=find(data.items,id);if(!activeReport(o)||!mine(o.author))return;
  if(action!=='eraseItem')return openModal(action,id);
  data.items=data.items.filter(x=>x.id!==id);closeAll();return commit('Report deleted.');
 }
 case 'resolve':{const o=find(data.items,id);if(!activeReport(o)||!mine(o.author))return;o.resolved=!o.resolved;return commit(o.resolved?'Item resolved':'Report reopened')}
 case 'poll':u.poll=u.poll===+id?-1:+id;return commit(u.poll===-1?'Vote withdrawn':'Vote saved');
 case 'switch':return switchTo(id);
 case 'confirmReset':SmartFeed.resetDemo();try{localStorage.removeItem(KEY+'.views')}catch{toast('Could not reset preferences. Check local storage.');return}data=seed();VaultFiles.reset();return switchTo('om');
 }
}
function submit(formEl){
 const kind=formEl.dataset.form,target=formEl.dataset.id,u=me(),time=CampusTime.now(),id=(live()?u.id+'_':'')+uid(),author=u.id;
 if(kind==='cloud')return Cloud.submitForm(formEl);
 if(live()&&['signup','otp'].includes(kind))return;
 if(formEl.dataset.loading)return;
 if(kind==='newNote'&&formEl.querySelector('[data-loading]'))return toast('Wait for the file to finish loading.');
 if(formEl.querySelector('[data-loading]'))return toast(kind==='market'?'Wait for the item photo to finish compressing.':'Stop recording and wait for the preview before submitting.');
 const f=Object.fromEntries([...new FormData(formEl)].filter(([,v])=>typeof v==='string').map(([k,v])=>[k,v.trim()]));
 if($$('[required]',formEl).some(i=>!i.value.trim()))return toast('Fill in all required fields.');
 if(['post','comment','newThread','reply','newNote','edit','newItem','editItem','campus','market','changeText','feedback'].includes(kind)){
  for(const [k,v] of Object.entries(f))if(!['upload','audio'].includes(k)&&v)SharedLinks.check(v);
 }
 if(kind==='dmSend'||kind==='dmReport')return Messages.submitMessage(formEl,f).catch(err=>toast(err instanceof SharedLinks.LinkError?err.message:'Unable to send this message.'));
 if(kind==='feedback')return sendFeedback(f.body,formEl);
 if(kind==='changeText')return modifyText(target,f);
 if(kind==='market')return Marketplace.submit(formEl,f);
 if(kind==='campus')return Campus.submit(formEl,f);
 if(kind==='semester')return Academics.submit(f);
 const image=f.upload||normalise(f.imageUrl||'');
 if(f.imageUrl&&!f.upload){
  const box=$('.photo-field',formEl),img=$('.preview img',box);
  clearTimeout(formEl.elements.namedItem('imageUrl').delay);
  if(img.src!==image)preview(box,image);
  if(!img.complete)return toast('The image is loading. Submit again when its preview appears.');
  if(!img.naturalWidth)return toast('This image did not load. Use a direct link to an image or upload it.');
 }
 let msg='',keep=false;
 switch(kind){
 case 'signup':{
 const email=f.email.toLowerCase();
 if(!data.people.some(p=>p.email===email)&&!f.name)return toast('Enter your name for the new account.');
 otp={email,name:f.name,code:String(100000+Math.floor(Math.random()*900000))};
 return openModal('otp')}
 case 'otp':{
 if(!otp||otp.code!==f.code)return toast('The demo code does not match.');
 let p=data.people.find(p=>p.email===otp.email);
 if(!p){p=account(id,otp.name,otp.email);data.people.push(p)}
 return switchTo(p.id)}
 case 'edit':{
 const links=Object.fromEntries(Object.keys(services).map(k=>[k,normalise(f[k])]));
 const username=(f.username||'').replace(/^@/,'').toLowerCase();
 if(username&&!/^[a-z][a-z0-9_]{2,23}$/.test(username))return toast('Use 3–24 letters, digits or underscores and start with a letter.');
 if(username&&data.people.some(p=>p.id!==u.id&&p.username===username))return toast('That username is already taken. Try another one.');
 if(!f.name||f.name.length>50)return toast('Use a display name of 1–50 characters.');
 const changed={...u,username,name:f.name,branch:f.branch||u.branch,year:+f.year||u.year,bio:f.bio,roll:f.roll,skills:f.skills.split(',').map(x=>x.trim()).filter(Boolean),links,photo:f.remove?'':f.upload||u.photo};
 if(live())return Cloud.editProfile(changed,formEl);
 Object.assign(u,changed);
 msg='Profile updated';break}
 case 'post':
 if(!image&&!f.audio&&!f.body&&!f.link)return toast('Add text, a link, a photo or a voice note to post.');
 data.posts.unshift({id,author,time,body:f.body,tag:f.tag,link:normalise(f.link),image,audio:f.audio||'',likes:0,boosts:0,hearts:[],shares:[],replies:[]});
 SmartFeed.published('feed');msg=live()?'Post added':'Post published locally';break;
 case 'comment':SmartFeed.mark(target);post(target).replies.push({id,author,time,body:f.body});keep=true;break;
 case 'newThread':
 data.threads.unshift({id,author,time,channel:f.channel.slice(2),title:f.title,body:f.body,flair:f.flair,base:0,votes:{},comments:[]});
 ui.channel=f.channel;SmartFeed.published('discuss');msg='Thread created';break;
 case 'reply':
 SmartFeed.mark(target);thread(target).comments.push({id,author,time,parent:f.parent,body:f.body,base:0,votes:{}});
 overlay.reply=null;keep=true;msg='Reply added';break;
 case 'newNote':{
  const note={id,author,time,term:Academics.term(),title:f.title,type:f.type,subject:f.subject,text:f.text||'',url:normalise(f.url),ups:[],base:0};
  if(!Vault.canSubmit(formEl,note))return;
  data.notes.unshift(note);Vault.resetFilters();msg='Resource added';break}
 case 'newLab':u.labs.unshift({...f,id,term:Academics.term(),done:false});ui.lab='All';msg='Lab added';break;
 case 'newCard':u.cards.push({id,...f,term:Academics.term()});ui.deck=[];ui.card=Academics.cards().length-1;msg='Flashcard added';break;
 case 'newEvent':u.events.push({id,...f,term:Academics.term()});ui.date=f.date;msg='Event added';break;
 case 'newCourse':{
 if(+f.attended>+f.total)return toast('Attended classes cannot exceed held classes.');
 u.courses.push({id,term:Academics.term(),name:f.name,credits:+f.credits,grade:+f.grade,attended:+f.attended,total:+f.total});msg='Subject added';break}
 case 'editItem':{
  const o=find(data.items,target);
  if(!activeReport(o)||!mine(o.author))return toast('This report is no longer available.');
  Object.assign(o,{title:f.title,type:f.type,where:f.where,info:f.info,contact:f.contact,image:image||(f.removePhoto?'':o.image),audio:f.audio||(f.removeVoice?'':o.audio)});
  msg='Report updated';break;
 }
 case 'newItem':
 data.items.unshift({id,author,time,title:f.title,type:f.type,where:f.where,info:f.info,contact:f.contact,image,audio:f.audio||'',resolved:false});
 ui.item='All';ui.itemQuery='';msg='Item reported';break;
 default:return;
 }
 if(!save())return;
 if(kind==='post')formEl.remove();
 if(keep&&formEl.elements)formEl.elements.namedItem('body').value='';
 if(!keep&&modal.open)closeAll();
 rememberView();
 draw();
 if(kind==='comment')modal.scrollTop=modal.scrollHeight;
 if(msg)toast(msg);
}
document.addEventListener('click',e=>{
 if(e.target.matches?.('.skip')){e.preventDefault();main.focus();return}
 const el=e.target.closest('[data-action]');
 if(el){
  const {action,id}=el.dataset;handle(action,id,el);
  if(['choose','starred','card','shuffle','date','month','eventJump'].includes(action))rememberView();
 }
});
document.addEventListener('submit',e=>{
 e.preventDefault();try{submit(e.target)}catch(err){if(err instanceof SharedLinks.LinkError)return toast(err.message);toast('Unable to save. Check the form and try again.');throw err}
});
document.addEventListener('input',e=>{
 const el=e.target;
 if(el.form?.dataset.form==='feedback'&&el.name==='body'){
  const n=splitWords(el.value).length;$('#word-meter').textContent=n+' / 100 words';
  el.setCustomValidity(n>100?'Keep feedback within 100 words.':'');
 }
 if(el.id==='dm-query')return Messages.filter(el.value);
 if(el.id==='cmd')$('#suggestions').innerHTML=suggestions(el.value);
 if(current==='marketplace')Marketplace.draft(el);
 if(el.dataset.search){ui[el.dataset.search]=el.value;$('#results').innerHTML=({peerQuery:peerResults,noteQuery:noteResults,itemQuery:itemResults,marketQuery:Marketplace.results})[el.dataset.search]()}
 if(el.name==='imageUrl'){
 const box=el.closest('.photo-field');
 if(el.value){delete box.dataset.loading;$('[name=upload]',box).value='';$('[data-photo]',box).value=''}
 clearTimeout(el.delay);
 el.delay=setTimeout(()=>{try{preview(box,normalise(el.value))}catch{preview(box,'')}},300);
 }
 if(current==='grades'&&el.tagName==='INPUT'&&main.contains(el))recalc(el);
});
document.addEventListener('change',async e=>{
 const el=e.target;
 if(el.name==='collegeSemester'){ui.collegeSemester=Number(el.value);return draw()}
 if(Marketplace.change(el)||Academics.change(el)||Campus.change(el))return;
 if(el.closest('.filters')){ui[el.name]=el.value;$('#results').innerHTML=noteResults();rememberView()}
 if(el.dataset.search)rememberView();
 if(el.matches('[data-photo]'))return el.form?.dataset.form==='edit'?Photo.pick(el):loadPhoto(el);
 if(el.matches('[data-fallback]'))await Studio.fallback(el);
 if(el.id==='textFile')return Vault.picked(el);
});
document.addEventListener('error',e=>{
 const el=e.target;if(el.tagName!=='IMG')return;
 if(el.matches('.picture'))el.replaceWith(Object.assign(document.createElement('small'),{textContent:'Image unavailable. Check the source or connection.'}));
 if(el.closest('.preview')){el.closest('.preview').hidden=true;toast('Unable to preview this image. Check the link.')}
},true);
document.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.target?.form?.id==='dm-form'&&e.target.name==='body'&&matchMedia('(pointer:fine)').matches){
  e.preventDefault();e.target.form.requestSubmit();return;
 }
 if($('#shell')?.hidden)return;
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
 if(Studio.active()||$('#crop')?.open){e.preventDefault();return}
 e.preventDefault();if(overlay?.kind==='palette')closeModal();else openModal('palette');return;
 }
 if(e.key==='Escape'&&!modal.open&&document.body.classList.contains('drawer'))drawer(false);
 if(overlay?.kind!=='palette'||e.target.id!=='cmd')return;
 const options=$$('#suggestions button');if(!options.length)return;
 if(e.key==='Enter'){e.preventDefault();options[paletteIndex].click()}
 if(['ArrowUp','ArrowDown'].includes(e.key)){
 e.preventDefault();options[paletteIndex].classList.remove('current');
 paletteIndex=(paletteIndex+(e.key==='ArrowUp'?-1:1)+options.length)%options.length;
 options[paletteIndex].classList.add('current');options[paletteIndex].scrollIntoView({block:'nearest'});
 }
});
modal.addEventListener('close',()=>{if($('#toast',modal))document.body.append($('#toast',modal))});
modal.addEventListener('cancel',e=>{e.preventDefault();closeModal()});
modal.addEventListener('click',e=>{
 if(e.target!==modal)return;
 const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal();
});
Studio.init();
// Keep timestamps up to date without rebuilding forms, moving the feed, or reading Firebase.
if(typeof setInterval==='function')setInterval(()=>{
 if(document.visibilityState==='hidden')return;
 for(const el of $$('time[data-since]'))el.textContent=relative(+el.dataset.since);
},30000);
window.addEventListener('hashchange',()=>{if(!$('#shell')?.hidden)route()});
window.addEventListener('storage',e=>{
 if(live()||e.key!==KEY||!e.newValue||e.newValue===previous)return;
 const next=parseDemo(e.newValue);if(!next)return;
 if(next.active!==data.active||overlay){closeAll();ui=defaults()}
 const changed=next.active!==data.active;previous=e.newValue;data=next;if(changed)restoreView();draw();
});
// Deferred scripts run after HTML parsing. Check the local account immediately.
if(typeof Cloud==='undefined'||!Cloud.init())route();
if('serviceWorker' in navigator&&['http:','https:'].includes(location.protocol)){
 const manifest=document.createElement('link');manifest.rel='manifest';manifest.href='./manifest.json';document.head.append(manifest);
 if(window.isSecureContext)navigator.serviceWorker.register('./sw.js').catch(()=>toast('Offline cache unavailable. The app still works online.'));
}
