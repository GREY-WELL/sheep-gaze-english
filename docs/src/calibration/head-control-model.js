import {buildHeadGrid,projectHeadGrid} from './head-grid-map.js?v=local-look-20261128';
const median=a=>{const s=[...a].sort((a,b)=>a-b);return s[Math.floor(s.length/2)];};
export class HeadControlModel {
  train(groups,width,height){
    if(groups.length!==9||groups.some(g=>g.poses.length<18))throw Error('Head calibration requires nine points with valid poses');
    const points=groups.map(g=>({point:g.point,pose:Object.fromEntries(['yaw','pitch','roll','centerX','centerY','scale'].map(k=>[k,median(g.poses.map(p=>p[k]))]))}));
    if(points.some(p=>Object.values(p.pose).some(v=>!Number.isFinite(v))||p.pose.scale<=0))throw Error('Incomplete head pose data');
    const yaw=points.map(p=>p.pose.yaw),pitch=points.map(p=>p.pose.pitch);
    if(Math.max(...yaw)-Math.min(...yaw)<.05||Math.max(...pitch)-Math.min(...pitch)<.05)throw Error('Insufficient head rotation. Turn toward each dot; moving only your eyes cannot calibrate head control');
    this.reference=points[4].pose;this.sx=(Math.max(...yaw)-Math.min(...yaw))/2;this.sy=(Math.max(...pitch)-Math.min(...pitch))/2;
    const mx=yaw.reduce((a,b)=>a+b,0)/9,my=pitch.reduce((a,b)=>a+b,0)/9,xx=yaw.reduce((s,x)=>s+(x-mx)**2,0),yy=pitch.reduce((s,y)=>s+(y-my)**2,0),xy=yaw.reduce((s,x,i)=>s+(x-mx)*(pitch[i]-my),0);
    if(xx*yy-xy*xy<xx*yy*.02)throw Error('Horizontal and vertical head movement are not independent. Face all nine targets and retry');
    this.range={yaw:[Math.min(...yaw),Math.max(...yaw)],pitch:[Math.min(...pitch),Math.max(...pitch)]};this.width=width;this.height=height;
    this.grid=buildHeadGrid(points,this.reference,this.sx,this.sy,width,height);
  }
  predict(sample,width,height){
    if(!this.grid||!sample?.valid||sample.source!=='head-pose'||!sample.pose)return {valid:false,time:sample?.time,source:'head-control',reason:sample?.reason||'Head calibration incomplete'};
    const p=sample.pose,r=this.reference;
    if(['yaw','pitch','roll','centerX','centerY','scale'].some(k=>!Number.isFinite(p[k])))return {valid:false,time:sample.time,source:'head-control',reason:'Invalid head pose'};
    const within=(v,[lo,hi])=>v>=lo-(hi-lo)*.25&&v<=hi+(hi-lo)*.25;
    if(!within(p.yaw,this.range.yaw)||!within(p.pitch,this.range.pitch)||Math.abs(p.roll-r.roll)>.3||Math.hypot(p.centerX-r.centerX,p.centerY-r.centerY)>.15||p.scale/r.scale<.7||p.scale/r.scale>1.4)return {valid:false,time:sample.time,source:'head-control',reason:'Head outside calibrated range; face forward or recalibrate'};
    const mapped=projectHeadGrid({x:(p.yaw-r.yaw)/this.sx,y:(p.pitch-r.pitch)/this.sy},this.grid);
    if(!mapped)return {valid:false,time:sample.time,source:'head-control',reason:'Outside the nine-point calibration boundary. Turn back slightly; extrapolation is disabled'};
    const x=mapped.x*this.width,y=mapped.y*this.height;
    return {valid:Number.isFinite(x)&&Number.isFinite(y),x,y,time:sample.time,source:'head-control',inBounds:x>=0&&y>=0&&x<width&&y<height,reason:'Head pointer coordinates (not eye gaze)'};
  }
}
