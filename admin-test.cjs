'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('base64');
const get=file=>fs.readFileSync(path.join(__dirname,file),'utf8').replace(/\r\n/g,'\n');
const html=get('admin.html'),rules=get('firestore.rules');
const script=html.split('<script type="module">')[1].split('</script>')[0];
const expected=hash(script);
if(process.argv.includes('--hash')){console.log('SHA256='+expected);process.exit(0)}
let checks=0;
function ok(v,msg){assert.ok(v,msg);checks++}
ok(html.includes("'sha256-"+expected+"'"),'Regenerate the script policy hash after edits with node admin-test.cjs --hash');
ok(!/service_account|private_key|firebase-admin|authToken|sessionStorage|localStorage/.test(script),'Use Firebase web Auth only');
ok(script.includes("initializeApp(config,'studyhub-admin')")&&script.includes('A.browserLocalPersistence'),'Distinct persistent admin auth');
ok(script.includes(get('cloud.js').split('\n').slice(3,9).join('\n').trim()),'Same public web app config');
ok(!html.includes('d="undefined"'),'SVG paths');
ok(!/<script[^>]*src=|<link[^>]*stylesheet/.test(html),'Single file');
ok(!/admin\.html/.test(get('sw.js')),'No cached admin page');
ok(rules.includes('match /admins/{id}')&&rules.includes('allow list, write: if false;'),'No client role assignment');
ok(rules.includes('function owner() { return verified() && roleIn([\'owner\']); }'),'Owner role verified');
ok(rules.includes("function editor() { return verified() && roleIn(['owner','editor']); }"),'Catalogue roles');
ok(rules.includes("!(post in ['about','count']) && owner()"),'Moderating a post cannot delete another profile');
ok(rules.includes("affectedKeys().hasOnly(['email']) && ownEmail()")&&rules.includes('request.resource.data.email == request.auth.token.email'),'Private email bound to auth token');
ok(rules.includes("match /{parent=**}/wall/{postId}")&&rules.includes('allow read: if owner();'),'Role check on all-posts query');
ok(rules.includes("allow delete: if (member() && resource.data.sellerUid == uid()) || owner();"),'Only seller and owner can remove a listing');
const el=()=>({innerHTML:'',textContent:'',hidden:false,dataset:{},setAttribute(){},addEventListener(){},reset(){},elements:{password:{},email:{}}});
let nodes=new Map(),signouts=0,watchers=new Map();
const auth={currentUser:null};
const node=s=>{if(!nodes.has(s))nodes.set(s,el());return nodes.get(s)};
const api={
 doc:(_,...parts)=>parts.join('/'),collection:(_,k)=>k,collectionGroup:(_,k)=>k,where:()=>{},query:k=>k,
 onSnapshot:(ref,opts,fn,err)=>{watchers.set(ref,{fn,err});return ()=>watchers.delete(ref)}
};
const ctx={URL,TextEncoder,document:{querySelector:node,querySelectorAll:()=>[]},navigator:{onLine:true},window:{addEventListener(){}},authSDK:{signOut:async()=>{signouts++;auth.currentUser=null}},userAuth:auth,api,console};
const run=vm.runInContext.bind(vm);vm.createContext(ctx);
const exec=s=>run(s,ctx);
exec(script.replace('void start();','A=authSDK;auth=userAuth;F=api;db={};'));
const user={uid:'test-account',emailVerified:true};
ctx.user=user;
const attempt=()=>{auth.currentUser=user;exec('checkAuth(user)')};
const role=(role,cached=false)=>watchers.get('admins/test-account').fn({metadata:{fromCache:cached},data:()=>role?{role}:undefined});
attempt();role('owner',true);ok(watchers.size===1&&node('#workspace').hidden,'No data from a cached role');
role(null);ok(signouts===1&&!watchers.size&&node('#loginError').textContent.includes('Access Denied'),'Deny missing role');
attempt();role('creator');ok(signouts===2&&!watchers.size,'Unrecognized roles fail closed');
attempt();role('editor');
ok(watchers.has('subjects')&&watchers.has('messMenu')&&watchers.has('foodContacts')&&watchers.size===4,'Editor subscriptions exclude personal data');
exec("toPage('users')");ok(!watchers.has('accountDetails'),'Editor cannot load user contacts');
role(null);ok(signouts===3&&node('#workspace').hidden&&!watchers.size,'Revoked role locks the workspace and detaches listeners');
user.emailVerified=false;attempt();ok(signouts===4&&watchers.size===0,'Email must be verified');
user.emailVerified=true;attempt();role('owner');ok(watchers.has('wall')&&watchers.has('users')&&!watchers.has('accountDetails'),'Owner loads counts without requesting phone details');
const feed=(name,records)=>watchers.get(name).fn({metadata:{},docs:Object.entries(records).map(([k,v])=>({data:()=>v,ref:{path:k},id:k.split('/').pop()}))});
feed('users',{'users/aa':{name:'Asha',isPrivate:true,avatarDataUrl:'12345'}});
feed('wall',{'users/aa/wall/about':{value:'{"branch":"ECE","year":2}'},'users/aa/wall/count':{value:'8'},'users/aa/wall/aa_123':{value:'{"body":"<img onerror=prompt()>"}'}});
feed('marketplaceItems',{'marketplaceItems/abc':{title:'Board',sellerUid:'aa',image:'abc'}});
feed('rides',{'rides/x':{},'rides/y':{}});
feed('subjects',{'subjects/ECE_2_3':{names:['Physics','Maths','Data']}});
feed('messMenu',{});feed('foodContacts',{});feed('campus',{'campus/aa~notes~aa_x':{value:'{"file":{"size":102400}}'}});
ok(exec('metrics.stats.join()')==='1,1,1,2,3','Count courses, exclude about and count records');
ok(exec("metrics.images===8&&metrics.sizes.vault>102400&&metrics.total>metrics.sizes.vault"),'Account for images and Vault bytes');
ok(exec("metrics.profiles.get('aa').branch")==='ECE','Profile branch from wall record');
ok(exec("!review(metrics.posts[0]).includes('<img onerror')"),'Escape posts in moderation cards');
ok(exec("protectedRow('users/a/wall/about')&&protectedRow('users/a/wall/count')&&protectedRow('admins/x')&&!protectedRow('users/a/wall/example')&&!protectedRow('marketplaceItems/a')"),'Only real post/listing targets');
ok(exec("mealList('Rice, dal\\nRice\\n\\nCurd').join()")==='Rice,dal,Curd','Meal editing');
ok(exec("!permittedPages('unknown').length"),'Unknown role has no pages');
ok(exec("courses({names:['Lab'],courses:[{name:'Lab',code:'CS',slot:'stable',pool:'Open',link:'https://example.org',credits:1.5}]})[0].slot==='stable'"),'Preserve course slots');
assert.throws(()=>exec("subjectDoc({},[{name:'Maths'},{name:'maths'}])"),/already/);checks++;
assert.throws(()=>exec("SharedLinks.normalise('https://example.xxx')"),/blocked/);checks++;
ok(exec("SharedLinks.normalise('example.org/notes')")==='https://example.org/notes','Safe notes URL');
async function checkConcurrentEdit(){
 let updates=0;
 api.runTransaction=async(_,callback)=>callback({get:async()=>({data:()=>({name:'Updated'})}),set:()=>updates++});
 await assert.rejects(exec("change('foodContacts/cafe',digest({name:'Old'}),{name:'Another'})"),/changed elsewhere/);
 ok(updates===0,'A stale form cannot clobber a concurrent edit');
 await exec("change('foodContacts/cafe',digest({name:'Updated'}),{name:'Another'})");
 ok(updates===1,'A matching version saves once');
 role(null);ok(!watchers.size&&exec("data.users.size===0&&metrics.posts.length===0")&&node('#view').innerHTML==='','Revocation clears personal records');
 console.log(checks+' admin checks passed using simulated Firebase responses and policy assertions.');
}
checkConcurrentEdit().catch(err=>{console.error(err);process.exitCode=1});
