import {fromFile,readImage,resize} from './data.js';
import {directions,names,hints,ready,needed,counts,preview} from './angles.js';
import {isolate,fromMask,layers,segment,studioFrame,trimCut} from './photo.js';
import {suggest} from './measure.js';

const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
export async function photo(src){
 const original=typeof src==='string'?src:(await fromFile(src)).image;
 const r=await isolate(original),body=trimCut(r);
 return {original,r,cut:body.toDataURL('image/png'),slot:suggest(body)}
}
const badge=(icon,n,on)=>`<span class="dot${on?' yes':''}">${on?icon('check'):n}</span>`;
export function capture(root,c,ui,batch=[]){
 const {icon,notify,ask,save}=ui;
 const draft={...c,cuts:{...c.cuts},photos:{...c.photos},masks:{...c.masks},turn:{...c.turn}};
 let slot=directions.find(k=>!draft.cuts[k])||'left',busy=false,closed=false,coverKey=c.coverKey;
 const $=s=>root.querySelector(s);
 root.innerHTML=`<div class="captureBody column">
 <div class="between"><strong id="step"></strong><small id="total"></small></div>
 <div id="scanSlots"></div>
 <div id="scanPreview"></div>
 <p class="minor" id="scanHint"></p>
 <div class="flex" id="scanOps"><button class="primary fill" id="take">${icon('camera')}拍照</button><button class="soft fill" id="files">${icon('images')}从相册选</button></div>
 <div class="flex wrap" id="slotActions"><label class="minor changeSlot">调整角度 ${icon('chevron-down')}<select id="toSlot" aria-label="调整照片所属角度">${directions.map(k=>`<option value="${k}">${names[k]}</option>`).join('')}</select></label>
 <button class="minor" id="turnSlot">调转车头</button><button class="minor" id="brushSlot">修边</button><button class="minor" id="toCover">设为封面</button><button class="red" id="removeSlot">移除</button></div>
 <p id="scanState" class="minor" role="status"></p><button id="finishScan" class="black"></button>
 <input id="scanFile" type="file" accept="image/*" multiple hidden><input id="scanCamera" type="file" accept="image/*" capture="environment" hidden>
 </div><div hidden id="maskEditor"></div>`;
 function render(){
  if(closed)return;
  const filled=counts(draft),has=!!draft.cuts[slot];
  $('#step').textContent=ready(draft)?'可以重建 3D':'拍摄同一辆小车';
  $('#total').textContent=filled+' / 6 个角度';
  $('#scanSlots').innerHTML=directions.map((key,i)=>`<button data-angle="${key}" class="${key===slot?'active':''}" aria-pressed="${key===slot}">${draft.cuts[key]?`<img src="${draft.cuts[key]}" alt="">`:icon('plus')}<span>${names[key]}</span>${draft.cuts[key]?badge(icon,i+1,true):''}</button>`).join('');
  for(const b of root.querySelectorAll('[data-angle]'))b.onclick=()=>{slot=b.dataset.angle;render()};
  $('#scanPreview').innerHTML=has?`<img src="${draft.cuts[slot]}" alt="${names[slot]}抠图" class="${draft.turn[slot]?'turned':''}">`:`<div class="column">${icon('scan-line')}<strong>${names[slot]}</strong></div>`;
  $('#scanHint').textContent=hints[slot];
  $('#toSlot').value=slot;$('#slotActions').hidden=!has;$('#turnSlot').hidden=!['top','bottom'].includes(slot);
  $('#toCover').hidden=slot===coverKey;$('#brushSlot').hidden=!draft.photos[slot];
  $('#scanState').textContent=ready(draft)?'检查照片角度是否对应。补齐其余视角，可减少未拍到的区域。':'建模还需要'+needed(draft)+'。可先存照片，稍后补拍。';
  $('#finishScan').textContent=c.owner?(ready(draft)?'保存并查看 3D':'保存照片'):(ready(draft)?'下一步 · 查看车模':'先用照片入库');
  $('#finishScan').disabled=!draft.cut&&!counts(draft)
 }
 function lock(on,text){
  busy=on;
  for(const b of root.querySelectorAll('.captureBody button, .captureBody select'))b.disabled=on;
  if(text)$('#scanState').textContent=text
 }
 function assign(key,s){
  draft.cuts[key]=s.cut;draft.photos[key]=s.original;draft.masks[key]=s.r.alpha.toDataURL('image/png');draft.turn[key]=0;
  if(!draft.cut||coverKey===key)setCover(key,s.r);
  draft.marks=undefined
 }
 function setCover(key,r){
  coverKey=key;
  draft.original=draft.photos[key];draft.cut=draft.cuts[key];draft.matte=draft.masks[key];draft.ratio=4/3;draft.scene=false;draft.version=3;
  draft.image=studioFrame(r)
 }
 async function accept(list,auto){
  if(!list.length||busy)return;
  const entries=Array.from(list);
  const slots=directions.filter(k=>!draft.cuts[k]);
  if(!auto&&entries.length===1&&draft.cuts[slot]&&!await ask('替换'+names[slot]+'照片？','替换','保存前仍可关闭本页放弃修改。'))return;
  if(entries.length>1&&entries.length>slots.length){notify('可再添加 '+slots.length+' 个角度，请减少所选照片');return}
  const pending=[];
  try{
   for(const [i,file] of entries.entries()){
    if(closed)return;
    lock(true,'正在本机抠车 '+(i+1)+' / '+entries.length+'，首次使用需要下载识别模型…');
    $('#scanPreview').innerHTML=`<div class="column">${icon('loader-circle','loader')}<span>提取车身 ${i+1} / ${entries.length}</span></div>`;
    let s;
    try{s=await photo(file)}catch(e){
     const original=(await fromFile(file)).image;
     const r=await repair(original,null);
     if(!r||closed)continue;
     s={original,r,cut:preview(r).cut,slot:suggest(trimCut(r))}
    }
    if(closed)return;
    let key=!auto&&entries.length===1?slot:s.slot;
    if(auto&&entries.length===1&&!s.slot)key='left';
    if((auto||entries.length>1)&&draft.cuts[key]){pending.push(s);continue}
    assign(key,s);slot=key;
   }
   for(const s of pending){
    const next=directions.find(k=>!draft.cuts[k]);if(next){assign(next,s);slot=next}
   }
   if(!c.owner&&draft.photos.left&&auto)setCover('left',await fromMask(draft.photos.left,draft.masks.left));
   if(entries.length>1)slot=draft.cuts.left?'left':slot;
  }catch(e){notify(e.message||'图片读取失败，请用 JPEG 或 PNG。')}
  finally{if(!closed){lock(false);render();if(entries.length>1)$('#scanState').textContent='已按画面初分角度，请逐张核对。点「调整角度」可以交换位置。'}}
 }
 function repair(original,mask){
  return new Promise(resolve=>{
   $('.captureBody').hidden=true;$('#maskEditor').hidden=false;
   const finish=r=>{if(!closed){$('.captureBody').hidden=false;$('#maskEditor').hidden=true;$('#maskEditor').replaceChildren()}resolve(r)};
   editMask($('#maskEditor'),original,mask,icon,finish,notify).catch(e=>{notify(e.message);finish(null)})
  })
 }
 $('#turnSlot').onclick=()=>{draft.turn[slot]=draft.turn[slot]?0:1;draft.marks=undefined;render()};
 $('#brushSlot').onclick=async()=>{
  const k=slot;const r=await repair(draft.photos[k],draft.masks[k]);if(!r||closed)return;
  const cut=preview(r).cut;
  if(cut!==draft.cuts[k]){
    const turn=draft.turn[k];assign(k,{original:draft.photos[k],cut,r});draft.turn[k]=turn
  }
  render()
 };
 $('#toCover').onclick=async()=>{const k=slot;setCover(k,await fromMask(draft.photos[k],draft.masks[k]));render();notify('已设为封面')};
 $('#toSlot').onchange=e=>{
   const key=e.target.value;
   for(const obj of [draft.cuts,draft.photos,draft.masks,draft.turn])[obj[key],obj[slot]]=[obj[slot],obj[key]];
   if(coverKey===slot)coverKey=key;else if(coverKey===key)coverKey=slot;
   slot=key;draft.marks=undefined;render()
 };
 $('#removeSlot').onclick=async()=>{
   if(!await ask('移除'+names[slot]+'照片？','移除','已选封面仍会保留。'))return;
   for(const obj of [draft.cuts,draft.photos,draft.masks,draft.turn])delete obj[slot];
   if(coverKey===slot)coverKey=null;draft.marks=undefined;render()
 };
 $('#finishScan').onclick=async()=>{
   if(busy)return;
   lock(true,'正在整理视图…');
   try{await save({...draft,coverKey})}catch(e){if(!closed)lock(false,e.message)}
 };
 $('#files').onclick=()=>$('#scanFile').click();$('#take').onclick=()=>$('#scanCamera').click();
 for(const el of [$('#scanFile'),$('#scanCamera')])el.onchange=()=>{
  const list=[...el.files];el.value='';accept(list,false)
 };
 render();if(batch.length)accept(batch,true);
 return ()=>{closed=true}
}
export async function editMask(root,src,maskURL,icon,finish,notify){
 const raw=resize(await readImage(src),1800);
 const mask=make(raw.width,raw.height),m=mask.getContext('2d',{willReadFrequently:true});
 if(maskURL)m.drawImage(await readImage(maskURL),0,0,mask.width,mask.height);
 else m.fillRect(0,0,mask.width,mask.height);
 root.innerHTML=`<div class="column cutEditor">
 <div class="between"><button class="minor" id="abortMask">取消</button><strong>修整抠图</strong><button class="black" id="useMask">完成</button></div>
 <canvas aria-label="涂抹或框选车身" width="960" height="870"></canvas>
 <div class="switch">${[['box','框选'],['erase','擦除'],['paint','补回'],['pan','移动']].map(([k,v])=>`<button data-brush="${k}">${v}</button>`).join('')}</div>
 <div class="flex"><button id="undoMask" class="round" aria-label="撤销">${icon('rotate-ccw')}</button><label class="field fill">笔刷大小<input id="brushWidth" type="range" min="3" max="68" value="17"></label><button id="mag" class="round" aria-label="放大">${icon('zoom-in')}</button><button id="shrink" class="round" aria-label="缩小">${icon('zoom-out')}</button></div>
 <small role="status" id="maskTip"></small>
 </div>`;
 const $=s=>root.querySelector(s),canvas=$('canvas'),g=canvas.getContext('2d'),undo=[];
 const layer=make(raw.width,raw.height),cut=layer.getContext('2d');
 let mode,scale=Math.min(950/raw.width,860/raw.height),ox=(960-raw.width*scale)/2,oy=(870-raw.height*scale)/2,prev,start,busy=false;
 function choose(k){
  mode=k;for(const b of root.querySelectorAll('[data-brush]'))b.classList.toggle('on',b.dataset.brush===k);
  $('#maskTip').textContent=({box:'拖一个框包住整辆车，松手后重新抠图。',erase:'擦掉残留背景。可放大后修整轮圈。',paint:'涂抹补回遗漏的细节。',pan:'拖动查看放大后的照片。'})[k]
 }
 function draw(){
  g.fillStyle='#24262d';g.fillRect(0,0,960,870);g.save();g.translate(ox,oy);g.scale(scale,scale);
  g.globalAlpha=.24;g.drawImage(raw,0,0);g.globalAlpha=1;
  cut.globalCompositeOperation='copy';cut.drawImage(raw,0,0);
  cut.globalCompositeOperation='destination-in';cut.drawImage(mask,0,0);
  g.drawImage(layer,0,0);
  if(mode==='box'&&start&&prev){g.strokeStyle='white';g.lineWidth=3/scale;g.strokeRect(...start,prev[0]-start[0],prev[1]-start[1])}
  g.restore();$('#undoMask').disabled=!undo.length
 }
 const zoom=f=>{const next=clamp(scale*f,Math.min(950/raw.width,860/raw.height),10);ox=480+(ox-480)*next/scale;oy=435+(oy-435)*next/scale;scale=next;draw()};
 const coords=e=>{const q=canvas.getBoundingClientRect();return [((e.clientX-q.left)*960/q.width-ox)/scale,((e.clientY-q.top)*870/q.height-oy)/scale]};
 for(const b of root.querySelectorAll('[data-brush]'))b.onclick=()=>choose(b.dataset.brush);
 $('#mag').onclick=()=>zoom(1.6);$('#shrink').onclick=()=>zoom(1/1.6);
 $('#undoMask').onclick=()=>{if(undo.length)m.putImageData(undo.pop(),0,0);draw()};
 canvas.onpointerdown=e=>{
  if(busy||prev)return;canvas.setPointerCapture(e.pointerId);prev=start=coords(e);
  if(mode!=='pan'){if(undo.length===4)undo.shift();undo.push(m.getImageData(0,0,mask.width,mask.height))}
  canvas.onpointermove(e)
 };
 canvas.onpointermove=e=>{
  if(!prev||busy)return;const p=coords(e);
  if(mode==='erase'||mode==='paint'){
   m.globalCompositeOperation=mode==='erase'?'destination-out':'source-over';m.lineCap='round';
   m.lineWidth=+$('#brushWidth').value*960/canvas.clientWidth/scale;m.beginPath();m.moveTo(...prev);m.lineTo(p[0]+.01,p[1]);m.stroke()
  }
  if(mode==='pan'){ox+=(p[0]-prev[0])*scale;oy+=(p[1]-prev[1])*scale}else prev=p;
  draw()
 };
 canvas.onpointercancel=()=>{prev=start=null;draw()};
 canvas.onpointerup=async()=>{
  if(mode==='box'&&prev){
   const [x,y]=start.map((t,i)=>Math.max(0,Math.min(t,prev[i]))),w=Math.min(raw.width,Math.max(start[0],prev[0]))-x,h=Math.min(raw.height,Math.max(start[1],prev[1]))-y;
   if(w>12&&h>12){
    busy=true;$('#maskTip').textContent='正在按框选范围提取车身…';
    try{const out=await segment(raw,{x,y,w,h});m.globalCompositeOperation='source-over';m.clearRect(0,0,mask.width,mask.height);m.drawImage(out.alpha,0,0);choose('erase')}
    catch{notify('请重新框选，或手动修边。')}finally{busy=false}
   }
  }
  prev=start=null;draw()
 };
 $('#abortMask').onclick=()=>finish(null);
 $('#useMask').onclick=async()=>{
  if(busy)return;
  try{
   const r=layers(raw,mask);
   if(!maskURL&&r.box.w>=raw.width-1&&r.box.h>=raw.height-1){
    notify('请先用框选圈住小车，或用擦除修整背景。');return
   }
   await finish(r)
  }catch(e){notify(e.message)}
 };
 choose(maskURL?'erase':'box');draw()
}
