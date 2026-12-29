import * as T from './assets/three.module.js';
import {profile} from './photo.js';
import {fromFile} from './data.js';
import {specOf,styles} from './tuning.js';
const pi=Math.PI,mix=(a,b,t)=>a+(b-a)*t,bound=(x,a,b)=>Math.max(a,Math.min(b,x));
const V=(x,y,z)=>new T.Vector3(x,y,z);
function group(p,x=0,y=0,z=0){const o=new T.Group();p.add(o);o.position.set(x,y,z);return o}
function material(color,roughness=.42,metalness=.1,rest={}){
 return new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide,...rest});
}
function mesh(p,g,m,x=0,y=0,z=0){const o=new T.Mesh(g,m);o.position.set(x,y,z);p.add(o);return o}
function box(p,m,x,y,z,w,h,d,r=0){
 const g=new T.BoxGeometry(w,h,d,r?4:1,r?4:1,r?4:1);
 if(r){
  const pos=g.attributes.position,norm=g.attributes.normal;r=Math.min(r,w/2,h/2,d/2);
  const half=V(w/2-r,h/2-r,d/2-r);
  for(let i=0;i<pos.count;i++){
   const pt=new T.Vector3().fromBufferAttribute(pos,i);
   const core=pt.clone().clamp(half.clone().negate(),half),dir=pt.sub(core).normalize();
   core.addScaledVector(dir,r);pos.setXYZ(i,...core);norm.setXYZ(i,...dir);
  }
 }
 return mesh(p,g,m,x,y,z)
}
function orb(p,m,x,y,z,w,h,d){
 const o=mesh(p,new T.SphereGeometry(1,32,18),m,x,y,z);o.scale.set(w,h,d);return o
}
function ring(p,m,x,y,z,r,t,n=60){return mesh(p,new T.TorusGeometry(r,t,10,n),m,x,y,z)}
function cyl(p,m,x,y,z,r,len,axis='z',n=48){
 const obj=mesh(p,new T.CylinderGeometry(r,r,len,n),m,x,y,z);
 if(axis==='z')obj.rotation.x=pi/2;else if(axis==='x')obj.rotation.z=pi/2;return obj
}
function rod(p,m,a,b,t=.015){
 const from=V(...a),to=V(...b),mid=from.clone().lerp(to,.5),diff=to.sub(from);
 const obj=cyl(p,m,...mid,t,diff.length()+.008,'y',10);obj.quaternion.setFromUnitVectors(V(0,1,0),diff.normalize());return obj
}
function spline(p,m,pts,t=.012){
 return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(x=>V(...x))),Math.max(10,pts.length*3),t,8,false),m)
}
function patch(p,m,fn,nu=24,nv=8){
 const v=[],idx=[],uv=[];
 for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){
   const u=i/nu,t=j/nv;v.push(...fn(u,t));uv.push(u,t);
   const k=i*(nv+1)+j;if(i*j)idx.push(k-nv-2,k-1,k,k-nv-2,k,k-nv-1)
 }
 const g=new T.BufferGeometry();g.setIndex(idx);g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();return mesh(p,g,m)
}
function sample(fn,n=32){return Array.from({length:n+1},(_,i)=>fn(i/n))}
function canvasMap(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}
function studioLights(scene,renderer){
 const map=canvasMap(1024,512,(ctx,w,h)=>{
   ctx.fillStyle='#343a45';ctx.fillRect(0,0,w,h);
   const grad=ctx.createLinearGradient(0,0,0,h);
   for(const [n,c] of [[0,'#b9c6d1'],[.22,'#8394ac'],[.41,'#353c4b'],[.52,'#151822'],[.58,'#55545a'],[1,'#a09e9a']])grad.addColorStop(n,c);
   ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
   for(const [x,y,a,b,c] of [[5,18,360,92,'#fff'],[50,140,320,16,'#fff'],[50,161,320,8,'#fff'],[405,90,172,113,'#fffaf3'],[600,15,390,75,'#f4fbff'],[660,109,290,27,'white'],[10,200,88,82,'white'],[740,155,20,138,'#c4d2e9'],[767,155,20,138,'#e9edf4'],[794,155,20,138,'white'],[821,155,20,138,'white'],[924,179,100,48,'white']]){
    ctx.fillStyle=c;ctx.fillRect(x,y,a,b)
   }
 });
 map.mapping=T.EquirectangularReflectionMapping;
 const pm=new T.PMREMGenerator(renderer),env=pm.fromEquirectangular(map);map.dispose();pm.dispose();
 scene.environment=env.texture;scene.environmentIntensity=1.65;
 scene.add(new T.HemisphereLight(0xeaf3ff,0xc1a99c,1.0));
 for(const [x,y,z,col,intensity] of [[-4,6,4,0xfff4e8,2.1],[4,3,-4,0xffffff,2.7],[-2,2,-4,0xd6e7ff,1.15]]){
  const d=new T.DirectionalLight(col,intensity);d.position.set(x,y,z);scene.add(d)
 }
 return env;
}
function shadow(p,x,y,z,w,h,opacity){
 const map=canvasMap(256,128,(ctx,w,h)=>{
   ctx.scale(w/2,h/2);const g=ctx.createRadialGradient(1,1,0,1,1,1);
   g.addColorStop(0,'#000');g.addColorStop(.53,'#000e');g.addColorStop(.8,'#0004');g.addColorStop(1,'#0000');ctx.fillStyle=g;ctx.fillRect(0,0,2,2)
 });
 const m=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,opacity});const o=mesh(p,new T.PlaneGeometry(w,h),m,x,y,z);o.rotation.x=-pi/2;return o;
}
function buildCar(parent,c,pic){
 const opt=specOf(c.spec),root=group(parent),suv=c.shape==='suv',mini=c.shape==='mini',sport=c.shape==='sport',sportWing=opt.wing??(sport&&!/300|复古|经典/i.test(c.model)&&c.id!=='s6'),saloon=c.shape==='sedan';
 const vintage=opt.style?opt.style===3:saloon&&/ae86|trueno|熊猫|八六/i.test(c.model);
 const boxy=suv||mini;
 const paint=new T.MeshPhysicalMaterial({color:c.paint,metalness:.34,roughness:.24,clearcoat:1,clearcoatRoughness:.12,side:T.DoubleSide});
 const dark=material(0x15171e,.42,.36),black=material(0x080a0f,.55,.12),vinyl=material(0x262931,.65,.03),alloy=material(0xa0a6b3,.27,.86),polished=material(0xe0e4ec,.18,.92),disc=material(0x5d6065,.5,.7),rubber=material(0x141419,.8,0),rim=material(saloon&&!vintage?0xb99253:mini?0xdce1e6:0x3b3d46,.26,.89);
 const brake=material(0xeb3014,.34,.42),warm=material(0xc97427,.28,.32),seat=material(sport?0x8b1a1a:mini?0xb56d3d:0x313339,.68,.03),glass=material(0x14202b,.09,.44,{transparent:true,opacity:.741,depthWrite:false}),red=material(0x940315,.21,.35,{emissive:0x630006}),lamp=material(0xe7ebed,.16,.68,{emissive:0x282e34});
 const ticks=opt.profile||pic;
 const baseWheel=suv?.42:mini?.325:.371;
 const hasAxles=ticks?.front>.08&&ticks?.back>.56&&ticks?.radius>.04;
 const photoWheel=hasAxles?bound(ticks.radius*4.56,baseWheel*.888,baseWheel*1.087):baseWheel;
 const W=(suv?.99:mini?.89:.965)*opt.track/100,R=bound((hasAxles?mix(baseWheel,photoWheel,.6):baseWheel)*opt.wheel/100,baseWheel*.89,suv?.469:sport?.389:mini?.361:.416),L=2.28,axis=bound((mini?1.52:hasAxles?mix(1.44,2.28*(ticks.back-ticks.front),.55):1.44)*opt.base/100,R+1.009,1.602),base=suv?.245:mini?.169:.123,waist=suv?1.17:mini?1.03:saloon?.956:.888;
 const wedge=sport&&(opt.style?opt.style===2:/ferra|f40|兰博|法拉利|lambor|hurac|aventador|超跑|迈凯|mclaren|nsx|corvette|莲花|lotus/i.test(c.model));
 
 const spoiler=opt.wing??(sportWing||saloon&&!vintage);

 const roofPaint=mini&&c.sample?material(0xf0eae2,.23,.4):paint;
 const ratio=ticks&&ticks.aspect>1.4?bound((boxy?2.08:3.12)/ticks.aspect,.89,1.1):1;
 const H=(suv?1.92:mini?1.71:saloon?1.43:wedge?1.15:1.31)*mix(1,ratio,.43)*(opt.height/100);
 const D=-.855,B=suv?.31:mini?.47:sport?.646:.502,F=boxy?-.894:-.874;
 const a=(suv?-.59:mini?-.48:wedge?-.014:sport?-.08:-.264)+(ticks&&ticks.start>.18?bound((ticks.start-.375)*2.6,-.14,.13):0);
 const b=(suv?1.97:mini?1.77:saloon?.844:.795)+(ticks&&ticks.end>.54&&!boxy?bound((ticks.end-.735)*1.5,-.09,.16):0);
 const end=suv?2.142:mini?2.065:sport?1.792:1.538,rw=W*(boxy?.862:.737),low=W*.945;
 const top=x=>waist+(x<F?(suv?-.055:mini?-.114:saloon?-.155:wedge?-.339:-.31)*Math.pow((F-x)/(F+L),1.65):.013*Math.sin((x-F)*.86))-(x>1.55?(suv?.025:sport?.115:.055)*Math.pow((x-1.55)/.73,2):0);
 const swell=x=>Math.exp(-(((Math.abs(x)-axis)/.43)**2))*(sport?.125:boxy?.016:.056);
 const width=x=>W-(boxy?.054:sport?.187:.113)*Math.exp(-(x+L)/(sport?.223:.133))-(boxy?.04:sport?.102:.068)*Math.exp(-(L-x)/.155)+swell(x)*.384-(boxy?0:.018)*Math.exp(-((x/.87)**2));
 const arch=x=>{const dx=Math.abs(Math.abs(x)-axis),r=R+.048;return dx<r?R+Math.sqrt(r*r-dx*dx):dx<r+.034?mix(R,base,(dx-r)/.034):base};
 const shoulder=x=>top(x)+swell(x)-.035;
 const sideZ=(x,v)=>width(x)-.037*(1-v)-.022*(v**12)-.014*Math.sin(Math.PI*2*v);
 const side=(x,v,s)=>[x,mix(arch(x),shoulder(x),v),s*sideZ(x,v)];
 const hoodWidth=.59;
 const panel=(x,t,s)=>{
   const ww=sideZ(x,1);const z=mix(hoodWidth,ww,t);
   const rise=Math.sin(t*pi*.80)+.412*t**4;
   return [x,top(x)+swell(x)*rise-.035*t**5+.012*Math.sin(t*pi),s*z]
 };
 const cabin=group(root),doors=[],lights=[],textures=[],panels=[],handles=[],upper=[],printed=new Set();
 const trim=(m,x,y,z,w,h,d,r)=>box(root,m,x,y,z,w,h,d,r);
 const ground=shadow(root,.02,.003,0,6.4,3.52,.51);shadow(root,0,.006,0,5.64,2.65,.85);
 shadow(root,.11,.006,0,5.1,2.88,.59);
 for(const d of [-1,1]){
  trim(black,d*1.521,base+.235,0,1.354,.448,1.28,.1);
  trim(vinyl,d*.901,base+.334,0,.09,.62,1.791,.033);
  trim(black,d*1.3,base+.019,0,1.69,.062,1.538,.023);
 }
 trim(black,0,base+.06,0,4.33,.12,1.32,.018);trim(vinyl,0,base+.095,0,1.97,.12,1.8,.04);
 const hood=group(root,F,top(F),0),lid=group(hood,-F,-top(F),0);
 const bonnet=(x,t)=>[x,top(x)+.043*(1-t*t),t*hoodWidth];
 upper.push(patch(lid,paint,(u,v)=>bonnet(mix(-L+.017,F-.011,u),2*v-1),36,18));
 patch(lid,dark,(u,v)=>{let [x,y,z]=bonnet(mix(-L+.025,F-.02,u),2*v-1);return[x,y-.031,z*.97]},20,8);
 for(const side of [-1,1])spline(lid,paint,sample(u=>bonnet(mix(-L+.016,F-.01,u),side)),.014);
 for(const x of [-L+.02,F-.01])spline(lid,paint,sample(v=>bonnet(x,2*v-1)),.015);
 for(const [start,stop] of [[end,L]]){
  upper.push(patch(root,paint,(u,v)=>bonnet(mix(start,stop,u),2*v-1),42,16))
 }
 // Passenger compartment aperture, door skins and raised wheel arches are separate surfaces.
 for(const s of [1,-1]){
  const pivot=group(root,D,0,s*W),door=group(pivot,-D,0,-s*W);doors.push(pivot);
  for(const [lo,hi,p] of [[-L,D-.007,root],[D+.007,B-.008,door],[B+.008,L,root]]){
   const skin=patch(p,paint,(u,v)=>side(mix(lo,hi,u),v,s),p===door?32:124,18);
   panels.push({p,lo,hi,s,skin});
   if(p===root)upper.push(patch(p,paint,(u,v)=>panel(mix(lo,hi,u),v,s),48,16));
   else patch(p,paint,(u,v)=>panel(mix(lo,hi,u),v,s),48,16);
  }
  for(const x of [D,B]){
   spline(root,black,sample(t=>side(x,t,s),16),.007);
   const inset=x===D?-.042:.042;
   trim(dark,x+inset,.5*waist+.06,s*(W-.145),.075,waist-.125,.135,.029);
   patch(root,paint,(u,v)=>{const p=side(x,u,s);p[2]-=s*.084*v;return p},14,2);
   patch(door,paint,(u,v)=>{const p=side(x-inset*.24,u,s);p[2]-=s*.147*v;return p},14,2);
  }
  trim(dark,1.441,waist-.074,s*.686,1.36,.16,.241,.05);
  trim(vinyl,1.348,.55,s*.613,1.112,.514,.126,.047);
  trim(vinyl,1.53,waist-.109,0,1.36,.123,1.438,.046);
  trim(black,-1.42,.482,s*.628,1.484,.469,.087,.028);
  trim(black,-.905,.592,s*.681,.2,.55,.267,.045);
  trim(paint,1.145,waist-.001,s*.71,.76,.047,.325,.018);
  for(const d of [-1,1]){
   const x=d*axis;
   spline(root,suv?dark:paint,sample(v=>{
    const xx=x+(R+.047)*Math.cos(pi*v);return[xx,R+(R+.047)*Math.sin(pi*v),s*(width(xx)-.008)]
   },52),suv?.043:.014);
   cyl(root,black,x,R,s*(W-.235),R+.034,.09);
   wheel(x,s)
  }
  trim(dark,0,base+.038,s*(W-.03),2.005,.085,.123,.025);
  trim(paint,0,base+.092,s*W,1.94,.045,.062,.015);
  box(door,dark,(B+D)/2,waist*.55,s*(W-.126),B-D-.025,waist*.67,.093,.04);
  box(door,seat,(B+D)/2,waist*.64,s*(W-.174),B-D-.26,.235,.045,.022);
  box(door,vinyl,(B+D)/2,.51,s*(W-.205),.65,.077,.087,.025);
  box(door,polished,-.29,waist*.7,s*(W-.211),.205,.018,.031,.006);
  handles.push({s,items:[box(door,black,B-.185,waist-.162,s*(W-.004),.225,.053,.023,.009),
   box(door,mini?polished:paint,B-.185,waist-.15,s*(W+.006),.192,.027,.032,.008)]});
  const windowPt=(t,v)=>[mix(mix(F+.059,B,t),mix(a+.048,B,t),v),mix(waist+.021,H-.055,v)+Math.sin(v*pi)*(boxy?.014:.038),s*(mix(low,rw,v)+Math.sin(v*pi)*.022)];
  patch(door,glass,windowPt,14,9);
  for(const i of [0,1]){
   spline(door,dark,sample(t=>windowPt(t,i),8),.019);
   spline(door,dark,sample(v=>windowPt(i,v),8),.022)
  }
  // Quarter glass and pillars.
  const quarter=(t,v)=>[mix(B+.042,mix(end-.066,b-.036,v),t),mix(waist+.021,H-.055,v)+Math.sin(v*pi)*(boxy?.014:.038),s*(mix(low,rw,v)+Math.sin(v*pi)*.022)];
  patch(root,glass,quarter,12,9);
  for(const i of [0,1]){
   spline(root,boxy?paint:dark,sample(t=>quarter(t,i),7),.022);
   spline(root,paint,sample(v=>quarter(i,v),8),i?.066:.031)
  }
  if(boxy){rod(root,dark,[1.15,waist+.04,low*s],[1.15,H-.04,rw*s],.039);
   trim(paint,1.013,waist-.145,s*(W-.003),.18,.038,.033,.01)}
  rod(door,black,[D+.19,waist+.015,s*low],[D+.23,waist+.13,1.045*s],.028);
  orb(door,paint,D+.21,waist+.144,s*1.092,.095,.069,.126);
  orb(door,polished,D+.273,waist+.142,s*1.102,.036,.052,.097);
  const pillar=(front,v)=>[mix(front?F:end,front?a:b,v),mix(waist+.019,H-.032,v)+Math.sin(v*pi)*(boxy?.014:.038),s*(mix(low,rw,v)+Math.sin(v*pi)*.022)];
  for(const front of [true,false])spline(root,paint,sample(v=>pillar(front,v),18),front?.043:.063);
  spline(root,roofPaint,sample(t=>[mix(a,b,t),H-.039+.036*Math.sin(t*pi),rw*s],18),.039);
  spline(root,paint,sample(t=>quarter(1,t)),.047);
  patch(root,paint,(t,v)=>{let l=quarter(1,v),r=pillar(false,v);return l.map((k,i)=>mix(k,r[i],t))},3,17);
  if(suv||mini){
   for(let j=0;j<3;j++)trim(boxy?polished:dark,1.19+.061*j,waist-.184,s*(W+.009),.022,.072,.019,.009);
  }
  const chair=group(cabin,.045,base+.14,.435*s);
  box(chair,black,.08,.035,0,.646,.105,.58,.045);box(chair,seat,.042,.117,0,.62,.13,.529,.06);
  box(chair,seat,.339,.421,0,.17,.635,.515,.084).rotation.z=-.156;
  box(chair,seat,.399,.786,0,.155,.199,.321,.068);
  for(const j of [-1,1]){orb(chair,vinyl,.25,.42,.24*j,.095,.294,.058).rotation.z=-.175;box(chair,vinyl,.046,.17,.232*j,.54,.106,.091,.045)}
  for(let j=0;j<5;j++)box(chair,vinyl,.244+.016*j,.23+.093*j,0,.021,.009,.35);
 }
 upper.push(patch(root,roofPaint,(u,v)=>[mix(a,b,u)+.043*Math.sin(pi*v)*(u*2-1),H-.023+.059*Math.sin(v*pi)+.036*Math.sin(u*pi),mix(-rw,rw,v)],28,28));
 for(const front of [true,false]){
  const wind=(u,v)=>[mix(front?F:end,front?a:b,v)+(front?-1:1)*.085*Math.sin(pi*u)*(1-.48*v),mix(waist+.019,H-.03,v)+.05*Math.sin(u*pi)+Math.sin(v*pi)*(boxy?.014:.038),mix(-1,1,u)*(mix(low,rw,v)+Math.sin(v*pi)*.022)];
  patch(root,glass,wind,24,12);
  for(const v of [0,1])spline(root,v?roofPaint:black,sample(u=>wind(u,v)),v?.03:.02);
  patch(root,front?dark:paint,(u,v)=>{const [x,y,z]=wind(u,0);return [x+v*(front?.123:-.114),y-.062*v,z]},30,4);
  if(front)for(const u of [.12,.5])rod(root,dark,wind(u,.055),wind(u+.32,.1),.014)
 }
 trim(vinyl,-.727,waist-.125,0,.361,.226,1.71,.06);
 trim(black,.12,base+.197,0,1.39,.158,.21,.041);
 trim(black,.846,.56,0,.21,.58,1.61,.06);
 trim(alloy,-.36,base+.337,0,.087,.14,.044,.018);orb(root,black,-.36,base+.416,0,.059,.052,.054);
 const steer=group(root,-.418,waist-.095,.447);steer.rotation.z=-.34;
 ring(steer,black,0,0,0,.185,.022).rotation.y=pi/2;cyl(steer,alloy,0,0,0,.063,.078,'x');
 for(const o of [[0,0,.17],[0,0,-.17],[0,-.18,0]])rod(steer,dark,[0,0,0],o,.021);
 // Mechanical details under the hood.
 const block=group(root,-1.466,waist-(wedge?.358:sport?.331:.282),0);
 box(block,black,-.069,-.139,0,1.316,.178,1.25,.035);box(block,disc,0,.015,0,.614,.193,.65,.031);
 box(block,dark,0,.124,0,.632,.061,.24,.023);
 for(const s of [1,-1]){
  box(block,brake,0,.123,s*.231,.668,.087,.217,.027);
  for(let i=0;i<5;i++)box(block,polished,-.23+i*.109,.174,s*.228,.032,.019,.157,.009);
  spline(block,alloy,[[.33,.01,s*.22],[.424,.105,s*.397],[.228,.12,s*.491],[-.3,.025,s*.49],[-.524,-.042,s*.33]],.042);
  box(block,dark,-.51,-.04,s*.17,.128,.104,.516,.025);
  cyl(block,alloy,.355,.084,s*.425,.084,.055,'y');
 }
 cyl(block,warm,-.209,.18,.252,.045,.023,'y');
 for(let i=0;i<7;i++)box(block,polished,-.195+i*.065,.16,0,.021,.018,.142);
 // Radiused bumper shells with independent grilles, splitters and lamp assemblies.
 for(const f of [-1,1]){
  const curve=(u,v)=>{
    const t=2*u-1,ax=Math.abs(t),z=t*sideZ(f*L,v),endTop=top(f*L)+.04*(1-ax*ax)-.035*ax**6;
    const bow=(.035+(sport?.128:.077)*Math.sin(pi*v))*(1-ax**(boxy?5:3));
    return [f*(L+bow),mix(base,endTop,v),z]
  };
  patch(root,paint,curve,48,21);
  patch(root,paint,(u,v)=>{const [x,y,z]=curve(u,1);return [x-v*f*.085,y+v*(f===-1?.017:.01),z]},48,6);
  patch(root,black,(u,v)=>{const [x,y,z]=curve(u,0);return [x+f*.117*(1-v),y-.021,(z*1.08)]},44,4);
  spline(root,dark,sample(u=>{const [x,y,z]=curve(u,0);return [x+f*.116,y-.002,z*1.08]}),.03);
 }
 const intake=(x,y,z,w,h,angle=0)=>{
  const part=group(root,x,y,z);part.rotation.y=angle;
  box(part,dark,0,0,0,.06,h+.034,w+.027,.028);box(part,black,-.03,0,0,.04,h,w,.018);
  const n=Math.max(2,Math.round(h/.045));
  for(let j=0;j<n;j++)box(part,disc,-.054,((j+.5)/n-.5)*h,0,.018,.01,w-.041);
  return part
 };
 if(sport&&!vintage){
   intake(-L-.129,base+.162,0,.835,.182);
   for(const s of [1,-1]){
    intake(-L-.077,base+.159,s*.604,.319,.217,s*.273);
    trim(dark,-L-.119,base+.317,s*.571,.068,.043,.306,.013).rotation.y=s*.25;
    trim(lamp,-L-.151,base+.318,s*.571,.026,.017,.282,.006).rotation.y=s*.25;
    
    if(!wedge){
     const head=group(root,-2.128,top(-2.128)+.03,s*.689);
     head.rotation.z=-.862;head.rotation.y=-s*.133;
     orb(head,paint,.044,-.006,0,.105,.206,.173);
     orb(head,black,-.02,0,0,.066,.174,.142);
     ring(head,alloy,-.052,0,0,.134,.012).scale.y=1.168;
     head.children.at(-1).rotation.y=pi/2;
     const led=ring(head,lamp,-.079,0,0,.111,.009);led.rotation.y=pi/2;led.scale.y=1.153;
     cyl(head,disc,-.079,0,0,.069,.015,'x');
     orb(head,glass,-.091,0,0,.031,.061,.061);
     for(const i of [-1,1])for(const j of [-1,1])orb(head,lamp,-.095,.065*i,.057*j,.009,.021,.015)
    }else{
     const head=group(root,-2.123,top(-2.123)+.017,s*.692);head.rotation.z=-1.033;head.rotation.y=-s*.13;
     box(head,dark,0,0,0,.106,.25,.219,.05);
     for(const j of [0,1,2])rod(head,lamp,[-.061,-.081+.046*j,-s*.087],[-.061,-.041+.046*j,s*.089],.011);
     trim(black,1.084,1.025,s*.769,.17,.122,.031,.016).rotation.z=-.24
    }
    trim(black,-.922,.66,s*(W-.033),.047,.113,.03,.01);
    for(const x of [-1.734,-1.571,-1.408]){
     const xx=x+.05,yy=top(xx)+swell(xx)*1.022;
     trim(dark,xx,yy+.004,s*.819,.036,.024,.134,.009).rotation.z=x<-1.51?.319:.081;
    }
   }
   for(const z of [-.262,.262]){
    const scoop=group(lid,-1.424,top(-1.424)+.032,z);
    scoop.rotation.z=.139;
    box(scoop,black,0,0,0,.156,.016,.113,.006)
   }
 }else if(mini){
   intake(-L-.086,.562,0,.839,.444);
   for(let j=0;j<7;j++)trim(polished,-L-.156,.39+j*.057,0,.021,.022,.815,.006);
   trim(polished,-L-.123,.267,0,.126,.083,1.715,.031);
   for(const s of [1,-1]){
    orb(root,polished,-L-.066,.785,s*.637,.084,.177,.165);
    cyl(root,alloy,-L-.126,.785,s*.637,.141,.085,'x');
    cyl(root,lamp,-L-.17,.785,s*.637,.119,.026,'x');
    ring(root,polished,-L-.184,.785,s*.637,.126,.011).rotation.y=pi/2;
    cyl(root,warm,-L-.11,.487,s*.655,.059,.08,'x');
    trim(polished,-L-.167,.296,s*.508,.088,.191,.081,.03);
    trim(polished,.006,waist+.008,s*low,3.995,.029,.03,.013)
   }
 }else if(suv){
   trim(dark,-L-.082,.63,0,.086,.689,1.687,.039);
   intake(-L-.123,.762,0,.816,.353);
   for(let i=0;i<8;i++)trim(alloy,-L-.186,.766,(i-3.5)*.092,.015,.345,.014);
   trim(dark,-L-.158,.386,0,.223,.219,1.927,.044);
   trim(alloy,-L-.188,.264,0,.213,.09,.81,.035);
   trim(black,-L-.28,.399,0,.06,.169,.566,.022);
   for(const s of [1,-1]){
    cyl(root,black,-L-.138,.837,s*.627,.171,.068,'x');
    cyl(root,disc,-L-.163,.837,s*.627,.133,.067,'x');
    ring(root,lamp,-L-.201,.837,s*.627,.108,.016).rotation.y=pi/2;
    cyl(root,alloy,-L-.202,.837,s*.627,.056,.015,'x');
    trim(warm,-L-.15,.627,s*.61,.038,.049,.234,.016);
    trim(dark,-.897,.961,s*W,.33,.21,.042,.018);
    trim(black,.842,.76,s*W,.05,.41,.024,.01);
    trim(dark,.009,.203,s*(W+.04),1.899,.064,.177,.018);
    trim(alloy,.697,waist-.171,s*W,.203,.038,.035,.014)
   }
 }else{
   intake(-L-.092,base+.193,0,.82,.231);
   intake(-L-.075,top(-L)-.145,0,.683,.114);
   for(const s of [1,-1]){
    intake(-L-.074,base+.173,s*.648,.283,.141,s*.196);
    const head=group(root,-L-.081,top(-L)-.146,s*.591);head.rotation.y=s*.155;
    box(head,black,0,0,0,.083,.191,.452,.032);
    box(head,disc,-.048,.002,0,.029,.142,.424,.014);
    for(const j of [-1,1]){
     cyl(head,dark,-.066,0,j*.092,.064,.018,'x');
     ring(head,lamp,-.083,0,j*.092,.044,.012).rotation.y=pi/2;
    }
    box(head,lamp,-.071,.056,.006,.018,.016,.39,.006);
    box(head,warm,-.079,-.006,.181*s,.024,.093,.034,.01);
    if(vintage){
     const flip=group(lid,-2.065,.868,s*.451);flip.rotation.z=.14;
     box(flip,black,0,0,0,.235,.186,.262,.019);
     box(flip,lamp,-.112,0,0,.033,.143,.223,.015);
     box(flip,paint,.002,.093,0,.257,.029,.277,.009)
    }
   }
 }
 for(const s of [1,-1]){
  trim(warm,-1.997,top(-2)-.167,s*(width(-2)+.009),.116,.027,.014,.006);
  const z=s*.643;
  if(suv||mini){
   trim(black,L+.067,top(L)-.235,z,.078,.404,.211,.029);
   for(const j of [0,1,2])trim(j===1?lamp:red,L+.118,top(L)-.113-.12*j,z,.056,.095,.163,.022)
  }else if(saloon){
   trim(black,L+.077,top(L)-.149,z,.059,.201,.401,.028);
   for(const n of [.554,.722])ring(root,red,L+.121,top(L)-.144,s*n,.059,.019).rotation.y=pi/2;
  }else{
   trim(black,L+.088,top(L)-.128,s*.378,.076,.122,.768,.021);
   trim(red,L+.129,top(L)-.122,s*.379,.018,.06,.76,.008);
   trim(lamp,L+.139,top(L)-.122,s*.619,.013,.013,.212)
  }
  if(!suv&&!mini)for(const n of [.54,.685]){
   cyl(root,alloy,L+.123,base+.102,s*n,.064,.178,'x');cyl(root,black,L+.217,base+.102,s*n,.055,.01,'x')
  }
  if(spoiler){trim(dark,1.96,1.033,s*.586,.105,.413,.037,.013).rotation.z=-.255;trim(dark,2.012,1.247,s*.943,.325,.145,.04,.012)}
  if(suv){spline(root,dark,[[-.435,H+.02,s*.7],[-.33,H+.106,s*.7],[1.764,H+.106,s*.7],[1.865,H+.023,s*.7]],.034)}
 }
 trim(dark,L+.054,base+.114,0,.209,.235,1.655,.06);
 if(!boxy)for(let i=0;i<7;i++)trim(black,L+.154,base+.093,(i-3)*.139,.192,.19,.029,.012);
 if(suv){for(let i=0;i<5;i++)trim(dark,-.262+i*.49,H+.12,0,.083,.036,1.444,.016);cyl(root,rubber,L+.162,1.032,0,.39,.25,'x');cyl(root,rim,L+.288,1.032,0,.254,.028,'x');ring(root,alloy,L+.312,1.032,0,.217,.022).rotation.y=pi/2;for(let i=0;i<5;i++){const u=i*pi*2/5;rod(root,alloy,[L+.322,1.03,0],[L+.322,1.03+.202*Math.cos(u),.202*Math.sin(u)],.028)}}
 if(spoiler)trim(saloon?paint:dark,2.013,1.243,0,.269,.055,1.884,.022).rotation.z=.093;
 const plate=canvasMap(384,104,(ctx,w,h)=>{ctx.fillStyle='#14151a';ctx.fillRect(0,0,w,h);ctx.fillStyle='white';ctx.font='italic 900 70px Arial';ctx.textAlign='center';ctx.fillText('POCKET 64',w/2,77)});
 const badge=new T.MeshBasicMaterial({map:plate});
 for(const f of [-1,1])mesh(root,new T.PlaneGeometry(.411,.113),badge,f*(L+(f===-1?(suv?.314:.196):.175)),f===1?(suv?.415:top(L)-.302):suv?.399:base+.167,0).rotation.y=f*pi/2;
 function wheel(x,s){
   const g=group(root,x,R,s*(W-.101));if(s===-1)g.rotation.y=pi;
   const outer=R*.987,rr=R*(suv?.599:mini?.659:.754);
   const tire=mesh(g,new T.LatheGeometry([[rr-.014,-.124],[outer-.041,-.122],[outer-.012,-.112],[outer,-.086],[outer,.079],[outer-.006,.102],[outer-.03,.119],[rr+.014,.122],[rr,.115]].map(([x,y])=>new T.Vector2(x,y)),64),rubber);tire.rotation.x=pi/2;
   for(const t of [-.062,-.018,.02,.061])ring(g,black,0,0,t,outer-.003,.005);
   ring(g,rubber,0,0,.121,rr+.021,.006);ring(g,black,0,0,.12,outer-.045,.004);
   cyl(g,black,0,0,.026,rr,.104);cyl(g,disc,0,0,.083,rr*.846,.021);ring(g,alloy,0,0,.095,rr*.705,.004);
   box(g,brake,-rr*.64,0,.109,.061,rr*.73,.031,.014);
   ring(g,rim,0,0,.12,rr-.009,.019);ring(g,polished,0,0,.12,rr+.008,.006);
   const spokes=mini?8:suv?6:5;
   for(let i=0;i<spokes;i++){
    const spoke=group(g);spoke.rotation.z=i*2*pi/spokes;
    for(const j of [-1,1])rod(spoke,rim,[0,.035,.136],[j*rr*(suv?.08:.194),rr*.927,.112],suv?.024:.013);
    cyl(spoke,polished,0,.054,.149,.009,.009,'z',8)
   }
   cyl(g,rim,0,0,.127,.072,.026);cyl(g,black,0,0,.149,.042,.024);cyl(g,alloy,0,0,.162,.019,.004);
   shadow(root,x,.008,s*(W-.11),.93,.51,.93)
 }
 root.scale.x=mini?.826:1;
 function decal(image,reverse=false,opacity=.98){
   const {cut,box:q}=image;
   const map=canvasMap(1280,512,(ctx,w,h)=>{
     if(reverse){ctx.translate(w,0);ctx.scale(-1,1)}
     ctx.drawImage(cut,q.x,q.y,q.w,q.h,0,0,w,h);
   });
   return material(0xffffff,.38,.18,{map,transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2})
 }
 function topArt(image){
   const mat=decal(image);
   for(const surface of upper){
    // Keep each overlay under the same pivot as its panel so the bonnet print moves.
    const g=surface.geometry.clone(),{position:pos,uv}=g.attributes;
    for(let i=0;i<pos.count;i++){
     uv.setXY(i,.5+.483*pos.getX(i)/L,.5-.434*pos.getZ(i)/W);
     pos.setY(i,pos.getY(i)+.003)
    }
    textures.push(mesh(surface.parent,g,mat))
   }
 }
 function sideArt(image,reverse,explicit){
   const direction=reverse?-1:1,full=explicit||!!(image.front&&image.back);
   const mat=decal(image,reverse,full?.98:.88);
   // The photo has one reading direction. Never copy its writing onto the opposite panel.
   const flipped=reverse!==image.reverse;
   const xf=image.front?bound(flipped?1-image.back:image.front,.105,.29):.18;
   const xb=image.back?bound(flipped?1-image.front:image.back,.705,.902):.814;
   if(full)printed.add(direction);
   for(const {p,lo,hi,s} of panels){
    if(s!==direction||(!full&&p===root))continue;
    const overlay=patch(p,mat,(u,v)=>{
     const x=mix(lo+.007,hi-.007,u),t=full?mix(.025,.944,v):mix(.086,.828,v);
     const xyz=side(x,t,s);xyz[2]+=s*.005;return xyz
    },82,26);
    const {position:pos,uv}=overlay.geometry.attributes;
    for(let j=0;j<pos.count;j++){
      const x=pos.getX(j),y=pos.getY(j);
      const tx=x<-axis?mix(.01,xf,(x+L)/(L-axis)):x>axis?mix(xb,.99,(x-axis)/(L-axis)):mix(xf,xb,(x+axis)/(2*axis));
      if(full)uv.setXY(j,tx,mix(.023,.994,y/(H+.04)));
      else uv.setXY(j,mix(.365,.648,uv.getX(j)),mix(.167,.51,uv.getY(j)));
    }
    uv.needsUpdate=true;textures.push(overlay);
   }
 }
 return {root,doors,hood,lamp,red,paint,ground,alloy,applyArt(pic,show,views){
  if(show&&!textures.length){
    const reverse=opt.reverse??pic?.reverse;
    if(pic&&!views[reverse?'right':'left']&&(pic.front||!Object.keys(views).length))sideArt(pic,reverse,false);
    if(views.left)sideArt(views.left,false,true);
    if(views.right)sideArt(views.right,true,true);
    if(views.top)topArt(views.top);
  }
  textures.forEach(o=>o.visible=show);
  for(const {s,items} of handles)for(const h of items)h.visible=!(show&&printed.has(s));
 }};
}


