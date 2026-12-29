import {parsePost} from './tuning.js';
export const apiURL='https://pocket64-hall.bluewaterbuck64.chatgpt.site/';
export const shapes={sport:'运动跑车',sedan:'街车轿跑',suv:'越野方盒',mini:'复古小车'};
export const cats=['跑车','日系','越野','经典','赛车','改装','其他'];
export const scenes=['樱花大道','晴日沙滩','霓虹夜街','午后车库'];
// AI sample photographs, never added to a collector's personal garage.
const demo=[
[1,'指尖上的 911 GT3 RS','阿泽的车库','Porsche 911 GT3 RS','跑车','sport','#df1725','天气好就把这抹红带出门。逆光下看，连尾翼的支架都清清楚楚。',.94,10],
[2,'雨夜里的湾岸蓝 R34','蓝调公路','Nissan Skyline GT-R R34','日系','sedan','#1048ae','便利店的光打在蓝色金属漆上，桌面铺一片透明塑料板就能拍出雨后的感觉。',1.25,6],
[3,'带着卫士，去一趟旷野','山野放映室','Land Rover Defender 110','越野','suv','#e6e0cb','路边几颗碎石，一座属于小卫士的山。',1.16,8],
[4,'阳光下的法拉利 F40','小满同学','Ferrari F40','跑车','sport','#ffbd06','最喜欢 F40 方方正正的尾翼，放在光影里怎么看都好看。',1.24,5],
[5,'豆腐店门前的 AE86','阿秋的模型桌','Toyota Sprinter Trueno AE86','日系','sedan','#eeeeec','黑白双拼，翻灯打开。给这台 86 搭了个小小的街角。',1.03,2],
[6,'薄荷蓝 911，和夏天一起出发','海盐汽水','Porsche 911','经典','sport','#75c8ce','冲浪板和行李架，给这辆老车加一点度假的味道。',1.34,7],
[7,'进站！小牛也要换胎','弯道研究所','Lamborghini Huracán GT','赛车','sport','#f86813','把机位放到和车灯差不多高的位置，维修区的气氛就出来了。',1.17,1],
[8,'掌心里的一点英伦绿','小满同学','Mini Cooper','经典','mini','#125042','小小的车身，两条白色拉花，很难不喜欢。',.96,5],
[9,'这对鸥翼，打开才是完全体','旧物收藏家','Mercedes-Benz 300 SL','经典','sport','#adb1b4','银色车身配红色内饰，阳光落在木桌上就是最好的摄影棚。',1.15,9],
[10,'一把碎土，拍出拉力赛的瞬间','山野放映室','Rally No.1','赛车','mini','#dc1928','用一支小刷子扬起细沙，定格进弯的一瞬间。',1.3,8],
[11,'蓝金搭配永远是我的心头好','蓝调公路','Subaru Impreza WRX STI','日系','sedan','#173fa1','新入柜的拉力蓝，金色轮毂是点睛之笔。',1.17,6],
[12,'樱花季，给 S15 换了身涂装','樱子玩车','Nissan Silvia S15','改装','sedan','#b987ba','粉紫色车身，白色轮圈，和满地的落樱正合适。',1.13,11]
];
export const examples=demo.map(([n,title,nick,model,category,shape,paint,caption,ratio,avatar])=>({id:'s'+n,title,nick,model,category,shape,paint,caption,ratio,avatar,image:'assets/s'+n+'.webp',author:'sample'+avatar,sample:true,hearts:0}));
export function publicItem(o){return {...parsePost(o),image:apiURL+'photo?id='+encodeURIComponent(o.id)}}
export async function request(path,data){
 const abort=new AbortController(),time=setTimeout(()=>abort.abort(),25000);
 try{
  const r=await fetch(apiURL+path,{credentials:'omit',signal:abort.signal,cache:'no-store',...(data?{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(data)}:{})});
  const j=await r.json();if(!r.ok)throw Object.assign(new Error(j.error||'请求失败'),{code:r.status});return j;
 }catch(e){if(e.code>=400)throw e;throw new Error('网络连接失败，请稍后重试')}finally{clearTimeout(time)}
}
export async function proof(login,password){
 const bytes=new TextEncoder(),key=await crypto.subtle.importKey('raw',bytes.encode(password),'PBKDF2',false,['deriveBits']);
 const hash=await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes.encode('pocket64-v1:'+login.toLowerCase()),hash:'SHA-256',iterations:600000},key,256);
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}
let db;
async function tx(method,value){
 if(!db)db=await new Promise((resolve,reject)=>{
   const q=indexedDB.open('Pocket64-garage-v1',1);
   q.onupgradeneeded=()=>q.result.createObjectStore('cars',{keyPath:'id'});
   q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);
 });
 return new Promise((resolve,reject)=>{
   const t=db.transaction('cars',method==='getAll'?'readonly':'readwrite'),s=t.objectStore('cars');
   const r=Array.isArray(value)?value.map(v=>s[method](v)):method==='getAll'?s.getAll():s[method](value);
   t.oncomplete=()=>resolve(r.result);t.onabort=()=>reject(new Error('保存失败，请检查设备剩余空间'));
 });
}
// Keep only one copy of unchanged camera photos in IndexedDB.
const compact=c=>c.original===c.image?{...c,original:null}:c;
export const records={
 all:async()=>{const all=await tx('getAll');for(const c of all)c.original??=c.image;return all},
 put:v=>tx('put',Array.isArray(v)?v.map(compact):compact(v)),del:v=>tx('delete',v)
};
export function dateNow(){const t=new Date();return new Date(+t-t.getTimezoneOffset()*60000).toISOString().slice(0,10)}
export function download(url,name){const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove()}
export const amount=n=>n==null?'未记录':'¥'+(n/100).toLocaleString('zh-CN',{minimumFractionDigits:n%100?2:0,maximumFractionDigits:2});
export function resize(image,max=1600){
 const w=image.naturalWidth||image.width,h=image.naturalHeight||image.height,r=Math.min(1,max/Math.max(w,h));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*r));c.height=Math.max(1,Math.round(h*r));
 c.getContext('2d').drawImage(image,0,0,c.width,c.height);return c;
}
export async function readImage(src){const i=new Image();i.crossOrigin='anonymous';i.src=src;await i.decode();return i}
export async function fromFile(f){
 const u=URL.createObjectURL(f);
 try{
  const c=resize(await readImage(u));return {image:c.toDataURL('image/jpeg',.93),ratio:c.width/c.height,paint:paintOf(c)};
 }finally{URL.revokeObjectURL(u)}
}
export function paintOf(c){
 const temp=resize(c,90),{width:w,height:h}=temp,px=temp.getContext('2d').getImageData(0,0,w,h).data;
 const cells=new Map();
 for(let y=Math.floor(h*.24);y<h*.75;y++)for(let x=Math.floor(w*.16);x<w*.84;x++){
   const k=4*(y*w+x);if(px[k+3]<170)continue;
   const rgb=[px[k],px[k+1],px[k+2]],hi=Math.max(...rgb),lo=Math.min(...rgb),id=rgb.map(n=>n>>5).join('');
   const cell=cells.get(id)||[0,0,0,0,0];cell[0]+=(.45+(hi-lo)/39)*(hi<36?.25:1);cell[1]++;
   rgb.forEach((n,j)=>cell[2+j]+=n);cells.set(id,cell);
 }
 const best=[...cells.values()].sort((a,b)=>b[0]-a[0])[0];
 return best?'#'+best.slice(2).map(n=>Math.round(n/best[1]).toString(16).padStart(2,'0')).join(''):'#d52939';
}
