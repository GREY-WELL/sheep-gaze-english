export function resumePolicy(before,after,elapsedMs,wasCalibrating){
  if(wasCalibrating)return 'Page left during calibration; please repeat Recalibrate. ';
  if(Math.abs(before[0]-after[0])>30||Math.abs(before[1]-after[1])>30||Math.abs(before[2]-after[2])>.1)return 'Display size changed; calibration expired. Please Recalibrate. ';
  if(elapsedMs>5*60*1000)return 'Page paused over five minutes. Recalibrate for the current viewer and posture.';
  return null;
}
// Keep completed calibration in this page's memory across brief tab switches.
// Camera coordinates are always discarded; no old point is reused on resume.
export class VisibilitySession {
  constructor({getInput,calibrator,clearCoordinates,getViewport,onInvalidate,onResume,onStatus,now=()=>performance.now()}){Object.assign(this,{getInput,calibrator,clearCoordinates,getViewport,onInvalidate,onResume,onStatus,now});this.suspension=null;}
  hide(){
    this.clearCoordinates();const input=this.getInput();if(!input?.running||this.suspension)return;
    this.suspension={input,time:this.now(),viewport:this.getViewport(),wasCalibrating:this.calibrator.active};
    input.latest=null;if(typeof input.pause==='function')input.pause();else input.wg.pause();
    if(this.calibrator.active)this.onInvalidate('Page left during calibration; please repeat Recalibrate. ');
  }
  async show(){
    const saved=this.suspension;this.suspension=null;this.clearCoordinates();
    const input=this.getInput();if(!saved||input!==saved.input||!input.running)return;
    const reason=resumePolicy(saved.viewport,this.getViewport(),this.now()-saved.time,saved.wasCalibrating);
    if(reason)this.onInvalidate(reason);
    try{if(typeof input.resume==='function')await input.resume();else await input.wg.resume();}catch(e){this.onInvalidate(`Tracking recovery failed: ${e.message}`);return;}
    if(input!==this.getInput()||!input.running)return;
    this.onResume();
    if(!reason){
      const result=this.calibrator.result;
      this.onStatus(this.calibrator.ready?'Tracking resumed: calibration retained; waiting for fresh input.':result?`Calibration retained, but independent validation failed: median error ${result.median_px?.toFixed(0)}px; Diagnostic pointer only.`:'Camera tracking resumed. Calibration incomplete; click Recalibrate. ');
    }
  }
}
