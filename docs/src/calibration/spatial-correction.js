const median=a=>{const s=[...a].sort((a,b)=>a-b);return s[Math.floor(s.length/2)];};
function solve3(matrix,vector){const a=matrix.map((row,i)=>[...row,vector[i]]);for(let j=0;j<3;j++){let pivot=j;for(let i=j+1;i<3;i++)if(Math.abs(a[i][j])>Math.abs(a[pivot][j]))pivot=i;[a[j],a[pivot]]=[a[pivot],a[j]];if(Math.abs(a[j][j])<1e-7)throw Error('Insufficient gaze point distribution for reliable position correction');const scale=a[j][j];for(let k=j;k<4;k++)a[j][k]/=scale;for(let i=0;i<3;i++)if(i!==j){const scale=a[i][j];for(let k=j;k<4;k++)a[i][k]-=scale*a[j][k];}}return a.map(row=>row[3]);}
export function fitSpatialCorrection(points,width,height){
  if(points.length!==9||points.some(p=>p.samples.length<18))throw Error('Position refinement requires nine points of real predictions');
  const pairs=points.map(p=>({x:median(p.samples.map(s=>s.x))/width,y:median(p.samples.map(s=>s.y))/height,tx:p.point.x/width,ty:p.point.y/height}));
  const xs=pairs.map(p=>p.x),ys=pairs.map(p=>p.y);
  if(Math.max(...xs)-Math.min(...xs)<.2||Math.max(...ys)-Math.min(...ys)<.2)throw Error('WebGazer Prediction range too small to distinguish screen directions. Repeat click calibration');
  const rows=pairs.map(p=>[p.x,p.y,1]);const matrix=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>rows.reduce((s,r)=>s+r[i]*r[j],0)+(i===j&&i<2?1e-5:0)));
  const cx=solve3(matrix,rows[0].map((_,i)=>pairs.reduce((s,p,j)=>s+rows[j][i]*p.tx,0)));
  const cy=solve3(matrix,rows[0].map((_,i)=>pairs.reduce((s,p,j)=>s+rows[j][i]*p.ty,0)));
  const determinant=cx[0]*cy[1]-cx[1]*cy[0];
  if(determinant<=.05||Math.hypot(cx[0],cx[1])>3||Math.hypot(cy[0],cy[1])>3)throw Error('Unstable position correction. Please recalibrate');
  return {cx,cy,width,height,method:'affine fit to nine medians of real WebGazer predictions; held-out validation remains separate'};
}
export function correctPrediction(sample,transform,width,height){
  if(!sample?.valid)return sample;
  let {x,y}=sample;
  if(transform){const u=x/transform.width,v=y/transform.height;const {cx,cy}=transform;x=(cx[0]*u+cx[1]*v+cx[2])*transform.width;y=(cy[0]*u+cy[1]*v+cy[2])*transform.height;}
  return {...sample,x,y,inBounds:x>=0&&y>=0&&x<width&&y<height};
}
