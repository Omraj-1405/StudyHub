'use strict';
const Activity=(()=>{
 const tabs=['Likes','Comments','Saved','My Posts'];
 const types={feed:['Post','feed'],discuss:['Discussion','discuss'],vault:['Study material','vault'],rides:['Ride','rides'],marketplace:['Listing','marketplace'],older:['Bookmark','bookmark']};
 const {pageSize,snippet,safe}=ActivityStore;
 const visible=()=>current==='profile'&&location.hash==='#profile/activity';
 const remote=()=>live()?CampusStore.state()?.activity:null;
 const command=(op,label,style='secondary',title='')=>btn('activity',op,label,style,title);
 let session;
 const newPage=()=>({count:pageSize,rows:new Map(),cursor:null,more:false,storeMore:true,loaded:false});
 function route(){
  // Never retain another account's history across sign-out or a switch.
  session=visible()?{user:data.active,store:remote(),tab:0,groups:tabs.map(newPage),old:[],busy:false}:null;
 }
 function state(){
  if(!session||session.user!==data.active||session.store!==remote())route();
  return session;
 }
 const currentSession=s=>visible()&&s===session&&s.user===data.active&&s.store===remote();
 function settings(){
  const link=(iconName,title,hint,action,id)=>btn(action,id,`<span class="account-glyph">${icon(iconName,20)}</span><span><strong>${esc(title)}</strong><small>${esc(hint)}</small></span>${icon('next',17)}`,'account-link',title);
  return `<section class="panel block stack account-settings">${heading('Account settings')}
   ${link('clock','Your Activity','Likes, comments, saved items and posts','activity','open')}
   ${link('shield','Security & Password','Change your password or recover access','cloud','security')}</section>`;
 }
 function bookmark(u,id,action,on){
  u.savedInfo??={};
  if(on)u.savedInfo[id]={time:CampusTime.now(),source:action==='saveNote'?'vault':action==='saveThread'?'discuss':'feed'};
  else delete u.savedInfo[id];
 }
 function liked(id,on){
  if(live())return;
  const u=me();u.likedAt??={};
  if(on)u.likedAt[id]=CampusTime.now();else delete u.likedAt[id];
 }
 function invalidate(changes){
  if(!session||!visible())return;
  const s=state();
  for(const {kind,id,value} of changes){
   const tab=kind==='reactions'?0:['replies','comments'].includes(kind)?1:['posts','threads'].includes(kind)?3:-1;
   if(tab<0)continue;
   const p=s.groups[tab];
   p.rows.delete(id);
   s.old=s.old.filter(r=>r.tab!==tabs[tab]||r.item!==id);
   if(value&&tab===0){
    const x=JSON.parse(value);
    if(x.like||x.vote===1)p.rows.set(id,{item:id,root:x.thread||id,source:x.vote?'discuss':'feed',time:CampusTime.now(),tab:tabs[tab]});
   }
  }
 }
 // Also include already loaded older records. Never infer a like date from a post date.
 function local(tab){
  const u=me(),list=[];
  if(tab==='Saved')return u.saved.slice().reverse().map(id=>{
   const meta=u.savedInfo?.[id];
   const source=meta?.source||(find(data.notes,id)?'vault':thread(id)?'discuss':post(id)?'feed':'older');
   return {item:id,root:id,source,time:meta?.time||0,tab};
  });
  for(const source of ['feed','discuss']){
   const feed=source==='feed';
   for(const x of feed?data.posts.filter(Campus.allowed):data.threads){
    const replies=feed?x.replies:x.comments;
    const push=(o,time,excerpt)=>list.push({item:o.id,root:x.id,time,tab,source,snippet:snippet(excerpt)});
    if(tab==='Likes'){
     for(const o of feed?[x]:[x,...replies])if(feed?o.hearts.includes(u.id):o.votes[u.id]===1)push(o,u.likedAt?.[o.id]||0);
    }else if(tab==='Comments'){
     for(const o of replies)if(o.author===u.id)push(o,o.time,o.body);
    }else if(tab==='My Posts'&&x.author===u.id)push(x,x.time,x.title||x.body||x.link);
   }
  }
  return list;
 }
 function ownExtras(){
  const rides=Campus.ridesList(),joins=Campus.joins().filter(j=>mine(j.student));
  const records=[];
  for(const x of rides){
   const request=joins.find(j=>j.ride===x.key);
   if(!mine(x.host)&&!request)continue;
   records.push({source:'rides',item:x.key,root:x.key,snippet:snippet(x.destination),time:x.departure,status:request?.state||x.status,request:request?.key});
  }
  if(!live())for(const x of data.marketItems||[])if(mine(x.sellerUid))
   records.push({source:'marketplace',item:x.key,root:x.key,snippet:snippet(x.title),time:x.createdAt,status:x.status});
  return records;
 }
 function rows(s){
  const tab=tabs[s.tab],p=s.groups[s.tab],list=new Map();
  for(const r of [...s.old.filter(r=>r.tab===tab),...local(tab),...p.rows.values(),...(s.tab===3?ownExtras():[])]){
   if(!safe(r.item)||!safe(r.root)||!Object.hasOwn(types,r.source))continue;
   const key=r.source+'~'+r.item;
   if(!list.has(key)||r.time)list.set(key,{...r,key,tab});
  }
  return [...list.values()].sort((a,b)=>b.time-a.time);
 }
 async function load(more=false,legacy=false){
  if(!visible())return;
  const s=state(),i=s.tab,p=s.groups[i],tab=tabs[i];
  if(p.busy)return;
  if(!s.store||i===2||(!more&&!legacy&&p.loaded)||more&&rows(s).length>p.count){
   if(more)p.count+=pageSize;
   if(more)draw();
   return;
  }
  p.busy=true;p.error='';draw();
  try{
   if(legacy){
    const wall=!!s.wall;
    const page=await s.store.earlier(wall,s.earlierCursor);
    if(!currentSession(s))return;
    s.old.push(...page.rows);s.earlierCursor=page.more?page.cursor:null;
    if(!page.more){if(wall)s.complete=true;else s.wall=true}
    if(!page.rows.length)toast(s.complete?'All earlier activity checked.':'No matching activity in this batch.');
   }else{
    const [part,items]=await Promise.all([
     !p.loaded||p.more?s.store.read(tab,p.cursor):null,
     i===3&&p.storeMore?s.store.listings(p.marketCursor):null
    ]);
    if(!currentSession(s))return;
    if(part){
     for(const row of part.rows)p.rows.set(row.item,row);
     p.more=part.more;p.cursor=part.cursor;
    }
    if(items){
     for(const row of items.rows)p.rows.set('sale:'+row.item,row);
     p.storeMore=items.more;p.marketCursor=items.cursor;
    }
    p.loaded=true;
   }
   if(more||legacy)p.count+=pageSize;
  }catch{p.error=legacy?'earlier':more?'more':'retry'}
  finally{p.busy=false;if(currentSession(s)&&s.tab===i)draw()}
 }
 const lookup=(s,key)=>rows(s).find(x=>x.key===key);
 function card(row){
  const {source,item,root,key,time,tab}=row;
  const [name,glyph]=types[source],doc=source==='feed'?post(root):source==='discuss'?thread(root):source==='vault'?find(data.notes,root):null;
  const person=who(doc?.author||root.slice(0,root.lastIndexOf('_')))?.name;
  const context=snippet(doc?.title||doc?.body||doc?.link);
  const title=row.snippet||context||(source==='vault'?'Saved study material':person?name+' by '+person:'Open '+name.toLowerCase());
  let note=doc?.type||name,extra='';
  if(tab==='Comments')note=context||name+(person?' by '+person:'');
  if(tab==='Likes'&&item!==root)note='Upvoted reply';
  if(source==='rides')note=(row.request?'Ride request':'Your ride')+' · '+row.status;
  if(source==='marketplace')note='Buy & Sell · '+row.status;
  if(tab==='Saved')extra=command('remove:'+key,'Unsave','text-btn');
  else if(tab==='Likes')extra=command('remove:'+key,source==='feed'?'Unlike':'Remove vote','text-btn');
  else if(tab==='Comments'||source==='feed'||source==='discuss')extra=command('confirm:'+key,'Delete','text-btn activity-delete');
  else if(source==='rides'&&row.request)extra=btn('campus','dropRide:'+row.request,row.status==='Accepted'?'Leave':'Cancel request','text-btn');
  else if(source==='rides'&&row.status!=='Completed')extra=btn('campus','rideStatus:'+item+':Completed','Complete','text-btn');
  else extra=command('view:'+key,'Manage','text-btn');
  const date=time&&Number.isFinite(new Date(time).getTime())?`<time datetime="${esc(new Date(time).toISOString())}">${source==='rides'?'Departs ':''}${esc(new Date(time).toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}))}</time>`:'Earlier';
  const info=`<span class="account-glyph">${icon(glyph,19)}</span><span class="activity-info"><small>${esc(note)}</small><strong>${esc(title)}</strong><small>${date}</small></span>`;
  return `<article class="activity-row">${command('view:'+key,info,'activity-view')}${extra}</article>`;
 }
 function page(){
  const s=state(),p=s.groups[s.tab],list=rows(s);
  const more=list.length>p.count||p.more||s.tab===3&&p.loaded&&p.storeMore;
  const empty=['Like a post or upvote a discussion.','Replies you write will appear here.','Bookmark posts, discussions, notes or PYQs.','Share a post, start a thread, plan a ride or list an item.'];
  const options=tabs.map((t,i)=>btn('activity','tab:'+i,t,i===s.tab?'selected':'','','aria-pressed="'+(i===s.tab)+'"')).join('');
  return `<div class="narrow stack activity-page">
   <div class="between">${btn('nav','profile',icon('prev',16)+'Profile &amp; Socials','text-btn')}${tag(live()?'Only you':'Local demo','slate')}</div>
   <section class="panel block stack activity-panel">
    <div class="between"><div><div class="eyebrow">StudyHub</div><h2>Your Activity</h2></div>${icon('clock',25)}</div>
    <div class="tabs activity-tabs" role="group" aria-label="Filter your activity">${options}</div>
    <div class="activity-feed">${list.slice(0,p.count).map(card).join('')||(!p.busy&&!p.error?blank('Nothing here yet',empty[s.tab]):'')}</div>
    ${p.error?`<div role="status">Couldn’t load activity. ${command(p.error,'Try again')}</div>`:p.busy?'<small role="status">Loading activity…</small>':more?command('more','Load more'):""}
   </section>
   ${live()&&s.tab!==2&&!s.complete&&!p.busy&&!p.error?`<div class="activity-history"><small>Looking for something from before activity tracking?</small>${command('earlier',s.wall?'Check earlier posts':'Check earlier activity','text-btn')}</div>`:''}
   </div>`;
 }
 function confirm(key){
  const row=lookup(state(),key);
  if(!row)return ['Activity unavailable',command('cancel','Close')];
  const reply=row.tab==='Comments';
  const name=reply?'comment':row.source==='feed'?'post':'discussion';
  return ['Delete this '+name+'?',`<div class="stack"><p>${reply?'This removes your text. Other students’ replies will remain.':'This removes the original from StudyHub and your activity.'} This cannot be undone.</p>
   <div class="form-end">${command('cancel','Cancel')}${command('remove:'+key,'Delete '+name,'danger')}</div></div>`];
 }
 async function resolve(s,row){
  if(row.source==='vault')return find(data.notes,row.root);
  const get=()=>row.source==='feed'?post(row.root):thread(row.root);
  if(!get()&&s.store)await CampusStore.state().timeline.direct(row.source,row.root);
  if(!currentSession(s))return;
  return get();
 }
 async function view(s,row){
  const {root,item,source}=row;
  if(source==='rides'){
   ui.rideFilter='My rides';nav('rides',root);
   return;
  }
  if(source==='marketplace'){
   Object.assign(ui,{marketTab:'My Listings',marketCategory:'All',marketThread:'',marketQuery:row.snippet,marketCount:12});
   return nav('marketplace');
  }
  if(source==='older'){
   if(await resolve(s,{...row,source:'feed'}))return openModal('post',root);
   if(!currentSession(s))return;
  }
  const doc=await resolve(s,row);
  if(!currentSession(s))return;
  if(!doc)return toast('This item was removed or is no longer visible to you.');
  if(source==='vault')return openModal('resource',root);
  if(item!==root){
   const replies=source==='feed'?doc.replies:doc.comments;
   if(s.store&&!find(replies,item))await CampusStore.state().timeline.focus(source,root,item);
   if(!currentSession(s))return;
   collapsed.clear();
  }
  openModal(source==='feed'?'post':'thread',root);
  if(item!==root){
   const reply=$$('[data-response]',modal).find(x=>x.dataset.response===item);
   if(reply){reply.classList.add('activity-focus');reply.scrollIntoView?.({block:'center'})}
   else toast('Opened the original. Load more replies to find this comment.');
  }
 }
 async function remove(s,row){
  const {item,root,source,tab}=row;
  if(overlay?.kind==='activityDelete')closeModal();
  if(tab==='Saved'){
   if(!me().saved.includes(root))return;
   return handle(source==='vault'?'saveNote':source==='discuss'?'saveThread':'savePost',root);
  }
  if(tab==='My Posts'){
   const target=await resolve(s,row);
   if(!currentSession(s))return;
   if(!target||!mine(target.author))return toast('Your post is no longer available.');
   if(source==='feed')return handle('deletePost',item);
   data.threads=data.threads.filter(t=>t.id!==item);
   me().saved=me().saved.filter(k=>k!==item);delete me().savedInfo?.[item];
   return commit('Discussion deleted.');
  }
  if(s.store)await s.store.remove(row);
  else{
   const target=source==='feed'?post(root):thread(root);
   if(!target)return toast('This item is unavailable.');
   if(tab==='Comments'){
    const key=source==='feed'?'replies':'comments';
    target[key]=target[key].filter(x=>x.id!==item||!mine(x.author));
    if(key==='comments')for(const child of target.comments)if(child.parent===item)child.parent='';
   }else{
    if(source==='feed')target.hearts=target.hearts.filter(x=>!mine(x));
    else{
     const obj=item===root?target:find(target.comments,item);
     if(obj?.votes[data.active]===1)delete obj.votes[data.active];
    }
    liked(item,false);
   }
   if(!save())return;
  }
  if(!currentSession(s))return;
  s.groups[tabs.indexOf(tab)].rows.delete(item);
  s.old=s.old.filter(r=>r.tab!==tab||r.item!==item);
  draw();toast(tab==='Comments'?'Comment deleted.':'Reaction removed.');
 }
 async function action(id,el){
  if(id==='open')return nav('profile','activity');
  if(!visible())return;
  const s=state(),[op,key]=id.split(':');
  if(op==='cancel')return closeModal();
  if(op==='tab'&&tabs[+key]){s.tab=+key;draw();return load()}
  if(['more','retry','earlier'].includes(op))return load(op==='more',op==='earlier');
  const row=lookup(s,key);
  if(!row||s.busy)return;
  if(op==='confirm')return openModal('activityDelete',key);
  s.busy=true;if(el)el.disabled=true;
  try{
   if(op==='view')await view(s,row);
   if(op==='remove')await remove(s,row);
  }catch{if(currentSession(s))toast('Could not finish. Check your connection and try again.')}
  finally{s.busy=false;if(el)el.disabled=false}
 }
 return {route,visible,settings,bookmark,liked,invalidate,load,page,action,confirm};
})();
