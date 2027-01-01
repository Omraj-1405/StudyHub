'use strict';
// Run with Node.js. Two isolated clients share an in-memory database.
// No credentials, browser accounts, external packages or live network are used.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const store={community:{},private:{}};
const watchers=new Set();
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
 const authSDK={
  browserLocalPersistence:'LOCAL',indexedDBLocalPersistence:'INDEXED_DB',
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
  appSDK:app,authSDK,dbSDK:db,document:doc,navigator:{platform:'test',storage:{persist:async()=>{requested++;return false}}},localStorage:storage,
  window:{addEventListener(k,f){events[k]=f},scrollTo(){}},location:{protocol:'https:',hash:'',href:'https://example.invalid/'},
  matchMedia:()=>({matches:false}),history:{replaceState(){}},URL,console,setTimeout:()=>0,clearTimeout(){},
  FormData:class extends Map{constructor(el){super(Object.entries(el.fields))}}
 });
 const run=s=>vm.runInContext(s,ctx);
 for(const name of ['data.js','icons.js','compat.js','media.js','campus-data.js','cloud.js','app.js']){
  const src=read(name).replace("import(root+'firebase-'+k+'.js')","({app:appSDK,auth:authSDK,database:dbSDK})[k]");
  vm.runInContext(src,ctx,{filename:name});
 }
 const original=local.get('studyhub.juet.v1');
 return {
  run,user,local,requested:()=>requested,credentials:()=>credentials,close:()=>{for(const cb of subscriptions)watchers.delete(cb)},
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
 await b.login();
 check(!b.run('live()')&&b.run("overlay.id==='verify'")&&!watchers.size,'Verification gate');
 await a.login();await flush();
 check(a.run('live()&&me().name==="alice"&&data.posts.length===0'),'No seeded records pushed');
 b.user.emailVerified=true;
 await b.run("Cloud.action('check')");await flush();
 check(a.state().people.length===2&&b.state().people.length===2,'Directory sync');
 for(const c of [a,b])for(const page of c.run('Object.keys(views)')){
  const html=c.run(`current='${page}';draw();main.innerHTML`);check(!/undefined|NaN/.test(html),'Render fresh '+page);
 }
 a.run(`me().roll="PRIVATE";me().friends.push("bob");me().saved.push('book');me().courses.push({id:'course',name:'CS',credits:4,grade:8,attended:9,total:10});save()`);
 await flush();
 check(!/PRIVATE|@example|credits|book"/.test(JSON.stringify(store.community)),'Private data excluded');
 check(b.run(`who('alice').roll===''&&who('alice').courses.length===0&&who('alice').friendCount===1`),'Only aggregate friend count visible');
 a.submit('post',{tag:'Update',body:'Let’s study',audio:'data:audio/webm;codecs=opus;base64,QQ==',upload:'data:image/jpeg;base64,QQ=='});
 await flush();
 const post=b.state().posts[0];
 check(post.author==='alice'&&post.image&&post.audio,'Media survives a round trip');
 b.run(`handle('friend','alice');ui.feed='Friends Only'`);await flush();
 check(b.run(`feed().includes('Let’s study')`),'Friend feed shows post');
 b.run(`handle('heart','${post.id}');handle('repost','${post.id}');handle('savePost','${post.id}')`);await flush();
 b.submit('comment',{body:'Joining'},post.id);await flush();
 check(a.run(`data.posts[0].replies[0].author==='bob'&&data.posts[0].hearts.length===1&&data.posts[0].shares.length===1`),'Independent activity sync');
 b.run(`handle('friend','alice')`);await flush();
 check(!b.run(`feed().includes('Let’s study')`),'Removing friend updates filter');
 a.submit('newThread',{channel:'r/juet-coding',title:'Revision',body:'SQL?',flair:'Exam'});await flush();
 const t=b.state().threads[0].id;
 b.run(`openModal('thread','${t}')`);b.submit('reply',{body:'Joins',parent:''},t);await flush();
 const id=a.state().threads[0].comments[0].id;
 a.run(`openModal('thread','${t}')`);a.submit('reply',{body:'Yes',parent:id},t);await flush();
 a.run(`handle('upvote','${t}:${id}')`);await flush();
 check(b.run(`thread('${t}').comments[1].parent==='${id}'&&score(thread('${t}').comments[0])===1`),'Nested replies and scores');
 a.run('closeAll()');b.run('closeAll()');
 a.submit('newNote',{title:'Study guide',subject:'DSA',type:'Notes',text:'n'.repeat(55000),url:'github.com'});await flush();
 check(b.state().notes[0].text.length===55000,'Long note sync');
 b.run(`handle('noteUp',data.notes[0].id);handle('poll','1')`);await flush();
 check(a.run(`data.notes[0].ups.length===1&&who('bob').poll===1`),'Resource and poll vote');
 b.submit('newItem',{title:'Watch',where:'Ground',type:'Lost',contact:'Ask here',info:'Blue strap'});await flush();
 a.run(`handle('resolve',data.items[0].id)`);await flush();
 check(!a.state().items[0].resolved,'Only the reporter can resolve');
 b.run(`handle('resolve',data.items[0].id)`);await flush();
 check(a.state().items[0].resolved,'Resolved status sync');
 a.run(`handle('deletePost','${post.id}')`);await flush();
 check(b.state().posts.length===0,'Owner deletion sync');
 for(const c of [a,b]){
  for(const page of c.run('Object.keys(views)')){
   const html=c.run(`current='${page}';draw();main.innerHTML`);check(!/undefined|NaN/.test(html),'Render synced '+page);
  }
  await c.run(`Cloud.action('signout')`);
  check(c.intact()&&c.run(`me().id==='om'&&!live()`),'Original local state intact');
 }
 check(watchers.size===0,'Sign out removes all listeners');
 await a.login();await flush();
 check(a.run(`me().courses[0].grade===8&&me().roll==='PRIVATE'`),'Private progress restores after a new login');
 const key='studyhub.session.v1',disk=a.local,hint=JSON.parse(disk.get(key));
 check(hint.signedIn&&hint.active===hint.profile.id&&hint.profile.name==='alice','Local active account and profile');
 check(!/password|token|PRIVATE|courses|@example/i.test(disk.get(key)),'Minimal independent session hint');
 a.close();
 check(!watchers.size,'Old JS context is gone');
 const reloaded=client('alice',true,disk);
 check(reloaded.run(`$('#shell').hidden`),'No demo flash while restoring a saved account');
 await flush();
 check(reloaded.requested()===1,'Storage protection requested automatically once');
 check(reloaded.run(`live()&&me().id==='alice'&&current==='dashboard'&&!overlay&&!$('#shell').hidden`),'Cold launch restores the verified dashboard');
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
 console.log(checks+' sync and isolation checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
