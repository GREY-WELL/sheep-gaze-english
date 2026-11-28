const median=a=>{const s=[...a].sort((a,b)=>a-b);return s[Math.floor(s.length/2)];};
const keys=['yaw','pitch','roll','centerX','centerY','scale'];
const validPose=p=>p&&keys.every(k=>Number.isFinite(p[k]))&&p.scale>0;
export function summarizeHeadSamples(samples){
  if(samples.length<18||samples.some(s=>!validPose(s.pose)||!Number.isFinite(s.x)||!Number.isFinite(s.y)))throw Error('Insufficient valid head calibration samples');
  return {pose:Object.fromEntries(keys.map(k=>[k,median(samples.map(s=>s.pose[k]))])),x:median(samples.map(s=>s.x)),y:median(samples.map(s=>s.y))};
}
export function fitHeadCompensation(groups){
  if(groups.length!==6)throw Error('Six sample groups required: forward, left, right, up, down and forward again');
  const points=groups.map(g=>summarizeHeadSamples(g.samples));
  const first=points[0],last=points[5];
  if(Math.hypot(first.pose.centerX-last.pose.centerX,first.pose.centerY-last.pose.centerY)>.06||Math.abs(first.pose.yaw-last.pose.yaw)>.04||Math.abs(first.pose.pitch-last.pose.pitch)>.04)throw Error('Final neutral pose differs from initial pose. Face forward and retry');
  const reference=Object.fromEntries(keys.map(k=>[k,(first.pose[k]+last.pose[k])/2]));
  const base={x:(first.x+last.x)/2,y:(first.y+last.y)/2};
  const deltas=points.map(p=>[p.pose.yaw-reference.yaw,p.pose.pitch-reference.pitch]);
  if(deltas[1][0]*deltas[2][0]>=0||Math.min(Math.abs(deltas[1][0]),Math.abs(deltas[2][0]))<.025)throw Error('Insufficient distinct left/right rotation. Turn slightly both ways while looking at the central dot');
  if(deltas[3][1]*deltas[4][1]>=0||Math.min(Math.abs(deltas[3][1]),Math.abs(deltas[4][1]))<.025)throw Error('Insufficient pitch changes. Raise and lower your head slightly while looking at the central dot');
  if(points.some(p=>Math.hypot(p.pose.centerX-reference.centerX,p.pose.centerY-reference.centerY)>.12||Math.abs(p.pose.roll-reference.roll)>.25||p.pose.scale/reference.scale<.75||p.pose.scale/reference.scale>1.3))throw Error('Excessive translation, tilt or distance change during calibration. Keep your seat and only turn slightly');
  let a=1e-5,b=0,c=1e-5,xy=0,xp=0,yy=0,yp=0;
  points.forEach((p,i)=>{const [u,v]=deltas[i];a+=u*u;b+=u*v;c+=v*v;xy+=u*(p.x-base.x);xp+=v*(p.x-base.x);yy+=u*(p.y-base.y);yp+=v*(p.y-base.y);});
  const determinant=a*c-b*b;if(determinant<1e-7)throw Error('Unable to distinguish head direction changes reliably');
  const coeffX=[(c*xy-b*xp)/determinant,(a*xp-b*xy)/determinant],coeffY=[(c*yy-b*yp)/determinant,(a*yp-b*yy)/determinant];
  const residual=Math.sqrt(points.reduce((sum,p,i)=>{const [u,v]=deltas[i];return sum+(p.x-base.x-coeffX[0]*u-coeffX[1]*v)**2+(p.y-base.y-coeffY[0]*u-coeffY[1]*v)**2;},0)/points.length);
  if(!Number.isFinite(residual)||residual>90||[...coeffX,...coeffY].some(x=>Math.abs(x)>6000))throw Error('Unstable head compensation fit. Retry or skip compensation');
  return {reference,coeffX,coeffY,range:{yaw:[Math.min(...points.map(p=>p.pose.yaw)),Math.max(...points.map(p=>p.pose.yaw))],pitch:[Math.min(...points.map(p=>p.pose.pitch)),Math.max(...points.map(p=>p.pose.pitch))]},leftYaw:deltas[1][0],rightYaw:deltas[2][0],upPitch:deltas[3][1],downPitch:deltas[4][1],fit_residual_px:residual,method:'learned head-dependent WebGazer error at fixed central fixation; not head-only gaze'};
}
export function compensateHead(sample,model){
  if(!sample?.valid||!model)return sample;
  if(sample.source!=='webgazer'||!Number.isFinite(sample.x)||!Number.isFinite(sample.y))return {...sample,valid:false,reason:'No real eye coordinates; head direction cannot replace them'};
  const pose=sample.pose,ref=model.reference;
  if(!validPose(pose))return {...sample,valid:false,headStatus:'Head pose lost',reason:'Head pose lost; face the camera'};
  const inRange=(v,[lo,hi])=>v>=lo-Math.max(.02,(hi-lo)*.2)&&v<=hi+Math.max(.02,(hi-lo)*.2);
  if(!inRange(pose.yaw,model.range.yaw)||!inRange(pose.pitch,model.range.pitch)||Math.abs(pose.roll-ref.roll)>.25||Math.hypot(pose.centerX-ref.centerX,pose.centerY-ref.centerY)>.12||pose.scale/ref.scale<.75||pose.scale/ref.scale>1.3)return {...sample,valid:false,headStatus:'Outside calibrated head range',reason:'Head outside calibrated range; face forward or recalibrate'};
  const u=pose.yaw-ref.yaw,v=pose.pitch-ref.pitch,dx=model.coeffX[0]*u+model.coeffX[1]*v,dy=model.coeffY[0]*u+model.coeffY[1]*v;
  return {...sample,x:sample.x-dx,y:sample.y-dy,headStatus:'Head compensation active',headCorrection:{dx,dy},reason:'Real WebGazer eye gaze + calibrated head compensation'};
}
export function validationHeadPoseReady(pose,model,index){
  if(!model)return true;if(!validPose(pose))return false;
  const u=pose.yaw-model.reference.yaw,v=pose.pitch-model.reference.pitch;
  if(index===1)return u/model.leftYaw>.25;
  if(index===3)return u/model.rightYaw>.25;
  if(index===4)return v/model.upPitch>.25;
  return true;
}
