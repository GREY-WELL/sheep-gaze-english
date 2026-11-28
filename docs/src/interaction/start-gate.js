// Session lifecycle only. No eye/head prediction or blink thresholds live here.
export class InteractionStartGate{
  constructor(){this.wait();}
  wait(){this.phase='waiting';this.startedAt=Infinity;}
  calibrate(){this.phase='calibrating';this.startedAt=Infinity;}
  start(now){this.phase='running';this.startedAt=now;}
  get running(){return this.phase==='running';}
  accepts(sample,calibrating=false){return this.running&&!calibrating&&Number.isFinite(sample?.time)&&sample.time>=this.startedAt;}
}
