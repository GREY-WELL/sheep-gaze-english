export function interactionInput({mode,headOnly,validated,trialActive,calibrating,modelAvailable,cameraRunning,sample,mouseSample,now,expiry}){
  if(mode==='mouse')return {input:mouseSample?{...mouseSample,time:now}:null,reason:'Mouse Debug'};
  if(!cameraRunning)return {input:null,reason:'Camera not started'};
  if(calibrating)return {input:null,reason:'Calibrating; interaction paused'};
  if(headOnly&&!modelAvailable)return {input:null,reason:'Head calibration incomplete'};
  if(mode!=='camera'||!validated&&!(headOnly&&trialActive))return {input:null,reason:headOnly&&modelAvailable?'Interaction disabled; you can enable assisted trial mode after a failed validation':'Validation not passed'};
  const expected=headOnly?'head-control':'webgazer';
  if(!sample?.valid||sample.source!==expected)return {input:null,reason:sample?.reason||'Tracking lost'};
  if(!Number.isFinite(sample.time)||now-sample.time>expiry)return {input:null,reason:'Input expired'};
  if(!sample.inBounds)return {input:null,reason:'Pointer outside viewport'};
  return {input:sample,reason:headOnly&&trialActive?'Head trial interaction (validation failed)':'Validated interaction'};
}
