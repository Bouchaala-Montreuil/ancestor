/* Smoke-test the shipped single-file bundle. */
const {JSDOM,VirtualConsole}=require('jsdom');const fs=require('fs');
/* An explicit fixture path lets the regression suite verify failure exits. */
const html=fs.readFileSync(process.env.ANCESTOR_SMOKE_HTML || __dirname+'/../dist/ancestor.html','utf8');
const vc=new VirtualConsole(); vc.on('jsdomError',e=>console.log('ERR',e.message.slice(0,140)));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://x/',virtualConsole:vc});
const w=dom.window; w.scrollTo=()=>{}; w.confirm=()=>true;
const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
setTimeout(()=>{
  const d=w.document, sb=()=>d.querySelector('#screenBody');
  console.log('  boot               :', sb().innerHTML.length,'chars');
  w.setConsent(); w.setP('experience','i'); w.setP('goal','h'); w.onbNext();
  w.setP('equipment','gym'); w.onbNext(); w.onbNext(); w.setP('shiftType','night'); w.onbNext();
  w.onbNext(); w.setP('style','std');
  {const b=d.querySelectorAll('#screenBody button.btn'); click(b[b.length-1]);}
  w.onbNext(); w.finishOnboarding();
  console.log('  plan sessions      :', w.getState().plan.sessions.length);
  w.go('body');
  click(d.querySelector('.seg-hit[data-m="chest"]'));
  console.log('  anatomy select     :', w.ANC.bodySel, '/ panel:', (d.querySelector('.panel .sub')||{}).textContent);
  w.go('session'); w.startSession();
  const load=d.querySelector('#sf_0_0_load'), reps=d.querySelector('#sf_0_0_reps');
  if(!load || !reps) throw new Error('first planned exercise has no load/reps inputs');
  load.value='50'; load.dispatchEvent(new w.Event('input',{bubbles:true}));
  reps.value='9'; reps.dispatchEvent(new w.Event('input',{bubbles:true}));
  w.logSet(0,0);
  const rest=!!d.querySelector('#restHost .restbar');
  console.log('  rest timer         :', rest);
  w.stopRest(); w.finishSession();
  const saved=w.getState().sessions.length===1;
  console.log('  session saved      :', saved);
  if(!rest || !saved) throw new Error('workout smoke did not log and save a set');
  w.go('progress');
  console.log('  charts / tables    :', d.querySelectorAll('.chart').length,'/',d.querySelectorAll('table.data').length);
  w.go('profile');
  console.log('  language rows      :', Array.from(d.querySelectorAll('#screenBody .tile')).filter(b=>b.getAttribute('data-act')==='switchLang').length);
  console.log('\n  BUNDLE OK');
},400);
