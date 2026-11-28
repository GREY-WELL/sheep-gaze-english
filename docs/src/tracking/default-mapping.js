// Uncalibrated geometric fallback only. No screen labels or synthetic gaze.
const clamp=v=>Math.max(0,Math.min(1,v));
export function defaultHead(sample,width,height){
 const p=sample?.pose;if(!sample?.valid||!p||![p.yaw,p.pitch].every(Number.isFinite))return null;
 return {valid:true,time:sample.time,x:clamp(.5-p.yaw*2.4)*width,y:clamp(.5+(p.pitch-.32)*3)*height,source:'head-default',inBounds:true};
}
export function defaultEyes(points,time,width,height){
 if(!points||points.length<474)return null;
 const values=[];
 for(const [a,b,i] of [[33,133,468],[362,263,473]]){
  const A=points[a],B=points[b],I=points[i];if(![A,B,I].every(p=>p&&p.slice(0,2).every(Number.isFinite)))return null;
  const dx=B[0]-A[0],dy=B[1]-A[1],d=dx*dx+dy*dy;if(d<64)return null;
  const x=I[0]-(A[0]+B[0])/2,y=I[1]-(A[1]+B[1])/2;
  values.push([(x*dx+y*dy)/d,(y*dx-x*dy)/d]);
 }
 const u=(values[0][0]+values[1][0])/2,v=(values[0][1]+values[1][1])/2;
 return {valid:true,time,x:clamp(.5-u*5)*width,y:clamp(.5+v*7)*height,source:'eye-default',inBounds:true};
}
