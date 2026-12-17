/* Same-origin genuine v64 -> current PWA upgrade with an active draft. */
'use strict';
const fs=require('fs'),path=require('path'),http=require('http'),crypto=require('crypto'),puppeteer=require('puppeteer');
const ROOT=path.resolve(__dirname,'..'),oldRoot=process.env.ANCESTOR_OLD_ROOT && path.resolve(process.env.ANCESTOR_OLD_ROOT);
if(!oldRoot || !fs.existsSync(path.join(oldRoot,'release/ancestor.html')))throw new Error('Set ANCESTOR_OLD_ROOT to the delivered v64 app directory.');
const expected='2f67b28fbc7b37bc35ec3b6fadcc32f1c19bdc9228a2919db5ebb5eb5174e085';
const sha=crypto.createHash('sha256').update(fs.readFileSync(path.join(oldRoot,'release/ancestor.html'))).digest('hex');
if(sha!==expected)throw new Error('The supplied v64 release is not the delivered fixture: '+sha);
const build=/const APP_BUILD = '(v\d+)'/.exec(fs.readFileSync(path.join(ROOT,'js/core/store.js'),'utf8'));
if(!build)throw new Error('Current application build is missing');
const current=build[1];let root=oldRoot,passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg',
  '.svg':'image/svg+xml','.glb':'model/gltf-binary'};
const server=http.createServer((req,res)=>{let name;try{name=decodeURIComponent((req.url||'/').split('?')[0]);}catch(e){res.writeHead(400);res.end();return;}
  const file=path.resolve(root,name==='/'?'index.html':'.'+name);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);res.end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);});
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function input(page,selector,value){await page.waitForSelector(selector,{visible:true});
  await page.$eval(selector,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},value);}
