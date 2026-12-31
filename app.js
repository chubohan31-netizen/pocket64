import {parseView,makeBoard,unpack} from './public-view.js';
import {directions,ready,counts,needed,names} from './angles.js';
import icons from './assets/icons.js';
import {request,proof,examples,publicItem as publicRecord,shapes,cats,scenes,records,amount,download,dateNow,fromFile,readImage,resize} from './data.js';
const publicItem=o=>parseView(publicRecord(o));
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)],sheet=$('#sheet');
const esc=v=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
const icon=(id,c='')=>`<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${icons[id]||''}</svg>`;
const btn=(act,txt='',svg='',c='soft',id='',label=txt)=>`<button type="button" class="${c}" data-act="${act}" data-id="${esc(id)}" aria-label="${esc(label)}" title="${esc(label)}">${svg?icon(svg):''}${esc(txt)}</button>`;
const submit=t=>`<button class="primary" type="submit">${t}</button>`;
const ava=n=>`<img alt="" class="avatar" src="assets/s${(Number(n)||0)+1}.webp">`;
const field=(title,name,value='',opts='')=>`<label class="field">${title}<input name="${name}" value="${esc(value)}" ${opts}></label>`;
const select=(title,name,options,v)=>`<label class="field">${title}<div class="choice"><select name="${name}">${Object.entries(options).map(([k,l])=>`<option value="${k}" ${k===v?'selected':''}>${l}</option>`).join('')}</select>${icon('chevron-down')}</div></label>`;
const para=(title,name,value='',n=400)=>`<label class="field">${title}<textarea rows="3" name="${name}" maxlength="${n}">${esc(value)}</textarea></label>`;
const bad='<p class="error" role="alert"></p>',loading=`<div class="empty column">${icon('loader-circle','loader')}正在加载…</div>`;
const clip=(x,l,h)=>Math.max(l,Math.min(h,x));
const nav={hall:['分享大厅','compass'],garage:['我的车库','car-front'],studio:['场景工坊','wand-sparkles'],likes:['我的喜欢','heart'],posts:['我的发布','send']};
const keyName='pocket64.login';
let sess=JSON.parse(localStorage.getItem(keyName)||'{}'),liked=new Set(sess.liked||[]),cars=[],feed=[],collection=[],visible=[],more=false,error='',busy=false,query='',filter='推荐',order='默认排序',page='hall',target=null,focusCar=null,dispose=null,back=null,afterLogin=null,seq=0,viewId=0,cols=0,msgTimer,filesAction;
let owner=()=>sess.user?.id||'guest';
const find=id=>[...cars,...collection,...feed,...examples,...visible].find(c=>c.id===id);
const who=c=>c.author&&c.author===sess.user?.id;
function notify(t){
 const el=$('#toast');clearTimeout(msgTimer);el.textContent=t;
 if(el.showPopover){el.setAttribute('popover','manual');if(!el.matches(':popover-open'))el.showPopover()}
 el.classList.add('show');msgTimer=setTimeout(()=>{el.classList.remove('show');if(el.hidePopover)el.hidePopover()},2900)
}
function clean(){dispose?.();dispose=null;back=null;viewId++}
function modal(title,html,cls='',prev=null){
 clean();back=prev;sheet.className=cls;sheet.innerHTML=`<div class="bar">${prev?btn('back','','chevron-left','round','','返回'):''}<h2 class="fill cut" id="sheetTitle">${esc(title)}</h2>${btn('dismiss','','x','round','','关闭')}</div>${html}`;
 if(!sheet.open)sheet.showModal();sheet.scrollTop=0;return viewId
}
function dismiss(){clean();sheet.close();sheet.replaceChildren()}
sheet.oncancel=e=>{e.preventDefault();back?back():dismiss()};
sheet.onclick=e=>{if(e.target===sheet){let r=sheet.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss()}};
function ask(q,label,desc=''){return new Promise(resolve=>{
 const d=$('#confirm');d.innerHTML=`<h3 id="question">${esc(q)}</h3><p class="minor" style="margin-top:9px">${esc(desc)}</p><form class="flex" method="dialog"><button class="soft fill" value="no">取消</button><button class="primary fill" value="yes">${label}</button></form>`;d.returnValue='';d.onclose=()=>resolve(d.returnValue==='yes');d.showModal();
})}
function api(route,obj={}){return request(route,{...obj,key:sess.key})}
function remember(o){sess=o;liked=new Set(o.liked||[]);localStorage.setItem(keyName,JSON.stringify(o))}
async function loadCars(){cars=(await records.all()).filter(c=>c.owner===owner()).sort((a,b)=>b.created-a.created)}
function header(){
 const user=sess.user;
 const tab=k=>btn('go',nav[k][0],nav[k][1],page===k?'on':'',k);
 $('#side').innerHTML=`<button class="brand" data-act="go" data-id="hall"><img src="assets/mark.svg" alt="">口袋车库</button><nav aria-label="主导航">${Object.keys(nav).map(tab).join('')}</nav>${btn('add','拍照入库','camera','primary capture')}<button class="profile" data-act="profile">${user?ava(user.avatar):icon('circle-user-round')}<span class="fill">${user?esc(user.nick):'登录 / 注册'}<small>${user?'@'+esc(user.login):'管理我的账号'}</small></span>${icon('chevron-right')}</button>`;
 $('#tabs').innerHTML=['hall','garage','studio','likes'].map(tab).join('')+`<button data-act="profile">${user?ava(user.avatar):icon('circle-user-round')}我的</button>`;
 const search=`<label class="search">${icon('search')}<input type="search" id="search" autocomplete="off" aria-label="搜索" placeholder="搜索车模、品牌、车友" value="${esc(query)}"><kbd class="desktop">/</kbd></label>`;
 const narrow=matchMedia('(max-width:899px)').matches,searchable=page!=='studio';
 $('#top').innerHTML=`${target?btn('go','','chevron-left','round','hall','返回大厅'):''}${!target&&page==='hall'?'<img class="mobile mark" src="assets/mark.svg" alt="口袋车库">':''}<h1 class="cut">${target?esc(target.nick):nav[page][0]}</h1>${searchable?(narrow?btn('showSearch','','search','round','','搜索'):search):''}${page==='garage'?btn('settings','','settings-2','round','','备份与恢复'):''}${btn('publish','发布作品','plus','black desktop')}${btn('add','拍照入库','camera','primary mobile')}`+(narrow&&searchable?`<div class="mobile-search" ${query?'':'hidden'}>${search}</div>`:'');
 $('#top').style.flexWrap=narrow?'wrap':'';const si=$('#search');if(si)si.oninput=()=>{query=si.value;gallery()};
}
function empty(title,desc,action='',text='',svg='car-front'){return `<div class="empty column">${icon(svg)}<h3>${esc(title)}</h3><p>${esc(desc)}</p>${action?btn(action,text,'','primary'):''}</div>`}
function scope(){
 const s=$('#scope');
 if(page==='studio'){s.innerHTML='';return}
 const mine=page==='garage',owned=cars.filter(a=>a.price!=null);
 const stat=mine?`<div class="stats"><div><small>收藏小车</small><strong>${cars.length} 辆</strong></div><div><small>模型品牌</small><strong>${new Set(cars.map(c=>c.brand.trim().toLowerCase()).filter(Boolean)).size} 个</strong></div><div><small>累计花费${owned.length!==cars.length?'（已记价）':''}</small><strong>${amount(owned.reduce((a,c)=>a+c.price,0))}</strong></div></div>`:'';
 const tabs=mine?['全部',...new Set(cars.map(c=>c.brand).filter(Boolean))]:['推荐','最新',...cats.slice(0,6)];
 const albumButton=mine&&cars.length?btn('batch','相册建模','images','albumShortcut','','新车 · 批量选图建模'):'';
 const sorts=mine?['默认排序','入手时间','价格从高到低','价格从低到高']:['默认排序','最多喜欢','最近发布'];
 s.innerHTML=stat+`<div class="between"><div class="filters">${tabs.map(t=>btn('filter',t,'',t===filter?'on':'',t)).join('')}</div>${albumButton}<label class="sort">${icon('sliders-horizontal')}<span class="desktop">${order==='默认排序'?'排序':order}</span><select aria-label="排序">${sorts.map(t=>`<option ${t===order?'selected':''}>${t}</option>`).join('')}</select></label></div>`;
 $('.sort select').onchange=e=>{order=e.target.value;scope();gallery()}
}
const heart=c=>btn('heart',c.hearts?String(c.hearts):'喜欢','heart','heart '+(liked.has(c.id)?'on':''),c.id,liked.has(c.id)?'取消喜欢':'喜欢');
function card(c){
 const privateCar=!!c.owner;
 const has3d=ready(c)||!!c.board;
 if(privateCar&&!c.version)return `<article class="card"><button class="repairTile" data-act="detail" data-id="${c.id}">${unsolved.has(c.id)?icon('brush')+'修整抠图':icon('loader-circle','loader')+'正在提取车身'}</button><strong>${esc(c.model)}</strong></article>`;
 return `<article class="card"><div class="art" style="aspect-ratio:${clip(c.ratio,.72,1.53)}"><button class="cover${c.board?' hasBoard':''}" data-act="detail" data-id="${c.id}" aria-label="查看${esc(c.title||c.model)}"><img alt="${esc(c.model)}" src="${c.image}" loading="lazy"></button>${has3d||privateCar?`<button class="play3d" data-act="${has3d?'play':'batch'}" data-id="${c.id}" aria-label="${has3d?'3D 查看':'批量建模'} ${esc(c.model)}"><span>${has3d?icon('box')+'3D':icon('images')+'批量建模'}</span></button>`:''}</div>
 <button class="title" data-act="detail" data-id="${c.id}">${esc(c.title||c.model)}</button>
 <div class="between meta">${privateCar?`<small class="cut">${esc(c.brand||'1:64')} · ${amount(c.price)}</small>${btn('publish','','share','',c.id,'发布到大厅')}`:`<button class="owner" data-act="author" data-id="${c.id}">${ava(c.avatar)}<span class="cut">${esc(c.nick)}</span></button>${heart(c)}`}</div></article>`
}
function gallery(){
 if(page==='studio')return;
 const content=$('#content'),mine=page==='garage',local=page==='likes'||page==='posts';
 if(local&&!sess.user){content.innerHTML=empty('登录后查看'+nav[page][0],'只需要用户名和密码。','login','登录或注册','circle-user-round');return}
 const demos=[examples[0],examples[1],examples[3],examples[2],examples[11],examples[5],examples[4],examples[6],examples[7],examples[8],examples[10],examples[9]];
 let list=mine?[...cars]:page==='posts'?[...collection]:page==='likes'?[...collection,...demos.filter(c=>liked.has(c.id))]:target?.sample?demos.filter(c=>c.author===target.author):target?[...collection]:[...feed,...demos];
 if(filter==='最新'||order==='最近发布')list.sort((a,b)=>(b.created||0)-(a.created||0)||b.id.localeCompare(a.id,undefined,{numeric:true}));
 if(filter!=='最新'&&filter!=='推荐'&&filter!=='全部')list=list.filter(c=>(mine?c.brand:c.category)===filter);
 list=list.filter(c=>!localStorage.getItem('p64.hide.'+c.id));const term=query.toLowerCase().trim();
 if(term)list=list.filter(c=>[c.title,c.nick,c.model,c.brand,c.caption,c.category,'1:64'].join(' ').toLowerCase().includes(term));
 if(order==='最多喜欢')list.sort((a,b)=>b.hearts-a.hearts);
 if(order==='入手时间')list.sort((a,b)=>b.date.localeCompare(a.date));
 if(order.startsWith('价格'))list.sort((a,b)=>a.price==null?1:b.price==null?-1:(a.price-b.price)*(order.includes('从低')?1:-1));
 visible=list;
 const w=content.clientWidth;cols=mine&&list.length===1&&w<710?1:w>=1520?5:w>=1000?4:w>=710?3:2;
 const stacks=Array.from({length:cols},()=>[]),heights=stacks.map(()=>0);
 for(const c of list){const i=heights.indexOf(Math.min(...heights));stacks[i].push(card(c));heights[i]+=1/clip(c.ratio,.72,1.53)+.36+(c.title?.length>17?.07:0)}
 let no=busy&&!mine?loading:query||!['推荐','全部','最新'].includes(filter)?empty('没有匹配的小车','试试别的关键词或分类。','reset','清除筛选','search'):mine?empty('把第一辆小车放进车库','选同一辆车的多张照片，自动匹配角度。','batch','从相册批量建模'):page==='likes'?empty('还没有喜欢的作品','点一下爱心，把喜欢的车模收在这里。','go','逛逛大厅','heart'):empty('暂时没有公开作品','公开发布的作品会显示在这里。',target?'go':'publish',target?'返回大厅':'发布作品');
 content.innerHTML=(error&&!mine?`<div class="flex minor">${esc(error)} ${btn('refresh','重试','refresh-cw','')}</div>`:'')+(list.length?`<div class="gallery" style="--cols:${cols}">${stacks.map(s=>`<div class="stack">${s.join('')}</div>`).join('')}</div>`:no)+(!mine&&more?`<div class="note">${btn('more',busy?'正在载入…':'加载更多')}</div>`:'')+(mine?`<p class="note">${btn('import','导入车模文件','file-up','red')} ${btn('settings','备份与恢复','','minor')}<br>车库只存在本机浏览器，请定期备份。</p>`:list.some(c=>c.sample)?'<p class="note">大厅包含 AI 生成的 1:64 车模示例，详情中已标注。</p>':'');
 if(mine)queueMicrotask(migrate);
}
async function refresh(add=false){
 const id=++seq;error='';busy=true;
 if(page==='studio'||page==='garage'||target?.sample||(!sess.user&&['likes','posts'].includes(page))){busy=false;return gallery()}
 const group=page!=='hall'||target;
 try{
  const old=group?collection:feed, before=add?old.at(-1)?.created:0;
  const r=page==='likes'?await api('liked',{before}):await request('feed?before='+before+'&author='+(target?.author||(page==='posts'?owner():'')));
  if(id!==seq)return;
  const next=[...(add?old:[]),...r.items.map(publicItem)];
  if(group)collection=next;else feed=next;
  more=r.more;for(const s of (r.stats||[])){const demo=examples.find(c=>c.id===s.post);if(demo)demo.hearts=s.hearts}
 }catch(e){if(id===seq)error=e.message}
 finally{if(id===seq){busy=false;gallery()}}
}
function go(dest='hall',author=null){
 dismiss();page=dest||'hall';target=author;query='';filter=page==='garage'?'全部':'推荐';order='默认排序';collection=[];more=false;error='';seq++;header();scope();window.scrollTo(0,0);$('main').scrollTop=0;
 if(page==='studio')studio();else{busy=true;gallery();refresh()}
}
function ensure(fn){if(sess.user){fn();return}afterLogin=fn;auth('login')}
function auth(mode){
 const signup=mode==='signup';
 modal(signup?'创建账号':'登录口袋车库',`<form id="auth" class="pad column"><div class="switch">${btn('auth','登录','',signup?'':'on','login')}${btn('auth','注册','',signup?'on':'','signup')}</div>${field('用户名','login','','autocomplete="username" required minlength="3" maxlength="24" placeholder="3–24 个中文、字母、数字、_ 或 -"')}${field('密码','password','',`type="password" required autocomplete="${signup?'new':'current'}-password" minlength="8" maxlength="100" placeholder="至少 8 位"`)}${signup?field('确认密码','repeat','','type="password" required autocomplete="new-password" placeholder="再次输入密码"'):''}${bad}${submit(signup?'注册并登录':'登录')}<small>${signup?'无需手机号，请妥善保存用户名和密码。注册后本机游客收藏将归入新账号。':'账号同步公开作品和喜欢。私人车库只保存在这台设备的当前浏览器。'}</small></form>`);
 form('#auth',async f=>{
   const login=f.login.trim().toLowerCase();
   if(!/^[a-z0-9_\u4e00-\u9fff-]{3,24}$/.test(login))throw Error('请使用 3–24 个中文、字母、数字、下划线或短横线');
   if(signup&&f.password!==f.repeat)throw Error('两次输入的密码不一致');
   const r=await request(mode,{login,proof:await proof(login,f.password),nick:f.login.trim(),avatar:Math.floor(Math.random()*12)});
   remember(r);
   if(cars.length&&(signup||await ask('带入本机的游客收藏？','带入车库','仅将当前设备上的游客收藏移入此账号的本机车库，不会上传。'))){
     await records.put(cars.map(c=>({...c,owner:owner()})))
   }
   await loadCars();const cb=afterLogin;afterLogin=null;go(page,target);notify(signup?'注册成功':'已登录');cb?.();
 });
}
function form(sel,fn){
 const el=$(sel);el.onsubmit=async e=>{
  e.preventDefault();const button=el.querySelector('button[type=submit]');if(button.disabled)return;
  button.disabled=true;const note=el.querySelector('.error');if(note)note.textContent='';
  try{await fn(Object.fromEntries(new FormData(el)),el)}
  catch(ex){if(note&&note.isConnected)note.textContent=ex.message;else notify(ex.message)}
  finally{button.disabled=false}
 }
}
async function signOut(remove=false){
 if(!remove){if(!await ask('退出当前账号？','退出','本机车库仍会保留，重新登录即可查看。'))return;await api('logout')}
 remember({});afterLogin=null;await loadCars();go('hall');notify(remove?'账号已注销':'已退出')
}
function profile(){
 const u=sess.user;
 modal('我的账号',`<div class="column pad">${u?`<div class="flex">${ava(u.avatar)}<div class="fill"><h3>${esc(u.nick)}</h3><small>@${esc(u.login)}</small></div>${btn('editProfile','编辑','pencil')}</div>`:`<div class="flex">${btn('login','登录','','primary fill')}${btn('signup','注册','','soft fill')}</div>`}${btn('go','我的发布','send','soft','posts')}${btn('publish','发布作品','plus')}${btn('settings','车库备份与恢复','hard-drive')}${u?btn('password','修改密码','lock-keyhole')+btn('logout','退出登录','','red')+btn('close','注销账号','','minor'):''}<small>个人车库按账号保存在本机。清除浏览器数据、更换手机前，请先备份。游客收藏保存在独立的本机车库。</small></div>`)
}
function editProfile(){
 const u=sess.user;modal('编辑资料',`<form id="account" class="column pad">${field('昵称','nick',u.nick,'required maxlength="20"')}<p>选择头像</p><div class="avatars">${examples.map((_,i)=>`<label><input name="avatar" type="radio" value="${i}" ${u.avatar===i?'checked':''} aria-label="头像 ${i+1}">${ava(i)}</label>`).join('')}</div>${bad}${submit('保存资料')}</form>`,'',profile);
 form('#account',async f=>{const r=await api('profile',{nick:f.nick,avatar:+f.avatar});remember({...sess,user:r.user});header();profile();refresh()})
}
function password(close){
 modal(close?'注销账号':'修改密码',`<form id="account" class="column pad">${field('当前密码','pw','','type="password" autocomplete="current-password" required')}${close?'<small>将删除账号、公开作品、评论、喜欢和当前设备此账号的车库。请提前备份。</small>':field('新密码','next','','type="password" autocomplete="new-password" required minlength="8" maxlength="100"')}${bad}${submit(close?'注销账号':'保存密码')}</form>`,'',profile);
 form('#account',async f=>{
  if(close&&!await ask('永久注销账号？','确认注销','此操作无法撤销。'))return;
  await api(close?'close':'password',{proof:await proof(sess.user.login,f.pw),next:close?null:await proof(sess.user.login,f.next)});
  if(close){await records.del(cars.map(c=>c.id));await signOut(true)}else{profile();notify('密码已更新，其他设备已退出')}
 })
}

