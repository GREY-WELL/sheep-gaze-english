// Nine measured head poses form eight local affine patches. Shared edges
// interpolate identically, so changing patches cannot jump the pointer.
// These are calibration anchors, never the positions of animated sheep.
export const GRID_TRIANGLES=[[0,1,4],[0,4,3],[1,2,5],[1,5,4],[3,4,7],[3,7,6],[4,5,8],[4,8,7]];
const cross=(a,b)=>a.x*b.y-a.y*b.x;
const minus=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
function weights(p,[a,b,c]){const ab=minus(b,a),ac=minus(c,a),ap=minus(p,a),det=cross(ab,ac);const v=cross(ap,ac)/det,w=cross(ab,ap)/det;return [1-v-w,v,w];}
export function buildHeadGrid(points,reference,sx,sy,width,height){
  if(points.length!==9)throw Error('Region mapping requires nine head calibration points');
  const vertices=points.map(p=>({x:(p.pose.yaw-reference.yaw)/sx,y:(p.pose.pitch-reference.pitch)/sy,screenX:p.point.x/width,screenY:p.point.y/height}));
  let orientation=0;
  const triangles=GRID_TRIANGLES.map(ids=>{
    const p=ids.map(i=>vertices[i]),det=cross(minus(p[1],p[0]),minus(p[2],p[0]));
    const longest=Math.max(...[[0,1],[1,2],[2,0]].map(([a,b])=>(p[a].x-p[b].x)**2+(p[a].y-p[b].y)**2));
    if(Math.abs(det)<.02||longest/Math.abs(det)>30)throw Error(`Head calibration point ${ids.map(i=>i+1).join('、')} Poses too close or unstable. Capture all nine points again`);
    if(!orientation)orientation=Math.sign(det);else if(Math.sign(det)!==orientation)throw Error('Head boundary folds back; pose and target order disagree. Recalibrate');
    return p;
  });
  const boundary=[0,1,2,5,8,7,6,3];
  for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){
    if(j===i+1||i===0&&j===7)continue;
    const a=vertices[boundary[i]],b=vertices[boundary[(i+1)%8]],c=vertices[boundary[j]],d=vertices[boundary[(j+1)%8]];
    const intersects=cross(minus(b,a),minus(c,a))*cross(minus(b,a),minus(d,a))<0&&cross(minus(d,c),minus(a,c))*cross(minus(d,c),minus(b,c))<0;
    if(intersects)throw Error('Head boundary crosses itself; capture points in the indicated order');
  }
  return {triangles,method:'continuous piecewise-affine 3x3 head calibration; no extrapolation'};
}
export function projectHeadGrid(point,grid){
  let result=null;
  for(const triangle of grid.triangles){
    const w=weights(point,triangle);if(w.some(x=>x< -1e-7||x>1+1e-7))continue;
    const projected={x:w.reduce((s,v,i)=>s+v*triangle[i].screenX,0),y:w.reduce((s,v,i)=>s+v*triangle[i].screenY,0)};
    if(result&&Math.hypot(projected.x-result.x,projected.y-result.y)>1e-5)return null;
    result=projected;
  }
  return result;
}
