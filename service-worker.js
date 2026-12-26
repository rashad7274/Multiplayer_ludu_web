// The production build injects an exact, versioned list of public game files.
const cacheName='ludu-shell-'+BUILD_ID
const files=BUILD_FILES
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(
    files.map(path=>new Request(path,{cache:'reload'}))
  )))
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()){
      if(key.startsWith('ludu-shell-') && key!==cacheName)await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('message',event=>{
  if(event.data==='activate-update')event.waitUntil(self.skipWaiting())
})
self.addEventListener('fetch',event=>{
  const {request}=event
  const url=new URL(request.url)
  if(request.method!=='GET'||url.origin!==self.location.origin)return
  const path=request.mode==='navigate' && url.pathname==='/'?'/index.html':url.pathname
  if(!files.includes(path))return
  event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(path))||fetch(request)))
})
