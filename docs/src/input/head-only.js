import {FaceLandmarker,FilesetResolver} from '../../vendor/vision_bundle.mjs';
import {headSample} from '../tracking/head-pose.js?v=local-look-20261128';
import {eyeGeometry} from '../interaction/blink.js?v=local-look-20261128';
export {HeadControlCalibrator as Calibrator} from '../calibration/head-control-calibrator.js?v=local-look-20261128';

export class Input {
  constructor(onSample,onStatus){this.onSample=onSample;this.onStatus=onStatus;this.running=false;this.paused=false;this.generation=0;this.latest=null;this.quality=null;this.predictionCount=0;this.delegate='Not initialized';this.lastInferenceMs=0;this.fps=0;}
  async start(){
    if(!navigator.mediaDevices?.getUserMedia)throw Error('Open the head control edition in Chrome over HTTPS or localhost');
    const generation=++this.generation;
    this.panel=document.createElement('aside');this.panel.className='camera-panel';
    this.video=document.createElement('video');this.video.muted=true;this.video.playsInline=true;this.video.autoplay=true;
    this.caption=document.createElement('div');this.caption.textContent='Starting head camera…';this.panel.append(this.video,this.caption);document.body.append(this.panel);
    try{
      this.stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{width:{ideal:640},height:{ideal:480},frameRate:{ideal:24,max:30},facingMode:'user'}});
      if(generation!==this.generation){this.stream.getTracks().forEach(t=>t.stop());return;}
      this.video.srcObject=this.stream;await this.video.play();
      const files=await FilesetResolver.forVisionTasks(new URL('../../vendor/wasm',import.meta.url).href);
      if(generation!==this.generation)return;
      const options=delegate=>({baseOptions:{modelAssetPath:new URL('../../vendor/face_landmarker.task',import.meta.url).href,delegate},runningMode:'VIDEO',numFaces:2,minFaceDetectionConfidence:.65,minFacePresenceConfidence:.65,minTrackingConfidence:.65});
      try{this.detector=await FaceLandmarker.createFromOptions(files,options('GPU'));this.delegate='GPU';}
      catch(e){if(generation!==this.generation)return;this.onStatus('GPU Model initialization unavailable; falling back to CPU…');this.detector=await FaceLandmarker.createFromOptions(files,options('CPU'));this.delegate='CPU';}
      if(generation!==this.generation){this.detector.close();return;}
      this.stream.getVideoTracks().forEach(t=>t.onended=()=>{if(this.running){this.stop();this.onStatus('Head camera disconnected; restart it');}});
      this.running=true;this.paused=false;this.lastVideo=-1;this.frameSequence=0;this.lastDelivery=0;this.loop();
    }catch(e){this.stop();const errors={NotAllowedError:'Camera permission denied. Allow access in the Chrome address bar to allow permissions',NotFoundError:'No camera found',NotReadableError:'Camera busy or unreadable. Stop the camera in the other test page'};throw Error(errors[e.name]||`Head control initialization failed: ${e.message}`);}
  }
  loop(){
    if(!this.running||this.paused)return;
    if(this.video.currentTime!==this.lastVideo){
      this.lastVideo=this.video.currentTime;const time=performance.now();
      try{const result=this.detector.detectForVideo(this.video,time),receivedAt=performance.now();this.lastInferenceMs=receivedAt-time;if(this.lastDelivery){const fps=1000/Math.max(1,receivedAt-this.lastDelivery);this.fps=this.fps?this.fps*.8+fps*.2:fps;}this.lastDelivery=receivedAt;
        const faces=result.faceLandmarks||[],points=faces.length===1?faces[0].map(p=>[p.x*this.video.videoWidth,p.y*this.video.videoHeight]):null;
        this.faceSample=eyeGeometry(points,time,{faceDetected:faces.length>0,usable:faces.length===1});this.onFace?.(this.faceSample);
        this.latest={...headSample(faces,this.video.videoWidth,this.video.videoHeight,time),receivedAt,inference_ms:this.lastInferenceMs,fps:this.fps,delegate:this.delegate,frameId:++this.frameSequence};this.quality={valid:this.latest.valid,pose:this.latest.pose,reason:this.latest.reason};if(this.latest.valid)this.predictionCount++;this.caption.textContent=`${this.latest.reason} · ${this.delegate} · ${this.fps.toFixed(1)}fps · ${this.lastInferenceMs.toFixed(0)}ms`;this.caption.className=this.latest.valid?'good':'bad';this.onSample(this.latest);}
      catch(e){this.faceSample=eyeGeometry(null,time);this.onFace?.(this.faceSample);this.latest={valid:false,source:'head-pose',time,reason:`Head detection failed: ${e.message}`};this.quality={valid:false,reason:this.latest.reason};this.onSample(this.latest);this.caption.textContent=this.latest.reason;}
    }
    // Keep the existing ~24fps camera request, without adding a fixed 40ms
    // idle period AFTER a slow inference. Still one serial model call at a time.
    this.timer=setTimeout(()=>this.loop(),Math.max(4,42-this.lastInferenceMs));
  }
  pause(){this.paused=true;clearTimeout(this.timer);this.latest=null;}
  async resume(){if(!this.running||!this.paused)return;this.paused=false;this.lastDelivery=0;this.fps=0;this.loop();}
  showPreview(show){if(this.panel)this.panel.hidden=!show;}
  stop(){this.running=false;++this.generation;clearTimeout(this.timer);this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;this.detector?.close();this.detector=null;this.panel?.remove();this.video=null;this.latest=null;this.quality={valid:false,reason:'Head camera stopped'};this.onSample({valid:false,source:'head-pose',time:performance.now(),reason:'Head camera stopped'});}
}
