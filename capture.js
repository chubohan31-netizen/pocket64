import {fromFile,readImage,resize} from './data.js';
import {directions,names,hints,ready,needed,counts,preview,asCanvas} from './angles.js';
import {isolate,fromMask,layers,segment,studioFrame,trimCut,releaseLayers,standRegion,isolateCar} from './photo.js';
import {inspect,groupShots,shortlist} from './recognize.js';

const sequence=['left','top','rear','right','front'];
function nextSlot(c){
 const need=!c.cuts.left&&!c.cuts.right?'left':!c.cuts.top?'top':!c.cuts.rear&&!c.cuts.front?'rear':null;
 return need||sequence.find(k=>!c.cuts[k])
}

const clamp=(v,l,h)=>Math.max(l,Math.min(h,v));
const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
export async function photo(src){
 const original=typeof src==='string'?src:(await fromFile(src)).image;
 const r=await isolate(original),body=trimCut(r);
 if(body.width<24||body.height<24)throw Error('车身太小，请靠近后重拍。');
 try{return {original,r,cut:body.toDataURL('image/png'),...inspect(body)}}
 finally{body.width=1}
}
const badge=(icon,n,on)=>`<span class="dot${on?' yes':''}">${on?icon('check'):n}</span>`;
export function capture(root,c,ui,batch=[]){
 const {icon,notify,ask,save}=ui;
 const draft={...c,cuts:{...c.cuts},photos:{...c.photos},masks:{...c.masks},turn:{...c.turn}};
 let slot=nextSlot(draft)||c.coverKey||'left',busy=false,closed=false,coverKey=c.coverKey;
 let display=!batch.length&&ready(draft),dispose,manual=false,notice='';
 function stopPreview(){
  dispose?.();dispose=null;
  $('#scanPreview')?.replaceChildren()
 }
 const $=s=>root.querySelector(s);
 root.innerHTML=`<div class="captureBody column">
 <div class="scanHeading"><strong id="step"></strong><small id="total"></small><button id="baseSlot" type="button" class="minor" aria-label="底盘，可选"></button><button id="review" class="minor" hidden>看 3D</button></div>
 <div id="scanSlots"></div>
 <div id="scanPreview"></div>
 <p class="minor" id="scanHint"></p>
 <div class="flex" id="scanOps"><button class="primary fill" id="files">${icon('images')}批量选图</button><button class="soft fill" id="take">${icon('camera')}拍照</button></div>
 <div class="flex wrap" id="slotActions"><label class="minor changeSlot">调整角度 ${icon('chevron-down')}<select id="toSlot" aria-label="调整照片所属角度">${directions.map(k=>`<option value="${k}">${names[k]}</option>`).join('')}</select></label>
 <button class="minor" id="turnSlot">调转车头</button><button class="minor" id="brushSlot">修边</button><button class="minor" id="toCover">设为封面</button><button class="red" id="removeSlot">移除</button></div>
 <p id="scanState" data-model-progress class="minor" role="status"></p><button hidden id="retryBatch" class="primary">重新载入并继续抠图</button><button id="finishScan" class="black"></button>
 <input id="scanFile" type="file" accept="image/*" multiple hidden><input id="scanCamera" type="file" accept="image/*" capture="environment" hidden>
 </div><div hidden id="maskEditor"></div>`;
 async function modelPreview(){
  const panel=document.createElement('div');
  panel.className='quickPreview';
  panel.innerHTML=`<div class="column">${icon('loader-circle','loader')}<span>正在对齐轮廓和涂装</span></div>`;
  $('#scanPreview').replaceChildren(panel);
  try{
   const {showCar}=await import('./car.js');
   if(!panel.isConnected||closed)return;
   const close=await showCar(panel,draft,{icon,notify,preview:true});
   if(!panel.isConnected||closed){close?.();return}
   dispose=close;
   $('#step').textContent='3D 预览'
  }catch{
   if(!panel.isConnected||closed)return;
   display=false;notice='当前设备无法预览 3D，可以先保存照片。';render()
  }
 }
 function render(){
  if(closed)return;
  stopPreview();
  const filled=counts(draft),has=!!draft.cuts[slot],ok=ready(draft);
  display=display&&ok;
  $('#step').textContent=display?'正在建模':has?names[slot]+'抠图':'拍摄'+names[slot];
  $('#total').textContent=filled?filled+' 个角度':'';
  const base=$('#baseSlot');
  base.textContent=draft.cuts.bottom?'底盘 ✓':'底盘可选';
  base.setAttribute('aria-pressed',String(!display&&slot==='bottom'));
  base.onclick=()=>{manual=true;slot='bottom';display=false;notice='';render()};
  $('#review').hidden=!ok||display;
  $('#scanSlots').innerHTML=sequence.map((key,i)=>`<button data-angle="${key}" class="${!display&&key===slot?'active':''}" aria-pressed="${!display&&key===slot}">${draft.cuts[key]?`<img src="${draft.cuts[key]}" alt="">`:icon('plus')}<span>${names[key]}</span>${draft.cuts[key]?badge(icon,i+1,true):''}</button>`).join('');
  for(const b of root.querySelectorAll('[data-angle]'))b.onclick=()=>{manual=true;slot=b.dataset.angle;display=false;notice='';render()};
  const panel=$('#scanPreview');
  panel.classList.toggle('solid',display);
  if(display)modelPreview();
  else panel.innerHTML=has?`<img src="${draft.cuts[slot]}" alt="${names[slot]}抠图" class="${draft.turn[slot]?'turned':''}">`:`<div class="column">${icon('scan-line')}<strong>${names[slot]}</strong></div>`;
  const next=nextSlot(draft);
  $('#scanHint').textContent=display?'拖动看车，轻点车门或引擎盖试试开合。':hints[slot];
  $('#toSlot').value=slot;$('#slotActions').hidden=!has||display;$('#turnSlot').hidden=!['top','bottom'].includes(slot);
  $('#toCover').hidden=slot===coverKey;$('#brushSlot').hidden=!draft.photos[slot];
  $('#take').innerHTML=icon('camera')+(display&&next?'补拍'+names[next]:has?'重拍'+names[slot]:'拍'+names[slot]);
  $('#scanOps').hidden=display&&!next;
  $('#files').className=display?'soft fill':'primary fill';
  $('#scanState').textContent=notice||(ok?(display?'已自动匹配，点上方照片可调整。':'点「看 3D」预览，或选择照片修边。'):'建模还需'+needed(draft)+'。可一次选完，不用排序。');
  $('#finishScan').textContent=c.owner?(ok?'保存并查看 3D':'保存照片'):(ok?'下一步 · 填写收藏信息':'先用照片入库');
  $('#finishScan').disabled=!draft.cut&&!filled
 }
 $('#review').onclick=()=>{display=true;manual=false;slot=nextSlot(draft)||slot;notice='';render()};
 function lock(on,text){
  busy=on;
  for(const b of root.querySelectorAll('.captureBody button, .captureBody select'))b.disabled=on;
  if(text)$('#scanState').textContent=text
 }
 function assign(key,s){
  draft.cuts[key]=s.cut;draft.photos[key]=s.original;draft.masks[key]=s.matte||s.r?.alpha.toDataURL('image/png');
  draft.turn[key]=['top','bottom'].includes(key)?s.turn||0:0;
  if(s.r&&(!draft.cut||coverKey===key))setCover(key,s.r);
  draft.marks=undefined
 }
 function setCover(key,r){
  coverKey=key;
  draft.original=draft.photos[key];draft.cut=draft.cuts[key];draft.matte=draft.masks[key];draft.ratio=4/3;draft.scene=false;draft.version=3;
  draft.image=studioFrame(r)
 }
 // Old single-view covers can include a wide plinth, which made a
 // frontal photo look like a side view. Recover it in the draft before
 // matching new pictures. The saved car changes only on explicit save.
 async function revisitCover(){
  if(!draft.cut||!draft.original||draft.marks||ready(draft)||(!coverKey&&counts(draft)))return false;
  const previous=coverKey;
  if(previous&&draft.cuts[previous]!==draft.cut)return false;
  const body=await asCanvas(draft.cut);
  const stand=standRegion(body);
  if(!stand&&previous)return false;
  let r;
  try{
   if(stand){
    const old=await fromMask(draft.original,draft.matte);
    r=await isolateCar(old);
    if(r===old)return false
   }
   const hint=inspect(r?trimCut(r):body),key=hint.slot;
   if(hint.scores[key]<.62||(previous!==key&&draft.cuts[key]))return false;
   const update={...hint,original:draft.original,cut:r?preview(r).cut:draft.cut,matte:r?r.alpha.toDataURL('image/png'):draft.matte,r:null};
   if(previous&&key!==previous){
    for(const obj of [draft.cuts,draft.photos,draft.masks,draft.turn])delete obj[previous]
   }
   coverKey=key;
   assign(key,update);
   if(r){
    draft.matte=draft.masks[key];draft.cut=draft.cuts[key];
    if(!draft.scene)setCover(key,r)
   }
   return true
  }finally{if(r)releaseLayers(r)}
 }
 async function accept(list,auto){
  if(!list.length||busy||closed)return;
  const entries=Array.from(list),multi=entries.length>1;
  const fixed=!auto&&!multi&&(manual||!!draft.cuts[slot]);
  if(fixed&&draft.cuts[slot]&&!await ask('替换'+names[slot]+'照片？','替换','保存前仍可关闭本页放弃修改。'))return;
  if(closed)return;
  stopPreview();notice='';let pending=[];
  $('#step').textContent='自动匹配中';
  $('#scanHint').textContent='正在按角度挑选清晰的照片…';
  $('#slotActions').hidden=true;
  const retry=$('#retryBatch');retry.hidden=true;retry.onclick=null;
  let failed=0;
  // Compare only retained sources. The shortlist has at most twelve items.
  try{
   for(const [i,file] of entries.entries()){
    if(closed)return;
    lock(true,'照片只在本机处理，首次使用需下载识别模型。');
    $('#scanPreview').innerHTML=`<div class="column">${icon('loader-circle','loader')}<span>提取车身 ${i+1} / ${entries.length}</span></div>`;
    let s;
    try{
     const original=(await fromFile(file)).image;
     if(closed)return;
     if(!fixed&&pending.some(item=>item.original===original))continue;
     s=await photo(original)
    }catch(e){
     if(closed)return;
     if(e.setupFailed){
      notice=e.message;
      retry.hidden=false;
      retry.onclick=()=>accept(entries,auto);
      return
     }
     if(multi){failed++;continue}
     const original=(await fromFile(file)).image;
     const r=await repair(original,null);
     if(!r||closed)return;
     s={original,r,cut:preview(r).cut,...inspect(trimCut(r))}
    }
    if(closed)return;
    // Retain compressed data only. Six full-resolution canvas stacks can
    // exceed a phone's memory budget before the renderer even starts.
    const matte=s.r.alpha.toDataURL('image/png');
    releaseLayers(s.r);
    const item={...s,r:null,matte};
    pending=fixed?[item]:shortlist(pending,item)
   }
   if(closed)return;
   const repaired=!fixed&&pending.length>0&&await revisitCover().catch(()=>false);
   if(closed)return;
   const matched=fixed?[[slot,pending[0]]]:groupShots(pending,draft.cuts);
   const ignored=entries.length-failed-matched.length;
   if(fixed&&Object.entries(draft.cuts).some(([k,v])=>k!==slot&&v===pending[0].cut)){
    notice='这张照片已经在另一个角度使用，请换一张。';return
   }
   for(const [key,s] of matched)assign(key,s);
   if(matched.length||repaired){
    const key=(!draft.cut||(!c.owner&&auto))?['left','right','front','rear','top','bottom'].find(k=>draft.photos[k]):coverKey;
    if(key&&draft.photos[key]&&(!draft.cut||key!==coverKey||matched.some(([k])=>k===key))){const r=await fromMask(draft.photos[key],draft.masks[key]);setCover(key,r);releaseLayers(r)}
    slot=nextSlot(draft)||coverKey||matched[0][0];
    manual=false
   }
   display=ready(draft);
   const summary=[];
   if(repaired)summary.push('已重新识别原封面');
   if(matched.length)summary.push('已匹配 '+matched.length+' 个角度');
   if(ignored)summary.push('跳过 '+ignored+' 张重复或不明确的照片');
   if(failed)summary.push(failed+' 张未能提取车身');
   if(summary.length&&(multi||auto||ignored||failed||repaired)){
    if(!ready(draft))summary.push('建模还需'+needed(draft));
    notice=summary.join('，')+'。'
   }
  }catch(e){notice=e.message||'读取失败，请用 JPEG 或 PNG。'}
  finally{if(!closed){lock(false);render()}}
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
 return ()=>{closed=true;stopPreview()}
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
