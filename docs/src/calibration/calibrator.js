import {GazeRegression} from './regression.js?v=local-look-20261128';
const median=a=>{const s=[...a].sort((a,b)=>a-b);return s[Math.floor(s.length/2)];};
export class Calibrator {
  constructor(overlay,status,onDone){this.overlay=overlay;this.status=status;this.onDone=onDone;this.invalidate();}
  invalidate(){clearTimeout(this.timer);this.ready=false;this.active=false;this.overlay.hidden=true;this.model=null;this.latest=null;}
  begin(area,threshold){this.invalidate();this.area=area;this.threshold=threshold;this.training=[];this.validation=[];this.points=[[.12,.12],[.5,.12],[.88,.12],[.12,.5],[.5,.5],[.88,.5],[.12,.88],[.5,.88],[.88,.88]];this.phase='training';this.index=0;this.active=true;this.overlay.hidden=false;this.showPoint();}
  showPoint(){
    this.collecting=false;this.samples=[];this.waitingSince=0;const [u,v]=this.points[this.index];this.point={x:this.area.x+u*this.area.w,y:this.area.y+v*this.area.h};
    this.overlay.innerHTML='<button class="cal-point" aria-label="Calibration gaze target"></button><div class="cal-instruction"></div><div class="cal-live">Waiting for eye samples…</div><button class="cal-cancel">Cancel Calibration</button>';
    this.overlay.querySelector('.cal-cancel').onclick=()=>this.fail('Calibration cancelled. Check eye features and retry.');
    const btn=this.overlay.querySelector('button');btn.style.left=`${this.point.x}px`;btn.style.top=`${this.point.y}px`;
    const text=this.phase==='training'?`Auto Calibration ${this.index+1}/9: Look at the dot; samples are captured automatically when eyes are stable 2 seconds`:`Independent Validation ${this.index+1}/5: Look at the dot; no click needed`;
    this.overlay.querySelector('.cal-instruction').textContent=text;this.status(text);
    btn.tabIndex=-1;btn.style.pointerEvents='none';
  }
  capture(){if(this.collecting)return;this.collecting=true;this.samples=[];this.start=performance.now()+300;this.overlay.querySelector('.cal-point').classList.add('collecting');this.timer=setTimeout(()=>this.finishPoint(),2300);}
  retry(text){this.collecting=false;this.waitingSince=0;this.samples=[];this.overlay.querySelector('.cal-point').classList.remove('collecting');this.overlay.querySelector('.cal-instruction').textContent=text+'. No click needed; automatically retries when eyes stabilize';this.status(text);}
  feed(sample){this.latest=sample;if(!this.active)return;
    if(!this.collecting){if(sample.valid){if(!this.waitingSince)this.waitingSince=sample.time;if(sample.time-this.waitingSince>=1000)this.capture();}else this.waitingSince=0;}
    const label=this.overlay.querySelector('.cal-live');if(label){const remaining=this.collecting?Math.max(0,(this.start+2000-performance.now())/1000):Math.max(0,1-(sample.time-(this.waitingSince||sample.time))/1000);label.textContent=`${sample.reason||''} · ${this.collecting?'Sampling time remaining':'Stable Wait'} ${remaining.toFixed(1)} seconds · ${this.samples.length} valid samples`;}
    if(!this.collecting||!sample.valid||sample.time<this.start)return;
    if(this.phase==='training')this.samples.push({features:sample.features,x:this.point.x,y:this.point.y});
    else {const p=this.model.predict(sample.features);if(p)this.samples.push({error:Math.hypot(p.x-this.point.x,p.y-this.point.y),features:sample.features});}
  }
  finishPoint(){
    this.collecting=false;
    if(this.samples.length<16){this.retry('Insufficient valid samples: open your eyes and keep one face in view');return;}
    if(this.phase==='training'){
      const n=this.samples[0].features.length;const med=Array.from({length:n},(_,j)=>median(this.samples.map(s=>s.features[j])));const mad=med.map((v,j)=>Math.max(.002,median(this.samples.map(s=>Math.abs(s.features[j]-v)))));
      const filtered=this.samples.filter(s=>s.features.every((v,j)=>Math.abs(v-med[j])<6*mad[j]));
      if(filtered.length<12){this.retry('Unstable eye samples. Keep your head still and look at the dot');return;}
      this.training.push(...filtered);
    }else this.validation.push({point:this.point,errors:this.samples.map(s=>s.error),count:this.samples.length});
    this.index++;
    if(this.index<this.points.length){this.showPoint();return;}
    if(this.phase==='training'){
      try{this.model=new GazeRegression();this.model.train(this.training);}catch(e){this.fail(e.message);return;}
      this.head=this.training.reduce((s,r)=>s.map((v,i)=>v+r.features[i+7]/this.training.length),[0,0,0]);
      this.phase='validation';this.points=[[.28,.28],[.72,.28],[.5,.64],[.26,.76],[.78,.72]];this.index=0;this.showPoint();return;
    }
    const errors=this.validation.flatMap(v=>v.errors).sort((a,b)=>a-b);const med=median(errors),p90=errors[Math.floor(errors.length*.9)];const worst=Math.max(...this.validation.map(v=>median(v.errors)));
    this.result={median_px:med,p90_px:p90,worst_point_median_px:worst,threshold_px:this.threshold,points:this.validation,viewport:[innerWidth,innerHeight],timestamp:new Date().toISOString()};
    this.active=false;this.overlay.hidden=true;
    this.ready=med<=this.threshold&&p90<=this.threshold*1.6&&worst<=this.threshold*1.4;
    this.status(`${this.ready?'Validation passed':'Validation failed; recalibrate'}: Median error ${med.toFixed(0)}px, P90 ${p90.toFixed(0)}px, Threshold ${this.threshold.toFixed(0)}px. Webcam accuracy depends on lighting, glasses and head movement.`);
    this.onDone(this.ready,this.result);
  }
  fail(message){this.invalidate();this.status(message);this.onDone(false,null);}
  predict(sample){
    if(!this.ready||!sample.valid||!this.model)return null;
    const f=sample.features;if(Math.hypot(f[7]-this.head[0],f[8]-this.head[1])>.08||Math.abs(f[9]/this.head[2]-1)>.20)return null;
    const p=this.model.predict(f);return p&&p.x>=0&&p.y>=0&&p.x<=innerWidth&&p.y<=innerHeight?{...p,time:sample.time,valid:true}:null;
  }
}
