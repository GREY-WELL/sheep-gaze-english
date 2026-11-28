import {eyeGeometry} from '../interaction/blink.js?v=local-look-20261128';
// Observe the EXISTING detector before WebGazer crops eye patches. No extra
// estimateFaces call, camera, model, gaze prediction or screen labels.
export function observeFaceDetector(detector,onFace,isActive,now=()=>performance.now()){
  const original=detector.estimateFaces;
  let lastVideoTime=null;
  const wrapped=async function(...args){
    const time=now(),videoTime=args[0]?.currentTime,hasVideoTime=Number.isFinite(videoTime);
    try{
      const faces=await original.apply(this,args),points=faces?.length===1?faces[0].keypoints?.map(p=>[p.x,p.y]):null;
      // WebGazer can infer several times on one unchanged video frame. Those
      // repeats are not new eyelid observations and must not refresh blink age.
      if(isActive()&&(!hasVideoTime||videoTime!==lastVideoTime)){lastVideoTime=hasVideoTime?videoTime:null;onFace(eyeGeometry(points,time,{faceDetected:!!faces?.length,usable:faces?.length===1}),points);}
      return faces;
    }catch(error){if(isActive())onFace({...eyeGeometry(null,time),reason:`Face detection failed: ${error.message}`});throw error;}
  };
  detector.estimateFaces=wrapped;
  return ()=>{if(detector.estimateFaces===wrapped)detector.estimateFaces=original;};
}
