'use strict';
// Optional, route-scoped listeners. A marketplace read failure never stops the account session.
const MarketDB=(()=>{
 let session=null,scope=null;
 const collection='marketplaceItems',chats='marketplaceChats';
 const safe=s=>typeof s==='string'&&/^[\w-]{1,150}$/.test(s);
 const time=t=>Number(t?.toMillis?.()??t)||Date.now();
 function cutoff(F,chat){
  const t=CampusTime.now()-CampusTime.day+5000;
  return chat.openedAt&&time(chat.openedAt)>t?F.where('createdAt','>=',chat.openedAt):F.where('createdAt','>',F.Timestamp.fromMillis(t));
 }
 function unpack(d){
  const v=d.data({serverTimestamps:'estimate'});
  return {...v,key:d.id,createdAt:time(v.createdAt)};
 }
 function stop(){
  const old=scope;scope=null;
  if(old)for(const off of old.off)off();
 }
 function attach(F,db,w){
  stop();
  const active=session={F,db,id:w.user.uid};
  w.listeners.push(()=>{if(session===active){stop();session=null}});
 }
 function start(tab,thread,limit){
  if(!session||!live()||session.id!==data.active||current!=='marketplace'){stop();return}
  const {F,db,id}=session;
  const key=[tab,thread,limit].join(':');
  if(scope?.key===key)return;
  stop();
  const s=scope={key,off:[],items:[],chats:[],history:[],pending:true,problem:false,checking:!!thread};
  const col=path=>F.collection(db,path);
  function watch(source,apply,onError){
   s.off.push(F.onSnapshot(source,snap=>{
    if(scope!==s)return;
    apply(snap);Marketplace.receive();
   },error=>{
    if(scope!==s)return;
    if(onError)onError(error);else s.problem=true;
    Marketplace.receive();
   }));
  }
  const where=(name,k,v)=>F.query(col(name),F.where(k,'==',v));
  if(tab!=='Messages'){
   const source=tab==='My Listings'?where(collection,'sellerUid',id):where(collection,'status',tab==='Review'?'Flagged':'Available');
   watch(source,snap=>{
    s.items=snap.docs.filter(d=>safe(d.id)).map(unpack);s.pending=false;
   });
   return;
  }
// Inbox documents store routing information only. Fetch bodies from the selected room.
  const halves=new Map(),[item,buyer]=thread.split('~'),ride=item.startsWith('ride-');
  const sourceId=ride?item.slice(5):item,room=(ride?'rideChats/'+thread.slice(5):chats+'/'+thread);
  let reading='';
  for(const group of [chats,'rideChats'])for(const role of ['sellerUid','buyerUid']){
   watch(where(group,role,id),snap=>{
    if(snap.metadata?.hasPendingWrites)return;
    halves.set(group+role,snap.docs.map(d=>{
     const c=unpack(d);
     if(group==='rideChats')c.key='ride-'+c.key;
     delete c.lastText;
     return c;
    }));
    s.pending=halves.size<4;
    s.chats=[...halves.values()].flat();
    const entry=s.chats.find(c=>c.key===thread);
    if(!entry||!CampusTime.synced()){s.history=[];reading='';return}
    const latest=entry.latestId;
    if(reading===latest)return;
    reading=latest;
    // A short safety margin prevents a query crossing the rules boundary in flight.
    const log=F.query(col(room+'/messages'),cutoff(F,entry),F.orderBy('createdAt','desc'),F.limit(limit+1));
    F.getDocsFromServer(log).then(r=>{
     if(scope!==s||reading!==latest)return;
     s.more=r.docs.length>limit;
     s.history=r.docs.slice(0,limit).map(unpack).reverse();
     s.problem=false;Marketplace.receive();refreshExpiry();
    }).catch(()=>{if(scope===s&&reading===latest){s.problem=true;s.history=[];Marketplace.receive()}});
   });
  }
  if(!thread||!safe(item)||!safe(buyer))return;
  // A removed, sold or moderated listing immediately disables contact in an open chat.
  watch(F.doc(db,(ride?'rides':collection)+'/'+sourceId),snap=>{
   s.listing=snap.exists()?(ride?rideListing(unpack(snap)):unpack(snap)):null;s.checking=false;
  },err=>{
   s.listing=null;s.checking=false;
   if(err.code!=='permission-denied')s.problem=true;
  });
 }
 function rideListing(r){
  return {ride:true,key:'ride-'+r.key,title:r.destination,sellerUid:r.host,status:r.status!=='Completed'&&r.departure>CampusTime.now()?'Available':'Closed'};
 }
 function currentSession(){
  if(!session||!live()||session.id!==data.active)throw Error('Account changed.');
  return session;
 }
 async function save(key,fields,sharePhone){
  const client=currentSession(),{F,db,id}=client;
  // Never send a hidden number to a listing. Look up the owner's linked number only on opt-in.
  let phone='';
  if(sharePhone){
   const details=await F.getDocFromServer(F.doc(db,'accountDetails/'+id));
   phone=details.data()?.phone;
   if(!/^[6-9]\d{9}$/.test(phone)||client!==session)throw Error('Phone unavailable.');
  }
  const payload={...fields,phone};
  if(key)return F.updateDoc(F.doc(db,collection+'/'+key),payload);
  return F.addDoc(F.collection(db,collection),{...payload,sellerUid:id,createdAt:F.serverTimestamp(),status:'Available'});
 }
 function manage(key,action){
  const {F,db}=currentSession(),ref=F.doc(db,collection+'/'+key);
  if(action==='delete')return F.deleteDoc(ref);
  const status=action==='flag'?'Flagged':action==='sold'?'Sold':'Available';
  return F.updateDoc(ref,{status,phone:''});
 }
 async function message(item,buyerUid,body){
  const {F,db,id}=currentSession();
  const itemId=item.ride?item.key.slice(5):item.key;
  const path=(item.ride?'rideChats':chats)+'/'+itemId+'~'+buyerUid;
  const msg=F.doc(F.collection(db,path+'/messages'));
  const prior=scope?.chats.find(c=>c.key===item.key+'~'+buyerUid);
  // A new room has its own server timestamp, so reusing an ID cannot revive older messages.
  const generation=prior?(prior.openedAt?{openedAt:prior.openedAt}:{}):{openedAt:F.serverTimestamp()};
  const batch=F.writeBatch(db);
  // The participant list and private message are one atomic write.
  batch.set(F.doc(db,path),{...generation,itemId,sellerUid:item.sellerUid,buyerUid,title:item.title,
   latestId:msg.id,senderUid:id,lastText:'',createdAt:F.serverTimestamp()});
  batch.set(msg,{senderUid:id,body,createdAt:F.serverTimestamp()});
  await batch.commit();
 }
 async function erase(F,db,id){
  const owned=async(name,field)=>(await F.getDocs(F.query(F.collection(db,name),F.where(field,'==',id)))).docs;
  async function remove(docs){
   for(let i=0;i<docs.length;i+=200){
    const batch=F.writeBatch(db);
    for(const row of docs.slice(i,i+200))batch.delete(row.ref);
    await batch.commit();
   }
  }
  await remove(await owned(collection,'sellerUid'));
// Delete current messages first. The scheduled job also sweeps expired orphan documents.
  for(const group of [chats,'rideChats'])for(const field of ['sellerUid','buyerUid']){
   for(const chat of await owned(group,field)){
    const recent=cutoff(F,chat.data());
    await remove((await F.getDocs(F.query(F.collection(db,group+'/'+chat.id+'/messages'),recent))).docs);
    await F.deleteDoc(chat.ref);
   }
  }
 }
 return {rideListing,attach,start,stop,save,manage,message,erase,state:()=>scope};
})();
