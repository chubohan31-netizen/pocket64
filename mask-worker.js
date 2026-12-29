// Runs U²-NetP on-device. No image is sent to an inference service.
let model;
async function init(){
 importScripts('./assets/ml/ort.wasm.min.js');
 ort.env.wasm.wasmPaths=new URL('assets/ml/',location.href).href;
 ort.env.wasm.numThreads=1;ort.env.wasm.simd=true;
 return ort.InferenceSession.create(new URL('assets/ml/u2netp.onnx',location.href).href,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
}
onmessage=async({data:{pixels,id}})=>{
 try{
  const s=await(model??=init()),n=320*320,values=new Float32Array(n*3),means=[.485,.456,.406],st=[.229,.224,.225];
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
