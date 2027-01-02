'use strict';
// Keep feed payloads on their original protected walls. The small directory contains pointers only.
const TimelineStore=(()=>{
 const pageSize=25;
 const valid=id=>typeof id==='string'&&/^[\w-]{1,150}$/.test(id)&&!Object.hasOwn(Object.prototype,id);
 const parse=value=>{try{return JSON.parse(value)||{}}catch{return {}}};
 const author=id=>id.slice(0,id.lastIndexOf('_'));
 const isPost=(id,uid)=>valid(id)&&valid(uid)&&author(id)===uid&&/^[a-z0-9]+$/.test(id.slice(uid.length+1));
 const wall=id=>'users/'+author(id)+'/wall/'+id;
 const thread=id=>'campus/'+author(id)+'~threads~'+id;
 function fields(kind,id,value){
  const x=parse(value);
  if(kind==='threads')return {threadTime:x.time};
  if(kind==='reactions'&&x.up===true)return {noteVote:true};
  if(kind==='reactions')return {activityFor:valid(x.thread)?x.thread:id};
  if(['comments','replies'].includes(kind)&&valid(x.target))return {activityFor:x.target};
  return {};
 }
 function pointer(F,db,batch,uid,id,value){
  if(!isPost(id,uid))return;
  const ref=F.doc(db,'feedIndex/'+id);
  if(value===null)batch.delete(ref);
  else batch.set(ref,{uid,createdAt:parse(value).time});
 }
 // One-time upgrade of this account's own older records. Never rewrite another author's content.
 async function migrate(F,db,uid){
  const marker=F.doc(db,'timelineVersions/'+uid);
  if((await F.getDocFromServer(marker)).exists())return;
  async function scan(source,apply){
   let after;
   do{
    const page=await F.getDocsFromServer(F.query(source,...(after?[F.startAfter(after)]:[]),F.limit(pageSize)));
    // Each pointer is checked against its parent. Stay inside the rules document-access budget.
    for(let i=0;i<page.docs.length;i+=8){
     const batch=F.writeBatch(db);let dirty=false;
     for(const row of page.docs.slice(i,i+8))if(apply(row,batch))dirty=true;
     if(dirty)await batch.commit();
    }
    after=page.docs.length===pageSize?page.docs.at(-1):null;
   }while(after);
  }
  await scan(F.collection(db,'users/'+uid+'/wall'),(row,batch)=>{
   const d=row.data();
   if(!isPost(row.id,uid)||!Number.isSafeInteger(parse(d.value).time))return false;
   pointer(F,db,batch,uid,row.id,d.value);return true;
  });
  await scan(F.query(F.collection(db,'campus'),F.where('uid','==',uid)),(row,batch)=>{
   const d=row.data(),patch=fields(d.kind,d.id,d.value);
   if(!Object.keys(patch).length||Object.entries(patch).every(([k,v])=>v===d[k]))return false;
   if(Object.values(patch).includes(undefined))return false;
   batch.update(row.ref,patch);return true;
  });
  await F.setDoc(marker,{version:1});
 }
 async function setSave(F,db,uid,key,yes){
  const marker=F.doc(db,'saveSignals/'+uid+'/marks/'+key),counter=F.doc(db,'saveCounts/'+key);
  return F.runTransaction(db,async tx=>{
   const mine=await tx.get(marker);
   if(mine.exists()===yes)return false;
   const totals=await tx.get(counter),value=totals.data()?.count||0;
   if(yes)tx.set(marker,{saved:true});else tx.delete(marker);
   tx.set(counter,{count:value+(yes?1:-1)});
   return true;
  });
 }
 async function erase(F,db,uid){
  // Decrement only this user's contribution. No other member's bookmark list is readable.
  for(;;){
   const page=await F.getDocsFromServer(F.query(F.collection(db,'saveSignals/'+uid+'/marks'),F.limit(pageSize)));
   if(!page.docs.length)break;
   for(const row of page.docs)await setSave(F,db,uid,row.id,false);
  }
  for(;;){
   const page=await F.getDocsFromServer(F.query(F.collection(db,'feedIndex'),F.where('uid','==',uid),F.limit(pageSize)));
   if(!page.docs.length)break;
   const batch=F.writeBatch(db);
   for(const row of page.docs)batch.delete(row.ref);
   await batch.commit();
  }
  await F.deleteDoc(F.doc(db,'timelineVersions/'+uid));
 }
 function attach(F,db,state,current,rebuild){
  const col=name=>F.collection(db,name),doc=path=>F.doc(db,path);
  const docs=async(source,...constraints)=>{
   const page=await F.getDocsFromServer(F.query(source,...constraints,F.limit(pageSize)));
   if(!current())throw Error('Account changed.');
   return page.docs;
  };
  const postMap=new Map(),threads=new Map(),actions=new Map(),totals=new Map(),catalog=new Map();
  const versions=new Map(),cursors={},morePages={},pendingSaves=new Map();
  const continuations={feed:[],discuss:[]};
  let serial=0,started=false,permitted=new Set(),booting=null;
  const fresh=(id,rev)=>current()&&(versions.get(id)||0)<=rev;
  const put=(uid,kind,id,value)=>{
   if(kind==='posts'){
    if(value===null){postMap.delete(id);catalog.delete(id)}
    else{postMap.set(id,{uid,id,value});catalog.set(id,uid)}
   }else{
    const key=uid+'~'+kind+'~'+id;
    const map=kind==='threads'?threads:actions,code=kind==='threads'?id:key;
    if(value===null)map.delete(code);
    else map.set(code,{uid,kind,id,value,...fields(kind,id,value)});
   }
  };
  function written(changes){
   if(!current())return;
   for(const {kind,id,value} of changes){
    if(!['posts','threads','comments','replies','reactions'].includes(kind))continue;
    versions.set(id,++serial);
    put(state.id,kind,id,value);
   }
   rebuild();
  }
  async function resolve(id){
   if(!permitted.has(author(id)))return;
   try{
    const row=await F.getDocFromServer(doc(wall(id)));
    if(current()&&permitted.has(author(id)))return CampusTime.value(row.data())||null;
   }catch(e){if(e.code!=='permission-denied')throw e}
  }
  async function signals(ids){
   if(!ids.length)return {activity:[],counts:[]};
   // The constraints select only the current page's interactions and anonymous totals.
   const [activity,counts]=await Promise.all([
    docs(col('campus'),F.where('activityFor','in',ids)),
    docs(col('saveCounts'),F.where(F.documentId(),'in',ids))
   ]);
   return {activity,counts};
  }
  function mergeSignals(ids,{activity,counts},rev){
   if(activity.length<pageSize){
    const roots=new Set(ids);
    for(const [key,item] of actions)if(roots.has(item.activityFor)&&fresh(item.id,rev))actions.delete(key);
   }
   for(const row of activity){
    const d=row.data();
    if(fresh(d.id,rev)&&valid(d.uid)&&valid(d.id)&&['replies','comments','reactions'].includes(d.kind))actions.set(row.id,d);
   }
   for(const id of ids)if(fresh(id,rev))totals.set(id,0);
   for(const row of counts)if(fresh(row.id,rev))totals.set(row.id,row.data().count||0);
  }
  // Extra interactions are opt-in. A popular thread never starts a background scan.
  function mergePage(page,keys,batch,rev){
   if(!keys.length)return;
   mergeSignals(keys,batch,rev);
   const refreshed=new Set(keys);
   continuations[page]=continuations[page].filter(x=>!x.keys.some(k=>refreshed.has(k)));
   if(batch.activity.length===pageSize){
    continuations[page].push({keys,rev,after:batch.activity.at(-1)});
   }
  }
  function hasActivity(page,id){
   return continuations[page]?.some(x=>!id||x.keys.includes(id));
  }
  async function loadActivity(page,id){
   const queue=continuations[page];
   const next=queue.find(x=>!id||x.keys.includes(id));
   if(!next||next.loading)return;
   next.loading=true;
   try{
    const more=await docs(col('campus'),F.where('activityFor','in',next.keys),F.startAfter(next.after));
    if(!current()||!continuations[page].includes(next))return;
    mergeSignals([],{activity:more,counts:[]},next.rev);
    if(more.length<pageSize)continuations[page]=continuations[page].filter(x=>x!==next);
    else next.after=more.at(-1);
    rebuild();
   }finally{next.loading=false}
  }
  // A recheck prepares a page in memory. Nothing new enters the reader's list until commit().
  async function fetchPage(page,older=false,quiet=false){
   const feed=page==='feed',rev=serial;
   if(!current())return;
   const cursor=older?cursors[page]:null;
   const pageDocs=await docs(col(feed?'feedIndex':'campus'),F.orderBy(feed?'createdAt':'threadTime','desc'),...(cursor?[F.startAfter(cursor)]:[]));
   const incoming=new Map(),people=new Map();
   if(feed){
    await Promise.all(pageDocs.map(async row=>{
     const uid=row.data().uid;
     if(!isPost(row.id,uid))return;
     people.set(row.id,uid);
     if(!permitted.has(uid))return;
     const value=quiet&&postMap.has(row.id)?postMap.get(row.id).value:await resolve(row.id);
     if(value!==undefined)incoming.set(row.id,value);
    }));
   }else for(const row of pageDocs){
    const d=row.data();
    if(d.kind==='threads'&&isPost(d.id,d.uid))incoming.set(d.id,CampusTime.value(d));
   }
   const existing=feed?postMap:threads;
   const ids=[...incoming.keys()].filter(id=>incoming.get(id)&&(!feed||permitted.has(author(id))));
   const check=quiet?ids.filter(id=>!existing.has(id)):ids;
   const batch=await signals(check);
   if(!current())return;
   const items=ids.map(id=>({id,author:author(id),channel:feed?'':parse(incoming.get(id)).channel}));
   return {ids,items,commit(){
    if(!current())return;
    if(!older){
     const activeIds=new Set(pageDocs.map(row=>feed?row.id:row.data().id));
     const tail=pageDocs.at(-1)?.data();
     const floor=pageDocs.length<pageSize?-1:feed?tail.createdAt:tail.threadTime;
     for(const [id,row] of existing){
      if(!activeIds.has(id)&&fresh(id,rev)&&parse(row.value).time>floor)existing.delete(id);
     }
    }
    for(const [id,uid] of people)if(fresh(id,rev))catalog.set(id,uid);
    for(const [id,value] of incoming){
     if(!fresh(id,rev)||feed&&!permitted.has(author(id)))continue;
     put(author(id),feed?'posts':'threads',id,value);
    }
    mergePage(page,check,batch,rev);
    cursors[page]=pageDocs.at(-1);morePages[page]=pageDocs.length===pageSize;
    rebuild();
   }};
  }
  async function byIds(page,ids){
   const feed=page==='feed',rev=serial;
   const entries=await Promise.all(ids.slice(0,pageSize).filter(id=>isPost(id,author(id))).map(async id=>{
    const value=feed?await resolve(id):CampusTime.value((await F.getDocFromServer(doc(thread(id)))).data());
    return value&&{id,value};
   }));
   const found=entries.filter(Boolean);
   if(!current()||!found.length)return false;
   const roots=found.map(x=>x.id),batch=await signals(roots);
   if(!current())return false;
   for(const {id,value} of found){
    if(fresh(id,rev)&&(!feed||permitted.has(author(id))))put(author(id),feed?'posts':'threads',id,value);
   }
   mergePage(page,roots,batch,rev);rebuild();return true;
  }
  const direct=(page,id)=>byIds(page,[id]);
  // Opening an activity link can target a reply outside the first 25 interactions.
  // Pull just that one document, and only after the original post is visible.
  async function focus(page,root,id){
   const feed=page==='feed',uid=author(id),kind=feed?'replies':'comments',rev=serial;
   if(!current()||!isPost(id,uid)||!valid(root)||!(feed?postMap:threads).has(root))return;
   if(feed&&!permitted.has(author(root)))return;
   const key=uid+'~'+kind+'~'+id;
   if(actions.has(key))return;
   const row=(await F.getDocFromServer(doc('campus/'+key))).data();
   if(!fresh(id,rev)||row?.uid!==uid||row.kind!==kind||row.id!==id||parse(row.value).target!==root)return;
   if(feed&&!permitted.has(author(root)))return;
   actions.set(key,row);rebuild();
  }
  const checked={feed:new Set(),discuss:new Set()};
  const missing=(page,ids)=>ids.filter(id=>valid(id)&&isPost(id,author(id))&&
   !(page==='feed'?postMap:threads).has(id)&&!checked[page].has(id)&&(page!=='feed'||permitted.has(author(id))));
  async function bookmarks(page,ids){
   const batch=missing(page,ids).slice(0,pageSize);
   if(!batch.length)return;
   for(const id of batch)checked[page].add(id);
   try{await byIds(page,batch)}catch(e){for(const id of batch)checked[page].delete(id);throw e}
  }
  function allow(set){
   const previous=permitted;permitted=set;
   for(const [id,p] of postMap)if(!set.has(p.uid))postMap.delete(id);
   // Restore only previously discovered posts when a friendship is accepted or a wall is made public.
   const unlocked=[];
   for(const [id,uid] of catalog)if(!previous.has(uid)&&set.has(uid))unlocked.push(id);
   if(unlocked.length)void byIds('feed',unlocked).catch(()=>{});
  }
  function addTo(community){
   for(const [id,p] of postMap){
    const u=community[p.uid];if(!u||u.locked)continue;
    u.posts[id]=p.value;
   }
   for(const map of [threads,actions])for(const d of map.values()){
    const u=community[d.uid];if(!u||!valid(d.id))continue;
    u[d.kind]??=Object.create(null);u[d.kind][d.id]=CampusTime.value(d);
   }
   for(const [id,n] of totals){
    const u=community[author(id)];if(!u)continue;
    u.saveTotals??=Object.create(null);u.saveTotals[id]=n;
   }
  }
  function start(){
   if(started||!current())return;
   started=true;
   booting=Promise.all(['feed','discuss'].map(async page=>{
    try{const p=await fetchPage(page);p?.commit()}
    catch{if(current())toast('Some updates could not load. Use Refresh to retry.')}
   }));
  }
  function saveSignal(id,on){
   // Sequence quick toggles so retries never inflate a total.
   const previous=pendingSaves.get(id)||Promise.resolve();
   const job=previous.then(async()=>{
    if(!current())return;
    const changed=await setSave(F,db,state.id,id,on);
    if(current()&&changed){
     versions.set(id,++serial);
     totals.set(id,Math.max(0,(totals.get(id)||0)+(on?1:-1)));rebuild();
    }
   }).catch(()=>{if(current())toast('Your bookmark is private. Its ranking signal could not sync.')});
   pendingSaves.set(id,job);
   job.finally(()=>{if(pendingSaves.get(id)===job)pendingSaves.delete(id)});
   return job;
  }
  return {allow,start,addTo,written,fetchPage,direct,focus,saveSignal,bookmarks,hasActivity,loadActivity,
   moreSaved:(page,ids)=>!!missing(page,ids).length,more:page=>!!morePages[page],ready:()=>booting};
 }
 return {attach,fields,pointer,migrate,erase};
})();
