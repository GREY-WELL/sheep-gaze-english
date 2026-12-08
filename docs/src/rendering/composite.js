export function composeSheepPixels(white,blue,labels,target){
  if(white.length!==blue.length||white.length!==labels.length*4)throw Error('White/blue frames and identity mask dimensions do not match');
  const targets=target instanceof Set?target:new Set(Array.isArray(target)?target:[target]);
  if([...targets].some(id=>!Number.isInteger(id)||id<0||id>7))throw Error('Invalid sheep identity');
  const output=new Uint8ClampedArray(white);
  if(targets.size)for(let p=0;p<labels.length;p++)if(labels[p]&&targets.has(labels[p])){const i=p*4;output[i]=blue[i];output[i+1]=blue[i+1];output[i+2]=blue[i+2];output[i+3]=blue[i+3];}
  return output;
}
export function splitSheepPixels(white,blue,labels,targets){
  if(white.length!==blue.length||white.length!==labels.length*4)throw Error('White/blue frames and identity mask dimensions do not match');
  const selected=new Uint8Array(8);
  for(const id of targets){if(!Number.isInteger(id)||id<0||id>7)throw Error('Invalid sheep identity');selected[id]=1;}
  const base=new Uint8ClampedArray(white),reveal=new Uint8ClampedArray(white.length);
  // One mask pass, without an extra full-frame copy or a temporary subarray
  // for every selected pixel. Permanent blue sheep no longer sustain that GC
  // pressure on the same thread that processes camera observations.
  for(let p=0;p<labels.length;p++)if(labels[p]&&selected[labels[p]]){const i=p*4;base[i+3]=0;reveal[i]=blue[i];reveal[i+1]=blue[i+1];reveal[i+2]=blue[i+2];reveal[i+3]=blue[i+3];}
  return {base,reveal};
}
