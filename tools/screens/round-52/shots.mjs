// Round 52 (colour pack C): shoot Home, Diary, End of day, Quotes and Tyres at 1920x1080 and 1440x900,
// then print the day sheet and end-of-day sheet and compare them, in print media, against another copy (default: none).
// usage: node shots.mjs <outdir> <chrome-profile-dir> [compare-base-url]
import {spawn} from 'node:child_process'; import fs from 'node:fs';
const CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT=process.argv[2]; if(!OUT||!process.argv[3]){console.error('usage: node shots.mjs <outdir> <chrome-profile-dir> [compare-base-url]');process.exit(1)}
const PORT=9339; const BASE='http://localhost:8793/index.html'; const CMP=process.argv[4];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const chrome=spawn(CHROME,['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run',`--remote-debugging-port=${PORT}`,`--user-data-dir=${process.argv[3]}`,'--window-size=1920,1080','about:blank']);
let targets; for(let i=0;i<40;i++){try{targets=await (await fetch(`http://127.0.0.1:${PORT}/json`)).json();if(targets.find(t=>t.type==='page'))break}catch{} await sleep(250)}
const ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
await new Promise(r=>ws.onopen=r);
let id=0; const pend=new Map(); const events=[]; const errs=[];
ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id)}else if(m.method){events.push(m.method);if(m.method==='Runtime.exceptionThrown')errs.push(m.params.exceptionDetails.text+' '+(m.params.exceptionDetails.exception||{}).description)}};
const send=(method,params={})=>new Promise(res=>{const i=++id;pend.set(i,m=>res(m.result||m.error));ws.send(JSON.stringify({id:i,method,params}))});
await send('Page.enable');await send('Runtime.enable');
const ev=async(js)=>{const r=await send('Runtime.evaluate',{expression:js,awaitPromise:true,returnByValue:true});return r.result?r.result.value:r};
let k=0;
const open=async(hash,w,h,base=BASE)=>{await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:'about:blank'}); await sleep(200); events.length=0;
 await send('Page.navigate',{url:`${base}?nocache=${Date.now()}${k++}${hash}`});
 for(let i=0;i<40&&!events.includes('Page.loadEventFired');i++)await sleep(100); await sleep(1200)};
const shot=async(file)=>{const r=await send('Page.captureScreenshot',{format:'png'}); fs.writeFileSync(`${OUT}/${file}`,Buffer.from(r.data,'base64'))};
const check=`JSON.stringify({undef:/undefined|NaN|\\[object/.test(document.getElementById('main').innerText),overflowX:document.documentElement.scrollWidth>innerWidth,root:getComputedStyle(document.documentElement).getPropertyValue('--brand').trim()})`;
// clean start: no saved end-of-day state from earlier runs
await open('#/home',1920,1080); await ev(`Object.keys(localStorage).filter(k=>k.startsWith('ws.eod.')).forEach(k=>localStorage.removeItem(k));1`);
for(const [name,hash] of [['home','#/home'],['diary','#/diary'],['endofday','#/endofday'],['quotes','#/quotes'],['tyres','#/tyres']]){
  for(const [w,h] of [[1920,1080],[1440,900]]){ const n0=errs.length; await open(hash,w,h); await shot(`${name}-${w}.png`); console.log(name,w,await ev(check),'exceptions',errs.length-n0); }
}
// Notes for Jenson box: the only blue on Home
await open('#/home',1920,1080);
console.log('notes box',await ev(`JSON.stringify((()=>{const b=document.querySelector('.hvnotes');if(!b)return null;const h=b.querySelector('h2');return {h2:getComputedStyle(h).color,svg:getComputedStyle(h.querySelector('svg')||h).stroke,sc:getComputedStyle(b).getPropertyValue('--sc').trim()}})())`));
// print sheets: PDF once each, and a print-media page image compared with the other copy
const sheets=[['diaryday','#/doc/diaryday/2026-11-11'],['endofday','#/doc/endofday/2026-11-11']];
const printImg=async(hash,base)=>{await open(hash,1300,1200,base); await send('Emulation.setEmulatedMedia',{media:'print'}); await sleep(400);
  const H=await ev(`Math.ceil(document.documentElement.scrollHeight)`); await send('Emulation.setDeviceMetricsOverride',{width:1300,height:H,deviceScaleFactor:1,mobile:false}); await sleep(400);
  const r=await send('Page.captureScreenshot',{format:'png'}); await send('Emulation.setEmulatedMedia',{media:''}); return Buffer.from(r.data,'base64')};
for(const [name,hash] of sheets){
  await open(hash,1300,1200);
  const pdf=await send('Page.printToPDF',{paperWidth:8.27,paperHeight:11.69,preferCSSPageSize:true,printBackground:true});
  const buf=Buffer.from(pdf.data,'base64'); fs.writeFileSync(`${OUT}/${name}-sheet.pdf`,buf);
  console.log(name,'pdf pages',(buf.toString('latin1').match(/\/Type\s*\/Page[^s]/g)||[]).length);
  if(CMP){ const a=await printImg(hash,BASE), b=await printImg(hash,CMP); console.log(name,'print image identical to compare copy:',a.equals(b),a.length,b.length); }
}
console.log('JS exceptions:',errs.length,errs.slice(0,5)); ws.close(); chrome.kill();
