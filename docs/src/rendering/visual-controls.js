import {LOCAL_PRESET} from './local-preset.js';
import {confirmVisualReset} from './confirm-reset.js';
import {installColourControls} from './colour-controls.js';
import {VISUAL_DEFAULTS} from './visual-defaults.js';
export {VISUAL_DEFAULTS} from './visual-defaults.js';
export function installVisualControls(){
  const settings={...VISUAL_DEFAULTS},section=document.createElement('details');section.className='visual-effects';section.id='visualEffects';
  section.innerHTML='<summary>Visual Effects</summary><div class="settings"><label><input id="visualEnabled" type="checkbox" checked>Enable All Visual Effects</label><button id="visualReset">Reset Visual Effects to Default</button></div><div class="settings" id="visualSliders"></div><p id="visualStatus" class="hint">Preparing visual cache…</p><p class="hint">Warm white bodies and vivid blue with fine edges, scanlines, subtle grain and screen-edge tint. Brightness, saturation, edge width, softness and glow are independent. Spotlight and interaction remain independent.</p>';
  const fields=[['brightness','Brightness (Subject Brightness)',.7,1.5,.01],['saturation','Saturation (Subject Saturation)',0,2,.02],['edgeThickness','Edge Thickness (Edge Thickness)',0,1,.05],['edgeSoftness','Edge Softness (Edge Softness)',0,2,.05],['glowIntensity','Glow Intensity (Glow Intensity)',0,2,.05],['whiteGlow','White Sheep Glow Intensity',0,1.2,.02],['blueGlow','Blue Sheep Glow Intensity',0,1.5,.02],['radius','Glow Radius (Reference Image Pixels)',0,14,.5],['scanlines','Scanline Intensity',0,.5,.01],['noise','Noise Intensity',0,.3,.01],['chromatic','Chromatic Aberration Intensity',0,.35,.01],['bloom','Overall Bloom Intensity',0,.6,.01],['rim','Screen Edge Tint Intensity',0,.5,.01],['blackLevel','Background Black Level',0,1,.01]];
  const sliders=section.querySelector('#visualSliders');
  for(const [key,label,min,max,step]of fields){const wrap=document.createElement('label');wrap.textContent=label+' ';const input=document.createElement('input');input.type='range';input.id='visual-'+key;input.min=min;input.max=max;input.step=step;input.value=settings[key];const value=document.createElement('output');value.textContent=settings[key].toFixed(2);input.oninput=()=>{settings[key]=Math.max(min,Math.min(max,+input.value));value.textContent=settings[key].toFixed(2);};wrap.append(input,value);sliders.append(wrap);}
  document.querySelector('details').append(section);
  const legacy=document.getElementById('effects'),enabled=section.querySelector('#visualEnabled');enabled.checked=legacy.checked;enabled.onchange=()=>{legacy.checked=enabled.checked;};legacy.addEventListener('change',()=>{enabled.checked=legacy.checked;});
  section.querySelector('#visualReset').onclick=async()=>{if(!await confirmVisualReset('Restore Visual Effects Default settings? Color grading will be retained.'))return;Object.assign(settings,VISUAL_DEFAULTS);for(const [key]of fields){const input=section.querySelector('#visual-'+key);input.value=settings[key];input.nextElementSibling.textContent=settings[key].toFixed(2);}legacy.checked=enabled.checked=true;document.getElementById('glow').value=LOCAL_PRESET.display.glow;document.dispatchEvent(new Event('visual-config-change'));};
  Object.defineProperty(settings,'applyValues',{value:values=>{Object.assign(settings,values);for(const [key]of fields){const input=section.querySelector('#visual-'+key);input.value=settings[key];input.nextElementSibling.textContent=settings[key].toFixed(2);}}});
  settings.colour=installColourControls(section);
  return settings;
}
