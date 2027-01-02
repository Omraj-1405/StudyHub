'use strict';
// Keep Firebase Auth's existing app, credential and persistence. No bucket or admin SDK.
const CampusStore=(()=>{
 let F,db,loading,active,firebaseApp;
 const collections=['subjects','messMenu','foodContacts','rides','collegeEvents','feedbackWindows'];
 const valid=id=>typeof id==='string'&&/^[\w-]{1,150}$/.test(id)&&!Object.hasOwn(Object.prototype,id);
 const doc=path=>F.doc(db,path),col=path=>F.collection(db,path);
 const all=async path=>(await F.getDocs(typeof path==='string'?col(path):path)).docs;
 const by=(name,key,v)=>F.query(col(name),F.where(key,'==',v));
 const get=async path=>(await F.getDocFromServer(doc(path))).data();
 const json=value=>{try{return JSON.parse(value)||{}}catch{return {}}};
 const duplicate='This mobile number is already linked to an active account.';
 const number=n=>/^[6-9]\d{9}$/.test(n);
 const phoneField=()=>field('Mobile number · India (+91)','mobile','','required inputmode="numeric" type="tel" autocomplete="tel-national" maxlength="10" minlength="10" pattern="[6-9][0-9]{9}" placeholder="10 digits, no country code"');
 async function init(client){
  if(!loading)loading=import('https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js').then(api=>{
   F=api;db=F.getFirestore(client);firebaseApp=client;
  }).catch(e=>{loading=null;throw e});
  await loading;
 }
 // A denied read of someone else's reservation never exposes their UID.
 async function checkNumber(user,n){
  if(!number(n))throw Error('Enter a valid 10-digit Indian mobile number.');
  try{
   const lock=await get('phoneIndex/'+n);
   if(lock&&lock.uid!==user.uid)throw Error(duplicate);
  }catch(e){if(e.code==='permission-denied')throw Error(duplicate);throw e}
 }
 async function enrol(user,n){
  await checkNumber(user,n);
  const id=user.uid;
  const lock=doc('phoneIndex/'+n),details=doc('accountDetails/'+id),profile=doc('users/'+id);
  try{
   await F.runTransaction(db,async tx=>{
    const info=await tx.get(details);
    if(info.exists()){
     if(info.data().phone!==n)throw Error('The existing mobile number is locked to this account.');
     return;
    }
    const prior=await tx.get(profile),reserved=await tx.get(lock);
    if(reserved.exists())throw Error(duplicate);
    const record={name:(user.displayName||'Student').trim().slice(0,50)||'Student',isPrivate:false,avatarDataUrl:'',migrated:false};
    // Existing administrator flags remain untouched. New users can only be ordinary members.
    if(!prior.exists())record.isCreator=false;
    tx.set(profile,record,{merge:true});
    tx.set(details,{phone:n,email:user.email});tx.set(lock,{uid:id});
   });
  }catch(e){
   if(e.code==='permission-denied')await checkNumber(user,n);
   throw e;
  }
 }
 async function seedCatalog(){
  // Only the console-designated creator can seed a fresh collection. Never overwrite edits.
  for(const [key,records] of Object.entries(Campus.catalogDefaults())){
   if((await all(F.query(col(key),F.limit(1)))).length)continue;
   const batch=F.writeBatch(db);
   for(const [id,d] of Object.entries(records))batch.set(doc(key+'/'+id),d);
   await batch.commit();
  }
 }
 // Replace only untouched starter lists. A transaction rechecks them during concurrent edits.
 // The owner role is read from the console-managed document and enforced by Firestore rules.
 async function importCSE(){
  const terms=Array.from({length:8},(_,i)=>Curriculum.documentFor(i+1));
  await F.runTransaction(db,async tx=>{
   const changes=[];
   for(const term of terms){
    const key=Curriculum.path(term.branch,term.year,term.semester),ref=doc('subjects/'+key);
    const snapshot=await tx.get(ref);
    if(Campus.starter(key,snapshot.data()))changes.push([ref,term]);
   }
   for(const [ref,term] of changes)tx.set(ref,term,{merge:true});
  });
 }
 const wall=(id,key)=>doc('users/'+id+'/wall/'+key);
 // Reserve a normalized handle in the same transaction that changes the directory.
 // Firestore retries concurrent claims. Rules require the matching owner on both sides.
 async function updateIdentity(u){
  const id=u.id,scope=active,ref=doc('users/'+id);
  if(scope?.id!==id)throw Error('Account changed.');
  const value=JSON.stringify({...json(CampusData.profile(u)),photo:''});
  if(value.length>240000)throw Error('Profile too large.');
  await F.runTransaction(db,async tx=>{
   const prior=(await tx.get(ref)).data();
   if(!prior||active!==scope)throw Error('Account changed.');
   const old=prior.username||'',next=u.username||'';
   if(next!==old&&next){
    const claim=doc('usernames/'+next);
    const entry=await tx.get(claim);
    if(entry.exists()&&entry.data().uid!==id)throw Object.assign(Error('Username taken.'),{code:'handle-taken'});
    if(!entry.exists())tx.set(claim,{uid:id});
   }
   if(old&&old!==next)tx.delete(doc('usernames/'+old));
   tx.set(wall(id,'about'),{value});
   tx.update(ref,{name:u.name,username:next,avatarDataUrl:u.photo||''});
  });
 }
 function writeRecord(batch,id,kind,key,value,prior){
  if(kind==='profile'){
   const u=json(value);
   batch.set(wall(id,'about'),{value:JSON.stringify({...u,photo:''})});
   batch.update(doc('users/'+id),{name:u.name||'Student',avatarDataUrl:u.photo||''});
   return;
  }
  if(kind==='posts'){
   if(value===null)batch.delete(wall(id,key));
   else if(prior)batch.update(wall(id,key),{value});
   else batch.set(wall(id,key),{value,createdAt:F.serverTimestamp()});
   if(!prior||value===null)TimelineStore.pointer(F,db,batch,id,key,value);
   return;
  }
if(kind==='items'&&!active?.records.some(r=>r.kind==='items'&&r.id===key&&r.uid===id)){
   // The small index lets devices watch changes without downloading expired photos.
   const ref=doc('lostItems/'+key),pointer=doc('lostIndex/'+key);
   if(value===null){batch.delete(ref);batch.delete(pointer);return}
   const {time,...fields}=json(value);
   const body={...fields,uid:id,updatedAt:F.serverTimestamp()};
   if(prior)batch.update(ref,body);
   else batch.set(ref,{...body,createdAt:F.serverTimestamp()});
   batch.set(pointer,{uid:id,changedAt:F.serverTimestamp()});
   return;
  }
  if(kind==='poll')key='vote';
  const ref=doc('campus/'+id+'~'+kind+'~'+key);
  if(value===null)batch.delete(ref);
  else if(prior&&['comments','threads','replies'].includes(kind))batch.update(ref,{value});
  else batch.set(ref,{uid:id,kind,id:key,value,...TimelineStore.fields(kind,key,value),...(['comments','threads','replies','notes'].includes(kind)?{createdAt:F.serverTimestamp()}:{})});
 }
 async function prepare(user,legacy){
  const id=user.uid;
  const [record,details]=await Promise.all([get('users/'+id),get('accountDetails/'+id)]);
  if(record?.isCreator===true){
   if(!record.migrated)await seedCatalog();
   // A catalogue outage should never make a saved account look signed out.
   try{await importCSE()}catch{toast('Showing the local CSE curriculum. Reopen StudyHub online to retry the catalogue update.')}
  }
  if(!details)return false;
  try{await CampusTime.sync(F,db,id)}catch{toast('Server time is unavailable. Reconnect to load expiring content.')}
  // Backfill only the signed-in user's verified email. Failed contact sync must not block a returning session.
  if(user.emailVerified && user.email && details.email!==user.email){
   try{await F.updateDoc(doc('accountDetails/'+id),{email:user.email})}
   catch{toast('Your contact email could not sync. StudyHub will retry on your next visit.')}
  }
  if(!record?.migrated){
   // Read only this student's previous records. An interrupted migration can be replayed.
   const old=await legacy()||{},profile=account(id,user.displayName||'Student');
   profile.year=1;
   const entries=[['profile','about',old.profile||CampusData.profile(profile)]];
   for(const k of ['posts','threads','items','notes','comments','replies','reactions']){
    for(const [key,value] of Object.entries(old[k]||{}))if(valid(key))entries.push([k,key,value]);
   }
   if([0,1,2].includes(old.poll))entries.push(['poll','vote',old.poll]);
   for(let i=0;i<entries.length;i+=8){
    const batch=F.writeBatch(db);
    for(const entry of entries.slice(i,i+8))writeRecord(batch,id,...entry);
    await batch.commit();
   }
   await F.updateDoc(doc('users/'+id),{migrated:true});
  }
  try{await TimelineStore.migrate(F,db,id)}
  catch{toast('Some older activity may be missing until your next sign-in.')}
  return true;
 }
// Route headers contain no previews. Only the selected conversation loads message content.
 function directSession(w,state){
  const id=state.id,ready=new Set(),halves={};
  let stopped=false,heartbeat,expiry,presenceOff,viewing='',latestBeat=0;
  const current=()=>!stopped&&active===state;
  const people=()=>state.friends.filter(r=>r.status==='accepted').map(r=>r.to===id?r.from:r.to);
  const dm=state.dm={index:[],blocks:[],seenAt:0,loaded:false,fault:false,update,presence,send,read,remove,block,report,mark};
  function pulse(){
   if(!current()||!people().length||document.visibilityState!=='visible'||!CampusTime.synced())return;
   if(CampusTime.now()-latestBeat<85000)return;
   latestBeat=CampusTime.now();
   F.setDoc(doc('dmPresence/'+id),{at:F.serverTimestamp()}).catch(()=>{latestBeat=0});
  }
  function presence(peer){
   if(viewing===peer)return;
   presenceOff?.();clearTimeout(expiry);dm.seenAt=0;viewing=peer;
   if(!peer||!current())return;
   presenceOff=F.onSnapshot(doc('dmPresence/'+peer),s=>{
    if(!current()||peer!==viewing)return;
    dm.seenAt=CampusTime.ms(s.data()?.at);
    clearTimeout(expiry);
    const wait=dm.seenAt+135000-CampusTime.now();
    if(wait>0)expiry=setTimeout(()=>{if(current()&&peer===viewing)Messages.status()},wait+2);
    Messages.status();
   },()=>{if(current()&&peer===viewing){dm.seenAt=0;Messages.status()}});
  }
  function update(incoming=false){
   if(!current())return;
   pulse();
   if(w.loaded&&live()&&data.active===id)Messages.changed(incoming);
  }
  function vis(){if(document.visibilityState==='visible')update()}
  document.addEventListener('visibilitychange',vis);
  if(typeof setInterval==='function')heartbeat=setInterval(pulse,90000);
  w.listeners.push(()=>{
   stopped=true;presenceOff?.();clearTimeout(expiry);
   if(heartbeat)clearInterval(heartbeat);
   document.removeEventListener?.('visibilitychange',vis);
   Messages.reset();
  });
  for(const name of ['chatBlocks','directIndex'])for(const field of ['from','to']){
   const key=name+field;
   const off=F.onSnapshot(by(name,field,id),snap=>{
    if(!current())return;
    const prior=halves[key]||[],wasReady=dm.loaded;
    const rows=snap.docs.filter(d=>/^[\w~-]{1,310}$/.test(d.id)).map(d=>{
     const v=d.data();
     return {...v,key:d.id,createdAt:CampusTime.ms(v.createdAt),readAt:CampusTime.ms(v.readAt)};
    });
    halves[key]=rows;
    ready.add(key);
    dm.loaded=!dm.fault&&ready.size===4;
    dm[name==='directIndex'?'index':'blocks']=[...(halves[name+'from']||[]),...(halves[name+'to']||[])];
    if(!dm.loaded)return;
    const known=new Set(prior.map(v=>v.key));
    update(wasReady&&key==='directIndexto'&&rows.some(r=>!r.readAt&&!known.has(r.key)&&CampusTime.valid(r.createdAt,CampusTime.day)));
   },()=>{
    if(!current())return;
    ready.delete(key);halves[key]=[];
    dm.fault=true;dm.loaded=false;dm.index=[];update();
   });
   w.listeners.push(off);
  }
  const linked=peer=>current()&&dm.loaded&&people().includes(peer)&&!dm.blocks.some(r=>r.from===peer||r.to===peer);
  async function send(to,body,image,audio){
   if(!linked(to)||!CampusTime.synced())throw Error('Unavailable');
   const ref=F.doc(col('directMessages')),b=F.writeBatch(db);
   const pair={from:id,to,createdAt:F.serverTimestamp()};
   b.set(ref,{...pair,body,image,audio});
   b.set(doc('directIndex/'+ref.id),{...pair,readAt:null});
   await b.commit();
  }
  async function read(row,peer){
   if(!linked(peer)||!CampusTime.valid(row.createdAt,CampusTime.day))return;
   const d=await get('directMessages/'+row.key);
   if(!d||!linked(peer)||d.from!==row.from||d.to!==row.to||!CampusTime.valid(d.createdAt,CampusTime.day))return;
   return {body:d.body,image:d.image,audio:d.audio};
  }
  async function mark(rows){
   // Allow for the membership, friendship and block checks within each atomic write.
   for(let i=0;i<rows.length;i+=2){
    const b=F.writeBatch(db);
    for(const r of rows.slice(i,i+2)){
     if(!linked(r.from)||r.to!==id||r.readAt||!CampusTime.valid(r.createdAt,CampusTime.day))continue;
     b.update(doc('directIndex/'+r.key),{readAt:F.serverTimestamp()});
    }
    await b.commit();
   }
  }
  async function remove(key){
   if(!current()||!dm.index.some(r=>r.from===id&&r.key===key))throw Error('Unavailable');
   const b=F.writeBatch(db);b.delete(doc('directMessages/'+key));b.delete(doc('directIndex/'+key));await b.commit();
  }
  async function block(to,yes){
   if(!current()||!valid(to)||to===id)throw Error('Unavailable');
   const ref=doc('chatBlocks/'+id+'~'+to);
   if(!yes)return F.deleteDoc(ref);
   const b=F.writeBatch(db);
   b.set(ref,{from:id,to,createdAt:F.serverTimestamp()});
   const friend=state.friends.find(r=>r.to===to||r.from===to);
   if(friend)b.delete(doc('friendships/'+friend.key));
   await b.commit();
  }
  function report(to,reason){
   if(!current()||!valid(to)||to===id)throw Error('Unavailable');
   return F.setDoc(doc('chatReports/'+id+'~'+to),{from:id,to,reason,createdAt:F.serverTimestamp()});
  }
 }
 function listen(w,emit,failed){
  MarketDB.attach(F,db,w);
  const id=w.user.uid;
  const state=active={id,users:new Map(),walls:new Map(),stops:new Map(),records:[],lost:new Map(),versions:new Map(),friends:[],requests:[],ready:new Set(),data:{}};
  directSession(w,state);
  state.activity=ActivityStore.attach(F,db,state,()=>active===state);
  state.timeline=TimelineStore.attach(F,db,state,()=>active===state,rebuild);
  const values=docs=>docs.filter(d=>/^[\w~-]{1,325}$/.test(d.id)).map(d=>({...d.data(),key:d.id}));
  function subscribe(source,key,fn){
   const stop=F.onSnapshot(source,s=>{
    if(state!==active)return;
    fn(values(s.docs));state.ready.add(key);rebuild();
   },e=>{if(state===active)failed(e)});
   w.listeners.push(stop);
  }
  function both(name,a,b,target){
   const halves=[[],[]];
   [a,b].forEach((field,i)=>subscribe(by(name,field,id),name+i,items=>{
    halves[i]=items;state[target]=halves.flat();
    if(name==='friendships')state.dm.update();
   }));
  }
  function rebuild(){
   if(state!==active||!['users','campus','friendships0','friendships1'].every(k=>state.ready.has(k)))return;
   const friendIds=state.friends.filter(f=>f.status==='accepted').map(f=>f.from===id?f.to:f.from);
   const community=Object.create(null);
   const allowed=new Set();
   for(const [uid,u] of state.users){
    if(!valid(uid))continue;
    const locked=uid!==id&&u.isPrivate===true&&!friendIds.includes(uid);
    if(!locked)allowed.add(uid);
    const detail=locked?null:state.walls.get(uid);
    const profile={...json(detail?.about),name:u.name,photo:locked?'':u.avatarDataUrl};
    if(detail?.count!=null)profile.friendCount=detail.count;
    community[uid]={profile:JSON.stringify(profile),username:u.username||'',posts:Object.create(null),isCreator:u.isCreator===true,isPrivate:u.isPrivate===true,locked};
   }
   for(const [uid,stop] of state.stops)if(!allowed.has(uid)){
    stop();state.stops.delete(uid);state.walls.delete(uid);
   }
   state.timeline.allow(allowed);
   // A profile can change independently. Never stream every post on an author's wall.
   for(const uid of allowed)if(!state.stops.has(uid)){
    const info=F.query(col('users/'+uid+'/wall'),F.where(F.documentId(),'in',['about','count']),F.limit(2));
    const off=F.onSnapshot(info,s=>{
     if(active!==state||!state.stops.has(uid))return;
     const data={};
     for(const d of s.docs){
      if(d.id==='about')data.about=d.data().value;
      else if(d.id==='count')data.count=Number(d.data().value);
     }
     state.walls.set(uid,data);rebuild();
    },e=>{
     if(active!==state)return;
     state.walls.delete(uid);
     if(uid===id)failed(e);else rebuild();
    });
    state.stops.set(uid,off);
   }
   if(!community[id]||!state.walls.has(id))return;
   for(const rec of [...state.records,...(state.noteVotes||[])]){
    const r=community[rec.uid];
    if(!r||!valid(rec.id))continue;
    if(rec.kind==='poll')r.poll=rec.value;
    else if(['threads','items','notes','comments','replies','reactions'].includes(rec.kind)){
     r[rec.kind]??=Object.create(null);r[rec.kind][rec.id]=CampusTime.value(rec);
    }
   }
if(CampusTime.synced())for(const [key,d] of state.lost){
    const r=community[d.uid];
    if(!r||!CampusTime.valid(d.createdAt,7*CampusTime.day))continue;
    r.items??=Object.create(null);
    r.items[key]=JSON.stringify({...d,time:CampusTime.ms(d.createdAt)});
   }
   state.timeline.addTo(community);
   community[id].friends=friendIds.filter(x=>community[x]);
   // Publish only the aggregate to this user's protected wall, never the friend list.
   const count=community[id].friends.length;
   if(state.lastCount!==count){
    state.lastCount=count;
    if(state.walls.get(id).count!==count)F.setDoc(wall(id,'count'),{value:String(count)}).catch(()=>{state.lastCount=null});
   }
   emit(community);
   if(document.visibilityState!=='hidden')state.timeline.start();
  }
  w.listeners.push(()=>{if(active===state)active=null;for(const off of state.stops.values())off()});
  const initial=()=>{if(document.visibilityState==='visible'&&state===active&&state.walls.has(id))state.timeline.start()};
  document.addEventListener('visibilitychange',initial);
  w.listeners.push(()=>document.removeEventListener?.('visibilitychange',initial));
  state.refresh=rebuild;
  let asleep=false;
  const recover=()=>{
   if(document.visibilityState==='hidden'){asleep=true;return}
   if(active!==state||!asleep&&CampusTime.synced())return;
   asleep=false;
   CampusTime.sync(F,db,id).then(()=>{if(active===state){state.loadReports(state.reportIndex||[]);rebuild();refreshExpiry();state.dm.update()}}).catch(()=>{});
  };
  document.addEventListener('visibilitychange',recover);window.addEventListener('online',recover);
  w.listeners.push(()=>{document.removeEventListener?.('visibilitychange',recover);window.removeEventListener?.('online',recover)});
  subscribe(col('users'),'users',items=>{state.users=new Map(items.map(u=>[u.key,u]))});
  // Leave the Vault, polls and lost items live, without streaming feed/discussion activity.
  subscribe(F.query(col('campus'),F.where('kind','in',['notes','items','poll'])),'campus',items=>{state.records=items});
  subscribe(by('campus','noteVote',true),'noteVotes',items=>{state.noteVotes=items});
state.loadReports=rows=>{
   state.reportIndex=rows;
   const ids=new Set(rows.map(r=>r.key));
   for(const k of state.versions.keys())if(!ids.has(k)){state.versions.delete(k);state.lost.delete(k)}
   if(!CampusTime.synced())return;
   for(const {key,changedAt} of rows){
    const v=CampusTime.ms(changedAt);
    if(!valid(key)||!v||state.versions.get(key)===v||!CampusTime.valid(v,7*CampusTime.day))continue;
    state.versions.set(key,v);
    get('lostItems/'+key).then(d=>{
     if(active!==state||state.versions.get(key)!==v)return;
     if(d&&CampusTime.valid(d.createdAt,7*CampusTime.day))state.lost.set(key,d);
     else state.lost.delete(key);
     rebuild();
    }).catch(err=>{
     if(state.versions.get(key)!==v)return;
     state.lost.delete(key);
     if(err.code!=='permission-denied')state.versions.delete(key);
     rebuild();
    });
   }
  };
  subscribe(col('lostIndex'),'lostIndex',state.loadReports);
  both('friendships','from','to','friends');
  both('rideRequests','host','student','requests');
  for(const name of collections)subscribe(col(name),name,items=>state.data[name]=items);
 }
 async function save(id,patch,privateWrite,prior={}){
  if(active?.id!==id)throw Error('Account changed.');
  const own={},batch=F.writeBatch(db),changes=[],target=active;
  let dirty=false;
  for(const [path,value] of Object.entries(patch)){
   const [group,owner,kind,key]=path.split('/');
   if(owner!==id)throw Error('Account changed.');
   if(group==='private')own[path]=value;
   else{
    writeRecord(batch,id,kind,key,value,prior[path]);
    target.activity.index(batch,kind,key,value,prior[path]);
    changes.push({kind,id:key,value});dirty=true;
   }
  }
  if(dirty){
   await batch.commit();
   target.timeline.written(changes);
   if(active===target)Activity.invalidate(changes);
  }
  if(Object.keys(own).length)await privateWrite(own);
 }
 async function act(type,key,body){
  const id=active?.id;
  if(!id)throw Error('Sign in to use this feature.');
  if(type==='privacy')return F.updateDoc(doc('users/'+id),{isPrivate:body});
  if(type==='request')return F.setDoc(doc('friendships/'+id+'~'+key),{from:id,to:key,status:'pending'});
  if(type==='accept')return F.updateDoc(doc('friendships/'+key),{status:'accepted'});
  if(type==='remove')return F.deleteDoc(doc('friendships/'+key));
  if(type==='publishRide')return F.addDoc(col('rides'),{...body,host:id,status:'Open',createdAt:F.serverTimestamp()});
  if(type==='feedback')return F.addDoc(col('feedback'),{uid:id,name:active.users.get(id).name,body,createdAt:F.serverTimestamp()});
  if(type==='rideStatus')return F.updateDoc(doc('rides/'+key),{status:body});
  if(type==='joinRide')return F.setDoc(doc('rideRequests/'+key+'~'+id),{ride:key,host:body,student:id,state:'Pending'});
  if(type==='allowRide')return F.updateDoc(doc('rideRequests/'+key),{state:'Accepted'});
  if(type==='dropRide')return F.deleteDoc(doc('rideRequests/'+key));
  if(active.users.get(id)?.isCreator!==true)throw Error('Creator access required.');
  if(['subjects','messMenu','foodContacts'].includes(type))return F.setDoc(doc(type+'/'+key),body);
  if(type==='removeFood')return F.deleteDoc(doc('foodContacts/'+key));
  throw Error('Unknown action.');
 }
 // Keep only metadata in the real-time stream. Download the chosen file on demand.
 function notePath(author,id){
  if(!valid(author)||!valid(id)||!id.startsWith(author+'_'))throw Error('Invalid material ID.');
  return 'campus/'+author+'~notes~'+id;
 }
 async function publishAttachment(note,bytes){
  if(!active||active.id!==note.author)throw Error('Account changed.');
  const path=notePath(note.author,note.id),batch=F.writeBatch(db);
  const file=VaultFiles.descriptor(note.file);
  if(!file||file.size!==bytes.byteLength)throw Error('Invalid attachment.');
  const {time,term,title,type,subject,text,url}=note;
  const value=JSON.stringify({time,term,title,type,subject,text,url,file});
  if(value.length>150000)throw Error('Shorten the material description.');
  writeRecord(batch,note.author,'notes',note.id,value);
  for(let offset=0;offset<bytes.length;offset+=VaultFiles.partSize){
   const part=offset/VaultFiles.partSize;
   batch.set(doc(path+'/parts/'+part),{content:F.Bytes.fromUint8Array(bytes.subarray(offset,offset+VaultFiles.partSize))});
  }
  await batch.commit();
 }
 async function readAttachment(note){
  const state=active,meta=VaultFiles.descriptor(note.file);
  if(!state||!meta)throw Error('Unavailable.');
  const path=notePath(note.author,note.id),bytes=new Uint8Array(meta.size);
  const count=Math.ceil(meta.size/VaultFiles.partSize);
  await Promise.all(Array.from({length:count},async(_,i)=>{
   const slice=await get(path+'/parts/'+i);
   const block=slice?.content?.toUint8Array(),start=i*VaultFiles.partSize;
   if(active!==state||block?.length!==Math.min(meta.size-start,VaultFiles.partSize))throw Error('Incomplete attachment.');
   bytes.set(block,start);
  }));
  return bytes;
 }
 async function removeNote(note){
  if(!active||active.id!==note.author&&active.users.get(active.id)?.isCreator!==true)throw Error('Only the uploader or Creator can remove this material.');
  const path=notePath(note.author,note.id);
  const file=VaultFiles.descriptor(note.file);
  if(!file)return F.deleteDoc(doc(path));
  return deleteAttachment(path,file);
 }
 async function deleteAttachment(path,file){
  const batch=F.writeBatch(db);
  for(let i=0;i<Math.ceil(file.size/VaultFiles.partSize);i++)batch.delete(doc(path+'/parts/'+i));
  batch.delete(doc(path));
  await batch.commit();
 }
 async function erase(id){
  const info=await get('accountDetails/'+id);
  if(!info)throw Error('Missing phone record.');
  await MarketDB.erase(F,db,id);
  const sent=await all(by('directIndex','from',id));
  for(let i=0;i<sent.length;i+=8){
   const batch=F.writeBatch(db);
   for(const row of sent.slice(i,i+8)){batch.delete(row.ref);batch.delete(doc('directMessages/'+row.id))}
   await batch.commit();
  }
  for(const item of await all(by('lostIndex','uid',id))){
   const b=F.writeBatch(db);b.delete(doc('lostItems/'+item.id));b.delete(item.ref);await b.commit();
  }
  await TimelineStore.erase(F,db,id);
  await ActivityStore.erase(F,db,id);
  const refs=await Promise.all([all('users/'+id+'/wall'),...['campus uid','chatBlocks from','reminderDevices uid','friendships from','friendships to','rides host','rideRequests host','rideRequests student'].map(s=>{
   const [name,field]=s.split(' ');return all(by(name,field,id));
  })]);
  const records=[];
  for(const row of refs.flat()){
   const resource=row.data();
   const file=resource.kind==='notes'&&VaultFiles.descriptor(json(resource.value).file);
   if(file)await deleteAttachment(notePath(id,resource.id),file);
   else records.push(row);
  }
  for(let i=0;i<records.length;i+=100){
   const b=F.writeBatch(db);records.slice(i,i+100).forEach(r=>b.delete(r.ref));await b.commit();
  }
  const b=F.writeBatch(db);
  b.delete(doc('timeChecks/'+id));b.delete(doc('dmPresence/'+id));
  const username=(await get('users/'+id))?.username;
  if(username)b.delete(doc('usernames/'+username));
  b.delete(doc('phoneIndex/'+info.phone));b.delete(doc('accountDetails/'+id));b.delete(doc('users/'+id));
  await b.commit();
 }
const prefKey=id=>'studyhub.reminder.'+id;
 function subscribed(){
  try{return active?Number(localStorage.getItem(prefKey(active.id)))||0:0}catch{return 0}
 }
 const chatPref=id=>'studyhub.chatPush.'+id;
 function chatPush(){
  try{return !!active&&localStorage.getItem(chatPref(active.id))==='yes'}catch{return false}
 }
 async function reminders(semester,messages=chatPush()){
  const state=active;
  if(!state)throw Error('Sign in to manage reminders.');
  const id=state.id;
  const M=await import('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging.js');
  if(!await M.isSupported()||!navigator.serviceWorker?.controller)throw Error('Open the installed app or reload over HTTPS to use reminders.');
  const reg=await navigator.serviceWorker.ready,msg=M.getMessaging(firebaseApp);
  const deviceKey='studyhub.device.'+id;
  const device=localStorage.getItem(deviceKey)||crypto.randomUUID();
  const ref=doc('reminderDevices/'+id+'~'+device);
  localStorage.setItem(deviceKey,device);
  if(!semester&&!messages){
   await F.deleteDoc(ref);
   localStorage.removeItem(prefKey(id));localStorage.removeItem(chatPref(id));
   await M.deleteToken(msg).catch(()=>{});
   return;
  }
  const token=await M.getToken(msg,{vapidKey:'BHFM-NFt-rHdxYK7O74ZbTHDe7obuSdNyjmxs8t6n1047X4n09ieLfD2zpiovE9j8gyS4N4lUeUm2w3RSPiocYs',serviceWorkerRegistration:reg});
  if(active!==state||!token)throw Error('Device registration failed.');
  await F.setDoc(ref,{uid:id,token,semester,messages,updatedAt:F.serverTimestamp()});
  localStorage.setItem(prefKey(id),String(semester));localStorage.setItem(chatPref(id),messages?'yes':'no');
 }
 return {subscribed,reminders,chatPush,init,updateIdentity,checkNumber,phoneField,enrol,prepare,listen,save,act,erase,publishAttachment,readAttachment,removeNote,state:()=>active,duplicate,number};
})();
