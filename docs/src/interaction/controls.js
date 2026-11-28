export const BLINK_PRESETS=[
  {name:'Low',closeRatio:.52,reopenRatio:.76,deepRatio:.40,minClosed:65,maxClosed:700,cooldown:650,openHold:100},
  {name:'Medium',closeRatio:.62,reopenRatio:.78,deepRatio:.48,minClosed:30,maxClosed:800,cooldown:400,openHold:70},
  {name:'High',closeRatio:.70,reopenRatio:.82,deepRatio:.50,minClosed:25,maxClosed:900,cooldown:300,openHold:60}
];
export function applyBlinkSensitivity(detector,level){
  const preset=BLINK_PRESETS[Math.max(0,Math.min(2,Math.round(level)))];
  Object.assign(detector.options,preset);
  // Preserve this viewer's learned opening; cancel only an unfinished blink.
  detector.phase='unknown';detector.closedAt=null;detector.openSince=null;detector.closedMinimum=null;detector.deepClosure=false;
  return preset;
}
export function spotlightVisual({baseDiameter,sizePercent=120,intensity=90,centerAlpha=.20,midAlpha=.10,midStop=.5}){
  const scale=Math.max(0,Math.min(200,intensity))/60;
  return {radius:baseDiameter*Math.max(80,Math.min(160,sizePercent))/200,centerAlpha:Math.min(.75,centerAlpha*scale),midAlpha:Math.min(.75,Math.min(centerAlpha,midAlpha)*scale),midStop};
}
