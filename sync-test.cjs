'use strict';
// Run with Node.js. Two isolated clients share an in-memory database.
// No credentials, browser accounts, external packages or live network are used.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const store={community:{},private:{}};
const watchers=new Set();
const documents=new Map(),fireWatch=new Set(),pages=[],streams=[];
const numberFor=id=>id==='alice'?'6000000000':'7000000000';
documents.set('users/alice',{isCreator:true});
const snapshotDoc=key=>({ref:key,id:key.split('/').at(-1),data:()=>{const d=structuredClone(documents.get(key));if(d?.content instanceof Uint8Array){const bytes=d.content;d.content={toUint8Array:()=>bytes}}return d},exists:()=>documents.has(key)});
let msgSequence=0;
const sdk=offline=>{
 function read(src){
  const {path,where,cap,ordering,after}=typeof src==='string'?{path:src}:src;
  if(path.split('/').length%2===0)return snapshotDoc(path);
  const field=(key,k)=>k==='__name__'?key.split('/').at(-1):documents.get(key)[k];
  let keys=[...documents.keys()].filter(k=>k.slice(0,k.lastIndexOf('/'))===path&&(!where||
    (where.op==='>='?field(k,where.field)>=where.value:where.op==='>'?field(k,where.field)>where.value:where.op==='in'?where.value.includes(field(k,where.field)):field(k,where.field)===where.value)));
  if(ordering)keys=keys.filter(k=>field(k,ordering)!=null).sort((a,b)=>field(b,ordering)-field(a,ordering)||b.localeCompare(a));
  if(after)keys=keys.slice(keys.indexOf(after)+1);
  return {docs:keys.slice(0,cap).map(snapshotDoc)};
 
 }
 function writeBatch(){
  const queue=[];
  return {
   get:async key=>snapshotDoc(key),
   set:(k,d,opt)=>queue.push(()=>documents.set(k.path||k,opt?.merge?{...documents.get(k),...d}:d)),
   update:(k,d)=>queue.push(()=>documents.set(k,{...documents.get(k),...d})),
   delete:k=>queue.push(()=>documents.delete(k)),
   async commit(){queue.forEach(f=>f());for(const cb of fireWatch)queueMicrotask(cb)}
  };
 }
 const once=async fn=>{const batch=writeBatch();fn(batch);await batch.commit()};
 return {
  Bytes:{fromUint8Array:bytes=>Uint8Array.from(bytes)},getFirestore:()=>({}),doc:(ref,key)=>{if(key)return key;const id='msg'+(++msgSequence);return {id,path:ref+'/'+id}},collection:(_,key)=>key,
  Timestamp:{fromMillis:n=>n},serverTimestamp:()=>Date.now()+msgSequence,orderBy:ordering=>({ordering}),
  where:(field,op,value)=>({where:{field,op,value}}),query:(src,...extra)=>Object.assign({},typeof src==='string'?{path:src}:src,...extra),limit:cap=>({cap}),
  documentId:()=>'__name__',startAfter:row=>({after:row.ref}),
  getDocsFromServer:async src=>{if(offline())throw Error('offline');if(!src.path.endsWith('/messages')){pages.push(src);assert.ok(src.cap>0&&src.cap<=25);}return read(src)},
  getDocFromServer:async key=>{if(offline())throw Error('offline');return snapshotDoc(key)},
  getDocs:async src=>read(src),writeBatch,
  runTransaction:async(_,fn)=>{const b=writeBatch();const out=await fn(b);await b.commit();return out},
  onSnapshot:(src,cb)=>{
   streams.push(src);
   let last;
   const publish=()=>{
    if(!fireWatch.has(publish))return;
    const rows=read(src),serialized=JSON.stringify(rows.docs?rows.docs.map(d=>[d.id,d.data()]):rows.data()||null);
    if(serialized!==last){last=serialized;cb(rows)}
   };
   fireWatch.add(publish);queueMicrotask(publish);return ()=>fireWatch.delete(publish);
  },
  setDoc:(k,d)=>once(b=>b.set(k,d)),
  updateDoc:(k,d)=>once(b=>b.update(k,d)),
  deleteDoc:k=>once(b=>b.delete(k)),
  addDoc:(k,d)=>once(b=>b.set(k+(k==='marketplaceItems'?'/listingOne':'/rideOne'),d))
 };
};
const valueAt=p=>p==='.info/connected'?true:p.split('/').reduce((v,k)=>v?.[k],store)??null;
const snapshot=p=>({val:()=>structuredClone(valueAt(p)),exists:()=>valueAt(p)!==null});
let checks=0;
const check=(ok,why)=>{assert.ok(ok,why);checks++};
function client(uid,verified=true,local=new Map(),offline=false){
 const events={},nodes=new Map(),auth={authStateReady:async()=>{}},subscriptions=new Set();
 let observed,requested=0,credentials=0;
 const user={uid,email:uid+'@example.invalid',emailVerified:verified,displayName:uid,getIdToken:async()=>{},reload:async()=>{}};
 const makeNode=()=>({
  classList:{add(){},remove(){},toggle(){},contains(){return false}},dataset:{},
  addEventListener(){},append(){},focus(){},querySelector(){return null},querySelectorAll(){return []},
  showModal(){this.open=true},close(){this.open=false},remove(){},matches(){return false}
 });
 for(const id of ['#rail','#content','#top','#modal','#camera','#toast','#resume','#resume-options','#resume-status','#shell'])nodes.set(id,makeNode());
 const doc={...makeNode(),body:makeNode(),querySelector:s=>nodes.get(s)||null,addEventListener:(k,h)=>events[k]=h};
 const db={
  getDatabase:()=>({}),ref:(_,key)=>key,get:async p=>{if(offline)throw Error('offline');return snapshot(p)},
  set:async (p,v)=>db.update(null,{[p]:v}),
  update:async (_,patch)=>{
   for(const [key,value] of Object.entries(patch)){
    const [group,owner,...parts]=key.split('/');
    check(owner===uid&&user.emailVerified,'Every change is owned and verified');
    let loc=store[group];
    const chain=[owner,...parts],last=chain.pop();
    for(const field of chain)loc=loc[field]??={};
    if(value===null)delete loc[last];else loc[last]=value;
   }
   for(const cb of watchers)cb();
  },
  onValue:(p,f)=>{
   if(p!=='.info/connected')check(p==='community'||p==='private/'+uid,'Only own or public reads');
   const cb=()=>f(snapshot(p));watchers.add(cb);subscriptions.add(cb);cb();return ()=>{subscriptions.delete(cb);watchers.delete(cb)};
  }
 };
 const app={getApps:()=>[],initializeApp:()=>({})};
 // Each launch gets a new JS context and only the simulated durable store survives.
 const mine=new Set();
 const api=sdk(()=>offline),onSnapshot=api.onSnapshot;
 api.onSnapshot=(source,fn)=>{
  streams.push(source);
  const stop=onSnapshot(source,fn);
  mine.add(stop);return ()=>{mine.delete(stop);stop()};
 };
 const authSDK={
  browserLocalPersistence:'LOCAL',indexedDBLocalPersistence:'INDEXED_DB',
  tests:[],EmailAuthProvider:{credential:(email,pass)=>({email,pass})},
  updateProfile:async(u,patch)=>{assert.equal(u,user);Object.assign(u,patch);authSDK.tests.push('profile')},
  async reauthenticateWithCredential(u,c){
   assert.equal(u,user);assert.equal(u.email,c.email);
   authSDK.tests.push('reauth');
   if(c.pass!=='previous-demo')throw {code:'auth/invalid-credential'};
  },
  async updatePassword(u,p){
   assert.equal(u,user);assert.equal(authSDK.tests.at(-1),'reauth');
   assert.equal(p,'abcdefg');authSDK.tests.push('change');
  },
  async sendPasswordResetEmail(_,email){
   authSDK.tests.push('reset');
   if(email.startsWith('absent'))throw {code:'auth/user-not-found'};
   if(email.startsWith('delay'))throw {code:'auth/too-many-requests'};
  },
  initializeAuth:(_,opts)=>{
   const durable=opts.persistence[0]==='LOCAL';
   check(durable,'Primary sign-in store must survive the tab closing');
   if(durable&&local.get('sdk.user')===uid)auth.currentUser=user;
   return auth;
  },
  onAuthStateChanged:(_,cb)=>{observed=cb;cb(auth.currentUser||null)},
  signInWithEmailAndPassword:async()=>{
   credentials++;local.set('sdk.user',uid);auth.currentUser=user;observed?.(user);return {user};
  },
  signOut:async()=>{local.delete('sdk.user');auth.currentUser=null;observed?.(null)}
 };
 const storage={getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)};
 const ctx=vm.createContext({
  TextDecoder,
  fireSDK:api,appSDK:app,authSDK,dbSDK:db,document:doc,navigator:{platform:'test',storage:{persist:async()=>{requested++;return false}}},localStorage:storage,
  window:{addEventListener(k,f){events[k]=f},scrollTo(){}},location:{protocol:'https:',hash:'',href:'https://example.invalid/'},
  matchMedia:()=>({matches:false}),history:{replaceState(){}},URL,console,setTimeout:()=>0,clearTimeout(){},
  FormData:class extends Map{constructor(el){super(Object.entries(el.fields))}}
 });
 const run=s=>vm.runInContext(s,ctx);
 for(const name of ['data.js','icons.js','compat.js','media.js','curriculum.js','campus-data.js','timeline-store.js','smart-feed.js','activity-store.js','activity.js','campus-store.js','campus.js','academics.js','photo.js','cloud.js','marketplace-store.js','marketplace.js','links.js','vault-files.js','vault.js','app.js']){
  const src=read(name).replace(/import\('https:[^']+firebase-firestore.js'\)/,'Promise.resolve(fireSDK)').replace("import(root+'firebase-'+k+'.js')","({app:appSDK,auth:authSDK,database:dbSDK})[k]");
  vm.runInContext(src,ctx,{filename:name});
 }
 const original=local.get('studyhub.juet.v1');
 return {
  run,user,local,requested:()=>requested,credentials:()=>credentials,enrol:n=>run(`Cloud.submitForm({dataset:{id:'mobile'},fields:{mobile:'${n||numberFor(uid)}'}})`),
  close:()=>{mine.forEach(stop=>stop());for(const cb of subscriptions)watchers.delete(cb)},
  reconnect:()=>{offline=false;events.online()},remoteSignOut:()=>{auth.currentUser=null;observed(null)},
  login:()=>run(`Cloud.submitForm({dataset:{id:'login'},fields:{email:'${user.email}',password:'test-only'}})`),
  submit:(kind,fields,id='')=>{
   ctx.formStub={...makeNode(),dataset:{form:kind,id},fields};
   run('submit(formStub)');
  },
  intact:()=>local.get('studyhub.juet.v1')===original,
  state:()=>JSON.parse(run('JSON.stringify(data)'))
 };
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
 const a=client('alice'),b=client('bob',false);
 check(a.run(`(()=>{
  const demo=seed(),friend=demo.people.find(u=>u.id==='riya');
  friend.friends=[];
  const restore=()=>parseDemo(JSON.stringify(demo)).people.find(u=>u.id==='riya').friends.includes('om');
  if(!restore())return false;
  demo.requests.push({from:'om',to:'riya',status:'pending'});
  if(restore())return false;
  demo.requests=[];demo.dmBlocks=[{from:'riya',to:'om'}];
  return !restore();
 })()`),'Older demo friends are restored without granting pending or blocked access');
 const refresh=async(c,page='feed')=>{
  await c.run(`SmartFeed.refresh('${page}')`);await flush();
  if(c.run(`SmartFeed.bar('${page}').includes('Show ')`)){
   await c.run(`SmartFeed.refresh('${page}')`);await flush();
  }
 };
 const claim=async c=>{await c.enrol();await flush()};
 // Start with the previous release's documents to exercise the in-place upgrade.
 for(const [key,doc] of Object.entries(a.run('Campus.catalogDefaults(true).subjects')))documents.set('subjects/'+key,doc);
 const preserved=JSON.stringify(documents.get('subjects/ECE_1_1'));
 await b.login();
 check(!b.run('live()')&&b.run("overlay.id==='verify'")&&!watchers.size,'Verification gate');
 await a.login();await flush();
 check(a.run("overlay?.id==='mobile'&&!live()"),'Mobile completion gate');
 check(documents.has('subjects/CSE_2_3')&&documents.has('messMenu/Mon')&&documents.has('foodContacts/bonpizza'),'Creator seeds missing catalog');
 const credits=[19.5,22.5,20,21,26,18,16,17];
 for(let i=0;i<8;i++){
  const key='subjects/CSE_'+Math.ceil((i+1)/2)+'_'+(i+1);
  const saved=documents.get(key);
  check(saved.courses.reduce((s,c)=>s+c.credits,0)===credits[i],'Imported credits '+key);
  check(saved.courses.every(x=>x.slot&&x.name)&&saved.names.length===saved.courses.length,'Metadata preserved '+key);
 }
 check(JSON.stringify(documents.get('subjects/ECE_1_1'))===preserved,'Other branches left alone');
 await claim(a);
 check(a.run("overlay?.kind==='semester'"),'First authenticated visit prompts for the term');
 const chooseTerm=async(c,semester,extra={})=>{
  c.submit('semester',{branch:'CSE',year:String(Math.ceil(semester/2)),semester:String(semester),...extra});
  await flush();
 };
 await chooseTerm(a,3);
 a.submit('semester',{branch:'CSE',year:'1',semester:'3'});
 check(a.run("me().term==='CSE_2_3'"),'A year cannot use another year’s semester');
 check(a.run("me().term==='CSE_2_3'&&me().year===2&&!overlay&&Academics.gradeRows().length===11"),'Term setup and roster');
 check(a.run("Campus.subjectsForForm(true)[0]==='Data Structures Lab'"),'Practical courses first');
 check(a.run('live()&&me().name==="alice"&&data.posts.length===0&&me().isCreator'),'No seeded records pushed and creator preserved');
 b.user.emailVerified=true;
 await b.run("Cloud.action('check')");await flush();
 await assert.rejects(b.run("CampusStore.checkNumber({uid:'bob'},'6000000000')"),/already linked to an active account/);
 await claim(b);await chooseTerm(b,1);
 check(b.run("!Campus.subjectsForForm().includes('Data Structures')&&Campus.subjectsForForm().includes('Engineering Mathematics')"),'Students have independent terms');
 check(!b.run('me().isCreator')&&!b.run("Campus.settings().includes('Creator panel')"),'Ordinary student has no editor');
 check(documents.get('phoneIndex/'+numberFor('bob')).uid==='bob','Mobile locked to correct UID');
 check(a.state().people.length===2&&b.state().people.length===2,'Directory sync');
 check(documents.get('accountDetails/bob').email===b.user.email&&!documents.get('users/bob').email,'Verified email stays outside the student directory');
 check(!JSON.parse(documents.get('users/bob/wall/about').value).email,'Contact email is not shared on the wall');
 delete documents.get('accountDetails/bob').email;
 await b.run(`CampusStore.prepare(${JSON.stringify({uid:'bob',email:b.user.email,emailVerified:true})},async()=>null)`);
 check(documents.get('accountDetails/bob').email===b.user.email&&documents.get('accountDetails/bob').phone===numberFor('bob'),'Older account fills the verified email without changing the phone');
 // Exercise the real profile submit handler against simulated Auth and Firestore.
 const profileEdit=async(c,name,username,bio='Study partner')=>{
  c.run("openModal('edit')");
  c.submit('edit',{name,username,bio,roll:'',skills:'DSA,Java'});
  await flush();
 };
 await profileEdit(b,'Student B','@Bob_CSE');
 check(b.user.displayName==='Student B'&&documents.get('users/bob').name==='Student B'&&a.run("who('bob').name==='Student B'"),'Display name sync to Auth and directory');
 check(documents.get('usernames/bob_cse').uid==='bob'&&a.run("who('bob').username==='bob_cse'&&who('bob').bio==='Study partner'"),'Normalized handle reservation and bio');
 check(!JSON.parse(documents.get('users/bob/wall/about').value).username,'Directory is authoritative for handles');
 await profileEdit(a,'Taken','@BOB_CSE');
 check(a.run("me().name==='alice'&&$('#toast').textContent.includes('already taken')"),'Case-insensitive username collision');
 a.run('closeAll()');
 await assert.rejects(a.run(`CampusStore.updateIdentity({...me(),username:'bob_cse'})`),e=>e.code==='handle-taken');
 await profileEdit(b,'bob','@campus_b');
 check(!documents.has('usernames/bob_cse')&&documents.get('usernames/campus_b').uid==='bob','Atomic rename and release');
 check(b.run("me().name==='bob'&&me().username==='campus_b'&&!overlay"),'Profile immediate repaint');
 await profileEdit(a,'INVALID','@5 not valid');
 check(a.run("me().name==='alice'&&$('#toast').textContent.includes('3–24')"),'Invalid handles rejected');
 a.run("closeAll();Cloud.action('security')");
 check(a.run("modal.innerHTML.includes('Current Password')&&modal.innerHTML.includes('Confirm New Password')"),'Password form available inside security');
 const change=async(currentPassword,newPassword,confirmation)=>{
  await a.run(`Cloud.submitForm({dataset:{id:'security'},fields:${JSON.stringify({currentPassword,newPassword,confirmation})}})`);
  await flush();
 };
 await change('previous-demo','abc','abc');
 check(a.run("$('#toast').textContent.includes('6 characters')"),'Minimum password length');
 await change('previous-demo','abcdefg','abcdefh');
 check(a.run("$('#toast').textContent.includes('not match')&&!authSDK.tests.includes('reauth')"),'Mismatch checked before sending');
 await change('wrong','abcdefg','abcdefg');
 check(a.run("$('#toast').textContent.includes('incorrect')&&!authSDK.tests.includes('change')"),'Wrong password blocks change');
 await change('previous-demo','abcdefg','abcdefg');
 check(a.run("authSDK.tests.slice(-2).join()==='reauth,change'&&live()&&!overlay"),'Reauthenticate immediately before changing password');
 check(!JSON.stringify([...a.local.values()]).includes('previous-demo')&&!JSON.stringify(store).includes('abcdefg'),'Passwords do not enter persistence');
 a.user.providerData=[{providerId:'google.com'}];
 check(a.run("Cloud.dialog('security')[1].includes('Google Sign-In')&&!Cloud.dialog('security')[1].includes('currentPassword')"),'Google-managed account does not get a password form');
 await change('previous-demo','abcdefg','abcdefg');
 check(a.run("authSDK.tests.filter(x=>x==='change').length===1"),'Google-managed change blocked in submit handler');
 a.user.providerData=[{providerId:'password'}];
 const recovery=client('recovery');
 const resetMail=async email=>{
  recovery.run("Cloud.action('reset')");
  await recovery.run(`Cloud.submitForm({dataset:{id:'reset'},fields:{email:'${email}'}})`);
  await flush();
 };
 check(recovery.run("Cloud.dialog('login')[1].includes('Forgot Password?')"),'Forgot password action on login');
 await resetMail('invalid');
 check(recovery.run("$('#toast').textContent.includes('valid email')&&!authSDK.tests.length"),'Malformed recovery email');
 await resetMail('delay@example.invalid');
 check(recovery.run("$('#toast').textContent.includes('Too many attempts')"),'Throttled recovery');
 await resetMail('absent@example.invalid');
 const privacyNotice=recovery.run('modal.innerHTML');
 await resetMail('member@example.invalid');
 check(privacyNotice===recovery.run('modal.innerHTML')&&privacyNotice.includes('Inbox and Spam'),'Same non-disclosing confirmation for absent and registered accounts');
 recovery.close();
 // Two separate clients exercise the real app's listeners and UI against the test store.
 const subCount=fireWatch.size;
 for(const c of [a,b])c.run("current='marketplace';draw()");
 await flush();
 check(fireWatch.size===subCount+2,'One live listings query per open board');
 const marketAction=async(c,key)=>{await c.run(`handle('market','${key}')`);await flush()};
 const marketForm=async(c,key,fields)=>{c.submit('market',fields,key);await flush()};
 const book={title:'<b>Books</b>',category:'Textbooks/Notes',price:'500',condition:'Like New',description:'Graph theory. <script>test</script>',upload:'data:image/jpeg;base64,QQ=='};
 await marketAction(b,'new');await marketForm(b,'new',book);
 const ref='marketplaceItems/listingOne',listing=()=>documents.get(ref);
 check(listing().sellerUid==='bob'&&listing().phone===''&&listing().year===1&&listing().branch==='B.Tech CSE','Seller identity and default phone privacy');
 check(a.run("Marketplace.results().includes('₹500')&&!Marketplace.results().includes('<script>')"),'New items are escaped and synced');
 check(!b.run("Marketplace.page().includes('tab:Review')")&&a.run("Marketplace.results().includes('flag:listingOne')"),'Creator-only controls');
 await marketAction(b,'flag:listingOne');
 check(!b.run('overlay')&&listing().status==='Available','Ordinary student cannot open moderation controls');
 await marketAction(a,'edit:listingOne');check(!a.run('overlay'),'Creator cannot rewrite another student’s price');
 await marketAction(b,'edit:listingOne');await marketForm(b,'edit:listingOne',{...book,price:'345',phone:'show'});
 check(a.run("Marketplace.results().includes('₹345')")&&listing().phone===numberFor('bob'),'Live price and opt-in phone');
 await marketAction(a,'contact:listingOne');
 check(a.run("Marketplace.page().includes('tel:+917000000000')"),'Call link only after seller opted in');
 await marketForm(a,'message:listingOne~alice',{message:'Available <img> ?'});
 await marketAction(b,'tab:Messages');
 check(b.run("!Marketplace.page().includes('Available &lt;img&gt;')"),'Inbox has no duplicate private message text');
 await marketAction(b,'thread:listingOne~alice');await marketForm(b,'message:listingOne~alice',{message:'Yes, see you on campus.'});
 check(a.run("MarketDB.state().history.length===2&&Marketplace.page().includes('Yes, see you')"),'Private seller reply delivered');
 await marketAction(b,'tab:My Listings');await marketAction(b,'sold:listingOne');
 check(listing().status==='Sold'&&listing().phone===''&&a.run("Marketplace.page().includes('read-only')"),'Sale closes chat and clears number');
 await marketAction(b,'relist:listingOne');await marketAction(a,'tab:Browse');
 await marketAction(a,'flag:listingOne');await marketForm(a,'flag:listingOne',{});
 check(listing().status==='Flagged'&&b.run("!Marketplace.results().includes('edit:listingOne')"),'Flagged listings cannot be edited');
 await marketAction(a,'tab:Review');check(a.run("Marketplace.results().includes('restore:listingOne')"),'Moderation queue');
 await marketAction(a,'restore:listingOne');await marketAction(a,'tab:Browse');
 check(listing().status==='Available'&&a.run("Marketplace.results().includes('₹345')"),'Restore reviewed item');
 await marketAction(a,'delete:listingOne');await marketForm(a,'delete:listingOne',{});
 check(!listing()&&b.run("!Marketplace.results().includes('₹345')"),'Creator removes a listing from the seller feed');
 await marketAction(b,'new');await marketForm(b,'new',book);
 for(const c of [a,b])c.run("current='dashboard';draw()");
 check(fireWatch.size===subCount,'Leaving Marketplace detaches all related listeners');
 
 for(const c of [a,b])for(const page of c.run('Object.keys(views)')){
  const html=c.run(`current='${page}';draw();main.innerHTML`);check(!/undefined|NaN/.test(html),'Render fresh '+page);
 }
 a.run(`me().roll="PRIVATE";me().saved.push('book');me().courses.push({id:'course',name:'CS',credits:4,grade:8,attended:9,total:10});save()`);
 await flush();
 check(!/PRIVATE|credits|book"/.test(JSON.stringify([...documents].filter(([path])=>!path.startsWith('subjects/')))),'Personal study records excluded');
 check(!/@example/.test(JSON.stringify([...documents].filter(([path])=>!path.startsWith('accountDetails/')))),'Contact email never appears outside protected account details');
 check(b.run("who('alice').roll===''&&who('alice').courses.length===0"),'Private workspace is separate');
 a.submit('post',{tag:'Update',body:'Let’s study',audio:'data:audio/webm;codecs=opus;base64,QQ==',upload:'data:image/jpeg;base64,QQ=='});
 await flush();
 check(!b.state().posts.length,'A new post does not move the other reader’s feed');
 await b.run("SmartFeed.refresh('feed')");await flush();
 check(!b.state().posts.length&&b.run("SmartFeed.bar('feed').includes('Show 1 new post')"),'Stage fresh posts until the pill is pressed');
 const fetched=pages.length;
 await b.run("SmartFeed.refresh('feed')");await flush();
 check(pages.length===fetched,'Showing staged results has no second fetch');
 const post=b.state().posts[0];
 check(post.author==='alice'&&post.image&&post.audio,'Media survives a round trip');
 const savedTime=documents.get('users/alice/wall/'+post.id).createdAt;
 check(b.run(`!writtenObject('feed:${post.id}')`),'A peer cannot request the author editor');
 a.submit('changeText',{body:'Let’s study together',tag:'Update'},'feed:'+post.id);await flush();
 check(documents.get('users/alice/wall/'+post.id).createdAt===savedTime&&JSON.parse(documents.get('users/alice/wall/'+post.id).value).body==='Let’s study together','Post edits preserve server time and media');
 a.submit('changeText',{body:'Let’s study',tag:'Update'},'feed:'+post.id);await flush();
 await a.run("Campus.action('privacy')");await flush();
 check(b.run("data.posts.length===0&&Campus.locked(who('alice'))&&!suggestions().includes('Let’s study')"),'Private posts hidden including search');
 // A private profile conceals posts, never independently published study materials.
 const filePayload={title:'Lab circuits',subject:'Electrical Science',type:'Notes',url:'',text:'Preview',ups:[],base:0};
 const publishFile=async(c,actor,documentId)=>{
  const note={...filePayload,id:actor+'_'+documentId,author:actor,time:Date.now(),file:{name:'Circuits.pdf',size:6*1024*1024}};
  await c.run(`(async()=>{
   const n=${JSON.stringify(note)},bytes=new Uint8Array(n.file.size);
   bytes.set([37,80,68,70,45,49,46,55]);bytes.set([37,37,69,79,70],bytes.length-5);
   bytes[900000]=187;VaultFiles.validate(n.file,bytes);
   await CampusStore.publishAttachment(n,bytes);
  })()`);
  await flush();
  return note;
 };
 const fileNote=await publishFile(a,'alice','file1'),noteKey='campus/alice~notes~alice_file1';
 check([...documents.keys()].filter(k=>k.startsWith(noteKey+'/parts/')).length===8,'Eight binary parts for a 6 MiB attachment');
 check(documents.get(noteKey).value.length<500,'Only the description and file metadata go to the realtime listener');
 check(b.run("Campus.locked(who('alice')) && !isFriend('alice') && data.notes[0].file.name==='Circuits.pdf' && Vault.details('alice_file1')[1].includes('Download PDF')"),'Private uploader and non-friend share a file');
 check(!b.run("Vault.details('alice_file1')[1].includes('Delete material')"),'No delete control for another student');
 const binary=await b.run("CampusStore.readAttachment(data.notes[0])");
 check(binary.length===fileNote.file.size&&binary[900000]===187&&binary.at(-1)===70,'Original bytes reassembled across part boundaries');
 await assert.rejects(b.run('CampusStore.removeNote(data.notes[0])'),/uploader/);
 const partial=documents.get(noteKey+'/parts/1');documents.delete(noteKey+'/parts/1');
 await assert.rejects(b.run('CampusStore.readAttachment(data.notes[0])'),/Incomplete/);
 documents.set(noteKey+'/parts/1',partial);
 await a.run('CampusStore.removeNote(data.notes[0])');await flush();
 check(!b.state().notes.length&&![...documents.keys()].some(k=>k.startsWith(noteKey)),'Owner can remove metadata and all parts');
 await publishFile(b,'bob','file2');
 check(a.run("Vault.details('bob_file2')[1].includes('Delete material')"),'Creator can remove another student’s file');
 await a.run("openModal('resource','bob_file2');handle('vault','remove:bob_file2',{})");
 await a.run("handle('vault','confirm:bob_file2',{})");await flush();
 check(!b.state().notes.length&&!a.run('overlay')&&![...documents.keys()].some(k=>k.includes('bob_file2')),'Creator removal propagates to the uploader');
 b.submit('post',{tag:'Update',body:'',link:'instagram.com/reel/Example123/?igsh=Ab_c'});await flush();
 await refresh(a);
 check(a.run("feed().includes('https://instagram.com/reel/Example123/?igsh=Ab_c')&&feed().includes('Watch Instagram Reel')"),'Link-only Reel post survives sync');
 b.run("handle('deletePost',data.posts.find(p=>p.author==='bob').id)");await flush();
 await b.run("Campus.action('request:alice')");await flush();
 check(a.run("ui.directory='Incoming Requests';peerResults().includes('Accept')")&&b.run("ui.directory='Sent';peerResults().includes('Cancel request')"),'Pending friend tabs');
 await a.run("Campus.action('remove:bob')");await flush();
 check(!b.run("peerResults().includes('Cancel request')"),'Decline clears sent tab');
 await b.run("Campus.action('request:alice')");await flush();
 await a.run("Campus.action('accept:bob')");await flush();
 b.run(`ui.feed='Friends'`);
 check(b.run(`feed().includes('Let’s study')`),'Friend feed shows post');
 check(b.run("who('alice').friendCount===1"),'Accepted count synced');
 // Two isolated accounts. The inbox index must contain no private content.
 for(const [c,id] of [[a,'bob'],[b,'alice']]){
  c.run(`current='messages';ui.dmPeer='${id}';draw()`);
  check(c.run(`Messages.linked('${id}')&&Messages.page().includes('dm-form')`),'Accepted friend opens a chat');
 }
 const inboxKeys=()=>[...documents.keys()].filter(k=>k.startsWith('directIndex/'));
 a.submit('dmSend',{body:'Meet in the library?',upload:'data:image/jpeg;base64,QQ==',audio:'data:audio/webm;base64,QQ=='},'bob');await flush();
 const directId=inboxKeys()[0]?.split('/').pop(),payload='directMessages/'+directId,header='directIndex/'+directId;
 const privateRow=documents.get(payload);
 check(privateRow?.body==='Meet in the library?'&&privateRow.image.startsWith('data:image/jpeg')&&privateRow.audio.startsWith('data:audio'),'Photo and voice in a private document');
 check(Object.keys(documents.get(header)).sort().join(',')==='createdAt,from,readAt,to'&&b.run("Messages.bell().includes('1 unread')"),'Unread alert without message text');
 check((await b.run("CampusStore.state().dm.read(CampusStore.state().dm.index[0],'alice')"))?.body===privateRow.body,'Recipient can load a fresh message');
 await assert.rejects(b.run(`CampusStore.state().dm.remove('${directId}')`),/Unavailable/);
 b.run(`document.visibilityState='hidden';Messages.acknowledge(['${directId}'])`);await flush();
 check(!documents.get(header).readAt,'Background tab does not acknowledge');
 b.run(`document.visibilityState='visible';Messages.acknowledge(['${directId}'])`);await flush();
 check(documents.get(header).readAt&&!b.run("Messages.bell().includes('1 unread')")&&a.run("CampusStore.state().dm.index[0].readAt>0"),'Read receipt syncs to sender');
 b.submit('dmReport',{reason:'Spam'},'alice');await flush();
 const moderation=documents.get('chatReports/bob~alice');
 check(moderation?.reason==='Spam'&&!('body' in moderation)&&!('audio' in moderation)&&!('image' in moderation),'Report carries only references and reason');
 await a.run(`CampusStore.state().dm.remove('${directId}')`);await flush();
 check(!documents.has(header)&&!documents.has(payload)&&b.run("CampusStore.state().dm.index.length===0"),'Sender deletion propagates to recipient');
 await b.run("CampusStore.state().dm.send('alice','Expiring','','')");await flush();
 const lastKey=inboxKeys()[0].split('/').pop();
 a.run("CampusStore.state().dm.index[0].createdAt=CampusTime.now()-CampusTime.day;Messages.changed()");
 check(!a.run("Messages.bell().includes('1 unread')")&&!await a.run("CampusStore.state().dm.read(CampusStore.state().dm.index[0],'bob')"),'24-hour boundary hides content before the sweep');
 await b.run("CampusStore.state().dm.block('alice',true)");await flush();
 check(b.run("Messages.ownBlock('alice')")&&a.run("Messages.blocked('bob')&&!Messages.linked('bob')&&!Messages.page().includes('dm-form')"),'Block closes open chats on both sides');
 await assert.rejects(a.run("CampusStore.state().dm.send('bob','No','','')"),/Unavailable/);
 await b.run("CampusStore.state().dm.block('alice',false)");await flush();
 check(a.run("!Messages.linked('bob')&&!Messages.blocked('bob')"),'Unblocking does not restore an old friendship');
 await b.run(`CampusStore.state().dm.remove('${lastKey}')`);await flush();
 for(const c of [a,b])c.run("current='feed';ui.dmPeer='';draw()");
 await b.run("Campus.action('request:alice')");await flush();
 await a.run("Campus.action('accept:bob')");await flush();
 check(a.run("Messages.linked('bob')"),'New acceptance restores chat');
 const dmRules=read('firestore.rules').split('match /directMessages/{key}')[1].split('match /dmPresence/')[0];
 check(dmRules.includes('allow get: if member() && party(resource.data)')&&dmRules.includes('friendsNow(resource.data.from,resource.data.to)')&&dmRules.includes("duration.value(24,'h')")&&!/owner\(|editor\(|allow list/.test(dmRules),'Body policy has no admin or collection access');
 check(a.run("Campus.dialog('menu:Sun')[1].includes('Sunday')||Campus.dialog('menu:Sun')[1].includes('Breakfast')"),'Menu editor');
 check(a.run("Campus.dialog('subjects')[1].includes('Save subjects')&&Campus.dialog('food:bonpizza')[1].includes('Bon Pizza')"),'Creator forms');
 b.run(`handle('heart','${post.id}');handle('repost','${post.id}');handle('savePost','${post.id}')`);await flush();
 b.submit('comment',{body:'Joining'},post.id);await flush();
 await refresh(a);
 check(a.run('data.posts[0].saves===1')&&documents.get('saveCounts/'+post.id)?.count===1,'Independent anonymous bookmark count');
 check(a.run(`data.posts[0].replies[0].author==='bob'&&data.posts[0].hearts.length===1&&data.posts[0].shares.length===1`),'Independent activity sync');
 await b.run("Campus.action('remove:alice')");await flush();
 check(b.run("data.posts.length===0&&Campus.locked(who('alice'))"),'Removal relocks the profile and posts');
 await a.run("Campus.action('privacy')");await flush();
 check(b.run('data.posts.length===1'),'Public visibility restored');
 await a.run(`CampusStore.act('publishRide','',{destination:'<img onerror=x>',seats:2,departure:Date.now()+600000,note:'<script>x</script>'})`);await flush();
 check(b.run(`Campus.rides().includes('&lt;img')&&!Campus.rides().includes('<script>')`),'Escape ride names and notes');
 for(const c of [a,b])c.run("current='marketplace';ui.marketTab='Messages';ui.marketLimit=40;ui.marketThread='ride-rideOne~bob';draw()");
 await flush();await marketForm(b,'message:ride-rideOne~bob',{message:'Which gate?'});await flush();
 check(a.run("Marketplace.page().includes('Which gate?')")&&documents.get('rideChats/rideOne~bob')?.lastText==='','Rider starts a chat without duplicating message text');
 await marketForm(a,'message:ride-rideOne~bob',{message:'Gate one.'});await flush();
 check(b.run("Marketplace.page().includes('Gate one.')"),'Ride host can reply');
 for(const c of [a,b])c.run("current='rides';draw()");
 await b.run("Campus.action('joinRide:rideOne')");await flush();
 await a.run("Campus.action('allowRide:rideOne~bob')");await flush();
 check(b.run("Campus.rides().includes('Accepted')"),'Ride request accepted');
 await a.run("Campus.action('rideStatus:rideOne:Full')");await flush();
 check(b.run("Campus.rides().includes('Full')"),'Host sets ride status');
 await a.run("CampusStore.act('subjects','CSE_1_1',{branch:'CSE',year:1,semester:1,names:['New subject']})");await flush();
 check(b.run("Campus.subjectsForForm().includes('New subject')"),'Live creator subject change');
 check(!b.run(`feed().includes('Let’s study')`),'Removing friend updates filter');
 a.submit('newThread',{channel:'r/juet-coding',title:'Revision',body:'SQL?',flair:'Exam'});await flush();
 await refresh(b,'discuss');
 const t=b.state().threads[0].id;
 b.run(`openModal('thread','${t}')`);b.submit('reply',{body:'Joins',parent:''},t);await flush();
 await refresh(a,'discuss');
 const id=a.state().threads[0].comments[0].id;
 a.run(`openModal('thread','${t}')`);a.submit('reply',{body:'Yes',parent:id},t);await flush();
 a.run(`handle('upvote','${t}:${id}')`);await flush();
 await refresh(b,'discuss');
 check(b.run(`thread('${t}').comments[1].parent==='${id}'&&score(thread('${t}').comments[0])===1`),'Nested replies and scores');
 a.run('closeAll()');b.run('closeAll()');
 // Activity reads are scoped to each user. Check linked documents and removals on both clients.
 const goActivity=async c=>{c.run("location.hash='#profile/activity';route()");await flush()};
 const activity=async(c,op)=>{await c.run(`Activity.action('${op}')`);await flush()};
 const html=c=>c.run('main.innerHTML');
 const pathFor=(uid,key)=>'users/'+uid+'/activity/'+key;
 await goActivity(b);
 const feedLike=pathFor('bob','like_'+post.id),feedComment=b.state().posts[0].replies[0];
 check(documents.get(feedLike)?.likesAt>0&&documents.get(feedLike).snippet===''&&html(b).includes('Unlike'),'Private like and actual interaction time');
 check(!documents.has(pathFor('alice','like_'+post.id))&&!JSON.stringify(documents.get(feedLike)).includes('Let’s study'),'Do not duplicate private post content');
 await activity(b,'view:feed~'+post.id);
 check(b.run("overlay.kind==='post'"),'Like opens the original post');
 b.run('closeModal()');
 await activity(b,'remove:feed~'+post.id);
 check(!documents.has(feedLike)&&b.run(`!post('${post.id}').hearts.includes('bob')&&post('${post.id}').shares.includes('bob')`),'Unlike keeps independent repost');
 await activity(b,'tab:1');
 check(html(b).includes('Joining')&&html(b).includes('Joins')&&html(b).includes('Revision'),'Comments and references across channels');
 await activity(b,'confirm:feed~'+feedComment.id);
 check(b.run("overlay.kind==='activityDelete'&&modal.innerHTML.includes('Delete this comment?')"),'Confirmation precedes deleting a reply');
 await activity(b,'remove:feed~'+feedComment.id);
 check(!documents.has('campus/bob~replies~'+feedComment.id)&&!documents.has(pathFor('bob','comment_'+feedComment.id))&&!html(b).includes('Joining'),'Remove feed reply at source and in Activity');
 await activity(b,'confirm:discuss~'+id);
 await activity(b,'remove:discuss~'+id);
 check(b.run(`thread('${t}').comments.length===1&&thread('${t}').comments[0].author==='alice'&&!thread('${t}').comments[0].parent`),'Nested replies by another student survive deletion');
 await activity(b,'tab:2');
 check(html(b).includes('Unsave')&&b.run(`me().savedInfo['${post.id}'].time>0`),'Bookmark timestamp in private workspace');
 await activity(b,'remove:feed~'+post.id);
 check(!b.run(`me().saved.includes('${post.id}')`)&&documents.get('saveCounts/'+post.id).count===0,'Unsave also removes aggregate signal');
 b.run(`handle('saveThread','${t}');handle('upvote','${t}:${t}')`);await flush();
 check(html(b).includes('Revision')&&documents.has(pathFor('bob','like_'+t)),'Saved threads and thread likes');
 await activity(b,'tab:0');
 check(html(b).includes('Remove vote'),'Discussion vote available in Likes');
 await activity(b,'remove:discuss~'+t);
 check(!documents.has(pathFor('bob','like_'+t))&&!b.run(`thread('${t}').votes.bob`),'Remove thread like');
 await activity(b,'tab:3');
 check(html(b).includes('Buy &amp; Sell')&&html(b).includes('Ride request')&&html(b).includes('Books')&&!html(b).includes('<img onerror='),'Own listings and ride requests with escaped text');
 await goActivity(a);await activity(a,'tab:3');
 check(html(a).includes('Your ride')&&html(a).includes('Revision')&&html(a).includes('Let’s study')&&!html(a).includes('listingOne'),'My posts, discussion and hosted ride remain account scoped');
 for(const c of [a,b])c.run("location.hash='#dashboard';route()");
 for(let n=0;n<24;n++)documents.set(pathFor('bob','like_alice_page'+n),{source:'feed',item:'alice_page'+n,root:'alice_page'+n,likesAt:100+n,snippet:''});
 await goActivity(b);
 check((html(b).match(/class="activity-row"/g)||[]).length===20&&html(b).includes('Load more'),'First activity page capped at 20');
 await activity(b,'more');
 check((html(b).match(/class="activity-row"/g)||[]).length===24&&!html(b).includes('Load more'),'Cursor reads exactly the next page');
 await activity(b,'earlier');
 check(pages.filter(p=>p.path.endsWith('/activity')).every(p=>p.cap===20)&&!streams.some(x=>x.path?.endsWith('/activity')),'No activity subscription and bounded pagination');
 b.run("location.hash='#dashboard';route()");
 a.submit('newNote',{title:'Study guide',subject:'DSA',type:'Notes',text:'n'.repeat(55000),url:'github.com'});await flush();
 check(b.state().notes[0].text.length===55000,'Long note sync');
 const materialID=b.state().notes[0].id;
 b.run(`handle('saveNote','${materialID}')`);await flush();
 await goActivity(b);await activity(b,'tab:2');
 check(html(b).includes('Study guide')&&html(b).includes('Revision'),'Saved materials and threads');
 await activity(b,'view:vault~'+materialID);
 check(b.run("overlay.kind==='resource'"),'Open a saved note directly');
 b.run("closeModal();location.hash='#dashboard';route()");
 check(b.run("!Academics.noteList().length")&&a.run("Academics.noteList().length===1"),'Notes scoped by term');
 check(b.run("ui.noteScope='All semesters';Academics.noteList().length===1"),'Other semesters remain accessible');
 b.run(`handle('noteUp',data.notes[0].id);handle('poll','1')`);await flush();
 check(a.run(`data.notes[0].ups.length===1&&who('bob').poll===1`),'Resource and poll vote');
 b.submit('newItem',{title:'Watch',where:'Ground',type:'Lost',contact:'Ask here',info:'Blue strap'});await flush();
 a.run(`handle('resolve',data.items[0].id)`);await flush();
 check(!a.state().items[0].resolved,'Only the reporter can resolve');
 b.run(`handle('resolve',data.items[0].id)`);await flush();
 check(a.state().items[0].resolved,'Resolved status sync');
 const report=b.state().items[0],initial=documents.get('lostItems/'+report.id).createdAt;
 b.submit('editItem',{title:'Silver watch',where:'Gym',info:'Lost on Monday',contact:'Ask here',type:'Lost'},report.id);await flush();
 check(a.state().items[0].title==='Silver watch'&&documents.get('lostItems/'+report.id).createdAt===initial,'Editing the report does not renew the seven days');
 b.run(`handle('eraseItem','${report.id}')`);await flush();
 check(!documents.has('lostItems/'+report.id)&&!documents.has('lostIndex/'+report.id)&&!a.state().items.length,'Owner removes report and index atomically');
 check(a.run("!CampusTime.valid(1000,86400000,86401000)&&CampusTime.valid(1000,86400000,86400999)"),'Exact expiry boundary');
 check(a.run("splitWords('  two   words  ').length===2&&feedbackUntil()===0"),'Feedback starts closed and counts words');
 check(a.run("CampusTime.relative(3600000,3900000)==='5 min ago'&&CampusTime.relative(3600000,14400000)==='3 hours ago'&&CampusTime.relative(3600000,90000000)==='Yesterday'"),'Relative time format');
 check(a.run("reportJPEG({toDataURL:(t,q)=>'data:image/jpeg;base64,'+'A'.repeat(q>.6?300000:200000)}).length<266688"),'Large JPEG is recompressed to the upload budget');
 a.run(`handle('deletePost','${post.id}')`);await flush();
 await refresh(b);check(b.state().posts.length===0,'Owner deletion sync');
 check(!streams.some(x=>x.path==='campus'&&x.where?.field==='activityFor'||x==='campus'||x==='feedIndex'||x.path==='feedIndex'||typeof x==='string'&&x.endsWith('/wall')),'No feed or thread subscriptions');
 check(pages.some(p=>p.ordering==='createdAt')&&pages.some(p=>p.ordering==='threadTime')&&pages.every(p=>p.cap<=25),'Bounded ordered pages');
 a.submit('newLab',{subject:'Data Structures Lab',title:'Trees',lang:'C++',code:'int main(){}'});await flush();
 a.submit('newCard',{subject:'Data Structures',q:'Term question',a:'Answer'});await flush();
 a.submit('newEvent',{subject:'Database Systems',title:'Term exam',date:'2027-02-22',time:'10:30',kind:'Exam'});await flush();
 a.run("me().courses.push({id:'testgrade',term:me().term,name:'Local subject',credits:2,grade:9,attended:3,total:4});save()");await flush();
 check(a.run("gradesFor(me()).sgpa==='9.00'&&gradesFor(me()).attendance==='75%'"),'Blank grades and unassigned marks excluded');
 await chooseTerm(a,4,{pick_s4r1:'HS304 · Concepts of Digital Marketing'});
 check(a.run("!Academics.labs().length&&!Academics.cards().some(c=>c.q==='Term question')&&!Academics.events().length"),'Personal coursework isolated per semester');
 check(a.run("Academics.gradeRows()[0].code==='HS304'&&gradesFor(me()).cgpa==='9.00'&&gradesFor(me()).sgpa==='—'"),'Elective selection and GPA carry-over');
 await chooseTerm(a,3);
 check(a.run("Academics.labs().length===1&&Academics.cards().some(c=>c.q==='Term question')&&Academics.events().length===1"),'Returning restores coursework');
 check(a.run("me().selections.CSE_2_4.s4r1.startsWith('HS304')"),'Remember elective choices per semester');
 check(!JSON.stringify([...documents].filter(([p])=>p.startsWith('users/'))).includes('Term exam'),'Academic records stay out of student profiles');
 // Exercise two pages of posts and overflow activity without using the live project.
 const batchIDs=Array.from({length:31},(_,i)=>'alice_load'+i),ts=Date.now()-100000;
 const temporary=[];
 const insert=(k,d)=>{documents.set(k,d);temporary.push(k)};
 for(const [i,id] of batchIDs.entries()){
  insert('feedIndex/'+id,{uid:'alice',createdAt:ts+i});
  insert('users/alice/wall/'+id,{value:JSON.stringify({time:ts+i,tag:'Update',body:'Campus event '+i})});
 }
 const target=batchIDs.at(-1);
 for(let i=0;i<29;i++){
  const id='bob_reply'+i;
  insert('campus/bob~replies~'+id,{uid:'bob',kind:'replies',id,activityFor:target,value:JSON.stringify({time:ts+100+i,body:'Reply '+i,target})});
 }
 b.run("current='feed';ui.feed='Latest';draw()");
 await refresh(b);
 check(b.state().posts.length===25&&b.state().posts[0].id===target,'Newest 25 only on first page');
 check(b.state().posts[0].replies.length===25&&b.run("CampusStore.state().timeline.hasActivity('feed')"),'Activity overflow is opt-in');
 await b.run(`CampusStore.state().timeline.focus('feed','${target}','bob_reply28')`);await flush();
 check(b.state().posts[0].replies.some(r=>r.id==='bob_reply28'),'Jump to an older activity reply before loading the rest');
 await b.run("SmartFeed.action('activity:feed:')");await flush();
 check(b.state().posts[0].replies.length===29&&!b.run("CampusStore.state().timeline.hasActivity('feed')"),'Load remaining activity without duplication');
 b.run("me().saved.push('alice_load0');ui.feed='Bookmarks';save()");await flush();
 await b.run("SmartFeed.bookmarks('feed')");await flush();
 check(b.run("SmartFeed.list('feed').some(p=>p.id==='alice_load0')"),'Bookmark retrieval beyond the first page');
 b.run("ui.feed='Latest';SmartFeed.list('feed')");
 await b.run("SmartFeed.refresh('feed',false,true)");await flush();
 check(b.state().posts.length===31&&new Set(b.state().posts.map(p=>p.id)).size===31,'Cursor fetch fills the next page exactly once');
 check(pages.every(x=>x.cap<=25)&&streams.length>0,'All page requests have a cap and the listener audit ran');
 for(const key of temporary)documents.delete(key);
 await refresh(b);
 for(const c of [a,b]){
  for(const page of c.run('Object.keys(views)')){
   const html=c.run(`current='${page}';draw();main.innerHTML`);check(!/undefined|NaN/.test(html),'Render synced '+page);
  }
  await c.run(`Cloud.action('signout')`);
  check(c.intact()&&c.run(`me().id==='om'&&!live()`),'Original local state intact');
 }
 check(watchers.size===0&&fireWatch.size===0,'Sign out removes all listeners');
 await a.login();await flush();
 check(a.run(`me().courses[0].grade===8&&me().roll==='PRIVATE'`),'Private progress restores after a new login');
 check(documents.get('subjects/CSE_1_1').names[0]==='New subject','A later sign-in preserves creator edits');
 const key='studyhub.session.v1',disk=a.local,hint=JSON.parse(disk.get(key));
 check(hint.signedIn&&hint.active===hint.profile.id&&hint.profile.name==='alice','Local active account and profile');
 check(!/password|token|PRIVATE|courses|@example/i.test(disk.get(key)),'Minimal independent session hint');
 a.close();
 check(!watchers.size&&!fireWatch.size,'Old JS context is gone');
 const reloaded=client('alice',true,disk);
 check(reloaded.run(`$('#shell').hidden`),'No demo flash while restoring a saved account');
 await flush();
 check(reloaded.requested()===1,'Storage protection requested automatically once');
 check(reloaded.run(`live()&&me().id==='alice'&&current==='dashboard'&&!overlay&&!$('#shell').hidden`),'Cold launch restores the verified dashboard');
 check(reloaded.run("me().term==='CSE_2_3'&&Academics.labs().length===1&&gradesFor(me()).sgpa==='9.00'"),'Reopen restores the semester and marks without another prompt');
 check(!reloaded.credentials(),'No second password sign-in');
 check(reloaded.run(`me().courses[0].grade===8&&me().roll==='PRIVATE'`),'Private data reloaded from backend');
 reloaded.close();
 const interrupted=client('alice',true,disk,true);
 await flush();
 check(interrupted.run(`!live()&&!$('#resume-options').hidden`)&&disk.has(key),'Network failure preserves login');
 interrupted.reconnect();await flush();
 check(interrupted.run('live()')&&!interrupted.credentials(),'Automatic reconnect');
 interrupted.close();
 disk.set(key,'{bad');
 const repaired=client('alice',true,disk);
 await flush();
 check(repaired.run('live()')&&JSON.parse(disk.get(key)).active==='alice','Broken hint recovered from SDK');
 repaired.close();
 disk.delete(key);
 const noHint=client('alice',true,disk);
 await flush();
 check(noHint.run('live()')&&disk.has(key),'Missing hint recovered from SDK');
 noHint.close();
 const secondTab=client('alice',true,disk);await flush();
 const signedOut=client('alice',true,disk);await flush();
 await signedOut.run("Cloud.action('signout')");
 check(!disk.has(key)&&!disk.has('sdk.user')&&signedOut.intact(),'Explicit sign-out only removes account state');
 secondTab.remoteSignOut();await flush();
 check(!secondTab.run('live()')&&!watchers.size,'Sign-out invalidates other tabs');
 const guest=client('alice',true,disk);await flush();
 check(!guest.run('live()')&&guest.intact(),'Sign-out survives reopening');
 disk.set(key,JSON.stringify(hint));
 const forged=client('alice',true,disk);await flush();
 check(!forged.run('live()')&&!watchers.size,'A stale profile cannot sign in');
 disk.set('studyhub.juet.v1','{broken');
 disk.set('studyhub.juet.v1.views','{bad');
 const corrupt=client('alice',true,disk);await flush();
 check(corrupt.run("me().id==='om'&&!live()")&&disk.get('studyhub.juet.v1')==='{broken','Malformed local data is isolated');
 const deleted=client('bob');await deleted.login();await flush();
 await publishFile(deleted,'bob','file3');
 await deleted.run("CampusStore.erase('bob')");await flush();
 check(![...documents.keys()].some(k=>k.startsWith('campus/bob~notes~')),'Account removal also clears binary documents');
 check(![...documents.keys()].some(k=>k.startsWith('marketplace')),'Account cleanup removes marketplace listings, conversations and messages');
 check(!documents.has('usernames/campus_b')&&![...documents.keys()].some(k=>k.startsWith('users/bob/activity/')),'Account removal releases username and activity');
 check(!documents.has('users/bob')&&!documents.has('accountDetails/bob')&&!documents.has('phoneIndex/'+numberFor('bob')),'Explicit deletion clears the profile and lock');
 check(documents.has('phoneIndex/'+numberFor('alice')),'Deleting one account leaves other locks intact');
 deleted.close();
 // The scheduled worker receives projected fields only. No actual requests.
 const worker=vm.createContext({});
 vm.runInContext(read('scheduler.gs'),worker);
 const sentPush=[],removals=[],clock=Date.now(),properties=new Map();
 const props={getProperty:k=>properties.get(k),setProperty:(k,v)=>properties.set(k,v)};
 const friendAlert=(to,seen=false)=>({fields:{from:{stringValue:'alice'},to:{stringValue:to},
  createdAt:{timestampValue:new Date(clock-10000).toISOString()},readAt:seen?{timestampValue:new Date(clock).toISOString()}:{nullValue:null}}});
 const device=(id,on)=>({fields:{uid:{stringValue:id},messages:{booleanValue:on},token:{stringValue:'test-'+id}}});
 const root=vm.runInContext('ROOT',worker);
 worker.queryDocs_=(name,fields,filter)=>{
  check(!fields.some(f=>['image','body','audio'].includes(f)),'Worker never requests private content');
  if(name==='directIndex')return [friendAlert('bob'),friendAlert('bob'),friendAlert('blocked'),friendAlert('read',true),friendAlert('off'),friendAlert('pending')];
  if(name==='directMessages'){
   check(Date.parse(filter.value.timestampValue)===clock-86400000,'Expiry uses a full day');
   return [{name:root+'/directMessages/old',updateTime:'sample'}];
  }
  assert.equal(name,'reminderDevices');
  return filter.value.arrayValue.values.map(k=>device(k.stringValue,k.stringValue!=='off'));
 };
 worker.firestore_=(verb,body)=>{
  if(verb==='commit'){removals.push(...body.writes.map(v=>v.delete));return []}
  assert.equal(verb,'batchGet');
  return body.documents.filter(k=>k.includes('/friendships/alice~')||k.endsWith('/chatBlocks/blocked~alice'))
   .map(name=>({found:{name,fields:{status:{stringValue:name.endsWith('pending')?'pending':'accepted'}}}}));
 };
 worker.send_=msg=>{sentPush.push(msg);return 200};
 worker.messageAlerts_(clock,props);
 check(sentPush.length===1&&sentPush[0].token==='test-bob'&&JSON.stringify(sentPush[0].data)==='{"type":"message"}','One generic alert for the opted-in unread recipient only');
 check(properties.get('lastMessageCheck')===String(clock),'Completed alert check advances the cursor');
 worker.expired_('directMessages',clock-86400000,'directIndex');
 check(removals.join()===root+'/directMessages/old,'+root+'/directIndex/old','Cleanup removes both the payload and index');
 console.log(checks+' sync and isolation checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
