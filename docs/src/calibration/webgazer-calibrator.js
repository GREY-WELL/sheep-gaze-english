import {fitSpatialCorrection,correctPrediction} from './spatial-correction.js?v=local-look-20261128';
import {fitHeadCompensation,compensateHead as applyHeadCompensation,summarizeHeadSamples,validationHeadPoseReady} from './head-compensation.js?v=local-look-20261128';
const SCREEN_POINTS=[[.12,.12],[.5,.12],[.88,.12],[.12,.5],[.5,.5],[.88,.5],[.12,.88],[.5,.88],[.88,.88]];
const HEAD_STEPS=['Face the camera','Turn your head slightly left','Turn your head slightly right','Raise your head slightly','Lower your head slightly','Return your head to face the camera'];
const median=a=>{const s=[...a].sort((a,b)=>a-b);return s[Math.floor(s.length/2)];};
export function validationSummary(points,threshold){
  const errors=points.flatMap(p=>p.errors).sort((a,b)=>a-b);
  if(points.length!==5||points.some(p=>p.errors.length<10))return {passed:false,reason:'Insufficient independent validation samples'};
  const result={median_px:median(errors),p90_px:errors[Math.min(errors.length-1,Math.floor(errors.length*.9))],worst_point_median_px:Math.max(...points.map(p=>median(p.errors))),threshold_px:threshold};
  return {...result,passed:result.median_px<=threshold&&result.p90_px<=threshold*1.6&&result.worst_point_median_px<=threshold*1.4};
}
export class WebGazerCalibrator {
  constructor(overlay,status,onDone,onModelChange=()=>{}){this.overlay=overlay;this.status=status;this.onDone=onDone;this.onModelChange=onModelChange;this.invalidate();}
  invalidate(){clearTimeout(this.timer);this.generation=(this.generation||0)+1;this.ready=false;this.active=false;this.collecting=false;this.overlay.hidden=true;this.result=null;this.transform=null;this.refinement=[];this.headModel=null;this.headGroups=[];this.headAnchor=null;}
  skip(){clearTimeout(this.timer);this.generation++;this.active=false;this.collecting=false;this.overlay.hidden=true;}
  async begin(input,area,threshold,filterStrength=120,headEnabled=true){
    this.invalidate();const generation=this.generation;this.input=input;await input.resetCalibration();if(generation!==this.generation)return;
    this.area=area;this.threshold=threshold;this.filterStrength=filterStrength;this.headEnabled=headEnabled;this.phase='training';this.index=0;this.count=0;this.validation=[];
    this.points=SCREEN_POINTS;
    this.active=true;this.overlay.hidden=false;this.showPoint();
  }
  showPoint(){
    clearTimeout(this.timer);this.collecting=false;this.samples=[];this.residuals=[];this.count=0;
    const [u,v]=this.points[this.index];this.point={x:this.area.x+u*this.area.w,y:this.area.y+v*this.area.h};
    this.overlay.innerHTML='<button class="cal-point" aria-label="Look at and click the calibration target"></button><div class="cal-instruction"></div><div class="cal-live">Waiting for real eye images…</div><button class="cal-cancel">Cancel Calibration</button><button class="cal-skip">Skip Calibration</button>';
    this.overlay.querySelector('.cal-cancel').onclick=()=>this.cancel();
    this.overlay.querySelector('.cal-skip').onclick=()=>this.onSkip?.();
    const btn=this.overlay.querySelector('.cal-point');btn.style.left=`${this.point.x}px`;btn.style.top=`${this.point.y}px`;
    if(this.phase==='training'){
      this.instruction();btn.onclick=()=>this.trainClick();
    }else{
      btn.setAttribute('aria-label',this.phase==='head'?'Keep looking at the central calibration target':this.phase==='refinement'?'Position refinement target':'Independent validation target');btn.tabIndex=-1;btn.style.pointerEvents='none';
      const headHint=this.headModel?(this.index===1?', Turn slightly left':this.index===3?', Turn slightly right':this.index===4?', Raise your head slightly':', Keep your head facing forward'):'';
      const text=this.phase==='head'?`Head Compensation ${this.index+1}/6: ${HEAD_STEPS[this.index]}; Keep looking at the central dot; no click needed`:this.phase==='refinement'?`Position refinement ${this.index+1}/9: Face forward and look at the dot; no click needed`:`Independent Validation ${this.index+1}/5: Look at the dot${headHint}, No click needed (not used for correction)`;
      this.overlay.querySelector('.cal-instruction').textContent=text;this.status(text);
      if(this.phase==='head'){const skip=document.createElement('button');skip.className='cal-head-skip';skip.textContent='Skip Head Compensation; Test Eyes Only';skip.onclick=()=>{this.headEnabled=false;this.headModel=null;this.onModelChange();this.startRefinement();};this.overlay.append(skip);}
      const generation=this.generation;this.timer=setTimeout(()=>{if(generation!==this.generation)return;this.collecting=true;this.start=performance.now();this.timer=setTimeout(()=>this.phase==='head'?this.finishHeadPoint():this.phase==='refinement'?this.finishRefinementPoint():this.finishValidationPoint(),this.phase==='head'||this.phase==='validation'&&this.headModel?4000:2400);},this.phase==='head'?1800:1000);
    }
  }
  instruction(){const text=`WebGazer Calibration ${this.index+1}/9: Look at the dot and click 5 times (${this.count}/5). Use the mouse only during this step.`;this.overlay.querySelector('.cal-instruction').textContent=text;this.status(text);}
  trainClick(){
    if(!this.active||this.phase!=='training'||this.count>=5)return;
    if(!this.input.trainAt(this.point.x,this.point.y)){this.overlay.querySelector('.cal-live').textContent='No sample: open your eyes, keep your full face in view and wait for a new camera frame before clicking';return;}
    this.count++;this.instruction();
    if(this.count===5){this.overlay.querySelector('.cal-point').disabled=true;const generation=this.generation;this.timer=setTimeout(()=>{if(generation===this.generation)this.nextTrainingPoint();},300);}
  }
  nextTrainingPoint(){this.index++;if(this.index===9){if(this.headEnabled){this.phase='head';this.points=HEAD_STEPS.map(()=>[.5,.5]);this.index=0;this.showPoint();}else this.startRefinement();}else this.showPoint();}
  startRefinement(){this.phase='refinement';this.points=SCREEN_POINTS;this.index=0;this.showPoint();}
  headPoseReady(pose){
    if(!pose)return false;if(this.index===0)return true;const ref=this.headAnchor;if(!ref)return false;
    const u=pose.yaw-ref.yaw,v=pose.pitch-ref.pitch;
    if(this.index===1)return Math.abs(u)>.025;
    if(this.index===2){const previous=this.headGroups[1].summary.pose.yaw-ref.yaw;return Math.abs(u)>.025&&u*previous<0;}
    if(this.index===3)return Math.abs(v)>.025;
    if(this.index===4){const previous=this.headGroups[3].summary.pose.pitch-ref.pitch;return Math.abs(v)>.025&&v*previous<0;}
    return Math.abs(u)<.04&&Math.abs(v)<.04;
  }
  feed(sample,raw=sample){
    if(!this.active)return;
    const measured=this.phase==='head'?raw:sample;
    const poseReady=this.phase==='head'?this.headPoseReady(raw?.pose):this.phase==='validation'?validationHeadPoseReady(sample?.pose,this.headModel,this.index):true;
    const label=this.overlay.querySelector('.cal-live');if(label)label.textContent=`${measured?.reason||'Waiting for prediction'}${!poseReady?' · Turn your head slightly as instructed while looking at the dot':''}${this.phase!=='training'?' · Valid samples '+this.samples.length:''}`;
    if(this.phase==='head'){
      if(this.collecting&&raw?.valid&&raw.source==='webgazer'&&raw.pose&&poseReady&&raw.time>=this.start&&performance.now()-raw.time<400)this.samples.push({x:raw.x,y:raw.y,pose:raw.pose});
      return;
    }
    if(this.phase!=='training'&&this.collecting&&sample?.valid&&sample.source==='webgazer'&&poseReady&&sample.time>=this.start&&performance.now()-sample.time<400){
      if(this.phase==='refinement')this.samples.push({x:sample.x,y:sample.y});else{const p=this.correct(sample),dx=p.x-this.point.x,dy=p.y-this.point.y;this.samples.push(Math.hypot(dx,dy));this.residuals.push({dx,dy});}
    }
  }
  compensateHead(sample){return applyHeadCompensation(sample,this.headModel);}
  finishHeadPoint(){
    this.collecting=false;
    if(this.samples.length<18){this.retryPoint('Insufficient head samples. Turn slightly as instructed and keep looking at the central dot');return;}
    const summary=summarizeHeadSamples(this.samples);this.headGroups.push({step:HEAD_STEPS[this.index],samples:this.samples,summary});if(this.index===0)this.headAnchor=summary.pose;
    this.index++;if(this.index<HEAD_STEPS.length){this.showPoint();return;}
    try{this.headModel=fitHeadCompensation(this.headGroups);}catch(e){
      this.overlay.querySelector('.cal-instruction').textContent=`Head compensation not established: ${e.message}. Retry capture or skip this step.`;
      const retry=document.createElement('button');retry.className='validation-retry';retry.textContent='Recapture Head Calibration';retry.onclick=()=>{this.headGroups=[];this.headAnchor=null;this.index=0;this.showPoint();};this.overlay.append(retry);return;
    }
    this.onModelChange();this.startRefinement();
  }
  correct(sample){return correctPrediction(sample,this.transform,innerWidth,innerHeight);}
  finishRefinementPoint(){
    this.collecting=false;
    if(this.samples.length<18){this.retryPoint('Insufficient samples. Open your eyes, adjust framing and retry this point');return;}
    this.refinement.push({point:this.point,samples:this.samples});this.index++;
    if(this.index<9){this.showPoint();return;}
    try{this.transform=fitSpatialCorrection(this.refinement,innerWidth,innerHeight);}catch(e){this.active=false;this.overlay.hidden=true;this.status(`Position refinement failed: ${e.message}. Pointer still shows real predictions; sheep interaction disabled.`);this.onDone(false,null);return;}
    this.phase='validation';this.points=[[.28,.28],[.72,.28],[.5,.64],[.26,.76],[.78,.72]];this.index=0;this.showPoint();
  }
  retryPoint(text){this.overlay.querySelector('.cal-instruction').textContent=text;const retry=document.createElement('button');retry.className='validation-retry';retry.textContent='Retry This Point';retry.onclick=()=>this.showPoint();this.overlay.append(retry);}
  finishValidationPoint(){
    this.collecting=false;
    if(this.samples.length<10){
      this.retryPoint('Insufficient live gaze samples. Adjust framing, open your eyes and retry; this point is not used for training');return;
    }
    this.validation.push({point:this.point,errors:this.samples,median_dx_px:median(this.residuals.map(r=>r.dx)),median_dy_px:median(this.residuals.map(r=>r.dy)),median_error_px:median(this.samples)});this.index++;
    if(this.index<5){this.showPoint();return;}
    const summary=validationSummary(this.validation,this.threshold);
    this.result={...summary,engine:'WebGazer 3.5.3 eye-image gaze + optional learned head error compensation + filter + spatial calibration',head_compensation:this.headModel,head_pose_validation:!!this.headModel,filter_strength_ms:this.filterStrength,points:this.validation,spatial_correction:this.transform,viewport:[innerWidth,innerHeight],timestamp:new Date().toISOString()};
    this.lastResult=this.result;this.ready=summary.passed;this.active=false;this.overlay.hidden=true;
    const details=`Median error ${summary.median_px?.toFixed(0)}px, P90 ${summary.p90_px?.toFixed(0)}px, Threshold ${this.threshold.toFixed(0)}px`;
    this.status(this.ready?`Independent validation passed: ${details}. Real eye gaze interaction enabled.`:`Independent validation failed: ${details}. Pointer still shows real predictions; sheep interaction disabled. Please Recalibrate. `);
    this.onDone(this.ready,this.result);
  }
  cancel(){this.invalidate();this.status('Calibration cancelled; eye interaction not enabled. Click Recalibrate Retry.');this.onDone(false,null);}
}
