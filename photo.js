import {neutralCut} from './appearance.js';
import {resize,readImage} from './data.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
let worker,jobs=new Map(),last=0,cacheKey,cache,timer,queued,promise;
function endWorker(){
 clearTimeout(timer);
 worker?.terminate();worker=null
}
function unavailable(){
 endWorker();
 const error=Object.assign(Error('识别模型未能载入，请检查网络后重试。'),{setupFailed:true});
 for(const job of jobs.values())job.reject(error);
 jobs.clear()
}
function detect(pixels){
 clearTimeout(timer);
 if(!worker){
  worker=new Worker(new URL('mask-worker.js',import.meta.url));
  worker.onmessage=e=>{
   const {id,error,mask,progress,setupFailed}=e.data;
   if(setupFailed)return unavailable();
   if(!jobs.size)return;
   // A moving download must not expire just because the phone is slow.
   clearTimeout(timer);
   if(progress!=null){
    for(const el of document.querySelectorAll('[data-model-progress]')){
     el.textContent=progress===100?'正在启动本机识别…':'载入本机识别模型 '+progress+'%';
    }
   }else{
    const job=jobs.get(id);
    if(job){jobs.delete(id);error?job.reject(Error(error)):job.resolve(mask)}
    for(const el of document.querySelectorAll('[data-model-progress]'))el.textContent='照片只在本机处理。'
   }
   timer=jobs.size?setTimeout(unavailable,90000):setTimeout(endWorker,45000)
  };
  worker.onerror=unavailable
 }
 return new Promise((resolve,reject)=>{
  const id=++last;
  jobs.set(id,{resolve,reject});timer=setTimeout(unavailable,90000);
  worker.postMessage({pixels,id},[pixels.buffer])
 })
}
export function bbox(c){
 const w=c.width,h=c.height,d=c.getContext('2d').getImageData(0,0,w,h).data;
 let l=w,r=-1,t=h,b=-1;const rows=new Uint32Array(h),cols=new Uint32Array(w);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(d[4*(y*w+x)+3]>120){cols[x]++;rows[y]++}
 for(let i=0;i<w;i++)if(cols[i]>h*.012){l=Math.min(l,i);r=i}
 for(let i=0;i<h;i++)if(rows[i]>w*.024){t=Math.min(t,i);b=i}
 if(r-l<15||b-t<12)return {x:0,y:0,w,h,empty:true};
 return {x:l,y:t,w:r-l+1,h:b-t+1}
}
export function masked(original,mask){
 const c=canvas(original.width,original.height),ctx=c.getContext('2d');ctx.drawImage(original,0,0);ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0,c.width,c.height);return c
}
export function isolate(src){
  if(src===queued&&promise)return promise;
  queued=src;
  const next=runIsolate(src).finally(()=>{if(next===promise)promise=null});
  promise=next;return next
}
// Isolate the main subject and ignore secondary islands, such as fingers near the edge.
function primary(mask,n=320){
 const mark=new Int32Array(mask.length),queue=new Int32Array(mask.length);
 let label=0,best=0,score=0;
 for(let i=0;i<mask.length;i++){
  if(mark[i]||mask[i]<104)continue;
  let count=1,total=0;queue[0]=i;mark[i]=++label;
  for(let j=0;j<count;j++){
   const a=queue[j],x=a%n,y=(a/n)|0;
   total+=1-Math.min(.92,2.5*((x/n-.5)**2+(y/n-.5)**2));
   for(const k of [a-n,a+n,a-1,a+1]){
    if(mask[k]>=104&&!mark[k]&&Math.abs(x-k%n)<2){queue[count++]=k;mark[k]=label}
   }
  }
  if(total>score){score=total;best=label}
 }
 if(score<100)throw Error('没有找到清晰的小车轮廓');
 let l=n,t=n,r=0,b=0;
 for(let i=0;i<mask.length;i++){
  if(mark[i]===best){const x=i%n,y=Math.floor(i/n);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
  else if(![i-1,i+1,i-n,i+n].some(j=>mark[j]===best))mask[i]=0
 }
 return {mask,l:l/n,t:t/n,w:(r-l+1)/n,h:(b-t+1)/n}
}
async function pass(src,rect){
 const c=canvas(320,320),g=c.getContext('2d',{willReadFrequently:true});
 g.imageSmoothingQuality='high';
 const {x,y,w,h}=rect;
 g.drawImage(src,x,y,w,h,0,0,320,320);
 const result=primary(await detect(g.getImageData(0,0,320,320).data));
 const im=g.createImageData(320,320);
 result.mask.forEach((v,i)=>im.data[i*4+3]=v);
 g.putImageData(im,0,0);
 return {image:c,rect,box:{x:x+w*result.l,y:y+h*result.t,w:w*result.w,h:h*result.h}}
}
function region(w,h,q,margin=.14){
 const x=Math.max(0,q.x-q.w*margin),y=Math.max(0,q.y-q.h*margin);
 return {x,y,w:Math.min(w,q.x+q.w*(1+margin))-x,h:Math.min(h,q.y+q.h*(1+margin))-y}
}
// Smooth alpha along image edges, retaining the RGB samples of the uploaded photo.
function refine(raw,a,q){
 const ctx=a.getContext('2d'),u=region(a.width,a.height,q,.05),x=Math.floor(u.x),y=Math.floor(u.y),w=Math.ceil(u.w),h=Math.ceil(u.h);
 const image=ctx.getImageData(x,y,w,h),d=image.data,s=raw.getContext('2d').getImageData(x,y,w,h).data,before=d.slice();
 const radius=Math.max(1,Math.min(4,Math.round(Math.max(w,h)/190)));
 for(let p=radius;p<h-radius;p++)for(let k=radius;k<w-radius;k++){
  const i=(p*w+k)*4,alpha=before[i+3];
  if(!alpha||alpha===255)continue;
  let sum=0,total=0;
  for(let v=-radius;v<=radius;v++)for(let z=-radius;z<=radius;z++){
   const j=i+4*(v*w+z),diff=Math.abs(s[j]-s[i])+Math.abs(s[j+1]-s[i+1])+Math.abs(s[j+2]-s[i+2]),weight=1/(1+diff*diff*.0016);
   sum+=before[j+3]*weight;total+=weight
  }
  d[i+3]=(sum/total-141)*1.73+127;
 }
 ctx.putImageData(image,x,y)
}
export function layers(original,alpha){
 const cut=masked(original,alpha),box=bbox(cut);
 if(box.empty)throw Error('请补回车身或重新框选。');
 return {original,alpha,box,cut}
}
export async function fromMask(src,matte){
 if(!matte)return isolate(src);
 const [raw,mask]=await Promise.all([readImage(src),readImage(matte)]);
 const original=resize(raw,1800),alpha=canvas(original.width,original.height);
 alpha.getContext('2d').drawImage(mask,0,0,alpha.width,alpha.height);
 return layers(original,alpha)
}
// Suppress stray narrow extensions beyond a top or chassis silhouette.
function tidyEnds(a,q){
 const g=a.getContext('2d'),w=a.width,h=a.height,data=g.getImageData(0,0,w,h),d=data.data;
 if(q.h<q.w*1.42)return;
 // Measure length along the vehicle rather than the rows of a tilted photo.
 let n=0,sx=0,sy=0,xx=0,xy=0,yy=0;
 for(let i=3;i<d.length;i+=16)if(d[i]>133){
  const x=(i>>2)%w,y=Math.floor((i>>2)/w);n++;sx+=x;sy+=y;xx+=x*x;xy+=x*y;yy+=y*y
 }
 if(!n)return;
 const angle=.5*Math.atan2(2*(xy-sx*sy/n),xx-yy-(sx*sx-sy*sy)/n);
 const cs=Math.cos(angle),sn=Math.sin(angle),offset=w+h,rows=new Uint16Array(offset*2+2);
 const index=(x,y)=>Math.round(x*cs+y*sn)+offset;
 for(let i=3;i<d.length;i+=4)if(d[i]>137)rows[index((i>>2)%w,Math.floor((i>>2)/w))]++;
 const peak=Math.max(...rows);
 let lo=0,hi=rows.length-1;
 while(lo<hi&&rows[lo]<peak*.15)lo++;
 while(hi>lo&&rows[hi]<peak*.15)hi--;
 if(hi-lo<.58*q.h)return;
 const margin=Math.max(1,Math.round(peak*.006));
 for(let i=3;i<d.length;i+=4)if(d[i]){
   const j=index((i>>2)%w,Math.floor((i>>2)/w));
   if(j<lo-margin||j>hi+margin)d[i]=0;
   else if(j===lo-margin||j===hi+margin)d[i]*=.45;
 }
 g.putImageData(data,0,0)
}
// A stepped display plinth has a narrow centred subject over a much
// broader flat foot. Restrict the second pass to the raised subject.
// A conventional side view with separate tyres must never pass this test.
export function standRegion(cut,box){
 const {x=0,y=0,w=cut.width,h=cut.height}=box||{};
 if(w/h<1.36||w/h>4.6||h<52)return;
 const W=160,H=96,c=canvas(W,H),ctx=c.getContext('2d');
 ctx.drawImage(cut,x,y,w,h,0,0,W,H);
 const data=ctx.getImageData(0,0,W,H).data,rows=[];
 for(let j=0;j<H;j++){
  let l=W,r=-1,n=0;
  for(let i=0;i<W;i++)if(data[(j*W+i)*4+3]>145){l=Math.min(i,l);r=i;n++}
  rows.push({width:(r-l+1)/W,centre:(l+r+1)/(W*2),fill:n/W})
 }
 const band=(lo,hi,k='width')=>{
  const a=rows.slice(Math.floor(lo*H),Math.ceil(hi*H)).map(row=>row[k]).sort((a,b)=>a-b);
  return a[Math.floor(a.length/2)]
 };
 const cabin=band(.2,.32),centre=band(.17,.32,'centre');
 if(cabin<.18||cabin>.66||Math.abs(centre-.5)>.135||band(.74,.84,'fill')<.82||band(.87,.93,'fill')<.76)return;
 if(band(.57,.7)<cabin*1.27||band(.72,.86)<cabin*1.51)return;
 const edge=rows.findIndex((r,i)=>i>H*.28&&r.width>cabin*1.09);
 if(edge<0||edge>H*.59)return;
 const length=clamp(edge/H+.19,.52,.76);
 const width=cabin*1.52;
 return {x:x+(centre-width/2)*w,y:y-h*.1,w:w*width,h:h*(length+.1)}
}
export async function isolateCar(r){
 const q=standRegion(r.cut,r.box);
 if(!q)return r;
 const src=r.original,zone={x:Math.max(0,q.x),y:Math.max(0,q.y)};
 zone.w=Math.min(src.width,q.x+q.w)-zone.x;
 zone.h=Math.min(src.height,q.y+q.h)-zone.y;
 try{
  const candidate=await segment(src,zone),b=candidate.box;
  if(b.w<.44*zone.w||b.w>.91*zone.w||b.h<.42*zone.h||b.h>.94*zone.h||
     b.y+b.h>zone.y+zone.h*.98||Math.abs(b.x+b.w*.5-zone.x-zone.w*.5)>zone.w*.14||
     standRegion(candidate.cut,b))return r;
  return candidate
 }catch(e){if(e.setupFailed)throw e;return r}
}
export async function segment(original,selection=null){
 const w=original.width,h=original.height,area=selection||{x:0,y:0,w,h};
 let first=await pass(original,area),p=first,b=first.box;
 if(!selection&&(b.w<.79*w||b.h<.68*h)){
  // A second, closer pass avoids merging a wheel with the hand holding it.
  const zone=region(w,h,b,.125);
  try{
   const closer=await pass(original,zone),q=closer.box;
   if(q.w>.66*b.w&&q.h>.59*b.h&&q.w<1.12*b.w&&q.h<1.12*b.h)p=closer;
  }catch{}
 }
 const a=canvas(w,h),ctx=a.getContext('2d'),r=p.rect;
 ctx.drawImage(p.image,r.x,r.y,r.w,r.h);refine(original,a,p.box);
 if(p.box.h>p.box.w*1.3)tidyEnds(a,p.box);
 return layers(original,a)
}
async function runIsolate(src){
 if(cacheKey===src&&cache)return cache;
 const result=await isolateCar(await segment(resize(await readImage(src),1800)));
 cacheKey=src;cache=result;return result
}
export function releaseLayers(r){
 // Only release the stack we own. A cached cutout may be requested again
 // on the very next tap (for example on a repeat selection).
 if(cache===r){cacheKey=cache=null}
 for(const c of [r.original,r.alpha,r.cut])if(c?.getContext)c.width=1
}
export function trimCut({cut,box:q}){
 const c=canvas(q.w,q.h);
 c.getContext('2d').drawImage(cut,-q.x,-q.y);return c
}
export function contact(ctx,cut,x,y,w,h,amount=1){
 if(!amount)return;
 const c=canvas(128,72),g=c.getContext('2d');g.drawImage(cut,0,0,c.width,c.height);
 const pixels=g.getImageData(0,0,c.width,c.height).data;
 const points=[];
 for(let j=0;j<128;j++){
  let i=71;while(i>=0&&pixels[(128*i+j)*4+3]<145)i--;
  if(i>=0)points.push([(j+.5)/128,(i+1)/72])
 }
 if(points.length<8)return;
 const stamp=(u,v,rx,ry,opacity)=>{
  ctx.save();ctx.translate(x+w*u,y+h*v);ctx.scale(w*rx,h*ry);
  const radial=ctx.createRadialGradient(0,0,0,0,0,1);
  radial.addColorStop(0,'rgba(13,16,23,'+Math.min(1,opacity*amount)+')');radial.addColorStop(1,'rgba(23,24,32,0)');
  ctx.fillStyle=radial;ctx.fillRect(-1,-1,2,2);ctx.restore()
 };
 for(let i=4;i<points.length-4;i+=2){
  const [u,v]=points[i],y2=points[i-3][1]*.25+v*.5+points[i+3][1]*.25;
  stamp(u,y2-.047,.135,.132,.052);
  stamp(u,y2-.028,.071,.058,.135)
 }
}
export function studioFrame(r){
 const cut=neutralCut(trimCut(r)),c=canvas(1200,900),g=c.getContext('2d');
 const gradient=g.createLinearGradient(0,0,0,c.height);
 for(const [t,v] of [[0,'#e9ebf0'],[.53,'#fafbfc'],[1,'#e1e4e9']])gradient.addColorStop(t,v);
 g.fillStyle=gradient;g.fillRect(0,0,1200,900);
 const f=Math.min(1000/cut.width,652/cut.height),w=cut.width*f,h=cut.height*f,x=(1200-w)/2,y=(900-h)/2;
 g.imageSmoothingQuality='high';contact(g,cut,x,y,w,h);g.drawImage(cut,x,y,w,h);
 return c.toDataURL('image/jpeg',.94)
}

export async function workshop(root,src,initial,ui,save,label,active,restore){
 const {icon,btn,notify,download,scenes}=ui;
 root.innerHTML=`<div class="pane"><div class="artboard" style="aspect-ratio:1"><canvas width="1080" height="1080" aria-label="场景预览，拖动小车可调整位置"></canvas><div class="over">正在本机提取车身，首次使用需下载识别模型…</div></div>
 <div class="pad column"><div class="quad">${scenes.map((t,i)=>`<button class="thumb" data-scene="${i}"><img src="assets/bg${i}.webp" alt="">${t}</button>`).join('')}</div><div class="switch"><button data-mode="move" class="on">${icon('move')}移动</button><button data-mode="erase">${icon('eraser')}擦除</button><button data-mode="fix">${icon('brush')}恢复</button></div>
 <label class="field"><span id="sliderTitle">车身大小</span><input type="range" id="size" min="20" max="118" value="74"></label>
 <label class="field" id="shadowLevel">投影深浅<input type="range" id="shade" min="0" max="135" value="100"></label>
 <p class="minor" id="tips">拖动小车摆放位置。轮胎落在路面上时效果更自然。</p>
 <div class="flex"><button class="round" id="undoStroke" aria-label="撤销上一笔" title="撤销上一笔" hidden>${icon('arrow-left')}</button><button class="soft" id="redo">${icon('rotate-ccw')}重置</button><button class="primary fill" id="saveScene" disabled>${label}</button></div>${restore?'<button class="minor" id="original">恢复抠图封面</button>':''}</div></div>`;
 const $=s=>root.querySelector(s),c=$('canvas'),ctx=c.getContext('2d'),sz=$('#size'),shade=$('#shade'),ok=$('#saveScene'),bg=await Promise.all(scenes.map((_,i)=>readImage('assets/bg'+i+'.webp')));
 let scene=initial,mode='move',scale=.74,brush=26,px=.5,py=.75,cut,raw,initialMask,mask,box,down=null,manual=false;
 const touches=new Map(),undo=[];let pending=0,floorCut;
 function draw(){if(!pending)pending=requestAnimationFrame(()=>{pending=0;paint()})}
 function choose(i){scene=i;root.querySelectorAll('[data-scene]').forEach(b=>b.classList.toggle('on',+b.dataset.scene===i));paint()}
 function regen(){cut=masked(raw,mask);box=bbox(cut);floorCut=null}
 function paint(){
  const n=1080;ctx.clearRect(0,0,n,n);ctx.drawImage(bg[scene],0,0,n,n);if(!cut)return;
  if(mode!=='move'){
   ctx.fillStyle='#292b31';ctx.fillRect(0,0,n,n);const w=raw.width*fit,h=raw.height*fit;
   ctx.globalAlpha=.31;ctx.drawImage(raw,(n-w)/2,(n-h)/2,w,h);ctx.globalAlpha=1;ctx.drawImage(cut,(n-w)/2,(n-h)/2,w,h);return
  }
  const f=Math.min(n*scale/box.w,n*.75/box.h),w=box.w*f,h=box.h*f;
  const x=px*n-w/2,y=py*n-h;
  if(!floorCut)floorCut=neutralCut(trimCut({cut,box}));
  contact(ctx,floorCut,x,y,w,h,shade.value/100);
  const base=floorCut;
  const lx=x,ly=y;
  if(scene===2){ctx.save();ctx.translate(0,2*(y+h)-4);ctx.scale(1,-1);ctx.globalAlpha=.17;ctx.filter='blur(6px)';ctx.drawImage(base,lx,ly,w,h);ctx.restore()}
  ctx.drawImage(base,lx,ly,w,h)
 }
 let fit;choose(initial);
 try{const r=await fromMask(src,ui.matte);raw=r.original;initialMask=r.alpha}
 catch(e){
  raw=resize(await readImage(src),1280);initialMask=canvas(raw.width,raw.height);initialMask.getContext('2d').fillRect(0,0,raw.width,raw.height);manual=true
 }
 if(!active())return;
 fit=1080/Math.max(raw.width,raw.height);
 mask=canvas(raw.width,raw.height);const m=mask.getContext('2d');
 function setMode(k){
  mode=k;down=null;touches.clear();$('#undoStroke').hidden=k==='move';$('#undoStroke').disabled=!undo.length;root.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('on',b.dataset.mode===k));
  $('#sliderTitle').textContent=k==='move'?'车身大小':'画笔大小';$('#shadowLevel').hidden=k!=='move';
  sz.min=k==='move'?20:5;sz.max=k==='move'?118:90;sz.value=k==='move'?scale*100:brush;
  $('#tips').textContent=k==='move'?'单指移动，双指缩放。把车轮放在路面上。':'在照片上涂抹，擦掉多余背景或补回车身。选「移动」预览合成。';
  if(k==='move')regen();paint()
 }
 function reset(){undo.length=0;m.globalCompositeOperation='source-over';m.clearRect(0,0,mask.width,mask.height);m.drawImage(initialMask,0,0);scale=.74;px=.5;py=.75;shade.value=100;regen();setMode(manual?'erase':'move')}
 reset();$('.over').remove();ok.disabled=false;
 if(manual){$('#tips').textContent='自动抠图未成功，可手动擦除背景或换一张纯色背景照片。'}
 root.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
 root.querySelectorAll('[data-scene]').forEach(b=>b.onclick=()=>{setMode('move');choose(+b.dataset.scene)});
 $('#redo').onclick=reset;
 $('#undoStroke').onclick=()=>{if(!undo.length)return;m.putImageData(undo.pop(),0,0);regen();draw();$('#undoStroke').disabled=!undo.length};
 sz.oninput=()=>{if(mode==='move')scale=sz.value/100;else brush=+sz.value;draw()};shade.oninput=draw;
 const point=e=>{const r=c.getBoundingClientRect();return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]};
 const pinch=()=>{const [a,b]=touches.values();return a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):0};
 c.onpointerdown=e=>{
  if(mode!=='move'&&down)return;
  down=point(e);touches.set(e.pointerId,down);c.setPointerCapture(e.pointerId);
  if(mode!=='move'){if(undo.length>=4)undo.shift();undo.push(m.getImageData(0,0,mask.width,mask.height));$('#undoStroke').disabled=false}
  c.onpointermove(e)
 };
 c.onpointerup=c.onpointercancel=e=>{touches.delete(e.pointerId);down=touches.values().next().value||null};
 c.onpointermove=e=>{
  if(!down||!touches.has(e.pointerId))return;
  const p=point(e),dist=pinch();touches.set(e.pointerId,p);
  if(touches.size===2&&dist&&mode==='move'){
    scale=clamp(scale*pinch()/dist,.2,1.18);sz.value=scale*100;draw();return
  }
  if(mode==='move'){px=clamp(px+p[0]-down[0],.1,.9);py=clamp(py+p[1]-down[1],.39,1)}
  else{
   const to=a=>[(a[0]-.5)*1080/fit+raw.width/2,(a[1]-.5)*1080/fit+raw.height/2];
   m.globalCompositeOperation=mode==='erase'?'destination-out':'source-over';m.lineCap='round';m.lineWidth=brush*1080/c.clientWidth/fit;m.beginPath();m.moveTo(...to(down));m.lineTo(...to(p));m.stroke();cut=masked(raw,mask)
  }down=p;draw()
 };
 ok.onclick=async()=>{setMode('move');if(box.empty)return notify('请先恢复车身');ok.disabled=true;try{await save(c.toDataURL('image/jpeg',.94),mask.toDataURL('image/png'))}catch(e){notify(e.message)}finally{ok.disabled=false}};
 if(restore)$('#original').onclick=restore;
 return ()=>{down=null;undo.length=0;touches.clear();cancelAnimationFrame(pending)}
}
