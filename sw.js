// Change VERSION when shipping an updated shell. Keep other Pages apps' caches intact.
// Cache only the app shell. Listings, contact details and messages stay outside this cache.
const VERSION='v13';
const ROOT=self.registration.scope;
const PREFIX='studyhub:'+ROOT+':';
const CACHE=PREFIX+VERSION;
const files=['./','./index.html','./styles.css','./data.js','./icons.js','./curriculum.js','./academics.js','./campus-data.js','./timeline-store.js','./smart-feed.js','./activity-store.js','./activity.js','./campus-store.js','./campus.js','./photo.js','./cloud.js','./marketplace-store.js','./marketplace.js','./links.js','./vault-files.js','./vault.js','./app.js','./media.js','./compat.js','./manifest.json','./assets/campus.svg','./assets/mark.svg','./assets/icon-192.png','./assets/icon-512.png'];
const urls=files.map(x=>new URL(x,ROOT).href);
self.addEventListener('install',event=>event.waitUntil(
 caches.open(CACHE).then(cache=>cache.addAll(urls)).then(()=>self.skipWaiting())
));
self.addEventListener('activate',event=>event.waitUntil(
 caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())
));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const url=new URL(event.request.url);url.search='';
 if(!urls.includes(url.href))return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  try{
   const response=await fetch(event.request);
   if(response.ok)await cache.put(url.href,response.clone());
   return response;
  }catch{
   return await cache.match(url.href)||Response.error();
  }
 })());
});
self.addEventListener('push',event=>{
 let d;
 try{d=event.data.json().data}catch{return}
 if(d?.type==='message'){
  // Always generate a generic lock-screen notification, even if the payload includes other fields.
  event.waitUntil(self.registration.showNotification('StudyHub · Messages',{
   body:'You have unread messages. Open StudyHub to read them.',tag:'studyhub-friends',
   icon:new URL('assets/icon-192.png',self.registration.scope).href,data:{type:'message'}
  }));return;
 }
 if(d?.type!=='college'||!/^\d{4}-\d{2}-\d{2}$/.test(d.date))return;
 event.waitUntil(self.registration.showNotification(d.title,{
  body:d.body,tag:d.tag,icon:new URL('assets/icon-192.png',self.registration.scope).href,
  data:{date:d.date,semester:d.semester}
 }));
});
self.addEventListener('notificationclick',event=>{
 const d=event.notification.data;
 if(d?.type==='message'){
  event.notification.close();
  event.waitUntil(self.clients.openWindow(new URL('./#messages',self.registration.scope).href));return;
 }
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d?.date))return;
 event.notification.close();
 const dest=new URL('./#calendar/'+d.date+'/'+(Number(d.semester)||1),self.registration.scope);
 event.waitUntil(self.clients.openWindow(dest.href));
});
