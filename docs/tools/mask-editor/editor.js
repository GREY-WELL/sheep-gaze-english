const $=id=>document.getElementById(id);const canvas=$('canvas'),ctx=canvas.getContext('2d');canvas.width=3066;canvas.height=1730;
const get=async p=>{const r=await fetch('../../'+p);if(!r.ok)throw Error(p);const data=await r.json();if(p==='data/corrections.json'){try{return JSON.parse(localStorage.getItem('sheep-en-corrections'))||data;}catch{}}return data;};
let corrections,tracking,frame=0,img,history=[],line=null,polygon=[];
const colors=['','#ff6c6c','#ffd25f','#8ce886','#52d8e8','#7c98ff','#dc85ff','#ff97d4'];
try{[corrections,tracking]=await Promise.all([get('data/corrections.json'),get('data/tracking.json')]);for(let i=0;i<13;i++)$('frame').add(new Option(`${i+1}${[8,12].includes(i)?' · Contact area needs review':''}`,i));for(let i=1;i<=7;i++)$('id').add(new Option(`Sheep ${String(i).padStart(2,'0')}`,i));await load();}catch(e){$('status').textContent='Failed to load: '+e.message;}
function points(){return corrections.frames[frame]?.centers||tracking.frames[frame].sheep.map(s=>s.center);}
async function load(){polygon=[];history=[];img=await createImageBitmap(await(await fetch(`../../assets/processed/white-${String(frame).padStart(2,'0')}.png`)).blob());draw();$('status').textContent=`No. ${frame+1} frame. Identities inferred from circular motion; check frame 9、13 frame contacts and frame 13 → 1 frame identity mapping.`;}
function draw(){canvas.style.width=3066*(+$('zoom').value)+'px';canvas.style.height=1730*(+$('zoom').value)+'px';ctx.fillStyle='#202734';ctx.fillRect(0,0,3066,1730);if(img)ctx.drawImage(img,0,0);ctx.font='32px monospace';points().forEach((p,i)=>{ctx.strokeStyle=colors[i+1];ctx.lineWidth=4;ctx.beginPath();ctx.arc(...p,19,0,7);ctx.stroke();ctx.fillStyle=colors[i+1];ctx.fillText(String(i+1),p[0]+24,p[1]);});
  for(const cut of [...(corrections.frames[frame]?.cuts||[]),...(line?[line]:[])])path(cut,'#ffb51f',false);
  for(const p of corrections.frames[frame]?.polygons||[])path(p.points,colors[p.id],true);if(polygon.length)path(polygon,colors[+$('id').value],false);
}
function path(points,color,close){if(!points.length)return;ctx.strokeStyle=color;ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);if(close)ctx.closePath();ctx.stroke();}
function pos(e){const r=canvas.getBoundingClientRect();return [Math.max(0,Math.min(3066,(e.clientX-r.left)*3066/r.width)),Math.max(0,Math.min(1730,(e.clientY-r.top)*1730/r.height))];}
function change(){history.push(JSON.stringify(corrections.frames[frame]||null));return corrections.frames[frame]??={};}
canvas.onpointerdown=e=>{const p=pos(e),mode=$('mode').value;if(mode==='center'){const centers=structuredClone(points()),f=change();centers[+$('id').value-1]=p;f.centers=centers;draw();}else if(mode==='cut'){line=[p];canvas.setPointerCapture(e.pointerId);}else{polygon.push(p);draw();}};
canvas.onpointermove=e=>{if(line){line.push(pos(e));draw();}};canvas.onpointerup=()=>{if(line){const f=change();(f.cuts??=[]).push(line);line=null;draw();}};
canvas.ondblclick=e=>{if($('mode').value==='polygon'&&polygon.length>=3){e.preventDefault();const f=change();(f.polygons??=[]).push({id:+$('id').value,points:polygon});polygon=[];draw();}};
$('frame').onchange=async()=>{frame=+$('frame').value;img?.close();await load();};$('zoom').oninput=draw;
$('undo').onclick=()=>{const h=history.pop();if(h!==undefined){const f=JSON.parse(h);if(f)corrections.frames[frame]=f;else delete corrections.frames[frame];draw();}};
$('clear').onclick=()=>{change();delete corrections.frames[frame];polygon=[];draw();};
$('save').onclick=()=>{try{localStorage.setItem('sheep-en-corrections',JSON.stringify(corrections));$('status').textContent='Corrections saved in this browser. Download the JSON backup for offline mask preprocessing; the published animation uses the original processed masks.';}catch(e){$('status').textContent='Save failed: '+e.message;}};
$('download').onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(corrections,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='corrections.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);};
