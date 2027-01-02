'use strict';
// These web identifiers belong in the client. The published rules enforce all access.
const Cloud=(()=>{
 const config={
  apiKey:'AIzaSyDGNEWyjGBGFcyE6f_RtniOrujYF44zraA',
  authDomain:'studyhub-campus-os.firebaseapp.com',
  databaseURL:'https://studyhub-campus-os-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId:'studyhub-campus-os',messagingSenderId:'617769649902',appId:'1:617769649902:web:537c672c46bdd3d8d595ff'
 };
 const root='https://www.gstatic.com/firebasejs/13.5.1/';
 const resumeKey='studyhub.session.v1',actions={url:'https://omraj-1405.github.io/StudyHub/'};
 const hosted=()=>location.protocol==='https:'||['localhost','127.0.0.1'].includes(location.hostname);
 let pendingPhone=null,ready,auth,db,A,D,session=null,busy=false,email='',info='';
 const live=()=>!!session?.loaded;
 const label=()=>!live()?(auth?.currentUser?.emailVerified?'Finish setup':'Sign in'):!session.connected?'Reconnecting':session.pending?'Saving…':'Live';
 const syncTag=()=>btn('cloud','home',`<i></i><span data-sync>${label()}</span>`,'sync-pill '+(live()?'online':''),'StudyHub account and sync');
 const badge=()=>btn('cloud','home',live()?'<i></i>Campus account · <span data-sync>'+label()+'</span>':'<i></i>Local demo · '+(auth?.currentUser?.emailVerified?'Finish setup':'Sign in to sync')+' '+icon('arrow',14),'mode-label '+(live()?'online':''));
 function status(){
  for(const el of $$('[data-sync]')){el.textContent=label();el.dataset.state=session?.connected?'ok':'waiting'}
 }
 // localStorage holds only an account hint and a minimal display profile.
 // The Firebase SDK owns the renewable credential. A forged flag grants no access.
 let restoring=false,restoreTimer,revision=0,opening=null,observing=false,warned=false;
 function cachedProfile(){
  try{
   const record=JSON.parse(localStorage.getItem(resumeKey)||'null');
   return record?.signedIn===true&&typeof record.active==='string'&&record.profile?.id===record.active?record:null;
  }catch{return null}
 }
 function rememberAccount(u){
  if(!u||auth?.currentUser?.uid!==u.id||!auth.currentUser.emailVerified)return;
  const profile={id:u.id,name:u.name,branch:u.branch,year:u.year};
  try{
   const value=JSON.stringify({signedIn:true,active:u.id,profile});
   if(localStorage.getItem(resumeKey)!==value)localStorage.setItem(resumeKey,value);
  }catch{
   if(!warned){warned=true;toast('Device storage is full or blocked. Your sign-in may not survive a restart.')}
  }
 }
 async function protectStorage(){
  try{
   // Chrome and installed Android apps can grant persistence silently. Firefox
   // can ask permission, so leave its interactive request in the privacy panel.
   if(!navigator.storage?.persist||await navigator.storage.persisted?.())return;
   if(/Firefox\//i.test(navigator.userAgent||''))return;
   await navigator.storage?.persist?.();
  }catch{/* Best effort only. A refusal must not affect authentication. */}
 }
 function resumeScreen(problem=''){
  restoring=true;
  const box=$('#resume');
  if(!box)return;
  $('#shell').hidden=true;box.hidden=false;
  $('#resume-status').textContent=problem||'Restoring your account…';
  $('#resume-options').hidden=!problem;
  clearTimeout(restoreTimer);
  if(!problem)restoreTimer=setTimeout(()=>{
   if(restoring)resumeScreen('Still connecting. Retry or open the local demo without signing out.');
  },10000);
 }
 function reveal(){
  clearTimeout(restoreTimer);restoring=false;
  const box=$('#resume');
  if(box){box.hidden=true;$('#shell').hidden=false}
 }
 function demo(){
  // Dismiss the reconnect screen for this visit without deleting the saved login.
  ++revision;opening=null;
  if(session&&!live())detach();
  reveal();route();
 }
 function message(e){
  if(e?.message===CampusStore.duplicate||e?.message?.startsWith('Enter a valid 10-digit')||e?.message?.includes('mobile number is locked'))return e.message;
  if(e?.code==='permission-denied')return 'This action was denied. Refresh the page to check your campus access.';
  return ({
   'auth/invalid-credential':'Check your email and password or request a reset.',
   'auth/invalid-email':'Enter a valid email address.',
   'auth/requires-recent-login':'Please sign in again before changing your password.',
   'auth/email-already-in-use':'This email already has an account. Try signing in.',
   'auth/weak-password':'Use a stronger password with at least 8 characters.',
   'auth/too-many-requests':'Too many attempts. Wait a few minutes before trying again.',
   'auth/user-disabled':'This account has been disabled.',
   'auth/network-request-failed':'Check your connection and try again.',
   'auth/operation-not-allowed':'Email sign-in is unavailable. Try again later.',
   'auth/quota-exceeded':'The free email quota has been reached. Try again later.',
   'auth/user-token-expired':'Your session expired. Please sign in again.',
   'PERMISSION_DENIED':'Access denied. Check your verification email and sign in again.'
  })[e?.code]||'Could not connect to StudyHub. Check your connection or use the local demo.';
 }
 function setup(){
  if(!ready)ready=(async()=>{
   const [app,a,d]=await Promise.all(['app','auth','database'].map(k=>import(root+'firebase-'+k+'.js')));
   A=a;D=d;
   const client=app.getApps().length?app.getApp():app.initializeApp(config);
   // Persist across closed tabs, browser restarts and standalone PWA launches.
   // If localStorage is unavailable, prefer another durable store over a temporary login.
   auth=A.initializeAuth(client,{persistence:[A.browserLocalPersistence,A.indexedDBLocalPersistence]});
   db=D.getDatabase(client);
   await auth.authStateReady();
  })().catch(e=>{ready=null;throw e});
  return ready;
 }
 const button=(id,title,style='secondary')=>btn('cloud',id,title,style);
 const note=txt=>`<small class="muted">${txt}</small>`;
 const disclosure='Verified members see your name, directory photo and public campus activity. A private profile limits student access to accepted friends. The campus owner can view account contacts, inspect profiles and moderate posts. StudyHub does not check university enrolment.';
 function panel(){
  return live()?`${heading('Campus account',tag('Verified','green'))}<div>${esc(auth.currentUser.email)}</div>
   ${note('Your roll number, academic records, calendar, saved items and friends list are private to you. '+disclosure)}
   ${button('home','Account &amp; sync')}`:
   `${heading('Campus account')}${note('This demo stays on your device. Sign in to join the directory, share posts and sync your study tools.')}
   ${button('home',auth?.currentUser?.emailVerified?'Complete your profile':'Sign in or create account','primary')}`;
 }
 // Profile writes and account credentials share the current SDK user. Never persist passwords.
 const google=user=>user?.providerData?.some(p=>p.providerId==='google.com')===true;
 const googleNote='Your account uses Google Sign-In. Manage your password in your Google account settings.';
 function security(statusBox){
  if(!live())return ['Security &amp; Password',`<div class="stack">
   <p>Local demo accounts have no password. Sign in to your campus account to manage security.</p>
   ${button('login','Sign in','primary')}${button('reset','Forgot Password?','text-btn')}</div>`];
  const user=auth.currentUser;
  if(google(user))return ['Security &amp; Password',`<div class="stack"><p>${googleNote}</p>
   ${external('https://myaccount.google.com/security','Google Account settings '+icon('external',15),'Google Account settings','primary')}</div>`];
  const password=(label,name,current=false)=>field(label,name,'','type="password" required maxlength="4096" autocomplete="'+(current?'current-password':'new-password')+'"');
  return ['Security &amp; Password',`<div class="stack">
   <div class="account-summary">${icon('shield',21)}<div><strong>Change Password</strong><small>${esc(user.email)}</small></div></div>
   ${form('cloud',`<input type="email" name="account" autocomplete="username" value="${esc(user.email)}" hidden>
    ${password('Current Password','currentPassword',true)}${password('New Password','newPassword')}
    <small>Use at least 6 characters. A longer, unique password is safer.</small>
    ${password('Confirm New Password','confirmation')}${statusBox}`,'Change Password','security')}
   <div class="between wrap recovery-row"><div><h3>Account recovery</h3><small>Receive a reset link at your sign-in email.</small></div>
    ${button('reset','Forgot Password?','text-btn')}</div></div>`];
 }
 async function changePassword(values){
  const user=auth?.currentUser,w=session;
  if(!live()||user?.uid!==w.user.uid)return notice('Please sign in again.');
  if(google(user))return notice(googleNote);
  const current=values.get('currentPassword'),next=values.get('newPassword');
  if(!current)return notice('Enter your current password.');
  if(!next||next.length<6)return notice('The new password needs at least 6 characters.');
  if(next!==values.get('confirmation'))return notice('New passwords do not match. Check the confirmation.');
  if(next===current)return notice('Choose a password different from the current one.');
  return task(async()=>{
   try{
    const credential=A.EmailAuthProvider.credential(user.email,current);
    await A.reauthenticateWithCredential(user,credential);
    if(auth.currentUser!==user||session!==w)return notice('Your account changed. Please reopen Security.');
    await A.updatePassword(user,next);
    if(session===w){
     if(overlay?.kind==='cloud'&&overlay.id==='security')closeModal();
     toast('Password changed. Use the new password next time you sign in.');
    }
   }catch(error){
    if(['auth/wrong-password','auth/invalid-credential','auth/invalid-login-credentials'].includes(error?.code))return notice('The current password is incorrect. Try again or request a reset link.');
    if(['auth/weak-password','auth/password-does-not-meet-requirements'].includes(error?.code))return notice('Choose a stronger password with at least 6 characters.');
    throw error;
   }
  });
 }
 async function editProfile(u,formEl){
  const user=auth?.currentUser,w=session;
  if(!live()||u.id!==user?.uid||w.user.uid!==u.id)return toast('Please sign in again.');
  if(w.pending||busy)return toast('Let your current changes finish saving, then try again.');
  if(!w.connected)return toast('Reconnect before updating your profile.');
  const original=me(),button=$('button[type="submit"]',formEl);
  if(button)button.disabled=true;
  const editing=overlay;
  let publicSaved=false,partial='';
  w.pending++;status();
  try{
   await CampusStore.updateIdentity(u);
   if(session!==w||user!==auth.currentUser)return;
   publicSaved=true;
   // Firestore is canonical. A secondary failure can be retried without losing the edit.
   if(user.displayName!==u.name){
    try{await A.updateProfile(user,{displayName:u.name})}
    catch{partial='Firebase sign-in name'}
   }
   if(session!==w||user!==auth.currentUser)return;
   if(original.roll!==u.roll){
    const own='private/'+u.id;
    try{
     const value=JSON.stringify({...JSON.parse(w.before[own]||'{}'),roll:u.roll});
     await D.update(D.ref(db),{[own]:value});
    }catch{partial=partial?partial+' and roll number':'roll number'}
   }
   if(session!==w)return;
   if(overlay===editing&&!partial)closeAll();
   toast(partial?'Profile updated. Save again to sync your '+partial+'.':'Profile updated');
  }catch(err){
   if(session===w)toast(err.code==='handle-taken'?'That username is already taken. Try another one.':message(err));
  }finally{
   if(button)button.disabled=false;
   w.pending--;
   if(session===w){
    status();
    if(!w.pending&&(w.changed||publicSaved)){w.changed=false;apply(w,overlay!==editing||!editing)}
   }
  }
 }
 function dialog(view){
  const statusBox=`<div role="status" id="auth-info" class="auth-info">${esc(info)}</div>`;
  if(view==='security')return security(statusBox);
  if(view==='mobile')return ['Complete your profile',`<div class="stack">
   <p>You’re signed in. Link one mobile number to finish setting up your campus profile.</p>
   ${note('You and the campus owner can view your sign-in email and number. The number stays linked until you delete your account. No SMS is sent.')}
   ${form('cloud',CampusStore.phoneField()+statusBox,'Link mobile number','mobile')}
   ${button('signout','Sign out','text-btn')}</div>`];
  if(view==='erase'&&live())return ['Permanently delete account?',`<div class="stack">
   <p>This removes your login, profile, posts, ride requests and private study records. It releases your mobile number. You can’t undo this.</p>
   ${form('cloud',field('Confirm your password','password','','type="password" autocomplete="current-password" required')+
   '<label class="row"><input name="confirm" type="checkbox" required> Permanently delete my account</label>'+statusBox,'Delete permanently','erase')}</div>`];
  if(live()&&!['reset','sent'].includes(view))return ['Account &amp; sync',`<div class="stack">${author(me())}<div>${esc(auth.currentUser.email)}</div>
   <div class="between"><strong>Firebase sync</strong><span data-sync>${label()}</span></div>
   ${note('Signing out returns to your local demo. Keep this tab open until your changes finish saving.')}
   ${button('security','Security &amp; Password')}${button('signout','Sign out')}${button('erase','Delete account','text-btn quiet')}${statusBox}</div>`];
  if(!hosted())return ['Join StudyHub',`<div class="stack">Live accounts need HTTPS. Your local demo stays in this browser.
   ${external(actions.url,'Open StudyHub online','Open StudyHub online','primary')}</div>`];
  if(view==='verify')return ['Verify your email',`<div class="stack"><p>Open the link sent to <b>${esc(auth?.currentUser?.email||email)}</b>, then return here. Check spam if needed.</p>
   ${statusBox}${button('check','I’ve verified my email','primary')}${button('resend','Resend verification email')}${button('signout','Use another email','text-btn')}</div>`];
  if(view==='sent')return ['Check your email',`<div class="stack"><p>If an account exists for this email, a password reset link has been sent. Check your Inbox and Spam folder.</p>${live()?button('security','Back to security','primary'):button('login','Back to sign in','primary')}</div>`];
  const join=view==='join',reset=view==='reset',title=join?'Create account':reset?'Reset password':'Sign in';
  const address=field('Email address','email',live()?auth.currentUser.email:email,'type="email" autocomplete="email" maxlength="180" required autofocus'+(live()?' readonly':''));
  const name=join?field('Display name','displayName','','required maxlength="50" autocomplete="name"'):'';
  const password=reset?'':field('Password','password','',`type="password" autocomplete="${join?'new':'current'}-password" minlength="${join?8:1}" maxlength="${join?256:4096}" placeholder="${join?'At least 8 characters':'Your password'}" required`);
  return [reset?title:join?'Join StudyHub':'Sign in to StudyHub',`<div class="stack">
   ${note(join?disclosure:reset?'Enter your account email to receive a reset link.':'Connect to your campus feed and private study tools. Your demo data stays on this device.')}
   ${form('cloud',name+address+(join?CampusStore.phoneField():'')+password+statusBox,reset?'Send reset link':title,view)}
   ${join||reset?live()?button('security','Back to security','text-btn'):button('login','Back to sign in','text-btn'):`<div class="between wrap">${button('join','Create account')}${button('reset','Forgot Password?','text-btn')}</div>`}
   ${note('Firebase Authentication · Stay signed in on this device. Sign out before leaving a shared device.')}
   </div>`];
 }
 function show(view){
  info='';
  if(overlay?.kind==='cloud'){overlay.id=view;paintModal(true)}
  else openModal('cloud',view);
 }
 function notice(msg){
  info=msg;
  const el=$('#auth-info');
  if(el&&modal.open)el.textContent=msg;else toast(msg);
 }
 async function task(fn){
  if(busy)return;
  busy=true;
  const controls=$$('button[data-action="cloud"],form[data-form="cloud"] button[type="submit"]',modal);
  for(const b of controls)b.disabled=true;
  try{notice('Connecting…');await setup();await fn()}
  catch(e){notice(message(e))}
  finally{busy=false;for(const b of controls)b.disabled=false}
 }
 function detach(){
  const old=session;session=null;
  if(!old)return;
  clearTimeout(old.timer);for(const stop of old.listeners)stop();
  if(!old.loaded)return;
  closeAll();Studio.dispose();collapsed.clear();otp=null;
  data=old.local;
  try{const stored=localStorage.getItem(KEY),saved=parseDemo(stored);if(saved){data=saved;previous=stored}}catch{}
  restoreView();nav('dashboard');draw();
 }
 async function logout(){
  // The explicit Sign out action is the only place that removes the local account hint.
  if(CampusStore.subscribed()||CampusStore.chatPush())try{await CampusStore.reminders(0,false)}catch{toast('Could not unsubscribe this device. You can disable reminders in site settings.')}
  await A.signOut(auth);pendingPhone=null;
  ++revision;opening=null;
  try{localStorage.removeItem(resumeKey)}catch{toast('Could not remove the saved account label.')}
  reveal();detach();email='';info='';
 }
 function apply(w,force=false){
  if(session!==w||w.pending||w.community===undefined||w.privateData===undefined)return;
  clearTimeout(w.timer);
  // Don't interrupt typing, camera access or voice recording when a peer posts.
  // Do not leave an open post or profile on screen once access is revoked.
  if(w.loaded&&[overlay,...backStack].some(o=>o&&(
   o.kind==='peer'&&w.community[o.id]?.locked===true||
   o.kind==='post'&&w.community[post(o.id)?.author]?.locked===true))){
   closeAll();force=true;
  }
  if(w.loaded&&!force&&(Studio.active()||overlay&&!['post','thread','peer'].includes(overlay.kind)||
   document.activeElement?.matches('input,textarea,select,[contenteditable]')||$('.recording')||$('[data-loading]'))){
   w.timer=setTimeout(()=>apply(w),600);return;
  }
  if(auth.currentUser?.uid!==w.user.uid)return;
  const state=CampusData.unpack(w.community,w.privateData,w.user);
  rememberAccount(state.people.find(p=>p.id===w.user.uid));
  if(!w.loaded){
   closeAll();Studio.dispose();collapsed.clear();otp=null;
   w.local=data;data=state;w.loaded=true;ui=defaults();reveal();
   w.before=CampusData.pack(data);
   route();if(!w.resumed)toast('Signed in to StudyHub');return;
  }
  data=state;w.before=CampusData.pack(data);
  const missing=o=>o&&((o.kind==='peer'&&!who(o.id))||(o.kind==='post'&&!post(o.id))||(o.kind==='thread'&&!thread(o.id)));
  if(missing(overlay)||backStack.some(missing))closeAll();
  draw();
 }
 function persist(){
  const w=session;
  if(!w?.loaded||data.active!==w.user.uid||auth.currentUser?.uid!==w.user.uid)return false;
  let next,patch;
  try{next=CampusData.pack(data);patch=CampusData.diff(w.before,next)}
  catch(e){data=CampusData.unpack(w.community,w.privateData,w.user);toast(e.message);return false}
  if(!Object.keys(patch).length)return true;
  const prior=w.before;w.before=next;w.pending++;status();
  const failed=()=>{w.invalid=true};
  const finish=()=>{
   if(session!==w||--w.pending)return;
   status();
   if(w.invalid){w.invalid=false;apply(w,true);toast('Sync failed. The last saved version has been restored.')}
   else if(w.changed){w.changed=false;apply(w)}
  };
  try{CampusStore.save(w.user.uid,patch,privatePatch=>D.update(D.ref(db),privatePatch),prior).catch(failed).finally(finish)}
  catch{failed();finish();return false}
  return true;
 }
 // Keep exactly one set of database listeners, even when the SDK reports the
 // same sign-in during a form submission, a new tab opening or token renewal.
 function connect(user,resumed=false,forceToken=false){
  if(!user?.emailVerified){show('verify');return}
  if(session?.user.uid===user.uid)return;
  if(opening?.uid===user.uid)return opening.promise;
  if(session)detach();
  const ticket=++revision;
  const promise=openWorkspace(user,resumed,forceToken,ticket).finally(()=>{
   if(opening?.ticket===ticket)opening=null;
  });
  opening={uid:user.uid,ticket,promise};
  return promise;
 }
 async function openWorkspace(user,resumed,forceToken,ticket){
  const currentUser=()=>ticket===revision&&auth.currentUser?.uid===user.uid;
  // A normal restart can reuse a valid token. Refresh explicitly after verification.
  await user.getIdToken(forceToken);
  if(!currentUser())return;
  const ref=path=>D.ref(db,path);
  // Existing sessions use the same Firebase app. A missing phone pauses enrolment,
  // without clearing the durable sign-in or exposing another student's data.
  await CampusStore.init(auth.app);
  if(!currentUser())return;
  if(pendingPhone?.uid===user.uid){
   const n=pendingPhone.value;pendingPhone=null;
   try{await CampusStore.enrol(user,n)}catch(e){
    if(currentUser()){reveal();route();show('mobile');notice(message(e))}
    return;
   }
  }
  const complete=await CampusStore.prepare(user,async()=> (await D.get(ref('community/'+user.uid))).val());
  if(!complete&&currentUser()){
   reveal();route();show('mobile');return;
  }
  if(!currentUser())return;
  const w=session={user,resumed,connected:false,pending:0,listeners:[],loaded:false};
  function failed(e){
   if(session!==w)return;
   detach();
   // A network outage or rejected read must never delete a saved login.
   if(user.uid===auth.currentUser?.uid)resumeScreen(message(e));
  }
  function watch(key,path){
   w.listeners.push(D.onValue(ref(path),snapshot=>{
    if(session!==w)return;
    w[key]=snapshot.val();
    if(w.pending){w.changed=true;return}
    apply(w);
   },failed));
  }
  watch('privateData','private/'+user.uid);
  CampusStore.listen(w,value=>{
   if(session!==w)return;
   w.community=value;
   if(w.pending){w.changed=true;return}
   apply(w);
  },failed);
  w.listeners.push(D.onValue(ref('.info/connected'),s=>{w.connected=s.val()===true;status()}));
 }
 function submitForm(el){
  if(!hosted())return;
  const values=new FormData(el),view=el.dataset.id;
  const name=values.get('displayName')?.trim(),password=values.get('password');
  const phone=values.get('mobile')?.trim();
  if(view==='security')return changePassword(values);
  if(view==='join'&&!name)return notice('Choose a display name.');
  if(['mobile','join'].includes(view)&&!CampusStore.number(phone))return notice('Enter a valid 10-digit Indian mobile number.');
  if(view==='mobile')return task(async()=>{
   const user=auth.currentUser;
   if(!user?.emailVerified)return show('login');
   await CampusStore.init(auth.app);
   await CampusStore.enrol(user,phone);
   await connect(user);
  });
  if(view==='erase'&&live()&&values.get('confirm'))return task(async()=>{
   if(session.pending)return notice('Wait for changes to finish saving.');
   const user=auth.currentUser,id=user.uid;
   await A.reauthenticateWithCredential(user,A.EmailAuthProvider.credential(user.email,password));
   const w=session;
   for(const stop of w.listeners.splice(0))stop();
   try{
    await D.update(D.ref(db),{['community/'+id]:null,['private/'+id]:null});
    await CampusStore.erase(id);
    await A.deleteUser(user);
    await logout();toast('Account deleted. Your mobile number has been released.');
   }catch(e){
    detach();resumeScreen('Deletion was interrupted. Retry to check your account.');throw e;
   }
  });
  email=view==='reset'&&live()?auth.currentUser.email:(values.get('email')||'').trim();
  if(view==='reset'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return notice('Enter a valid email address.');
  return task(async()=>{
   if(view==='reset'){
    try{await A.sendPasswordResetEmail(auth,email,actions)}
    catch(e){if(!['auth/user-not-found','auth/user-disabled'].includes(e?.code))throw e}
    if(overlay?.kind==='cloud'&&overlay.id==='reset')show('sent');
    else toast('If the account exists, check your inbox and spam folder.');
    return;
   }
   if(view==='join'){
    await CampusStore.init(auth.app);
    const {user}=await A.createUserWithEmailAndPassword(auth,email,password);
    try{await CampusStore.checkNumber(user,phone)}
    catch(e){
     // Roll back only this just-created, unverified credential. No profile exists yet.
     await A.deleteUser(user);throw e;
    }
    pendingPhone={uid:user.uid,value:phone};
    await A.updateProfile(user,{displayName:name});show('verify');
    await A.sendEmailVerification(user,actions);return;
   }
   const {user}=await A.signInWithEmailAndPassword(auth,email,password);
   await connect(user);
  });
 }
 function action(id){
  if(busy)return;
  if(id==='demo')return demo();
  if(id==='retry')return resume();
  if(id==='home'&&auth?.currentUser?.emailVerified&&!live())return resume();
  if(['home','join','reset','login','erase','security'].includes(id)){
   if(overlay?.kind==='cloud')email=$('input[name=email]',modal)?.value.trim()||email;
   show(id==='home'&&auth?.currentUser&&!auth.currentUser.emailVerified?'verify':id);
   if(hosted())setup().catch(e=>notice(message(e)));
   return;
  }
  if(id==='signout'&&session?.pending)return notice('Waiting for changes to sync. Please reconnect before signing out.');
  return task(async()=>{
   if(id==='signout'){
    const signedIn=live();await logout();
    if(signedIn)toast('Signed out · Local demo');else show('login');
   }else if(id==='resend'){
    await A.sendEmailVerification(auth.currentUser,actions);notice('Verification sent. Check your inbox.');
   }else if(id==='check'){
    const u=auth.currentUser;await u.reload();
    if(u.emailVerified)await connect(u,false,true);else notice('Your email is still unverified. Open the email link first.');
   }
  });
 }
 // Resolve the actual SDK user on every launch, even if the hint is missing or
 // corrupt. The hint affects only the loading UI and cannot unlock a dashboard.
 async function resume(background=false){
  if(live()||busy)return;
  if(!background)resumeScreen();
  const ticket=++revision;
  opening=null;
  if(session&&!live())detach();
  try{
   await setup();
   if(!observing){
    observing=true;
    let initial=true;
    A.onAuthStateChanged(auth,user=>{
     if(initial){initial=false;return}
     if(busy)return;
     if(!user||user.uid!==session?.user.uid){
      ++revision;opening=null;detach();
      if(restoring){reveal();route()}
     }
     if(user?.emailVerified&&!live())void resume();
    });
   }
   if(ticket!==revision||busy)return;
   const u=auth.currentUser;
   if(!u?.emailVerified){
    if(restoring){reveal();route()}
    return;
   }
   if(!restoring)resumeScreen();
   await connect(u,true);
  }catch(e){
   if(restoring&&!live()&&!busy)resumeScreen(message(e));
  }
 }
 function init(){
  if(!hosted())return false;
  const saved=cachedProfile();
  void protectStorage();
  window.addEventListener('beforeunload',e=>{if(session?.pending){e.preventDefault();e.returnValue=''}});
  window.addEventListener('online',()=>{if(restoring&&!live())void resume()});
  // A saved profile or a campus deep link waits for authentication. First-time
  // visitors can explore the local demo immediately, including when offline.
  const wait=!!saved||location.hash.includes('_');
  void resume(!wait);
  return wait;
 }
 return {completing:()=>!!auth?.currentUser?.emailVerified&&!live(),live,persist,editProfile,dialog,panel,syncTag,badge,action,submitForm,init};
})();
