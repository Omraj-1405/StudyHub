'use strict';
// Keep Firebase Auth's existing app, credential and persistence. No bucket or admin SDK.
const CampusStore=(()=>{
 let F,db,loading,active;
 const collections=['subjects','messMenu','foodContacts','rides'];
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
   F=api;db=F.getFirestore(client);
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
 function writeRecord(batch,id,kind,key,value){
  if(kind==='profile'){
   const u=json(value);
   batch.set(wall(id,'about'),{value:JSON.stringify({...u,photo:''})});
   batch.update(doc('users/'+id),{name:u.name||'Student',avatarDataUrl:u.photo||''});
   return;
  }
  if(kind==='posts'){
   if(value===null)batch.delete(wall(id,key));
   else batch.set(wall(id,key),{value});
   TimelineStore.pointer(F,db,batch,id,key,value);
   return;
  }
  if(kind==='poll')key='vote';
  const ref=doc('campus/'+id+'~'+kind+'~'+key);
  if(value===null)batch.delete(ref);
  else batch.set(ref,{uid:id,kind,id:key,value,...TimelineStore.fields(kind,key,value)});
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
 function listen(w,emit,failed){
  MarketDB.attach(F,db,w);
  const id=w.user.uid;
  const state=active={id,users:new Map(),walls:new Map(),stops:new Map(),records:[],friends:[],requests:[],ready:new Set(),data:{}};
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
     r[rec.kind]??=Object.create(null);r[rec.kind][rec.id]=rec.value;
    }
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
  subscribe(col('users'),'users',items=>{state.users=new Map(items.map(u=>[u.key,u]))});
  // Leave the Vault, polls and lost items live, without streaming feed/discussion activity.
  subscribe(F.query(col('campus'),F.where('kind','in',['notes','items','poll'])),'campus',items=>{state.records=items});
  subscribe(by('campus','noteVote',true),'noteVotes',items=>{state.noteVotes=items});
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
    writeRecord(batch,id,kind,key,value);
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
  if(type==='publishRide')return F.addDoc(col('rides'),{...body,host:id,status:'Open'});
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
  await TimelineStore.erase(F,db,id);
  await ActivityStore.erase(F,db,id);
  const refs=await Promise.all([all('users/'+id+'/wall'),...['campus uid','friendships from','friendships to','rides host','rideRequests host','rideRequests student'].map(s=>{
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
  const username=(await get('users/'+id))?.username;
  if(username)b.delete(doc('usernames/'+username));
  b.delete(doc('phoneIndex/'+info.phone));b.delete(doc('accountDetails/'+id));b.delete(doc('users/'+id));
  await b.commit();
 }
 return {init,updateIdentity,checkNumber,phoneField,enrol,prepare,listen,save,act,erase,publishAttachment,readAttachment,removeNote,state:()=>active,duplicate,number};
})();
