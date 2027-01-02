'use strict';
// Run with node feed-test.cjs. All reads, clocks and identities are simulated.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'smart-feed.js'),'utf8');
const events={},disk=new Map(),warnings=[],reads=[];
let clock=1900000000000,changes=0,checks=0,blocked=false;
const check=(ok,msg)=>{assert.ok(ok,msg);checks++};
const timeline={async fetchPage(page,older,quiet){
 reads.push({page,older,quiet});
 return {items:[],commit(){changes++}};
}};
const post=(id,author,tag,likes,age=0)=>({id,author,tag,likes,time:clock-age*3600000,hearts:[],replies:[],saves:0});
const a=post('old','fred','Update',400,144),b=post('recent','alice','Event',12,1),c=post('just','friend','Event',4);
const data={active:'bob',posts:[a,b,c],threads:[{...a,channel:'alpha',base:8,comments:[]},{...c,channel:'beta',base:0,comments:[]}],
 notes:[],people:[{id:'bob',friends:['friend'],saved:[]},{id:'other',friends:['friend'],saved:[]}]};
const ui={feed:'For You',sort:'For You',channel:'All'};
const me=()=>data.people.find(p=>p.id===data.active);
const ctx=vm.createContext({data,me,ui,document:{visibilityState:'visible',addEventListener:(k,h)=>events[k]=h},Date:{now:()=>clock},
 isFriend:id=>me().friends.includes(id),live:()=>true,Campus:{allowed:()=>true},CampusStore:{state:()=>({timeline})},score:t=>t.base,
 localStorage:{getItem:k=>disk.get(k),setItem:(k,v)=>{if(blocked)throw Error('Full');disk.set(k,v)}},toast:t=>warnings.push(t),
 current:'feed',window:{},main:{dataset:{}},$:()=>null,$$:()=>[],overlay:null,draw(){},setTimeout,clearTimeout});
const {FeedRank:R,SmartFeed:S}=vm.runInContext(source+';({FeedRank,SmartFeed})',ctx);
const listed=(page='feed')=>S.list(page).map(p=>p.id).join(',');
const hidden=async ms=>{
 ctx.document.visibilityState='hidden';events.visibilitychange();clock+=ms;
 ctx.document.visibilityState='visible';events.visibilitychange();
 await new Promise(r=>setImmediate(r));
};
(async()=>{
 check(R.points({...b,comments:2,saves:3,isFriend:true},clock)===35/Math.pow(3,1.5),'All four scoring weights and decay');
 check(Number.isFinite(R.points({...a,time:clock+99999999},clock)),'Clamp future timestamps');
 check(listed()==='just,recent,old','Friends and recent posts gain rank');
 const run=['a','b','c','d','e'].map((id,i)=>({...post(id,i===4?'other':'person',i===4?'Event':'Code',12-i),category:i===4?'Event':'Code'}));
 check(R.rank(run,new Set(),clock).join('')==='abecd','Break author and category streaks');
 check(R.rank(run.map(x=>({...x,category:x.id})),new Set(),clock)[2]==='e','Break author streak');
 check(R.rank(run.map(x=>({...x,author:x.id})),new Set(),clock)[2]==='e','Break category streak');
 check(R.rank(run,new Set(['a']),clock).at(-1)==='a','Previously seen group follows unseen');
 S.mark('just');b.likes=100;
 check(listed()==='just,recent,old','Do not reorder during interaction');
 S.reset();check(listed()==='recent,old,just','Seen IDs survive a new session');
 ui.feed='Latest';check(listed()==='just,recent,old','Latest is strictly chronological');
 ui.feed='Friends';check(listed()==='just','Only accepted friends');
 ui.feed='Bookmarks';me().saved=['old'];check(listed()==='old','Retain bookmarks');
 check(listed('discuss')==='old,just','Seen order applies to discussion threads');
 ui.sort='Friends';check(listed('discuss')==='just','Forum friend filter');
 ui.channel='r/alpha';check(listed('discuss')==='','Combine friendship and channel');
 ui.sort='Latest';check(listed('discuss')==='old','Channel selection');
 for(let i=0;i<120;i++)S.mark('item_'+i);
 S.mark('item_20');
 const key=[...disk.keys()][0],ids=JSON.parse(disk.get(key));
 check(ids.length===100&&new Set(ids).size===100&&ids[0]==='item_21'&&ids.at(-1)==='item_20','100 most recently seen distinct IDs');
 data.active='other';S.mark('unrelated');
 check(disk.size===2&&JSON.parse(disk.get(key)).at(-1)==='item_20','Separate per-account history');
 data.active='bob';disk.set(key,'{not valid JSON');S.reset();ui.feed='For You';listed();S.mark('new');
 check(JSON.parse(disk.get(key)).join()==='new','Recover from corrupt history');
 blocked=true;S.mark('x');S.mark('y');check(warnings.length===1,'Single storage warning');blocked=false;
 check(!reads.length,'Changing tabs, saving history and ranking cost no database reads');
 await hidden(299999);check(!reads.length,'Under five minutes does not query');
 await hidden(300000);check(reads.length===1&&reads[0].page==='feed'&&reads[0].quiet,'Five minutes rechecks the visible page only');
 ctx.current='dashboard';await hidden(500000);check(reads.length===1,'No recheck outside the two timelines');
 ctx.current='discuss';await hidden(305000);check(reads.length===2&&reads[1].page==='discuss','Visible discussions recheck');
 ctx.document.visibilityState='hidden';await S.refresh('feed');check(reads.length===2,'Never recheck in background');
 ctx.document.visibilityState='visible';await S.refresh('discuss');check(reads.length===3&&!reads.at(-1).quiet,'Explicit refresh');
 let y=122;ctx.main.dataset={page:'discuss',owner:'bob'};ctx.window={scrollY:820,scrollBy:(_,n)=>y-=n};
 ctx.$$=()=>[{dataset:{timeline:'anchor'},getBoundingClientRect:()=>({top:y,bottom:y+380})}];
 const anchor=S.anchor();y+=300;S.drawn(anchor);check(y===122,'Keep the card at its previous screen position');
 console.log(checks+' feed ranking, privacy, history and refresh checks passed');
})().catch(e=>{console.error(e);process.exitCode=1});
