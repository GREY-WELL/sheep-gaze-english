export function composeSheepPixels(white,blue,labels,target){
  if(white.length!==blue.length||white.length!==labels.length*4)throw Error('White/blue frames and identity mask dimensions do not match');
  const targets=target instanceof Set?target:new Set(Array.isArray(target)?target:[target]);
  if([...targets].some(id=>!Number.isInteger(id)||id<0||id>7))throw Error('Invalid sheep identity');
  const output=new Uint8ClampedArray(white);
  if(targets.size)for(let p=0;p<labels.length;p++)if(labels[p]&&targets.has(labels[p])){const i=p*4;output[i]=blue[i];output[i+1]=blue[i+1];output[i+2]=blue[i+2];output[i+3]=blue[i+3];}
  return output;
}
export function splitSheepPixels(white,blue,labels,targets){
  const composed=composeSheepPixels(white,blue,labels,targets),base=new Uint8ClampedArray(white),reveal=new Uint8ClampedArray(white.length);
  for(let p=0;p<labels.length;p++)if(labels[p]&&targets.has(labels[p])){const i=p*4;base[i+3]=0;reveal.set(composed.subarray(i,i+4),i);}
  return {base,reveal};
}
