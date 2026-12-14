/* FinLis service worker.
   Выпуская новую версию игры: поменяйте V. Поменяли файлы моделей: поменяйте M. */
const V='0.80-social-1', SHELL='finlis-shell-'+V, M='p360-v2';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(SHELL).then(c=>c.addAll(['oversize.html','manifest.webmanifest'])).catch(()=>{}))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>(k.startsWith('finlis-')&&k!==SHELL)||(k.startsWith('p360-')&&k!==M)).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin)return;
  if(u.pathname.includes('/assets/p360/')){   /* модели: из кэша, скачиваются один раз */
    e.respondWith(caches.open(M).then(c=>c.match(r).then(hit=>hit||fetch(r).then(n=>{if(n.ok)c.put(r,n.clone());return n}))));return}
  if(r.mode==='navigate'||u.pathname.endsWith('/oversize.html')){   /* сама игра: сначала сеть (свежая версия), без сети — копия */
    e.respondWith(fetch(r).then(n=>{if(n.ok){const cp=n.clone();caches.open(SHELL).then(c=>c.put(r,cp))}return n}).catch(()=>caches.match(r).then(h=>h||caches.match('oversize.html'))));return}
  e.respondWith(caches.open(SHELL).then(c=>c.match(r).then(hit=>{const f=fetch(r).then(n=>{if(n.ok)c.put(r,n.clone());return n}).catch(()=>hit);return hit||f})));
});
