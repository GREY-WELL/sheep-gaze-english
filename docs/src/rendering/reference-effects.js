import {tintGlowPixels} from './colour-model.js?v=local-look-20261128';
const surface=(w,h)=>{const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;return {canvas,ctx:canvas.getContext('2d')};};
export function referenceBackground(hex,blackLevel){
  if(!/^#[0-9a-f]{6}$/i.test(hex))return hex;
  const gain=1-blackLevel;return '#'+[1,3,5].map(i=>Math.round(parseInt(hex.slice(i,i+2),16)*gain).toString(16).padStart(2,'0')).join('');
}
export class ReferenceEffects{
  constructor(width,height){
    this.width=width;this.height=height;this.key='';
    for(const name of ['whiteSoft','blueSoft','whiteBloom','blueBloom','redEdge','cyanEdge','whiteBody','blueBody'])this[name]=surface(width,height);
    this.scan=surface(3,3);const p=this.scan.ctx.createImageData(3,3);
    for(let x=0;x<3;x++){p.data.set([150,12,30,220],x*4);p.data.set([[255,128,162,100],[166,236,213,55],[137,155,255,65]][x],(3+x)*4);p.data.set([0,0,0,35],(6+x)*4);}this.scan.ctx.putImageData(p,0,0);
    this.grain=[];let seed=0x3a5e70;
    for(let frame=0;frame<8;frame++){const tile=surface(128,128),pixels=tile.ctx.createImageData(128,128);for(let i=0;i<pixels.data.length;i+=4){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;const value=128+((seed>>>0)%91)-45;pixels.data.set([value,value,value,255],i);}tile.ctx.putImageData(pixels,0,0);this.grain.push(tile.canvas);}
    this.rim=surface(256,144);const c=this.rim.ctx;
    for(const [x0,y0,x1,y1,x,y,w,h]of [[0,0,22,0,0,0,22,144],[256,0,234,0,234,0,22,144],[0,0,0,16,0,0,256,16],[0,144,0,128,0,128,256,16]]){const gradient=c.createLinearGradient(x0,y0,x1,y1);gradient.addColorStop(0,'rgba(90,54,80,1)');gradient.addColorStop(1,'rgba(90,54,80,0)');c.fillStyle=gradient;c.fillRect(x,y,w,h);}
    this.patterns=null;
  }
  prepare(white,blue,key,radius,softness=0,thickness=.35,brightness=1.12,saturation=1.22,colours=null){
    const stamp=key+':'+radius;
    const blur=(target,source,r)=>{const c=target.ctx;c.clearRect(0,0,this.width,this.height);c.save();c.filter=`blur(${r}px)`;c.drawImage(source,0,0);c.restore();};
    if(stamp!==this.key){const r=radius*this.width/960;blur(this.whiteSoft,white,r);blur(this.blueSoft,blue,r*1.1);blur(this.whiteBloom,white,r*2.2);blur(this.blueBloom,blue,r*2.2);
      for(const [target,color]of [[this.redEdge,'#ff668c'],[this.cyanEdge,'#56d7e8']]){const c=target.ctx;c.clearRect(0,0,this.width,this.height);c.save();c.drawImage(white,0,0);c.drawImage(blue,0,0);c.globalCompositeOperation='source-in';c.fillStyle=color;c.fillRect(0,0,this.width,this.height);c.restore();}this.key=stamp;}
    const bodyStamp=[colours?.key??key,softness,thickness,brightness,saturation].join(':');
    if(bodyStamp!==this.bodyKey){{
      for(const [target,source,scale,detail]of [[this.whiteBody,colours?.white??white,1,.45],[this.blueBody,colours?.blue??blue,1.15,.35]]){
        const c0=target.ctx;c0.clearRect(0,0,this.width,this.height);c0.save();c0.filter=`blur(${softness*this.width/960*scale}px) brightness(${brightness}) saturate(${saturation})`;c0.drawImage(source,0,0);c0.restore();
        // Keep the feathered silhouette alpha, restore sharp interior detail.
        // Flat body interiors retain their colour; thin ink/outline softens.
        const c=target.ctx;c.save();c.globalCompositeOperation='source-atop';c.globalAlpha=thickness*detail;c.filter=`brightness(${brightness}) saturate(${saturation})`;c.drawImage(source,0,0);c.filter='none';
        // Thin dark ink by subpixel RGB dilation, independently of softness.
        // Original alpha clips the result, so silhouettes/labels never expand.
        if(thickness<1){c.globalCompositeOperation='lighten';c.globalAlpha=.65*(1-thickness);c.filter=`brightness(${brightness}) saturate(${saturation})`;const d=(1-thickness)*this.width/960;for(const [x,y] of [[-d,0],[d,0],[0,-d],[0,d]])c.drawImage(source,x,y);c.filter='none';}
        c.globalCompositeOperation='destination-in';c.globalAlpha=1;c.drawImage(source,0,0);c.restore();
      }
    }this.bodyKey=bodyStamp;}
    this.prepareGlowColours(colours,stamp);
  }
  prepareGlowColours(colours,stamp){
    this.colourGlowActive=!!colours;if(!colours)return;
    const key=stamp+':'+colours.revision;if(key===this.colourGlowKey)return;
    this.colourGlow??={};for(const name of ['whiteSoft','whiteBloom','blueSoft','blueBloom']){const source=this[name],layer=colours.settings[name.startsWith('white')?'white':'blue'].outer;const target=this.colourGlow[name]??=surface(this.width,this.height);const pixels=source.ctx.getImageData(0,0,this.width,this.height);pixels.data.set(tintGlowPixels(pixels.data,layer));target.ctx.putImageData(pixels,0,0);}
    this.colourGlowKey=key;
  }
  drawGlow(ctx,fit,settings,gain,whiteCount,blueCount){
    const draw=(surface,alpha,offset=0)=>{for(let remaining=Math.min(2,alpha);remaining>0;remaining-=1){ctx.globalAlpha=Math.min(1,remaining);ctx.drawImage((this.colourGlowActive&&this.colourGlow?.[Object.keys(this.colourGlow).find(k=>this[k]===surface)]||surface).canvas,fit.x+offset,fit.y,fit.w,fit.h);}};
    gain*=settings.glowIntensity??1;
    ctx.save();ctx.globalCompositeOperation='screen';
    if(settings.radius>0){if(whiteCount){draw(this.whiteBloom,settings.bloom*gain);draw(this.whiteSoft,settings.whiteGlow*gain);}if(blueCount){draw(this.blueBloom,settings.bloom*gain*1.15);draw(this.blueSoft,settings.blueGlow*gain);}}
    if(settings.chromatic>0){const offset=.65*Math.max(.5,Math.min(2,fit.w/960));draw(this.redEdge,settings.chromatic,-offset);draw(this.cyanEdge,settings.chromatic,offset);}
    ctx.restore();
  }
  drawBodies(ctx,white,blue,fit,settings,whiteCount,blueCount){
    const soft=(settings.edgeThickness??1)!==1||settings.edgeSoftness>0||(settings.brightness??1)!==1||(settings.saturation??1)!==1;
    if(whiteCount)ctx.drawImage(soft?this.whiteBody.canvas:white,fit.x,fit.y,fit.w,fit.h);
    if(blueCount)ctx.drawImage(soft?this.blueBody.canvas:blue,fit.x,fit.y,fit.w,fit.h);
  }
  drawScreen(ctx,width,height,fit,settings,time){
    if(!this.patterns)this.patterns={scan:ctx.createPattern(this.scan.canvas,'repeat'),grain:this.grain.map(tile=>ctx.createPattern(tile,'repeat'))};
    const scale=Math.max(.55,Math.min(2,fit.w/960));
    if(settings.scanlines>0){ctx.save();ctx.scale(scale,scale);ctx.globalCompositeOperation='multiply';ctx.globalAlpha=settings.scanlines;ctx.fillStyle=this.patterns.scan;ctx.fillRect(0,0,width/scale,height/scale);ctx.restore();}
    if(settings.rim>0){ctx.save();ctx.globalAlpha=settings.rim;ctx.globalCompositeOperation='screen';ctx.drawImage(this.rim.canvas,0,0,width,height);ctx.restore();}
    if(settings.noise>0){ctx.save();ctx.scale(scale,scale);ctx.globalAlpha=settings.noise;ctx.globalCompositeOperation='soft-light';ctx.fillStyle=this.patterns.grain[Math.floor(time/90)%8];ctx.fillRect(0,0,width/scale,height/scale);ctx.restore();}
  }
}
