/* Genuine delivered v62 -> current PWA upgrade, reproducing v62's stale session
   marker with its actual unit selector. Requires ANCESTOR_OLD_ROOT to point to
   an unmodified v62 app directory. All records are disposable synthetic data. */
const fs=require('fs'),path=require('path'),http=require('http'),crypto=require('crypto');
const puppeteer=require('puppeteer');
const ROOT=path.resolve(__dirname,'..'),oldRoot=process.env.ANCESTOR_OLD_ROOT && path.resolve(process.env.ANCESTOR_OLD_ROOT);
const buildMatch=/const APP_BUILD = '(v\d+)'/.exec(fs.readFileSync(path.join(ROOT,'js/core/store.js'),'utf8'));
if(!buildMatch) throw new Error('Current application build is missing');
const newBuild=buildMatch[1];
if(!oldRoot || !fs.existsSync(path.join(oldRoot,'index.html')) || !fs.existsSync(path.join(oldRoot,'release/ancestor.html')))
  throw new Error('Set ANCESTOR_OLD_ROOT to the genuine unmodified v62 app directory.');
const expectedSha='a192dfd6c1893eb78907033d9ec6c99d55b443f9277adf0c8e5f6ac383c60821';
const sha=crypto.createHash('sha256').update(fs.readFileSync(path.join(oldRoot,'release/ancestor.html'))).digest('hex');
if(sha!==expectedSha) throw new Error('The supplied v62 release is not the delivered fixture: '+sha);
let root=oldRoot,passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
const near=(a,b,e=1e-8)=>Number.isFinite(+a) && Math.abs(+a-b)<e;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg',
  '.svg':'image/svg+xml','.glb':'model/gltf-binary'};
