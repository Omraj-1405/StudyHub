// Change VERSION when shipping an updated shell. Keep other Pages apps' caches intact.
// Cache only the app shell. Listings, contact details and messages stay outside this cache.
const VERSION='v11';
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
