// Work in sRGB on a copy of the cutout. Input images and alpha stay intact.
// Estimate the colour of the illumination from muted tones only. A red body
// or a large blue decal must never be mistaken for a white balance target.
const clip=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(lo,hi,v)=>{const t=clip((v-lo)/(hi-lo));return t*t*(3-2*t)};
const quantile=(a,t,fallback=0)=>a.length?a.slice().sort((a,b)=>a-b)[Math.floor((a.length-1)*t)]:fallback;
const median=(a,fallback=0)=>quantile(a,.5,fallback);
const profiles=new WeakMap();
function sample(c){
 if(profiles.has(c))return profiles.get(c);
 const w=128,h=96,thumb=document.createElement('canvas');thumb.width=w;thumb.height=h;
 const ctx=thumb.getContext('2d');ctx.drawImage(c,0,0,w,h);
 const data=ctx.getImageData(0,0,w,h).data;
 let n=0,bright=0,grey=0,vivid=0,hot=0;
 const highs=[],shadows=[],luma=[],warm=[],cool=[];
 for(let i=0;i<data.length;i+=4){
  if(data[i+3]<203)continue;
  const r=data[i],g=data[i+1],b=data[i+2],v=.26*r+.6*g+.14*b;
  const delta=Math.max(r,g,b)-Math.min(r,g,b);
  n++;
  if(v<17||v>247)continue;
  if(v>105)bright++;
  if(delta<.16*v+4)grey++;
  if(delta>Math.max(35,v*.46))vivid++;
  if(delta<.24*v+5){
   const rg=(r-g)/(v+40),bg=(b-g)/(v+40);
   (v>130?highs:shadows).push([rg,bg]);luma.push(v)
  }
  if(v>46&&r>g+5&&g>b+3&&delta<.58*v){
   warm.push((r-b)/(v+12));if(v<123)hot++
  }
  if(v>46&&b>g+4&&g>r+4&&delta<.51*v)cool.push((b-r)/(v+12))
 }
 const tone=(k)=>{
  if(highs.length<Math.max(40,n*.04)||shadows.length<40)return 0;
  const a=median(highs.map(p=>p[k])),b=median(shadows.map(p=>p[k]));
  return a*b>0?clip(.67*a+.33*b,-.105,.105):0
 };
 const neutral=smooth(.36,.68,grey/Math.max(1,n))*(1-smooth(.065,.24,vivid/Math.max(1,n)));
 const s={l:quantile(luma,.8),neutral,n,bright,vivid:vivid/Math.max(n,1),
  rg:tone(0),bg:tone(1),warm:warm.length/Math.max(1,n),cool:cool.length/Math.max(1,n),hot:hot/Math.max(1,n)};
 profiles.set(c,s);return s
}
function balance(c,s,key,common){
 const copy=document.createElement('canvas'),w=copy.width=c.width,h=copy.height=c.height;
 const g=copy.getContext('2d');g.drawImage(c,0,0);
 const img=g.getImageData(0,0,w,h),d=img.data;
 const steel=Math.min(s.neutral,common.neutral+.2);
 const amber=steel*smooth(.025,.125,s.warm+s.hot*.9);
 const blue=steel*smooth(.04,.14,s.cool);
 const exposure=key==='bottom'||!s.l||!common.l?0:clip((common.l-s.l)/Math.max(s.l,80),-.095,.11)*steel;
 // Preserve high-chroma detail and narrow contrasting markings, especially
 // tail lamps. Reduce only broad environment tints coherent with the sample.
 for(let i=0;i<d.length;i+=4){
  if(!d[i+3])continue;
  const r=d[i],g=d[i+1],b=d[i+2],y=.26*r+.6*g+.14*b;
  const spread=Math.max(r,g,b)-Math.min(r,g,b);
  const sat=spread/(y+28),peak=smooth(215,251,y);
  const rg=r-g,gb=g-b,red=rg>0&&gb>0;
  // Keep lamps, cool decals and saturated bodywork. Only a diffuse
  // amber reflection on an otherwise neutral car can cross this guard.
  const lamp=smooth(1.41,1.665,r/Math.max(1,g))*(1-smooth(1.36,1.52,g/Math.max(1,b)));
  const coloured=smooth(.28,.52,sat)*(1-smooth(.30,.77,steel)*smooth(.026,.091,s.hot));
  const strength=(1-lamp)*(1-coloured);
  if(strength<.001)continue;
  const fr=red?smooth(.04,.22,gb/Math.max(1,rg)):0;
  const fb=gb<0&&rg<0?smooth(.13,.38,rg/Math.min(-1,gb)):0;
  const hue=smooth(.025,.15,sat);
  const upper=1-smooth(.32,.52,Math.floor(i/4/w)/h);
  const reflection=upper*fr*smooth(.09,.19,s.warm)*smooth(.035,.12,s.hot)*smooth(.56,.90,steel);
  const guard=1-smooth(.38+reflection*.43,.73+reflection*.26,sat);
  const env=(fr*amber+fb*blue)*hue*guard;
  const safe=(1-smooth(.12,.39,sat))*smooth(14,55,y);
  const local=steel*safe*smooth(.005,.13,sat);
  const k=clip(Math.max(.93*env,local*.53,.93*reflection*hue*guard),0,.95);
  const corrected=(y+38)*safe*steel,dr=corrected*s.rg,db=corrected*s.bg;
  const shift=(.26*dr+.14*db)*(1-k);
  const value=y+shift+exposure*y*(1-peak)*safe-peak*6*steel*safe-y*.25*k*reflection*smooth(84,184,y);
  d[i]=r+strength*(value+(r-y-dr)*(1-k)-r);
  d[i+1]=g+strength*(value+(g-y)*(1-k)-g);
  d[i+2]=b+strength*(value+(b-y-db)*(1-k)-b)
 }
 g.putImageData(img,0,0);return copy
}
export function neutralViews(views){
 const entries=Object.entries(views),metrics=entries.filter(([k])=>k!=='bottom').map(([,c])=>sample(c));
 const common={neutral:median(metrics.map(s=>s.neutral)),l:median(metrics.filter(s=>s.bright>s.n*.15&&s.neutral>.3).map(s=>s.l))};
 return Object.fromEntries(entries.map(([k,c])=>[k,balance(c,sample(c),k,common)]))
}
export function neutralCut(c){return balance(c,sample(c),'cover',sample(c))}
