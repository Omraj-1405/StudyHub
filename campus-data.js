'use strict';
// Only the fields listed here can cross from a personal workspace into the directory.
const CampusData=(()=>{
 const encode=JSON.stringify;
 const obj=x=>x&&typeof x==='object'&&!Array.isArray(x)?x:{};
 function parse(s){try{return obj(JSON.parse(s))}catch{return {}}}
 const text=(s,n=7000)=>typeof s==='string'?s.slice(0,n):'';
 const list=a=>Array.isArray(a)?a:[];
 const validID=s=>typeof s==='string'&&/^[a-zA-Z0-9_-]{1,150}$/.test(s)&&!Object.hasOwn(Object.prototype,s);
 const num=(n,max)=>Number.isFinite(n)?Math.max(0,Math.min(n,max)):0;
 const choice=(a,v)=>a.includes(v)?v:a[0];
 const pick=(o,keys)=>Object.fromEntries(keys.split(' ').map(k=>[k,o[k]]));
 const asURL=s=>{try{return normalise(text(s,2000))}catch{return ''}};
 const image=s=>typeof s==='string'&&/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(s)?s:'';
 const audio=s=>typeof s==='string'&&/^data:audio\/(webm|mp4|ogg|mpeg|wav|aac)(;codecs=[\w., -]+)?;base64,[a-z0-9+/=]+$/i.test(s)?s:'';
 const order=(a,b)=>a.time-b.time||a.id.localeCompare(b.id);
 const now=()=>CampusTime.now()+300000;
 const from=c=>({id:c.id,author:c.author,time:c.time,body:text(c.body)});
 const personal='roll friends saved savedInfo labs events cards courses priorCredits priorGpa accent light term selections baselines';
 const publicFields='name branch year bio links photo skills';
 function profile(u){return encode({...pick(u,publicFields),friendCount:u.friends.length})}
 function readProfile(id,raw,user){
  const p=parse(raw.profile),self=user.uid===id;
  const u=account(id,text(p.name,50).trim()||(self?text(user.displayName,50):'')||'Student',self?user.email:'');
  u.year=choice([1,2,3,4,5,6],p.year);
  u.branch=text(p.branch,45)||u.branch;
  u.bio=text(p.bio,380);
  // Handles come only from the directory's reserved, validated field.
  u.username=/^[a-z][a-z0-9_]{2,23}$/.test(raw.username||'')?raw.username:'';
  u.photo=image(p.photo);
  u.links=Object.fromEntries(Object.keys(services).map(k=>[k,asURL(obj(p.links)[k])]));
  u.skills=list(p.skills).slice(0,72).map(s=>text(s,140)).filter(Boolean);
  u.poll=choice([-1,0,1,2],raw.poll);
  if(!self)u.friendCount=Math.floor(num(p.friendCount,100000));
  // Only server fields on the directory document carry identity and access.
  u.isCreator=raw.isCreator===true;
  u.isPrivate=raw.isPrivate===true;
  u.locked=raw.locked===true;
  if(u.locked){u.photo='';u.bio='';u.skills=[];u.branch='';u.year='';u.links={}}
  return u;
 }
 function readPrivate(u,s){
  const p=parse(s);
  // Semester choices, grades, attendance and personal work are owner-only.
  u.term=p.term==='legacy'||Campus.validKey(p.term)?p.term:'';
  u.selections={};u.baselines={};
  for(const [key,picks] of Object.entries(obj(p.selections))){
   if(!Campus.validKey(key))continue;
   u.selections[key]=Object.fromEntries(Object.entries(obj(picks)).filter(([slot])=>validID(slot)).map(([slot,v])=>[slot,text(v,80)]));
  }
  for(const [key,g] of Object.entries(obj(p.baselines))){
   if(Campus.branchList.includes(key))u.baselines[key]={priorCredits:num(g?.priorCredits,10000),priorGpa:num(g?.priorGpa,10)};
  }
  if(Campus.validKey(u.term)){
   const [branch,year]=u.term.split('_');u.branch='B.Tech '+branch;u.year=+year;
  }
  u.roll=text(p.roll,24);
  for(const k of ['friends','saved'])u[k]=[...new Set(list(p[k]).filter(validID))];
  u.savedInfo=Object.create(null);
  for(const id of u.saved){
   const v=obj(p.savedInfo)[id];
   if(['feed','discuss','vault'].includes(v?.source)&&Number.isSafeInteger(v.time)&&v.time>0&&v.time<=now())
    u.savedInfo[id]={time:v.time,source:v.source};
  }
  u.priorCredits=num(p.priorCredits,10000);u.priorGpa=num(p.priorGpa,10);
  u.accent=choice([0,1,2,3],p.accent);u.light=!!p.light;
  const records=k=>list(p[k]).filter(x=>validID(x?.id));
  const key=x=>Campus.validKey(x.term)?x.term:'';
  const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)?s:'';
  u.labs=records('labs').map(x=>({id:x.id,term:key(x),subject:text(x.subject,80)||'Other',title:text(x.title,125),lang:text(x.lang,20),code:text(x.code,40000),due:date(x.due),done:!!x.done}));
  u.cards=records('cards').map(x=>({id:x.id,term:key(x),subject:text(x.subject,80)||'Other',q:text(x.q,160),a:text(x.a,340)}));
  u.events=records('events').map(x=>({id:x.id,term:key(x),subject:text(x.subject,80),title:text(x.title,100),kind:choice(kinds,x.kind),date:date(x.date),time:/^\d\d:\d\d$/.test(x.time)?text(x.time,5):'10:00'})).filter(x=>x.date);
  u.courses=records('courses').map(x=>({id:x.id,term:key(x),slot:validID(x.slot)?x.slot:'',choice:text(x.choice,80),hidden:x.hidden===true,
   name:text(x.name,80),grade:x.grade==null?null:num(x.grade,10),credits:x.credits==null?null:num(x.credits,100),
   total:num(x.total,10000),attended:num(x.attended,num(x.total,10000))}));
 }
 // Derive authors from the database path, never from a submitted name or author field.
 // Keep reaction counts computed from each verified user's own row.
 function unpack(community,privateData,user){
  const users=new Map(Object.entries(obj(community)).filter(([id,r])=>validID(id)&&typeof r?.profile==='string'));
  if(!users.has(user.uid))users.set(user.uid,{});
  const people=[],posts=[],threads=[],items=[],notes=[],replies=[],comments=[],reactions=[];
  const targets=new Map(),maxTime=now();
  for(const [author,r] of users){
   const u=readProfile(author,r,user);
   if(author===user.uid){
    readPrivate(u,privateData);
    // Old one-sided follows are never accepted friendship grants.
    if(Array.isArray(r.friends))u.friends=r.friends.filter(validID);
   }
   people.push(u);
   function collect(group,arr,make){
    for(const [id,raw] of Object.entries(obj(r[group]))){
     if(!validID(id)||!id.startsWith(author+'_')||!(/^[a-z0-9]+$/.test(id.slice(author.length+1)))||targets.has(id))continue;
     const x=parse(raw);
     if(!Number.isFinite(x.time)||x.time<1||x.time>maxTime)continue;
     const c={id,author,time:x.time,...make(x)};
     if(group==='posts'||group==='threads')c.saves=num(r.saveTotals?.[id],10000000);
     arr.push(c);targets.set(id,c);
    }
   }
   const media=x=>({image:image(x.image)||asURL(x.image),audio:audio(x.audio)});
   const vote=()=>({base:0,votes:Object.create(null)});
   if(!u.locked)collect('posts',posts,x=>({...media(x),body:text(x.body,4000),link:asURL(x.link),tag:choice(categories,x.tag),likes:0,boosts:0,hearts:[],shares:[],replies:[]}));
   collect('threads',threads,x=>({...vote(),channel:choice(channels,x.channel),title:text(x.title,155),flair:text(x.flair,25),body:text(x.body),comments:[]}));
   collect('notes',notes,x=>({term:Campus.validKey(x.term)?x.term:'',subject:text(x.subject,80)||'Other',type:choice(types,x.type),title:text(x.title,120),url:asURL(x.url),file:VaultFiles.descriptor(x.file),text:text(x.text,60000),base:0,ups:[]}));
   collect('items',items,x=>({...media(x),title:text(x.title,100),type:choice(['Lost','Found'],x.type),where:text(x.where,100),info:text(x.info,500),contact:text(x.contact,150),resolved:x.resolved===true}));
   collect('replies',replies,x=>({target:text(x.target,150),body:text(x.body,1200)}));
   collect('comments',comments,x=>({...vote(),target:text(x.target,150),parent:text(x.parent,150),body:text(x.body)}));
   for(const [id,value] of Object.entries(obj(r.reactions)))if(validID(id))reactions.push([author,id,parse(value)]);
  }
  for(const c of replies.sort(order))targets.get(c.target)?.replies?.push(from(c));
  for(const c of comments.sort(order)){
   const t=targets.get(c.target);
   if(!t?.comments)continue;
   // Break circular, cross-thread and excessively deep parent chains.
   let p=c,depth=0;
   while(p.parent){
    p=targets.get(p.parent);
    if(!p?.votes||p.target!==c.target||++depth>80){c.parent='';break}
   }
   t.comments.push(c);
  }
  for(const [id,key,r] of reactions){
   const t=targets.get(key);if(!t)continue;
   if(t.votes&&[1,-1].includes(r.vote))t.votes[id]=r.vote;
   if(r.like===true)t.hearts?.push(id);
   if(r.repost===true)t.shares?.push(id);
   if(r.up===true)t.ups?.push(id);
  }
  for(const arr of [posts,threads,items,notes])arr.sort((a,b)=>order(b,a));
  return {active:user.uid,people,posts,threads,notes,items,cards:seed().cards,voteBase:[0,0,0]};
 }
 function pack(state){
  const id=state.active,u=state.people.find(p=>p.id===id),prefix='community/'+id+'/';
  const out={['private/'+id]:encode(pick(u,personal)),[prefix+'profile']:profile(u)};
  if(u.poll!==-1)out[prefix+'poll']=u.poll;
  function own(group,item,keys,extra={}){
   if(item.author===id)out[prefix+group+'/'+item.id]=encode({...pick(item,'time '+keys),...extra});
  }
  const react=(o,x)=>{if(Object.values(x).some(Boolean))out[prefix+'reactions/'+o.id]=encode(x)};
  for(const p of state.posts){
   own('posts',p,'body tag image audio link');
   react(p,{like:p.hearts.includes(id),repost:p.shares.includes(id)});
   for(const reply of p.replies)own('replies',reply,'body',{target:p.id});
  }
  for(const t of state.threads){
   own('threads',t,'channel title flair body');
   for(const c of t.comments)own('comments',c,'parent body',{target:t.id});
   for(const o of [t,...t.comments]){
    const vote=o.votes[id]||0;
    if(vote)react(o,{vote,thread:t.id});
   }
  }
  for(const n of state.notes){own('notes',n,'title subject type url text term file');react(n,{up:n.ups.includes(id)})}
  for(const item of state.items)own('items',item,'title type info where contact image audio resolved');
  return out;
 }
 function diff(before,after){
  const patch={};
  for(const key of new Set([...Object.keys(before),...Object.keys(after)])){
   if(before[key]===after[key])continue;
   const value=after[key]??null;
   const limit=key.startsWith('private/')?750000:key.endsWith('/profile')?240000:/\/(posts|items)\//.test(key)?950000:key.includes('/notes/')?150000:30000;
   if(typeof value==='string'&&value.length>limit)throw Error('Too large to sync. Shorten the text or choose a smaller photo or voice note.');
   patch[key]=value;
  }
  return patch;
 }
 return {pack,unpack,diff,profile};
})();
