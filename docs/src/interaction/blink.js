// Raw eye geometry only. No gaze/mouse coordinates are accepted here.
export function eyeGeometry(points,time,{faceDetected=!!points,usable=!!points}={}){
  const distance=(a,b)=>{const p=points?.[a],q=points?.[b];return p&&q?Math.hypot(p[0]-q[0],p[1]-q[1]):NaN;};
  const leftWidth=distance(33,133),rightWidth=distance(362,263);
  // Aperture perpendicular to each eye's OWN corner axis, rather than diagonal
  // Euclidean lid distance. Pupil/iris direction is not an input.
  const aperture=(a,b,pairs)=>{const p=points?.[a],q=points?.[b],width=distance(a,b);if(!p||!q||!width)return NaN;const nx=-(q[1]-p[1])/width,ny=(q[0]-p[0])/width;return pairs.reduce((sum,[u,v])=>{const top=points?.[u],bottom=points?.[v];return sum+(top&&bottom?Math.abs((top[0]-bottom[0])*nx+(top[1]-bottom[1])*ny):NaN);},0)/(pairs.length*width);};
  const left=aperture(33,133,[[159,145],[158,153]]),right=aperture(362,263,[[386,374],[385,380]]);
  const valid=usable&&leftWidth>=8&&rightWidth>=8&&[left,right].every(x=>Number.isFinite(x)&&x>=0&&x<1);
  return {time,faceDetected,valid,left,right,ear:valid?(left+right)/2:null,reason:valid?'Valid eyelid geometry for both eyes':!faceDetected?'No face detected':'Invalid eyelid landmarks or eyes too small'};
}
export class BlinkDetector{
  constructor(options={}){this.options={threshold:.18,hysteresis:.04,minClosed:40,maxClosed:800,cooldown:650,maxGap:450,auto:false,closeRatio:.62,reopenRatio:.78,deepRatio:.48,openHold:80,...options};this.reset();}
  reset(){this.phase='unknown';this.lastTime=null;this.sampleIntervals=[];this.openSince=null;this.closedAt=null;this.lastEvent=-Infinity;this.eyeState='Unknown';this.baseline=[];this.recent=[];this.localOpen=null;this.thresholds=null;this.closedMinimum=null;this.deepClosure=false;this.reacquire=false;this.reason='Waiting for real eyelid data';}
  update(sample){
    const t=sample?.time,o=this.options;
    if(!sample?.valid||!sample.faceDetected||!Number.isFinite(t)||![sample.left,sample.right].every(v=>Number.isFinite(v)&&v>=0&&v<1)){this.phase='unknown';this.closedAt=null;this.closedMinimum=null;this.deepClosure=false;this.openSince=null;this.lastTime=null;this.sampleIntervals=[];this.recent=[];this.eyeState='Unknown';this.reason=sample?.reason||(!sample?.faceDetected?'No face detected':'Invalid eyelid landmarks');return false;}
    if(this.lastTime!==null&&t<=this.lastTime)return false;
    // A sustained 2fps stream has 500ms between real camera observations.
    // Learn cadence from past samples; a single stall must not expand its own
    // deadline. Real dropouts and invalid samples still cancel a partial blink.
    const interval=this.lastTime===null?null:t-this.lastTime;
    const intervals=[...this.sampleIntervals].sort((a,b)=>a-b);
    const cadence=intervals.length?intervals[Math.floor(intervals.length/2)]:0;
    const gapLimit=Math.max(o.maxGap,Math.min(750,cadence*1.6));
    const interrupted=interval!==null&&interval>gapLimit;
    if(interval!==null){if(interval<=750){this.sampleIntervals.push(interval);if(this.sampleIntervals.length>9)this.sampleIntervals.shift();}else this.sampleIntervals=[];}
    if(interrupted){this.phase='unknown';this.closedAt=null;this.closedMinimum=null;this.deepClosure=false;this.openSince=null;this.recent=[];}
    this.lastTime=t;
    this.recent.push(sample);this.recent=this.recent.filter(s=>t-s.time<=350);
    let lc=o.threshold,rc=o.threshold,lo=lc+o.hysteresis,ro=rc+o.hysteresis;
    if(o.auto){
      if(!this.localOpen){this.baseline.push({left:sample.left,right:sample.right,time:t});this.baseline=this.baseline.filter(p=>t-p.time<=15000).slice(-120);}
      const high=key=>{const sorted=this.baseline.map(p=>p[key]).sort((a,b)=>a-b);return sorted[Math.floor((sorted.length-1)*.9)];};
      if(!this.localOpen){const left=high('left'),right=high('right');if(this.baseline.length<6||this.baseline.at(-1).time-this.baseline[0].time<350||left<.1||right<.1){this.phase='unknown';this.openSince=null;this.eyeState='Learning';this.reason=`Learning normal open eyes (${Math.min(6,this.baseline.length)}/6), Keep your eyes naturally open`;return false;}this.localOpen={left,right};}
      // Stable moderate lid narrowing from looking elsewhere may update the
      // local opening; a deep closure must NEVER be learned as an open eye.
      if(this.phase!=='closed'&&!this.deepClosure&&this.recent.length>=3&&t-this.recent[0].time>=150){
        let adapted=0;for(const key of ['left','right']){const values=this.recent.map(s=>s[key]).sort((a,b)=>a-b),mid=values[Math.floor(values.length/2)];if(values.at(-1)-values[0]<=Math.max(.008,mid*.18)&&mid>(this.reacquire ? .10 : this.localOpen[key]*o.deepRatio)){this.localOpen[key]=mid;adapted++;}}if(adapted===2)this.reacquire=false;
      }
      const {left,right}=this.localOpen;lc=left*o.closeRatio;rc=right*o.closeRatio;lo=left*o.reopenRatio;ro=right*o.reopenRatio;
    }
    this.thresholds={left:lc,right:rc,reopenLeft:lo,reopenRight:ro};
    const closed=sample.left<lc&&sample.right<rc;
    const recovered=o.auto&&this.phase==='closed'&&this.deepClosure&&sample.left>Math.max(this.closedMinimum.left*1.8,this.localOpen.left*.5)&&sample.right>Math.max(this.closedMinimum.right*1.8,this.localOpen.right*.5);
    const open=sample.left>lo&&sample.right>ro||recovered;
    this.eyeState=open?'Open':closed?'Closed':'Transition';
    this.reason=interrupted?'Detection gap too long; incomplete blink cancelled':this.phase==='closed'?'Waiting for eyes to reopen':this.phase==='open'?'Ready; waiting for both eyes to close':'Waiting for stable open eyes';
    if(this.phase==='closed'){
      this.closedMinimum={left:Math.min(this.closedMinimum.left,sample.left),right:Math.min(this.closedMinimum.right,sample.right)};
      if(o.auto&&sample.left<this.localOpen.left*o.deepRatio&&sample.right<this.localOpen.right*o.deepRatio)this.deepClosure=true;
      if(o.auto&&!this.deepClosure&&t-this.closedAt>=220){this.phase='unknown';this.closedAt=null;this.openSince=null;this.reason='Incomplete blink amplitude; waiting for stable open eyes';return false;}
      if(t-this.closedAt>o.maxClosed){this.phase='unknown';this.openSince=null;this.closedAt=null;this.closedMinimum=null;this.deepClosure=false;this.reacquire=true;this.reason='Eye closure lasted too long; blink ignored. Waiting for stable eyes to rebuild baseline';}
      else if(open){const duration=t-this.closedAt,evidence=!o.auto||this.deepClosure;this.phase='open';this.openSince=t;this.closedAt=null;this.deepClosure=false;if(recovered)this.localOpen={left:sample.left,right:sample.right};if(evidence&&duration>=o.minClosed&&t-this.lastEvent>=o.cooldown){this.lastEvent=t;this.reason='Valid blink; triggered';return true;}this.reason=!evidence?'Insufficient closure amplitude; ignored':duration<o.minClosed?'Eye closure too short; ignored':'Cooldown; duplicate trigger ignored';}
      return false;
    }
    if(open){if(this.openSince===null)this.openSince=t;if(t-this.openSince>=o.openHold)this.phase='open';}
    else if(closed){if(this.phase==='open'){this.phase='closed';this.closedAt=t;this.closedMinimum={left:sample.left,right:sample.right};this.deepClosure=o.auto&&sample.left<this.localOpen.left*o.deepRatio&&sample.right<this.localOpen.right*o.deepRatio;}else this.openSince=null;}
    else if(this.phase!=='open')this.openSince=null;
    return false;
  }
}
