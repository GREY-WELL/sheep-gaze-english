import {HeadControlModel} from './head-control-model.js?v=local-look-20261128';
import {captureDecision,freshCalibrationFrame} from './capture-policy.js?v=local-look-20261128';
const POINTS=[[.10,.10],[.5,.10],[.90,.10],[.10,.5],[.5,.5],[.90,.5],[.10,.90],[.5,.90],[.90,.90]];
const VALIDATION_POINTS=[[.12,.12],[.52,.12],[.88,.12],[.12,.48],[.52,.48],[.88,.52],[.12,.88],[.48,.88],[.88,.88]];
const median=a=>{const s=[...a].sort((a,b)=>a-b);return s[Math.floor(s.length/2)];};
export class HeadControlCalibrator {
  constructor(overlay,status,onDone,onModelChange=()=>{}){Object.assign(this,{overlay,status,onDone,onModelChange});this.invalidate();}
  invalidate(){clearTimeout(this.timer);this.generation=(this.generation||0)+1;this.ready=false;this.active=false;this.collecting=false;this.overlay.hidden=true;this.model=null;this.result=null;this.groups=[];}
  skip(){clearTimeout(this.timer);this.generation++;this.active=false;this.collecting=false;this.overlay.hidden=true;}
  async begin(_input,area,threshold,filterStrength=120,_unused=false,options={}){
    this.invalidate();this.area=area;this.threshold=threshold;this.filterStrength=filterStrength;this.maximumLatency=options.expiry||220;this.latencies=[];this.phase='training';this.index=0;this.points=POINTS;this.validation=[];this.active=true;this.overlay.hidden=false;this.showPoint();
  }
  showPoint(){
    clearTimeout(this.timer);this.samples=[];this.residuals=[];this.collecting=false;this.lastSampleTime=-Infinity;this.lastRejectReason='';const [u,v]=this.points[this.index];this.point={x:Math.max(18,Math.min(innerWidth-18,this.area.x+u*this.area.w)),y:Math.max(18,Math.min(innerHeight-18,this.area.y+v*this.area.h))};
    this.overlay.innerHTML='<button class="cal-point" aria-label="Head calibration target"></button><div class="cal-instruction"></div><div class="cal-live">Waiting for head pose</div><button class="cal-cancel">Cancel Calibration</button><button class="cal-skip">Skip Calibration</button><button class="validation-retry cal-ready">Facing the dot — Start Validation</button>';
    this.overlay.querySelector('.cal-skip').onclick=()=>this.onSkip?.();
    const button=this.overlay.querySelector('.cal-point');button.style.left=this.point.x+'px';button.style.top=this.point.y+'px';this.overlay.querySelector('.cal-cancel').onclick=()=>this.cancel();
    const text=this.phase==='training'?`Head Calibration ${this.index+1}/9: Point your nose at the dot, hold your pose and click once to capture. Turn toward edge points rather than only looking at them`:`Independent Head Edge Validation ${this.index+1}/9: Point your nose at the dot, hold your pose, then click Start Validation; clicks are not used for training`;
    this.overlay.querySelector('.cal-instruction').textContent=text;this.status(text);
    const ready=this.overlay.querySelector('.cal-ready');ready.hidden=this.phase==='training';ready.onclick=()=>{ready.hidden=true;this.beginCapture();};if(this.phase==='training')button.onclick=()=>this.beginCapture();
    else{button.tabIndex=-1;button.style.pointerEvents='none';}
  }
  beginCapture(){
    if(this.collecting||!this.active)return;this.collecting=true;this.onModelChange();this.start=performance.now()+700;this.lastSampleTime=-Infinity;
    this.overlay.querySelector('.cal-point').classList.add('collecting');this.pollCapture();
  }
  pollCapture(){
    if(!this.active||!this.collecting)return;const minimum=this.phase==='training'?18:10;
    const decision=captureDecision({now:performance.now(),start:this.start,count:this.samples.length,minimum});
    const stats=this.captureStats,performanceText=stats&&Number.isFinite(stats.inference_ms)?` · ${stats.delegate||'Model'} ${stats.fps?.toFixed(1)||'—'}fps / ${stats.inference_ms.toFixed(0)}ms`:'';
    const label=this.overlay.querySelector('.cal-live');if(label)label.textContent=`${decision==='settling'?'Waiting for stable pose':'Sampling'} · Valid samples ${this.samples.length}/${minimum}${performanceText}${this.lastRejectReason?' · '+this.lastRejectReason:''}`;
    if(decision==='complete'){if(this.phase==='training')this.finishTrainingPoint();else this.finishValidationPoint();return;}
    if(decision==='timeout'){this.retry(`14 seconds: insufficient valid samples (${this.samples.length}/${minimum}). ${this.lastRejectReason||'Keep your whole face in view and hold your pose'}. Retry this point only`);return;}
    const generation=this.generation;this.timer=setTimeout(()=>{if(generation===this.generation)this.pollCapture();},200);
  }
  feed(raw,projected){
    if(!this.active)return;this.captureStats={inference_ms:raw?.inference_ms,fps:raw?.fps,delegate:raw?.delegate};
    if(!this.collecting){const label=this.overlay.querySelector('.cal-live');if(label)label.textContent=raw?.reason||'Waiting for head pose';return;}
    const freshness=freshCalibrationFrame(raw,this.start,this.lastSampleTime,performance.now());
    if(!freshness.accepted){this.lastRejectReason=freshness.reason;return;}
    if(this.phase==='training'&&raw.pose){this.samples.push({...raw.pose});}
    else if(this.phase==='validation'&&projected?.valid&&projected.source==='head-control'){const dx=projected.x-this.point.x,dy=projected.y-this.point.y;this.samples.push(Math.hypot(dx,dy));this.residuals.push({dx,dy});}
    else{this.lastRejectReason=projected?.reason||'No valid head pointer';return;}
    this.lastSampleTime=raw.time;this.lastRejectReason='';this.latencies.push(Math.max(0,(raw.receivedAt??performance.now())-raw.time));
  }
  retry(message){clearTimeout(this.timer);this.collecting=false;this.overlay.querySelector('.cal-instruction').textContent=message;this.status(message);const b=document.createElement('button');b.className='validation-retry';b.textContent='Retry This Point';b.onclick=()=>this.showPoint();this.overlay.append(b);}
  finishTrainingPoint(){
    this.collecting=false;if(this.samples.length<18){this.retry('Insufficient samples. Keep your whole face in view, point your nose at the dot and retry');return;}
    this.groups.push({point:this.point,poses:this.samples});this.index++;if(this.index<9){this.showPoint();return;}
    try{this.model=new HeadControlModel();this.model.train(this.groups,innerWidth,innerHeight);}catch(e){this.overlay.hidden=true;this.active=false;this.model=null;this.status(`Head calibration failed: ${e.message}`);this.onDone(false,null);return;}
    this.onModelChange();this.phase='validation';this.points=VALIDATION_POINTS;this.index=0;this.showPoint();
  }
  project(sample){return this.model?this.model.predict(sample,innerWidth,innerHeight):{valid:false,source:'head-control',time:sample?.time,reason:sample?.reason||'Head calibration incomplete'};}
  finishValidationPoint(){
    this.collecting=false;if(this.samples.length<10){this.retry('Insufficient head pointer samples. Point your nose at the dot and retry');return;}
    this.validation.push({point:this.point,errors:this.samples,median_dx_px:median(this.residuals.map(r=>r.dx)),median_dy_px:median(this.residuals.map(r=>r.dy)),jitter_px:median(this.residuals.map(r=>Math.hypot(r.dx-median(this.residuals.map(v=>v.dx)),r.dy-median(this.residuals.map(v=>v.dy))))),median_error_px:median(this.samples)});this.index++;if(this.index<this.points.length){this.showPoint();return;}
    const errors=this.validation.flatMap(p=>p.errors).sort((a,b)=>a-b),mid=median(errors),p90=errors[Math.floor(errors.length*.9)],worst=Math.max(...this.validation.map(p=>median(p.errors)));
    const latencies=[...this.latencies].sort((a,b)=>a-b),latencyP90=latencies[Math.floor(latencies.length*.9)]||0;
    const accuracyPassed=mid<=this.threshold&&p90<=this.threshold*1.6&&worst<=this.threshold*1.4;
    this.ready=accuracyPassed&&latencyP90<=this.maximumLatency;
    this.result={passed:this.ready,accuracy_passed:accuracyPassed,latency_p90_ms:latencyP90,latency_limit_ms:this.maximumLatency,engine:'head pose only; no eye gaze; continuous local grid mapping',validation_protocol:'9 held-out points near four edges and center',median_px:mid,p90_px:p90,worst_point_median_px:worst,threshold_px:this.threshold,points:this.validation,filter_strength_ms:this.filterStrength,viewport:[innerWidth,innerHeight],timestamp:new Date().toISOString()};this.lastResult=this.result;this.active=false;this.overlay.hidden=true;
    this.status(`${this.ready?'Head validation passed; interaction enabled':'Head validation failed; diagnostic pointer only'}: Median error ${mid.toFixed(0)}px, P90 ${p90.toFixed(0)}px, Processing Latency P90 ${latencyP90.toFixed(0)}ms${latencyP90>this.maximumLatency?' (exceeds live input deadline. Check hardware acceleration or reduce device load)':''}. `);this.onDone(this.ready,this.result);
  }
  cancel(){this.invalidate();this.overlay.hidden=true;this.status('Head calibration cancelled; you can recalibrate');this.onDone(false,null);}
}


