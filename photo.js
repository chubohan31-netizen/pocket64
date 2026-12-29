import {resize,readImage,paintOf} from './data.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
let worker,jobs=new Map(),last=0,cacheKey,cache,timer,queued,promise;
function detect(pixels){
 clearTimeout(timer);
 if(!worker){
  worker=new Worker(new URL('mask-worker.js',import.meta.url));
  worker.onmessage=e=>{const {id,error,mask}=e.data,j=jobs.get(id);if(!j)return;jobs.delete(id);error?j.reject(Error(error)):j.resolve(mask);if(!jobs.size)timer=setTimeout(()=>{worker.terminate();worker=null},45000)};
  worker.onerror=()=>{for(const job of jobs.values())job.reject(Error('无法载入抠图模型'));jobs.clear();worker.terminate();worker=null};
 }
 return new Promise((resolve,reject)=>{const id=++last;jobs.set(id,{resolve,reject});worker.postMessage({pixels,id},[pixels.buffer]);setTimeout(()=>{if(jobs.delete(id))reject(Error('抠图超时'))},45000)})
}
function bbox(c){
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
async function runIsolate(src){
 if(cacheKey===src&&cache)return cache;
 const original=resize(await readImage(src),1280),w=original.width,h=original.height;
 const tiny=canvas(320,320),tc=tiny.getContext('2d');tc.drawImage(original,0,0,320,320);
 const mask=await detect(tc.getImageData(0,0,320,320).data),im=tc.createImageData(320,320);
 mask.forEach((v,i)=>{im.data[4*i+3]=v});tc.putImageData(im,0,0);
 const alpha=canvas(w,h),a=alpha.getContext('2d');a.imageSmoothingQuality='high';a.drawImage(tiny,0,0,w,h);
 const cut=masked(original,alpha),box=bbox(cut);
 if(box.empty)throw Error('没有识别到完整小车');
 cacheKey=src;cache={original,alpha,box,cut};return cache
}
export async function profile(src){
 const {cut,box}=await isolate(src);
 const {x,y,w,h}=box,small=canvas(220,100),ctx=small.getContext('2d');ctx.drawImage(cut,x,y,w,h,0,0,220,100);
 const d=ctx.getImageData(0,0,220,100).data;
 // Normalized silhouette and wheel arches. Discard off-axis photos for wheel fitting.
 const estimate=(left)=>{
   const minX=left?22:148,maxX=left?72:198;
   const yAt=x=>{let y=99;while(y>30&&d[4*(220*y+x)+3]<145)y--;return y};
   const bottoms=Array.from({length:maxX-minX+1},(_,i)=>yAt(i+minX));
   let best=0,bx=0,br=0;
   const pixel=(x,y)=>{
    if(x<0||x>=220||y<0||y>=100)return 0;
    const k=(Math.round(y)*220+Math.round(x))*4;
    return d[k+3]<115?190:(d[k]*.3+d[k+1]*.6+d[k+2]*.1)
   };
   for(let x=minX;x<=maxX;x+=2){
    const base=bottoms[x-minX];if(base<89)continue;
    for(let r=13;r<=25;r+=1){
     const ry=100*r*w/(220*h),cy=base-ry;
     if(cy<42||cy>83)continue;
     let score=0;
     for(let i=0;i<22;i++){
      const t=Math.PI*2*i/22,dx=r*Math.cos(t),dy=ry*Math.sin(t);
      const inside=pixel(x+dx*.84,cy+dy*.84),outside=pixel(x+dx*1.125,cy+dy*1.125);
      score+=Math.max(0,130-inside)+.8*Math.max(-25,outside-inside)
     }
     if(score>best){best=score;bx=x;br=r}
    }
   }
   return {x:bx/220,r:br/220,confidence:best}
 };
 const first=estimate(true),second=estimate(false);
 const top=[];
 for(let x=0;x<220;x++){let row=0;while(row<100&&d[(row*220+x)*4+3]<130)row++;top.push(row)}
 const mean=(i,j)=>top.slice(i,j).reduce((a,b)=>a+b,0)/(j-i);
 const reverse=mean(20,58)<mean(162,200);
 if(reverse)top.reverse();
 const cabinStart=top.findIndex((v,i)=>i>29&&mean(i,i+9)<14);
 const cabinEnd=top.findLastIndex((v,i)=>i<204&&mean(i-8,i)<14);
 const wheels=w/h>=2.08&&Math.min(first.confidence,second.confidence)>1700&&Math.abs(first.r-second.r)<.029&&second.x-first.x>.48&&second.x-first.x<.79;
 const front=reverse?1-second.x:first.x,back=reverse?1-first.x:second.x;
 const metrics=wheels?{front,back,radius:(first.r+second.r)/2}:{};
 return {cut,box,reverse,aspect:w/h,start:cabinStart/220,end:cabinEnd/220,color:paintOf(small),...metrics}
}
export async function workshop(root,src,initial,ui,save,label,active,restore){
 const {icon,btn,notify,download,scenes}=ui;
 root.innerHTML=`<div class="pane"><div class="artboard" style="aspect-ratio:1"><canvas width="1080" height="1080" aria-label="场景预览，拖动小车可调整位置"></canvas><div class="over">正在本机提取车身，首次需载入约 15 MB…</div></div>
 <div class="pad column"><div class="quad">${scenes.map((t,i)=>`<button class="thumb" data-scene="${i}"><img src="assets/bg${i}.webp" alt="">${t}</button>`).join('')}</div><div class="switch"><button data-mode="move" class="on">${icon('move')}移动</button><button data-mode="erase">${icon('eraser')}擦除</button><button data-mode="fix">${icon('brush')}恢复</button></div>
 <label class="field"><span id="sliderTitle">车身大小</span><input type="range" id="size" min="20" max="118" value="74"></label>
 <label class="field" id="shadowLevel">投影深浅<input type="range" id="shade" min="0" max="135" value="100"></label>
 <p class="minor" id="tips">拖动小车摆放位置。轮胎落在路面上时效果更自然。</p>
 <div class="flex"><button class="round" id="undoStroke" aria-label="撤销上一笔" title="撤销上一笔" hidden>${icon('arrow-left')}</button><button class="soft" id="redo">${icon('rotate-ccw')}重置</button><button class="primary fill" id="saveScene" disabled>${label}</button></div>${restore?'<button class="minor" id="original">恢复原照片</button>':''}</div></div>`;
 const $=s=>root.querySelector(s),c=$('canvas'),ctx=c.getContext('2d'),sz=$('#size'),shade=$('#shade'),ok=$('#saveScene'),bg=await Promise.all(scenes.map((_,i)=>readImage('assets/bg'+i+'.webp')));
 let scene=initial,mode='move',scale=.74,brush=26,px=.5,py=.75,cut,raw,initialMask,mask,box,down=null,manual=false;
 const touches=new Map(),undo=[];let pending=0;
 function draw(){if(!pending)pending=requestAnimationFrame(()=>{pending=0;paint()})}
 function choose(i){scene=i;root.querySelectorAll('[data-scene]').forEach(b=>b.classList.toggle('on',+b.dataset.scene===i));paint()}
 function regen(){cut=masked(raw,mask);box=bbox(cut)}
 function paint(){
  const n=1080;ctx.clearRect(0,0,n,n);ctx.drawImage(bg[scene],0,0,n,n);if(!cut)return;
  if(mode!=='move'){
   ctx.fillStyle='#292b31';ctx.fillRect(0,0,n,n);const w=raw.width*fit,h=raw.height*fit;
   ctx.globalAlpha=.31;ctx.drawImage(raw,(n-w)/2,(n-h)/2,w,h);ctx.globalAlpha=1;ctx.drawImage(cut,(n-w)/2,(n-h)/2,w,h);return
  }
  const f=Math.min(n*scale/box.w,n*.75/box.h),w=box.w*f,h=box.h*f;
  const x=px*n-w/2,y=py*n-h;
  const shadow=(rx,ry,alpha,dx,dy)=>{
    ctx.save();ctx.globalAlpha=Math.min(1,shade.value/100);alpha=Math.min(1,alpha*Math.max(1,shade.value/100));ctx.translate(x+w*(.5+dx),y+h+dy);ctx.scale(rx,ry);
    let grad=ctx.createRadialGradient(0,0,0,0,0,1);grad.addColorStop(0,'rgba(14,9,14,'+alpha+')');grad.addColorStop(.62,'rgba(13,8,12,'+alpha*.75+')');grad.addColorStop(1,'rgba(8,5,13,0)');
    ctx.fillStyle=grad;ctx.fillRect(-1,-1,2,2);ctx.restore()
  };
  shadow(w*.63,h*.16,.4,scene===1?.045:0,-h*.042);shadow(w*.51,h*.085,.84,0,-h*.04);
  const base=cut;
  const lx=x-box.x*f,ly=y-box.y*f;
  if(scene===2){ctx.save();ctx.translate(0,2*(y+h)-4);ctx.scale(1,-1);ctx.globalAlpha=.17;ctx.filter='blur(6px)';ctx.drawImage(base,lx,ly,raw.width*f,raw.height*f);ctx.restore()}
  ctx.drawImage(base,lx,ly,raw.width*f,raw.height*f)
 }
 let fit;choose(initial);
 try{const r=await isolate(src);raw=r.original;initialMask=r.alpha}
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
 ok.onclick=async()=>{setMode('move');if(box.empty)return notify('请先恢复车身');ok.disabled=true;try{await save(c.toDataURL('image/jpeg',.94))}catch(e){notify(e.message)}finally{ok.disabled=false}};
 if(restore)$('#original').onclick=restore;
 return ()=>{down=null;undo.length=0;touches.clear();cancelAnimationFrame(pending)}
}
