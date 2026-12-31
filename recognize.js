// Classify one *isolated* subject. Work at the same resolution for a 12 MP
// photo and an imported thumbnail. Never depend on filenames or upload order.
import {principal,straight} from './angles.js';
import {guessSide} from './measure.js';
const clip=x=>Math.min(1,Math.max(0,x));
function features(c){
 const w=144,h=72,small=document.createElement('canvas');small.width=w;small.height=h;
 const g=small.getContext('2d');g.drawImage(c,0,0,w,h);
 const p=g.getImageData(0,0,w,h).data;
 let n=0,mirrored=0,brightness=0,red=0,rx=0,lr=0,rr=0;
 let detail=0,edges=0,inside=0,clipped=0;
 let upper=0,ux=0,lower=0,lx=0,wheels=0,tyres=0,dark=0,bright=0,sat=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(x+y*w)*4;if(p[i+3]<147)continue;
  const u=(x+.5)/w,v=(y+.5)/h,r=p[i],b=p[i+2],green=p[i+1],l=.26*r+.6*green+.14*b;
  n++;brightness+=l;
  if(l>248||l<7)clipped++;
  if(x>1&&x<w-2&&y>1&&y<h-2&&[i-4,i+4,i-w*4,i+w*4].every(k=>p[k+3]>218)){
   const delta=Math.abs(4*green-p[i-3]-p[i+5]-p[i-w*4+1]-p[i+w*4+1]);
   detail+=Math.min(112,delta);inside++;
   if(delta>42)edges++
  }
  if(p[(x+(h-y-1)*w)*4+3]>147)mirrored++;
  if(l<95)dark++;if(l>150)bright++;
  if(Math.max(r,b,green)-Math.min(r,b,green)>48)sat++;
  if(v<.29){upper++;ux+=u}
  if(v>.72){lower++;lx+=u}
  if(Math.abs(u-.5)>.185&&Math.abs(u-.5)<.365&&Math.abs(v-.5)>.31){
   wheels++;if(l<101)tyres++
  }
  if(r>102&&r>green*1.62&&r>b*1.4&&green<b*1.6+7){
    red++;rx+=u;
    if(u<.37)lr++;if(u>.63)rr++
  }
 }
 n=Math.max(1,n);
 // Prefer in-focus detail and usable source size among shots of the same
 // face. Evaluate edges away from the matte and avoid rewarding noise.
 const sharp=clip((detail+edges*52)/Math.max(1,inside)/57);
 const resolution=clip(Math.sqrt(c.width*c.height)/710);
 const quality=clip(.48*resolution+.52*sharp-.4*clipped/n);
 return {quality,ratio:c.width/c.height,solid:n/w/h,mirror:mirrored/n,lum:brightness/n,dark:dark/n,bright:bright/n,sat:sat/n,
  tyre:tyres/Math.max(1,wheels),red:red/n,redX:red?rx/red:.5,lights:Math.min(lr,rr)/n,offset:ux/(upper||1)-.5,lean:ux/(upper||1)-lx/(lower||1)}
}
export function inspect(c){
 const f=features(c),scores={left:0,right:0,top:0,bottom:0,front:0,rear:0};
 const roll=principal(c),rotate=Math.abs(roll)>.088;
 const level=rotate?straight(c,'top'):c;
 const s=level===c?f:features(level);
 if(level!==c)level.width=1;
 const plan=s.ratio>1.44&&s.solid>(rotate?.808:.778)&&s.mirror>.902&&Math.abs(s.lean)<.083&&Math.abs(s.offset)<.063;
 let turn=0;
 if((f.ratio<.83&&s.ratio>1.38)||plan){
  // A dark roof can belong to a light car. Look for tyre patches at all
  // four corners of a dark, largely unpainted underside.
  // Mirrors and a tapering bonnet leave empty space around a roof. In
  // particular avoid treating a black roof as a mandatory bottom shot.
  const cutaway=clip((.91-s.solid)/.07);
  const underside=clip(.36*s.tyre+.35*s.dark+.34*clip((137-s.lum)/56)+.1*clip((s.solid-.8)*8)-.31*clip(s.sat*5)-.24*clip(s.bright*4)-.54*cutaway);
  scores.bottom=clip(.09+underside*.79);
  scores.top=clip(1.08-underside*.83);
  if(s.red>.0015&&s.red<.15&&Math.abs(s.redX-.5)>.32){
   scores.top=.99;scores.bottom*=.58;
   turn=Number(s.redX<.5)
  }
 }else if((f.ratio<1.48&&Math.abs(f.offset)<.115)||f.ratio<1.28||(f.ratio<1.92&&Math.abs(f.lean)<.046&&Math.abs(f.offset)<.055&&f.solid>.71)){
  const rear=clip(f.lights*130)*clip(1.52-f.red*3.4);
  scores.rear=.24+rear*.75;scores.front=.89-rear*.74;
  if(f.ratio>1.39&&Math.abs(f.offset)>.069)scores[f.offset>0?'left':'right']=.59
 }else{
  const tail=f.red>.0019&&f.red<.128&&Math.abs(f.redX-.5)>.25;
  const lean=.76*f.offset+.24*f.lean;
  const direction=tail?f.redX>.5?'left':'right':Math.abs(lean)>.048?lean>0?'left':'right':guessSide(c)||(lean>=0?'left':'right');
  const confidence=tail?.94:.6+.39*clip(Math.abs(lean)*7.1);
  scores[direction]=confidence;scores[direction==='left'?'right':'left']=1-confidence
 }
 const slot=Object.keys(scores).sort((a,b)=>scores[b]-scores[a])[0];
 return {slot,turn,scores,quality:f.quality}
}
const possible=(shot,key)=>shot.scores[key]>=.52&&shot.scores[key]>=shot.scores[shot.slot]*.75;
const rank=(shot,key)=>shot.scores[key]-.5+.32*(shot.quality??0);

// Hold only the strongest candidates in memory, regardless of how many
// photos the phone picker returned. An image can compete for two views.
export function shortlist(pending,shot){
 if(pending.some(s=>s.cut===shot.cut))return pending;
 const options=[...pending,shot],keep=new Set();
 for(const key of Object.keys(shot.scores)){
  const best=options.filter(s=>possible(s,key)).sort((a,b)=>rank(b,key)-rank(a,key));
  for(const s of best.slice(0,2))keep.add(s)
 }
 return options.filter(s=>keep.has(s))
}
// Assign at most one view to each slot. Discard repeats and ambiguous
// positions instead of silently treating a second left view as a roof.
export function groupShots(shots,existing){
 const slots=['left','right','top','rear','front','bottom'].filter(k=>!existing[k]);
 const seen=new Set(Object.values(existing));
 let sets=new Map([[0,{score:0,items:[]}]]);
 for(const shot of shots){
  if(seen.has(shot.cut))continue;
  seen.add(shot.cut);
  const next=new Map(sets);
  for(const [bits,{score,items}] of sets)for(const [i,key] of slots.entries()){
   const bit=1<<i;
   if(bits&bit||!possible(shot,key))continue;
   const id=bits|bit,q=score+rank(shot,key);
   if(!next.has(id)||q>next.get(id).score)next.set(id,{score:q,items:[...items,[key,shot]]})
  }
  sets=next
 }
 return [...sets.values()].sort((a,b)=>b.score-a.score)[0].items
}
