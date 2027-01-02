'use strict';
const Campus=(()=>{
 const state=()=>live()?CampusStore.state():null;
 const creator=()=>live()&&me().isCreator===true;
 const badge=u=>live()&&u.isCreator===true?'<span class="verified" title="Verified Creator / Founder">'+icon('check',12)+' Creator / Founder</span>':'';
 const button=(id,label,cls='secondary',title='')=>btn('campus',id,label,cls,title);
 const edit=(key,label)=>creator()?button('edit:'+key,icon('edit',14)+label,'text-btn'):'';
 const locked=u=>!!u&&!mine(u.id)&&(live()?u.locked===true:u.isPrivate===true&&!isFriend(u.id));
 const allowed=p=>p&&!locked(who(p.author));
 const themes=['System','Dark','Light'],themeKey='studyhub.theme.v1';
 const os=typeof matchMedia==='function'?matchMedia('(prefers-color-scheme: dark)'):null;
 let choice;
 try{choice=localStorage.getItem(themeKey)}catch{}
 function mode(){return themes.includes(choice)?choice:me().light?'Light':'Dark'}
 function applyTheme(){
  const light=mode()==='System'?os?.matches===false:mode()==='Light';
  document.body.classList.toggle('light',light);
  const meta=$('meta[name="theme-color"]');if(meta)meta.content=light?'#edf1f9':'#0b0e15';
 }
 const deviceChange=()=>{if(choice==='System')applyTheme()};
 if(os?.addEventListener)os.addEventListener('change',deviceChange);
 else os?.addListener?.(deviceChange);
 function chooseTheme(next){
  if(!themes.includes(next))return;
  choice=next;
  try{localStorage.setItem(themeKey,next)}catch{toast('Unable to save this theme. Free up some device storage.')}
  applyTheme();draw();
 }
 function settings(){
  const u=me();
  return `<section class="panel block stack">
   ${heading('Appearance')}
   <div class="tabs">${themes.map(t=>btn('campus','theme:'+t,t,t===mode()?'selected':'','',`aria-pressed="${t===mode()}"`)).join('')}</div>
   <small>System follows this device’s colour scheme.</small>
   <div class="between wrap"><h3>Account visibility</h3>${btn('campus','privacy',u.isPrivate?'Private':'Public','secondary','','role="switch" aria-label="Private account" aria-checked="'+!!u.isPrivate+'"')}</div>
   <small>${u.isPrivate?'Among students, only accepted friends can see your full profile and posts.':'All members can see your profile and feed posts.'} Your directory name, avatar, forum activity and campus listings are visible to members. The owner can review profiles and posts for moderation and see your account email and phone.</small>
   </section>${feedbackCard()}${creator()?`<section class="panel block stack">${heading('Creator panel',badge(u))}
   ${catalog()}${edit('subjects','Add/Edit Subject')}${edit('menu:'+days[ui.day],'Edit Annapurna menu')}${edit('food','Add restaurant')}
   <small>Manage individual phone listings in Annapurna.</small><a class="secondary" target="_blank" rel="noopener noreferrer" href="https://omraj-1405.github.io/StudyHub/admin.html">Open StudyHub Admin ${icon('external',15)}</a></section>`:''}`;
 }

 // Starter subjects and sample menus remain available offline. The published
 // cohort is keyed by its branch, year and semester in the subjects collection.
 const branches={
  CSE:['DSA, OOP, Digital Systems','DBMS, TOC, OS, Computer Organisation','Computer Networks, Algorithms, Machine Learning','Software Engineering, Compilers, Cloud Computing','Artificial Intelligence, Project I','Industrial Training, Project II'],
  'CSE-AI':['DSA, OOP, Probability','DBMS, TOC, OS, Statistics','Machine Learning, Algorithms, Data Mining','Deep Learning, NLP, Computer Vision','Applied AI, Project I','Industrial Training, Project II'],
  ECE:['Network Theory, Signals, Digital Systems','Analog Electronics, Microprocessors','Communication Systems, DSP','VLSI, Embedded Systems','Wireless Communication, Project I','Industrial Training, Project II'],
  ME:['Thermodynamics, Mechanics','Fluid Mechanics, Manufacturing','Heat Transfer, Machine Design','CAD, Robotics','Automobile Engineering, Project I','Industrial Training, Project II'],
  CE:['Surveying, Solid Mechanics','Structural Analysis, Hydraulics','Concrete Technology, Geotechnical Engineering','Transportation, Hydrology','Construction Management, Project I','Industrial Training, Project II'],
  CHE:['Process Calculations, Thermodynamics','Fluid Mechanics, Heat Transfer','Mass Transfer, Reaction Engineering','Process Control, Plant Design','Process Safety, Project I','Industrial Training, Project II']
 };
 const meals=['Breakfast','Lunch','Snacks','Dinner'];
 const split=s=>[...new Set(s.split(/[,\n]/).map(x=>x.trim()).filter(Boolean))];
 const cohortKey=(branch,year,semester)=>branch+'_'+year+'_'+semester;
 function catalogDefaults(legacy=false){
  const subjects={},messMenu={};
  for(const [branch,terms] of Object.entries(branches)){
   ['Mathematics, Physics, Electrical Science, Programming','Mathematics, Python, Engineering Drawing, EVS',...terms].forEach((s,i)=>{
    const semester=i+1,year=Math.ceil(semester/2);
    subjects[cohortKey(branch,year,semester)]=branch==='CSE'&&!legacy?Curriculum.documentFor(semester):{branch,year,semester,names:split(s)};
   });
  }
  days.forEach((day,i)=>messMenu[day]=Object.fromEntries(meals.map((meal,j)=>[meal,split(menu[i][j])])));
  return {subjects,messMenu,foodContacts:{
   rajputana:{name:'Rajputana Divine',number:'9045452789',location:'Opposite JUET · Mohanpur, AB Road'},
   bonpizza:{name:'Bon Pizza',number:'8602267536',location:'Guna bus stand · Agra Mumbai Road'}
  }};
 }
 const fallback=catalogDefaults();
 function records(k){
  const current=state()?.data[k];
  return current??Object.entries(fallback[k]||{}).map(([key,v])=>({...v,key}));
 }
 const record=(k,id)=>records(k).find(r=>r.key===id)||fallback[k]?.[id];
 const previousCSE=catalogDefaults(true).subjects;
 const starter=(key,record)=>!record||(!record.version&&!record.courses&&JSON.stringify(record.names)===JSON.stringify(previousCSE[key]?.names));
 const validKey=key=>typeof key==='string'&&Object.hasOwn(fallback.subjects,key);
 function plan(key){
  if(!validKey(key))return null;
  const local=fallback.subjects[key],remote=record('subjects',key);
  if(!remote||!Array.isArray(remote.names)||(local.branch==='CSE'&&starter(key,remote)))return local;
  return {...remote,branch:local.branch,year:local.year,semester:local.semester};
 }
 function suggested(){
  const active=plan(me().term);if(active)return active;
  const branch=Object.keys(branches).sort((a,b)=>b.length-a.length).find(k=>me().branch.toUpperCase().endsWith(k))||'CSE';
  const year=Math.min(4,Math.max(1,+me().year||1));
  return plan(cohortKey(branch,year,year*2-1));
 }
 // The creator's browsing controls never change their student enrolment.
 function scope(){
  const active=suggested();
  const branch=ui.adminBranch||active.branch;
  const year=+ui.adminYear||active.year;
  const semester=+ui.adminSemester||(year===active.year?active.semester:year*2-1);
  const key=cohortKey(branch,year,semester);
  return {...plan(key),key};
 }
 function subjectsForForm(lab=false){
  if(validKey(me().term))return Academics.subjects(lab);
  return [...new Set([...suggested().names,...subjects,'Other'])];
 }
 function catalog(){
  const s=scope();
  return `<div class="stack tight">
   <div class="cohort">${select('Branch','adminBranch',Object.keys(branches),s.branch)}
   ${select('Year','adminYear',[1,2,3,4],s.year)}
   ${select('Semester','adminSemester',[s.year*2-1,s.year*2],s.semester)}</div>
   <div class="row wrap">${s.names.map(n=>tag(n,'slate')).join('')}</div></div>`;
 }
 function change(el){
  if(!el.closest('.cohort'))return false;
  ui[el.name]=el.value;
  if(el.name==='adminYear')ui.adminSemester=+el.value*2-1;
  ui.subject='All';rememberView();draw();return true;
 }
 function menuPanel(){
  const day=days[ui.day],d=record('messMenu',day);
  const sample=meals.every(k=>String(d[k])===String(fallback.messMenu[day][k]));
  return `${heading(day+' · Annapurna',edit('menu:'+day,'Edit menu')||tag(sample?'Sample menu':'Campus menu','slate'))}
   ${meals.map((key,i)=>`<div class="meal"><span class="tile ${['gold','blue','purple','green'][i]}">${icon('mess')}</span><div><small>${key}</small><h3>${esc((Array.isArray(d[key])&&d[key].join(' · '))||'Not announced')}</h3></div></div>`).join('')}`;
 }
 function food(){
  return `<details class="panel block directory-food" ${ui.foodOpen?'open':''}><summary>Nearby Food &amp; Restaurant Numbers</summary>
   <div class="stack"><small>Public business listings. Call to confirm hours and campus delivery.</small>
   ${records('foodContacts').map(p=>`<div class="between wrap contact"><div><h3>${esc(p.name)}</h3><small>${esc([p.category,p.location].filter(Boolean).join(' · '))}</small></div>
   <div class="row wrap">${/^[6-9]\d{9}$/.test(p.number)?`<a class="secondary" href="tel:+91${esc(p.number)}">+91 ${esc(p.number.slice(0,5))} ${esc(p.number.slice(5))}</a>`:''}
   ${edit('food:'+p.key,'Edit')}${creator()?button('edit:delete:'+p.key,'Remove','text-btn'):''}</div></div>`).join('')||blank('No listings yet')}
   ${edit('food','Add restaurant')}</div></details>`;
 }

 function relationship(id){
  const a=data.active,rows=state()?.friends||data.requests||[];
  return rows.find(f=>f.to===id&&f.from===a||f.from===id&&f.to===a);
 }
 function directoryMatch(id){
  const f=relationship(id);
  if(ui.directory==='Incoming Requests')return f?.to===data.active&&f.status==='pending';
  if(ui.directory==='Sent')return f?.from===data.active&&f.status==='pending';
  if(['Friends','My Friends'].includes(ui.directory))return isFriend(id);
  return true;
 }
 function friendButton(id,compact){
  if(mine(id))return '';
  if(Messages.ownBlock(id))return btn('dm','unblock:'+id,'Unblock','secondary');
  if(Messages.blocked(id))return tag('Unavailable','slate');
  const f=relationship(id);
  if(isFriend(id))return button('remove:'+id,icon('check',15)+(compact?'Friends':'Remove Friend'),'friend added','Remove Friend');
  if(!f)return button('request:'+id,icon('plus',15)+'Add Friend','friend','Add Friend');
  if(f.to!==data.active)return button('remove:'+id,'Cancel request','friend added','Cancel request');
  return `<span class="row wrap">${button('accept:'+id,'Accept','friend')}${button('remove:'+id,'Decline','text-btn')}</span>`;
 }
 function lockCard(u){
  return `<section class="panel block stack">${author(u,'Private profile',54)}<div class="stack tight">${icon('shield',28)}
   <h3>This account is private</h3><small>Send a friend request to view this profile and its posts.</small></div>${friendButton(u.id)}</section>`;
 }
 const ridesList=()=>state()?.data.rides||data.rides||[];
 const joins=()=>state()?.requests||data.joins||[];
 const rideBy=key=>ridesList().find(r=>r.key===key);
 const attending=key=>joins().filter(x=>x.ride===key);
 const rideTime=ms=>new Date(ms).toLocaleString('en-IN',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'});
 function rideCard(r){
  const host=mine(r.host),requests=attending(r.key);
  const mineReq=requests.find(q=>mine(q.student));
  const expired=r.departure<=CampusTime.now(),available=r.status==='Open'&&!expired;
  const status=expired&&r.status==='Open'?'Departed':r.status;
  const accepted=requests.filter(q=>q.state==='Accepted').length;
  const commands=host?`
   <div class="row wrap">${['Open','Full','Completed'].filter(k=>r.status!==k&&(!expired||k!=='Open')).map(k=>button('rideStatus:'+r.key+':'+k,k==='Open'?'Reopen':'Mark '+k,'secondary')).join('')}</div>
   ${requests.length?`<small>${accepted} accepted · ${requests.length-accepted} pending</small>`:''}
   ${requests.map(q=>`<div class="between wrap contact">${who(q.student)?peerName(who(q.student)):esc('Student')}
   <div class="row wrap">${q.state==='Accepted'?tag('Accepted','green'):available&&accepted<r.seats?button('allowRide:'+q.key,'Accept','friend'):tag('Pending')}
   ${button('dropRide:'+q.key,q.state==='Accepted'?'Remove':'Decline','text-btn')}</div></div>`).join('')}`
   :mineReq?`<div class="between">${tag(mineReq.state)}${button('dropRide:'+mineReq.key,mineReq.state==='Accepted'?'Leave ride':'Cancel request','text-btn')}</div>`:
   available?button('joinRide:'+r.key,'Request to Join','primary'):'';
  return `<article class="panel block stack">
   <div class="between">${author(who(r.host),host?'Your ride':'Ride host')}${tag(status,status==='Open'?'green':'slate')}</div>
   <h2 data-ride="${esc(r.key)}">${esc(r.destination)}</h2><div class="row wrap">${icon('calendar',16)}${esc(rideTime(r.departure))} IST</div>
   <div>${esc(r.seats)} ${r.seats===1?'companion':'companions'} needed</div>${r.note?`<p class="muted">${SharedLinks.richText(r.note,nl)}</p>`:''}${commands}
   ${r.createdAt?timeLabel(CampusTime.ms(r.createdAt)):''}${!host&&r.status!=='Completed'&&r.departure>CampusTime.now()?btn('market','auto:'+r.key,icon('comment',16)+'Chat with host','secondary'):''}</article>`;
 }
 function rides(){
  const filter=ui.rideFilter||'Upcoming';
  const list=ridesList().filter(r=>who(r.host)&&(filter==='All'||filter==='My rides'&&(mine(r.host)||attending(r.key).some(q=>mine(q.student)))||filter==='Upcoming'&&r.departure>CampusTime.now()&&r.status!=='Completed'));
  return `<div class="stack"><div class="panel block stack">${heading('Leaving from the gate?',button('edit:ride',icon('plus',16)+'Post ride','primary'))}
   <p class="muted">Find company for an auto or a trip into town. Meet at a public gate. ${live()?'Only the host and requester see each request.':'These demo rides stay on this device.'}</p></div>
   <div class="between wrap">${btn('market','auto:',icon('comment',16)+'Messages','secondary')}</div>
   ${tabs('rideFilter',['Upcoming','My rides','All'],filter)}
   <div class="cards">${list.sort((a,b)=>a.departure-b.departure).map(rideCard).join('')||blank('No rides here yet','Post a destination and time to invite a ride buddy.')}</div></div>`;
 }

 function dialog(id){
  const [kind,key]=id.split(':');
  const make=(title,body,label,target=id)=>[title,form('campus',body,label,target)];
  if(kind==='ride')return make('Post a ride',
   field('Destination','destination','','required maxlength="100" placeholder="Guna railway station"')+
   `<div class="two form-grid">${field('Departure · IST','departure','','required type="datetime-local"')}${field('Companions needed','seats',1,'type="number" min="1" max="12" required')}</div>`+
   area('Meeting point or note','note','','rows="3" maxlength="400" placeholder="Main gate, splitting an auto fare…"')+
   '<small>All campus members can see this listing. Keep your contact details private.</small>','Post ride');
  if(!creator())return ['Creator panel',blank('Creator access required')];
  if(kind==='subjects'){
   return Academics.editor(scope());
  }
  if(kind==='menu'){
   const d=record('messMenu',key);
   return make('Annapurna · '+esc(key),'<small>Separate dishes with commas or new lines.</small>'+meals.map(k=>area(k,k,d[k].join(', '),'required rows="2" maxlength="550"')).join(''),'Publish menu');
  }
  const p=key?record('foodContacts',key):{};
  if(kind==='delete')return make('Remove restaurant?',`<p>Remove ${esc(p.name)} from the directory?</p>`,'Remove');
  return make(key?'Edit restaurant':'Add restaurant',field('Restaurant name','name',p.name,'required maxlength="75"')+
   field('Category','category',p.category||'','maxlength="60"')+field('Area or landmark','location',p.location||'','maxlength="120"')+
   field('Indian mobile number','number',p.number,'required type="tel" inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" placeholder="10 digits"'),'Save listing');
 }

 // Demo operations use the same visible states, isolated from the signed-in backend.
 function local(type,key,body,peer){
  const id=data.active,u=me();
  data.requests??=[];data.rides??=[];data.joins??=[];
  if(type==='privacy')u.isPrivate=body;
  if(type==='request')data.requests.push({key:id+'~'+key,from:id,to:key,status:'pending'});
  if(type==='accept'||type==='remove'){
   const p=who(peer);
   data.requests=data.requests.filter(f=>f.key!==key);
   u.friends=u.friends.filter(v=>v!==peer);p.friends=p.friends.filter(v=>v!==id);
   if(type==='accept'){u.friends.push(peer);p.friends.push(id)}
  }
  if(type==='publishRide')data.rides.unshift({...body,key:uid(),host:id,status:'Open',createdAt:CampusTime.now()});
  if(type==='rideStatus')rideBy(key).status=body;
  if(type==='joinRide')data.joins.push({ride:key,host:body,student:id,key:key+'~'+id,state:'Pending'});
  if(type==='allowRide')data.joins.find(q=>q.key===key).state='Accepted';
  if(type==='dropRide')data.joins=data.joins.filter(q=>q.key!==key);
  if(!save())throw Error('Save failed');
 }
 async function send(type,key,body,peer){
  if(live())await CampusStore.act(type,key,body);
  else local(type,key,body,peer);
 }
 const failure=()=>toast('Could not save. Check your connection and access, then try again.');
 let waiting=false;
 async function action(id,el){
  const [type,key,next]=id.split(':');
  if(type==='edit')return openModal('campus',id.slice(5));
  if(type==='theme')return chooseTheme(key);
  if(waiting)return;
  waiting=true;
  if(el)el.disabled=true;
  try{
   let target=key,body=next,msg='';
   if(type==='request'){
    if(relationship(key)||isFriend(key))return;
    msg='Friend request sent';
   }
   if(type==='accept'||type==='remove'){
    const f=relationship(key);
    if(type==='accept'&&(!f||f.to!==data.active||f.status!=='pending'))return;
    if(live()&&!f)return;
    target=f?.key;msg=type==='accept'?'Request accepted':isFriend(key)?'Friend removed':f?.from===data.active?'Request cancelled':'Request declined';
   }
   if(type==='privacy'){body=!me().isPrivate;msg=body?'Your account is private':'Your account is public'}
   if(type==='joinRide'){body=rideBy(key)?.host;msg='Join request sent'}
   if(type==='rideStatus')msg='Ride updated';
   if(type==='dropRide')msg='Ride request removed';
   if(type==='allowRide'){
    const r=rideBy(joins().find(q=>q.key===key)?.ride);
    if(!r||r.status!=='Open'||r.departure<=Date.now())return toast('This ride has closed.');
    if(attending(r.key).filter(q=>q.state==='Accepted').length>=r.seats)return toast('All seats are taken.');
    msg='Ride request accepted';
   }
   await send(type,target,body,key);
   if(!live())draw();
   if(msg)toast(msg);
  }catch{failure()}finally{waiting=false;if(el)el.disabled=false}
 }
 async function submit(el,f){
  const [kind,key]=el.dataset.id.split(':');
  if(waiting)return;
  let type,body,target=key,message;
  if(kind==='ride'){
   const departure=Date.parse(f.departure+':00+05:30');
   if(!Number.isFinite(departure)||departure<=Date.now())return toast('Choose a future departure in Indian Standard Time.');
   if(!Number.isInteger(+f.seats)||+f.seats<1||+f.seats>12)return toast('Choose 1 to 12 companions.');
   type='publishRide';body={destination:f.destination,note:f.note,seats:+f.seats,departure};message='Ride posted';ui.rideFilter='Upcoming';
  }else{
   if(!creator())return toast('Creator access required.');
   if(kind==='subjects'){
    try{body=Academics.readEditor(el,key)}catch(e){return toast(e instanceof SharedLinks.LinkError?e.message:'Check the subject entries and try again.')}
    if(!body)return;
    type='subjects';message='Subjects updated';
   }else if(kind==='menu'){
    type='messMenu';body=Object.fromEntries(meals.map(k=>[k,split(f[k])]));
    if(meals.some(k=>!body[k].length))return toast('Add dishes for each meal.');
    message='Menu published';
   }else if(kind==='delete'){type='removeFood';message='Listing removed'}
   else{type='foodContacts';target=key||uid();body={name:f.name,number:f.number,location:f.location||'',category:f.category||''};message='Listing saved'}
  }
  const submitter=$('[type="submit"]',el);if(submitter)submitter.disabled=true;
  waiting=true;
  try{
   await send(type,target,body);
   if(overlay?.kind==='campus'&&overlay.id===el.dataset.id)closeModal();
   if(!live())draw();
   toast(message);
  }catch{failure()}finally{waiting=false;if(submitter)submitter.disabled=false}
 }
 return {ridesList,joins,validKey,plan,starter,suggested,branchList:Object.keys(branches),mode,applyTheme,chooseTheme,settings,badge,locked,allowed,friendButton,lockCard,directoryMatch,menuPanel,food,catalog,catalogDefaults,change,subjectsForForm,rides,action,dialog,submit};
})();
