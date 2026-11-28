import {ColourPipeline} from './colour-pipeline.js?v=local-look-20261128';
import {fitRect} from '../tracking/core.js?v=local-look-20261128';
import {splitSheepPixels} from './composite.js?v=local-look-20261128';
import {FrameGrader} from './frame-grader.js?v=local-look-20261128';
import {ReferenceEffects,referenceBackground} from './reference-effects.js?v=local-look-20261128';
import {VISUAL_DEFAULTS} from './visual-controls.js?v=local-look-20261128';
export const SHEEP_ZOOM=1.20;
export async function checkedBytes(path,hash){const response=await fetch(path);if(!response.ok)throw Error(`Read failed: ${path}`);const bytes=await response.arrayBuffer();if(hash){const h=await crypto.subtle.digest('SHA-256',bytes);const value=[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('');if(value!==hash)throw Error(`Files do not match manifest: ${path}, Rerun preprocessing`);}return bytes;}
export class Renderer {
  constructor(canvas,manifest){this.canvas=canvas;this.ctx=canvas.getContext('2d');this.m=manifest;this.zoom=SHEEP_ZOOM;this.cache=new Map();this.loading=new Map();this.labels=[];this.layer=document.createElement('canvas');[this.layer.width,this.layer.height]=manifest.size;this.lctx=this.layer.getContext('2d');this.last='';this.background=null;}
  async init(visual){
    await Promise.all(Object.values(this.m.sources).map(s=>checkedBytes(s.file,s.sha256)));
    this.labels=await Promise.all(this.m.frames.map(async f=>{const b=await checkedBytes(f.labels,this.m.files[f.labels]);if(b.byteLength!==this.m.size[0]*this.m.size[1])throw Error('Invalid mask dimensions');return new Uint8Array(b);}));
    this.grader=new FrameGrader();this.artStatus=document.getElementById('visualStatus');for(let i=0;i<this.m.frame_count;i++)await this.load(i);
    if(visual?.colour){this.colourPipeline=new ColourPipeline();await this.colourPipeline.initialize(this.m.frames.map((_,i)=>this.cache.get(i)),this.labels,...this.m.size,visual.colour.settings,visual.colour.revision);}

  }
  async load(index){
    if(this.cache.has(index))return this.cache.get(index);if(this.loading.has(index))return this.loading.get(index);
    const promise=(async()=>{const f=this.m.frames[index];const arrays=[];
      const scratch=document.createElement('canvas');[scratch.width,scratch.height]=this.m.size;const sc=scratch.getContext('2d',{willReadFrequently:true});
      for(const color of ['white','blue']){const bytes=await checkedBytes(f[color],this.m.files[f[color]]);const img=await createImageBitmap(new Blob([bytes],{type:'image/png'}));if(img.width!==this.m.size[0]||img.height!==this.m.size[1])throw Error('Frame size mismatch');sc.clearRect(0,0,scratch.width,scratch.height);sc.drawImage(img,0,0);arrays.push(sc.getImageData(0,0,img.width,img.height));img.close();}
      const graded=await this.grader.grade(arrays[0].data,arrays[1].data,this.labels[index],...this.m.size);arrays.graded=graded.map(data=>({data}));
      if(this.artStatus)this.artStatus.textContent=`Color preprocessing: ${this.grader.mode} · Recent ${this.grader.lastMs.toFixed(1)}ms; Glow uses a screen-space/Target/radius cache; grain textures are reused. This value is not camera latency.`;
      this.cache.set(index,arrays);if(this.colourControl?.settings.enabled)this.colourPipeline?.get(index,arrays,this.labels[index],...this.m.size,this.colourControl.settings,this.colourControl.revision);while(this.cache.size>this.m.frame_count){const old=this.cache.keys().next().value;this.cache.delete(old);}return arrays;
    })();this.loading.set(index,promise);try{return await promise;}finally{this.loading.delete(index);}
  }
  resize(){const d=Math.min(devicePixelRatio||1,2),r=this.canvas.getBoundingClientRect();const w=Math.round(r.width*d),h=Math.round(r.height*d);if(w!==this.canvas.width||h!==this.canvas.height){this.canvas.width=w;this.canvas.height=h;}this.dpr=d;this.fit=fitRect(r.width,r.height,...this.m.size,this.zoom);return r;}
  render(index,target,fx,time,debug,point,tracking,cycle){
    const rect=this.resize(),ctx=this.ctx,visual=fx.visual||VISUAL_DEFAULTS,stored=this.cache.get(index);
    if(!stored){this.load(index).catch(e=>this.error?.(e));this.last='';this.stageStamp='';return;}
    const colour=fx.enabled&&visual.colour?.settings.enabled?visual.colour:null;
    this.colourControl=colour;
    let coloured=null;
    if(colour){this.colourPipeline??=new ColourPipeline();coloured=this.colourPipeline.get(index,stored,this.labels[index],...this.m.size,colour.settings,colour.revision);if(!coloured)throw Error('Complete graded frame set is not ready');}
    const colourStamp=colour&&coloured?(coloured.revision??colour.revision):'before';
    const targets=target instanceof Set?target:new Set(target?[target]:[]),key=`${index}:${[...targets].sort().join(',')}:${!!fx.enabled}`;
    const stamp=[key,colourStamp,rect.width,rect.height,this.dpr,this.zoom,fx.background,fx.glow,fx.enabled,fx.enabled?Object.values(visual).join(','):'',fx.enabled&&visual.noise>0?Math.floor(time/90):0,fx.spotlight?`${Math.round(fx.spotlight.x*4)},${Math.round(fx.spotlight.y*4)},${fx.spotlight.radius},${fx.spotlight.centerAlpha},${fx.spotlight.midAlpha},${fx.spotlight.midStop}`:'',debug,debug&&point?`${point.x},${point.y}`:''].join('|');
    if(stamp===this.stageStamp&&this.lastBackground===this.background)return;
    ctx.setTransform(this.dpr,0,0,this.dpr,0,0);ctx.clearRect(0,0,rect.width,rect.height);ctx.fillStyle=fx.enabled?referenceBackground(fx.background,visual.blackLevel):fx.background;ctx.fillRect(0,0,rect.width,rect.height);
    if(this.background){const fit=fitRect(rect.width,rect.height,this.background.width,this.background.height);ctx.drawImage(this.background,fit.x,fit.y,fit.w,fit.h);}
    // Soft white illumination belongs to the background, underneath ALL sheep.
    // The original white/blue RGBA layers and their glow are never washed out.
    if(fx.spotlight){const {x,y,radius,centerAlpha=.20,midAlpha=.10,midStop=.5}=fx.spotlight,g=ctx.createRadialGradient(x-rect.left,y-rect.top,0,x-rect.left,y-rect.top,radius);g.addColorStop(0,`rgba(255,255,255,${centerAlpha})`);g.addColorStop(midStop,`rgba(255,255,255,${midAlpha})`);g.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.fillRect(0,0,rect.width,rect.height);}
    const frames=fx.enabled&&stored.graded?stored.graded:stored;
    // Move most recently used entry to the end. All twelve frame pairs remain available, so frame changes never await image IO.
    this.cache.delete(index);this.cache.set(index,stored);
    if(!this.blueLayer){this.blueLayer=document.createElement('canvas');[this.blueLayer.width,this.blueLayer.height]=this.m.size;this.bctx=this.blueLayer.getContext('2d');}
    if(key!==this.last){const {base,reveal}=splitSheepPixels(frames[0].data,frames[1].data,this.labels[index],targets);this.lctx.putImageData(new ImageData(base,...this.m.size),0,0);this.bctx.putImageData(new ImageData(reveal,...this.m.size),0,0);
      this.last=key;
    }
    let colourBodies=null;
    if(colour&&coloured){
      if(!this.colourWhite){this.colourWhite=document.createElement('canvas');this.colourBlue=document.createElement('canvas');for(const c of [this.colourWhite,this.colourBlue])[c.width,c.height]=this.m.size;}
      const ck=key+':'+colourStamp;if(ck!==this.colourBodyKey){const {base,reveal}=splitSheepPixels(coloured[0].data,coloured[1].data,this.labels[index],targets);this.colourWhite.getContext('2d').putImageData(new ImageData(base,...this.m.size),0,0);this.colourBlue.getContext('2d').putImageData(new ImageData(reveal,...this.m.size),0,0);this.colourBodyKey=ck;}
      colourBodies={white:this.colourWhite,blue:this.colourBlue,key:ck,settings:coloured.settings??colour.settings,revision:coloured.revision??colour.revision};
    }
    const f=this.fit;
    if(fx.enabled){this.effects??=new ReferenceEffects(...this.m.size);this.effects.prepare(this.layer,this.blueLayer,key,visual.radius,visual.edgeSoftness,visual.edgeThickness,visual.brightness,visual.saturation,colourBodies);this.effects.drawGlow(ctx,f,visual,(fx.glow??.25)/.25,7-targets.size,targets.size);this.effects.drawBodies(ctx,this.layer,this.blueLayer,f,visual,7-targets.size,targets.size);}
    else{if(targets.size<7)ctx.drawImage(this.layer,f.x,f.y,f.w,f.h);if(targets.size)ctx.drawImage(this.blueLayer,f.x,f.y,f.w,f.h);}
    if(fx.enabled)this.effects.drawScreen(ctx,rect.width,rect.height,f,visual,time);
    if(debug){ctx.font='13px monospace';for(const sheep of tracking.frames[index].sheep){const [x,y,x2,y2]=sheep.bbox;const s=f.w/this.m.source_size[0];ctx.strokeStyle=targets.has(sheep.id)?'#51b7ff':'#8694b1';ctx.strokeRect(f.x+x*s,f.y+y*s,(x2-x)*s,(y2-y)*s);ctx.fillStyle='white';ctx.fillText(`Sheep ${String(sheep.id).padStart(2,'0')}${sheep.review?' ?':''}`,f.x+x*s,f.y+y*s-5);}if(point){ctx.strokeStyle='#ffdb78';ctx.beginPath();ctx.arc(point.x-rect.left,point.y-rect.top,6,0,7);ctx.stroke();}}
    this.stageStamp=stamp;this.lastBackground=this.background;
    if(!this.cache.has((index+1)%this.m.frame_count))this.load((index+1)%this.m.frame_count).catch(e=>this.error?.(e));
  }
}
