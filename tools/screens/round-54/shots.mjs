// Round 54 (Quotes back to the house scale): shoot Quotes at 1920x1080 and 1440x900, again with a reg typed in the search,
// then run quick checks on search, plate click, quote routes, the nav Sent badge and the End of day Send quote button. Also counts Sent cards in view and History row heights.
// usage: node shots.mjs <outdir> <chrome-profile-dir>   (serve mock/ on :8793 first)
import {spawn} from 'node:child_process'; import fs from 'node:fs';
const CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT=process.argv[2]; if(!OUT||!process.argv[3]){console.error('usage: node shots.mjs <outdir> <chrome-profile-dir>');process.exit(1)}
const PORT=9339; const BASE='http://localhost:8793/index.html';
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
const open=async(hash,w,h)=>{await send('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:'about:blank'}); await sleep(200); events.length=0;
 await send('Page.navigate',{url:`${BASE}?nocache=${Date.now()}${k++}${hash}`});
 for(let i=0;i<40&&!events.includes('Page.loadEventFired');i++)await sleep(100); await sleep(1200)};
const shot=async(file)=>{const r=await send('Page.captureScreenshot',{format:'png'}); fs.writeFileSync(`${OUT}/${file}`,Buffer.from(r.data,'base64'))};
const check=`JSON.stringify({undef:/undefined|NaN|\\[object/.test(document.getElementById('main').innerText),overflowX:document.documentElement.scrollWidth>innerWidth,lanes:[...document.querySelectorAll('.qlane')].map(l=>Math.round(l.getBoundingClientRect().width)),laneTops:[...new Set([...document.querySelectorAll('.qlane')].map(l=>Math.round(l.getBoundingClientRect().top)))].length})`;
const type=v=>ev(`(()=>{const i=document.getElementById('qsrch');i.focus();i.value=${JSON.stringify(v)};i.dispatchEvent(new Event('input',{bubbles:true}));return document.activeElement===i})()`);
const counts=`JSON.stringify([...document.querySelectorAll('.qlane')].map(l=>l.querySelectorAll('.qcard,.qhr').length))`;
await open('#/home',1920,1080); await ev(`Object.keys(localStorage).filter(k=>k.startsWith('ws.eod.')).forEach(k=>localStorage.removeItem(k));1`);
for(const [w,h] of [[1920,1080],[1440,900]]){
  let n0=errs.length; await open('#/quotes',w,h); await shot(`quotes-${w}.png`); console.log('quotes',w,await ev(check),'exceptions',errs.length-n0);
  console.log('  sent cards fully in view:',await ev(`[...document.querySelectorAll('.qlane')][1].querySelectorAll('.qcard').length+' total, '+[...[...document.querySelectorAll('.qlane')][1].querySelectorAll('.qcard')].filter(c=>c.getBoundingClientRect().bottom<=innerHeight).length+' in view'`),'history row heights:',await ev(`[...new Set([...document.querySelectorAll('.qhr')].map(r=>Math.round(r.getBoundingClientRect().height)))].join(',')`));
  n0=errs.length; console.log('  typed GJ67 LMO, input keeps focus:',await type('GJ67 LMO')); await sleep(300); await shot(`quotes-search-${w}.png`); console.log('  search',w,await ev(check),'cards per lane',await ev(counts),'exceptions',errs.length-n0);
}
// search: reg, Q-number, customer ref, PO, job sheet, surname, part of a phone number
await open('#/quotes',1920,1080);
for(const v of ['ea19klm','Q-0231','0229','4471','FP-2211','JS-1176','Fowler','Mitchell','900987','zzzz','']){await type(v);await sleep(120);console.log('search',JSON.stringify(v),'->',await ev(counts))}
// plate click filters the page to that car
console.log('plate click R456 TKJ ->',await ev(`(()=>{[...document.querySelectorAll('.qpz')].find(p=>p.textContent.includes('R456 TKJ')).click();return JSON.stringify({box:document.getElementById('qsrch').value,counts:${counts.replace(/^JSON.stringify\(|\)$/g,'')}})})()`));
// staff filter and history pills
await open('#/quotes',1920,1080);
console.log('Karen ->',await ev(`(()=>{[...document.querySelectorAll('.qseg button')].find(b=>b.textContent==='Karen').click();return ${counts}})()`));
console.log('Won pill ->',await ev(`(()=>{[...document.querySelectorAll('.qhf button')].find(b=>b.textContent==='Won').click();return ${counts}})()`));
console.log('By car ->',await ev(`(()=>{[...document.querySelectorAll('.qhf button')].find(b=>b.textContent==='By car').click();return document.querySelectorAll('.qhg').length+' groups'})()`));
// routes and links that must still work
await open('#/quote/new?reg=KN19%20XRT',1920,1080); console.log('new quote for KN19 XRT:',await ev(`JSON.stringify({reg:(document.querySelector('#main .plate')||{}).textContent,undef:/undefined/.test(document.getElementById('main').innerText)})`));
await open('#/quote/Q-0231',1920,1080); console.log('quote Q-0231:',await ev(`JSON.stringify({hasId:document.getElementById('main').innerText.includes('Q-0231'),undef:/undefined/.test(document.getElementById('main').innerText)})`));
console.log('nav Sent badge:',await ev(`(()=>{const a=[...document.querySelectorAll('a[href="#/quotes"]')].find(a=>a.closest('nav,.side,aside'));return a?a.innerText.replace(/\\s+/g,' ').trim():'no nav link'})()`));
await open('#/endofday',1920,1080); console.log('End of day Send quote ->',await ev(`(()=>{const b=[...document.querySelectorAll('#main a')].find(a=>/Send quote/.test(a.textContent));return b?b.getAttribute('href'):'none'})()`));
console.log('JS exceptions:',errs.length,errs.slice(0,5)); ws.close(); chrome.kill();
