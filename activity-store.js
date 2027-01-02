'use strict';
// Firestore references contain a target and, for things I wrote, a short excerpt.
// Never copy another student's private post body, photos or credentials into history.
const ActivityStore=(()=>{
 const pageSize=20;
 const tabs={Likes:['likesAt','like_'],Comments:['commentsAt','comment_'],'My Posts':['postsAt','post_']};
 const safe=s=>typeof s==='string'&&/^[\w-]{1,150}$/.test(s)&&!Object.hasOwn(Object.prototype,s);
 const snippet=v=>String(v||'').replace(/\s+/g,' ').trim().slice(0,150);
 const parse=v=>{try{return JSON.parse(v)||{}}catch{return {}}};
 const directory=id=>'users/'+id+'/activity';
 const isLiked=x=>x.like===true||x.vote===1;
 function describe(kind,key,json){
  const x=parse(json);
  const row={item:key,root:key,snippet:'',source:'feed'};
  let tab;
  if(kind==='reactions'&&isLiked(x)){
   tab='Likes';
   if(x.vote===1){row.source='discuss';row.root=x.thread||key}
  }else if(['comments','replies'].includes(kind)){
   tab='Comments';row.root=x.target;row.snippet=snippet(x.body);
   if(kind==='comments')row.source='discuss';
  }else if(['posts','threads'].includes(kind)){
   tab='My Posts';row.snippet=snippet(x.title||x.body||x.link);
   if(kind==='threads')row.source='discuss';
  }
  if(!tab||!safe(key)||!safe(row.root))return;
  return {tab,...row,time:Number.isSafeInteger(x.time)?x.time:0};
 }
 async function erase(F,db,uid){
  for(;;){
   const result=await F.getDocsFromServer(F.query(F.collection(db,directory(uid)),F.limit(pageSize)));
   if(!result.docs.length)return;
   const batch=F.writeBatch(db);
   for(const d of result.docs)batch.delete(d.ref);
   await batch.commit();
  }
 }
 function attach(F,db,state,active){
  const uid=state.id,path=directory(uid),doc=p=>F.doc(db,p),col=p=>F.collection(db,p);
  function ensure(){if(!active())throw Error('Account changed.')}
  function index(batch,kind,key,value,previous){
   if(!['reactions','comments','replies','posts','threads'].includes(kind))return;
   const before=previous&&describe(kind,key,previous),now=value&&describe(kind,key,value);
   // Reposts, notes, downvotes and unrelated edits do not reset a like's date.
   if(!before&&!now||before&&now&&before.tab===now.tab&&before.root===now.root&&before.snippet===now.snippet)return;
   if(before&&!now)batch.delete(doc(path+'/'+tabs[before.tab][1]+key));
   if(now){
    const {tab,time,...row}=now,[field,prefix]=tabs[tab];
    batch.set(doc(path+'/'+prefix+key),{...row,[field]:time||CampusTime.now()});
   }
  }
  async function fetch(source,where,cursor){
   ensure();
   const page=await F.getDocsFromServer(F.query(col(source),...where,...(cursor?[F.startAfter(cursor)]:[]),F.limit(pageSize)));
   ensure();
   return {rows:page.docs,cursor:page.docs.at(-1),more:page.docs.length===pageSize};
  }
  async function read(tab,cursor){
   if(!Object.hasOwn(tabs,tab))throw Error('Invalid activity.');
   const [field,prefix]=tabs[tab];
   const page=await fetch(path,[F.orderBy(field,'desc')],cursor);
   page.rows=page.rows.flatMap(d=>{
    const v=d.data();
    if(!safe(v.item)||!safe(v.root)||!['feed','discuss'].includes(v.source)||d.id!==prefix+v.item||
     !Number.isSafeInteger(v[field])||v[field]<=0||v[field]>Date.now()+300000)return [];
    return [{tab,item:v.item,root:v.root,time:v[field],source:v.source,snippet:snippet(v.snippet)}];
   });
   return page;
  }
  async function listings(cursor){
   const page=await fetch('marketplaceItems',[F.where('sellerUid','==',uid)],cursor);
   page.rows=page.rows.flatMap(d=>{
    const v=d.data();
    if(v.sellerUid!==uid||!safe(d.id))return [];
    return [{item:d.id,root:d.id,source:'marketplace',snippet:snippet(v.title),status:v.status,
      time:Number(v.createdAt?.toMillis?.()??v.createdAt)||0}];
   });
   return page;
  }
  // On-demand access to actions from releases predating the index. No backfill on login.
  async function earlier(wall,cursor){
   const page=wall?await fetch('users/'+uid+'/wall',[],cursor):await fetch('campus',[F.where('uid','==',uid)],cursor);
   page.rows=page.rows.flatMap(d=>{
    const v=d.data();
    if(wall&&!d.id.startsWith(uid+'_'))return [];
    const row=describe(wall?'posts':v.kind,wall?d.id:v.id,v.value);
    return row?[row]:[];
   });
   return page;
  }
  // Read the signed-in student's actual record. A stale activity card must never
  // invert a downvote, remove a repost or delete another account's reply.
  async function remove(row){
   ensure();
   const {tab,item,source}=row;
   if(!safe(item)||!['Likes','Comments'].includes(tab))throw Error('Invalid selection.');
   const kind=tab==='Likes'?'reactions':source==='discuss'?'comments':'replies';
   const ref=doc('campus/'+uid+'~'+kind+'~'+item),mark=doc(path+'/'+tabs[tab][1]+item);
   const result=await F.runTransaction(db,async tx=>{
    const record=await tx.get(ref);
    ensure();
    const value=record.data()?.value,prior=parse(value);
    let next=value||null;
    if(record.exists()&&record.data().uid===uid){
     if(kind!=='reactions'||isLiked(prior)){
      if(kind==='reactions'&&prior.repost===true){
       next=JSON.stringify({like:false,repost:true});
       tx.update(ref,{value:next});
      }else{tx.delete(ref);next=null}
     }
    }
    tx.delete(mark);
    return next;
   });
   ensure();state.timeline.written([{kind,id:item,value:result}]);
  }
  return {index,read,listings,earlier,remove};
 }
 return {attach,erase,pageSize,safe,snippet};
})();
