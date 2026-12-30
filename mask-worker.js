// Runs U²-NetP on-device. No image is sent to an inference service.
let model;
// Load both resources concurrently. With gzip support only 7.5 MB need
// to cross the network. Progress is based on bytes read, not elapsed time.
async function init(){
 const compress=typeof DecompressionStream==='function';
 const name='ort-wasm-simd.wasm',sizes=[compress?2897708:10551547,4574861];
 const counts=[0,0];let previous=-1,at=0;
 const signal=()=>{
  const percent=Math.min(99,Math.floor(100*(counts[0]+counts[1])/(sizes[0]+sizes[1])));
  if(percent!==previous||Date.now()-at>3500){postMessage({progress:percent});previous=percent;at=Date.now()}
 };
 const read=async(file,k)=>{
  const res=await fetch(new URL('assets/ml/'+file,location.href));
  if(!res.ok)throw Error('识别文件下载失败');
  if(!res.body?.getReader)return res.arrayBuffer();
  const reader=res.body.getReader(),parts=[];
  while(true){
   const {value,done}=await reader.read();if(done)break;
   counts[k]+=value.length;parts.push(value);signal()
  }
  return new Blob(parts).arrayBuffer()
 };
 signal();
 const loading=Promise.all([read(name+(compress?'.gz':''),0),read('u2netp.onnx',1)]);
 let wasmURL;
 try{
  importScripts('./assets/ml/ort.wasm.min.js');
  const [binary,weights]=await loading;
  let runtime=new Blob([binary],{type:'application/wasm'});
  if(compress&&new Uint8Array(binary)[0]===31){
   const output=runtime.stream().pipeThrough(new DecompressionStream('gzip'));
   runtime=new Blob([await new Response(output).arrayBuffer()],{type:'application/wasm'})
  }
  if(runtime.size!==10551547||weights.byteLength!==sizes[1])throw Error('识别文件未下载完整');
  postMessage({progress:100});
  wasmURL=URL.createObjectURL(runtime);
  ort.env.wasm.wasmPaths={[name]:wasmURL};
  ort.env.wasm.numThreads=1;ort.env.wasm.simd=true;
  return await ort.InferenceSession.create(new Uint8Array(weights),{executionProviders:['wasm'],graphOptimizationLevel:'all'})
 }finally{
  loading.catch(()=>{});
  if(wasmURL)URL.revokeObjectURL(wasmURL)
 }
}
onmessage=async({data:{pixels,id}})=>{
 let s;
 try{s=await(model??=init())}
 catch{postMessage({id,setupFailed:true});return}
 try{
  const n=320*320,values=new Float32Array(n*3),means=[.485,.456,.406],st=[.229,.224,.225];
  for(let j=0;j<3;j++)for(let i=0;i<n;i++)values[j*n+i]=(pixels[4*i+j]/255-means[j])/st[j];
  const output=await s.run({[s.inputNames[0]]:new ort.Tensor('float32',values,[1,3,320,320])});
  const v=output[s.outputNames[0]].data;let min=1,max=0;
  for(const f of v){min=Math.min(min,f);max=Math.max(max,f)}
  if(max-min<.05)throw Error('没有识别到清晰车身');
  const mask=new Uint8ClampedArray(n);
  for(let i=0;i<n;i++)mask[i]=255*((v[i]-min)/(max-min)-.28)/.43;
  postMessage({id,mask},[mask.buffer]);
 }catch(e){postMessage({id,error:String(e.message)})}
}
