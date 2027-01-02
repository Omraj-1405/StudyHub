'use strict';
// Pure ranking helpers are also used by feed-test.cjs. Ranking never writes to Firestore.
const FeedRank=(()=>{
 const limit=25,historyLimit=100,awayMs=300000;
 const count=n=>Number.isFinite(n)?Math.max(0,n):0;
 const newest=(a,b)=>b.time-a.time||b.id.localeCompare(a.id);
 function points({likes,comments,saves,isFriend,time},now=typeof CampusTime==='undefined'?Date.now():CampusTime.now()){
  const hoursAgo=Math.max(0,(now-time)/3600000);
  return (count(likes)+3*count(comments)+4*count(saves)+(isFriend?5:0))/Math.pow(hoursAgo+2,1.5);
 }
 function history(input,id){
  const ids=Array.isArray(input)?input.filter(v=>typeof v==='string'&&/^[\w-]{1,150}$/.test(v)&&v!==id):[];
  if(id)ids.push(id);
  return [...new Set(ids.reverse())].slice(0,historyLimit).reverse();
 }
 // Preserve score order except when another candidate can break a run.
 function mix(pool,out){
  while(pool.length){
   const a=out.at(-1),b=out.at(-2);
   let pick=0,best=3;
   if(b){
    for(let i=0;i<pool.length;i++){
     const c=pool[i];
     const cost=Number(a.author===b.author&&b.author===c.author)+Number(a.category===b.category&&b.category===c.category);
     if(cost<best){pick=i;best=cost}
     if(!cost)break;
    }
   }
   out.push(pool.splice(pick,1)[0]);
  }
 }
 function rank(list,seen,now=typeof CampusTime==='undefined'?Date.now():CampusTime.now()){
  const sorted=list.map(x=>({...x,points:points(x,now)})).sort((a,b)=>b.points-a.points||newest(a,b));
  const out=[];
  mix(sorted.filter(x=>!seen.has(x.id)),out);
  mix(sorted.filter(x=>seen.has(x.id)),out);
  return out.map(x=>x.id);
 }
 return {rank,points,newest,history,limit,historyLimit,awayMs};
})();

