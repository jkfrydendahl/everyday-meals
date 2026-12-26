const VERSION='0.6.5';
const CACHE='everyday-meals-'+VERSION;
const ASSETS=['/','/index.html',...['styles.css','app.js','planner.js','state.js','recipes.js'].map(path=>'/'+path+'?v='+VERSION),'/manifest.webmanifest','/icon-192.png','/icon-512.png'];
// Each release gets its own complete offline shell. Bypass the browser's HTTP cache on install.
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS.map(path=>new Request(path,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('everyday-meals-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(url.origin!==location.origin||url.pathname.startsWith('/api/')||event.request.method!=='GET')return;
  // Revalidate online. Offline, use only the complete shell for this release, never a partial
  // collection of files overwritten by another deployment's successful network responses.
  event.respondWith(fetch(event.request,{cache:'no-cache'}).catch(async()=>{
    const cache=await caches.open(CACHE);
    return await cache.match(event.request)||(event.request.mode==='navigate'?await cache.match('/'):null)||Response.error();
  }));
});
