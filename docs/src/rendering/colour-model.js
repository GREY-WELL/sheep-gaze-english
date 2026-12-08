import {LOCAL_PRESET} from './local-preset.js?v=blink-fix-20261208';
export const LAYERS=['core','mid','edge','inner','outer'];
export const PARAMETERS={hue:[-180,180,1,0],saturation:[0,2,.01,1],brightness:[0,2,.01,1],contrast:[0,2,.01,1],exposure:[-3,3,.05,0],highlights:[-1,1,.01,0],shadows:[-1,1,.01,0],temperature:[-1,1,.01,0],tint:[-1,1,.01,0]};
const clone=x=>JSON.parse(JSON.stringify(x));
export function colourDefaults(){return clone(LOCAL_PRESET.colour);}
export function validatePreset(raw){if(raw?.version!==1)throw Error('Unsupported preset version');const out=colourDefaults();out.enabled=raw.enabled!==false;for(const kind of ['white','blue']){const k=raw[kind];if(!k)throw Error('Missing '+kind);for(const key of ['coreShare','midShare','edgeShare','edgePosition','midPosition','softness']){const v=k[key],max=key.endsWith('Share')?100:1;if(!Number.isFinite(v)||v<0||v>max)throw Error('Invalid region parameters '+key);out[kind][key]=v;}if(k.coreShare+k.midShare+k.edgeShare<=0||k.edgePosition>=k.midPosition)throw Error('Invalid region ratio or position');for(const layer of LAYERS){const l=k[layer];if(!l||!/^#[0-9a-f]{6}$/i.test(l.colour))throw Error('Invalid color '+layer);out[kind][layer].colour=l.colour;for(const [p,[min,max]]of Object.entries(PARAMETERS)){if(!Number.isFinite(l[p])||l[p]<min||l[p]>max)throw Error('Invalid color grading parameters '+p);out[kind][layer][p]=l[p];}}}return out;}
export const copyPreset=clone;
const clamp=v=>Math.max(0,Math.min(1,v));
export function colourLUT(layer){const rgb=[1,3,5].map(i=>parseInt(layer.colour.slice(i,i+2),16)/255),out=new Uint8ClampedArray(768),a=layer.hue*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a);
 // Hue rotates chroma around the neutral RGB axis; all stages are explicit.
 const avg=(rgb[0]+rgb[1]+rgb[2])/3,rot=rgb.map((v,i)=>avg+(v-avg)*cos+(rgb[(i+1)%3]-rgb[(i+2)%3])*sin/Math.sqrt(3)),lum=rot[0]*.2126+rot[1]*.7152+rot[2]*.0722;
 for(let n=0;n<256;n++){const light=n/255;for(let c=0;c<3;c++){let v=(lum+(rot[c]-lum)*layer.saturation)*light;v*=layer.brightness*2**layer.exposure;v=(v-.5)*layer.contrast+.5;v+=layer.shadows*(1-light)**2*.35+layer.highlights*light**2*.35;v+=layer.temperature*([.12,0,-.12][c])+layer.tint*([.06,-.10,.06][c]);out[n*3+c]=clamp(v)*255;}}return out;}
// Two-pass 8-neighbour chamfer field, clipped at identity seams. Run lengths
// estimate local thickness, so ear/leg centres can reach the core colour too.
export function contourField(labels,width,height){const n=labels.length,d=new Float32Array(n),radius=new Float32Array(n);const at=(p,id)=>p>=0&&p<n&&labels[p]===id?d[p]:0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const p=y*width+x,id=labels[p];if(id)d[p]=Math.min(x?at(p-1,id)+1:1,y?at(p-width,id)+1:1,x&&y?at(p-width-1,id)+Math.SQRT2:1,x<width-1&&y?at(p-width+1,id)+Math.SQRT2:1);}
 for(let y=height-1;y>=0;y--)for(let x=width-1;x>=0;x--){const p=y*width+x,id=labels[p];if(id)d[p]=Math.min(d[p],x<width-1?at(p+1,id)+1:1,y<height-1?at(p+width,id)+1:1,x<width-1&&y<height-1?at(p+width+1,id)+Math.SQRT2:1,x&&y<height-1?at(p+width-1,id)+Math.SQRT2:1);}
 for(let y=0;y<height;y++)for(let x=0;x<width;){const start=x,id=labels[y*width+x];while(x<width&&labels[y*width+x]===id)x++;if(id)for(let k=start;k<x;k++)radius[y*width+k]=(x-start)/2;}
 for(let x=0;x<width;x++)for(let y=0;y<height;){const start=y,id=labels[y*width+x];while(y<height&&labels[y*width+x]===id)y++;if(id)for(let k=start;k<y;k++){const p=k*width+x;radius[p]=Math.min(radius[p],(y-start)/2);}}
 const field=new Uint8Array(n);for(let p=0;p<n;p++)if(labels[p])field[p]=Math.round(255*clamp((d[p]-.5)/Math.max(.5,radius[p]-.5)));return field;}
const smooth=(a,b,x)=>{const t=clamp((x-a)/Math.max(.001,b-a));return t*t*(3-2*t);};
export function gradeBody(source,field,settings){const out=new Uint8ClampedArray(source),lut=Object.fromEntries(LAYERS.map(k=>[k,colourLUT(settings[k])])),s=Math.max(.005,settings.softness/2);
 for(let p=0;p<field.length;p++){const i=p*4;if(!source[i+3])continue;const d=field[p]/255,mid=smooth(settings.edgePosition-s,settings.edgePosition+s,d),core=smooth(settings.midPosition-s,settings.midPosition+s,d),light=Math.max(source[i],source[i+1],source[i+2]),j=light*3,inner=(1-smooth(0, .28,d))*.24;
 for(let c=0;c<3;c++){const v=(lut.edge[j+c]*(1-mid)+lut.mid[j+c]*mid)*(1-core)+lut.core[j+c]*core;out[i+c]=v*(1-inner)+lut.inner[j+c]*inner;}}return out;}
export function tintGlowPixels(pixels,layer,inPlace=false){const out=inPlace?pixels:new Uint8ClampedArray(pixels),lut=colourLUT(layer);for(let i=0;i<out.length;i+=4)if(out[i+3]){const j=Math.max(pixels[i],pixels[i+1],pixels[i+2])*3;out[i]=lut[j];out[i+1]=lut[j+1];out[i+2]=lut[j+2];}return out;}
