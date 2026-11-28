// Calibration counts distinct, freshly delivered camera results, rather than
// assuming every laptop can produce 18 results in a fixed two-second interval.
export function captureDecision({now,start,count,minimum,minDuration=1400,maxDuration=14000}){
  if(now<start)return 'settling';
  const elapsed=now-start;
  if(count>=minimum&&elapsed>=minDuration)return 'complete';
  return elapsed>=maxDuration?'timeout':'waiting';
}
export function freshCalibrationFrame(raw,start,lastTime,now){
  if(!raw?.valid||raw.source!=='head-pose')return {accepted:false,reason:raw?.reason||'No valid head detected yet'};
  if(!Number.isFinite(raw.time)||raw.time<start)return {accepted:false,reason:'Waiting for a fresh frame after sampling begins'};
  if(raw.time<=lastTime)return {accepted:false,reason:'Waiting for next frame; no duplicate count'};
  // Stationary calibration may use a slower inference result if it was captured
  // after settling and delivered just now. Runtime pointer expiry remains based
  // on capture time, so this does not turn old poses into live control.
  const delivered=Number.isFinite(raw.receivedAt)?raw.receivedAt:raw.time;
  if(now-delivered>500)return {accepted:false,reason:'No fresh camera result'};
  return {accepted:true};
}
