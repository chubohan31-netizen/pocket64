import {readImage} from './data.js';
import {fromMask,trimCut,studioFrame} from './photo.js';

export const directions=['left','right','rear','top','front','bottom'];
export const names={left:'左侧',right:'右侧',rear:'车尾',top:'车顶',front:'车头',bottom:'底盘',cover:'封面'};
export const hints={
 left:'车头向左，镜头与车门等高，拍全两个车轮。',
 right:'车头向右，贴近桌面拍摄完整的另一侧。',
 rear:'正对车尾，保持手机水平，拍全两个尾灯。',
 top:'从正上方拍整辆车，车头向上或向左。',
 front:'正对车头，拍全两边大灯，避免俯拍。',
 bottom:'拍清整个底盘，车头向上或向左。',
 cover:'可以任选喜欢的角度。建模时请另加侧面、车顶和车头或车尾。'
};
export const counts=c=>directions.filter(k=>c.cuts?.[k]).length;
export const ready=c=>!!((c.cuts?.left||c.cuts?.right)&&c.cuts?.top&&(c.cuts?.rear||c.cuts?.front));
export function needed(c){
 const {cuts={}}=c,a=[];
 if(!cuts.left&&!cuts.right)a.push('侧面');
 if(!cuts.top)a.push('车顶');
 if(!cuts.rear&&!cuts.front)a.push('车头或车尾');
 return a.join('、')
}
export function orient(c,angle){
 const cs=Math.cos(angle),sn=Math.sin(angle);
 const d=document.createElement('canvas');
 d.width=Math.ceil(Math.abs(cs*c.width)+Math.abs(sn*c.height));d.height=Math.ceil(Math.abs(sn*c.width)+Math.abs(cs*c.height));
 const g=d.getContext('2d');g.translate(d.width/2,d.height/2);g.rotate(angle);g.drawImage(c,-c.width/2,-c.height/2);
 const a=g.getImageData(0,0,d.width,d.height).data;let l=d.width,t=d.height,r=0,b=0;
 const cols=new Uint16Array(d.width),rows=new Uint16Array(d.height);
 for(let i=0;i<a.length;i+=4)if(a[i+3]>127){const x=(i/4)%d.width,y=Math.floor(i/4/d.width);cols[x]++;rows[y]++}
 const m=Math.max(...cols)*.043,n=Math.max(...rows)*.01;
 for(let i=0;i<cols.length;i++)if(cols[i]>m){l=Math.min(l,i);r=i}
 for(let i=0;i<rows.length;i++)if(rows[i]>n){t=Math.min(t,i);b=i}
 if(r-l<5||b-t<5)return c;
 return trimCut({cut:d,box:{x:l,y:t,w:r-l+1,h:b-t+1}})
}
export function principal(c){
 const s=160,a=document.createElement('canvas');a.width=a.height=s;
 const ctx=a.getContext('2d');ctx.drawImage(c,0,0,s,s);
 const data=ctx.getImageData(0,0,s,s).data;
 let xx=0,xy=0,yy=0,sx=0,sy=0,n=0;
 for(let j=0;j<s;j++)for(let i=0;i<s;i++)if(data[(j*s+i)*4+3]>=150){
   const x=i*c.width/s,y=j*c.height/s;
   xx+=x*x;yy+=y*y;xy+=x*y;sx+=x;sy+=y;n++
 }
 return .5*Math.atan2(2*(xy-sx*sy/n),xx-yy-(sx*sx-sy*sy)/n)
}
export function straight(c,k,turn=0){
 if(k==='top'||k==='bottom'){
   let angle=-principal(c);
   if(c.height>c.width&&angle>0)angle-=Math.PI;
   return orient(c,angle+turn*Math.PI)
 }
 return turn?orient(c,Math.PI):c
}
export async function asCanvas(src){
 const i=await readImage(src),c=document.createElement('canvas');
 c.width=i.naturalWidth;c.height=i.naturalHeight;
 if(c.width*c.height>4800000)throw Error('视图尺寸过大');
 c.getContext('2d').drawImage(i,0,0);return c
}
export function preview(r){
 const cut=trimCut(r),w=cut.width,h=cut.height;
 if(w<24||h<24)throw Error('车身太小，请靠近后重拍。');
 return {cut:cut.toDataURL('image/png'),w,h}
}
export function frame(r){
 const p=preview(r);
 return {matte:r.alpha.toDataURL('image/png'),image:studioFrame(r),ratio:4/3,cut:p.cut,version:3}
}
export function restored(c,result){
 const {image,ratio,matte,cut}=frame(result);
 return {...c,...(c.scene?{}:{image,ratio}),original:c.original||c.image,matte,cut,version:3}
}
export async function upgrade(c){
 const original=c.original||c.image,r=await fromMask(original,c.matte);
 const out=restored({...c,original,scene:!!c.scene||(!c.version&&original!==c.image),cuts:{...c.cuts}},r);
 for(const k of directions)if(c.photos?.[k]&&!out.cuts[k])try{
   const p=await fromMask(c.photos[k]);
   out.cuts[k]=preview(p).cut;
   out.masks={...out.masks,[k]:p.alpha.toDataURL('image/png')}
 }catch{}
 const {inspect}=await import('./recognize.js');
 const {slot:key,turn}=inspect(trimCut(r));
 if(key&&!out.cuts[key]){
  out.coverKey=key;out.turn={...c.turn,[key]:turn};
  out.photos={...c.photos,[key]:original};
  out.cuts[key]=out.cut;
  out.masks={...out.masks,[key]:out.matte}
 }
 return out
}
