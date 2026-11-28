import {gradeReferenceFrame} from './reference-grade.js?v=local-look-20261128';
export class FrameGrader{
  constructor(){this.pending=new Map();this.sequence=0;this.mode='Worker Initialize';this.lastMs=0;try{this.worker=new Worker(new URL('./grade-worker.js?v=local-look-20261128',import.meta.url),{type:'module'});this.worker.onmessage=({data})=>{const request=this.pending.get(data.id);if(!request)return;this.pending.delete(data.id);this.mode='Worker';this.lastMs=data.ms||0;data.error?request.reject(Error(data.error)):request.resolve([data.white,data.blue]);};this.worker.onerror=()=>{const worker=this.worker;this.worker=null;worker?.terminate();for(const request of this.pending.values())request.reject(Error('Visual Processing Worker Unable to run'));this.pending.clear();};}catch{this.worker=null;}}
  async grade(white,blue,labels,width,height){
    const fallback=()=>{const start=performance.now(),result=gradeReferenceFrame(white,blue,labels,width,height);this.mode='Main-thread fallback';this.lastMs=performance.now()-start;return result;};
    if(!this.worker)return fallback();
    const id=++this.sequence,w=new Uint8ClampedArray(white),b=new Uint8ClampedArray(blue),mask=new Uint8Array(labels);
    try{return await new Promise((resolve,reject)=>{this.pending.set(id,{resolve,reject});this.worker.postMessage({id,white:w,blue:b,labels:mask,width,height},[w.buffer,b.buffer,mask.buffer]);});}
    catch{this.pending.delete(id);return fallback();}
  }
  close(){this.worker?.terminate();for(const request of this.pending.values())request.reject(Error('Page closed'));this.pending.clear();this.worker=null;}
}
