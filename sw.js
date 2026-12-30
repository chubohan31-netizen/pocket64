// Increment when changing the app shell. This worker never caches the hall or personal photos.
const prefix='pocket64-static-',current=prefix+'6',base=self.registration.scope;
const core=['./','app.js','style.css','data.js','tuning.js','assets/icons.js','assets/mark.svg','app.webmanifest','assets/icon.png','car.js','glb.js','photo.js','mask-worker.js','angles.js','public-view.js','capture.js','recognize.js','appearance.js','calibration.js','measure.js','reconstruct.js'];
const assets=new Set(['assets/three.core.js','assets/three.module.js','assets/ml/ort.wasm.min.js','assets/ml/ort-wasm-simd.wasm','assets/ml/ort-wasm-simd.wasm.gz','assets/ml/u2netp.onnx',
 ...Array.from({length:12},(_,i)=>'assets/s'+(i+1)+'.webp'),...Array.from({length:4},(_,i)=>'assets/bg'+i+'.webp')]);
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(current).then(cache=>cache.addAll(core.map(path=>new Request(new URL(path,base),{cache:'reload'})))).then(()=>self.skipWaiting()))
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
   for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==current)await caches.delete(key);
   await self.clients.claim()
 })())
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET'||!req.url.startsWith(base)||req.headers.has('range'))return;
 let path=req.url.slice(base.length).split('?')[0];
 if(!path||path==='index.html')path='./';
 if(!core.includes(path)&&!assets.has(path))return;
 // Return the response while Cache Storage consumes the other branch.
 // Waiting for cache.put first would hide all progress on slow networks.
 let write;
 const response=(async()=>{
  const cache=await caches.open(current),key=new URL(path,base).href;
  const hit=await cache.match(key);
  if(hit)return hit;
  const result=await fetch(req);
  if(result.ok&&result.type==='basic'&&!result.redirected){
   write=cache.put(key,result.clone()).catch(()=>{})
  }
  return result
 })();
 event.respondWith(response);
 event.waitUntil(response.then(()=>write,()=>{}))
});
