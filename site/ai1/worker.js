// Finds objects in a picture with YOLOX nano (Apache 2.0). Runs on the phone, off the main thread.
const SIZE=416;let run=null;
const NAMES='person,bicycle,car,motorbike,plane,bus,train,truck,boat,traffic light,fire hydrant,stop sign,parking meter,bench,bird,cat,dog,horse,sheep,cow,elephant,bear,zebra,giraffe,backpack,umbrella,handbag,tie,suitcase,frisbee,skis,snowboard,sports ball,kite,baseball bat,baseball glove,skateboard,surfboard,tennis racket,bottle,wine glass,cup,fork,knife,spoon,bowl,banana,apple,sandwich,orange,broccoli,carrot,hot dog,pizza,donut,cake,chair,sofa,plant,bed,table,toilet,TV,laptop,mouse,remote,keyboard,phone,microwave,oven,toaster,sink,fridge,book,clock,vase,scissors,teddy bear,hair dryer,toothbrush'.split(',');
onmessage=async e=>{
  const m=e.data;
  try{
    if(m.base){
      importScripts(m.base+'ort.wasm.min.js');
      ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmPaths=m.base;
      run=await ort.InferenceSession.create(m.base+'yolox_nano.onnx',{executionProviders:['wasm']});
      return postMessage({ready:true});
    }
    const px=new Uint8ClampedArray(m.px),n=SIZE*SIZE,f=new Float32Array(n*3);
    for(let i=0,j=0;i<n;i++,j+=4){f[i]=px[j+2];f[n+i]=px[j+1];f[2*n+i]=px[j]} // the model wants blue, green, red
    const out=await run.run({[run.inputNames[0]]:new ort.Tensor('float32',f,[1,3,SIZE,SIZE])});
    const d=out[run.outputNames[0]].data,found=[];let k=0;
    for(const s of[8,16,32]){const g=SIZE/s;for(let y=0;y<g;y++)for(let x=0;x<g;x++,k+=85){
      const o=d[k+4];if(o<.3)continue;
      let c=0,b=0;for(let i=0;i<80;i++)if(d[k+5+i]>b){b=d[k+5+i];c=i}
      const score=o*b;if(score<.4)continue;
      const w=Math.exp(d[k+2])*s,h=Math.exp(d[k+3])*s;
      found.push({x:(d[k]+x)*s-w/2,y:(d[k+1]+y)*s-h/2,w,h,score,name:NAMES[c]});
    }}
    found.sort((a,b)=>b.score-a.score);
    const keep=[];
    for(const a of found){if(!keep.some(b=>b.name==a.name&&iou(a,b)>.45))keep.push(a);if(keep.length>=30)break}
    postMessage({found:keep});
  }catch(err){postMessage({error:String(err&&err.message||err)})}
};
function iou(a,b){
  const w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y);
  if(w<=0||h<=0)return 0;const i=w*h;return i/(a.w*a.h+b.w*b.h-i);
}
