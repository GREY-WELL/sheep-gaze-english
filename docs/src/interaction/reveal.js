export class RevealSession{
  constructor(random=Math.random){this.random=random;this.durations=[500,1000,2000,3000];this.reset();}
  reset(){this.count=0;this.permanent=new Set();this.temporary=new Map();this.lastId=0;this.lastEventAt=null;this.lastFaceAt=null;this.active=false;}
  presence(detected,now){if(detected){this.lastFaceAt=now;this.active=true;}else if(this.active&&now-this.lastFaceAt>=10000){this.reset();return true;}return false;}
  blink(now){
    this.count++;this.lastEventAt=now;
    let pool=Array.from({length:7},(_,i)=>i+1).filter(id=>!this.permanent.has(id));
    if(pool.length>1)pool=pool.filter(id=>id!==this.lastId);
    if(!pool.length)return 0;
    const id=pool[Math.min(pool.length-1,Math.floor(this.random()*pool.length))];this.lastId=id;
    if(this.count>=5){this.permanent.add(id);this.temporary.delete(id);}else this.temporary.set(id,now+this.durations[this.count-1]);
    return id;
  }
  blue(now){for(const [id,end]of this.temporary)if(now>=end)this.temporary.delete(id);return new Set([...this.permanent,...this.temporary.keys()]);}
}