const server=http.createServer((req,res)=>{
  let name;try{name=decodeURIComponent((req.url||'/').split('?')[0]);}catch(_e){res.writeHead(400);res.end();return;}
  const file=path.resolve(root,name==='/'?'index.html':'.'+name);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  fs.createReadStream(file).pipe(res);
});
async function click(page,selector){
  const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();
}
async function input(page,selector,val){
  await page.waitForSelector(selector,{visible:true});
  await page.$eval(selector,(n,v)=>{n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));},val);
}
async function profileUnits(page){
  await page.evaluate(()=>go('profile'));
  if(!await page.$eval('[data-remember="profile-programme"]',e=>e.open)) await click(page,'[data-remember="profile-programme"] > summary');
}
const unitButton=u=>`[data-act="setP"][data-a1="unit"][data-a2="${u}"]`;
(async function(){
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const url='http://127.0.0.1:'+server.address().port+'/';
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const ctx=await browser.createBrowserContext(),page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.setViewport({width:390,height:844});await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    const oldBuild=await page.evaluate(()=>APP_BUILD);
    check('the unchanged delivered fixture boots as v62',oldBuild==='v62' && sha===expectedSha);
    await page.evaluate(()=>{
      chooseLang('en');finishOnboarding();const s=getState(),now=Date.now(),D=86400000,H=3600000;
      Object.assign(s.profile,{unit:'kg',bodyweight:75,experience:'i'});
      const plan={id:'A',name:'Upper',focus:['chest'],exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]};
      s.plan={mode:'std',split:1,restSec:120,sessions:[plan]};
      const at=now-8*D-H, snapshot=intelligenceDecisionSnapshot(s,plan,at);
      s.sessions=[{id:'old-real',date:now-8*D,startedAt:at,planId:'A',name:'Upper',loadUnit:'kg',decisionSnapshot:snapshot,
        exercises:[{id:'bb-bench',plan:{sets:1,reps:[6,10],rir:2},sets:[{w:100,r:8,rir:2,committed:true}]},
          {id:'assisted-pullup',sets:[{a:20,r:8,committed:true}]}]}];
      s.bodyweights=[{id:'old-weight',date:now-9*D,w:75,unit:'kg'}];saveState();
    });
    /* Let the genuine v62 normaliser load these legacy-shaped synthetic rows
       before taking the baseline; upgrading should not be blamed for fields
       that the previous release itself adds on its first reload. */
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot') && APP_BUILD==='v62');
    await profileUnits(page);await click(page,unitButton('lb'));
    let old=await page.evaluate(()=>({s:getState(),disk:JSON.parse(localStorage.getItem(STORE_KEY)),
      rec:recommend(getState(),'bb-bench',Date.now(),getState().plan.sessions[0].exercises[0])}));
    check('the actual v62 selector reproduces a converted load with an obsolete kg marker',
      old.s.profile.unit==='lb' && old.s.sessions[0].loadUnit==='kg' &&
      near(old.s.sessions[0].exercises[0].sets[0].w,100/0.45359237) && near(old.s.sessions[0].exercises[1].sets[0].a,20/0.45359237) &&
      near(old.disk.sessions[0].exercises[0].sets[0].w,100/0.45359237));
    check('the old recommendation used the converted number while leaving the stale marker in place',
      near(old.rec.prev.load,100/0.45359237) && old.s.bodyweights[0].unit==='lb');
    await page.evaluate(()=>go('session'));await click(page,'[data-act="startSession"][data-a1="A"]');
    await input(page,'#sf_0_0_load','220');await input(page,'#sf_0_0_reps','8');
    const before=await page.evaluate(async()=>{
      await navigator.serviceWorker.ready;return {draft:localStorage.getItem(DRAFT_KEY),session:JSON.stringify(getState().sessions[0]),
        snapshot:JSON.stringify(getState().sessions[0].decisionSnapshot),keys:await caches.keys()};
    });
    check('the real old app has a marked, unfinished draft and its v62 offline cache',
      JSON.parse(before.draft).loadUnit==='lb' && JSON.parse(before.draft).exercises[0].sets[0].w==='220' && before.keys.includes('ancestor-v62'));
    root=ROOT;
    await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
    await page.waitForFunction(async build=>{const k=await caches.keys();return k.includes('ancestor-'+build)&&!k.includes('ancestor-v62');},{timeout:45000},newBuild);
    check('the upgraded service worker activates the current build and retires the previous cache',
      await page.evaluate(async build=>{const k=await caches.keys();return k.includes('ancestor-'+build)&&!k.includes('ancestor-v62');},newBuild));
    await page.reload({waitUntil:'load'});await page.waitForFunction(build=>!document.getElementById('appBoot') && APP_BUILD===build,{},newBuild);
    let r=await page.evaluate(()=>({s:getState(),draft:localStorage.getItem(DRAFT_KEY),active:ACTIVE,
      rec:recommend(getState(),'bb-bench',Date.now(),getState().plan.sessions[0].exercises[0])}));
    check('upgrade preserves the unfinished v62 draft byte-for-byte with its original load unit',
      r.draft===before.draft && r.active && r.active.loadUnit==='lb' && r.active.exercises[0].sets[0].w==='220');
    check('upgrade leaves the old historical record and immutable snapshot unchanged',
      JSON.stringify(r.s.sessions[0])===before.session && JSON.stringify(r.s.sessions[0].decisionSnapshot)===before.snapshot);
    check('the new recommendation detects the ambiguous latest marker and does not guess a load',
      r.rec.unitUnclear && r.rec.load===null && r.rec.prev===null);
    await profileUnits(page);await click(page,unitButton('kg'));
    r=await page.evaluate(()=>({unit:getState().profile.unit,draft:localStorage.getItem(DRAFT_KEY),
      toast:document.querySelector('#toast').textContent,expected:t('unit.finishFirst')}));
    check('the old active draft blocks unit switching and remains untouched',r.unit==='lb' && r.draft===before.draft && r.toast===r.expected);
    await page.evaluate(()=>go('session'));await click(page,'[data-act="discardSession"]');
    await click(page,'[data-act="confirmActionReview"]');
    check('the synthetic draft is discarded only after an explicit confirmation',
      await page.evaluate(()=>!ACTIVE && localStorage.getItem(DRAFT_KEY)===null));
    await profileUnits(page);await click(page,unitButton('kg'));
    r=await page.evaluate(()=>({s:getState(),rec:recommend(getState(),'bb-bench',Date.now(),getState().plan.sessions[0].exercises[0])}));
    check('switching back quarantines the stale marker rather than converting or silently trusting it',
      r.s.profile.unit==='kg' && r.s.sessions[0].loadUnit==='kg' && r.s.sessions[0].unitUncertain &&
      near(r.s.sessions[0].exercises[0].sets[0].w,100/0.45359237) && r.rec.unitUnclear);
    check('a separately stamped bodyweight returns to kg correctly and the snapshot stays frozen',
      r.s.bodyweights[0].unit==='kg' && near(r.s.bodyweights[0].w,75) &&
      JSON.stringify(r.s.sessions[0].decisionSnapshot)===before.snapshot);
    await page.evaluate(()=>go('progress'));
    if(!await page.$eval('[data-remember="progress-log"]',e=>e.open)) await click(page,'[data-remember="progress-log"] > summary');
    await click(page,'[data-act="openSessionEditor"][data-a1="old-real"][data-a2="0"][data-a3="0"]');
    r=await page.evaluate(()=>({text:document.querySelector('[data-history-unit-review]').textContent,
      save:document.querySelector('[data-act="saveEditedSet"]').disabled}));
    check('the upgraded history editor exposes the unchanged numbers and requires review',
      r.save && r.text.includes('220.462') && r.text.includes('44.092'));
    await click(page,'[data-act="resolveHistoryUnit"][data-a1="lb"]');
    check('the person must explicitly confirm the unit of every current value',
      await page.evaluate(()=>document.querySelector('[data-unit-confirm]').textContent===t('intel.unitConfirmDialog',{from:'lb',to:'kg'})));
    await click(page,'[data-act="confirmHistoryUnit"]');
    r=await page.evaluate(()=>({s:getState(),disk:JSON.parse(localStorage.getItem(STORE_KEY)),
      rec:recommend(getState(),'bb-bench',Date.now(),getState().plan.sessions[0].exercises[0])}));
    check('confirming known lb values restores kg weights and assistance exactly once',
      r.s.sessions[0].loadUnit==='kg' && !r.s.sessions[0].unitUncertain &&
      near(r.s.sessions[0].exercises[0].sets[0].w,100) && near(r.s.sessions[0].exercises[1].sets[0].a,20) &&
      near(r.disk.sessions[0].exercises[0].sets[0].w,100) && !r.rec.unitUnclear);
    check('the original v62 snapshot is still byte-identical after confirmed resolution',
      JSON.stringify(r.s.sessions[0].decisionSnapshot)===before.snapshot);
    await click(page,'[data-act="closeSessionEditor"]');await profileUnits(page);
    await click(page,unitButton('lb'));await click(page,unitButton('kg'));
    r=await page.evaluate(()=>getState().sessions[0]);
    check('subsequent v63 unit round-trips track the marker and preserve precision',
      r.loadUnit==='kg' && !r.unitUncertain && near(r.exercises[0].sets[0].w,100) && near(r.exercises[1].sets[0].a,20));
    await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(build=>!document.getElementById('appBoot') && APP_BUILD===build,{},newBuild);
    r=await page.evaluate(()=>({s:getState(),rec:recommend(getState(),'bb-bench',Date.now(),getState().plan.sessions[0].exercises[0])}));
    check('the upgraded PWA reloads offline with the resolved data, original snapshot and usable recommendation',
      r.s.sessions[0].loadUnit==='kg' && near(r.s.sessions[0].exercises[0].sets[0].w,100) &&
      JSON.stringify(r.s.sessions[0].decisionSnapshot)===before.snapshot && !r.rec.unitUnclear);
    check('no uncaught browser errors during the genuine upgrade',errors.length===0,errors.join('; '));
  }catch(e){failed++;console.error('  ERROR  '+(e.stack||e));}
  finally{await ctx.close();await browser.close();await new Promise(r=>server.close(r));}
  console.log(`\nGenuine v62 unit upgrade: ${passed} passed, ${failed} failed`);if(failed)process.exitCode=1;
})();
