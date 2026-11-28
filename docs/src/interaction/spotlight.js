export class Spotlight{
  constructor(){this.reset();}
  reset(){this.point=null;this.lastValid=-Infinity;this.lastTick=null;this.lastSample=null;}
  update(sample,now,width,height,smoothing=35,expiry=220){
    const dt=this.lastTick===null?16:Math.min(100,Math.max(0,now-this.lastTick));this.lastTick=now;
    if(!this.point)this.point={x:width/2,y:height/2};
    const valid=sample?.valid&&Number.isFinite(sample.x)&&Number.isFinite(sample.y)&&now-sample.time<=expiry;
    if(valid){this.lastValid=now;this.lastSample=sample.time;const a=smoothing<=0?1:1-Math.exp(-dt/smoothing);this.point.x+=(Math.max(0,Math.min(width,sample.x))-this.point.x)*a;this.point.y+=(Math.max(0,Math.min(height,sample.y))-this.point.y)*a;}
    else if(now-this.lastValid>5000){const a=1-Math.exp(-dt/1800);this.point.x+=(width/2-this.point.x)*a;this.point.y+=(height/2-this.point.y)*a;}
    return this.point;
  }
}
