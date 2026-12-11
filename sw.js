/**
 * sw.js: service worker. It stores the app's own files so the app opens instantly and works offline.
 * Weather data is NOT handled here: app.js keeps the last forecast of each place in localStorage.
 *
 * Updating the app: change the version in V below whenever files were changed, so phones download the new files.
 * Files are served from the cache first and refreshed in the background (stale-while-revalidate).
 */
const V='weather-v8';
const SHELL=['./','index.html','styles.css','app.js','api.js','chart.js','icons.js','manifest.webmanifest',
  'fonts/doto-latin-700-normal.woff2','fonts/space-mono-latin-400-normal.woff2','fonts/space-mono-latin-700-normal.woff2',
  'icons/icon-192.png','icons/icon-512.png','icons/icon-maskable-512.png','icons/apple-touch-icon.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
// Stale-while-revalidate for our own files; API calls (other origins) go straight to the network.
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith(caches.open(V).then(async c=>{
    const hit=await c.match(r,{ignoreSearch:true})||(r.mode==='navigate'?await c.match('index.html'):undefined);
    const net=fetch(r).then(res=>{if(res.ok)c.put(r,res.clone());return res}).catch(()=>hit||Response.error());
    return hit||net;
  }));
});
