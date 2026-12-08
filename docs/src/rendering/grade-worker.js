import {gradeReferenceFrame} from './reference-grade.js?v=blink-fix-20261208';
self.onmessage=({data})=>{
  try{const start=performance.now(),[white,blue]=gradeReferenceFrame(data.white,data.blue,data.labels,data.width,data.height);self.postMessage({id:data.id,white,blue,ms:performance.now()-start},[white.buffer,blue.buffer]);}
  catch(error){self.postMessage({id:data.id,error:error.message});}
};
