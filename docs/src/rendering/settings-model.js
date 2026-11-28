import {AUDIO_DEFAULTS,validateAudioSettings} from '../audio/audio-config.js';
import {VISUAL_DEFAULTS} from './visual-defaults.js';
import {colourDefaults,validatePreset,LAYERS,PARAMETERS} from './colour-model.js';
export const SETTINGS_KEY='pasture-visual-settings-v1',MIGRATION_KEY='pasture-visual-migration-v1';
export const SPOT_DEFAULTS={size:1.5,sizePercent:120,intensity:90,outside:.9,smoothing:35,centerAlpha:.20,midAlpha:.10,midStop:.5};
export const VISUAL_RANGES={brightness:[.7,1.5],saturation:[0,2],edgeThickness:[0,1],edgeSoftness:[0,2],glowIntensity:[0,2],whiteGlow:[0,1.2],blueGlow:[0,1.5],radius:[0,14],scanlines:[0,.5],noise:[0,.3],chromatic:[0,.35],bloom:[0,.6],rim:[0,.5],blackLevel:[0,1]};
export const SPOT_RANGES={size:[.5,5],sizePercent:[80,160],intensity:[0,200],outside:[.85,1],smoothing:[0,100],centerAlpha:[0,.4],midAlpha:[0,.3],midStop:[.15,.85]};
export const SPOT_IDS={spotSize:['size',1],spotSizeScale:['sizePercent',1],spotIntensity:['intensity',1],spotBrightness:['outside',.01],spotSmooth:['smoothing',1],spotCenterAlpha:['centerAlpha',1],spotMidAlpha:['midAlpha',1],spotMidStop:['midStop',1]};
export function defaultSettings(){return {schema:'pasture-visual-settings',version:1,autoSave:true,audio:{...AUDIO_DEFAULTS},colour:colourDefaults(),visual:{...VISUAL_DEFAULTS},spotlight:{...SPOT_DEFAULTS},display:{effects:true,glow:.25,background:'#10121b',zoomSheep:true,showSpotlight:true,spotGuide:true}};}
function range(v,min,max,name){if(!Number.isFinite(v)||v<min||v>max)throw Error('Parameter out of range: '+name);return v;}
export function validateSettings(raw){if(raw?.schema!=='pasture-visual-settings'||raw.version!==1)throw Error('Invalid or incomplete visual configuration');const out=defaultSettings();if(typeof raw.autoSave!=='boolean')throw Error('Auto Save Invalid format');out.autoSave=raw.autoSave;out.audio=raw.audio===undefined?{...AUDIO_DEFAULTS}:validateAudioSettings(raw.audio);out.colour=validatePreset(raw.colour);for(const [section,ranges]of [['visual',VISUAL_RANGES],['spotlight',SPOT_RANGES]]){if(!raw[section])throw Error('Missing '+section);for(const [key,[min,max]]of Object.entries(ranges))out[section][key]=range(raw[section][key],min,max,key);}if(out.spotlight.midAlpha>out.spotlight.centerAlpha)throw Error('Spotlight midpoint brightness cannot exceed center brightness');const d=raw.display;if(!d||!/^#[0-9a-f]{6}$/i.test(d.background))throw Error('Invalid background color');for(const key of ['effects','zoomSheep','showSpotlight','spotGuide']){if(typeof d[key]!=='boolean')throw Error('Invalid toggle: '+key);out.display[key]=d[key];}out.display.glow=range(d.glow,0,.8,'glow');out.display.background=d.background;return out;}
export function migrateControls(snapshot){if(!Array.isArray(snapshot?.controls))throw Error('Invalid legacy backup format');const out=defaultSettings();let colourCount=0;for(const e of snapshot.controls){const id=e.id||'',v=+e.value;if(id.startsWith('visual-')){const k=id.slice(7);if(k in VISUAL_RANGES)out.visual[k]=v;}
 if(SPOT_IDS[id]){const [key,scale]=SPOT_IDS[id];out.spotlight[key]=v*scale;}
 if(id==='colourAfter')out.colour.enabled=!!e.checked;
 let match=id.match(/^colour-(white|blue)-(core|mid|edge|inner|outer)-(\w+)$/);if(match){const [,kind,layer,param]=match;if(LAYERS.includes(layer)&&param in PARAMETERS){out.colour[kind][layer][param]=v;colourCount++;}}
 match=id.match(/^colour-(white|blue)-(coreShare|midShare|edgeShare|edgePosition|midPosition|softness)$/);if(match)out.colour[match[1]][match[2]]=v;
 const label=e.label||'';for(const kind of ['white','blue'])for(const [layer,name]of [['core','Core'],['mid','Mid'],['edge','Edge'],['inner','Inner Glow'],['outer','Outer Glow']])if(label===kind+' '+name+' Colour Picker'){out.colour[kind][layer].colour=e.value;colourCount++;}
 if(id==='effects')out.display.effects=!!e.checked;if(id==='glow')out.display.glow=v;if(id==='background')out.display.background=e.value;if(id==='zoomSheep')out.display.zoomSheep=!!e.checked;if(id==='spotGuideToggle')out.display.spotGuide=!!e.checked;
 }if(colourCount<100)throw Error('Legacy page does not contain the complete ten-layer grading controls; back up from the actual grading page');return validateSettings(out);}
export class SettingsStore{
 constructor(storage){this.storage=storage;}
 load(){const migration=this.storage.getItem(MIGRATION_KEY);if(migration){const settings=migrateControls(JSON.parse(migration));this.save(settings);this.storage.removeItem(MIGRATION_KEY);return {settings,migrated:true};}const raw=this.storage.getItem(SETTINGS_KEY);return raw?{settings:validateSettings(JSON.parse(raw)),migrated:false}:null;}
 save(value){const safe=validateSettings(value);this.storage.setItem(SETTINGS_KEY,JSON.stringify(safe));return safe;}
}
