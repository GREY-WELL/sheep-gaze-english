export function installInteractionPanel(control){
  const box=document.createElement('section');box.className='exhibition-settings';
  box.innerHTML=`<div class="settings">
    <label>Tracking Mode <select id="trackingMode"><option value="eyes">Eye Tracking</option><option value="head">Head Tracking</option></select></label>
    <label>Interaction Mode <select id="interactionMode"><option value="spotlight">Spotlight + Blink</option><option value="original">Original Gaze Selection</option></select></label>
    <button id="resetInteraction">Reset Interaction</button>
    <label>Spotlight Intensity <input id="spotIntensity" type="range" min="0" max="200" step="1" value="90"><output id="spotIntensityValue">90%</output></label>
    <label>Spotlight Size <input id="spotSizeScale" type="range" min="80" max="160" step="1" value="120"><output id="spotSizeValue">120%</output></label>
    <label>Base Diameter (multiples of sheep body length)<input id="spotSize" type="number" min="0.5" max="5" step="0.1" value="1.5"></label>
    <label>Legacy Outside Brightness % <input id="spotBrightness" type="number" min="85" max="100" value="90" disabled title="Soft light no longer darkens the exterior; legacy configuration retained"></label>
    <label>60%Intensity: Center Opacity <input id="spotCenterAlpha" type="number" min="0" max="0.4" step="0.01" value="0.20"></label>
    <label>60%Intensity: Midpoint Opacity <input id="spotMidAlpha" type="number" min="0" max="0.3" step="0.01" value="0.10"></label>
    <label>Soft Light Midpoint <input id="spotMidStop" type="number" min="0.15" max="0.85" step="0.05" value="0.5"></label>
    <label>Spotlight Smoothing ms <input id="spotSmooth" type="number" min="0" max="100" value="35"></label>
    <label><input id="spotGuideToggle" type="checkbox" checked>Spotlight Position Guide (debug only)</label>
    <label><input id="autoBlink" type="checkbox" checked>Learn Open-Eye Threshold Automatically</label>
    <label>Blink Sensitivity <input id="blinkSensitivity" type="range" min="0" max="2" step="1" value="1"><output id="blinkSensitivityValue">Medium</output></label>
    <label>Blink Threshold (EAR)<input id="blinkThreshold" type="number" min="0.05" max="0.4" step="0.01" value="0.18"></label>
    <label>Min Closed ms <input id="blinkMin" type="number" min="15" max="300" value="30"></label>
    <label>Max Closed ms <input id="blinkMax" type="number" min="350" max="2000" value="800"></label>
    <label>Blink Cooldown ms <input id="blinkCooldown" type="number" min="200" max="3000" value="400"></label>
    <label>Blue Reveal Duration 1–4 (seconds)<input id="revealDurations" type="text" value="0.5,1,2,3" aria-label="Blue Reveal Duration"></label>
    </div><p id="exhibitionStats" role="status"></p><p id="eyeMetrics" role="status"></p><p id="blinkReason" role="status"></p><p class="hint">Default Medium / Intensity90% (Saved values take priority) / Size120%. After starting the camera, calibrate or select Skip Calibration to start. Sheep remain white and blinks are not counted during calibration. After starting, keep eyes naturally open for about a second, then blink. Soft light is behind the sheep and does not change their colors. Blink detection uses real eyesEAR, independent of gaze position. Low frame rates or obscured eyelids may miss blinks. Switching tracking modes releases the camera.</p>`;
  document.querySelector('details').append(box);document.getElementById('trackingMode').value=control==='head'?'head':'eyes';
  const skip=document.createElement('button');skip.id='skipCalibration';skip.textContent='Skip Calibration';skip.disabled=true;document.getElementById('calibrate').after(skip);
  const guide=document.createElement('div');guide.id='spotGuide';guide.className='spot-guide';guide.hidden=true;guide.innerHTML='<span>SPOTLIGHT · Debug Assistance</span>';document.body.append(guide);
  document.getElementById('gazeToggle').textContent='Hide Spotlight';
  document.getElementById('hide').textContent='Hide Debug Panel';document.getElementById('show').textContent='Show Debug Panel';
}
