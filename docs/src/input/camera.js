import {FaceLandmarker,FilesetResolver} from '../../vendor/vision_bundle.mjs';
export function extractFeatures(lm){
  if(!lm||lm.length<478)return null;
  const dist=(a,b)=>Math.hypot(lm[a].x-lm[b].x,lm[a].y-lm[b].y);
  const earL=(dist(159,145)+dist(158,153))/(2*dist(33,133)),earR=(dist(386,374)+dist(385,380))/(2*dist(362,263));
  if(earL<.13||earR<.13)return null;
  function eye(a,b,iris){const dx=lm[b].x-lm[a].x,dy=lm[b].y-lm[a].y,d=dx*dx+dy*dy;if(d<.00002)return null;const x=lm[iris].x-lm[a].x,y=lm[iris].y-lm[a].y;return [(x*dx+y*dy)/d,(y*dx-x*dy)/d];}
  const left=eye(33,133,468),right=eye(362,263,473);if(!left||!right)return null;
  const scale=dist(33,263);const middle={x:(lm[33].x+lm[263].x)/2,y:(lm[33].y+lm[263].y)/2};
  const features=[...left,...right,(lm[1].x-middle.x)/scale,(lm[1].y-middle.y)/scale,(lm[263].y-lm[33].y)/scale,middle.x,middle.y,scale];
  if(features.some(v=>!Number.isFinite(v))||left[0]<-.15||left[0]>1.15||right[0]<-.15||right[0]>1.15)return null;
  return features;
}
export class CameraInput {
  constructor(onSample,onStatus){this.onSample=onSample;this.onStatus=onStatus;this.video=document.createElement('video');this.video.muted=true;this.video.playsInline=true;this.panel=document.createElement('aside');this.panel.className='camera-panel';this.caption=document.createElement('div');this.caption.textContent='Waiting for camera…';const title=document.createElement('div');title.className='camera-title';title.textContent='Keep your whole face and both eyes visible in the preview';const guide=document.createElement('div');guide.className='face-guide';const view=document.createElement('div');view.className='camera-view';view.append(this.video,guide);this.panel.append(title,view,this.caption);document.body.append(this.panel);this.running=false;this.good=0;}
  async start(){
    if(!navigator.mediaDevices?.getUserMedia)throw Error('Use Chrome or Edge over HTTPS or localhost');
    try{
      this.stream=await navigator.mediaDevices.getUserMedia({video:{width:640,height:480,frameRate:{ideal:24,max:30}},audio:false});this.video.srcObject=this.stream;await this.video.play();
      this.stream.getVideoTracks()[0].onended=()=>{this.stop();this.onStatus('Camera disconnected; restart and recalibrate');};
      const files=await FilesetResolver.forVisionTasks(new URL('../../vendor/wasm',import.meta.url).href);
      this.detector=await FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:new URL('../../vendor/face_landmarker.task',import.meta.url).href,delegate:'CPU'},runningMode:'VIDEO',numFaces:2,minFaceDetectionConfidence:.65,minFacePresenceConfidence:.65,minTrackingConfidence:.65});
      this.eyeCanvas=document.createElement('canvas');this.eyeCanvas.width=this.video.videoWidth;this.eyeCanvas.height=this.video.videoHeight;this.eyeCanvas.className='eye-overlay';this.panel.querySelector('.camera-view').append(this.eyeCanvas);this.eyeContext=this.eyeCanvas.getContext('2d');this.running=true;this.lastVideo=-1;this.loop();
    }catch(e){this.stop();const messages={NotAllowedError:'Camera permission denied. Allow access in the address bar and retry',NotFoundError:'No camera found',NotReadableError:'Camera may be in use by another application'};throw Error(messages[e.name]||`Camera initialization failed: ${e.message}`);}
  }
  loop(){if(!this.running)return;const now=performance.now();if(this.video.currentTime!==this.lastVideo){this.lastVideo=this.video.currentTime;try{const result=this.detector.detectForVideo(this.video,now);const faces=result.faceLandmarks.length;const features=faces===1?extractFeatures(result.faceLandmarks[0]):null;this.drawEyes(faces===1?result.faceLandmarks[0]:null,!!features);this.good=features?this.good+1:0;const reason=faces===0?'No face detected: move your full face into view and face the camera':faces>1?'Multiple faces detected: keep only one viewer in view':!features?'Face detected but eyes invalid: open your eyes and remove obstructions':'Eye features valid (both eyes marked green)';this.caption.textContent=`${reason} · Consecutive valid ${this.good} frames`;this.caption.className=features?'good':'bad';this.onSample({features,time:now,valid:!!features,reason,faces,inference_ms:performance.now()-now});}catch(e){this.onSample({valid:false,time:now,reason:e.message});this.onStatus(`Tracking failed: ${e.message}`);}}this.timer=setTimeout(()=>this.loop(),40);}
  drawEyes(lm,valid){const ctx=this.eyeContext,w=this.eyeCanvas.width,h=this.eyeCanvas.height;ctx.clearRect(0,0,w,h);if(!lm)return;ctx.strokeStyle=valid?'#4dffa6':'#ffb45d';ctx.lineWidth=2;for(const ids of [[33,160,158,133,153,144],[362,385,387,263,373,380]]){ctx.beginPath();ids.forEach((i,k)=>{const p=lm[i];if(k)ctx.lineTo(p.x*w,p.y*h);else ctx.moveTo(p.x*w,p.y*h);});ctx.closePath();ctx.stroke();}for(const i of [468,473]){ctx.beginPath();ctx.arc(lm[i].x*w,lm[i].y*h,4,0,Math.PI*2);ctx.stroke();}}
  stop(){this.running=false;clearTimeout(this.timer);this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;this.video.srcObject=null;this.detector?.close();this.detector=null;this.panel.remove();this.video.remove();this.onSample({valid:false,time:performance.now()});}
}
