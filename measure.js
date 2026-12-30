import {planView,registerDoors,sideMapping} from './calibration.js';
// Estimate the projected wheel ellipses on the two sides independently.
// All sampling is performed on a small copy, keeping full-resolution pixels for rendering.
const clip=(x,l,h)=>Math.min(h,Math.max(l,x));
function sidePixels(image,mirror,fast=false){
 const w=260,h=Math.max(35,Math.min(245,Math.round(image.height*w/image.width)));
 const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
 if(mirror){g.translate(w,0);g.scale(-1,1)}
 g.drawImage(image,0,0,w,h);
 const p=g.getImageData(0,0,w,h).data;
 const shade=new Uint8Array(w*h),bottom=[],top=[];
 for(let i=0;i<w;i++){
  top[i]=h;bottom[i]=0;
  for(let j=0;j<h;j++){
   const k=j*w+i;
   if(p[k*4+3]<117){shade[k]=221;continue}
   shade[k]=p[k*4]*.29+p[k*4+1]*.59+p[k*4+2]*.12;
   bottom[i]=j;top[i]=Math.min(j,top[i])
  }
 }
 const read=(x,y)=>x<0||x>w-1||y<0||y>h-1?220:shade[Math.round(x)+w*Math.round(y)];
 const ring=Array.from({length:28},(_,i)=>[Math.cos(i*Math.PI/14),Math.sin(i*Math.PI/14)]);
 function find(l,r){
  let best={score:-1e6};
  for(let x=l;x<=r;x+=2){
   const foot=Math.max(...bottom.slice(Math.max(0,x-4),x+5));
   if(foot<h*.41)continue;
   for(let ry=13;ry<=32;ry+=1)for(let f of [.51,.66,.82,.96,1.055]){
    const y=foot-ry,rx=ry*f;
    if(y<top[x]+ry*.79||x-rx<0||x+rx>w)continue;
    for(let shear of [-.23,0,.23]){
     let score=0,inside=0;
     for(const [u,v] of ring){
       const dx=u*rx+v*shear*ry,dy=v*ry;
       const tire=read(x+dx*.86,y+dy*.86),centre=read(x+dx*.43,y+dy*.43),outside=read(x+dx*1.115,y+dy*1.115);
       score+=clip((outside-tire),-120,163)*.64+clip(137-centre,-56,120)*.61+clip(143-tire,-78,109)*.47;
       if(tire<142)inside++
     }
     score+=inside*36-Math.abs(ry-21)*16;
     if(score>best.score)best={x,y,rx,ry,shear,score}
    }
   }
  }
  return best
 }
 const a=find(22,133),b=find(142,246);
 if(a.score<2170||b.score<2170||b.x-a.x<101||b.x-a.x>205||a.ry/b.ry>1.85||b.ry/a.ry>1.85)return null;
 // Snap to a narrow highlight around the rim, only when a circular edge is
 // visible over most of the ellipse. Dark or multicolour wheels use the tyre.
 function refine(wheel){
  let best=null;
  for(let u=-5;u<=5;u++)for(let v=-4;v<=5;v++){
   const x=wheel.x+u,y=wheel.y+v;
   for(let rr=-6;rr<=1;rr++)for(let dr=-5;dr<=3;dr++)for(const shear of [-.31,-.16,0,.16,.31]){
    const ry=wheel.ry+rr,rx=wheel.rx+dr;
    if(rx<6||rx>ry*1.18||rx<ry*.35||Math.abs(y+ry-bottom[x])>4||x-rx<0||x+rx>=w)continue;
    let score=0,good=0;
    for(const [cos,sin] of ring){
     const dx=cos*rx+sin*shear*ry,dy=sin*ry;
     const band=read(x+dx*.82,y+dy*.82);
     const delta=band-(read(x+dx*.65,y+dy*.65)*.66+read(x+dx*.99,y+dy*.99)*.34);
     score+=clip(delta,-32,112);
     if(delta>32)good++
    }
    score+=good*28-(u*u+v*v+dr*dr+rr*rr)*2;
    if(good>=15&&score>1150&&(!best||score>best.score))best={x,y,rx,ry,shear,score}
   }
  }
  return best||wheel
 }
 return {a:fast?a:refine(a),b:fast?b:refine(b),w,h,top,bottom,mirror,read}
}
export function measure(views){
 const inputs=['left','right'].map(k=>views[k]&&sidePixels(views[k],k==='right')).filter(Boolean);
 if(!inputs.length)return {};
 const ratio=views.bottom?views.bottom.height/views.bottom.width:views.top.height/views.top.width*.93;
 const end=views.rear||views.front;
 const width=clip(ratio,.32,.61),rise=clip(end.height*width/end.width*.977,.22,.52);
 const ref=inputs.reduce((m,d)=>m.b.x-m.a.x>d.b.x-d.a.x?m:d);
 const slope=({a,b})=>(b.y-a.y)/(b.x-a.x);
 const interval=ref.b.x-ref.a.x;
 const oblique=d=>Math.abs(slope(d))>.15||d.a.x>d.w*.32||d.b.x<d.w*.69;
 const slant=oblique(ref);
 const relative=slant?clip(interval/ref.w+.019,.565,.655):interval/ref.w;
 const anchor=clip((ref.a.x+(ref.w-ref.b.x))*.5/ref.w,.13,Math.min(.25,(1-relative)*.52));
 const front=slant?anchor:clip(ref.a.x/ref.w,.12,.26),back=slant?front+relative:clip(ref.b.x/ref.w,.7,.885);
 const radius=clip((ref.a.ry+ref.b.ry)*.5/ref.w*(slant?.953:1),.05,.111);
 const marks={width,rise,axles:[[front,radius,0,0],[back,radius,0,0]]};
 // The farther wheel generally appears smaller. Use the ground line to
 // regularise the two radii when chrome or a dark wheel well masks the rim.
 const perspective=d=>{
   const observed=d.a.ry/d.b.ry,delta=d.a.y-d.b.y;
   const projected=1+delta/(d.h*.98);
   return oblique(d)?clip(observed*.26+projected*.74,.67,1.51):clip(observed,.89,1.12)
 };
 const get=(d,t)=>{
  const {a,b,w}=d,k=(t-front)/(back-front);
  const depth=perspective(d);
  const factor=k<0?k*depth:k>1?1+(k-1)/depth:k*depth/(1-k+k*depth);
  const x=clip(a.x+(b.x-a.x)*factor,1.5,w-2);
  const y=a.y+(x-a.x)*slope(d),r=clip(a.ry*(1+(1/depth-1)*factor),10,34);
  return {x,y,r}
 };
 // Merge the two independent elevations after deprojection. Prefer the
 // less oblique view at disagreement, especially near the bumpers.
 const profiles=inputs.map(d=>{
  const pts=[],slanted=oblique(d);
  const skew=clip(Math.abs(slope(d)),0,.63),frontNear=d.a.y>d.b.y;
  const projected=d.b.x-d.a.x,along=projected/(back-front);
  const excess=clip((d.w-along)/d.w,0,.45);
  const weight=1/(1+skew*skew*18+excess*5);
  for(let i=0;i<=40;i++){
   const t=i/40,{x,y,r}=get(d,t);
   const edge=clip((frontNear?t:1-t)*(1-excess*.32)+excess*.06,.012,.988);
   const col=slanted?(frontNear?edge:1-edge)*d.w:x;
   const upper=d.top[Math.round(col)];
   const parallax=slanted?clip(skew*3.5+excess*4.8,0,1.85):0;
   pts.push(Math.max(.4,(y+r-upper)/r-parallax))
  }
  const high=Math.max(...pts);
  const height=pts.map((v,i)=>{
   const local=pts.slice(Math.max(0,i-1),i+2);
   return clip(local.reduce((n,p)=>n+p,0)/local.length/high,.31,1)
  });
  return {weight,height}
 }).sort((a,b)=>b.weight-a.weight);
 const [main,secondary]=profiles;
 const corrected=main.height.map((value,i)=>{
  const delta=secondary?secondary.height[i]-value:0;
  const weight=secondary?secondary.weight/(main.weight+secondary.weight):0;
  return [i/40,value+clip(delta,-.075,.075)*weight]
 });
 marks.height=corrected;
 marks.belt=clip((corrected[4][1]+corrected[7][1])*.5,.41,.69);
 marks.sill=clip(radius/rise*.48,.055,.18);
 if(slant){
   marks.nose=clip(width*.1,.022,.062);marks.tail=1-marks.nose;
   marks.glass=clip(end.width/end.height*.63,.64,.83)
 }
 planView(views,marks);
 const doorEdges=registerDoors(inputs,marks,perspective);
 const sources=[];
 const pair=!views.front&&inputs.length===2&&inputs.every(({a,b,w})=>a.y>b.y+8&&a.x-a.rx*1.64>w*.12);
 for(const d of inputs){
  const {a,b,mirror,w,h}=d,key=mirror?'right':'left';
  const unit=x=>mirror?1-x/w:x/w;
  const near=a.y>b.y+6&&a.x-a.rx*1.64>w*.105;
  const edge=clip(a.x-a.rx*(near?1.61:2.35),2,a.x*.91);
  const tail=clip(b.x+b.rx*1.9,b.x+3,w-2);
  if(oblique(d))marks[key]=sideMapping(d,marks,get,doorEdges.get(d),edge,tail);
  marks[key+'Wheels']=[a,b].map(o=>[unit(o.x),o.y/h,(mirror?-1:1)*o.rx/w,o.ry/h,(mirror?1:-1)*o.shear*o.ry/w,0]);
  if(!views.front&&oblique(d)&&a.y>b.y&&edge>w*.12){
    const levels=[];
    for(let i=0;i<=4;i++){
      const y=i/4;
      const line=[y];
      for(const u of (mirror?[.04,.75,.945]:[.055,.25,.96])){
       const k=mirror?1-u:u,l=clip(k*edge,1,w-2),t0=d.top[Math.round(l)];
       const first=d.bottom[Math.round(edge*.065)]-3;
       const ground=first+(d.bottom[Math.round(edge*.85)]-first-3)*Math.pow(k,.72);
       const fascia=clip(h*.266,Math.abs(ground-t0)*.28,h*.36);
       line.push(unit(l),clip(Math.max(t0+1,ground-fascia*y)/h,.012,.98))
      }
      levels.push(line)
    }
    if(!pair){
     // Keep the photographed grille offset toward the far edge in a
     // three-quarter view. Use the entire visible headlight just once.
     const q=clip(1-(b.x-a.x)/(.67*w),0,.56);
     for(const row of levels)row[3]=unit(edge*clip(.5-.84*q+.04*row[0],.18,.48))
    }
    sources.push({levels,key,edge,mirror,unit});
  }
 }
 if(sources.length){
  const [main,alt]=sources.sort((a,b)=>b.edge-a.edge);
  marks.frontSource=main.key;
  marks.front=main.levels;
  if(pair&&alt){
    // Centre the grille on the less foreshortened photo and reserve the
    // outer 30% for the better-resolved corner from the other side.
    for(const row of marks.front){
      const j=main.mirror?5:1;
      row[j]=main.unit(main.edge*(.042+.058*row[0]));
      row[j+1]=row[j+1]*.83+row[4]*.17;
      row[3]=main.unit(main.edge*(.205+.05*row[0]));
      row[4]+=.009-.013*row[0];
      const lamp=main.mirror?2:6;
      row[lamp]-=.061*row[0]
    }
    marks.opposite=alt.levels.map(row=>{
      const j=alt.mirror?1:5,edge=row[j],y=row[j+1]-.071*row[0],x=alt.unit(alt.edge*.24);
      const inner=y*.78+row[4]*.22+.01;
      return alt.mirror?[row[0],edge,y,x,inner]:[row[0],x,inner,edge,y]
    })
  }
 }
 return marks
}
export function guessSide(c){
 const found=sidePixels(c,false,true);if(!found)return null;
 const a=found.a,b=found.b;
 if(Math.abs(a.y-b.y)>10)return a.y>b.y?'left':'right';
 const height=t=>found.bottom[t]-found.top[t];
 const score=[30,36,42,48,54].reduce((sum,i)=>sum+height(i)-height(found.w-1-i),0);
 return score>0?'right':'left'
}
