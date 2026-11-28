import {contourField,gradeBody} from './colour-model.js?v=local-look-20261128';
// A revision is an immutable COMPLETE animation set. Never expose a missing
// frame, a partly updated revision, or a raw-colour fallback during playback.
export class ColourPipeline{
 constructor(){this.cache=new Map();this.current=null;this.currentRevision=null;this.desired=null;this.busy=false;this.ready=false;this.fields=new Map();this.waiters=[];}
 async initialize(frames,labels,width,height,settings,revision){this.sources=frames;this.labels=labels;this.width=width;this.height=height;this.desired={settings:JSON.parse(JSON.stringify(settings)),revision};
  const waiting=new Promise((resolve,reject)=>this.waiters.push({resolve,reject}));
  try{this.worker=new Worker(new URL('./colour-worker.js?v=local-look-20261128',import.meta.url),{type:'module'});this.worker.onmessage=({data:m})=>{if(m.type==='ready'){this.ready=true;this.launch();}else if(m.type==='grade'){this.busy=false;if(m.revision===this.desired.revision)this.commit(m.frames,this.inFlight);this.launch();}else if(m.type==='error')this.failover(m.error);};this.worker.onerror=()=>this.failover('Color Grading Worker Unavailable');
   const copies=frames.map(pair=>pair.map(f=>new Uint8ClampedArray(f.data)));this.worker.postMessage({type:'init',frames:copies,labels,width,height},copies.flat().map(p=>p.buffer));
  }catch{this.ready=true;this.launch();}return waiting;
 }
 prepare(settings,revision){if(this.desired?.revision===revision)return;this.desired={settings:JSON.parse(JSON.stringify(settings)),revision};this.launch();}
 launch(){if(!this.ready||this.busy||!this.desired||this.currentRevision===this.desired.revision)return;this.busy=true;this.inFlight=this.desired;
  if(this.worker){this.worker.postMessage({type:'grade',...this.inFlight});return;}
  try{const frames=this.sources.map((pair,i)=>{if(!this.fields.has(i))this.fields.set(i,contourField(this.labels[i],this.width,this.height));return [gradeBody(pair[0].data,this.fields.get(i),this.inFlight.settings.white),gradeBody(pair[1].data,this.fields.get(i),this.inFlight.settings.blue)];});this.busy=false;this.commit(frames,this.inFlight);}catch(e){this.busy=false;for(const w of this.waiters.splice(0))w.reject(e);throw e;}
 }
 commit(frames,request){if(!frames?.length||frames.some(pair=>pair.length!==2))throw Error('Incomplete graded frames');if(this.sources&&frames.length!==this.sources.length)throw Error('Graded frame count mismatch');const complete=frames.map(pair=>{const result=pair.map(data=>({data}));result.revision='batch:'+request.revision;result.settings=request.settings;return result;});this.current=complete;this.currentRevision=request.revision;for(const w of this.waiters.splice(0))w.resolve();}
 failover(message){this.error=message;this.worker?.terminate();this.worker=null;this.ready=true;this.busy=false;this.launch();}
 get(index,source,labels,width,height,settings,revision){if(this.sources){this.prepare(settings,revision);return this.current?.[index]||null;}
  // Deterministic non-worker use for unit checks/small standalone callers.
  const key=index+':'+revision;if(this.cache.has(key))return this.cache.get(key);if(!this.fields.has(index))this.fields.set(index,contourField(labels,width,height));const pair=[{data:gradeBody(source[0].data,this.fields.get(index),settings.white)},{data:gradeBody(source[1].data,this.fields.get(index),settings.blue)}];pair.revision='batch:'+revision;pair.settings=settings;this.cache.set(key,pair);return pair;
 }
}
