const median=a=>{const s=[...a].sort((a,b)=>a-b),n=s.length;return n%2?s[n>>1]:(s[n/2-1]+s[n/2])/2;};
// Robust history filter for REAL WebGazer samples. Does not read pointer/target
// positions, generate samples, or retain predictions across tracking loss.
export class GazeFilter {
  reset(){this.history=[];this.last=null;}
  constructor(){this.reset();}
  update(sample,strength=120){
    if(!sample?.valid){this.reset();return sample;}
    if(this.last&&sample.time-this.last.time>400)this.reset();
    this.history.push(sample);if(this.history.length>5)this.history.shift();
    if(strength<=0){this.last={...sample,noise_px:0};return this.last;}
    const x=median(this.history.map(s=>s.x)),y=median(this.history.map(s=>s.y));
    const noise=median(this.history.map(s=>Math.hypot(s.x-x,s.y-y)));
    const dt=this.last?Math.max(1,sample.time-this.last.time):16;
    const delta=this.last?Math.hypot(x-this.last.x,y-this.last.y):0;
    // Large consistent gaze changes respond faster than stationary jitter.
    const tau=delta>Math.max(55,noise*2.5)?Math.min(45,strength):strength;
    const alpha=this.last?1-Math.exp(-dt/tau):1;
    this.last={...sample,x:this.last?this.last.x+(x-this.last.x)*alpha:x,y:this.last?this.last.y+(y-this.last.y)*alpha:y,noise_px:noise};
    return this.last;
  }
}