function release(p){
 const mats=new Set();
 p.traverse(o=>{o.geometry?.dispose();if(o.material)mats.add(o.material)});
 mats.forEach(m=>{m.map?.dispose();m.dispose()});p.removeFromParent()
}
export function showCar(el,c,ui){
 const {icon,notify}=ui;let cfg=specOf(c.spec);
 const views={},slots={left:'左侧面',right:'右侧面',top:'俯拍'};
 let slot='left';
 const action=(key,label,i)=>`<button type="button" data-ctl="${key}" aria-pressed="false" class="soft">${icon(i)}${label}</button>`;
 const tool=(key,label,i)=>`<button class="round" type="button" data-ctl="${key}" title="${label}" aria-label="${label}">${icon(i)}</button>`;
 const scenes=['摄影棚','樱花大道','晴日沙滩','霓虹夜街','午后车库'];
 el.innerHTML=`<div class="viewport"><canvas tabindex="0" aria-label="小车 3D 视图，拖动或用方向键旋转，双指缩放"></canvas><div class="tools flex">${tool('reset','复位','rotate-ccw')}${tool('plus','放大','zoom-in')}${tool('minus','缩小','zoom-out')}</div><span class="hint3">拖动旋转，双指缩放</span></div>
 <div class="actionbar car-controls">${action('left','左车门','panel-top-open')}${action('right','右车门','panel-top-open')}${action('hood','引擎盖','car-front')}${action('light','车灯','lightbulb')}</div>
 <div class="scene-rail">${scenes.map((label,i)=>`<button class="thumb ${i?'':'on'}" data-view="${i-1}">${i?`<img alt="" src="assets/bg${i-1}.webp">`:'<span class="studio-tile"></span>'}${label}</button>`).join('')}</div>
 <div class="between extras"><button class="minor" id="tune">${icon('sliders-horizontal')}微调</button><button class="minor" data-ctl="rotate">${icon('rotate-3d')}自动旋转</button><button class="minor" data-ctl="livery" hidden>${icon('images')}实拍贴图</button><button class="minor" data-ctl="save">${icon('camera')}拍照保存</button></div>
 <div hidden id="tuner" class="column">
 <div class="between"><strong>微调模型</strong><button class="minor" id="factory">恢复默认</button><button id="doneTune" class="black">${ui.save?'保存设置':'完成'}</button></div>
 <div class="pair">${[['height','车高',89,114],['base','轴距',94,107],['wheel','轮胎',91,109],['track','车宽',94,104]].map(([n,t,l,h])=>`<label class="field">${t}<output for="${n}">${cfg[n]}%</output><input aria-label="${t}" class="trim-range" data-tune="${n}" type="range" id="${n}" min="${l}" max="${h}" value="${cfg[n]}"></label>`).join('')}</div>
 ${c.shape==='sport'||c.shape==='sedan'?`<div class="flex">灯组<div class="switch fill">${styles.map((t,i)=>c.shape==='sedan'&&[1,2].includes(i)?'':`<button data-style="${i}">${t}</button>`).join('')}</div></div>`:''}
 <div class="flex wrap"><button class="soft" data-bool="wing">尾翼</button><button class="soft" data-bool="reverse">照片车头朝右</button></div>
 </div><div class="between profileInfo"><img src="${c.image}" alt="照片参考"><small class="fill" id="carinfo" role="status">正在本机分析车身比例…</small>${ui.save?'<button class="soft" id="addView">补拍</button>':''}</div>
 ${ui.save?`<div id="moreViews" class="column" hidden>
  <div class="between"><strong>补拍涂装</strong><button class="black" id="doneViews">完成</button></div>
  <div class="switch">${Object.entries(slots).map(([k,t])=>`<button data-slot="${k}">${t}</button>`).join('')}</div>
  <div class="flex"><img id="slotPreview" alt="已补拍的照片" hidden><p id="photoHint" class="minor fill"></p></div>
  <input type="file" id="moreCamera" accept="image/*" capture="environment" hidden><input type="file" id="moreAlbum" accept="image/*" hidden>
  <div class="flex"><button id="snapView" class="primary fill">${icon('camera')}拍一张</button><button id="pickView" class="soft fill">${icon('images')}相册</button><button id="clearView" class="red" hidden>移除</button></div>
  <small id="extraInfo" role="status">补拍照片只存本机，随车库备份，不随帖子上传。</small>
 </div>`:''}`;
 const $=s=>el.querySelector(s),viewport=$('.viewport'),canvas=$('canvas'),hint=$('.hint3');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(22,1,.08,75);
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true,powerPreference:'high-performance',preserveDrawingBuffer:true});
 renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
 const env=studioLights(scene,renderer),parent=group(scene);
 let stopped=false,model=buildCar(parent,{...c,spec:cfg},null),picture,current=-1,pending=false;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let tuning=false;const state={left:false,right:false,hood:false,light:false,rotate:false,livery:cfg.livery??false};
 const angles={left:0,right:0,hood:0};
 let az=-.78,alt=.282,zoom=1,spin=0,want=az,elev=alt,touched=false,lastTime=0,raf=0,contextLost=false;
 const images=scenes.slice(1).map((_,i)=>{const img=new Image();img.src='assets/bg'+i+'.webp';return img});
 const color=[0xf4f8ff,0xffeadf,0xfffaff,0x9daafa,0xffd7aa];
 const spot=new T.DirectionalLight(0xffffff,0);spot.position.set(-3,2.45,3);scene.add(spot);
 const lit=new T.PointLight(0xebf4ff,0,3.2);lit.position.set(-2.6,.77,0);parent.add(lit);
 function tune(){
  scene.children.find(o=>o.isHemisphereLight).color.setHex(color[current+1]);
  renderer.toneMappingExposure=[1.05,1.14,1.2,.61,.84][current+1];
  scene.environmentIntensity=[1.55,1.65,1.85,1.05,1.21][current+1];
  spot.color.setHex([0xffffff,0xffc9b3,0xffefd8,0xff4186,0xffc682][current+1]);spot.intensity=[0,.72,.85,3.5,1.45][current+1];
  model.lamp.emissive.setHex(state.light?0xe9faff:0x222930);model.lamp.emissiveIntensity=state.light?6:.55;
  model.red.emissive.setHex(state.light?0xff0015:0x530403);model.red.emissiveIntensity=state.light?2.2:.5;lit.intensity=state.light?2:0;
  if(current>=0)viewport.style.background=`center 56% / cover url("assets/bg${current}.webp")`;else viewport.style.background='';
  model.ground.material.opacity=current===-1?.49:.63;
  wake();
 }
 function fit(){
  const w=viewport.clientWidth,h=viewport.clientHeight;if(w<1||h<1)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();wake();
 }
 function wake(){if(!stopped&&!raf&&!contextLost)raf=requestAnimationFrame(render)}
 function render(ms){
  raf=0;if(stopped||contextLost)return;
  const dt=Math.min(.075,Math.max(.002,(ms-lastTime)/1000));lastTime=ms;
  const k=reduced?1:1-Math.exp(-dt*10);
  let repeat=state.rotate||Math.abs(spin)>.001;
  if(state.rotate&&!pointers.size)want+=dt*.48;
  if(!pointers.size&&Math.abs(spin)>.001){want+=spin;spin*=.86}
  for(const key of ['left','right','hood']){
   const goal=Number(state[key]);angles[key]=mix(angles[key],goal,k);
   if(Math.abs(angles[key]-goal)<.001)angles[key]=goal;else repeat=true
  }
  az=mix(az,want,k);alt=mix(alt,elev,k);
  if(Math.abs(az-want)+Math.abs(alt-elev)>.0005)repeat=true;
  model.doors[0].rotation.y=-1.14*angles.left;model.doors[1].rotation.y=1.14*angles.right;model.hood.rotation.z=-1.038*angles.hood;
  const asp=camera.aspect,baseD=Math.max(7.67,12.47/asp),extent=Math.max(angles.left,angles.right);
  const distance=1.245*baseD*(1+extent*.15+angles.hood*.078+(asp>1.36&&current>=0?.105:0))/zoom;
  const center=c.shape==='suv'?.91:c.shape==='mini'?.82:.68;
  const aim=center+.102*angles.hood-(asp>1.3?.166:0);
  camera.position.set(Math.sin(az)*distance*Math.cos(alt),aim+Math.sin(alt)*distance,Math.cos(az)*distance*Math.cos(alt));
  camera.setViewOffset(viewport.clientWidth,viewport.clientHeight,0,current<0?0:-viewport.clientHeight*(asp<1.33?.111:.05),viewport.clientWidth,viewport.clientHeight);
  camera.lookAt(0,aim,0);
  renderer.render(scene,camera);
  if(repeat)wake()
 }
 function rebuild(){
   if(stopped)return;
   release(model.root);model=buildCar(parent,{...c,spec:cfg},picture);
   if(state.livery)model.applyArt(picture,true,views);
   tune()
 }
 function reflect(){
  const wing=cfg.wing??(c.shape==='sport'&&c.id!=='s6'&&!/300|经典|复古/i.test(c.model)||c.shape==='sedan'&&!/ae86|trueno|熊猫|八六/i.test(c.model));
  el.querySelectorAll('[data-style]').forEach(b=>b.classList.toggle('on',+b.dataset.style===cfg.style));
  el.querySelectorAll('[data-bool]').forEach(b=>{
   let k=b.dataset.bool;
   const active=k==='wing'?wing:k==='reverse'?(cfg.reverse??picture?.reverse):cfg[k];
   b.classList.toggle('on',!!active);b.setAttribute('aria-pressed',!!active)
  });
  el.querySelectorAll('[data-tune]').forEach(b=>{const k=b.dataset.tune;b.value=cfg[k];b.previousElementSibling.textContent=cfg[k]+'%'});
 }
 function sideAngle(offset=0,reverse=cfg.reverse??picture?.reverse){
   const t=reverse?-pi+offset:-offset;
   return t+Math.round((az-t)/(2*pi))*2*pi
 }
 function artInfo(){
   const count=Object.keys(views).length;
   if(count){
    $('#carinfo').textContent=state.livery?'已使用 '+count+' 张本机补拍照。未拍到的部位为模拟。':'已隐藏实拍图案，点「实拍贴图」重新显示。';return
   }
   if(!picture){$('#carinfo').textContent='照片识别未成功，暂用所选车型模拟。建议拍清完整侧面。';return}
   $('#carinfo').textContent=state.livery?(picture.front?'实拍图案仅贴在拍到的一侧，背面和内饰为模拟。':'斜拍图案可能错位。建议用正侧面照，拍清两个车轮。'):'车身按照片比例模拟，正侧面照更适合保留涂装。';
 }
 function selectSlot(key){
  slot=key;spin=0;interact();touched=true;
  for(const b of el.querySelectorAll('[data-slot]')){
    b.classList.toggle('on',b.dataset.slot===slot);
    b.classList.toggle('has',!!c.photos?.[b.dataset.slot]);
    b.setAttribute('aria-pressed',String(b.dataset.slot===slot))
  }
  const img=$('#slotPreview'),source=c.photos?.[slot];
  img.hidden=$('#clearView').hidden=!source;
  if(source)img.src=source;else img.removeAttribute('src');
  $('#photoHint').textContent=slot==='top'?'车头朝左，从正上方拍全车，让引擎盖和车顶图案完整入镜。':'车头朝'+(slot==='left'?'左':'右')+'，镜头与车门等高，拍清完整车身和两个车轮。';
  want=sideAngle(0,key==='right');elev=key==='top'?1.415:.105;zoom=.98;
  state.left=state.right=state.hood=false;updateButtons();wake()
 }
 function moreViews(open){
  interact();$('#moreViews').hidden=!open;el.classList.toggle('tuning',open);
  for(const k of ['.car-controls','.scene-rail','.extras','.profileInfo'])$(k).hidden=open;
  el.closest('dialog').scrollTop=0;
  if(open)selectSlot((cfg.reverse??picture?.reverse)?'left':'right');
  else{
   want=sideAngle(slot==='top'?.31:.61,slot==='right');elev=slot==='top'?.85:.245;zoom=1;artInfo();wake()
  }
 }
 async function changePhoto(file){
   if(pending||stopped)return;
   const key=slot,photo={...c.photos},info=$('#extraInfo');
   if(!file&&!await ui.ask('移除这张补拍照片？','移除','入库原照和其余视角不会改变。'))return;
   if(stopped)return;
   pending=true;info.textContent=file?'正在识别车身和图案…':'正在移除…';
   const lock=on=>el.querySelectorAll('#moreViews button').forEach(b=>b.disabled=on);
   lock(true);
   try{
    let view;
    if(file){
     const shot=await fromFile(file);if(stopped)return;
     view=await profile(shot.image);if(stopped)return;
     if(view.aspect<1.46||view.aspect>5.5)throw Error('请把小车横着放，让车头、车尾都在照片中。');
     photo[key]=shot.image;
    }else delete photo[key];
    const livery=!!(file||Object.keys(photo).length||picture?.front);
    await ui.save({...cfg,livery},photo);if(stopped)return;
    if(view)views[key]=view;else delete views[key];
    cfg.livery=state.livery=livery;
    $('[data-ctl=livery]').hidden=!picture&&!Object.keys(views).length;
    rebuild();selectSlot(key);artInfo();
    info.textContent=file?'已保存到本机。若贴图错位，可换一张正对车身的照片。':'已移除，入库原照仍保留。'
   }catch(e){if(!stopped)info.textContent=e.message||'请换一张清晰的车模照片。'}
   finally{pending=false;if(!stopped)lock(false)}
 }
 if(ui.save){
  $('#addView').disabled=true;
  $('#addView').onclick=()=>moreViews(true);$('#doneViews').onclick=()=>moreViews(false);
  $('#snapView').onclick=()=>$('#moreCamera').click();$('#pickView').onclick=()=>$('#moreAlbum').click();
  for(const input of [$('#moreCamera'),$('#moreAlbum')])input.onchange=()=>{
    const file=input.files[0];input.value='';if(file)changePhoto(file)
  };
  $('#clearView').onclick=()=>changePhoto();
  for(const b of el.querySelectorAll('[data-slot]'))b.onclick=()=>selectSlot(b.dataset.slot)
 }
 function showTune(open){
  tuning=open;interact();$('#tuner').hidden=!open;el.classList.toggle('tuning',open);
  for(const k of ['.car-controls','.scene-rail','.extras','.profileInfo'])$(k).hidden=open;
  el.closest('dialog').scrollTop=0;reflect();
  if(open){
   want=sideAngle();elev=.098;state.left=state.right=state.hood=false;zoom=.956;
  }else{want=sideAngle(.78);elev=.282;zoom=1;artInfo()}
  updateButtons();wake()
 }
 let throttle;
 $('#tune').onclick=()=>showTune(true);
 $('#doneTune').onclick=async()=>{
   const b=$('#doneTune');b.disabled=true;
   try{cfg.livery=state.livery;await ui.save?.(cfg);showTune(false)}
   catch(e){notify(e.message)}finally{b.disabled=false}
 };
 $('#factory').onclick=()=>{cfg=specOf({profile:cfg.profile});state.livery=!!(picture?.front||Object.keys(views).length);want=sideAngle();reflect();updateButtons();rebuild()};
 el.querySelectorAll('[data-tune]').forEach(b=>{
  b.oninput=()=>{cfg[b.dataset.tune]=Number(b.value);b.previousElementSibling.textContent=b.value+'%';clearTimeout(throttle);throttle=setTimeout(rebuild,90)};
  b.onchange=()=>{clearTimeout(throttle);rebuild()}
 });
 el.querySelectorAll('[data-style],[data-bool]').forEach(b=>b.onclick=()=>{
   if(b.dataset.style){cfg.style=+b.dataset.style;want=sideAngle(.89);elev=.25}
   if(b.dataset.bool){
    cfg[b.dataset.bool]=!b.classList.contains('on');
    if(b.dataset.bool==='reverse'){state.livery=!!picture||!!Object.keys(views).length;want=sideAngle();if(!picture)notify('没有可用的入库侧面照')}
   }
   reflect();rebuild()
 });
 function updateButtons(){
  for(const b of el.querySelectorAll('[data-ctl]')){
   const key=b.dataset.ctl;if(!(key in state))continue;
   b.classList.toggle('on',state[key]);b.setAttribute('aria-pressed',String(state[key]))
  }
 }
 function addZoom(f){zoom=bound(zoom*f,.62,2.8);wake()}
 function interact(){hint.hidden=true;spin=0;state.rotate=false;updateButtons()}
 function download(){
  const photo=document.createElement('canvas'),ctx=photo.getContext('2d'),w=photo.width=canvas.width,h=photo.height=canvas.height;
  if(current>=0){
   const d=Math.max(w,h);ctx.drawImage(images[current],(w-d)*.5,(h-d)*.56,d,d)
  }else{const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#fff');g.addColorStop(.6,'#e7e8eb');g.addColorStop(1,'#ceced2');ctx.fillStyle=g;ctx.fillRect(0,0,w,h)}
  ctx.drawImage(canvas,0,0);const a=document.createElement('a');a.download='口袋车库-3D.jpg';a.href=photo.toDataURL('image/jpeg',.95);a.click()
 }
 function toggle(key){
  if(key==='save'){download();return}
  if(key==='plus'||key==='minus'){addZoom(key==='plus'?1.22:1/1.22);return}
  const next=!state[key];interact();touched=true;
  if(key==='reset'){want=sideAngle(.78);elev=.282;zoom=1;state.left=state.right=state.hood=state.light=false}
  else{
   state[key]=next;
   if(next&&['left','right','hood'].includes(key)){
    const t=key==='left'?-.51:key==='right'?-2.63:sideAngle(1.146);
    want=t+Math.round((az-t)/(2*pi))*2*pi;elev=key==='hood'?.586:.394
   }
   if(key==='livery'){model.applyArt(picture,next,views);cfg.livery=next;if(next)want=sideAngle(.35);artInfo();if(ui.save)ui.save(cfg).catch(e=>notify(e.message))}
  }
  updateButtons();tune()
 }
 el.querySelectorAll('[data-ctl]').forEach(b=>b.onclick=()=>toggle(b.dataset.ctl));
 el.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{
  current=+b.dataset.view;el.querySelectorAll('[data-view]').forEach(t=>t.classList.toggle('on',t===b));
  if(current>=0){elev=.19;zoom=.948;hint.hidden=true}
  else{elev=.282;zoom=1}
  tune()
 });
 const pointers=new Map();let travel=0;
 const delta=()=>{const [a,b]=pointers.values();return a&&b?Math.hypot(a.x-b.x,a.y-b.y):0};
 canvas.onpointerdown=e=>{touched=true;interact();travel=0;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});canvas.setPointerCapture(e.pointerId)};
 canvas.onpointermove=e=>{
  const pt=pointers.get(e.pointerId);if(!pt)return;
  const prev=delta(),dx=e.clientX-pt.x,dy=e.clientY-pt.y;travel+=Math.abs(dx)+Math.abs(dy);
  pt.x=e.clientX;pt.y=e.clientY;
  if(pointers.size===2&&prev){addZoom(delta()/prev);spin=0}
  else if(pointers.size===1){want-=dx*5.2/canvas.clientWidth;elev=bound(elev+dy*2.25/canvas.clientHeight,.052,1.36);spin=reduced?0:bound(-dx*.002,-.044,.044)}
  wake()
 };
 canvas.onpointercancel=()=>{pointers.clear();spin=0};
 canvas.onpointerup=e=>{
  if(pointers.size===1&&travel<6){
   const rect=canvas.getBoundingClientRect(),ray=new T.Raycaster();
   ray.setFromCamera({x:(e.clientX-rect.left)*2/rect.width-1,y:1-(e.clientY-rect.top)*2/rect.height},camera);
   const hit=ray.intersectObjects([model.hood,...model.doors],true)[0];
   if(hit){let o=hit.object;while(o&&o!==model.root){
     if(o===model.hood){toggle('hood');break}
     if(model.doors.includes(o)){toggle(o===model.doors[0]?'left':'right');break}o=o.parent
   }}
  }
  pointers.delete(e.pointerId);if(pointers.size)travel=20;wake()
 };
 canvas.onwheel=e=>{e.preventDefault();addZoom(Math.exp(-e.deltaY*.001))};
 canvas.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();interact();want+=(e.key==='ArrowRight'?.38:e.key==='ArrowLeft'?-.38:0);
   elev=bound(elev+(e.key==='ArrowUp'?.136:e.key==='ArrowDown'?-.136:0),.052,1.36);wake()
 };
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();contextLost=true;cancelAnimationFrame(raf);raf=0});
 canvas.addEventListener('webglcontextrestored',()=>{contextLost=false;tune();fit()});
 const observer=new ResizeObserver(fit);observer.observe(viewport);fit();tune();
 async function loadPictures(){
   try{
    const p=await profile(c.original||c.image);
    if(stopped)return;
    picture=p;
    if(!cfg.profile){cfg.profile=specOf({profile:p}).profile;if(c.owner)c.paint=p.color}
   }catch{}
   for(const key of Object.keys(slots)){
    if(stopped)return;
    if(c.photos?.[key])try{views[key]=await profile(c.photos[key])}catch{}
   }
   if(stopped)return;
   const count=Object.keys(views).length;
   if(cfg.livery==null)state.livery=!!(picture?.front||count);
   if(!touched||tuning)want=sideAngle(tuning?0:.78);
   rebuild();reflect();updateButtons();
   $('[data-ctl=livery]').hidden=!picture&&!count;
   artInfo();
   if(count<Object.keys(c.photos||{}).length)$('#carinfo').textContent='部分补拍图未识别，照片还在本机，可以重新补拍。';
   if(ui.save)$('#addView').disabled=false;
   tune();
 }
 loadPictures().catch(()=>{if(!stopped){$('#carinfo').textContent='图案加载失败，可返回照片重新打开。';if(ui.save)$('#addView').disabled=false}});
 return ()=>{stopped=true;clearTimeout(throttle);cancelAnimationFrame(raf);observer.disconnect();release(model.root);env.dispose();renderer.dispose();renderer.forceContextLoss()}
}
