// Copy into Code.gs in the private Apps Script project. No web app deployment is needed.
// The browser never sees the owner's token. Never log response bodies, messages or device IDs.
function installStudyHub(){
 const existing=ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='studyHubTick');
 queryDocs_('collegeEvents',['date'],null,1);
 const check=send_({topic:'studyhub-validation',data:{type:'college'}},true);
 if(check!==200)throw Error('Check Firebase Cloud Messaging v1 API access. Validation returned HTTP '+check+'.');
 if(!existing.length)ScriptApp.newTrigger('studyHubTick').timeBased().everyMinutes(5).create();
 for(const duplicate of existing.slice(1))ScriptApp.deleteTrigger(duplicate);
 console.log('Access checked. A single five-minute trigger is installed. No notifications sent.');
}
const PROJECT='studyhub-campus-os';
const ROOT='projects/'+PROJECT+'/databases/(default)/documents';
const API='https://firestore.googleapis.com/v1/'+ROOT;
const INDIA='Asia/Kolkata',DAY=86400000;
function call_(url,body){
 const result=UrlFetchApp.fetch(url,{
  method:'post',contentType:'application/json',payload:JSON.stringify(body),
  headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken(),'X-Goog-User-Project':PROJECT},
  followRedirects:false,muteHttpExceptions:true
 });
 return {code:result.getResponseCode(),json:JSON.parse(result.getContentText()||'{}')};
}
function firestore_(verb,body){
 const r=call_(API+':'+verb,body);
 if(r.code!==200)throw Error('Firestore '+verb+' failed (HTTP '+r.code+', '+(r.json.error?.status||'check API permissions')+').');
 return r.json;
}
function queryDocs_(collection,fields,condition,limit,group,cursor){
 const q={from:[{collectionId:collection,allDescendants:!!group}],select:{fields:fields.map(fieldPath=>({fieldPath}))}};
 if(condition)q.where={fieldFilter:condition};
 if(limit)q.limit=limit;
 if(group){
  q.orderBy=[{field:{fieldPath:'__name__'},direction:'ASCENDING'}];
  if(cursor)q.startAt={values:[{referenceValue:cursor}],before:false};
 }
 return firestore_('runQuery',{structuredQuery:q}).map(x=>x.document).filter(Boolean);
}
function send_(message,validateOnly){
 const r=call_('https://fcm.googleapis.com/v1/projects/'+PROJECT+'/messages:send',{message,validateOnly:!!validateOnly});
 if(r.json.error?.details?.some(d=>d.errorCode==='UNREGISTERED'))return 410;
 return r.code;
}
function del_(row){
 return {delete:row.name,currentDocument:{updateTime:row.updateTime}};
}
function commit_(writes){
 for(let i=0;i<writes.length;i+=200)firestore_('commit',{writes:writes.slice(i,i+200)});
}
function expired_(group,cutoff,extra){
 const condition={field:{fieldPath:'createdAt'},op:'LESS_THAN_OR_EQUAL',value:{timestampValue:new Date(cutoff).toISOString()}};
 const rows=queryDocs_(group,['createdAt'],condition,300);
 const writes=[];
 for(const row of rows){
  if(!row.name.startsWith(ROOT+'/'+group+'/'))continue;
  writes.push(del_(row));
  if(extra)writes.push({delete:ROOT+'/'+extra+'/'+row.name.split('/').pop()});
 }
 commit_(writes);
}
// Sweep projected timestamps only. No message text is fetched and no composite index is required.
function cleanMessages_(now,props){
 const key='messageCursor';
 let cursor=props.getProperty(key)||'';
 for(let page=0;page<4;page++){
  const batch=queryDocs_('messages',['createdAt'],null,400,true,cursor);
  const stale=batch.filter(x=>/^(marketplaceChats|rideChats)\/[^/]+\/messages\/[^/]+$/.test(x.name.slice(ROOT.length+1))
    &&Date.parse(x.fields?.createdAt?.timestampValue)<=now-DAY);
  commit_(stale.map(del_));
  if(batch.length<400){props.deleteProperty(key);return}
  cursor=batch[batch.length-1].name;
  props.setProperty(key,cursor);
 }
}
function cleanup_(now,props){
 expired_('feedback',now-2*DAY);
 expired_('lostItems',now-7*DAY,'lostIndex');
 cleanMessages_(now,props);
 // A concurrently posted reply changes updateTime, so it cannot be deleted by an old sweep.
 for(const group of ['marketplaceChats','rideChats'])expired_(group,now-DAY);
}
// The once-per-device delivery mark records no FCM token. Send only a named event and public details.
function reminders_(now,props){
 const format=(t,pattern)=>Utilities.formatDate(new Date(t),INDIA,pattern);
 const hour=Number(format(now,'HH')),evening=hour===20;
 if(!evening&&hour!==8)return;
 const target=format(now+(evening?DAY:0),'yyyy-MM-dd'),slot=target+(evening?'-eve':'-day');
 if(props.getProperty('lastReminder')===slot)return;
 const events=queryDocs_('collegeEvents',['date','semester','title','time'],{field:{fieldPath:'date'},op:'EQUAL',value:{stringValue:target}});
 const devices=events.length?queryDocs_('reminderDevices',['token','semester']):[];
 const delivered=props.getProperties(),outcomes={},invalid=new Map();
 let retry=false,n=0;
 outer:for(const event of events){
  const e=event.fields,term=Number(e.semester.integerValue),tag=slot+'-'+event.name.split('/').pop();
  for(const row of devices){
   const sem=Number(row.fields.semester.integerValue),token=row.fields.token.stringValue;
   if(term&&term!==sem||invalid.has(row.name))continue;
   const key='sent.'+tag+'.'+Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,token)).slice(0,24);
   if(delivered[key]||outcomes[key])continue;
   if(++n>100){retry=true;break outer}
   const data={type:'college',date:target,semester:String(sem),tag,title:e.title.stringValue,body:(evening?'Tomorrow':'Today')+' at '+e.time.stringValue+' IST · JUET Guna'};
   const status=send_({token,data,webpush:{headers:{TTL:evening?'36000':'14400',Urgency:'high'}}});
   if(status===410)invalid.set(row.name,del_(row));
   else if(status===200)outcomes[key]=String(now);
   else if(status===400)console.warn('A device rejected the reminder. Re-enable reminders on that device.');
   else {retry=true;if(status===401||status===403)break outer}
   if(n%10===0)props.setProperties(outcomes);
  }
 }
 if(n)props.setProperties(outcomes);
 commit_([...invalid.values()]);
 if(!retry){
  props.setProperty('lastReminder',slot);
  for(const k of Object.keys({...delivered,...outcomes}))if(k.startsWith('sent.'))props.deleteProperty(k);
 }else console.warn('Reminders will retry during this hour. Check messaging permissions if repeated.');
}
function studyHubTick(){
 const lock=LockService.getScriptLock();
 if(!lock.tryLock(1000))return;
 try{
  const props=PropertiesService.getScriptProperties(),now=Date.now();
  try{reminders_(now,props)}
  finally{
   // Expiry is enforced in Rules immediately. The background sweep reclaims bytes every six hours.
   if(now-Number(props.getProperty('lastClean')||0)>=6*3600000){
    cleanup_(now,props);
    props.setProperty('lastClean',String(now));
   }
  }
 }finally{lock.releaseLock()}
}
