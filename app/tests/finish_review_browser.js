/* Real Chromium regression for finishing a workout with omitted work and for
   stale active drafts. Records are synthetic; localStorage has no atomic CAS. */
'use strict';
const path=require('path'),{pathToFileURL}=require('url'),puppeteer=require('puppeteer'),axe=require('axe-core');
const startServer=require('./static_server'),target=process.env.ANCESTOR_TEST_TARGET;
let passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function input(page,selector,value){await page.waitForSelector(selector,{visible:true});
  await page.$eval(selector,(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));},value);}
async function stage(page,selector='.heavy [data-act="finishSession"]'){
  await click(page,selector);await page.waitForSelector('[data-act="confirmActionReview"]',{visible:true});}
async function confirm(page){await click(page,'[data-act="confirmActionReview"]');}
async function changed(page){await page.waitForFunction(()=>document.getElementById('toast')?.textContent===t('data.actionChanged'),{timeout:10000});}
(async()=>{
  const server=target?null:await startServer();
  const url=target?(/^https?:\/\//.test(target)?target:pathToFileURL(path.resolve(target)).href):`http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  async function ready(page){page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',async d=>{errors.push('unexpected native dialog: '+d.type());await d.dismiss();});
    await page.setViewport({width:390,height:844});await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));}
  async function fresh(partial=true){const ctx=await browser.createBrowserContext(),a=await ctx.newPage();await ready(a);
    await a.evaluate(()=>{chooseLang('en');finishOnboarding();const s=getState();s.profile.unit='kg';s.feelings=[];
      s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:2,reps:[6,10],rir:2}]}]};saveState();go('session');});
    await click(a,'[data-act="startSession"][data-a1="A"]');
    await input(a,'#sf_0_0_load','60');await input(a,'#sf_0_0_reps','8');await click(a,'#logbtn_0_0');
    await a.evaluate(()=>stopRest());
    if(partial){await input(a,'#sf_0_1_load','75');await input(a,'#sf_0_1_reps','');}
    return {ctx,a};}
  async function second(ctx){const b=await ctx.newPage();await ready(b);await b.waitForFunction(()=>!!ACTIVE);return b;}
  async function completeSecond(page,weight='75'){
    await input(page,'#sf_0_1_load',weight);await input(page,'#sf_0_1_reps','5');
    await click(page,'#logbtn_0_1');await page.evaluate(()=>stopRest());}
  try{
    {
      const {ctx,a}=await fresh(),raw=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));await stage(a);
      const r=await a.evaluate(()=>({text:document.querySelector('[data-action-review]').textContent,
        expected:t('workout.finishUnstored'),focus:document.activeElement?.hasAttribute('data-action-cancel'),
        active:!!ACTIVE,history:getState().sessions.length,raw:localStorage.getItem(DRAFT_KEY)}));
      check('unfinished-work review names what will be omitted, focuses Cancel and saves nothing',
        r.text.includes(r.expected) && r.focus && r.active && r.history===0 && r.raw===raw,JSON.stringify(r));
      await a.evaluate(axe.source);const audit=await a.evaluate(async()=>{const x=await axe.run('#sheetHost [role="dialog"]',
        {resultTypes:['violations','incomplete']});return {violations:x.violations.map(v=>v.id),incomplete:x.incomplete.map(v=>v.id)};});
      check('the finish review has no automated axe violations; incomplete checks need human review',audit.violations.length===0,JSON.stringify(audit));
      await a.keyboard.press('Escape');
      check('Escape retains the exact draft and restores focus to Finish',await a.evaluate(old=>
        !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.getAttribute('data-act')==='finishSession' &&
        !!ACTIVE && localStorage.getItem(DRAFT_KEY)===old && getState().sessions.length===0,raw));
      await stage(a);await click(a,'[data-act="cancelActionReview"]');
      check('Cancel also leaves the unfinished work and history untouched',await a.evaluate(old=>
        localStorage.getItem(DRAFT_KEY)===old && ACTIVE?.exercises[0].sets[1].w==='75' && getState().sessions.length===0,raw));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await stage(a);await completeSecond(b);
      const other=await b.evaluate(()=>({ok:!DRAFT_STORAGE_FAILED,raw:localStorage.getItem(DRAFT_KEY)}));
      await a.waitForFunction(()=>DRAFT_CONFLICT);await confirm(a);await changed(a);
      check('another tab completing a set during review prevents a stale finish and preserves its exact draft',await a.evaluate(o=>
        o.ok && localStorage.getItem(DRAFT_KEY)===o.raw && !!ACTIVE && getState().sessions.length===0 &&
        !document.querySelector('#doneOverlay'),other));
      await b.reload({waitUntil:'load'});await b.waitForFunction(()=>!document.getElementById('appBoot'));
      check('the other tab can reload both logged sets without a phantom completed session',await b.evaluate(o=>{
        const sets=ACTIVE?.exercises[0].sets;return localStorage.getItem(DRAFT_KEY)===o.raw && getState().sessions.length===0 &&
          sets?.length===2 && sets[0].w==='60' && sets[0].r==='8' && sets[0].committed &&
          sets[1].w==='75' && sets[1].r==='5' && sets[1].committed;},other));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx),draft=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));await stage(a);
      const other=await b.evaluate(()=>{addSession({id:'other-history',date:Date.now(),exercises:[]});
        return {ok:!STORAGE_FAILED,raw:localStorage.getItem(STORE_KEY)};});
      await a.waitForFunction(()=>getState().sessions.some(x=>x.id==='other-history') || STORE_CONFLICT);
      await confirm(a);await changed(a);
      check('a newer second-tab history invalidates the finish review without overwriting it or the draft',await a.evaluate(o=>
        o.other.ok && localStorage.getItem(STORE_KEY)===o.other.raw && localStorage.getItem(DRAFT_KEY)===o.draft &&
        !!ACTIVE && getState().sessions.length===1 && getState().sessions[0].id==='other-history',{other,draft}));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await stage(a);await a.evaluate(()=>setVal(0,1,'w','77'));
      const raw=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));await confirm(a);await changed(a);
      check('a same-tab edit during review remains in the draft and prevents stale confirmation',await a.evaluate(old=>
        localStorage.getItem(DRAFT_KEY)===old && ACTIVE?.exercises[0].sets[1].w==='77' && getState().sessions.length===0,raw));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(false),b=await second(ctx);await completeSecond(b,'82');
      const raw=await b.evaluate(()=>localStorage.getItem(DRAFT_KEY));await a.waitForFunction(()=>DRAFT_CONFLICT);
      await click(a,'.heavy [data-act="finishSession"]');
      check('a previously detected draft conflict blocks an ordinary finish even without an omission prompt',await a.evaluate(old=>
        localStorage.getItem(DRAFT_KEY)===old && !!ACTIVE && getState().sessions.length===0 &&
        !document.querySelector('#doneOverlay') && document.getElementById('toast').textContent===t('data.draftConflictTitle'),raw));
      // Suppress the already-delivered flag once to model a finish before its storage event arrives.
      await a.evaluate(()=>{DRAFT_CONFLICT=false;DRAFT_STORAGE_FAILED=false;finishSession();});
      check('the synchronous byte check also detects changed draft bytes before a conflict flag is available',await a.evaluate(old=>
        DRAFT_CONFLICT && localStorage.getItem(DRAFT_KEY)===old && !!ACTIVE && getState().sessions.length===0,raw));
      await b.reload({waitUntil:'load'});await b.waitForFunction(()=>!document.getElementById('appBoot'));
      check('the newer ordinary-finish draft remains recoverable after reload',await b.evaluate(old=>
        localStorage.getItem(DRAFT_KEY)===old && ACTIVE?.exercises[0].sets[1].w==='82' &&
        ACTIVE.exercises[0].sets[1].committed && getState().sessions.length===0,raw));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);
      await a.evaluate(()=>{window.__set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===DRAFT_KEY)throw Error('quota');return window.__set.call(this,k,v);};
        setVal(0,1,'w','71');Storage.prototype.setItem=window.__set;});
      await completeSecond(b,'85');const remote=await b.evaluate(()=>localStorage.getItem(DRAFT_KEY));
      await a.waitForFunction(()=>DRAFT_CONFLICT);await click(a,'.heavy [data-act="finishSession"]');
      await a.evaluate(()=>{URL.createObjectURL=blob=>{window.__draftBlob=blob;return 'blob:captured';};
        HTMLAnchorElement.prototype.click=function(){window.__draftFilename=this.download;};});
      let ui=await a.evaluate(()=>({title:document.querySelector('#storeFlag .sf-t').textContent,
        body:document.querySelector('#storeFlag .sf-b').textContent,button:document.querySelector('#storeFlag .sf-x').textContent,
        expected:t('data.draftConflictActive'),download:t('data.draftDownload')}));
      check('the conflict warning offers this tab’s draft and explains it is not an importable workout',
        ui.body===ui.expected && ui.body.includes('cannot be imported') && ui.button===ui.download,JSON.stringify(ui));
      await click(a,'#storeFlag [data-act="storeRecovery"]');
      const saved=await a.evaluate(async()=>({file:JSON.parse(await window.__draftBlob.text()),name:window.__draftFilename,
        raw:localStorage.getItem(DRAFT_KEY),history:getState().sessions.length}));
      check('the recovery download contains this tab’s unsaved work without altering the other tab or saving history',
        saved.file.exercises[0].sets[1].w==='71' && saved.name==='ancestor-workout-draft.json' &&
        saved.raw===remote && JSON.parse(remote).exercises[0].sets[1].w==='85' && saved.history===0,JSON.stringify(saved));
      check('the draft download is refused by the ordinary backup importer instead of replacing the log',await a.evaluate(file=>{
        try{prepareImport(JSON.stringify(file));return false;}catch(e){return e.code==='invalid' && getState().sessions.length===0;}},saved.file));
      await a.setViewport({width:320,height:844});
      for(const lang of ['en','fr','es','de','it','nl','ar']){
        const fit=await a.evaluate(l=>{switchLang(l);const f=document.getElementById('storeFlag');return {
          body:f.querySelector('.sf-b').textContent,expected:t('data.draftConflictActive'),
          button:f.querySelector('.sf-x').textContent,download:t('data.draftDownload'),width:document.documentElement.scrollWidth,
          viewport:innerWidth,clipped:[...f.querySelectorAll('.sf-t,.sf-b,.sf-x')].some(el=>el.scrollWidth>el.clientWidth+1)};},lang);
        check('draft conflict recovery is localized and fits at 320px: '+lang,
          fit.body===fit.expected && fit.button===fit.download && fit.width<=fit.viewport && !fit.clipped,JSON.stringify(fit));
      }
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await a.evaluate(()=>{window.__set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===DRAFT_KEY)throw Error('quota');return window.__set.call(this,k,v);};setVal(0,1,'w','88');});
      check('a failed draft write remains visible before the finish review',await a.evaluate(()=>
        DRAFT_STORAGE_FAILED && ACTIVE?.exercises[0].sets[1].w==='88' &&
        JSON.parse(localStorage.getItem(DRAFT_KEY)).exercises[0].sets[1].w==='75'));
      await stage(a);await confirm(a);
      check('an explicitly reviewed finish can save completed work when only draft writes are refused',await a.evaluate(()=>{
        const s=getState();return !ACTIVE && localStorage.getItem(DRAFT_KEY)===null && s.sessions.length===1 &&
          s.sessions[0].exercises[0].sets.length===1 && s.sessions[0].exercises[0].sets[0].w===60 && !!document.querySelector('#doneOverlay');}));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await a.evaluate(()=>{window.__set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===STORE_KEY)throw Error('quota');return window.__set.call(this,k,v);};});
      const raw=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));await stage(a);await confirm(a);
      check('a refused completed-log write rolls back and retains the reviewed draft',await a.evaluate(old=>
        !!ACTIVE && localStorage.getItem(DRAFT_KEY)===old && getState().sessions.length===0 && STORAGE_FAILED &&
        !!document.querySelector('.workout-save-warning') && !document.querySelector('#doneOverlay'),raw));
      await stage(a,'.workout-save-warning [data-act="finishSession"]');await confirm(a);
      check('a second refused attempt remains an explicit review and still saves no phantom session',await a.evaluate(old=>
        !!ACTIVE && localStorage.getItem(DRAFT_KEY)===old && getState().sessions.length===0 && STORAGE_FAILED,raw));
      await a.evaluate(()=>{Storage.prototype.setItem=window.__set;window.dispatchEvent(new Event('focus'));});
      await a.waitForFunction(()=>!STORAGE_FAILED);await stage(a,'.workout-save-warning [data-act="finishSession"]');await confirm(a);
      check('after recovery a fresh review saves exactly one session and clears its draft',await a.evaluate(()=>
        !ACTIVE && localStorage.getItem(DRAFT_KEY)===null && getState().sessions.length===1 && !!document.querySelector('#doneOverlay')));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(false),raw=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));
      await a.evaluate(()=>{window.__get=Storage.prototype.getItem;Storage.prototype.getItem=function(k){
        if(k===DRAFT_KEY)throw Error('read refused');return window.__get.call(this,k);};finishSession();});
      const r=await a.evaluate(()=>({active:!!ACTIVE,count:getState().sessions.length,failed:DRAFT_STORAGE_FAILED}));
      await a.evaluate(()=>{Storage.prototype.getItem=window.__get;});
      check('an unreadable draft blocks finishing without changing history or the stored draft',
        r.active && r.count===0 && r.failed && await a.evaluate(old=>localStorage.getItem(DRAFT_KEY)===old,raw));
      await a.evaluate(()=>{retryStore();finishSession();});
      check('after the draft becomes readable, the ordinary completed workout can be saved once',await a.evaluate(()=>
        !ACTIVE && getState().sessions.length===1 && localStorage.getItem(DRAFT_KEY)===null));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await a.setViewport({width:320,height:760});
      for(const theme of ['dark','paper'])for(const lang of ['en','fr','es','de','it','nl','ar']){
        await a.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('session');},{theme,lang});await stage(a);
        const r=await a.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {
          text:document.querySelector('[data-action-review]').textContent,expected:t('workout.finishUnstored'),cancel:t('btn.cancel'),
          focus:document.activeElement?.hasAttribute('data-action-cancel'),doc:document.documentElement.scrollWidth,view:innerWidth,
          scroll:d.scrollWidth,width:d.clientWidth,dir:document.documentElement.dir};});
        check(theme+' / '+lang+': translated finish review fits at 320px and focuses Cancel',r.text.includes(r.expected) && r.text.includes(r.cancel) &&
          r.focus && r.doc<=r.view && r.scroll<=r.width+1 && (lang==='ar'?r.dir==='rtl':r.dir!=='rtl'),JSON.stringify(r));
        await a.keyboard.press('Escape');
      }
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await stage(a);
      if(/^https?:/.test(url))await a.evaluate(async()=>{if(navigator.serviceWorker)await navigator.serviceWorker.ready;});
      await a.setOfflineMode(true);await confirm(a);await a.reload({waitUntil:'load'});
      await a.waitForFunction(()=>!document.getElementById('appBoot'));
      check('an explicitly reviewed finish persists offline without inventing the unfinished set',await a.evaluate(()=>{
        const s=getState(),rec=s.sessions[0];return !ACTIVE && localStorage.getItem(DRAFT_KEY)===null && s.sessions.length===1 &&
          rec?.exercises[0].sets.length===1 && rec.exercises[0].sets[0].w===60 && rec.loadUnit==='kg' && !!rec.decisionSnapshot;}));
      await ctx.close();
    }
    check('no native dialogs or uncaught errors in finish-review journeys',errors.length===0,errors.join('; '));
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\nFinish review: '+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
