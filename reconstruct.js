import {neutralViews} from './appearance.js';
import * as T from './assets/three.module.js';
import {measure} from './measure.js';
import {asCanvas,straight,directions} from './angles.js';

const limit=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),lerp=(a,b,k)=>a+(b-a)*k;
const avg=a=>a.reduce((n,v)=>n+v,0)/Math.max(1,a.length);
const median=a=>a.slice().sort((x,y)=>x-y)[a.length>>1];
const ease=(x,a,b)=>{x=limit((x-a)/(b-a));return x*x*(3-2*x)};
function curve(points,x,i=1){
 const a=points.findIndex(p=>p[0]>=x);
 if(a<0)return points.at(-1)[i];
 if(a===0)return points[0][i];
 const p=points[a-1],q=points[a],prev=points[Math.max(0,a-2)],next=points[Math.min(a+1,points.length-1)];
 const dx=q[0]-p[0],t=limit((x-p[0])/Math.max(dx,.0001)),e=t*t*(3-2*t);
 const m=(q[i]-prev[i])/Math.max(.0001,q[0]-prev[0]),n=(next[i]-p[i])/Math.max(.0001,next[0]-p[0]);
 return lerp(p[i],q[i],e)+dx*t*(1-t)*(m*(1-t)-n*t)
}
function scan(c,vertical=false){
 const {width:w,height:h}=c,d=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
 const a=vertical?h:w,b=vertical?w:h,lo=[],hi=[];
 for(let i=0;i<a;i++){
  let l=b,r=0;
  for(let j=0;j<b;j++)if(d[4*(vertical?i*w+j:j*w+i)+3]>137){l=Math.min(l,j);r=j}
  lo.push(l/b);hi.push((r+1)/b)
 }
 function at(x,list,span=.01){
  const off=Math.max(1,Math.floor(span*a)),k=Math.round(limit(x)*(a-1));
  const v=[];for(let i=Math.max(0,k-off);i<=Math.min(a-1,k+off);i++)if(hi[i]>lo[i])v.push(list[i]);
  return v.length?median(v):.5
 }
 return {lo:(x,s)=>at(x,lo,s),hi:(x,s)=>at(x,hi,s),width:(x,s)=>at(x,hi,s)-at(x,lo,s)}
}
function photoMaterial(c){
 // Extend boundary colours into transparent texels for filtering only. No new markings.
 const layer=document.createElement('canvas');layer.width=c.width;layer.height=c.height;
 const g=layer.getContext('2d');g.fillStyle='#28292c';g.fillRect(0,0,c.width,c.height);
 for(let pad of [12,6,3,1])for(let j=0;j<12;j++){
  const dx=Math.round(Math.cos(j*Math.PI/6)*pad),dy=Math.round(Math.sin(j*Math.PI/6)*pad);
  g.drawImage(c,dx,dy)
 }
 g.drawImage(c,0,0);
 const texture=new T.CanvasTexture(layer);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
 return new T.MeshBasicMaterial({map:texture,side:T.DoubleSide,toneMapped:false})
}
function node(parent,x=0,y=0,z=0){
 const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g
}
function patch(parent,material,fn,nu,nv,flip=false){
 const v=[],uv=[],idx=[],n=nv+1;
 for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){
  const [x,y,z,u,t]=fn(i/nu,j/nv);
  v.push(x,y,z);uv.push(limit(u,.001,.999),1-limit(t,.001,.999));
  const k=i*n+j;
  if(i*j)idx.push(k-1-n,k-1,k,k-1-n,k,k-n)
 }
 if(flip)idx.reverse();
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
 const mesh=new T.Mesh(g,material);parent.add(mesh);return mesh
}
// Normalized registration curves can be supplied for skewed views. All fields
// are measured fractions of a cut photograph, never a make or a catalogue ID.
export function registration(v){
 if(!v||typeof v!=='object')return;
 const out={};
 for(const [key,n] of Object.entries({height:2,plan:3,left:7,right:7,front:7,opposite:5,rear:5,axles:4,leftWheels:6,rightWheels:6})){
   const p=v[key];
   if(!Array.isArray(p)||p.length<2||p.length>80||p.some((r,i)=>!Array.isArray(r)||r.length!==n||r.some(a=>!Number.isFinite(a)||a<-.32||a>1.32)||(i&&!key.endsWith('Wheels')&&r[0]<=p[i-1][0])))continue;
   out[key]=p.map(r=>r.slice())
 }
 for(const key of ['width','rise','bonnet','hinge','latch','sill','belt','glass','nose','tail','crown'])if(Number.isFinite(v[key]))out[key]=limit(v[key],0,1);
 if(['left','right'].includes(v.frontSource))out.frontSource=v.frontSource;
 return out
}
export async function frames(c){
 const set={};
 for(const k of directions)if(c.cuts?.[k])set[k]=straight(await asCanvas(c.cuts[k]),k,c.turn?.[k]);
 return set
}
function sideProfile(im,reverse){
 const s=scan(im);
 const x=t=>reverse?1-t:t;
 const ground=(lo,hi)=>{let h=0,u=lo;
  for(let i=lo;i<=hi;i+=.005){const n=s.hi(x(i),.02);if(n>h){u=i;h=n}}
  return {h,u}
 };
 const a=ground(.085,.35),b=ground(.64,.925);
 const bottom=t=>lerp(a.h,b.h,(t-a.u)/Math.max(.18,b.u-a.u));
 const height=t=>bottom(t)-s.lo(x(t),.015);
 const peak=Math.max(.1,...Array.from({length:86},(_,i)=>height(.07+i*.01)));
 const row=t=>[t,limit(height(t)/peak,.25,1.02),limit((bottom(t)-s.hi(x(t),.013))/peak,0,.34)];
 const rows=Array.from({length:81},(_,i)=>row(.018+.964*i/80));
 const lo=t=>curve(rows,t,2),hi=t=>curve(rows,t,1);
 return {hi,lo,peak:peak*im.height/im.width,x,bottom,scale:peak,axles:[a.u,b.u]}
}
export function rebuild(parent,views,input){
 const cal=registration(input||measure(views))||{},mats={};
 for(const [k,v] of Object.entries(neutralViews(views)))mats[k]=photoMaterial(v);
 const sideSamples=['left','right'].filter(k=>views[k]).map(k=>sideProfile(views[k],k==='right'));
 const plan=scan(views.top),end=views.rear||views.front,face=scan(end,true);
 const floor=views.bottom&&scan(views.bottom);
 const samples=Array.from({length:39},(_,i)=>.12+i*.02);
 const transverse=median(samples.map(t=>plan.width(t,.022)));
 const noseToTail=views.top.width;
 const measuredW=transverse*views.top.height/noseToTail;
 const width=limit(cal.width||measuredW,.24,.68);
 const maxFace=Math.max(...samples.map(t=>face.width(t)));
 const rearH=end.height/end.width*width/Math.max(.8,maxFace);
 const sideH=avg(sideSamples.map(s=>s.peak));
 const H=limit(cal.rise||lerp(rearH,sideH,Math.abs(rearH-sideH)<.06?.54:.19),.16,.62);
 const length=4.6,root=node(parent);root.scale.setScalar(length);
 const dark=new T.MeshBasicMaterial({color:0x222329,side:T.DoubleSide});
 const shade=new T.MeshBasicMaterial({color:0x16181c,side:T.DoubleSide});
 const neutral=new T.MeshBasicMaterial({color:0x77787a,side:T.DoubleSide});
 const A=limit(cal.nose??.025,.012,.11),Z=limit(cal.tail??.975,.88,.988);
 const measureY=x=>limit(cal.height?curve(cal.height,x):avg(sideSamples.map(s=>s.hi(x))),.255,1.02);
 const along=(f,n)=>Array.from({length:n},(_,i)=>[i/(n-1),f(i/(n-1))]);
 const elevation=along(x=>avg([-.012,-.006,0,.006,.012].map(d=>measureY(limit(x+d,A,Z)))),101);
 const peak=x=>curve(elevation,x);
 const measuredSpan=along(x=>{
   const count=plan.width(limit(x,A,Z),.014),other=floor?.width(limit(x,A,Z),.012);
   return limit((other?count*.75+other*.25:count)/Math.max(.1,transverse),.58,1.025)
 },90);
 const spanRows=measuredSpan.map(([x],i)=>[x,avg(measuredSpan.slice(Math.max(0,i-2),i+3).map(r=>r[1]))]);
 const radius=x=>width*.5*curve(spanRows,x);
 const belt=limit(cal.belt??median([.065,.115,.155].map(t=>peak(t))),.41,.72);
 const sill=limit(cal.sill??median(samples.map(x=>avg(sideSamples.map(s=>s.lo(x))))),.03,.21);
 const glass=limit(cal.glass??.75,.58,.98);
 const topNarrow=limit(median([.12,.17,.23,.28].map(t=>face.width(t,.025)))/maxFace,.66,.98);
 const arc=(x,y)=>{
   const taper=ease(y,belt,1)*(1-topNarrow);
   return radius(x)*(1-taper-.045*(1-ease(y,.05,.23))-.028*ease(y,.39,belt)+.007*Math.sin(y*16))
 };
 const step=limit(cal.crown??.045,.008,.095);
 const capHeight=x=>peak(x)-step;
 const floorY=x=>cal.height?sill:limit(avg(sideSamples.map(s=>s.lo(x))),0,.28);
 const boundary=x=>radius(x)*lerp(.962,glass,ease(peak(x),belt,.95));
 const topZ=x=>Math.min(boundary(x),arc(x,capHeight(x))-.002);
 function skinZ(x,y){
   const edge=capHeight(x),e=ease(y,Math.max(.12,edge-.05),edge);
   return lerp(arc(x,y),topZ(x),e*.95)
 }
 const mp=cal.plan;
 const roofUV=(x,v)=>{
  const inset=lerp(.066,.165,ease(peak(x),belt,.95));
  const left=mp?curve(mp,x,1):lerp(plan.lo(x,.04),.5,inset*2),right=mp?curve(mp,x,2):lerp(plan.hi(x,.04),.5,inset*2);
  const t=mp?x:limit(x,A,Z);
  return [t,lerp(left,right,(v+1)*.5)]
 };
 const roof=(x,v)=>[x-.5,H*(peak(x)-step*(.09*v*v+.91*v**6)),topZ(x)*v,...roofUV(x,v)];
 const wheelMarks=cal.axles;
 const sideUV=(k,x,y)=>{
  const lines=cal[k];
  if(lines){
   const start=limb(x),u=limit((y-sill)/(start-sill),-.7,1.02),mid=limit((Math.min(start-.012,belt)-sill)/(start-sill),.42,.92);
   const j=u<mid?1:3,v=u<mid?u/mid:(u-mid)/(1-mid);
   return [lerp(curve(lines,x,j),curve(lines,x,j+2),v),lerp(curve(lines,x,j+1),curve(lines,x,j+3),v)]
  }
  const s=sideSamples[k==='right'&&views.left?1:0];
  const v=(1-y/peak(x));
  return [s.x(x),s.bottom(x)-s.scale*s.hi(x)*(1-v)]
 };
 const limb=x=>Math.max(sill+.08,capHeight(x));
 const axle=(wheelMarks||[]).filter(r=>r[0]>.05&&r[0]<.95&&r[1]>.03&&r[1]<.14).slice(0,4);
 const lower=x=>{
  let y=floorY(x);
  for(const [a,r] of axle){
    const d=Math.abs(x-a),rr=r*1.035;
    if(d<rr)y=Math.max(y,(r+Math.sqrt(rr*rr-d*d))/H);
    else if(d<rr+.004)y=Math.max(y,lerp(r/H,sill,(d-rr)/.004))
  }
  return y
 };
 const side=(s,k,x,t)=>{
  const l=lower(x),y=lerp(l,Math.max(l+.002,limb(x)),t);
  let uv=mats[k]?sideUV(k,x,y):[0,0];
  for(const [i,[a,r]] of axle.entries()){
   const p=cal[k+'Wheels']?.[i];if(!p)continue;
   const dx=(x-a)/r,dy=(y*H-r)/r,d=Math.hypot(dx,dy);
   const blend=(1-ease(d,1.07,1.69))*(1-ease(t,.22,.99));
   uv=[lerp(uv[0],p[0]+dx*p[2]+dy*p[4],blend),lerp(uv[1],p[1]-dy*p[3]+dx*p[5],blend)]
  }
  return [x-.5,y*H,s*skinZ(x,y),...uv]
 };
 const roofStart=elevation.find(([x,h])=>x>.13&&h>belt+.09)?.[0]||.29;
 const hinge=limit(cal.hinge??roofStart+.032,.215,.47),latch=limit(cal.latch??hinge+.246,hinge+.15,.74),bonnet=limit(cal.bonnet??roofStart,.135,hinge);
 const doors=[],hood=node(root,bonnet-.5,H*peak(bonnet),0),lid=node(hood,.5-bonnet,-H*peak(bonnet),0);
 // Hinges act on the same triangles and UVs as the closed geometry.
 for(const [a,b] of [[A,bonnet],[bonnet,Z]]){
  for(const [lo,hi] of [[-1,-.796],[-.796,.796],[.796,1]]){
   const moves=b===bonnet&&lo===-.796;
   const seam=elevation.findLast(([x,h])=>x>.67&&h>peak(Z)+.23)?.[0];
   const window=seam&&seam<Z-.018&&a===bonnet&&views.rear;
   patch(moves?lid:root,mats.top,(u,v)=>roof(lerp(a,window?seam:b,u),lerp(lo,hi,v)),Math.ceil(180*(b-a)),moves||lo===-.796?32:7,true);
   if(window)patch(root,mats.rear,(u,v)=>{
     const t=lerp(lo,hi,v),q=roof(lerp(seam,b,u),t);
     q[3]=.5-t*lerp(.288,.425,u);q[4]=lerp(.095,.4,u)-t*.02;
     return q
   },22,24,true);
   if(moves){
    patch(root,shade,(u,v)=>{const p=roof(lerp(a,b,u),lerp(lo,hi,v));p[1]-=.018;return p},32,10);
    patch(lid,dark,(u,v)=>{const p=roof(lerp(a,b,u),lerp(lo,hi,v));p[1]-=.0015;return p},32,14)
   }
  }
 }
 for(const [s,k] of [[1,'left'],[-1,'right']]){
  const m=mats[k]||neutral;
  const d=node(root,hinge-.5,0,s*radius(hinge)),panel=node(d,.5-hinge,0,-s*radius(hinge));doors.push(d);
  for(const [a,b,p] of [[A,hinge,root],[hinge,latch,panel],[latch,Z,root]]){
   const count=Math.ceil(315*(b-a));
   patch(p,m,(u,v)=>side(s,k,lerp(a,b,u),v),count,26,s<0);
   if(p===panel){
    patch(root,shade,(u,v)=>{const z=side(s,k,lerp(a,b,u),v);z[2]*=.89;return z},24,16);
    patch(p,dark,(u,v)=>{const z=side(s,k,lerp(a,b,u),v);z[2]-=s*.003;return z},28,18);
    for(const t of [0,1])patch(p,dark,(u,v)=>{const z=side(s,k,lerp(a,b,u),t);z[2]-=s*.003*v;return z},24,2)
   }
   for(const x of [a,b])patch(p,dark,(u,v)=>{const z=side(s,k,x,u);z[2]-=s*(p===root?.026:.003)*v;return z},28,2);
  }
 }
// Use the photo looking into each end, and the plan silhouette to shape the return.
 for(const [f,k] of [[-1,'front'],[1,'rear']]){
  const x=f<0?A:Z,src=k==='front'&&cal.frontSource?cal.frontSource:k,pts=cal[k],mat=mats[src];
  const edge=limb(x),base=lower(x);
  // On a front three-quarter view the distant lamp may occupy only a
  // few pixels. Use the other photograph for that corner, if available.
  const other=src==='left'?'right':'left',second=k==='front'&&cal.frontSource&&mats[other]&&cal.opposite;
  const join=src==='right'?.70:.30;
  const sideView=mat&&scan(views[src],true);
  const endPt=(u,v,swap=false)=>{
   const across=2*u-1,h=lerp(base,edge,v)+(1-across**6)*step*v;
   const z=lerp(skinZ(x,h),topZ(x),ease(v,.92,1))*across;
   const level=limit(h/peak(x));
   const s=f<0?u:1-u;
   let tu=s,tv=1-level;
   if(swap&&second){
    const t=src==='right'?(s-join)/(1-join):s/join;
    tu=lerp(curve(second,v,1),curve(second,v,3),t);
    tv=lerp(curve(second,v,2),curve(second,v,4),t)
   }else if(pts){
    const a=s<.5?1:3;
    const first=s<.5?(second&&src==='left'?join:0):.5;
    const last=s<.5?.5:(second&&src==='right'?join:1);
    const dist=limit((s-first)/(last-first));
    const amount=second&&src==='left'&&s>=.5?dist*(.68+.32*dist):
      second&&src==='right'&&s<.5?dist*(1.32-.32*dist):dist;
    if(pts[0].length===7){
     tu=lerp(curve(pts,v,a),curve(pts,v,a+2),amount);
     tv=lerp(curve(pts,v,a+1),curve(pts,v,a+3),amount)
    }else{
     tu=lerp(curve(pts,v,1),curve(pts,v,3),s);tv=lerp(curve(pts,v,2),curve(pts,v,4),s)
    }
   }else if(sideView){
    if(k==='rear'&&elevation.some(([u,y])=>u>.67&&y>peak(Z)+.23))tv=lerp(.943,.40,v);
    if(k==='front')tv=lerp(.944,1-limit(peak(A),.37,.93),v);
    tv=limit(tv,.046,.95);
    tu=lerp(sideView.lo(tv,.028),sideView.hi(tv,.028),s)
   }
   const bow=(f<0?A:1-Z)*(1-across**4)*(.69+.31*Math.sin(Math.PI*v));
   return [x-.5+f*bow,H*h,z,tu,tv]
  };
  if(second){
   for(const [lo,hi,swap] of [[0,join,src==='left'],[join,1,src==='right']]){
     patch(root,swap?mats[other]:mat,(u,v)=>endPt(lerp(lo,hi,u),v,swap),Math.round((hi-lo)*60),30)
   }
  }else patch(root,mat||neutral,endPt,48,30,f>0);
  for(const top of [0,1])patch(root,top?mats.top:dark,(u,v)=>{
   const a=endPt(u,top),b=top?roof(x,2*u-1):[x-.5,H*floorY(x),radius(x)*(2*u-1),0,0];
   return [lerp(a[0],b[0],v),lerp(a[1],b[1],v),lerp(a[2],b[2],v),b[3]+f*(1-v)*(1-(2*u-1)**4)*.019,b[4]]
  },48,4);
 }
 const under=views.bottom?scan(views.bottom):null;
 patch(root,mats.bottom||dark,(u,v)=>{
  const x=lerp(A,Z,u),z=2*v-1;
  return [x-.5,H*floorY(x),z*skinZ(x,floorY(x)),x,under?lerp(under.hi(x,.015),under.lo(x,.015),v):v]
 },168,20);
 // Wheel faces, when measured separately, are sampled directly from the two side images.
 for(const [i,[x,r]] of axle.entries()){
  for(const [s,key] of [[1,'left'],[-1,'right']]){
   const p=cal[key+'Wheels']?.[i],sideImage=mats[key];
   const rimZ=s*(radius(x)-.008);
   patch(root,shade,(u,v)=>{
    const a=u*Math.PI*2;
    return [x-.5+r*1.058*Math.cos(a),r+r*1.058*Math.sin(a),rimZ-s*.049*v,0,0]
   },72,2);
   patch(root,dark,(u,v)=>{
    const a=u*Math.PI*2;
    return [x-.5+r*Math.cos(a),r+r*Math.sin(a),rimZ-s*(.048*v-.001),0,0]
   },72,2);
   patch(root,sideImage||dark,(u,v)=>{
    const a=u*2*Math.PI,dx=v*Math.cos(a),dy=v*Math.sin(a),xx=x+r*dx,yy=r*(1+dy)/H;
    const uv=p?[p[0]+dx*p[2]+dy*p[4],p[1]-dy*p[3]+dx*p[5]]:sideImage?sideUV(key,xx,yy):[0,0];
    return [xx-.5,H*yy,rimZ+s*(.001+.002*(1-v*v)),...uv]
   },80,12,s>0)
  }
 }
 root.updateMatrixWorld(true);
 return {root,doors,hood,height:H*length,width:width*length,front:!!(views.front||cal.frontSource),registration:cal}
}
