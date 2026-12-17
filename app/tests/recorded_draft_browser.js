/* Chromium regression for a saved workout and a remaining draft sharing a
   start time. Matching starts do not prove that their work is identical. */
'use strict';
const path=require('path'),{pathToFileURL}=require('url'),puppeteer=require('puppeteer');
const startServer=require('./static_server'),target=process.env.ANCESTOR_TEST_TARGET;
let passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function input(page,selector,value){await page.waitForSelector(selector,{visible:true});
  await page.$eval(selector,(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));},value);}
(async()=>{
  const server=target?null:await startServer();
  const url=target?(/^https?:\/\//.test(target)?target:pathToFileURL(path.resolve(target)).href):`http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  async function ready(page){page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',async d=>{errors.push('unexpected native dialog: '+d.type());await d.dismiss();});
    await page.setViewport({width:390,height:844});await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));}
  async function fresh(){const ctx=await browser.createBrowserContext(),a=await ctx.newPage();await ready(a);
    await a.evaluate(()=>{chooseLang('en');finishOnboarding();const s=getState();s.profile.unit='kg';s.feelings=[];
      s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:2,reps:[6,10],rir:2}]}]};saveState();go('session');});
    await click(a,'[data-act="startSession"][data-a1="A"]');
    await input(a,'#sf_0_0_load','60');await input(a,'#sf_0_0_reps','8');await click(a,'#logbtn_0_0');
    await a.evaluate(()=>stopRest());await input(a,'#sf_0_1_load','75');await input(a,'#sf_0_1_reps','5');
    await click(a,'#logbtn_0_1');await a.evaluate(()=>stopRest());return {ctx,a};}
  try{
    {
      const {ctx,a}=await fresh();const before=await a.evaluate(()=>{const raw=localStorage.getItem(DRAFT_KEY),start=ACTIVE.startedAt;
        addSession({id:'partial-saved',startedAt:start,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:60,r:8}]}]});
        return {raw,start,main:localStorage.getItem(STORE_KEY)};});
      check('the synthetic saved history and remaining draft contain different recorded sets',await a.evaluate(o=>{
        const d=JSON.parse(o.raw),s=getState();return s.sessions.length===1 && s.sessions[0].exercises[0].sets.length===1 &&
          d.exercises[0].sets.length===2 && d.exercises[0].sets[1].w==='75' && d.exercises[0].sets[1].committed;},before));
      await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot'));
      const r=await a.evaluate(()=>({active:ACTIVE,raw:localStorage.getItem(DRAFT_KEY),history:getState().sessions,
        title:document.querySelector('#storeFlag .sf-t').textContent,expected:t('data.draftRecordedTitle'),
        body:document.querySelector('#storeFlag .sf-b').textContent,button:document.querySelector('#storeFlag .sf-x').textContent,
        download:t('data.draftDownload'),rest:!!REST}));
      check('reload retains exact divergent draft bytes and shows a comparison warning without restarting rest',
        r.active?.startedAt===before.start && r.raw===before.raw && r.history.length===1 &&
        r.title===r.expected && r.body.includes('may differ') && r.button===r.download && !r.rest,JSON.stringify(r));
      await click(a,'.heavy [data-act="finishSession"]');
      check('finishing a matching-start draft neither deletes it nor makes a duplicate log',await a.evaluate(o=>
        !!ACTIVE && localStorage.getItem(DRAFT_KEY)===o.raw && getState().sessions.length===1 &&
        document.getElementById('toast').textContent===t('data.draftRecordedTitle') && !document.querySelector('#doneOverlay'),before));
      await a.evaluate(()=>{URL.createObjectURL=blob=>{window.__copy=blob;return 'blob:captured';};
        HTMLAnchorElement.prototype.click=function(){window.__filename=this.download;};});
      await click(a,'#storeFlag [data-act="storeRecovery"]');
      const download=await a.evaluate(async()=>({file:JSON.parse(await window.__copy.text()),name:window.__filename,
        raw:localStorage.getItem(DRAFT_KEY),count:getState().sessions.length}));
      check('the recovery control downloads the remaining draft without changing it or the log',
        download.name==='ancestor-workout-draft.json' && download.file.exercises[0].sets[1].w==='75' &&
        download.file.exercises[0].sets[1].r==='5' && download.raw===before.raw && download.count===1,JSON.stringify(download));
      check('the separate workout draft is not a restorable normal backup',await a.evaluate(file=>{
        try{prepareImport(JSON.stringify(file));return false;}catch(e){return e.code==='invalid' && getState().sessions.length===1;}},download.file));
      await a.setViewport({width:320,height:844});
      for(const theme of ['dark','paper'])for(const lang of ['en','fr','es','de','it','nl','ar']){
        const fit=await a.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);const f=document.getElementById('storeFlag');return {
          title:f.querySelector('.sf-t').textContent,expected:t('data.draftRecordedTitle'),body:f.querySelector('.sf-b').textContent,
          bodyExpected:t('data.draftRecordedBody'),button:f.querySelector('.sf-x').textContent,download:t('data.draftDownload'),
          width:document.documentElement.scrollWidth,viewport:innerWidth,dir:document.documentElement.dir,
          clipped:[...f.querySelectorAll('.sf-t,.sf-b,.sf-x')].some(el=>el.scrollWidth>el.clientWidth+1)};},{theme,lang});
        check(theme+' / '+lang+': recorded-draft warning is translated and fits at 320px',fit.title===fit.expected &&
          fit.body===fit.bodyExpected && fit.button===fit.download && fit.width<=fit.viewport && !fit.clipped &&
          (lang==='ar'?fit.dir==='rtl':fit.dir!=='rtl'),JSON.stringify(fit));
      }
      await a.evaluate(()=>{setLang('en');go('session');});
      const main=await a.evaluate(()=>localStorage.getItem(STORE_KEY));
      await click(a,'[data-act="discardSession"]');await click(a,'[data-act="cancelActionReview"]');
      check('canceling discard keeps the divergent draft and saved log',await a.evaluate(o=>
        !!ACTIVE && localStorage.getItem(DRAFT_KEY)===o.raw && localStorage.getItem(STORE_KEY)===o.main,{raw:before.raw,main}));
      await click(a,'[data-act="discardSession"]');await click(a,'[data-act="confirmActionReview"]');
      check('only an explicit later discard removes the draft and leaves the saved workout',await a.evaluate(()=>
        !ACTIVE && localStorage.getItem(DRAFT_KEY)===null && getState().sessions.length===1 && getState().sessions[0].id==='partial-saved'));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();const raw=await a.evaluate(()=>{window.__set=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){if(k===DRAFT_KEY)throw Error('quota');return window.__set.call(this,k,v);};
        setVal(0,1,'w','88');return localStorage.getItem(DRAFT_KEY);});
      await a.evaluate(()=>{addSession({id:'other-completion',startedAt:ACTIVE.startedAt,loadUnit:'kg',
        exercises:[{id:'bb-bench',sets:[{w:60,r:8}]}]});});
      await a.evaluate(()=>finishSession());
      const r=await a.evaluate(()=>({active:ACTIVE,disk:localStorage.getItem(DRAFT_KEY),count:getState().sessions.length,
        title:document.querySelector('#storeFlag .sf-t').textContent,expected:t('data.draftRecordedTitle'),
        warning:document.querySelector('#storeFlag .sf-b').textContent,unsaved:t('workout.draftBody')}));
      check('an in-memory newer edit and the older on-disk draft survive matching-log detection',
        r.active?.exercises[0].sets[1].w==='88' && r.disk===raw && r.count===1 && r.title===r.expected && r.warning.includes(r.unsaved),JSON.stringify(r));
      await a.evaluate(()=>{Storage.prototype.setItem=window.__set;});await ctx.close();
    }
    {
      const {ctx,a}=await fresh();const before=await a.evaluate(()=>{addSession({id:'same-start-1',startedAt:ACTIVE.startedAt,exercises:[]});
        addSession({id:'same-start-2',startedAt:ACTIVE.startedAt,exercises:[]});return localStorage.getItem(DRAFT_KEY);});
      if(/^https?:/.test(url))await a.evaluate(async()=>{if(navigator.serviceWorker)await navigator.serviceWorker.ready;});
      await a.setOfflineMode(true);await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot'));
      check('ambiguous matching histories also retain the draft and remain inspectable offline',await a.evaluate(raw=>
        !!ACTIVE && localStorage.getItem(DRAFT_KEY)===raw && getState().sessions.length===2 &&
        document.querySelector('#storeFlag .sf-t').textContent===t('data.draftRecordedTitle'),before));
      await ctx.close();
    }
    check('no native dialogs or uncaught errors in recorded-draft recovery',errors.length===0,errors.join('; '));
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\nRecorded draft recovery: '+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
