/* Same-origin v63 -> current PWA upgrade with a real old workout draft.
   The old root must be the actual delivered v63 app, not a recreated build. */
'use strict';
const fs=require('fs'),path=require('path'),http=require('http'),crypto=require('crypto'),puppeteer=require('puppeteer');
const ROOT=path.resolve(__dirname,'..'),oldRoot=process.env.ANCESTOR_OLD_ROOT && path.resolve(process.env.ANCESTOR_OLD_ROOT);
if(!oldRoot || !fs.existsSync(path.join(oldRoot,'release/ancestor.html'))) throw new Error('Set ANCESTOR_OLD_ROOT to the delivered v63 app directory.');
const expected='4bbd8a7f2e3c9c516529ad36899cf40beabd8028395ab661f48f5c753616f2ed';
const sha=crypto.createHash('sha256').update(fs.readFileSync(path.join(oldRoot,'release/ancestor.html'))).digest('hex');
if(sha!==expected)throw new Error('The supplied v63 release is not the delivered fixture: '+sha);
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
async function stage(page){await page.evaluate(()=>{document.querySelector('.ex-block .setcard .set-opts').open=true;});
  await click(page,'[data-act="removeSet"][data-a1="0"][data-a2="0"]');}
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const url=`http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const ctx=await browser.createBrowserContext(),page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',async d=>{errors.push('unexpected native dialog: '+d.type());await d.dismiss();});
  try{
    await page.setViewport({width:390,height:844});await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    check('the genuine delivered v63 fixture boots',await page.evaluate(()=>APP_BUILD==='v63') && sha===expected);
    await page.evaluate(()=>{chooseLang('en');finishOnboarding();const s=getState(),now=Date.now();s.profile.unit='kg';s.feelings=[];
      s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:2,reps:[6,10],rir:2}]}]};
      s.sessions=[{id:'historic-v63',date:now-86400000,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:40,r:8}]}]}];
      s.bodyweights=[{id:'weight-v63',date:now-86400000,w:75,unit:'kg'}];saveState();go('session');});
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot') && APP_BUILD==='v63');
    await page.evaluate(()=>go('session'));await click(page,'[data-act="startSession"][data-a1="A"]');
    await input(page,'#sf_0_0_load','60');await input(page,'#sf_0_0_reps','8');await click(page,'#logbtn_0_0');
    await page.evaluate(()=>stopRest());await input(page,'#sf_0_1_load','75');await input(page,'#sf_0_1_reps','5');
    const before=await page.evaluate(async()=>{await navigator.serviceWorker.ready;return {main:localStorage.getItem(STORE_KEY),
      draft:localStorage.getItem(DRAFT_KEY),snapshot:JSON.stringify(ACTIVE.decisionSnapshot),keys:await caches.keys()};});
    check('v63 really saved the historical record and two distinct draft entries',
      JSON.parse(before.main).sessions[0].id==='historic-v63' && JSON.parse(before.draft).exercises[0].sets[0].w==='60' &&
      JSON.parse(before.draft).exercises[0].sets[1].w==='75' && before.keys.includes('ancestor-v63'));
    root=ROOT;await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
    await page.waitForFunction(async b=>{const k=await caches.keys();return k.includes('ancestor-'+b) && !k.includes('ancestor-v63');},{timeout:45000},current);
    check('the new worker activates and removes the v63 cache',await page.evaluate(async b=>{
      const k=await caches.keys();return k.includes('ancestor-'+b) && !k.includes('ancestor-v63');},current));
    await page.reload({waitUntil:'load'});await page.waitForFunction(b=>!document.getElementById('appBoot') && APP_BUILD===b,{},current);
    let r=await page.evaluate(()=>({main:localStorage.getItem(STORE_KEY),draft:localStorage.getItem(DRAFT_KEY),
      active:ACTIVE,snapshot:JSON.stringify(ACTIVE?.decisionSnapshot)}));
    check('upgrade preserves the exact v63 main log and active draft',r.main===before.main && r.draft===before.draft && !!r.active);
    check('the existing decision snapshot and unit markers remain unchanged',r.snapshot===before.snapshot &&
      r.active.loadUnit==='kg' && JSON.parse(r.main).sessions[0].loadUnit==='kg' && JSON.parse(r.main).bodyweights[0].unit==='kg');
    await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(b=>!document.getElementById('appBoot') && APP_BUILD===b,{},current);
    check('the upgraded app restores the same active draft offline',await page.evaluate(raw=>
      !!ACTIVE && localStorage.getItem(DRAFT_KEY)===raw && ACTIVE.exercises[0].sets[1].w==='75',before.draft));
    await stage(page);check('the new offline removal review keeps both old sets until confirmation',await page.evaluate(()=>
      !!document.querySelector('[data-action-review]') && ACTIVE.exercises[0].sets.length===2));
    await click(page,'[data-act="cancelActionReview"]');
    check('cancelling offline preserves the original old draft bytes',await page.evaluate(raw=>localStorage.getItem(DRAFT_KEY)===raw,before.draft));
    await stage(page);await click(page,'[data-act="confirmActionReview"]');await page.reload({waitUntil:'load'});
    await page.waitForFunction(b=>!document.getElementById('appBoot') && APP_BUILD===b,{},current);
    r=await page.evaluate(()=>({active:ACTIVE,raw:localStorage.getItem(STORE_KEY)}));
    check('confirmed offline removal survives reload and preserves the other set and history',
      r.active?.exercises[0].sets.length===1 && r.active.exercises[0].sets[0].w==='75' &&
      r.active.exercises[0].sets[0].r==='5' && r.active.exercises[0].plan.sets===2 && r.raw===before.main);
    check('the upgrade raised no native dialogs or uncaught errors',errors.length===0,errors.join('; '));
  }finally{await ctx.close();await browser.close();await new Promise(r=>server.close(r));}
  console.log('\nv63 upgrade: '+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