async function stage(page){await click(page,'.heavy [data-act="finishSession"]');await page.waitForSelector('[data-act="confirmActionReview"]',{visible:true});}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const ctx=await browser.createBrowserContext(),page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',async d=>{errors.push('unexpected native dialog: '+d.type());await d.dismiss();});
  try{
    await page.setViewport({width:390,height:844});await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    check('the genuine delivered v64 fixture boots',await page.evaluate(()=>APP_BUILD==='v64') && sha===expected);
    await page.evaluate(()=>{chooseLang('en');finishOnboarding();const s=getState(),now=Date.now();s.profile.unit='kg';s.feelings=[];
      s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:2,reps:[6,10],rir:2}]}]};
      s.sessions=[{id:'historic-v64',date:now-86400000,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:40,r:8}]}]}];
      s.bodyweights=[{id:'weight-v64',date:now-86400000,w:75,unit:'kg'}];saveState();go('session');});
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot') && APP_BUILD==='v64');
    await page.evaluate(()=>go('session'));await click(page,'[data-act="startSession"][data-a1="A"]');
    await input(page,'#sf_0_0_load','60');await input(page,'#sf_0_0_reps','8');await click(page,'#logbtn_0_0');
    await page.evaluate(()=>stopRest());await input(page,'#sf_0_1_load','75');await input(page,'#sf_0_1_reps','');
    const before=await page.evaluate(async()=>{await navigator.serviceWorker.ready;return {main:localStorage.getItem(STORE_KEY),
      draft:localStorage.getItem(DRAFT_KEY),snapshot:JSON.stringify(ACTIVE.decisionSnapshot),keys:await caches.keys()};});
    check('v64 saved the existing history and a draft with completed and incomplete work',
      JSON.parse(before.main).sessions[0].id==='historic-v64' && JSON.parse(before.draft).exercises[0].sets[0].w==='60' &&
      JSON.parse(before.draft).exercises[0].sets[1].w==='75' && JSON.parse(before.draft).exercises[0].sets[1].r==='' && before.keys.includes('ancestor-v64'));
    root=ROOT;await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
    await page.waitForFunction(async b=>{const k=await caches.keys();return k.includes('ancestor-'+b) && !k.includes('ancestor-v64');},{timeout:45000},current);
    check('the new worker activates and removes the v64 cache',await page.evaluate(async b=>{
      const k=await caches.keys();return k.includes('ancestor-'+b) && !k.includes('ancestor-v64');},current));
    await page.reload({waitUntil:'load'});await page.waitForFunction(b=>!document.getElementById('appBoot') && APP_BUILD===b,{},current);
    let r=await page.evaluate(()=>({main:localStorage.getItem(STORE_KEY),draft:localStorage.getItem(DRAFT_KEY),
      active:ACTIVE,snapshot:JSON.stringify(ACTIVE?.decisionSnapshot)}));
    check('upgrade preserves the exact v64 main log and active draft',r.main===before.main && r.draft===before.draft && !!r.active);
    check('the old decision snapshot and unit markers remain unchanged',r.snapshot===before.snapshot &&
      r.active.loadUnit==='kg' && JSON.parse(r.main).sessions[0].loadUnit==='kg' && JSON.parse(r.main).bodyweights[0].unit==='kg');
    await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(b=>!document.getElementById('appBoot') && APP_BUILD===b,{},current);
    check('the upgraded app restores the exact draft while offline',await page.evaluate(raw=>
      !!ACTIVE && localStorage.getItem(DRAFT_KEY)===raw && ACTIVE.exercises[0].sets[1].w==='75',before.draft));
    await stage(page);check('the offline finish review retains the old draft pending consent',await page.evaluate(raw=>
      !!document.querySelector('[data-action-review]') && localStorage.getItem(DRAFT_KEY)===raw && getState().sessions.length===1,before.draft));
    await click(page,'[data-act="cancelActionReview"]');
    check('cancelling offline leaves the old draft and log byte-for-byte unchanged',await page.evaluate(o=>
      localStorage.getItem(DRAFT_KEY)===o.draft && localStorage.getItem(STORE_KEY)===o.main,before));
    await stage(page);await click(page,'[data-act="confirmActionReview"]');await page.reload({waitUntil:'load'});
    await page.waitForFunction(b=>!document.getElementById('appBoot') && APP_BUILD===b,{},current);
    r=await page.evaluate(()=>({active:!!ACTIVE,draft:localStorage.getItem(DRAFT_KEY),s:getState()}));
    const rec=r.s.sessions.find(x=>x.id!=='historic-v64');
    check('a reviewed offline finish saves only completed work and keeps the old history and markers',
      !r.active && r.draft===null && r.s.sessions.length===2 && r.s.sessions.some(x=>x.id==='historic-v64' && x.exercises[0].sets[0].w===40) &&
      rec?.exercises[0].sets.length===1 && rec.exercises[0].sets[0].w===60 && rec.exercises[0].sets[0].r===8 &&
      rec.loadUnit==='kg' && JSON.stringify(rec.decisionSnapshot)===before.snapshot && r.s.bodyweights[0].unit==='kg');
    /* Also upgrade an actual v64 state with a previously saved partial log and
       a more complete draft sharing the start time. Do not reload v64 first:
       the old boot would erase that draft before the upgrade could protect it. */
    root=oldRoot;
    const ctx2=await browser.createBrowserContext(),p2=await ctx2.newPage();
    p2.on('pageerror',e=>errors.push(e.message));
    p2.on('dialog',async d=>{errors.push('unexpected native dialog: '+d.type());await d.dismiss();});
    try{
      await p2.setViewport({width:390,height:844});await p2.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
      await p2.goto(url,{waitUntil:'load'});await p2.waitForFunction(()=>!document.getElementById('appBoot') && APP_BUILD==='v64');
      await p2.evaluate(()=>{chooseLang('en');finishOnboarding();const s=getState();s.profile.unit='kg';s.feelings=[];
        s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest'],
          exercises:[{id:'bb-bench',sets:2,reps:[6,10],rir:2}]}]};saveState();go('session');});
      await click(p2,'[data-act="startSession"][data-a1="A"]');
      await input(p2,'#sf_0_0_load','60');await input(p2,'#sf_0_0_reps','8');await click(p2,'#logbtn_0_0');
      await p2.evaluate(()=>stopRest());await input(p2,'#sf_0_1_load','75');await input(p2,'#sf_0_1_reps','5');
      await click(p2,'#logbtn_0_1');await p2.evaluate(()=>stopRest());
      const divergent=await p2.evaluate(async()=>{await navigator.serviceWorker.ready;
        addSession({id:'v64-partial',startedAt:ACTIVE.startedAt,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:60,r:8}]}]});
        return {draft:localStorage.getItem(DRAFT_KEY),main:localStorage.getItem(STORE_KEY)};});
      check('v64 can hold a partial completed log alongside its newer matching-start draft',
        JSON.parse(divergent.main).sessions[0].exercises[0].sets.length===1 &&
        JSON.parse(divergent.draft).exercises[0].sets[1].w==='75' && JSON.parse(divergent.draft).exercises[0].sets[1].committed);
      root=ROOT;await p2.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
      await p2.waitForFunction(async b=>{const k=await caches.keys();return k.includes('ancestor-'+b) && !k.includes('ancestor-v64');},{timeout:45000},current);
      await p2.reload({waitUntil:'load'});await p2.waitForFunction(b=>!document.getElementById('appBoot') && APP_BUILD===b,{},current);
      check('upgrade preserves both the divergent v64 draft and its existing saved history',await p2.evaluate(o=>
        localStorage.getItem(DRAFT_KEY)===o.draft && localStorage.getItem(STORE_KEY)===o.main && !!ACTIVE &&
        ACTIVE.exercises[0].sets[1].w==='75' && document.querySelector('#storeFlag .sf-t').textContent===t('data.draftRecordedTitle'),divergent));
      await click(p2,'.heavy [data-act="finishSession"]');
      check('the matching-start v64 draft cannot silently finish twice or be cleared',await p2.evaluate(o=>
        !!ACTIVE && localStorage.getItem(DRAFT_KEY)===o.draft && getState().sessions.length===1 &&
        document.getElementById('toast').textContent===t('data.draftRecordedTitle'),divergent));
      await p2.setOfflineMode(true);await p2.reload({waitUntil:'load'});
      await p2.waitForFunction(b=>!document.getElementById('appBoot') && APP_BUILD===b,{},current);
      check('the protected divergent v64 draft survives an additional offline reload',await p2.evaluate(o=>
        !!ACTIVE && localStorage.getItem(DRAFT_KEY)===o.draft && getState().sessions.length===1 &&
        ACTIVE.exercises[0].sets[1].w==='75',divergent));
    }finally{await ctx2.close();}
    check('the upgrade raised no native dialogs or uncaught errors',errors.length===0,errors.join('; '));
  }finally{await ctx.close();await browser.close();await new Promise(r=>server.close(r));}
  console.log('\nv64 upgrade: '+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
