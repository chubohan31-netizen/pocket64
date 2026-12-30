import {directions,ready,asCanvas,straight} from './angles.js';
import {readImage} from './data.js';

// The hall accepts a single public JPEG. With consent, its top half is the
// cover and its bottom half contains six colour + alpha tiles. No camera
// original, EXIF, private notes, dates or prices are used here.
const atlas=1536,coverHeight=768,tile=512,band=384,colourHeight=304;
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const clamp=(v,l,h)=>Math.min(h,Math.max(l,v));
const scalars=['width','rise','bonnet','hinge','latch','sill','belt','glass','nose','tail','crown'];
const curves={height:[2,16],plan:[3,9],left:[7,11],right:[7,11],front:[7,6],rear:[5,5],axles:[4,2],leftWheels:[6,2],rightWheels:[6,2],opposite:[5,5]};
// Only the measured numbers from a manually registered model are portable.
// A normal capture can be measured afresh from the shared photographs.
function encode(v){
 if(!v)return '';
 const data=[directions.indexOf(v.frontSource)+1];
 const put=x=>data.push(x==null?255:clamp(Math.round(x*182+36),0,254));
 scalars.forEach(k=>put(v[k]));
 for(const [key,[,max]] of Object.entries(curves)){
  const rows=v[key]||[],n=Math.min(max,rows.length);data.push(n);
  for(let i=0;i<n;i++)rows[Math.round(i*(rows.length-1)/(n-1))].forEach(put)
 }
 return btoa(String.fromCharCode(...data))
}
function decode(code){
 if(!code)return;
 const bytes=Uint8Array.from(atob(code),s=>s.charCodeAt(0)),v={frontSource:directions[bytes[0]-1]};
 let p=1;
 function get(){if(p>=bytes.length)throw Error();const n=bytes[p++];return n===255?undefined:(n-36)/182}
 for(const k of scalars)v[k]=get();
 for(const [k,[cols,max]] of Object.entries(curves)){
  if(k==='opposite'&&bytes.length===p)break;
  const n=bytes[p++];if(n>max+((k==='left'||k==='right')?1:0)||n===1)throw Error();
  if(n)v[k]=Array.from({length:n},()=>Array.from({length:cols},get))
 }
 if(bytes.length!==p)throw Error();
 return v
}
export function parseView(item){
 const m=item.caption?.match(/〔P64\.3\/(\d{1,4}(?:,\d{1,4}){6})\/([a-zA-Z0-9+/=]{0,530})〕$/);
 if(!m||item.ratio!==1)return item;
 try{
  const [cover,...sizes]=m[1].split(',').map(Number);
  const cuts=Object.fromEntries(directions.map((k,i)=>[k,sizes[i]]));
  if(!ready({cuts})||cover<400||cover>2400||sizes.some(x=>x!==0&&(x<220||x>4800)))return item;
  return {...item,caption:item.caption.slice(0,-m[0].length).trimEnd(),ratio:cover/1000,board:{sizes,marks:decode(m[2])}}
 }catch{return item}
}
export async function makeBoard(c,cover,story){
 const a=canvas(atlas,atlas),g=a.getContext('2d'),sizes=[Math.round(1000*cover.width/cover.height)];
 g.fillStyle='#000';g.fillRect(0,0,atlas,atlas);
 g.drawImage(cover,0,0,atlas,coverHeight);
 for(const [i,k] of directions.entries()){
  if(!c.cuts[k]){sizes.push(0);continue}
  const picture=straight(await asCanvas(c.cuts[k]),k,c.turn?.[k]);
  const aspect=Math.round(1000*picture.width/picture.height);
  if(aspect<220||aspect>4800)throw Error('部分视角的比例异常，请修边或仅分享封面。');
  sizes.push(aspect);
  const x=i%3*tile,y=coverHeight+Math.floor(i/3)*band;
  g.drawImage(picture,x,y,tile,colourHeight);
  const mask=canvas(tile,band-colourHeight),m=mask.getContext('2d');
  m.drawImage(picture,0,0,mask.width,mask.height);m.globalCompositeOperation='source-in';m.fillStyle='white';m.fillRect(0,0,mask.width,mask.height);
  g.drawImage(mask,x,y+colourHeight)
 }
 const tag='〔P64.3/'+sizes.join(',')+'/'+encode(c.marks)+'〕';
 if(story.length+tag.length+1>600)throw Error('同时公开此 3D 时，配文最多 '+(599-tag.length)+' 个字。');
 for(const quality of [.957,.91,.84,.74,.65]){
  const image=a.toDataURL('image/jpeg',quality);
  if(image.length<1378000)return {caption:story+'\n'+tag,image}
 }
 throw Error('图片过大，请仅分享封面。')
}
export async function unpack(item){
 if(!item.board)return item;
 const i=await readImage(item.image),cuts={};
 if(i.width!==atlas||i.height!==atlas)throw Error('未能读取这份公开模型。');
 const cover=canvas(1024,Math.round(1024/item.ratio));
 cover.getContext('2d').drawImage(i,0,0,atlas,coverHeight,0,0,cover.width,cover.height);
 for(const [j,ratio] of item.board.sizes.entries()){
  if(!ratio)continue;
  const w=Math.round(Math.min(600,.6*ratio)),h=Math.round(w*1000/ratio);
  const x=j%3*tile,y=coverHeight+Math.floor(j/3)*band;
  const out=canvas(w,h),g=out.getContext('2d',{willReadFrequently:true});
  g.drawImage(i,x,y,tile,colourHeight,0,0,w,h);const colour=g.getImageData(0,0,w,h);
  g.drawImage(i,x,y+colourHeight,tile,band-colourHeight,0,0,w,h);const mask=g.getImageData(0,0,w,h).data;
  for(let p=0;p<mask.length;p+=4)colour.data[p+3]=(mask[p]-72)*2.3;
  g.putImageData(colour,0,0);cuts[directions[j]]=out.toDataURL('image/png')
 }
 return {...item,cuts,marks:item.board.marks,image:cover.toDataURL('image/jpeg',.96),board:null}
}
