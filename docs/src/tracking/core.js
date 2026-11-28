export function frameAt(manifest, elapsed) {
  let t = ((elapsed % manifest.total_ms) + manifest.total_ms) % manifest.total_ms;
  for (let i=0;i<manifest.frames.length;i++) { if(t<manifest.frames[i].duration_ms) return i; t-=manifest.frames[i].duration_ms; }
  return 0;
}
export function fitRect(w,h,sw,sh,zoom=1) {const s=Math.min(w/sw,h/sh)*zoom;return {x:(w-sw*s)/2,y:(h-sh*s)/2,w:sw*s,h:sh*s,s};}
export function mapPoint(p,rect,fit,width,height) {
  if(!p)return null;
  if(Number.isFinite(rect.width)&&(p.x<rect.left||p.x>=rect.left+rect.width))return null;
  if(Number.isFinite(rect.height)&&(p.y<rect.top||p.y>=rect.top+rect.height))return null;
  const x=(p.x-rect.left-fit.x)/fit.w*width,y=(p.y-rect.top-fit.y)/fit.h*height;
  return x>=0&&y>=0&&x<width&&y<height?{x,y}:null;
}
export function hit(labels,width,height,p,radius=0,ambiguity=2) {
  if(!p)return 0;const x=Math.floor(p.x),y=Math.floor(p.y);const exact=labels[y*width+x];if(exact)return exact;
  const best=new Map();const r=Math.ceil(radius);
  for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++) {
    const d=dx*dx+dy*dy;if(d>radius*radius||x+dx<0||x+dx>=width||y+dy<0||y+dy>=height)continue;
    const id=labels[(y+dy)*width+x+dx];if(id)best.set(id,Math.min(d,best.get(id)??Infinity));
  }
  const choices=[...best].sort((a,b)=>a[1]-b[1]);
  if(!choices.length || choices.length>1 && Math.sqrt(choices[1][1])-Math.sqrt(choices[0][1])<ambiguity) return 0;
  return choices[0][0];
}
export function assistedHit(labels,width,height,p,{entryRadius,exitRadius,ambiguity,previous=0}){
  const candidate=hit(labels,width,height,p,entryRadius,ambiguity);
  if(candidate)return candidate;
  // Retain only while still near the SAME current-frame silhouette. Ambiguous
  // overlaps remain no-target, because the larger-radius test uses the same gap.
  if(previous&&exitRadius>entryRadius&&hit(labels,width,height,p,exitRadius,ambiguity)===previous)return previous;
  return 0;
}
export class TargetState {
  constructor(){this.reset();}
  reset(){this.target=0;this.pending=0;this.since=0;this.point=null;this.previousTime=0;}
  update(sample,now,options,evaluate) {
    if(!sample||!sample.valid||now-sample.time>options.expiry){this.reset();return 0;}
    const dt=this.previousTime?Math.max(1,now-this.previousTime):16;this.previousTime=now;
    const alpha=options.smoothing<=0?1:1-Math.exp(-dt/options.smoothing);
    this.point=this.point?{x:this.point.x+(sample.x-this.point.x)*alpha,y:this.point.y+(sample.y-this.point.y)*alpha}:{x:sample.x,y:sample.y};
    const candidate=evaluate(this.point);
    if(!candidate){this.target=0;this.pending=0;return 0;}
    if(candidate===this.target){this.pending=0;return this.target;}
    this.target=0; // Never retain a previous sheep during uncertain switching.
    if(candidate!==this.pending){this.pending=candidate;this.since=now;}
    if(now-this.since>=options.confirm){this.target=candidate;this.pending=0;}
    return this.target;
  }
}
export function globalId(local,cycle,permutation) {
  if(!local)return 0;let id=local;
  const inverse=permutation.map((_,i)=>permutation.indexOf(i+1)+1);
  for(let c=0;c<cycle%7;c++)id=inverse[id-1];return id;
}
