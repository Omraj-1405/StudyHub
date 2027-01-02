'use strict';
const Marketplace=(()=>{
 const categories=['Engineering Drafters','Lab Equipment','Scientific Calculators (Casio)','Textbooks/Notes','Cycle/Bikes','Electronics','Others'];
 const short=['Drafters','Lab equipment','Calculators','Books & notes','Cycle/Bikes','Electronics','Others'];
 const symbols=['drafter','labs','calc','vault','cycle','plug','marketplace'];
 const conditions=['Like New','Good','Fair'],sorts=['Newest first','Price · Low to High','Price · High to Low'];
 const creator=()=>live()&&me()?.isCreator===true;
 const choices=()=>['Browse','My Listings','Messages',...(creator()?['Review']:[])];
 const price=n=>'₹'+Number(n).toLocaleString('en-IN');
 const date=t=>timeLabel(t);
 const button=(k,label,cls='secondary',extra='')=>btn('market',k,label,cls,'',extra);
 const name=id=>who(id)?.name||'Former student';
 const validImage=url=>typeof url==='string'&&url.length<=120000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(url);
 const strip=s=>s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
 let busy=false,owner='',drafts=new Map();
 const canSee=x=>x.status==='Available'||mine(x.sellerUid)||creator();
 function demo(){
  if(!Array.isArray(data.marketItems)){
   const examples=[
    ['riya',2,'Casio fx-991ES Plus',720,0,'Second edition with the sliding case. All keys and the solar panel work.'],
    ['priya',0,'Mini drafter with case',350,1,'Two 30 cm scales, clamp and a carry sleeve. Used for one drawing course.'],
    ['kabir',3,'Data Structures in C',240,2,'A few pencil notes in the first two chapters. All pages intact.']
   ];
   data.marketItems=examples.filter(([seller])=>who(seller)).map(([sellerUid,c,title,price,cond,description],i)=>({
    key:'sample'+i,sellerUid,title,price,description,category:categories[c],condition:conditions[cond],status:'Available',
    image:'',phone:'',branch:who(sellerUid).branch,year:who(sellerUid).year,createdAt:Date.now()-(i+1)*3600000
   }));
  }
  data.marketChats??=[];
  const chats=data.marketChats.filter(c=>mine(c.buyerUid)||mine(c.sellerUid));
  const selected=chats.find(c=>c.key===ui.marketThread),[item,buyer]=ui.marketThread.split('~');
  const listing=item.startsWith('ride-')?Campus.ridesList().filter(r=>'ride-'+r.key===item).map(MarketDB.rideListing)[0]:data.marketItems.find(x=>x.key===item&&canSee(x)&&(mine(x.sellerUid)||mine(buyer)));
  return {items:data.marketItems.filter(canSee),chats,listing,history:selected?.messages||[]};
 }
 const state=()=>live()?MarketDB.state()||{items:[],chats:[],history:[],pending:true}:demo();
 const byKey=key=>state().items.find(x=>x.key===key&&canSee(x));
 function sync(){
  const active=(live()?'campus:':'demo:')+data.active;
  if(owner!==active){owner=active;drafts.clear();busy=false}
  if(current!=='marketplace'){MarketDB.stop();return}
  if(!choices().includes(ui.marketTab))ui.marketTab='Browse';
  if(ui.marketTab!=='Messages'||!/^[\w-]{1,150}~[\w-]{1,150}$/.test(ui.marketThread))ui.marketThread='';
  MarketDB.start(ui.marketTab,ui.marketThread,ui.marketLimit);
 }
 function selectTab(tab,thread=''){
  if(!choices().includes(tab))return;
  Object.assign(ui,{marketTab:tab,marketThread:thread,marketCategory:'All',marketQuery:'',marketCount:12,marketLimit:40});
  draw();rememberView();window.scrollTo(0,0);
 }
 function categoryButtons(){
  return ['All',...categories].map((c,i)=>{
   const active=c===ui.marketCategory;
   return button('filter:'+i,(i?icon(symbols[i-1],16):'')+esc(i?short[i-1]:'All'),active?'selected':'',`aria-pressed="${active}"`);
  }).join('');
 }
 function page(){
  const chats=ui.marketTab==='Messages';
  return `<section class="stack market-page">
   <div class="panel market-banner"><div><div class="eyebrow">${icon('lost',14)} JUET Guna ${live()?'':' · Local demo'}</div>
   <h2>Buy &amp; Sell</h2><p>${live()?'Find a deal on campus or give your study gear a second life.':'Sample listings and messages stay on this device.'}</p></div>
   <div class="market-art" aria-hidden="true">${icon('drafter',64)}${icon('calc',78)}${icon('vault',61)}</div></div>
   <div class="tabs market-tabs">${choices().map(t=>button('tab:'+t,t,ui.marketTab===t?'selected':'',`aria-pressed="${ui.marketTab===t}"`)).join('')}</div>
   ${chats?conversation():`<div class="stack market-tools">
    <div class="row wrap">${searchBox('marketQuery','Search items, categories or sellers')}
    <select name="marketSort" aria-label="Sort listings">${opts(sorts,ui.marketSort)}</select></div>
    <div class="market-chips" aria-label="Item categories">${categoryButtons()}</div>
   </div>
   <div id="results">${results()}</div>
   ${button('new',icon('plus',19)+'List an Item to Sell','primary market-fab')}`}
  </section>`;
 }
 const retry=()=>`<div class="empty"><strong>Marketplace couldn’t connect.</strong>Check your connection and access.${button('retry','Retry')}</div>`;
 function results(){
  const s=state();
  if(s.problem)return retry();
  if(s.pending)return blank('Loading listings…');
  const tab=ui.marketTab,category=ui.marketCategory,query=strip(ui.marketQuery);
  const list=s.items.filter(x=>canSee(x)&&(tab==='My Listings'?mine(x.sellerUid):tab==='Review'?creator()&&x.status==='Flagged':x.status==='Available'))
   .filter(x=>(category==='All'||category===x.category)&&(!query||strip([x.title,x.description,x.category,x.condition,name(x.sellerUid),x.branch,x.price].join(' ')).includes(query)))
   .sort((a,b)=>(ui.marketSort===sorts[1]?a.price-b.price:ui.marketSort===sorts[2]?b.price-a.price:0)||b.createdAt-a.createdAt);
  const filtering=ui.marketQuery.trim()||category!=='All';
  if(!list.length){
   if(filtering)return `<div class="empty"><strong>No matching items</strong>${button('clear','Clear filters')}</div>`;
   if(tab==='Review')return blank('No flagged listings','Items you flag will appear here for review.');
   return blank(tab==='My Listings'?'You haven’t listed anything yet':'No items for sale yet','Use “List an Item to Sell” to add your first listing.');
  }
  return `<div class="between market-count"><small>${list.length} ${list.length===1?'item':'items'}${tab==='Review'?' hidden from buyers':''}</small>${filtering?button('clear','Clear filters','text-btn'):''}</div>
    <div class="market-grid">${list.slice(0,ui.marketCount).map(card).join('')}</div>
    ${list.length>ui.marketCount?button('more','Show more items','secondary market-more'):''}`;
 }
 function card(x){
  const seller=who(x.sellerUid),own=mine(x.sellerUid),open=x.status==='Available',flagged=x.status==='Flagged';
  const idx=categories.indexOf(x.category),subtitle=esc(x.branch)+' · Year '+esc(x.year),id=x.key;
  const art=validImage(x.image)?`<img loading="lazy" src="${esc(x.image)}" alt="${esc(x.title)}">`:
   `<span class="market-fallback" aria-hidden="true">${icon(symbols[idx]||'marketplace',75)}</span>`;
  const control=(action,title,ico,style='secondary')=>button(action+':'+id,icon(ico,16)+title,style);
  const sellerTools=own&&!flagged?control('edit','Edit','edit')+(open?control('sold','Mark Sold','check'):control('relist','Relist','repost')):'';
  const admin=creator()?(flagged?control('restore','Restore','check','text-btn'):open?control('flag','Flag','flag','text-btn'):''):'';
  return `<article class="panel market-card">
   <div class="market-cover cover-${idx}">${art}<div>${tag(x.condition,'slate')}${open?'':tag(x.status,flagged?'rose':'green')}</div></div>
   <div class="market-details stack">
    <div class="between wrap"><small>${esc(x.category)}</small><time>${date(x.createdAt)}</time></div>
    <div class="between start wrap"><h3>${esc(x.title)}</h3><strong>${price(x.price)}</strong></div>
    <p class="muted">${SharedLinks.richText(x.description,nl)}</p>
    <div class="market-seller">${seller?author(seller,subtitle,33):`<small>Former student · ${subtitle}</small>`}</div>
    ${flagged?'<small>Hidden while the Creator reviews this listing.</small>':''}
    <div class="row wrap market-buttons">${!own&&open?control('contact','Contact Seller','comment','primary'):''}${sellerTools}${admin}
     ${own||creator()?control('delete','Delete','trash','text-btn market-delete'):''}</div>
   </div></article>`;
 }
 const other=c=>mine(c.sellerUid)?c.buyerUid:c.sellerUid;
 function inbox(){
  const s=state();
  if(s.problem)return retry();
  if(s.pending)return blank('Loading messages…');
  const threads=s.chats.filter(c=>CampusTime.valid(c.createdAt,CampusTime.day)).sort((a,b)=>b.createdAt-a.createdAt);
  return threads.map(c=>button('thread:'+c.key,`<span class="between"><strong>${esc(name(other(c)))}</strong><small>${timeLabel(c.createdAt)}</small></span>
   <b>${esc(c.title)}</b><span class="muted">${c.key.startsWith('ride-')?'Auto travel':'Buy &amp; Sell'} · Open chat</span>`,c.key===ui.marketThread?'selected':'')).join('')||
   `<small>${ui.marketThread?'Your first message will start a conversation.':'Use Contact Seller on an available item to start a conversation.'}</small>`;
 }
 function chatState(){
  const s=state(),chat=s.chats.find(c=>c.key===ui.marketThread),item=s.listing;
  const [key,buyer]=ui.marketThread.split('~');
  const ready=!Messages.blocked(mine(buyer)?item?.sellerUid:buyer)&&!s.problem&&!s.pending&&!s.checking&&item?.key===key&&item.status==='Available'&&(!chat||chat.sellerUid===item.sellerUid)&&
    ((mine(buyer)&&!mine(item.sellerUid))||(chat&&mine(item.sellerUid)&&buyer===chat.buyerUid));
  return {s,ready,item,chat,buyer};
 }
 function chatHeader(){
  const {s,item,chat,ready}=chatState();
  if(s.problem)return retry();
  if(s.pending||s.checking)return '<small>Checking availability…</small>';
  if(item&&Messages.blocked(mine(item.sellerUid)?chat?.buyerUid:item.sellerUid))return '<small>Messaging is unavailable for this account.</small>';
  if(!ready)return `<h3>${esc(chat?.title||'Listing unavailable')}</h3><small>This listing is no longer active. Messages are read-only.</small>`;
  const peer=name(chat?other(chat):item.sellerUid);
  const call=!mine(item.sellerUid)&&/^[6-9]\d{9}$/.test(item.phone)?`<a class="secondary" href="tel:+91${item.phone}">${icon('phone',17)}Call +91 ${item.phone}</a>`:'';
  return `<div class="between wrap"><div class="stack tight"><h3>${esc(item.title)} · ${item.ride?'Auto travel':price(item.price)}</h3>
    <small>${item.ride?(mine(item.sellerUid)?'Rider':'Host'):(mine(item.sellerUid)?'Buyer':'Seller')} · ${esc(peer)}</small></div>${call}</div>`;
 }
 function historyView(){
  const {more}=state(),history=state().history.filter(m=>CampusTime.valid(m.createdAt,CampusTime.day));
  return (more?button('older','Load earlier messages','text-btn'):'')+
    (history.length?history.map(m=>`<div class="market-bubble ${mine(m.senderUid)?'out':''}"><p>${SharedLinks.richText(m.body,nl)}</p>
      <small>${mine(m.senderUid)?'You':esc(name(m.senderUid))} · ${date(m.createdAt)} · ${new Date(m.createdAt).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}</small></div>`).join(''):'<small>Only you and the other participant can open this chat in StudyHub. Meet in a public place.</small>');
 }
 function conversation(){
  const thread=ui.marketThread;
  const send=thread?`<form class="row" data-form="market" data-id="${esc('message:'+thread)}" id="market-send" ${chatState().ready?'':'hidden'}>
   <input required maxlength="700" name="message" autocomplete="off" aria-label="Message" placeholder="Write a message…" value="${esc(drafts.get(thread)||'')}">
   <button type="submit" class="primary">${icon('arrow',16)}Send</button></form>`:'';
  return `<div class="market-chat ${thread?'chat-open':''}">
   <section class="panel block stack market-inbox">${heading('Messages',icon('comment'))}<div id="market-inbox">${inbox()}</div></section>
   ${thread?`<section class="panel block stack market-room">
     <div class="between">${button('tab:Messages',icon('prev',15)+'Inbox','text-btn')}<small>${live()?'Private · messages expire after 24 hours':'Local demo chat'}</small></div>
     <div id="market-peer">${chatHeader()}</div><div id="market-log" role="log" aria-label="Conversation">${historyView()}</div>${send}</section>`:
    '<div class="panel block empty market-intro">'+icon('comment',32)+'<strong>Campus messages</strong>Choose a conversation to read and reply.</div>'}
   </div>`;
 }
 function receive(){
  if(current!=='marketplace')return;
  if(ui.marketTab!=='Messages'){
   const list=$('#results');if(list)list.innerHTML=results();
   return;
  }
  refreshExpiry();const list=$('#market-inbox');if(list)list.innerHTML=inbox();
  const log=$('#market-log'),send=$('#market-send'),peer=$('#market-peer');
  if(!log||!send||!peer)return;
  peer.innerHTML=chatHeader();send.hidden=!chatState().ready;
  const newLog=historyView();
  if(log.innerHTML!==newLog){
   const down=log.scrollHeight-log.scrollTop-log.clientHeight<70;
   log.innerHTML=newLog;
   if(down)log.scrollTop=log.scrollHeight;
  }
 }
 function drawn(){
  if(current==='marketplace'&&ui.marketThread){
   const log=$('#market-log');if(log)log.scrollTop=log.scrollHeight;
  }
 }
 function draft(el){
  if(el.form?.id==='market-send')drafts.set(ui.marketThread,el.value);
 }
 function demoMessage(x,buyerUid,body){
  const key=x.key+'~'+buyerUid;
  let chat=data.marketChats.find(c=>c.key===key);
  if(!chat){
   if(!mine(buyerUid))throw Error('Only buyers can start a chat.');
   chat={key,itemId:x.key,sellerUid:x.sellerUid,buyerUid,messages:[]};data.marketChats.push(chat);
  }
  const createdAt=CampusTime.now(),senderUid=data.active;
  Object.assign(chat,{senderUid,title:x.title,createdAt,lastText:''});
  chat.messages.push({senderUid,body,createdAt});
 }
 function photoField(image){
  return `<div class="photo-field stack tight">
   <div class="row wrap"><label class="file-btn">${icon('image',17)}Upload Image<input type="file" accept="image/*" aria-label="Upload item photo" data-photo></label><small>Optional · compressed to 120 KB or less</small></div>
   <input type="hidden" name="upload" value="${esc(image)}"><div class="preview" ${image?'':'hidden'}>
   <img alt="Item preview" ${image?`src="${esc(image)}"`:''}>${ib('clearImage','','close','Remove image')}</div></div>`;
 }
 // The whole ASCII data URL, including base64 overhead, fits inside the limit.
 function thumbnail(canvas){
  let c=canvas;
  for(let step=0;step<5;step++){
   for(const q of [0.81,0.67,0.53]){
    const value=c.toDataURL('image/jpeg',q);
    if(validImage(value))return value;
   }
   const next=document.createElement('canvas');
   next.width=Math.max(1,Math.floor(c.width*.72));next.height=Math.max(1,Math.floor(c.height*.72));
   next.getContext('2d').drawImage(c,0,0,next.width,next.height);c=next;
  }
  throw Error('The image could not be compressed.');
 }
 function dialog(id){
  const [op,key]=id.split(':'),x=key?byKey(key):null;
  if(key&&!x)return ['Listing unavailable',blank('This listing has changed. Close this window and try again.')];
  if(op==='delete'||op==='flag'){
   const remove=op==='delete',label=remove?'Delete listing':'Flag for review';
   return [label,`<form data-form="market" data-id="${esc(id)}" class="stack"><h3>${esc(x.title)}</h3>
    <p>${remove?'This permanently removes the listing and photo. Existing conversations become read-only.':'Hide this listing from buyers and remove the shared phone number. You can restore or delete it from Review.'}</p>
    <div class="form-end">${btn('close','','Cancel','secondary')}<button class="${remove?'danger':'primary'}" type="submit">${label}</button></div></form>`];
  }
  const share=live()&&(!x||x.status==='Available')?`<label class="market-phone"><input type="checkbox" name="phone" value="show" ${x?.phone?'checked':''}>Also show my linked phone number to campus members</label>`:'';
  return [x?'Edit listing':'List an Item to Sell',form('market',
   field('Item title','title',x?.title,'required maxlength="90" placeholder="e.g. Casio fx-991CW"')+
   select('Category','category',categories,x?.category)+
   `<div class="two form-grid">${field('Price (₹)','price',x?.price??'','type="number" required min="0" max="9999999" step="1" inputmode="numeric" placeholder="0 for free"')}${select('Condition','condition',conditions,x?.condition||'Good')}</div>`+
   area('Description','description',x?.description,'required maxlength="700" rows="3" placeholder="Include any defects, accessories and pickup details."')+
   photoField(x?.image||'')+`<div class="stack tight"><small>${live()?'Members will see your name, branch and year. Buyers can message you privately. Leave your phone number out of the description to keep it private.':'This is a local demo. Sign in to sell to campus members and optionally share your phone number.'}</small>${share}</div>`,
   x?'Save changes':'Publish listing',id)];
 }
 function allowed(op,x){
  if(!x)return false;
  const own=mine(x.sellerUid);
  return (op==='delete'&&(own||creator()))||(op==='flag'&&creator()&&x.status==='Available')||
   (op==='restore'&&creator()&&x.status==='Flagged')||(own&&(
    op==='sold'&&x.status==='Available'||op==='relist'&&x.status==='Sold'||op==='edit'&&x.status!=='Flagged'));
 }
 const unavailable=()=>toast('This listing is unavailable or you don’t have permission to change it.');
 function action(id,el){
  const [op,key]=id.split(':');
  if(op==='auto'){
   Object.assign(ui,{marketTab:'Messages',marketThread:key?'ride-'+key+'~'+data.active:'',marketLimit:40});
   return nav('marketplace');
  }
  if(op==='retry'){MarketDB.stop();return draw()}
  if(op==='tab')return selectTab(key);
  if(op==='filter'||op==='clear'){
   ui.marketCategory=categories[Number(key)-1]||'All';
   if(op==='clear')ui.marketQuery='';
   ui.marketCount=12;draw();rememberView();return;
  }
  if(op==='more'){ui.marketCount+=12;return receive()}
  if(op==='older'){ui.marketLimit+=40;return draw()}
  if(op==='thread'&&state().chats.some(x=>x.key===key))return selectTab('Messages',key);
  if(op==='new')return openModal('market','new');
  const x=byKey(key);
  if(op==='contact'&&x?.status==='Available'&&!mine(x.sellerUid))return selectTab('Messages',key+'~'+data.active);
  if(!allowed(op,x))return unavailable();
  if(['edit','flag','delete'].includes(op))return openModal('market',id);
  return saveChange(op,key,{},el);
 }
 function submit(el,f){
  const [op,key]=el.dataset.id.split(':');
  return saveChange(op,key,f,el);
 }
 async function saveChange(op,key,f,el){
  if(busy)return;
  const startOwner=owner,where=overlay,button=el?.querySelector?.('[type=submit]')||el;
  const x=key&&op!=='message'?byKey(key):null;
  if(op!=='new'&&op!=='message'&&!allowed(op,x))return unavailable();
  const writing=op==='new'||op==='edit';
  let fields;
  if(writing){
   if(!f.title||f.title.length>90||!f.description||f.description.length>700||!categories.includes(f.category)||!conditions.includes(f.condition))return toast('Check the item details.');
   if(!/^\d{1,7}$/.test(f.price))return toast('Enter a whole rupee amount from ₹0 to ₹99,99,999.');
   if(f.upload&&!validImage(f.upload))return toast('Choose a smaller item photo.');
   fields={title:f.title,description:f.description,category:f.category,condition:f.condition,price:Number(f.price),image:f.upload||'',branch:me().branch,year:Number(me().year)};
  }
  const remote=live();
  try{
   busy=true;if(button)button.disabled=true;
   if(op==='message'){
    const {item,buyer,ready}=chatState();
    if(!ready||key!==ui.marketThread||!f.message||f.message.length>700)return unavailable();
    if(remote)await MarketDB.message(item,buyer,f.message);else demoMessage(item,buyer,f.message);
   }else if(writing){
    if(remote)await MarketDB.save(key,fields,f.phone==='show');
    else if(x)Object.assign(x,fields);
    else data.marketItems.unshift({...fields,key:uid(),sellerUid:data.active,createdAt:Date.now(),phone:'',status:'Available'});
   }else if(remote)await MarketDB.manage(key,op);
   else if(op==='delete')data.marketItems=data.marketItems.filter(y=>y.key!==key);
   else Object.assign(x,{status:op==='sold'?'Sold':'Available',phone:''});
   if(!remote&&!save())return;
   if(startOwner!==owner||current!=='marketplace')return;
   if(op==='message'){
    if((drafts.get(key)||'').trim()===f.message)drafts.delete(key);
    if(ui.marketThread===key){
     const field=$('#market-send input');if(field&&field.value.trim()===f.message)field.value='';
     receive();drawn();
    }
    return;
   }
   if(where&&overlay===where)closeModal();
   if(op==='new'&&!overlay)selectTab('My Listings');else receive();
   toast(({new:'Listing published',edit:'Changes saved',delete:'Listing deleted',sold:'Marked as sold',flag:'Hidden for review',restore:'Listing restored',relist:'Item relisted'})[op]);
  }catch(err){
   if(owner===startOwner)toast(err.code==='permission-denied'?'Access denied. Check the listing and try again.':'Could not save. Check your connection and try again.');
  }finally{if(owner===startOwner)busy=false;if(button)button.disabled=false}
 }
 function change(el){
  if(el.name!=='marketSort')return false;
  ui.marketSort=el.value;ui.marketCount=12;receive();rememberView();return true;
 }
 return {page,sync,drawn,action,submit,dialog,results,receive,change,draft,thumbnail};
})();
