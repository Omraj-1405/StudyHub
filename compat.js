'use strict';
// Read the earlier single-page app once, without editing or deleting its storage key.
function fromEarlierVersion(raw){
 const old=JSON.parse(raw);
 if(!old?.profile||typeof old.profile.name!=='string')throw Error('Invalid earlier data');
 const db=seed(),om=db.people[0],profile=old.profile;
 const list=a=>Array.isArray(a)?a:[];
 const year=x=>Number(String(x||'').match(/[1-6]/)?.[0])||2;
 const safeLink=v=>{try{return normalise(String(v||''))}catch{return ''}};
 const picture=v=>/^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(v)?v:safeLink(v);
 const links=target=>Object.fromEntries(Object.keys(services).map(k=>[k,safeLink(target?.[k])]));
 const when=o=>{
  const time=Number(o.createdAt||o.id);
  if(time>1e9&&time<1e13)return time<1e11?time*1000:time;
  const date=Date.parse(o.date||'');
  if(Number.isFinite(date))return date;
  const parts=String(o.time||'').match(/^(\d+)([mhd])/);
  return Date.now()-(parts?Number(parts[1])*({m:60,h:3600,d:86400})[parts[2]]*1000:0);
 };
 Object.assign(om,{name:profile.name||om.name,roll:profile.roll||'',year:year(profile.year),branch:profile.branch||om.branch,bio:profile.bio||'',photo:picture(profile.avatarUrl),links:links(profile.socials),light:old.theme==='light',friends:[],saved:[],priorCredits:0,priorGpa:0});
 const byId=new Map([['me','om']]);
 for(const [i,p] of list(old.peers).entries()){
  let u=db.people.find(u=>u.id!=='om'&&u.name===p.name);
  if(!u){u=account('person'+i,String(p.name||'Student'));db.people.push(u)}
  byId.set(p.id,u.id);
  Object.assign(u,{links:links(p.socials||p),roll:p.roll||'',branch:String(p.branch||'').split('•')[0].trim(),year:year(p.year||String(p.branch).split('•')[1]),bio:p.bio||'',photo:picture(p.avatarUrl),karma:Number(p.score)||0});
  if(p.isFriend)om.friends.push(u.id);
 }
 const author=(o,name=o.author)=>byId.get(o.peerId)||db.people.find(u=>u.name===name||u.name.split(' ')[0]===String(name).split(' ')[0])?.id||'om';
 if(Array.isArray(old.posts))db.posts=old.posts.map((p,i)=>{
  const id='legacyP'+i;if(p.bookmarked)om.saved.push(id);
  return {id,author:author(p),time:when(p),body:[p.content,p.tag].filter(Boolean).join(' '),tag:p.category||'Update',
   image:picture(p.imageUrl),audio:p.audioUrl||'',likes:Math.max(0,(Number(p.likes)||0)-(p.liked?1:0)),hearts:p.liked?['om']:[],
   boosts:Math.max(0,(Number(p.reposts)||0)-(p.reposted?1:0)),shares:p.reposted?['om']:[],
   replies:list(p.comments).map(c=>({author:author(c,c.user),time:when(c),body:c.text||''}))};
 });
 function vote(o){const v=Number(o.userVote)||0;return {base:(Number(o.score)||0)-v,votes:{om:v}}}
 const allThreads=list(old.threads).map((t,i)=>{
  const comments=[];
  function visit(arr,parent){
   for(const c of list(arr)){
    const id='legacyC'+i+'_'+comments.length;
    comments.push({id,author:author(c),time:when(c),body:c.text||'',parent,...vote(c)});
    visit(c.replies,id);
   }
  }
  visit(t.comments,'');
  const channel=String(t.channel).replace(/^r\//,'');
  return {id:'legacyT'+i,channel:channels.includes(channel)?channel:channels[0],title:t.title||'',body:t.body||'',author:author(t),time:when(t),comments,flair:t.flair||'',...vote(t)};
 });
 db.threads=[...allThreads,...db.threads.filter(t=>!allThreads.some(a=>a.title===t.title))];
 db.notes=[...list(old.notes).map((n,i)=>{
  const id='legacyN'+i;if(n.bookmarked)om.saved.push(id);
  return {id,author:author(n),title:n.title||'',subject:n.subject||'Other',type:n.type||'Notes',text:n.description||n.text||'',url:safeLink(n.url),base:Math.max(0,(Number(n.upvotes)||0)-(n.upvoted?1:0)),ups:n.upvoted?['om']:[]};
 }),...db.notes];
 if(Array.isArray(old.labs))om.labs=old.labs.map((l,i)=>({id:'legacyL'+i,title:l.title,subject:l.subject,done:l.status==='Done',lang:l.lang,code:l.code||'',due:l.due||''}));
 om.cards=list(old.flashcards).map((c,i)=>({id:'legacyF'+i,subject:c.subject||'Viva',q:c.q,a:c.a}));
 if(Array.isArray(old.calendarEvents))om.events=old.calendarEvents.map((e,i)=>({id:'legacyE'+i,title:e.title,date:e.date,kind:kinds.includes(e.type)?e.type:'Personal',time:e.time||'09:00'}));
 const attendance=[...list(old.attendance)];
 if(Array.isArray(old.courses))om.courses=old.courses.map((c,i)=>{
  const index=attendance.findIndex(a=>a.subject===c.name),a=index<0?{}:attendance.splice(index,1)[0];
  return {id:'legacyS'+i,name:c.name,credits:Number(c.credits)||0,grade:Number(c.grade)||0,attended:Number(a.attended)||0,total:Number(a.total)||0};
 });
 attendance.forEach((a,i)=>om.courses.push({id:'legacyA'+i,name:a.subject,credits:0,grade:0,attended:Number(a.attended)||0,total:Number(a.total)||0}));
 if(Array.isArray(old.lostFound))db.items=old.lostFound.map((o,i)=>({id:'legacyI'+i,author:author(o),time:when(o),title:o.title,where:o.location||'',contact:o.contact||'',info:o.description||'',type:o.type,resolved:!!o.resolved,image:picture(o.imageUrl),audio:o.audioUrl||''}));
 const poll=old.messPoll;
 if(poll?.options?.length===3){
  om.poll=poll.options.findIndex(o=>o.id===poll.votedId);
  db.voteBase=poll.options.map((o,i)=>Math.max(0,(Number(o.votes)||0)-(om.poll===i?1:0)));
 }
 return db;
}
