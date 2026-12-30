// All distances are measured in the supplied cutouts. No make, name or file
// identity is used. Match edges in the photographed plane before unwarping.
const clip=(v,l=0,h=1)=>Math.min(h,Math.max(l,v)),mix=(a,b,f)=>a+(b-a)*f;
function median(a,f=0){if(!a.length)return f;a.sort((x,y)=>x-y);return a[Math.floor(a.length/2)]}
const range=(n,fn)=>Array.from({length:n},(_,i)=>fn(i/(n-1),i));
function image(c){
 const w=280,h=clip(Math.round(w*c.height/c.width),50,310),s=document.createElement('canvas');
 s.width=w;s.height=h;
 const g=s.getContext('2d');g.drawImage(c,0,0,w,h);
 const p=g.getImageData(0,0,w,h).data;
 const L=new Uint8Array(w*h),top=[],bottom=[],left=[],right=[];
 for(let x=0;x<w;x++){top.push(h);bottom.push(0)}
 for(let y=0;y<h;y++){
  left.push(w);right.push(0);
  for(let x=0;x<w;x++){
   const i=x+w*y,j=i*4;if(p[j+3]<136)continue;
   L[i]=p[j]*.28+p[j+1]*.58+p[j+2]*.14;
   top[x]=Math.min(top[x],y);bottom[x]=y;left[y]=Math.min(left[y],x);right[y]=x
  }
 }
 const light=(x,y)=>L[clip(Math.round(y*h),0,h-1)*w+clip(Math.round(x*w),0,w-1)];
 return {w,h,light,top,bottom,left,right}
}
// Search for a coherent edge across a band. A single glint or sticker
// should not dominate the edge tracked across the entire windscreen.
function transition(i,lo,hi,vertical,polarity){
 const lines=[];
 for(let j=0;j<=76;j++){
  const t=mix(lo,hi,j/76),m=range(15,v=>{
   const off=.23+.54*v;
   const at=d=>vertical?i.light(off,t+d):i.light(t+d,off);
   const step=((at(.02)+at(.034))-(at(-.02)+at(-.034)))*.5;
   return clip(polarity*step,-100,150)
  });
  const score=median(m)*.7+m.reduce((a,b)=>a+b,0)/m.length*.3;
  lines.push({t,score})
 }
 const b=lines.reduce((a,b)=>a.score>b.score?a:b);
 const near=lines.filter(p=>p.score>b.score*.75&&Math.abs(p.t-b.t)<.030);
 return {x:median(near.map(p=>p.t),b.t),q:clip((b.score-14)/55)}
}
export function planView(views,marks){
 const roof=image(views.top),end=image(views.rear||views.front);
 const wind=transition(roof,.145,.365,false,-1),base=transition(end,.285,.56,true,1);
 const l=x=>clip(Math.round(x*roof.w),2,roof.w-3);
 const widthAt=x=>(roof.bottom[l(x)]-roof.top[l(x)])/roof.h;
 const span=median(range(41,u=>widthAt(mix(.08,.88,u))));
 const planWidth=span*views.top.height/views.top.width;
 const nominal=views.bottom?views.bottom.height/views.bottom.width:marks.width;
 if(Math.abs(planWidth-nominal)<.085)marks.width=clip(mix(nominal,planWidth,.26),.25,.63);
 const glassBase=mix(.43,base.x,base.q);
 const endHeight=clip((views.rear||views.front).height/(views.rear||views.front).width*marks.width,.18,.58);
 const slope=clip((median(range(21,t=>end.top[Math.round(end.w*(.18+t*.16))]))-median(range(21,t=>end.top[Math.round(end.w*(.66+t*.16))])))/end.h,-.105,.105);
 if(views.rear){
  marks.rear=range(7,v=>{
   const y=mix(.95,glassBase-.018,v);
   const j=clip(Math.round(y*end.h),2,end.h-3);
   let x1=clip(median(end.left.slice(j-2,j+3))/end.w+.014,.008,.078);
   let x2=clip(median(end.right.slice(j-2,j+3))/end.w-.009,.92,.993);
   return [v,x1,clip(y+slope*.43,.03,.978),x2,clip(y-slope*.43,.02,.979)]
  })
 }
 const skew=marks.rear?Math.abs(slope):0;
 marks.rise=mix(marks.rise,endHeight,clip(.15-skew*.55));
 const profile=marks.height,by=t=>profile[clip(Math.round(t*(profile.length-1)),0,profile.length-1)][1];
 const first=profile.find(([t,y])=>t>.12&&t<.5&&y>marks.belt+.105)?.[0]||.28;
 const start=mix(first-.015,wind.x+.01,wind.q*.74);
 marks.bonnet=clip(start,.137,.39);
 const before=by(clip(start-.05)),after=by(clip(start+.25));
 const inclination=clip((after-before)/.32);
 const heightAtTail=clip(1.03-glassBase,.37,.81);
 const rearChange=clip((by(.835)-by(.96))/.28);
 const tilt=marks.nose?clip((before-.48)/.23):0;
 const drop=tilt*inclination*clip(before-.51,0,.105);
 marks.height=profile.map(([x,y])=>{
   const front=clip(1-Math.max(0,x-start)/.155);
   const tail=clip((x-.73)/.18);
   const lift=tail*rearChange*clip((.985-y)*.64,0,.078)*(1-clip((x-.91)/.052));
   const taper=clip(1-x/.15);
   const shoulder=clip(1-Math.abs(x-start)/.098);
   const body=y-drop*(front*(1-.67*taper)+.3*shoulder)+lift;
   const z=views.rear?mix(body,heightAtTail,clip((x-.912)/.055)*rearChange*.84):body;
   return [x,clip(z,.31,1)]
 });
 marks.belt=clip(mix(marks.belt-drop,marks.height[Math.round(start*40)][1],.24),.40,.7);
 const a=marks.nose||.025,z=marks.tail||.975;
 // Track camera offset from the strongest opposed roof edges. Only use
 // a correction when both sides of the cabin are well resolved.
 const roofOffsets=[];
 for(let i=0;i<23;i++){
  const t=.41+i*.016;
  const skin=side=>{
   let at,score=0;
   for(let j=9;j<=26;j++){
    const v=side?1-j/100:j/100;
    const d=Math.abs(roof.light(t,v-.016)-roof.light(t,v+.016))-Math.abs(j-18)*1.6;
    if(d>score){score=d;at=v}
   }
   return score>22?at:undefined
  };
  const low=skin(0),high=skin(1);
  if(low&&high)roofOffsets.push((low+high)/2-.5)
 }
 const offset=roofOffsets.length>=7?clip(median(roofOffsets),-.067,.067):0;
 const rows=range(31,t=>{
  const x=clip(t,a,z),idx=l(x);
  const band=(arr)=>median(arr.slice(Math.max(0,idx-7),idx+8))/roof.h;
  const u=band(roof.top),v=band(roof.bottom);
  const cabin=clip((marks.height[Math.round(t*40)][1]-marks.belt)/Math.max(.1,.97-marks.belt));
  const inset=clip(mix(.056,.153,cabin),.052,.165);
  const mid=mix(clip((u+v)*.5,.43,.57),.5+offset,cabin);
  const half=clip((v-u)*.5,.18,span*.507)*(1-inset*2);
  return [t,mid-half,mid+half]
 });
 marks.plan=rows.map(([t,p,q],i)=>{
  const local=rows.slice(Math.max(0,i-2),i+3),k=clip(Math.min(t,1-t)*8)*.85;
  return [t,mix(p,median(local.map(v=>v[1])),k),mix(q,median(local.map(v=>v[2])),k)]
 });
 marks.crown=clip((marks.width/marks.rise)*.03,.022,.055)
}
// Find straight paint seams between the two tyres. Search sloping line
// segments in image space, scoring repeat support on many horizontal strips.
function seams(d,marks,perspective){
 const {a,b,read}=d,span=b.x-a.x,scale=perspective(d);
 const [front,rear]=marks.axles.map(([x])=>x);
 const results=[];
 for(let x=Math.round(a.x+span*.09);x<b.x-span*.14;x++){
  const f=(x-a.x)/span,y=mix(a.y,b.y,f),ry=mix(a.ry,b.ry,f);
  const t=front+(rear-front)*f/(scale*(1-f)+f);
  let best=null;
  for(let s=-.34;s<=.341;s+=.0425){
   let total=0,hit=0;
   for(let j=0;j<20;j++){
    const dy=ry*(.06-j*.078),px=x+s*dy,py=y+dy;
    const line=read(px,py),l=read(px-1.65,py),r=read(px+1.65,py);
    const edge=Math.max(0,(l+r)*.5-line,line-(l+r)*.5)*.77+Math.abs(l-r)*.16;
    if(edge>16)hit++;
    total+=Math.min(edge,73)
   }
   const score=total/20*.73+hit*1.65-9*Math.abs(s);
   if(!best||score>best.score)best={score,x,y,s,t}
  }
  if(best.score>18)results.push(best)
 }
 const strongest=(start,stop,aim)=>results.filter(v=>v.t>=start&&v.t<=stop).map(v=>({...v,q:v.score-94*Math.abs(v.t-aim)})).sort((a,b)=>b.q-a.q)[0];
 const h=strongest(front+.066,Math.min(.435,front+.215),clip(marks.bonnet+.06,front+.092,.394));
 const pivot=h?.t||front+.117;
 const l=strongest(pivot+.181,Math.min(rear-.116,pivot+.355),pivot+.252);
 return [h,l].map(v=>v&&v.q>15?v:null)
}
export function registerDoors(inputs,marks,perspective){
 const fits=inputs.map(d=>({d,edges:seams(d,marks,perspective)}));
 const x=marks.axles[0][0];
 function combine(index,fallback){
  const a=fits.map(f=>f.edges[index]).filter(Boolean).sort((a,b)=>b.q-a.q);
  if(!a.length)return fallback;
  const keep=a.filter(v=>Math.abs(v.t-a[0].t)<.077);
  return keep.reduce((n,v)=>n+v.t*v.q,0)/keep.reduce((n,v)=>n+v.q,0)
 }
 marks.hinge=clip(combine(0,Math.max(marks.bonnet+.057,x+.092)),x+.065,.458);
 marks.latch=clip(combine(1,marks.hinge+.249),marks.hinge+.168,.764);
 marks.bonnet=Math.min(marks.bonnet,marks.hinge-.015);
 return new Map(fits.map(({d,edges})=>[d,edges]))
}
export function sideMapping(d,marks,get,edges,edge,tail){
 const {w,h,a,b,top,bottom,mirror,read}=d;
 const [front,rear]=marks.axles.map(p=>p[0]),radius=marks.axles[0][1];
 const unit=x=>mirror?1-x/w:x/w;
 const slope=(b.y-a.y)/(b.x-a.x);
 const crop=Math.min(.9,Math.abs(slope)*2.6);
 // Fit one continuous lower glass line to many crossing edges. The slope
 // and projected wheel scale vary with perspective, so score in local radii.
 let line={score:0,y:-1.75,tilt:0};
 for(let base=-2.32;base<-1.03;base+=.05)for(let tilt=-.78;tilt<=.78;tilt+=.08){
  let score=0;
  for(let j=0;j<46;j++){
   const t=.345+j*.0101,{x,y,r}=get(d,t);
   const at=y+(base+tilt*(t-.56))*r;
   const delta=read(x,at+1.5)-read(x,at-1.5);
   score+=Math.min(110,Math.abs(delta))*.8+Math.min(74,Math.max(0,delta))*.2
  }
  score=score/46-9*Math.abs(base+1.78)-6*Math.abs(tilt);
  if(score>line.score)line={score,y:base,tilt}
 }
 const rows=range(41,(t,i)=>{
  const {x,y,r}=get(d,t);
  const depth=t<front?mix(edge,a.x,clip((t-(marks.nose||.025))/(front-(marks.nose||.025)))):t>rear?mix(b.x,tail,clip((t-rear)/((marks.tail||.975)-rear))):x;
  const px=clip(depth,3,w-4),idx=Math.round(px),height=marks.height[i][1];
  const max=marks.rise*r/radius,skew=clip(r*1.05*slope,-r*.58,r*.58);
  const low=Math.min(bottom[idx]-1.2,y+r*(.52-.15*crop-.24*crop*(t-.25)));
  const roofX=clip(px+skew*mix(.11,1.89,clip((t-.21)/.63)),3,w-4);
  const skinTop=top[Math.round(roofX)];
  const cabin=clip((height-marks.belt)/Math.max(.12,1-marks.belt));
  const first=y+r-max*(height+.014*crop);
  const influence=clip((cabin-.57)/.32)*crop;
  const tailSlope=clip((t-.52)/.35);
  const cap=clip(skinTop+r*(.47-.36*tailSlope),skinTop+.8,low-4);
  const roofY=clip(mix(first,cap,influence)-r*crop*tailSlope*.18,skinTop+1,low-3);
  let midX=px+skew*(.22+.59*tailSlope);
  const inferred=y+r-max*marks.belt;
  const horizon=y+(line.y+line.tilt*(t-.56))*r;
  const midY=clip(mix(inferred,horizon,clip((line.score-7)/16)),roofY+1,low-1);
  let lowX=px;
  // Interpolate between measured seams. Local offsets would squeeze a
  // strip of texture at every door boundary and bend the painted trim.
  const pins=[[front,0,0],[rear,0,0]];
  for(const [k,seam] of edges.entries())if(seam){
   const key=k?marks.latch:marks.hinge;
   if(Math.abs(seam.t-key)>.078||key>=rear||key<=front)continue;
   const pt=get(d,key),bias=pt.r*slope*.26;
   const at=v=>seam.x+seam.s*(v-seam.y);
   const target=pt.y+(line.y+line.tilt*(key-.56))*pt.r;
   pins.push([key,clip(at(pt.y+pt.r*.34)-pt.x,-.65*pt.r,.65*pt.r),clip(at(target)-pt.x-bias,-.56*pt.r,.56*pt.r)])
  }
  pins.sort((u,v)=>u[0]-v[0]);
  for(let j=1;j<pins.length;j++){
   const u=pins[j-1],v=pins[j];if(t<u[0]||t>v[0])continue;
   const f=(t-u[0])/(v[0]-u[0]);
   lowX+=mix(u[1],v[1],f);midX+=mix(u[2],v[2],f);
   break
  }
  return [t,unit(lowX),low/h,unit(midX),midY/h,unit(roofX),roofY/h]
 });
 return rows.map((r,i)=>r.map((v,j)=>{
   if(!j||!i||i===rows.length-1)return v;
   const p=rows[i-1][j],q=rows[i+1][j];
   return mix(v,(p+q)/2,j===4?.67:.32)
 }))
}
