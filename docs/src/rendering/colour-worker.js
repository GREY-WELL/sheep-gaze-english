import {contourField,gradeBody} from './colour-model.js?v=local-look-20261128';
let sources=[],fields=[];
onmessage=({data:m})=>{try{if(m.type==='init'){sources=m.frames;fields=m.labels.map(labels=>contourField(labels,m.width,m.height));postMessage({type:'ready'});return;}
 if(m.type==='grade'){const frames=sources.map((pair,i)=>[gradeBody(pair[0],fields[i],m.settings.white),gradeBody(pair[1],fields[i],m.settings.blue)]);postMessage({type:'grade',revision:m.revision,frames},frames.flat().map(p=>p.buffer));}
 }catch(e){postMessage({type:'error',error:e.message});}};
