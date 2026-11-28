import {defaultEyes} from '../tracking/default-mapping.js?v=local-look-20261128';
// WebGazer 3.5.3 adapter. Screen predictions come exclusively from WebGazer's
// eye-patch ridge regression. Pointer events are never a prediction source.
import {estimateHeadPose} from '../tracking/head-pose.js?v=local-look-20261128';
import {eyeGeometry} from '../interaction/blink.js?v=local-look-20261128';
import {observeFaceDetector} from './face-observer.js?v=local-look-20261128';
let libraryPromise;
export function loadWebGazer(){
  if(window.webgazer)return Promise.resolve(window.webgazer);
  return libraryPromise??=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=new URL('../../vendor/webgazer/webgazer.js?v=local-look-20261128',import.meta.url).href;
    script.onload=()=>window.webgazer?resolve(window.webgazer):reject(Error('WebGazer Script does not export webgazer'));
    script.onerror=()=>{libraryPromise=null;reject(Error('WebGazer.js Failed to load; check vendor/webgazer folder'));};
    document.head.append(script);
  });
}
export function eyesOpen(positions){
  if(!positions||positions.length<388)return false;
  const d=(a,b)=>Math.hypot(positions[a][0]-positions[b][0],positions[a][1]-positions[b][1]);
  const left=(d(159,145)+d(158,153))/(2*d(33,133));
  const right=(d(386,374)+d(385,380))/(2*d(362,263));
  return Number.isFinite(left)&&Number.isFinite(right)&&left>.12&&right>.12;
}
export function predictionSample(data,quality,now=performance.now()){
  const eyesValid=!!quality?.valid&&now-quality.capturedAt<500;
  if(!eyesValid||!data||!Number.isFinite(data.x)||!Number.isFinite(data.y))return {valid:false,eyesValid,pose:quality?.pose,time:quality?.capturedAt??now,reason:eyesValid?'Eye features valid; no gaze prediction yet. Complete nine-point calibration':quality?.reason||'Waiting for eye detection'};
  return {x:data.x,y:data.y,pose:quality.pose,time:quality.capturedAt,valid:true,eyesValid:true,source:'webgazer',inBounds:data.x>=0&&data.y>=0&&data.x<innerWidth&&data.y<innerHeight,reason:'WebGazer Live gaze coordinates'};
}
export class WebGazerInput {
  constructor(onSample,onStatus,{measureHead=true}={}){this.onSample=onSample;this.onStatus=onStatus;this.measureHead=measureHead;this.running=false;this.latest=null;this.quality=null;this.sequence=0;this.predictionCount=0;this.generation=0;}
  async start(){
    if(!navigator.mediaDevices?.getUserMedia)throw Error('Use Chrome or Edge over HTTPS or localhost');
    const generation=++this.generation;
    try{
      const wg=this.wg=await loadWebGazer();
      wg.saveDataAcrossSessions(false);wg.params.refineLandmarks=true;wg.params.faceMeshSolutionPath=new URL('../../vendor/webgazer/mediapipe/face_mesh',import.meta.url).href;
      wg.params.camConstraints={audio:false,video:{width:{ideal:640},height:{ideal:480},facingMode:'user'}};
      wg.applyKalmanFilter(false); // Avoid an initialized/filter-only point being mistaken for a measurement.
      await wg.clearData();wg.setRegression('ridge').setTracker('TFFacemesh');
      // The upstream preview setters dereference DOM nodes, so configure params
      // before begin() and call the setters only once the video DOM exists.
      Object.assign(wg.params,{showGazeDot:false,showVideoPreview:true,showVideo:true,showFaceOverlay:true,showFaceFeedbackBox:true,videoViewerWidth:220,videoViewerHeight:165});
      const tracker=this.tracker=wg.getTracker();const getPatches=tracker.getEyePatches.bind(tracker);
      tracker.getEyePatches=(...args)=>{
        const capturedAt=performance.now();
        return this.processing=(async()=>{
          try{
            await tracker.init();
            if(this.observedDetector!==tracker.detector){
              this.detachFaceObserver?.();this.observedDetector=tracker.detector;
              this.detachFaceObserver=observeFaceDetector(tracker.detector,(sample,points)=>{this.defaultSample=sample.valid?defaultEyes(points,sample.time,innerWidth,innerHeight):null;this.faceSample=sample;this.onFace?.(sample);},()=>this.running&&generation===this.generation);
            }
            // A closed eye can produce a zero-height image patch while the
            // current face landmarks remain valid. Do not discard those lids.
            // Clear before inference so no-face results cannot reuse old lids.
            tracker.positionsArray=null;
            const patches=await getPatches(...args),detectedPositions=tracker.getPositions(),positions=patches?detectedPositions:null;
            const valid=!!patches&&!!patches.left&&!!patches.right&&patches.left.width>=8&&patches.right.width>=8&&eyesOpen(positions);
            if(!patches)tracker.positionsArray=null; // Don't display stale face landmarks after tracking loss.
            const pose=valid&&this.measureHead?estimateHeadPose(positions,args[2],args[3]):null;
            this.quality={valid,pose,capturedAt,time:performance.now(),frame:++this.sequence,reason:!patches?'Face or eyes incomplete; adjust framing':!valid?'Invalid eye image or closed eyes. Face the camera and open your eyes':'Valid images of both eyes'};
            return valid?patches:null;
          }catch(e){if(!this.observedDetector&&this.running&&generation===this.generation){this.faceSample={...eyeGeometry(null,capturedAt),reason:`Model initialization failed: ${e.message}`};this.onFace?.(this.faceSample);}this.quality={valid:false,capturedAt,time:performance.now(),reason:`Eye feature extraction failed: ${e.message}`};throw e;}
        })();
      };
      this.running=true;
      wg.setGazeListener(data=>{
        if(!this.running||generation!==this.generation)return;
        const sample=predictionSample(data,this.quality);this.latest=sample;if(sample.valid)this.predictionCount++;
        this.onSample(sample);
      });
      await wg.begin();
      // Disable BOTH default mouse-move and click training. Only trainAt() below
      // supplies labels, and only the calibration controller can call it.
      wg.removeMouseEventListeners();wg.showPredictionPoints(false);wg.showVideoPreview(true);wg.setVideoViewerSize(220,165);
      if(generation!==this.generation){await this.stop();return;}
      this.video=document.getElementById('webgazerVideoFeed');this.panel=document.getElementById('webgazerVideoContainer');
      this.video?.srcObject?.getTracks().forEach(track=>track.addEventListener('ended',()=>{if(this.running){this.onSample({valid:false,eyesValid:false,time:performance.now(),reason:'Camera disconnected'});this.onStatus('Camera disconnected; restart it');this.stop();}}));
      this.onStatus('WebGazer Loaded; camera and local model started. Check that your full face and both eyes are visible, then complete nine-point click calibration.');
    }catch(e){await this.stop();const messages={NotAllowedError:'Camera permission denied. Allow access in the Chrome address bar to allow camera access',NotFoundError:'No camera found',NotReadableError:'Camera busy or unreadable. Close other applications using the camera'};throw Error(messages[e.name]||`WebGazer Initialization failed: ${e.message}`);}
  }
  canTrain(now=performance.now()){return this.running&&this.quality?.valid&&now-this.quality.capturedAt<400&&this.lastTrainingFrame!==this.quality.frame;}
  trainAt(x,y){
    if(!this.canTrain())return false;
    const reg=this.wg.getRegression()[0],before=reg.getData().length;
    this.wg.recordScreenPosition(x,y,'click');
    if(reg.getData().length!==before+1)return false;
    this.lastTrainingFrame=this.quality.frame;return true;
  }
  async resetCalibration(){
    this.latest=null;this.lastTrainingFrame=null;this.predictionCount=0;
    this.wg.removeMouseEventListeners();this.wg.saveDataAcrossSessions(false);
    await this.wg.clearData();this.wg.setRegression('ridge');
  }
  showPreview(show){if(this.panel)this.panel.style.setProperty('visibility',show?'visible':'hidden');}
  pause(){this.wg?.pause();this.latest=null;}
  async resume(){await this.wg?.resume();}
  async stop(){
    this.running=false;++this.generation;this.latest=null;
    const wg=this.wg;if(!wg)return;
    wg.pause();wg.clearGazeListener();wg.removeMouseEventListeners();
    const video=this.video||document.getElementById('webgazerVideoFeed');video?.srcObject?.getTracks().forEach(track=>track.stop());
    // Wait for the current model call before disposing it; stop tracks immediately above.
    try{await this.processing;}catch{}
    this.detachFaceObserver?.();this.detachFaceObserver=null;this.observedDetector=null;
    try{wg.end();}catch{}
    try{await this.tracker?.detector?.dispose();}catch{}
    this.video=null;this.panel=null;
  }
}