const blank=()=>({model:'',brand:'',price:null,shape:'sedan',paint:'#858585',date:dateNow(),category:'其他',notes:''});
function pick(source){
 filesAction=source;
 modal('拍照入库',`<div class="column pad">
 <button class="pick scanStart" data-act="file" data-id="album">${icon('images')}<span>${source==='scene'?'从相册选择':'批量选图建模'}<small>${source==='scene'?'选择一张车模照片':'一次选完同一辆车的照片，自动匹配角度'}</small></span></button>
 ${source==='scene'?'':`<button class="pick" data-act="startScan">${icon('scan-line')}<span>逐张拍摄<small>根据提示拍摄，随时可以补充照片</small></span></button>`}
 <button class="pick" data-act="file" data-id="camera">${icon('camera')}<span>拍一张照片<small>自动抠图，之后也能补拍建模</small></span></button>
 <small>用柔和的自然光，关掉闪光灯。拍全车身，尽量让小车占满画面。${source==='scene'?'':'建模需要侧面、车顶和车头或车尾，底盘可选。'}</small></div>`)
}
const processing=msg=>`<div class="pad column"><div class="empty column">${icon('loader-circle','loader')}<strong>${msg}</strong><small role="status" data-model-progress>照片只在本机处理。首次使用需下载识别模型。</small></div></div>`;
// Open the native picker inside the click gesture, before loading any modules.
// The selection is bound to this car only. Cancelling leaves the draft intact.
function chooseBatch(car,resume=null){
 if(!car)return;
 const input=document.createElement('input'),v=viewId;
 input.id='batchPhotos';input.type='file';input.accept='image/*';input.multiple=true;input.hidden=true;
 $('#batchPhotos')?.remove();
 (sheet.open?sheet:document.body).append(input);
 input.oncancel=()=>input.remove();
 input.onchange=()=>{
  const list=Array.from(input.files);input.remove();
  if(v===viewId&&list.length&&(!car.owner||car.owner===owner()))scan(car,list,resume)
 };
 input.click()
}
async function scan(c,batch=[],resume=null){
 const prev=resume|| (c.owner?()=>detail(c):()=>pick());
 const v=modal(batch.length?'照片建模':'拍摄与选图','<div class="pad" id="scanFlow"></div>','scan',prev);
 try{
  const {capture}=await import('./capture.js');if(v!==viewId)return;
  dispose=capture($('#scanFlow'),c,{icon,notify,ask,save:async draft=>{
   if(!draft.owner||resume)return edit(draft);
   await records.put(draft);await loadCars();go('garage');if(ready(draft))play(draft);else detail(draft)
  }},batch)
 }catch{if(v===viewId)$('#scanFlow').innerHTML=empty('拍摄界面未载入','请联网重试。','back','返回')}
}
for(const id of ['album','camera'])$('#'+id).onchange=async e=>{
 const files=Array.from(e.target.files);e.target.value='';if(!files.length)return;
 if(filesAction!=='scene'&&files.length>1){
  return scan(blank(),files)
 }
 return takePhoto(files[0])
};
async function takePhoto(file){
 const v=modal('提取小车',processing('正在从照片中抠出车身'),' ',()=>pick(filesAction));
 let original;
 try{
  const data=await fromFile(file);if(v!==viewId)return;
  original=data.image;
  if(filesAction==='scene'){filesAction=null;editScene({...blank(),...data,model:'新小车'},true);return}
  const {photo}=await import('./capture.js'),s=await photo(original);if(v!==viewId)return;
  const {frame}=await import('./angles.js');if(v!==viewId)return;
  const car={...blank(),...data,...frame(s.r),original};
  if(s.slot){car.coverKey=s.slot;car.turn={[s.slot]:s.turn};car.cuts={[s.slot]:car.cut};car.photos={[s.slot]:original};car.masks={[s.slot]:car.matte}}
  edit(car)
 }catch(e){
  if(v!==viewId)return;
  if(!original){pick();notify('无法读取这张照片，请换用 JPEG、PNG 或 WebP。');return}
  if(e.setupFailed){
   modal('载入未完成',`<div class="pad column"><p>${esc(e.message)} 照片仍在本机。</p><button class="primary" id="retryPhoto">重试</button><button class="soft" id="manualPhoto">手动修边</button></div>`,'',()=>pick(filesAction));
   $('#retryPhoto').onclick=()=>takePhoto(file);
   $('#manualPhoto').onclick=()=>repairCover({...blank(),original});
   return
  }
  repairCover({...blank(),original})
 }
}
async function repairCover(c,resume){
 const prev=resume||(c.owner?()=>detail(c):()=>pick());
 const v=modal('修整抠图','<div class="pad" id="repair"></div>','scan',prev);
 try{
   const {editMask}=await import('./capture.js');const {restored}=await import('./angles.js');if(v!==viewId)return;
   await editMask($('#repair'),c.original||c.image,c.matte,icon,async r=>{
    if(!r)return prev();
    const next=restored({...c,scene:false},r);
    if(c.coverKey&&c.cut!==next.cut){next.cuts={...c.cuts,[c.coverKey]:next.cut};next.masks={...c.masks,[c.coverKey]:next.matte};next.marks=undefined}
    if(!c.owner||(resume&&c.version))return edit(next);
    await records.put(next);await loadCars();go('garage');detail(next)
   },notify)
 }catch{if(v===viewId)notify('照片载入失败，请返回后重试')}
}
async function rebuildOld(c){
 if(c.version===3)return c;
 if(!repairs.has(c.id))repairs.set(c.id,(async()=>{
  const {upgrade}=await import('./angles.js');const next=await upgrade(c);
  const fresh=cars.find(a=>a.id===c.id);
  if(fresh&&fresh.created===c.created&&!fresh.version&&owner()===c.owner){
    await records.put(next);Object.assign(fresh,next);gallery();
  }
  return next
 })().finally(()=>repairs.delete(c.id)));
 return repairs.get(c.id)
}
const repairs=new Map(),unsolved=new Set();
let migrating=false;
async function migrate(){
 if(migrating)return;migrating=true;
 try{
  while(page==='garage'){
   const old=cars.find(c=>!c.version&&!unsolved.has(c.id));
   if(!old)break;
   try{await rebuildOld(old);if(old.version!==3&&old===cars.find(c=>c.id===old.id))break}
   catch{unsolved.add(old.id);gallery()}
  }
 }finally{migrating=false}
}
function edit(c){
 const existing=!!c.owner;
 modal(existing?'编辑小车':'确认抠图',`<form id="edit" class="pad pane">
 <div class="column">
 <div class="hero previewPhoto"><img alt="车身抠图预览" src="${c.image}"></div>
 <div class="between previewOpts"><button type="button" class="minor" id="adjust">${icon('brush')}修边</button><button type="button" id="compare" class="minor">查看原照</button>
 <button type="button" class="soft" id="moreShots">${icon('scan-line')}${ready(c)?'核对角度':'批量加图'}</button></div>
 <small>${ready(c)?'已备齐 '+counts(c)+' 个实拍角度，保存后可旋转查看。':'可直接存入实拍图，建模还需'+needed(c)+'。'}</small>
 </div>
 <div class="pad column">${field('车型名称','model',c.model,'maxlength="56" placeholder="选填，如大众 Golf GTI"')}
 ${field('模型品牌','brand',c.brand,'maxlength="36" placeholder="如 MINI GT、风火轮、TOMICA" list="brands"')}<datalist id="brands">${['MINI GT','风火轮','TOMICA','Tarmac Works','POP RACE','INNO64','京商','美捷轮'].map(b=>`<option>${b}</option>`).join('')}</datalist>
 <div class="pair">${field('入手价（元）','price',c.price==null?'':c.price/100,'type="number" inputmode="decimal" min="0" step="0.01" max="99999999" placeholder="未记录"')}${field('入手日期','date',c.date,'type="date" max="'+dateNow()+'"')}</div>
 <details ${c.notes?'open':''}><summary>分类与私人备注</summary>${select('分类','category',Object.fromEntries(cats.map(k=>[k,k])),c.category)}${para('仅自己可见','notes',c.notes)}</details>${bad}${submit(existing?'保存修改':ready(c)?'存入车库并查看 3D':'存入车库')}<small>仅存入当前浏览器，公开分享需另行确认。</small></div></form>`,'wide',existing?()=>detail(c):null);
 const editor=$('#edit');
 function draft(){
   const f=Object.fromEntries(new FormData(editor));return {...c,...f,model:f.model.trim(),brand:f.brand.trim(),price:f.price===''?null:Math.round(+f.price*100)}
 }
 let compare=false;
 $('#compare').onclick=()=>{compare=!compare;$('.previewPhoto img').src=compare?c.original:c.image;$('#compare').textContent=compare?'查看抠图':'查看原照'};
 $('#adjust').onclick=()=>{const data=draft();repairCover(data,()=>edit(data))};
 $('#moreShots').onclick=()=>{
  const data=draft(),resume=()=>edit(data);
  if(ready(data))scan(data,[],resume);else chooseBatch(data,resume)
 };
 form('#edit',async()=>{
   const data=draft();
   const car={...data,id:c.id||crypto.randomUUID(),created:c.created||Date.now(),model:data.model||'我的车模 '+String(cars.length+1).padStart(3,'0'),owner:owner(),original:c.original||c.image};
   await records.put(car);await loadCars();go('garage');if(ready(car)&&!existing)play(car);else detail(car);notify(existing?'修改已保存':'已存入车库')
 })
}
function settings(){
 modal('车库备份与恢复',`<div class="pad column"><h3>本机共 ${cars.length} 辆小车</h3><p class="minor">备份包括入库与补拍照片、车价、入手日期和私人备注。请妥善保管文件。导入时将合并到当前车库，已存在的记录会跳过。</p>${btn('export','导出车库备份','file-down','primary')}${btn('import','从备份文件恢复','file-up')}</div>`)
}
$('#backup').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{
  const o=JSON.parse(await file.text());
  if(o.version!=='p64-1'||!Array.isArray(o.cars))throw Error();
  const {registration}=await import('./reconstruct.js');
  const png=s=>typeof s==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s);
  const all=await records.all(),ids=new Set(all.filter(c=>c.owner===owner()).map(c=>c.source||c.id)),out=[];
  for(const c of o.cars){
   const ok=s=>typeof s==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s);
   if(!ok(c.image)||!ok(c.original)||!Object.hasOwn(shapes,c.shape)||!cats.includes(c.category)||!/^#[0-9a-f]{6}$/i.test(c.paint)||!Number.isFinite(c.ratio)||!Number.isFinite(c.created)||!['model','brand','notes','date','id'].every(k=>typeof c[k]==='string')||!(c.price===null||Number.isSafeInteger(c.price)))throw Error();
   const source=typeof c.source==='string'&&c.source?c.source:c.id;if(ids.has(source))continue;ids.add(source);
   const photos={},masks={},cuts={},turn={};
   for(const k of directions){
    if(c.photos?.[k]){if(!ok(c.photos[k]))throw Error();photos[k]=c.photos[k]}
    if(c.masks?.[k]){if(!png(c.masks[k]))throw Error();masks[k]=c.masks[k]}
    if(c.cuts?.[k]){if(!png(c.cuts[k]))throw Error();cuts[k]=c.cuts[k]}
    if(c.turn?.[k]===1)turn[k]=1;
   }
   const view=png(c.cut)&&png(c.matte)?{version:3,cut:c.cut,matte:c.matte,cuts,masks,turn,marks:registration(c.marks),coverKey:directions.includes(c.coverKey)?c.coverKey:null,scene:!!c.scene}:{};
   out.push({id:crypto.randomUUID(),source,photos,...view,owner:owner(),model:c.model.slice(0,56),brand:c.brand.slice(0,36),notes:c.notes.slice(0,400),date:c.date.slice(0,10),price:c.price,created:c.created,category:c.category,paint:c.paint,shape:c.shape,ratio:c.ratio,image:c.image,original:c.original})
  }
  if(!out.length)return notify('没有需要导入的新记录');
  if(!await ask('导入 '+out.length+' 辆小车？','导入'))return;
  await records.put(out);await loadCars();go('garage');notify('车库已恢复');
 }catch{notify('导入失败，请检查备份文件和剩余空间')}
};
function choose(mode){
 if(!cars.length){modal('选择小车',empty('车库里还没有小车','先从相册选择照片，或拍一张新照片。','add','拍照入库'));return}
 modal(mode==='scene'?'选择要换背景的小车':'选择要分享的小车',`<div class="pad column">${cars.map(c=>`<button data-act="chooseCar" data-mode="${mode}" data-id="${c.id}"><img src="${c.image}" alt=""><span class="cut">${esc(c.model)}</span>${icon('chevron-right')}</button>`).join('')}</div>`);
}
function publish(c){
 if(!c)return choose('post');
 if(c.owner&&!c.version)return detail(c);
 ensure(()=>{
 modal('发布到分享大厅',`<form id="publish" class="pad pane"><div class="hero"><img src="${c.image}" alt="发布预览"></div><div class="pad column"><div class="flex">${ava(sess.user.avatar)}<strong>${esc(sess.user.nick)}</strong></div>
 ${field('作品标题','title',c.model,'maxlength="60" required')}${para('分享这辆车的故事','caption','',492)}
 <div class="tags"><span>1:64</span><span>${esc(c.model)}</span>${c.brand?'<span>'+esc(c.brand)+'</span>':''}<span>${esc(c.category)}</span></div>
 ${ready(c)?`<div class="modelConsent"><label class="flex"><input type="checkbox" name="interactive">同时公开 3D 车模</label><small>勾选后，所有访客都能查看以下实拍抠图、旋转车模和开门。发布前请检查有无背景残留。</small><div class="consentPhotos">${directions.filter(k=>c.cuts[k]).map(k=>`<img src="${c.cuts[k]}" alt="${names[k]}">`).join('')}</div></div>`:''}
 <p class="minor">所有人都能看到封面、配文、车型和品牌。入库原照、价格、日期和私人备注不会上传。</p>${bad}${submit('确认公开发布')}</div></form>`,'wide',()=>detail(c));
 form('#publish',async f=>{
  const img=await readImage(c.image);let image=resize(img,1280).toDataURL('image/jpeg',.88);
  if(image.length>1379000)image=resize(img,960).toDataURL('image/jpeg',.75);
  const {model,brand,shape,category}=c;
  const paint=c.paint||'#858585';
  const caption=f.caption.trim();
  const payload=f.interactive&&ready(c)?await makeBoard(c,img,caption):{caption,image};
  const r=await api('publish',{title:f.title,...payload,model,brand,paint,shape,category});
  const item=publicItem(r.item);feed.unshift(item);go('hall');detail(item);notify('已发布，可以分享给朋友了');
 });
 });
}
async function openBoard(c,view){
 const v=modal('实拍车模',loading);
 try{
   const next=await unpack(c);
   if(v!==viewId)return;
   Object.assign(c,next);
   view(c)
 }catch{
   if(v===viewId)sheet.querySelector('.empty').innerHTML='无法载入实拍视角，请检查网络后重试。'
 }
}
function detail(c){
 if(!c)return;
 if(c.board)return openBoard(c,detail);
 const mine=!!c.owner;
 if(mine&&!c.version){
   const v=modal('处理旧收藏',processing('正在重新提取车身'));
   rebuildOld(c).then(next=>{if(v===viewId)detail(next)}).catch(()=>{if(v===viewId)repairCover(c,()=>dismiss())});
   return
 }
 const title=mine?'收藏档案':c.sample?'示例作品':'分享大厅';
 const actions=mine?`<div class="records">${[['模型品牌',c.brand||'未记录'],['模型比例','1:64'],['入手价',amount(c.price)],['入手日期',c.date||'未记录'],['实拍角度',counts(c)?counts(c)+' 个':'仅封面'],['私人备注',c.notes||'未填写']].map(([l,v])=>`<span>${l}</span><b>${esc(v)}</b>`).join('')}</div>
 <div class="between wrap photoTools">${btn('repair','修边','brush','minor',c.id)}${btn('png','透明 PNG','download','minor',c.id)}${btn('scan',ready(c)?'管理角度':'逐张拍摄','scan-line','minor',c.id)}</div>
 <div class="row">${btn('scene','换背景','wand-sparkles','soft fill',c.id)}${btn('publish','发布作品','send','primary fill',c.id)}</div>
 <div class="between wrap">${btn('edit','编辑','pencil','minor',c.id)}${btn('download','保存图片','download','minor',c.id)}${btn('delete','删除','trash-2','red',c.id)}</div>`:`<div class="tags"><span>1:64</span><span>${esc(c.model)}</span>${c.brand?'<span>'+esc(c.brand)+'</span>':''}<span>${esc(c.category)}</span></div><p class="copy">${esc(c.caption)}</p>${c.sample?'<small>AI 生成的车模示例，车友昵称为虚构。</small>':''}
 <div class="flex wrap"><div class="fill">${heart(c)}</div>${btn('share','分享','share','soft',c.id)}${who(c)?btn('withdraw','撤下','','red',c.id):c.sample?'':btn('report','','flag','minor',c.id,'举报并隐藏')}</div>
 <div class="line column"><strong>评论</strong><form id="comment" class="column" style="gap:6px"><div class="flex"><input class="editor-input" aria-label="评论" name="body" maxlength="220" placeholder="说说你的看法…" required>${submit('发送')}</div>${bad}</form><div class="comments column">${loading}</div></div>`;
 focusCar=c;
 const v=modal(title,`<div class="pane pad"><div class="hero"><button class="enlarge" data-act="enlarge" data-id="${c.id}" aria-label="放大查看照片"><img src="${c.image}" alt="${esc(c.model)}"></button>${ready(c)?btn('play','3D 互动','box','soft',c.id):mine?btn('batch','批量建模','images','soft',c.id):''}</div><div class="pad column">${mine?'':`<button class="flex" style="justify-content:flex-start" data-act="author" data-id="${c.id}">${ava(c.avatar)}<span class="cut">${esc(c.nick)}</span><small>${c.created?new Date(c.created).toLocaleDateString('zh-CN'):''}</small></button>`}<h2 class="lead">${esc(c.title||c.model)}</h2>${actions}</div></div>`,'wide');
 if(mine)return;
 const comments=async()=>{
  try{
   const r=await request('detail?id='+c.id);if(v!==viewId)return;
   c.hearts=r.item.hearts;const h=$('#sheet .heart');if(h)h.outerHTML=heart(c);
   $('.comments').innerHTML=r.comments.length?r.comments.map(m=>`<div class="flex">${ava(m.avatar)}<div class="fill"><small>${esc(m.nick)}</small><p>${esc(m.body)}</p></div>${who(m)||who(c)?btn('delComment','删除','','minor',m.id):''}</div>`).join(''):'<small>还没有评论，来聊聊这辆车吧。</small>';
  }catch(e){if(v===viewId)$('.comments').innerHTML=`<small>${esc(e.message)}</small>`}
 };
 comments();form('#comment',async(f,el)=>{
  if(!sess.user){ensure(()=>{detail(c);$('#comment').elements.body.value=f.body;$('#comment').elements.body.focus()});return}
  await api('comment',{post:c.id,body:f.body});el.reset();await comments()
 });
}
function enlarge(c){
 const canCompare=c.original&&c.original!==c.image;
 modal(c.model,`<div class="pad column"><div class="zoomPhoto"><img src="${c.image}" draggable="false" alt="${esc(c.model)}"></div>
 ${canCompare?'<div class="switch"><button class="on" data-photo="image">车库封面</button><button data-photo="original">入库原照</button></div>':''}
 <div class="between"><button type="button" class="round" id="zoomOut" aria-label="缩小">${icon('zoom-out')}</button><button id="zoomReset" class="minor">双指或双击放大</button><button type="button" class="round" id="zoomIn" aria-label="放大">${icon('zoom-in')}</button><button type="button" class="soft" id="photoSave">${icon('download')}保存图片</button></div></div>`,'wide photoSheet',()=>detail(c));
 const area=$('.zoomPhoto'),img=$('.zoomPhoto img'),pts=new Map();
 let scale=1,x=0,y=0,which='image',tapped=0,moved=0;
 function fit(){
  if(!img.naturalWidth){x=y=0;img.style.transform='';$('#zoomReset').textContent='双指或双击放大';return}
  const k=Math.min(area.clientWidth/img.naturalWidth,area.clientHeight/img.naturalHeight);
  const dx=Math.max(0,(img.naturalWidth*k*scale-area.clientWidth)/2),dy=Math.max(0,(img.naturalHeight*k*scale-area.clientHeight)/2);
  x=clip(x,-dx,dx);y=clip(y,-dy,dy);img.style.transform=`translate(${x}px, ${y}px) scale(${scale})`;
  $('#zoomReset').textContent=scale===1?'双指或双击放大':Math.round(scale*100)+'% · 复位'
 }
 function zoom(n,u=0,v=0){
  let next=clip(n,1,7);x=u-(u-x)*next/scale;y=v-(v-y)*next/scale;scale=next;fit()
 }
 const range=()=>{const [a,b]=pts.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0};
 const center=(x,y)=>{const b=area.getBoundingClientRect();return [x-b.left-b.width/2,y-b.top-b.height/2]};
 area.onpointerdown=e=>{area.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY});moved=pts.size>1?100:0};
 area.onpointermove=e=>{
  const a=pts.get(e.pointerId);if(!a)return;
  let d=range(),dx=e.clientX-a.x,dy=e.clientY-a.y;
  moved+=Math.abs(dx)+Math.abs(dy);a.x=e.clientX;a.y=e.clientY;
  if(d&&pts.size===2){const [p,q]=pts.values();zoom(scale*range()/d,...center((p.x+q.x)/2,(p.y+q.y)/2))}
  else if(pts.size===1){x+=dx;y+=dy;fit()}
 };
 area.onpointerup=e=>{
  pts.delete(e.pointerId);
  if(moved>6||pts.size)return;
  if(Date.now()-tapped<330){zoom(scale>1?1:2.5,...center(e.clientX,e.clientY));tapped=0}else tapped=Date.now()
 };
 area.onpointercancel=()=>pts.clear();
 area.onwheel=e=>{e.preventDefault();zoom(scale*Math.exp(-e.deltaY*.002),...center(e.clientX,e.clientY))};
 $('#zoomReset').onclick=()=>zoom(1);$('#zoomIn').onclick=()=>zoom(scale*1.5);$('#zoomOut').onclick=()=>zoom(scale/1.5);
 $('#photoSave').onclick=async()=>{try{const out=c.owner?c[which]:resize(await readImage(c.image)).toDataURL('image/jpeg',.96);download(out,'口袋车库-'+(which==='original'?'入库原照':'照片')+'.jpg')}catch{notify('照片暂时无法保存')}};
 for(const b of $$('[data-photo]'))b.onclick=()=>{which=b.dataset.photo;img.src=c[which];zoom(1);$$('[data-photo]').forEach(t=>t.classList.toggle('on',t===b))};
 const ob=new ResizeObserver(()=>{if(img.naturalWidth)fit()});ob.observe(area);dispose=()=>ob.disconnect()
}
function studio(){
 $('#content').innerHTML=`<div class="workshop column"><div class="pane"><div class="sceneSelect">${scenes.map((t,i)=>`<button class="thumb" data-act="scenePick" data-id="${i}"><img alt="" src="assets/bg${i}.webp">${t}</button>`).join('')}</div><div class="column" style="align-self:center"><h2>给小车换个地方拍照</h2><p class="muted">选择一张车模照片，自动抠出车身，调整位置、大小和投影。原照片会留在车库中。</p>${btn('sceneAdd','从相册或相机添加','camera','primary')}${btn('chooseScene','从车库选择','car-front')}${btn('tryScene','用示例车试试','sparkles','red')}</div></div></div>`
}
let sceneNo=0;
async function editScene(c,fresh=false){
 if(c.owner&&!c.version)return detail(c);
 const source=c.original||c.image;
 const v=modal('场景工坊',`<div class="pad" id="stage">${loading}</div>`,'wide',c.owner?()=>detail(c):null);
 try{
  const {workshop,fromMask}=await import('./photo.js');const {restored}=await import('./angles.js');if(viewId!==v)return;
  const closer=await workshop($('#stage'),source,sceneNo,{icon,btn,notify,download,scenes,matte:c.matte},async (photo,matte)=>{
   if(c.sample){download(photo,'口袋车库-示例.jpg');return}
   const car=restored({...c,image:photo,original:source,scene:true,ratio:1},await fromMask(source,matte));
   if(c.coverKey&&car.cut!==c.cut){
    car.cuts={...c.cuts,[c.coverKey]:car.cut};car.masks={...c.masks,[c.coverKey]:matte};car.marks=undefined
   }
   if(fresh){edit({...blank(),...car,model:''});return}
   await records.put(car);await loadCars();go('garage');detail(car);notify('场景已保存，原图仍可用')
  },c.sample?'下载示例':fresh?'下一步':'保存到车库',()=>viewId===v,c.owner&&c.scene?async()=>{
   const car=restored({...c,scene:false},await fromMask(source,c.matte));
   await records.put(car);await loadCars();go('garage');detail(car)
  }:null);
  if(viewId===v)dispose=closer;else closer?.();
 }catch(e){if(v===viewId)$('#stage').innerHTML=empty('场景载入失败',e.message,'chooseScene','重新选择')}
}
async function play(c){
 if(!c)return;
 if(c.board)return openBoard(c,play);
 if(c.owner&&!c.version)return detail(c);
 if(!ready(c))return c.owner?scan(c):detail(c);
 focusCar=c;
 const v=modal(c.model,`<div class="pad column" id="viewer">${loading}</div>`,'viewer',()=>detail(c));
 try{
  const {showCar}=await import('./car.js');if(viewId!==v)return;
  const closer=await showCar($('#viewer'),c,{icon,notify,capture:c.owner?()=>chooseBatch(c):null});
  if(viewId===v)dispose=closer;else closer?.();
 }catch(e){console.error(e);if(viewId===v)$('#viewer').innerHTML=empty('无法打开 3D 视图','请用支持 WebGL 2 的浏览器打开，或开启硬件加速。','back','返回照片')}
}
async function share(c){
 const url=location.origin+location.pathname+'#post/'+c.id;
 if(navigator.share){try{await navigator.share({title:c.title,url});return}catch(e){if(e.name==='AbortError')return}}
 try{await navigator.clipboard.writeText(url);notify('作品链接已复制')}catch{modal('分享链接',`<div class="pad">${field('复制给朋友','url',url,'readonly onclick="this.select()"')}</div>`,'',()=>detail(c))}
}
const getCar=id=>focusCar?.id===id&&sheet.open&&!focusCar.owner?focusCar:(find(id)||(focusCar?.id===id?focusCar:null));
const actions={
 dismiss,back:()=>back?.(),go:id=>go(id),profile,editProfile,password:()=>password(false),close:()=>password(true),logout:()=>signOut(),auth,login:()=>{afterLogin=null;auth('login')},signup:()=>{afterLogin=null;auth('signup')},
 showSearch:()=>{const el=$('.mobile-search');if(el)el.hidden=!el.hidden;$('#search')?.focus()},
 reset:()=>go(page,target),refresh:()=>refresh(),more:()=>refresh(true),filter:id=>{filter=id;$$('.filters button').forEach(b=>b.classList.toggle('on',b.dataset.id===id));gallery()},
 author:id=>{const c=getCar(id);go('hall',c)},detail:id=>detail(find(id)),enlarge:id=>enlarge(getCar(id)),play:id=>play(getCar(id)),add:()=>pick(),file:id=>{if(id==='album')$('#album').multiple=filesAction!=='scene';$('#'+id).click()},edit:id=>edit(getCar(id)),settings,

 publish:id=>publish(id?getCar(id):null),chooseCar:(id,b)=>b.dataset.mode==='scene'?editScene(find(id)):publish(find(id)),
 scene:id=>{sceneNo=0;editScene(getCar(id))},scenePick:id=>{sceneNo=+id;cars.length?choose('scene'):pick('scene')},chooseScene:()=>choose('scene'),sceneAdd:()=>pick('scene'),tryScene:()=>editScene(examples[4]),share:id=>share(getCar(id)),
 batch:id=>chooseBatch(id?getCar(id):blank()),startScan:()=>scan(blank()),repair:id=>repairCover(getCar(id)),scan:id=>scan(getCar(id)),
 png:id=>download(getCar(id).cut,'车模.png'),
 download:id=>download(getCar(id).image,'口袋车库.jpg'),
 delete:async id=>{if(!await ask('删除这辆小车？','删除','将删除本机照片和入手记录。已经发布的作品需要单独撤下。'))return;await records.del(id);await loadCars();go('garage');notify('小车已删除')},
 withdraw:async id=>{if(!await ask('从大厅撤下作品？','撤下','作品、评论和喜欢将删除，个人车库不受影响。'))return;await api('unpublish',{post:id});feed=feed.filter(c=>c.id!==id);go(page,target);notify('已撤下')},
 delComment:async id=>{if(!await ask('删除这条评论？','删除'))return;await api('removeComment',{post:focusCar.id,id});detail(focusCar)},
 report:async id=>{if(!await ask('举报并在本机隐藏这篇作品？','确认'))return;await api('report',{post:id});localStorage.setItem('p64.hide.'+id,'1');dismiss();gallery();notify('已提交举报')},
 heart:id=>{if(!sess.user){ensure(()=>detail(getCar(id)));return}return toggleLike(getCar(id))},
 export:()=>{if(!cars.length)return notify('还没有可以备份的小车');const u=URL.createObjectURL(new Blob([JSON.stringify({version:'p64-1',cars})],{type:'application/json'}));download(u,'口袋车库-'+dateNow()+'.json');setTimeout(()=>URL.revokeObjectURL(u),30000)},import:()=>$('#backup').click()
};
async function toggleLike(c){
 const on=!liked.has(c.id),r=await api('like',{post:c.id,on});on?liked.add(c.id):liked.delete(c.id);remember({...sess,liked:[...liked]});
 for(const it of [...feed,...collection,...examples,c])if(it.id===c.id)it.hearts=r.hearts;
 if(page==='likes'&&!on)collection=collection.filter(x=>x.id!==c.id);
 $$('.heart').filter(h=>h.dataset.id===c.id).forEach(h=>h.outerHTML=heart(c));if(page==='likes'||order==='最多喜欢')gallery()
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-act]');if(!b||!actions[b.dataset.act]||b.disabled)return;
 try{const p=actions[b.dataset.act](b.dataset.id,b);if(p?.then){b.disabled=true;await p}}
 catch(ex){notify(ex.message);if(ex.code===401){remember({});await loadCars();go('hall');actions.login()}}
 finally{b.disabled=false}
});
window.addEventListener('keydown',e=>{if(e.key==='/'&&!sheet.open&&document.activeElement!==$('#search')){e.preventDefault();if($('.mobile-search'))$('.mobile-search').hidden=false;$('#search')?.focus()}});
let oldWidth=innerWidth;
window.onresize=()=>{if(oldWidth!==innerWidth){const prev=oldWidth;oldWidth=innerWidth;if((prev<900)!==(oldWidth<900))header();gallery()}};
async function link(){
 if(location.hash==='#garage'){
   history.replaceState(null,'',location.pathname+location.search);
   if(page!=='garage')go('garage');return
 }
 const id=location.hash.match(/^#post\/([a-z0-9-]{2,40})$/)?.[1];if(!id)return;
 history.replaceState(null,'',location.pathname+location.search);
 if(find(id))return detail(find(id));
 try{detail(publicItem((await request('detail?id='+id)).item))}catch(e){notify(e.message)}
}
window.onhashchange=link;
async function start(){
 try{await loadCars()}catch{notify('本机存储不可用，请关闭隐私浏览后重试')}
 go(location.hash==='#garage'||(!navigator.onLine&&cars.length)?'garage':'hall');link();
 if(sess.key)try{const r=await api('me');remember({...sess,...r});header();gallery()}catch(e){if(e.code===401){remember({});await loadCars();go('hall');notify('请重新登录')}}
}
start();
if('serviceWorker' in navigator){
 const sw=navigator.serviceWorker;
 if(sw.controller)sw.addEventListener('controllerchange',()=>{if(!sheet.open&&!$('#confirm').open)location.reload()},{once:true});
 sw.register('./sw.js',{updateViaCache:'none'}).catch(()=>{})
}
