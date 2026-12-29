// Numeric, bounded and versioned for old posts and portable backups.
export const limits={height:[89,114],wheel:[91,109],base:[94,107],track:[94,104]};
export const styles=['自动','圆灯','楔形','翻灯'];
export function specOf(v={}){
 const s={};
 for(const [k,[a,b]] of Object.entries(limits))s[k]=Math.max(a,Math.min(b,Math.round(+v?.[k]||100)));
 s.style=[0,1,2,3].includes(v?.style)?v.style:0;
 for(const k of ['livery','reverse','wing'])if(typeof v?.[k]==='boolean')s[k]=v[k];
 const p=v?.profile;
 if(p&&p.aspect>=1&&p.aspect<6){
  s.profile={};
  for(const k of ['aspect','start','end','front','back','radius'])if(Number.isFinite(+p[k]))s.profile[k]=Math.min(k==='aspect'?6:1,Math.max(0,Math.round(1000*p[k])/1000));
 }
 return s
}
export function packSpec(data){
 const s=specOf(data);
 const values=[s.height,s.wheel,s.base,s.track,0,s.style,s.livery==null?2:+s.livery,0,s.reverse==null?2:+s.reverse,s.wing==null?2:+s.wing];
 if(s.profile)for(const k of ['aspect','start','end','front','back','radius'])values.push(Math.round((s.profile[k]||0)*1000));
 return '〔P64.1/'+values.join('/')+'〕';
}
export function parsePost(item){
 const tag=item.caption?.match(/〔P64\.1\/([0-9/]{15,84})〕$/);
 if(!tag)return item;
 const [height,wheel,base,track,,style,liv,,reverse,wing,aspect,start,end,front,back,radius]=tag[1].split('/').map(Number);
 const profile=aspect?{aspect:aspect/1000,start:start/1000,end:end/1000,front:front/1000,back:back/1000,radius:radius/1000}:null;
 return {...item,caption:item.caption.slice(0,-tag[0].length).trimEnd(),spec:specOf({profile,height,wheel,base,track,style,livery:liv===2?undefined:!!liv,wing:wing===2?undefined:!!wing,reverse:reverse===2?undefined:!!reverse})}
}
