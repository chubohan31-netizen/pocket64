import {toGLB} from './glb.js';
import * as T from './assets/three.module.js';
import {rebuild,frames} from './reconstruct.js';
import {directions,names} from './angles.js';

const pi=Math.PI,mix=(a,b,t)=>a+(b-a)*t,bound=(x,a,b)=>Math.max(a,Math.min(b,x));
function shadow(parent,w,h,opacity){
 const c=document.createElement('canvas');c.width=256;c.height=128;
 const g=c.getContext('2d');g.scale(128,64);
 const p=g.createRadialGradient(1,1,0,1,1,1);p.addColorStop(0,'#000');p.addColorStop(.62,'#000c');p.addColorStop(1,'#0000');
 g.fillStyle=p;g.fillRect(0,0,2,2);
 const mat=new T.MeshBasicMaterial({transparent:true,opacity,map:new T.CanvasTexture(c),depthWrite:false});
 const o=new T.Mesh(new T.PlaneGeometry(w,h),mat);o.rotation.x=-pi/2;parent.add(o);return o
}
export async function showCar(el,c,ui){
 const {icon,notify}=ui;
 const photos=await frames(c);if(!el.isConnected)return;
 const scenes=['摄影棚','樱花大道','晴日沙滩','霓虹夜街','午后车库'];
 const btn=(key,label,i)=>`<button type="button" class="soft" data-ctl="${key}" aria-pressed="false">${icon(i)}${label}</button>`;
 const tool=(key,label,i)=>`<button type="button" class="round" data-ctl="${key}" aria-label="${label}" title="${label}">${icon(i)}</button>`;
 el.innerHTML=`<div class="viewport"><canvas tabindex="0" aria-label="照片重建的三维车模，拖动旋转，双指缩放"></canvas>
 <div class="tools flex">${tool('reset','复位','rotate-ccw')}${tool('plus','放大','zoom-in')}${tool('minus','缩小','zoom-out')}</div>
 <span class="hint3">拖动旋转 · 双指缩放</span></div>
 <div class="actionbar car-controls">${btn('left','左车门','panel-top-open')}${btn('right','右车门','panel-top-open')}${btn('hood','引擎盖','car-front')}${btn('rotate','旋转','rotate-3d')}</div>
 <div class="scene-rail">${scenes.map((label,i)=>`<button class="thumb ${i?'':'on'}" data-view="${i-1}">${i?`<img alt="" src="assets/bg${i-1}.webp">`:'<span class="studio-tile"></span>'}${label}</button>`).join('')}</div>
 <div class="between extras">${ui.capture?`<button class="minor" id="addView">${icon('images')}加照片</button>`:''}${photos.bottom?`<button class="minor" data-ctl="bottom">${icon('view')}看底盘</button>`:''}${c.owner||ui.local?`<button class="minor" data-ctl="glb" aria-label="导出三维模型 GLB">${icon('box')}导出 GLB</button>`:''}<button class="minor" data-ctl="save">${icon('download')}保存图片</button></div>
 <div class="photoRefs">${directions.filter(k=>photos[k]).map(k=>`<button data-pose="${k}" aria-label="看${names[k]}"><img alt="" src="${c.cuts[k]}"><span>${names[k]}</span></button>`).join('')}</div>
 <small id="carinfo"></small>`;
 const $=s=>el.querySelector(s),canvas=$('canvas'),viewport=$('.viewport'),hint=$('.hint3');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(23,1,.05,70);
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:true});
 renderer.setPixelRatio(Math.min(devicePixelRatio||1,2.5));
 const model=rebuild(scene,photos,c.marks);
 const missing=directions.filter(k=>k!=='bottom'&&!photos[k]&&!(k==='front'&&model.front));
 $('#carinfo').textContent=Object.keys(photos).length+' 个实拍角度 · '+(!photos.front&&model.front?'车头由斜拍估算。':'')+(missing.length?'缺少'+missing.map(k=>names[k]).join('、')+'照片。':'')+'开合为模拟，内部未拍摄。';
 const shadows=[shadow(scene,6.75,3.5,.32),shadow(scene,5.94,2.52,.64),shadow(scene,5.06,2.18,.72)];
 shadows.forEach((s,i)=>s.position.y=.005*i-.013);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const state={left:false,right:false,hood:false,rotate:false};
 let stopped=false,contextLost=false,raf=0,lastTime=0,current=-1,spin=0,zoom=1,az=photos.left?-.79:-pi+.79,want=az,alt=.295,elev=alt;
 const angles={left:0,right:0,hood:0},pointers=new Map();
 const images=ui.preview?[]:scenes.slice(1).map((_,i)=>{const img=new Image();img.src='assets/bg'+i+'.webp';return img});
 function fit(){
  const w=viewport.clientWidth,h=viewport.clientHeight;if(w<1||h<1)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();wake()
 }
 function wake(){if(!stopped&&!raf&&!contextLost)raf=requestAnimationFrame(render)}
 function render(ms){
  raf=0;if(stopped||contextLost||!viewport.clientHeight)return;
  const dt=bound((ms-lastTime)/1000,.002,.07);lastTime=ms;
  const k=reduced?1:1-Math.exp(-dt*11);
  let repeat=state.rotate||Math.abs(spin)>.001;
  if(state.rotate&&!pointers.size)want+=dt*.5;
  if(!pointers.size&&Math.abs(spin)>.001){want+=spin;spin*=.84}
  for(const name of Object.keys(angles)){
    const goal=+state[name];angles[name]=mix(angles[name],goal,k);
    if(Math.abs(angles[name]-goal)<.001)angles[name]=goal;else repeat=true
  }
  az=mix(az,want,k);alt=mix(alt,elev,k);
  if(Math.abs(az-want)+Math.abs(alt-elev)>.0005)repeat=true;
  model.doors[0].rotation.y=-1.15*angles.left;model.doors[1].rotation.y=1.15*angles.right;model.hood.rotation.z=-1.015*angles.hood;
  const a=camera.aspect,opened=Math.max(angles.left,angles.right);
  const tall=Math.abs(Math.sin(alt)),side=Math.abs(Math.cos(az));
  const span=Math.max(5.3/a,(model.width*.91*side+4.5*(1-side))*tall+model.height*Math.cos(alt)+.7,2.96);
  const distance=(span*2.65+.58)*(1+opened*.125+angles.hood*.06)/zoom;
  const aim=model.height*.49+.08*angles.hood;
  for(const o of shadows)o.visible=alt>0;
  camera.position.set(Math.sin(az)*distance*Math.cos(alt),aim+Math.sin(alt)*distance,Math.cos(az)*distance*Math.cos(alt));
  camera.setViewOffset(viewport.clientWidth,viewport.clientHeight,0,current>=0?-viewport.clientHeight*.105:0,viewport.clientWidth,viewport.clientHeight);
  camera.lookAt(0,aim,0);renderer.render(scene,camera);if(repeat)wake()
 }
 function buttons(){for(const b of el.querySelectorAll('[data-ctl]')){const k=b.dataset.ctl;if(k in state){b.classList.toggle('on',state[k]);b.setAttribute('aria-pressed',String(state[k]))}}}
 function interact(){hint.hidden=true;spin=0;state.rotate=false;buttons()}
 function addZoom(k){zoom=bound(zoom*k,.6,3.15);wake()}
 function face(angle,y=.18){
  want=angle+Math.round((az-angle)/(2*pi))*2*pi;elev=y;
  if(elev<0&&current>=0)sceneMode(-1);wake()
 }
 function sceneMode(i){
  const reframe=(i<0)!==(current<0);
  current=i;el.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('on',+b.dataset.view===i));
  viewport.style.background=i<0?'':`center 56% / cover url("assets/bg${i}.webp")`;
  // The outdoor views share the exact same foreground. Keep the user's
  // framing and do not re-render their model when changing only the photo.
  hint.hidden=true;
  if(reframe)wake()
 }
 function download(){
  const photo=document.createElement('canvas'),ctx=photo.getContext('2d'),w=photo.width=canvas.width,h=photo.height=canvas.height;
  if(current>=0){
    if(!images[current].naturalWidth)return notify('场景正在载入');
    const d=Math.max(w,h);ctx.drawImage(images[current],(w-d)*.5,(h-d)*.56,d,d)
  }else{const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#fff');g.addColorStop(1,'#dce0e5');ctx.fillStyle=g;ctx.fillRect(0,0,w,h)}
  ctx.drawImage(canvas,0,0);
  const a=document.createElement('a');a.download=c.model+'-3D.jpg';a.href=photo.toDataURL('image/jpeg',.96);a.click()
 }
 function toggle(key){
  if(key==='save')return download();
  if(key==='glb'){
   try{
    const a=document.createElement('a'),url=URL.createObjectURL(toGLB(model));
    a.download=c.model+'.glb';a.href=url;document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),60000)
   }catch{notify('导出失败，请关闭其他页面后重试')}
   return
  }
  if(key==='plus'||key==='minus')return addZoom(key==='plus'?1.22:1/1.22);
  const next=!state[key];interact();
  if(key==='reset'||key==='bottom'){
    state.left=state.right=state.hood=false;zoom=1;
    if(key==='bottom')face(0,-1.565);else face(photos.left?-.79:-pi+.79,.295)
  }else{
    state[key]=next;
    if(next&&key!=='rotate')face(key==='left'?-.51:key==='right'?-pi+.51:-1.1,key==='hood'?.67:.37)
  }
  buttons();wake()
 }
 el.querySelectorAll('[data-ctl]').forEach(b=>b.onclick=()=>toggle(b.dataset.ctl));
 el.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{
   const i=+b.dataset.view;
   if(current<0&&i>=0){
    if(elev<.034||Math.abs(elev-.295)<.01)elev=.19;
    if(zoom===1)zoom=.95
   }else if(current>=0&&i<0&&zoom===.95){zoom=1;if(Math.abs(elev-.19)<.01)elev=.295}
   sceneMode(i)
 });
 el.querySelectorAll('[data-pose]').forEach(b=>b.onclick=()=>{interact();zoom=1;const k=b.dataset.pose;face(({left:0,right:-pi,front:-pi/2,rear:pi/2,top:0,bottom:0})[k],k==='top'?1.565:k==='bottom'?-1.565:.04)});
 if(ui.capture)$('#addView').onclick=ui.capture;
 let travel=0;
 setTimeout(()=>hint.hidden=true,2600);
 const delta=()=>{const [a,b]=pointers.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0};
 canvas.onpointerdown=e=>{interact();travel=0;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{
  const pt=pointers.get(e.pointerId);if(!pt)return;
  const prev=delta(),dx=e.clientX-pt.x,dy=e.clientY-pt.y;travel+=Math.abs(dx)+Math.abs(dy);
  pt.x=e.clientX;pt.y=e.clientY;
  if(pointers.size===2&&prev){addZoom(delta()/prev);spin=0}
  else if(pointers.size===1){want-=dx*5.2/canvas.clientWidth;elev=bound(elev+dy*2.25/canvas.clientHeight,current>=0?.034:-1.56,1.56);spin=reduced?0:bound(-dx*.002,-.044,.044)}
  wake()
 };
 canvas.onpointercancel=()=>{pointers.clear();spin=0};
 canvas.onpointerup=e=>{
  if(pointers.size===1&&travel<6){
   const rect=canvas.getBoundingClientRect(),ray=new T.Raycaster();
   ray.setFromCamera({x:(e.clientX-rect.left)*2/rect.width-1,y:1-(e.clientY-rect.top)*2/rect.height},camera);
   const hit=ray.intersectObject(model.root,true)[0];
   if(hit){let o=hit.object;while(o&&o!==model.root){
     if(o===model.hood){toggle('hood');break}
     if(model.doors.includes(o)){toggle(o===model.doors[0]?'left':'right');break}o=o.parent
   }}
  }
  pointers.delete(e.pointerId);if(pointers.size)travel=20;wake()
 };
 canvas.onwheel=e=>{e.preventDefault();addZoom(Math.exp(-e.deltaY*.001))};
 canvas.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();interact();want+=(e.key==='ArrowRight'?.38:e.key==='ArrowLeft'?-.38:0);
   elev=bound(elev+(e.key==='ArrowUp'?.136:e.key==='ArrowDown'?-.136:0),current>=0?.034:-1.56,1.56);wake()
 };
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true;cancelAnimationFrame(raf);raf=0});
 canvas.addEventListener('webglcontextrestored',()=>{contextLost=false;fit()});

 if(ui.preview){
  viewport.querySelector('.tools')?.remove();
  for(const item of Array.from(el.children))if(item!==viewport)item.remove();
  hint.remove()
 }
 const ro=new ResizeObserver(fit);ro.observe(viewport);fit();
 return ()=>{stopped=true;cancelAnimationFrame(raf);ro.disconnect();const mats=new Set();scene.traverse(o=>{o.geometry?.dispose();if(o.material)mats.add(o.material)});for(const m of mats){m.map?.dispose();m.dispose()}renderer.dispose();renderer.forceContextLoss()}
}
