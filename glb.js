// Write the measured mesh itself. Only export its selected materials and
// hinge tracks, never the capture files, WebGL stage or private garage record.
const align=n=>Math.ceil(n/4)*4;
export function toGLB({root,doors,hood}){
 const doc={extensionsUsed:['KHR_materials_unlit'],asset:{version:'2.0',generator:'Pocket64'},scene:0,scenes:[{nodes:[0]}],nodes:[],meshes:[],materials:[],images:[],textures:[],accessors:[],bufferViews:[],buffers:[],animations:[]};
 const chunks=[],materialMap=new Map(),nodes=new Map();
 let size=0;
 function store(array,target){
  const idx=doc.bufferViews.length;
  doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:array.byteLength,target});
  chunks.push(new Uint8Array(array.buffer,array.byteOffset,array.byteLength));
  size+=align(array.byteLength);return idx
 }
 function attribute(array,group,target,bounds=false){
  const a={bufferView:store(array,target),componentType:array instanceof Float32Array?5126:array instanceof Uint16Array?5123:5125,count:array.length/group,type:group===1?'SCALAR':'VEC'+group};
  if(bounds){
   a.min=Array(group).fill(Infinity);a.max=Array(group).fill(-Infinity);
   for(let i=0;i<array.length;i++){
    const j=i%group;a.min[j]=Math.min(a.min[j],array[i]);a.max[j]=Math.max(a.max[j],array[i])
   }
  }
  return doc.accessors.push(a)-1
 }
 function material(m){
  if(materialMap.has(m))return materialMap.get(m);
  const pbrMetallicRoughness={baseColorFactor:[...m.color.toArray(),1],roughnessFactor:.88,metallicFactor:0};
  if(m.map){
   const url=m.map.image.toDataURL('image/png');
   const file=Uint8Array.from(atob(url.slice(url.indexOf(',')+1)),c=>c.charCodeAt(0));
   const source=doc.images.push({bufferView:store(file),mimeType:'image/png'})-1;
   pbrMetallicRoughness.baseColorTexture={index:doc.textures.push({source})-1}
  }
  const id=doc.materials.push({pbrMetallicRoughness,doubleSided:true,extensions:{KHR_materials_unlit:{}}})-1;
  materialMap.set(m,id);return id
 }
 function visit(o){
  const node={},index=doc.nodes.push(node)-1;nodes.set(o,index);
  if(o===root){node.name='Pocket64';node.scale=o.scale.toArray().map(v=>v/64)}
  if(o.position.lengthSq())node.translation=o.position.toArray();
  if(o.geometry){
   const geo=o.geometry,{position,uv,normal}=geo.attributes;
   const texCoords=uv.array.slice(),normals=normal.array.slice();
   for(let i=1;i<texCoords.length;i+=2)texCoords[i]=1-texCoords[i];
   for(let i=0;i<normals.length;i+=3)if(Math.hypot(normals[i],normals[i+1],normals[i+2])<.001)normals[i+1]=1;
   const attributes={POSITION:attribute(position.array,3,34962,true),NORMAL:attribute(normals,3,34962)};
   if(o.material.map)attributes.TEXCOORD_0=attribute(texCoords,2,34962);
   const prim={attributes,indices:attribute(geo.index.array,1,34963),material:material(o.material)};
   node.mesh=doc.meshes.push({primitives:[prim]})-1
  }
  if(o.children.length)node.children=o.children.map(visit);
  return index
 }
 visit(root);
 const input=attribute(new Float32Array([0,.22,.78,1,2.4,2.62,3.18,3.4]),1,undefined,true);
 const action={name:'Open and close',samplers:[],channels:[]};
 for(const [o,name,axis,radians] of [[doors[0],'Left door',1,-1.15],[doors[1],'Right door',1,1.15],[hood,'Hood',2,-1.015]]){
  const node=nodes.get(o);doc.nodes[node].name=name;
  const track=[0,.10,.9,1,1,.9,.1,0].flatMap(f=>{
   const q=[0,0,0,Math.cos(f*radians/2)];q[axis]=Math.sin(f*radians/2);return q
  });
  const sampler=action.samplers.push({input,output:attribute(new Float32Array(track),4),interpolation:'LINEAR'})-1;
  action.channels.push({sampler,target:{node,path:'rotation'}})
 }
 doc.animations.push(action);doc.buffers.push({byteLength:size});
 const json=new TextEncoder().encode(JSON.stringify(doc)),n=align(json.length);
 const out=new Uint8Array(28+n+size),header=new DataView(out.buffer);
 const word=(i,x)=>header.setUint32(i,x,true);
 word(0,0x46546c67);word(4,2);word(8,out.length);word(12,n);word(16,0x4e4f534a);
 out.fill(32,20,20+n);out.set(json,20);word(20+n,size);word(24+n,0x004e4942);
 let offset=28+n;for(const b of chunks){out.set(b,offset);offset+=align(b.length)}
 return new Blob([out],{type:'model/gltf-binary'})
}
