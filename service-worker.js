const CACHE='nexus-xxvi-ui-v5';
const ASSETS=['./','./index.html','./assets/css/style.css','./assets/js/app.js','./assets/js/api.js','./assets/js/media.js','./assets/js/students.js','./assets/js/student-api.js','./assets/js/student-ui.js','./assets/css/students.css','./assets/images/hero.svg','./assets/images/icon.svg','./assets/images/logo-colegio.png','./assets/images/logo-promocion.png','./assets/images/logopromo.jpeg','./manifest.json'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('nexus-xxvi-ui-')&&k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin||!ASSETS.some(p=>new URL(p,self.location).href===event.request.url))return;
 event.respondWith(fetch(event.request).then(r=>{if(r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(event.request,copy))}return r}).catch(()=>caches.match(event.request)));
});