const SmartFeed=(()=>{
 const active=page=>page==='feed'||page==='discuss';
 const perPage=FeedRank.limit;
 const pick=page=>page==='feed'?ui.feed:ui.sort;
 const source=page=>page==='feed'?data.posts.filter(Campus.allowed):data.threads;
 const store=()=>live()?CampusStore.state()?.timeline:null;
 const key=()=>`studyhub.seen.v1.${live()?'campus':'demo'}.${data.active}`;
 let scope='',snapshot=new Set(),recent=[],memory={},hiddenAt=null,observer=null,warning=false,activeStore=null;
 const timers=new Map();
 function read(){
  try{return FeedRank.history(JSON.parse(localStorage.getItem(scope)||'[]'))}catch{return []}
 }
 function cleanup(){
  observer?.disconnect();observer=null;
  for(const t of timers.values())clearTimeout(t);
  timers.clear();
 }
 function session(){
  if(scope===key()&&activeStore===store())return;
  cleanup();scope=key();activeStore=store();recent=read();snapshot=new Set(recent);memory={};hiddenAt=null;warning=false;
 }
 function lane(page){
  session();
  return memory[page]??={order:null,filter:'',limit:perPage,pending:null,busy:false,failed:false};
 }
 function mark(id){
  if(!id)return;
  session();
  if(recent.at(-1)===id)return;
  recent=FeedRank.history(recent,id);
  try{localStorage.setItem(scope,JSON.stringify(recent))}
  catch{if(!warning){warning=true;toast('Read history is only available for this session. Check browser storage.')}}
 }
 function reset(){
  cleanup();memory={};scope='';activeStore=null;hiddenAt=null;
 }
 function resetDemo(){
  try{for(const u of data.people)localStorage.removeItem('studyhub.seen.v1.demo.'+u.id)}catch{}
  reset();
 }
 function matches(page,x){
  const mode=pick(page);
  if(page==='discuss'&&ui.channel!=='All'&&ui.channel!=='r/'+x.channel)return false;
  if(mode==='Friends'||mode==='Friends Only')return isFriend(x.author);
  return mode!=='Bookmarks'||me().saved.includes(x.id);
 }
 function list(page){
  const state=lane(page),mode=pick(page),post=page==='feed';
  const filter=[mode,post?'':ui.channel,...me().friends.slice().sort()].join('/');
  if(filter!==state.filter){state.filter=filter;state.order=null;state.limit=perPage}
  const rows=source(page).filter(x=>matches(page,x)).sort(FeedRank.newest);
  state.hasMore=rows.length>state.limit;
  const items=rows.slice(0,state.limit);
  if(mode==='Latest'||mode==='New'||mode==='Friends'||mode==='Friends Only'||mode==='Bookmarks')return items;
  if(mode==='Top')return items.sort((a,b)=>score(b)-score(a)||FeedRank.newest(a,b));
  // Keep the order frozen through votes, replies, scrolling, storage writes and unrelated redraws.
  const map=new Map(items.map(x=>[x.id,x]));
  const previous=(state.order||[]).filter(id=>map.has(id));
  const present=new Set(previous);
  const candidates=items.filter(x=>!present.has(x.id)).map(x=>({
   id:x.id,author:x.author,time:x.time,category:post?x.tag:x.channel,
   likes:post?x.likes+x.hearts.length:Math.max(0,score(x)),
   comments:post?x.replies.length:x.comments.length,
   saves:live()?Math.max(x.saves||0,Number(me().saved.includes(x.id))):data.people.filter(u=>u.saved?.includes(x.id)).length,
   isFriend:isFriend(x.author)
  }));
  const ordered=FeedRank.rank(candidates,snapshot);
  state.order=state.justAdded?[...ordered,...previous]:[...previous,...ordered];
  state.justAdded=false;
  return state.order.map(id=>map.get(id));
 }
 function published(page){
  const state=lane(page);
  state.justAdded=true;
  if(page==='feed')ui.feed='Latest';else ui.sort='Latest';
 }
 function controls(page){
  const feed=page==='feed',name=feed?'feed':'sort';
  const choices=['For You','Latest','Friends',...(feed?['Bookmarks']:['Top','Bookmarks'])];
  const names=['For You (Trending)','Newest first','Accepted friends only',...(feed?['Saved posts']:['Top by votes','Saved threads'])];
  const switches=choices.map((v,i)=>{
   const on=pick(page)===v;
   return btn('choose',name+':'+v,(i===0?icon('trend',16):'')+(i===4?icon('bookmark',16):esc(v)),on?'selected':'',i===4?'Saved threads':'',`aria-pressed="${on}"${i===4?'':` title="${names[i]}"`}`);
  }).join('');
  return `<div class="timeline-tools"><div class="tabs timeline-tabs" role="group" aria-label="${feed?'Feed':'Discussion'} order">${switches}</div>
   ${feed?'':addBtn('newThread','New Thread')}</div>`;
 }
 function pulse(page){
  const state=lane(page),n=state.pending?.items.filter(x=>matches(page,x)&&!source(page).some(y=>x.id===y.id)).length||0;
  const title=state.busy?'Checking…':n?`Show ${n} new ${page==='feed'?'post':'thread'}${n===1?'':'s'}`:state.failed?'Retry refresh':'Refresh';
  const svg='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 6.6M20 4v7h-7"/></svg>';
  return btn('timeline','refresh',(n?icon('upvote',15):svg)+title,'fresh-pill'+(n?' ready':''),'',state.busy?'disabled aria-busy="true"':'');
 }
 function bar(page){
  const text={'For You':'Trending','Latest':'Newest first','Friends':'Friends only','Bookmarks':page==='feed'?'Saved posts':'Saved threads','Top':'Most upvoted'}[pick(page)]||'';
  return `<div class="timeline-bar"><small>${esc(text)}</small><div id="feed-pulse" aria-live="polite">${pulse(page)}</div></div>`;
 }
 function more(page){
  const state=lane(page);
  const timeline=store();
  const older=pick(page)==='Bookmarks'?timeline?.moreSaved(page,me().saved.filter(id=>!data.notes.some(n=>n.id===id))):timeline?.more(page);
  return activity(page)+(state.hasMore||older?btn('timeline','more','Load more '+(page==='feed'?'posts':'threads'),'secondary feed-more'):'');
 }
 function activity(page,id=''){
  if(!store()?.hasActivity(page,id))return '';
  return `<div class="stack tight feed-followup"><small>Showing the activity loaded so far.</small>${btn('timeline','activity:'+page+':'+id,'Load more replies & reactions','secondary feed-more')}</div>`;
 }
 async function bookmarks(page){
  const timeline=store();if(!timeline)return;
  const state=lane(page);if(state.loadingSaved)return;
  state.loadingSaved=true;
  try{await timeline.bookmarks(page,me().saved.filter(id=>!data.notes.some(n=>n.id===id)).reverse())}
  catch{toast('Could not load more bookmarks. Please try again.')}
  finally{state.loadingSaved=false;if(timeline===store()&&current===page&&pick(page)==='Bookmarks')draw()}
 }
 function updatePill(page){
  if(page!==current)return;
  const el=$('#feed-pulse');
  if(el)el.innerHTML=pulse(page);
 }
 function apply(page,state,result,older=false){
  if(!older){snapshot=new Set(recent);state.order=null;state.limit=perPage}
  else state.limit+=perPage;
  if(!older)state.pending=null;
  if(result)result.commit();else draw();
 }
 async function refresh(page,automatic=false,older=false){
  if(!active(page)||document.visibilityState==='hidden')return;
  const state=lane(page),timeline=store();
  if(state.busy)return;
  if(!older&&state.pending&&!automatic){apply(page,state,state.pending);return}
  if(older&&state.hasMore&&(pick(page)==='Bookmarks'||!timeline?.more(page))){apply(page,state,null,true);return}
  if(older&&pick(page)==='Bookmarks')return bookmarks(page);
  if(!timeline){
   if(!automatic){apply(page,state,null,older);if(!older)toast('Refreshed on this device.')}
   return;
  }
  if(automatic&&state.pending)return;
  state.busy=true;updatePill(page);
  try{
   const before=new Set(source(page).map(x=>x.id));
   const result=await timeline.fetchPage(page,older,automatic);
   if(!result||memory[page]!==state||store()!==timeline)return;
   const items=result.items.filter(x=>!before.has(x.id));
   if(!older&&items.some(x=>matches(page,x))){
    state.pending={...result,items};
   }else if(older||!automatic){
    apply(page,state,result,older);
    if(!older&&current===page)toast('You’re up to date.');
   }else if(!overlay&&document.visibilityState==='visible')result.commit();
  }catch{
   if(memory[page]===state){state.failed=true;if(!automatic)toast('Refresh failed. Your previous feed is still available.')}
   return;
  }finally{
   state.busy=false;
   if(memory[page]===state)updatePill(page);
  }
  state.failed=false;updatePill(page);
 }
 function anchor(){
  if(!active(current)||main.dataset.page!==current||main.dataset.owner!==data.active||!window.scrollY)return;
  const first=$$('[data-timeline]',main).find(el=>el.getBoundingClientRect().bottom>86);
  if(first)return {id:first.dataset.timeline,top:first.getBoundingClientRect().top};
 }
 function drawn(position){
  session();cleanup();
  if(!active(current))return;
  const cards=$$('[data-timeline]',main);
  if(position){
   const first=cards.find(el=>el.dataset.timeline===position.id);
   if(first&&Math.abs(first.getBoundingClientRect().top-position.top)>1)window.scrollBy(0,first.getBoundingClientRect().top-position.top);
  }
  if(typeof IntersectionObserver==='undefined'||document.visibilityState==='hidden')return;
  const owner=scope;
  observer=new IntersectionObserver((entries,instance)=>{
   if(instance!==observer)return;
   for(const entry of entries){
    const el=entry.target;
    clearTimeout(timers.get(el));timers.delete(el);
    if(entry.isIntersecting&&entry.intersectionRatio>=.32&&!overlay){
     const t=setTimeout(()=>{
      timers.delete(el);
      if(el.isConnected&&!overlay&&owner===scope&&document.visibilityState!=='hidden'){
       mark(el.dataset.timeline);instance.unobserve(el);
      }
     },1400);
     timers.set(el,t);
    }
   }
  },{threshold:[0,.32],rootMargin:'-78px 0px 0px'});
  cards.forEach(el=>observer.observe(el));
 }
 async function action(id,el){
  if(id.startsWith('activity:')){
   const [,page,key]=id.split(':');
   if(el)el.disabled=true;
   try{await store()?.loadActivity(page,key)}
   catch{toast('Could not load more activity. Please try again.')}
   finally{if(el)el.disabled=false}
   return;
  }
  return refresh(current,false,id==='more');
 }
 document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden'){
   hiddenAt??=Date.now();cleanup();return;
  }
  if(document.visibilityState!=='visible')return;
  const elapsed=hiddenAt===null?0:Date.now()-hiddenAt;hiddenAt=null;
  if(!active(current))return;
  drawn();
  if(elapsed>=FeedRank.awayMs)void refresh(current,true);
 });
 return {list,controls,bar,more,activity,bookmarks,refresh,action,drawn,anchor,mark,published,reset,resetDemo};
})();
