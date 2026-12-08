import {BackgroundMusic} from './audio/background-music.js?v=blink-fix-20261208';
import {installAudioPanel} from './audio/audio-panel.js?v=blink-fix-20261208';
import {SPOT_DEFAULTS} from './rendering/settings-model.js?v=blink-fix-20261208';
import {installSettingsPanel} from './rendering/settings-panel.js?v=blink-fix-20261208';
import {defaultHead} from './tracking/default-mapping.js?v=blink-fix-20261208';
import {frameAt,mapPoint,hit,assistedHit,TargetState,globalId} from './tracking/core.js?v=blink-fix-20261208';
import {interactionInput} from './tracking/interaction-input.js?v=blink-fix-20261208';
import {Renderer,SHEEP_ZOOM} from './rendering/renderer.js?v=blink-fix-20261208';
import {GazeFilter} from './input/gaze-filter.js?v=blink-fix-20261208';
import {VisibilitySession} from './input/visibility-session.js?v=blink-fix-20261208';
import {headDiagnostics} from './calibration/head-diagnostics.js?v=blink-fix-20261208';
import {BlinkDetector} from './interaction/blink.js?v=blink-fix-20261208';
import {RevealSession} from './interaction/reveal.js?v=blink-fix-20261208';
import {Spotlight} from './interaction/spotlight.js?v=blink-fix-20261208';
import {installInteractionPanel} from './interaction/panel.js?v=blink-fix-20261208';
import {applyBlinkSensitivity,spotlightVisual} from './interaction/controls.js?v=blink-fix-20261208';
import {installVisualControls} from './rendering/visual-controls.js?v=blink-fix-20261208';
import {InteractionStartGate} from './interaction/start-gate.js?v=blink-fix-20261208';
const CONTROL_MODE=document.documentElement.dataset.control||'combined';
const HEAD_ONLY=CONTROL_MODE==='head',EYES_ONLY=CONTROL_MODE==='eyes',COMBINED=CONTROL_MODE==='combined';
const CONTROL_LABEL=HEAD_ONLY?'Head pointing':'Eye Gaze';
const controllers=HEAD_ONLY?await import('./input/head-only.js?v=blink-fix-20261208'):EYES_ONLY?await import('./input/eye-only.js?v=blink-fix-20261208'):await Promise.all([import('./input/webgazer.js?v=blink-fix-20261208'),import('./calibration/webgazer-calibrator.js?v=blink-fix-20261208')]).then(([a,b])=>({Input:a.WebGazerInput,Calibrator:b.WebGazerCalibrator}));
const {Input:InputClass,Calibrator:CalibratorClass}=controllers;
const $=id=>document.getElementById(id),status=text=>$('status').textContent=text;
installInteractionPanel(CONTROL_MODE);
const visualSettings=installVisualControls();
const music=new BackgroundMusic();
const audioSettings=installAudioPanel(music,{onRetry:()=>{music.gesture();if(camera?.running&&startGate.running&&!document.fullscreenElement)requestInteractionFullscreen();syncMusic();}});
const blink=new BlinkDetector({auto:true}),reveals=new RevealSession(),spotlight=new Spotlight();
const startGate=new InteractionStartGate();
applyBlinkSensitivity(blink,1);
let interactionMode='spotlight',spotlightSample=null,faceSample=null,lastFaceDelivery=0,faceFPS=0,blinkEventAt=-Infinity,rafFPS=0,lastRaf=0;
const spotOptions={...SPOT_DEFAULTS};
function resetInteraction(){reveals.reset();blink.reset();spotlight.reset();spotlightSample=null;faceSample=null;blinkEventAt=-Infinity;}
const readJSON=async path=>{const r=await fetch(path);if(!r.ok)throw Error(`${path} Failed to load`);return r.json();};
let mode=COMBINED?'mouse':'idle',mouseSample=null,camera=null,renderer=null,start=0,running=true,showGaze=true,manifest,tracking,gazeSample=null,headTrialActive=false;
const state=new TargetState(),gazeFilter=new GazeFilter(),settings={smoothing:120,confirm:HEAD_ONLY?0:60,expiry:220,tolerance:HEAD_ONLY?30:2};
const calibrator=new CalibratorClass($('calibration'),status,(ok,result)=>{headTrialActive=false;mode=ok?'camera':'diagnostic';state.reset();if(result)startFormalInteraction(ok?'Calibration complete; spotlight and blink interaction started.':'Calibration complete; spotlight and blinks started, but position validation has not passed.');else{startGate.wait();resetInteraction();clearCoordinates();}},clearCoordinates);
function startFormalInteraction(message){resetInteraction();clearCoordinates();headTrialActive=false;startGate.start(performance.now());mode=calibrator.ready?'camera':'diagnostic';syncMusic();status(message+' Blink count and sheep colors reset. Spotlight centers without valid predictions.');}
function skipCalibration(){if(!camera?.running||$('camera').disabled||startGate.running)return;calibrator.skip();camera.useDefaultMapping=true;startFormalInteraction('Calibration skipped; spotlight and blink interaction started.');}
calibrator.onSkip=skipCalibration;$('skipCalibration').onclick=skipCalibration;
function clearCoordinates(){gazeFilter.reset();gazeSample=null;spotlightSample=null;mouseSample=null;state.reset();$('gazePoint').hidden=true;}
const visibilitySession=new VisibilitySession({getInput:()=>camera,calibrator,clearCoordinates,getViewport:()=>[innerWidth,innerHeight,devicePixelRatio],onInvalidate:invalidate,onResume:()=>{mode=calibrator.ready||HEAD_ONLY&&headTrialActive&&calibrator.model?'camera':'diagnostic';},onStatus:text=>status(HEAD_ONLY&&headTrialActive&&calibrator.model?'Head assisted trial resumed; validation has not passed. Hits use expanded sheep body outlines.':text)});
function invalidate(reason){if(startGate.phase==='calibrating'){startGate.wait();resetInteraction();}headTrialActive=false;calibrator.invalidate();gazeFilter.reset();gazeSample=null;spotlightSample=null;state.reset();mouseSample=null;if(mode!=='mouse')mode='diagnostic';if(camera?.running){$('controls').hidden=false;$('show').hidden=true;status(reason);}}
async function stopCamera(){startGate.wait();headTrialActive=false;const input=camera;camera=null;syncMusic();resetInteraction();calibrator.invalidate();gazeFilter.reset();gazeSample=null;state.reset();$('gazePoint').hidden=true;$('calibrate').disabled=true;$('skipCalibration').disabled=true;$('stopCamera').disabled=true;if(input)await input.stop();}
async function toMouse(){await stopCamera();mode='mouse';mouseSample=null;$('mouse').classList.add('active');status(interactionMode==='original'?'Mouse debug: point at a body to turn it blue; move away to restore white. Camera tracking is off.':'Camera stopped.Spotlight + Blink does not accept mouse input. To inspect masks, select Interaction Mode Select Original Gaze Selection. ');}
$('mouse').onclick=toMouse;
$('stopCamera').onclick=async()=>{await stopCamera();mode='idle';$('mouse').classList.remove('active');status('Camera and WebGazer computation stopped. Sheep animation continues.');};
// Pointer coordinates are only read in the explicitly selected mouse test mode.
$('stage').onpointermove=e=>{if(mode==='mouse')mouseSample={x:e.clientX,y:e.clientY,time:performance.now(),valid:true};};
$('stage').onpointerleave=()=>{mouseSample=null;if(mode==='mouse')state.reset();};
const pointName=HEAD_ONLY?'Head Point':'Gaze Point';if(HEAD_ONLY)$('gazeToggle').textContent='Hide Head Point';
$('gazeToggle').textContent='Hide Spotlight';
$('gazeToggle').onclick=()=>{showGaze=!showGaze;$('gazeToggle').textContent=(showGaze?'Hide ':'Show ')+(interactionMode==='spotlight'?'Spotlight':pointName);$('gazeToggle').setAttribute('aria-pressed',String(showGaze));};
$('interactionMode').onchange=()=>{interactionMode=$('interactionMode').value;state.reset();resetInteraction();if(startGate.running)startGate.start(performance.now());$('gazeToggle').textContent=(showGaze?'Hide ':'Show ')+(interactionMode==='spotlight'?'Spotlight':pointName);};
$('resetInteraction').onclick=()=>{resetInteraction();state.reset();if(startGate.running)startGate.start(performance.now());status('Interaction reset; animation and tracking continue.');};
$('trackingMode').onchange=async()=>{const next=$('trackingMode').value;$('trackingMode').disabled=true;$('camera').disabled=true;await stopCamera();location.assign(next==='head'?'head.html':'eyes.html');};
for(const [id,key,scale]of [['spotSize','size',1],['spotBrightness','outside',.01],['spotSmooth','smoothing',1]])$(id).oninput=()=>{const el=$(id);spotOptions[key]=Math.max(+el.min,Math.min(+el.max,+el.value||+el.min))*scale;};
for(const [id,key]of [['spotCenterAlpha','centerAlpha'],['spotMidAlpha','midAlpha'],['spotMidStop','midStop']])$(id).oninput=()=>{const el=$(id);spotOptions[key]=Math.max(+el.min,Math.min(+el.max,+el.value||+el.min));if(spotOptions.midAlpha>spotOptions.centerAlpha){spotOptions.midAlpha=spotOptions.centerAlpha;$('spotMidAlpha').value=spotOptions.midAlpha;}};
for(const [id,key,output]of [['spotIntensity','intensity','spotIntensityValue'],['spotSizeScale','sizePercent','spotSizeValue']])$(id).oninput=()=>{spotOptions[key]=+$(id).value;$(output).textContent=spotOptions[key]+'%';};
$('blinkSensitivity').oninput=()=>{const preset=applyBlinkSensitivity(blink,+$('blinkSensitivity').value);$('blinkSensitivityValue').textContent=preset.name;for(const [id,key]of [['blinkMin','minClosed'],['blinkMax','maxClosed'],['blinkCooldown','cooldown']])$(id).value=preset[key];};
for(const [id,key]of [['blinkThreshold','threshold'],['blinkMin','minClosed'],['blinkMax','maxClosed'],['blinkCooldown','cooldown']])$(id).oninput=()=>{const el=$(id);blink.options[key]=Math.max(+el.min,Math.min(+el.max,+el.value||+el.min));blink.reset();};
$('blinkThreshold').disabled=true;
$('autoBlink').onchange=()=>{blink.options.auto=$('autoBlink').checked;$('blinkThreshold').disabled=blink.options.auto;blink.reset();};
$('revealDurations').onchange=()=>{const values=$('revealDurations').value.split(/[,, ]/).map(Number);if(values.length===4&&values.every(n=>Number.isFinite(n)&&n>0&&n<=60)){reveals.durations=values.map(n=>n*1000);status('Four-stage reveal durations updated.');}else{status('Enter four 0–60 seconds; separate positive values with commas.');$('revealDurations').value=reveals.durations.map(n=>n/1000).join(',');}};
$('camera').onclick=async()=>{
  if(!renderer)return;const button=$('camera');button.disabled=true;$('trackingMode').disabled=true;await stopCamera();mode='diagnostic';$('mouse').classList.remove('active');lastFaceDelivery=0;faceFPS=0;status(HEAD_ONLY?'Starting local head model and camera…':'Loading local WebGazer.js、model and requesting camera permission…');
  const input=new InputClass(s=>{
    if(document.hidden)return;
    if(HEAD_ONLY){const projected=calibrator.project(s),filtered=gazeFilter.update(projected,settings.smoothing);calibrator.feed(s,filtered);gazeSample=filtered;spotlightSample=projected;if(!filtered?.valid)state.reset();}
    else{const measured=EYES_ONLY?s:calibrator.compensateHead(s),filtered=gazeFilter.update(measured,settings.smoothing);calibrator.feed(filtered,s);gazeSample=calibrator.correct(filtered);spotlightSample=calibrator.correct(measured);if(!filtered?.valid)state.reset();}
  },status);camera=input;
  input.onFace=sample=>{
    if(camera!==input||document.hidden)return;
    const now=performance.now();if(lastFaceDelivery){const fps=1000/Math.max(1,now-lastFaceDelivery);faceFPS=faceFPS?faceFPS*.8+fps*.2:fps;}lastFaceDelivery=now;faceSample=sample;
    if(now-sample.time>500){blink.update(null);return;}
    // Independent of gaze validity, calibration, spotlight location and mode.
    if(sample.faceDetected)reveals.presence(true,now); // Absence reset is handled once by tick.
    if(!startGate.accepts(sample,calibrator.active)){blink.update(null);return;}
    if(blink.update(sample)){blinkEventAt=now;if(interactionMode==='spotlight')reveals.blink(now);}
  };
  try{await input.start();if(camera!==input)return;$('calibrate').disabled=false;$('stopCamera').disabled=false;status('Camera started. Select Recalibrate or Skip Calibration to begin; blinks are not counted and sheep stay white before starting and during calibration.');}
  catch(e){if(camera===input){camera=null;status(e.message);mode='idle';}}finally{button.disabled=false;$('trackingMode').disabled=false;}
};
$('calibrate').onclick=async()=>{
  if(!camera?.running||!renderer)return;camera.useDefaultMapping=false;startGate.calibrate();resetInteraction();headTrialActive=false;mode='calibrating';clearCoordinates();const rect=renderer.resize(),fit=renderer.fit;
  const widths=manifest.frames.flatMap(f=>f.sheep.map(s=>(s.bbox[2]-s.bbox[0])/manifest.source_size[0]*fit.w)).sort((a,b)=>a-b);
  const threshold=Math.max(18,Math.min(60,widths[Math.floor(widths.length*.15)]*.45));
  try{await calibrator.begin(camera,{x:rect.left+fit.x,y:rect.top+fit.y,w:fit.w,h:fit.h},threshold,settings.smoothing,COMBINED&&$('headCompensation').checked,{expiry:settings.expiry});}catch(e){startGate.wait();calibrator.skip();resetInteraction();mode='diagnostic';status(`Calibration initialization failed: ${e.message}. Retry or select Skip Calibration. `);}
};
if(HEAD_ONLY&&$('interactionToggle'))$('interactionToggle').onclick=()=>{
  if(!camera?.running||!calibrator.model||calibrator.active)return;
  if(mode==='camera'){mode='diagnostic';headTrialActive=false;state.reset();status('Sheep interaction paused; red head pointer remains visible.');return;}
  if(!calibrator.ready&&!calibrator.result){status('Complete calibration and validation first.');return;}
  headTrialActive=!calibrator.ready;mode='camera';state.reset();
  status(headTrialActive?'Head assisted trial enabled: validation has not passed. Approach a sheep body to turn it blue. Background, lost tracking and expired input clear the selection.':'Head assistance enabled: approach a sheep body to turn it blue; move away to restore white.');
};
function requestInteractionFullscreen(){if(document.fullscreenElement)return;try{const promise=document.documentElement.requestFullscreen();promise?.catch(e=>music.noteError('Not fullscreen; music remains paused. Use Fullscreen or Retry Music: '+e.message));}catch(e){music.noteError('Cannot enter fullscreen: '+e.message);}}
function syncMusic(){const calibrating=calibrator.active||startGate.phase==='calibrating';music.setSession({camera:!!camera?.running,formal:startGate.running&&!calibrating&&(interactionMode==='spotlight'||mode==='camera'),fullscreen:!!document.fullscreenElement,calibrating,hidden:document.hidden,ended:!startGate.running&&!calibrating});}
// Capture the original trusted click BEFORE asynchronous camera/model work.
for(const id of ['camera','calibrate','skipCalibration','fullscreen','interactionToggle'])$(id)?.addEventListener('click',()=>{music.gesture();if(id==='camera'&&renderer)requestInteractionFullscreen();},true);
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch(e){status(`Fullscreen unavailable: ${e.message}`);}};
$('zoomSheep').onchange=()=>{if(!renderer)return;renderer.zoom=$('zoomSheep').checked?SHEEP_ZOOM:1;invalidate('Sheep display scale changed. At the final size, please Recalibrate. Animation continues playing.');};
if(COMBINED)$('headCompensation').onchange=()=>invalidate('Head compensation settings changed; please Recalibrate. ');
let lastSize=[innerWidth,innerHeight,devicePixelRatio];
function resized(){const next=[innerWidth,innerHeight,devicePixelRatio];if(Math.abs(next[0]-lastSize[0])>30||Math.abs(next[1]-lastSize[1])>30||Math.abs(next[2]-lastSize[2])>.1){lastSize=next;invalidate('Display size changed; calibration expired. At the final window size, click Recalibrate. ');}}
window.addEventListener('resize',resized);document.addEventListener('fullscreenchange',()=>{lastSize=[innerWidth,innerHeight,devicePixelRatio];invalidate('Fullscreen changed. Click Recalibrate, to recalibrate at the final size.');syncMusic();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)visibilitySession.hide();else visibilitySession.show();syncMusic();});
window.addEventListener('blur',()=>{mouseSample=null;state.reset();});
$('hide').onclick=()=>{$('controls').hidden=true;$('show').hidden=false;};$('show').onclick=()=>{$('controls').hidden=false;$('show').hidden=true;};
for(const [id,key] of [['smooth','smoothing'],['confirm','confirm'],['expiry','expiry'],['tolerance','tolerance']])$(id).oninput=()=>{const el=$(id);settings[key]=Math.max(+el.min,Math.min(+el.max,+el.value||0));if(key==='smoothing'&&calibrator.ready)invalidate('Smoothing changed. Recalibrate to validate input accuracy.');};
$('image').onchange=async e=>{if(!renderer||!e.target.files[0])return;try{renderer.background?.close();renderer.background=await createImageBitmap(e.target.files[0]);}catch(e){status(`Failed to read background: ${e.message}`);}};
$('clearImage').onclick=()=>{renderer?.background?.close();if(renderer)renderer.background=null;$('image').value='';};
$('export').onclick=()=>{const result=calibrator.result||calibrator.lastResult;if(!result){status('No independent validation results yet');return;}const report={...result,control_mode:CONTROL_MODE,interaction_mode:headTrialActive?'head-assisted-trial':mode==='camera'?'validated':'diagnostic',assisted_radius_css_px:HEAD_ONLY?settings.tolerance:0,valid_for_current_calibration:result===calibrator.result&&calibrator.ready};const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=HEAD_ONLY?'head-control-validation.json':'eye-gaze-validation.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
installSettingsPanel({audio:audioSettings,visual:visualSettings,spotlight:spotOptions,getShown:()=>showGaze,setShown:value=>{showGaze=value;$('gazeToggle').textContent=(value?'Hide ':'Show ')+'Spotlight';$('gazeToggle').setAttribute('aria-pressed',String(value));},onDisplayChange:changed=>{if(renderer){renderer.zoom=$('zoomSheep').checked?SHEEP_ZOOM:1;if(changed)invalidate('Display scale restored. Recalibrate at the final size.');}}});
try{
  [manifest,tracking]=await Promise.all([readJSON('data/manifest.json'),readJSON('data/tracking.json')]);
  renderer=new Renderer($('stage'),manifest);renderer.zoom=$('zoomSheep').checked?SHEEP_ZOOM:1;renderer.error=e=>{running=false;status(e.message);};await renderer.init(visualSettings);start=performance.now();$('inspectFrame').max=manifest.frame_count;
  status(`Assets validated · ${manifest.frame_count} frames / ${manifest.total_ms/1000} seconds · Center Zoom ${renderer.zoom.toFixed(2)} ×. After starting the camera, calibrate or select Skip Calibration to start interaction.`);
  function tick(now){
    if(!running)return;const elapsed=now-start,inspection=Math.max(0,Math.min(manifest.frame_count,+$('inspectFrame').value||0)),index=inspection?inspection-1:frameAt(manifest,elapsed),cycle=Math.floor(elapsed/manifest.total_ms),rect=renderer.resize();
    if(lastRaf){const fps=1000/Math.max(1,now-lastRaf);rafFPS=rafFPS?rafFPS*.9+fps*.1:fps;}lastRaf=now;
    let faceFresh=!!camera?.running&&!!faceSample&&now-faceSample.time<=500,faceDetected=faceFresh&&faceSample.faceDetected;
    // BlinkDetector owns observation gaps. A render frame is not a new camera
    // observation and must not reset an open/closed sequence between samples.
    if(reveals.presence(faceDetected,now)){startGate.wait();resetInteraction();faceFresh=false;faceDetected=false;calibrator.invalidate();clearCoordinates();headTrialActive=false;if(mode!=='mouse')mode='diagnostic';status('Consecutive10seconds without a viewer; interaction reset. Calibrate or select Skip Calibration Start the next round.');camera?.resetCalibration?.().catch(e=>status(`Failed to clear previous viewer model: ${e.message}, Restart the camera`));}
    const calibrationBusy=calibrator.active||startGate.phase==='calibrating',canInteract=startGate.running&&!calibrationBusy&&!!camera?.running,mouseDebug=mode==='mouse'&&!calibrationBusy;
    $('skipCalibration').disabled=!camera?.running||$('camera').disabled||startGate.running;syncMusic();
    const liveSpot=camera?.useDefaultMapping?(HEAD_ONLY?(calibrator.model?spotlightSample:defaultHead(camera.latest,rect.width,rect.height)):(spotlightSample?.valid?spotlightSample:camera.defaultSample)):spotlightSample;
    const spotPoint=spotlight.update(canInteract&&startGate.accepts(liveSpot)?liveSpot:null,now,rect.width,rect.height,spotOptions.smoothing,settings.expiry);
    const raw=camera?.latest,gaze=gazeSample,age=gaze?now-gaze.time:Infinity;
    // WebGazer supplies CSS viewport coordinates. Do not apply DPR, scrolling
    // or camera mirroring. mapPoint handles the animation's fitted rectangle.
    const gazeVisible=interactionMode==='original'&&showGaze&&(canInteract||mouseDebug)&&gaze?.valid&&gaze.inBounds&&age<=settings.expiry;
    $('gazePoint').hidden=!gazeVisible;if(gazeVisible)$('gazePoint').style.transform=`translate(${gaze.x}px,${gaze.y}px)`;
    camera?.showPreview(!$('controls').hidden&&!calibrator.active);
    const gate=interactionInput({mode,headOnly:HEAD_ONLY,validated:calibrator.ready,trialActive:headTrialActive,calibrating:calibrator.active,modelAvailable:!!calibrator.model,cameraRunning:!!camera?.running,sample:gaze,mouseSample,now,expiry:settings.expiry});
    const input=interactionMode==='original'&&(canInteract||mouseDebug)?gate.input:null;
    // Filtering is shared by red dot, validation and sheep; no second hidden smoothing stage.
    const opts={...settings,smoothing:0,confirm:mode==='mouse'?0:settings.confirm};let mapped=null;
    const toLocal=id=>{if(!id)return 0;for(let i=1;i<=7;i++)if(globalId(i,cycle,manifest.loop_next_local_id)===id)return i;return 0;};
    const minimumBodyWidth=Math.min(...manifest.frames[index].sheep.map(s=>s.bbox[2]-s.bbox[0]))*renderer.fit.w/manifest.source_size[0];
    const entryCss=HEAD_ONLY?Math.min(settings.tolerance,minimumBodyWidth*.6,60):settings.tolerance,exitCss=Math.min(entryCss*1.5,minimumBodyWidth*.8,60),previous=toLocal(state.target);
    const selected=state.update(input,now,opts,p=>{mapped=mapPoint(p,rect,renderer.fit,...manifest.size);const local=HEAD_ONLY?assistedHit(renderer.labels[index],...manifest.size,mapped,{entryRadius:entryCss/renderer.fit.s,exitRadius:exitCss/renderer.fit.s,ambiguity:6/renderer.fit.s,previous}):hit(renderer.labels[index],...manifest.size,mapped,mode==='mouse'?0:settings.tolerance/renderer.fit.s);return globalId(local,cycle,manifest.loop_next_local_id);});
    let local=0;for(let i=1;i<=7;i++)if(globalId(i,cycle,manifest.loop_next_local_id)===selected)local=i;
    const blueGlobal=calibrationBusy?new Set():interactionMode==='spotlight'?(canInteract?reveals.blue(now):new Set()):new Set(selected?[selected]:[]),blueLocal=new Set([...blueGlobal].map(toLocal));
    const bodyLengths=manifest.frames[index].sheep.map(s=>(s.bbox[2]-s.bbox[0])*renderer.fit.w/manifest.source_size[0]).sort((a,b)=>a-b),visual=spotlightVisual({...spotOptions,baseDiameter:bodyLengths[3]*spotOptions.size}),diameter=visual.radius*2;
    const guide=$('spotGuide');guide.hidden=interactionMode!=='spotlight'||!canInteract||!showGaze||!$('spotGuideToggle').checked||$('controls').hidden;
    if(!guide.hidden){guide.style.width=diameter+'px';guide.style.height=diameter+'px';guide.style.left=spotPoint.x+'px';guide.style.top=spotPoint.y+'px';guide.querySelector('span').textContent=`SPOTLIGHT · ${liveSpot?.valid&&now-liveSpot.time<=settings.expiry?liveSpot?.source?.endsWith('default')?'Uncalibrated default mapping':'Real coordinates':'Waiting for tracking coordinates'} · Debug Assistance`;}
    renderer.render(index,blueLocal,{enabled:$('effects').checked,glow:+$('glow').value,visual:visualSettings,background:$('background').value,spotlight:interactionMode==='spotlight'&&canInteract&&showGaze?{...spotPoint,...visual}:null},now,$('debug').checked,state.point,tracking,cycle);
    if(HEAD_ONLY){
      const button=$('interactionToggle');if(button){button.disabled=!camera?.running||!calibrator.model||calibrator.active;button.textContent=mode==='camera'?'Stop Sheep Interaction':calibrator.ready?'Enable Assisted Interaction':calibrator.result?'Try Assisted Interaction (validation failed)':'Enable Assisted Interaction';}
      const hitLabel=$('hitStatus');if(hitLabel){hitLabel.textContent=selected?'Sheep selected: blue enabled':!input?gate.reason:!mapped?'Pointer outside animation area':state.pending?'Confirming target':'No distinct sheep near pointer; all white';hitLabel.className=selected?'hit-feedback active':'hit-feedback';}
      $('gazePoint').classList.toggle('is-hit',selected>0);
    }
    const eye=camera?.quality?.valid?(HEAD_ONLY?'Valid head pose':'Both eyes valid'):camera?.quality?.reason||'Not started';
    const coords=HEAD_ONLY?(gaze?.valid?`Head pointer ${gaze.x.toFixed(0)},${gaze.y.toFixed(0)}${gaze.inBounds?'':' (Outside Viewport)'}`:gaze?.reason||'No head pointer yet'):raw?.valid?`Raw ${raw.x.toFixed(0)},${raw.y.toFixed(0)} → ${calibrator.transform?'Corrected':'Smoothing'} ${gaze?.x?.toFixed(0)},${gaze?.y?.toFixed(0)}${gaze?.inBounds?'':' (Outside Viewport)'}`:'No real gaze coordinates yet';
    const phases={training:[HEAD_ONLY?'Head Pointing Calibration':'Nine-point click calibration',9],head:['Head Compensation Calibration',6],refinement:['Position Refinement (no clicks)',9],validation:[HEAD_ONLY?'Independent Head Edge Validation':'Independent Validation',HEAD_ONLY?9:5]};
    $('gazeQuality').textContent=calibrator.active?`${phases[calibrator.phase][0]} ${calibrator.index+1}/${phases[calibrator.phase][1]}`:HEAD_ONLY&&headTrialActive?'Head assisted trial enabled · Validation failed':calibrator.ready?`Validation passed · ${CONTROL_LABEL}interaction${mode==='camera'?'enabled':'paused'}`:calibrator.result?HEAD_ONLY?'Validation failed · You can choose assisted trial interaction':'Validation failed · Diagnostic pointer only; sheep remain white':'Not calibrated · Start camera and Recalibrate';
    $('gazeQuality').className='gaze-quality '+(calibrator.ready?'passed':calibrator.result?'failed':'pending');
    if(interactionMode==='spotlight'&&!calibrator.active){$('gazeQuality').textContent=!camera?.running?'Spotlight + Blink · Start the camera':calibrationBusy?'Preparing calibration · Blink counting paused':!startGate.running?'Waiting to start · Calibrate or select Skip Calibration':faceDetected?'Spotlight + Blink · Interaction started':'Spotlight + Blink · Interaction started; waiting for a viewer';$('gazeQuality').className='gaze-quality '+(canInteract&&faceDetected?'passed':'pending');}
    if(HEAD_ONLY){$('interactionToggle').hidden=interactionMode!=='original';$('hitStatus').hidden=interactionMode!=='original';}
    $('exhibitionStats').textContent=`Tracking Mode: ${HEAD_ONLY?'Head Tracking':'Eye Tracking'} | Interaction Mode: ${interactionMode==='spotlight'?'Spotlight + Blink':'Original Gaze Selection'} | Camera Status: ${camera?.running?'Running':'Off'} | Face Detected: ${faceDetected?'Yes':'No'} | Eye: ${faceFresh?blink.eyeState:'Unknown'} | EAR: ${faceFresh&&faceSample.valid?faceSample.ear.toFixed(3):'—'} | Blink Count: ${reveals.count} | Blink Event: ${now-blinkEventAt<1000?'YES':'—'} | Spotlight X/Y: ${spotPoint.x.toFixed(0)}, ${spotPoint.y.toFixed(0)} | Selected Sheep ID: ${interactionMode==='spotlight'?reveals.lastId||'—':selected||'—'} | Blue Sheep Count: ${blueGlobal.size} | FPS: detection ${faceFresh?faceFPS.toFixed(1):'—'} / animation ${rafFPS.toFixed(1)}`;
    $('blinkReason').textContent=`Blink B3: ${blink.reason} · ${blink.options.auto?'Local Adaptive':'Manual'}Closure Threshold ${blink.thresholds?blink.thresholds.left.toFixed(3)+' / '+blink.thresholds.right.toFixed(3):'Learning'}${faceFresh&&faceFPS<8?' · Detection below8fps, Fast natural blinks may be missed; close and reopen slightly more slowly':''}`;
    if(!canInteract)$('blinkReason').textContent=calibrationBusy?'Blinks are not counted during calibration; sheep remain white.':'Waiting to start: calibrate or select Skip Calibration to enable blinks and spotlight.';
    $('eyeMetrics').textContent=`Actual eye metrics (EAR, lower means more closed; not a blendshape score):Left Eye EAR ${faceFresh&&faceSample.valid?faceSample.left.toFixed(3):'—'} | Right Eye EAR ${faceFresh&&faceSample.valid?faceSample.right.toFixed(3):'—'} | Eye State ${faceFresh?blink.eyeState:'Unknown'} | Blink Event ${now-blinkEventAt<1000?'YES':'—'} | Blink Count ${reveals.count}`;
    const result=calibrator.result||calibrator.lastResult;$('validationDetails').hidden=!result;
    if(result){const offset=(dx,dy)=>`${dx>=0?'Right':'Left'}${Math.abs(dx).toFixed(0)} / ${dy>=0?'Down':'Up'}${Math.abs(dy).toFixed(0)}`;$('validationDetails').textContent=`${result===calibrator.result?'Current':'Previous (expired; diagnostics only)'}Validation: median ${result.median_px.toFixed(0)}px, P90 ${result.p90_px.toFixed(0)}px. Point offsets:${result.points.map((p,i)=>`${i+1}: ${Number.isFinite(p.median_dx_px)?offset(p.median_dx_px,p.median_dy_px):'No directional record'}`).join('; ')}`;}
    $('gazeStatus').textContent=camera?`${HEAD_ONLY?`Head Control ${camera.delegate} / ${camera.fps?.toFixed(1)||'—'}fps / Inference ${camera.lastInferenceMs?.toFixed(0)||'—'}ms`:'WebGazer 3.5.3'} · ${eye} · ${coords} · ${Number.isFinite(age)?Math.round(age)+'ms':'—'} · ${HEAD_ONLY?'Pose samples':'Real prediction'} ${camera.predictionCount} times · Target ${selected||'None'}`:`${CONTROL_LABEL}Camera not started · ${HEAD_ONLY?'Turn your head to move the pointer; eye gaze is not used':'Pointer uses real eye predictions only'} · Mouse mode is for debugging only`;
    $('headStatus').hidden=EYES_ONLY;
    $('headStatus').textContent=HEAD_ONLY?`Assisted head hit: outline margin about ${entryCss.toFixed(0)}px, Selected target remains active up to about ${exitCss.toFixed(0)}px; Ambiguous adjacent targets are not selected. The pointer does not snap; only the sheep body is colored.`:!camera?'Head assistance: camera not started':calibrator.headModel?`Head assistance: ${gaze?.headStatus||'Waiting for fresh pose data'}`:camera.quality?.pose?'Head pose detected; compensation is not enabled':'Waiting for valid head pose';
    if(interactionMode==='spotlight'){$('headStatus').hidden=false;$('headStatus').textContent=spotlightSample?.valid?'Spotlight follows existing tracking coordinates; its position does not select blue sheep.':'No valid tracking coordinates: spotlight holds position or returns to center. Blinks run independently after starting.';}
    if(interactionMode==='spotlight'&&!startGate.running)$('headStatus').textContent='Calibrate or skip to start both interactions. Skipping uses default pose/iris mapping with uncalibrated accuracy; brief tracking loss holds the last position.';
    $('debugText').hidden=!$('debug').checked;$('debugText').textContent=`${mode} | frame ${index+1}/${manifest.frame_count} | Sheep ${selected||'—'} | mask ${mapped?mapped.x.toFixed(0)+','+mapped.y.toFixed(0):'outside / inactive'} | input ${mode==='mouse'?'mouse test':HEAD_ONLY?'head pose only':'eye gaze'}`;
    requestAnimationFrame(tick);
  }requestAnimationFrame(tick);
}catch(e){status(`Unable to start: ${e.message}. Run start.bat, Keep processed assets. Python is not required for everyday use Python. `);}
window.addEventListener('pagehide',()=>{music.destroy();camera?.stop();});




