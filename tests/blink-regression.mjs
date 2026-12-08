// Run: node tests/blink-regression.mjs. Synthetic eyelid observations only;
// this regression never starts a camera or injects samples into the website.
import assert from 'node:assert/strict';
import {BlinkDetector} from '../docs/src/interaction/blink.js';
import {RevealSession} from '../docs/src/interaction/reveal.js';
function session(){const detector=new BlinkDetector({auto:true,minClosed:30,cooldown:400}),reveal=new RevealSession(()=>.4);let time=0;return {detector,reveal,feed(ear,count,interval){for(let i=0;i<count;i++){time+=interval;if(detector.update({time,valid:true,faceDetected:true,left:ear,right:ear}))reveal.blink(time);}}};}
const s=session();s.feed(.25,25,42);for(let i=0;i<5;i++){s.feed(.05,4,42);s.feed(.25,18,42);}assert.equal(s.reveal.permanent.size,1);s.feed(.25,8,500);for(let i=0;i<6;i++){s.feed(.05,1,500);s.feed(.25,3,500);}assert.equal(s.reveal.count,11);assert.equal(s.reveal.permanent.size,7);
const slow=session();slow.feed(.25,10,500);for(let i=0;i<11;i++){slow.feed(.05,1,500);slow.feed(.25,3,500);}assert.equal(slow.reveal.permanent.size,7);
for(const failure of ['face-loss','repeat','stall']){const d=new BlinkDetector(),sample=(time,ear)=>({time,valid:true,faceDetected:true,left:ear,right:ear});d.update(sample(0,.3));d.update(sample(100,.3));d.update(sample(150,.05));if(failure==='face-loss'){d.update(null);assert.equal(d.update(sample(300,.3)),false);}if(failure==='repeat')assert.equal(d.update(sample(150,.3)),false);if(failure==='stall')assert.equal(d.update(sample(1200,.3)),false);assert.equal(d.lastEvent,-Infinity);}
console.log('PASS: continue after first permanent sheep at 2fps, start at 2fps, retain seven permanent sheep, reject face loss/duplicates/stalls.');
