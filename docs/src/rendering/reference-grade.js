// Colour treatment measured against the supplied reference; source pixels and
// label identities are never overwritten. No reference movie timing is used.
export function gradeReferenceFrame(white,blue,labels,width,height){
  if(labels.length!==width*height||white.length!==labels.length*4||blue.length!==white.length)throw Error('Visual processing dimension mismatch');
  const depth=new Uint8Array(labels.length),w=new Uint8ClampedArray(white),b=new Uint8ClampedArray(blue);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const p=y*width+x,id=labels[p];if(!id)continue;
    depth[p]=Math.min(32,x&&labels[p-1]===id?depth[p-1]+1:1,y&&labels[p-width]===id?depth[p-width]+1:1);
  }
  for(let y=height-1;y>=0;y--)for(let x=width-1;x>=0;x--){
    const p=y*width+x,id=labels[p];if(!id)continue;
    depth[p]=Math.min(depth[p],x<width-1&&labels[p+1]===id?depth[p+1]+1:1,y<height-1&&labels[p+width]===id?depth[p+width]+1:1);
  }
  const warm=[255,243,228],edge=[72,105,250],core=[156,192,255];
  for(let p=0;p<labels.length;p++){
    const i=p*4;
    if(white[i+3]){const light=(white[i]+white[i+1]+white[i+2])/765;for(let c=0;c<3;c++)w[i+c]=Math.round(warm[c]*light);}
    if(blue[i+3]){const light=Math.max(blue[i],blue[i+1],blue[i+2])/255,t=Math.pow(Math.min(1,Math.max(0,depth[p]-1)/5),.8);for(let c=0;c<3;c++)b[i+c]=Math.round((edge[c]+(core[c]-edge[c])*t)*light);}
  }
  return [w,b];
}
