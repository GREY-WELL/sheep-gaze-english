// Relative face geometry, not gaze and not calibrated yaw/pitch in degrees.
// All landmarks belong to the same camera frame as WebGazer's eye patches.
export function estimateHeadPose(positions,width,height){
  if(!positions||positions.length<264||width<=0||height<=0)return null;
  const left=positions[33],right=positions[263],nose=positions[1];
  if(![left,right,nose].every(p=>p&&p.slice(0,2).every(Number.isFinite)))return null;
  const dx=right[0]-left[0],dy=right[1]-left[1],distance=Math.hypot(dx,dy);
  if(distance<20)return null;
  const cx=(left[0]+right[0])/2,cy=(left[1]+right[1])/2;
  const nx=nose[0]-cx,ny=nose[1]-cy;
  return {yaw:(nx*dx+ny*dy)/(distance*distance),pitch:(ny*dx-nx*dy)/(distance*distance),roll:Math.atan2(dy,dx),centerX:cx/width,centerY:cy/height,scale:distance/width,kind:'relative-face-geometry-not-degrees'};
}
export function headSample(landmarks,width,height,time){
  if(!landmarks||landmarks.length!==1)return {valid:false,source:'head-pose',time,reason:landmarks?.length>1?'Multiple faces detected; keep only one viewer in view':'No complete face detected'};
  const points=[];
  for(const i of [1,33,263]){const p=landmarks[0][i];if(p)points[i]=[p.x*width,p.y*height,0];}
  const pose=estimateHeadPose(points,width,height);
  return {valid:!!pose,pose,time,source:'head-pose',reason:pose?'Valid head pose; turn your head to move the pointer':'Unable to extract reliable head pose'};
}
