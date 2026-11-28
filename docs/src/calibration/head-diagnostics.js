// Diagnose held-out measurements only; never retrain on validation points.
export function headDiagnostics(result){
  if(!result)return '';
  const t=result.threshold_px,points=result.points||[],notes=[];
  if(result.latency_p90_ms>result.latency_limit_ms)notes.push(`Processing latency exceeded (${result.latency_p90_ms.toFixed(0)} / ${result.latency_limit_ms}ms): Check Chrome hardware acceleration; close other camera pages and demanding applications`);
  if(result.median_px>t)notes.push(`Overall position error exceeded (${result.median_px.toFixed(0)} / ${t.toFixed(0)}px)`);
  if(result.p90_px>t*1.6)notes.push(`Large error exceeded (P90 ${result.p90_px.toFixed(0)} / ${(t*1.6).toFixed(0)}px)`);
  if(result.worst_point_median_px>t*1.4)notes.push(`Local position error exceeded (${result.worst_point_median_px.toFixed(0)} / ${(t*1.4).toFixed(0)}px)`);
  const noisy=points.map((p,i)=>({p,i})).filter(({p})=>p.jitter_px>t*.5);
  if(noisy.length)notes.push(`Point ${noisy.map(({i})=>i+1).join('、')} Unstable samples: improve front lighting, sit still and face the target`);
  const edge=points.filter((_,i)=>i!==4).map(p=>p.median_error_px).filter(Number.isFinite),center=points[4]?.median_error_px;
  if(edge.length===8&&Number.isFinite(center)&&edge.reduce((a,b)=>a+b,0)/8>Math.max(center*1.5,t))notes.push('Edge error exceeds center error. Capture all nine points again, turning toward edge targets and keeping the same posture and distance');
  return notes.length?notes.join('. ')+'. ':result.passed?'Validation metrics meet the current threshold; confirm with practical use.':'Check the point offset records.';
}
