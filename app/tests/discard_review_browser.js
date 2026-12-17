/* Chromium regression for discarding a workout. Test records are synthetic;
   localStorage freshness checks are optimistic, not atomic compare-and-swap. */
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
async function stage(page){await click(page,'[data-act="discardSession"]');
  await page.waitForSelector('[data-act="confirmActionReview"]',{visible:true});}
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
  async function fresh(){const ctx=await browser.createBrowserContext(),a=await ctx.newPage();await ready(a);
    await a.evaluate(()=>{chooseLang('en');finishOnboarding();const s=getState();s.profile.unit='kg';s.feelings=[];
      s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:2,reps:[6,10],rir:2}]}]};saveState();go('session');});
    await click(a,'[data-act="startSession"][data-a1="A"]');
    await input(a,'#sf_0_0_load','60');await input(a,'#sf_0_0_reps','8');await click(a,'#logbtn_0_0');
    await a.evaluate(()=>stopRest());return {ctx,a};}
  async function second(ctx){const b=await ctx.newPage();await ready(b);await b.waitForFunction(()=>!!ACTIVE);return b;}
  async function otherWork(b,w='75',r='5'){await input(b,'#sf_0_1_load',w);await input(b,'#sf_0_1_reps',r);}
  try{
    {
      const {ctx,a}=await fresh(),raw=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));await stage(a);
      let r=await a.evaluate(()=>({text:document.querySelector('[data-action-review]').textContent,expected:t('workout.discardConfirm'),
        focus:document.activeElement?.hasAttribute('data-action-cancel'),active:!!ACTIVE,raw:localStorage.getItem(DRAFT_KEY)}));
      check('discard review explains the deletion, focuses Cancel and keeps the original draft pending',
        r.text.includes(r.expected) && r.focus && r.active && r.raw===raw,JSON.stringify(r));
      await a.evaluate(axe.source);const audit=await a.evaluate(async()=>{const x=await axe.run('#sheetHost [role="dialog"]',
        {resultTypes:['violations','incomplete']});return {violations:x.violations.map(v=>v.id),incomplete:x.incomplete.map(v=>v.id)};});
      check('the discard review has no automated axe violations; incomplete checks need human review',audit.violations.length===0,JSON.stringify(audit));
      await a.keyboard.press('Escape');
      check('Escape restores focus and retains the workout and exact saved draft',await a.evaluate(old=>
        !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.getAttribute('data-act')==='discardSession' &&
        !!ACTIVE && localStorage.getItem(DRAFT_KEY)===old,raw));
      await stage(a);await click(a,'[data-act="cancelActionReview"]');
      check('Cancel also retains the saved draft',await a.evaluate(old=>!!ACTIVE && localStorage.getItem(DRAFT_KEY)===old,raw));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await stage(a);await otherWork(b);
      const other=await b.evaluate(()=>({ok:!DRAFT_STORAGE_FAILED,raw:localStorage.getItem(DRAFT_KEY)}));
      await a.waitForFunction(()=>DRAFT_CONFLICT);await confirm(a);await changed(a);
      check('a real second-tab draft saved during discard review cannot be deleted by stale consent',await a.evaluate(o=>
        o.ok && localStorage.getItem(DRAFT_KEY)===o.raw && !!ACTIVE && getState().sessions.length===0,other));
      await b.reload({waitUntil:'load'});await b.waitForFunction(()=>!document.getElementById('appBoot'));
      check('the other tab can reload both original and newly entered work',await b.evaluate(o=>
        localStorage.getItem(DRAFT_KEY)===o.raw && ACTIVE?.exercises[0].sets[0].w==='60' &&
        ACTIVE.exercises[0].sets[1].w==='75' && ACTIVE.exercises[0].sets[1].r==='5',other));await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx),draft=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));await stage(a);
      const other=await b.evaluate(()=>{addSession({id:'other-history',date:Date.now(),exercises:[]});return {
        ok:!STORAGE_FAILED,raw:localStorage.getItem(STORE_KEY)};});
      await a.waitForFunction(()=>getState().sessions.some(x=>x.id==='other-history') || STORE_CONFLICT);
      await confirm(a);await changed(a);
      check('a second-tab history change invalidates discard without erasing history or draft',await a.evaluate(o=>
        o.other.ok && localStorage.getItem(STORE_KEY)===o.other.raw && localStorage.getItem(DRAFT_KEY)===o.draft && !!ACTIVE,
        {other,draft}));await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await stage(a);await a.evaluate(()=>setVal(0,1,'w','77'));
      const raw=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));await confirm(a);await changed(a);
      check('same-tab work entered during review prevents discard and is retained',await a.evaluate(old=>
        !!ACTIVE && localStorage.getItem(DRAFT_KEY)===old && ACTIVE.exercises[0].sets[1].w==='77',raw));await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);
      await a.evaluate(()=>{window.__set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===DRAFT_KEY)throw Error('quota');return window.__set.call(this,k,v);};
        setVal(0,1,'w','71');Storage.prototype.setItem=window.__set;});
      await otherWork(b,'85','5');const raw=await b.evaluate(()=>localStorage.getItem(DRAFT_KEY));await a.waitForFunction(()=>DRAFT_CONFLICT);
      await stage(a);let r=await a.evaluate(()=>({text:document.querySelector('[data-action-review]').textContent,
        expected:t('workout.discardLocalConfirm'),local:ACTIVE.exercises[0].sets[1].w}));
      check('a pre-existing conflict explains that only this tab’s workout will be discarded',r.text.includes(r.expected) && r.local==='71',JSON.stringify(r));
      await confirm(a);
      check('explicitly discarding this tab’s conflicted workout preserves the other saved draft',await a.evaluate(old=>
        !ACTIVE && DRAFT_CONFLICT && localStorage.getItem(DRAFT_KEY)===old && JSON.parse(old).exercises[0].sets[1].w==='85',raw));
      await b.reload({waitUntil:'load'});await b.waitForFunction(()=>!document.getElementById('appBoot'));
      check('the other draft remains usable after the local-only discard',await b.evaluate(old=>
        localStorage.getItem(DRAFT_KEY)===old && ACTIVE?.exercises[0].sets[1].w==='85',raw));await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await otherWork(b,'80','5');await a.waitForFunction(()=>DRAFT_CONFLICT);
      await stage(a);await otherWork(b,'85','6');const raw=await b.evaluate(()=>localStorage.getItem(DRAFT_KEY));
      await confirm(a);await changed(a);
      check('another save invalidates even a review opened during an existing conflict',await a.evaluate(old=>
        !!ACTIVE && DRAFT_CONFLICT && localStorage.getItem(DRAFT_KEY)===old && JSON.parse(old).exercises[0].sets[1].w==='85',raw));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await otherWork(b,'82','5');await a.waitForFunction(()=>DRAFT_CONFLICT);
      // Model an event that has not yet arrived: the actual bytes are still from B.
      await a.evaluate(()=>{DRAFT_CONFLICT=false;DRAFT_STORAGE_FAILED=false;discardSession();});
      const r=await a.evaluate(()=>({conflict:DRAFT_CONFLICT,text:document.querySelector('[data-action-review]')?.textContent,
        expected:t('workout.discardLocalConfirm')}));
      check('actual changed bytes select the local-only warning even without a prior conflict flag',r.conflict && r.text?.includes(r.expected),JSON.stringify(r));
      await click(a,'[data-act="cancelActionReview"]');await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),raw=await a.evaluate(()=>{window.__remove=Storage.prototype.removeItem;
        Storage.prototype.removeItem=function(k){if(k===DRAFT_KEY)throw Error('refused');return window.__remove.call(this,k);};
        return localStorage.getItem(DRAFT_KEY);});
      await stage(a);await confirm(a);
      check('refused draft removal leaves the workout and its saved bytes open',await a.evaluate(old=>
        !!ACTIVE && localStorage.getItem(DRAFT_KEY)===old && document.getElementById('toast').textContent===t('workout.discardFailed'),raw));
      await a.evaluate(()=>{Storage.prototype.removeItem=window.__remove;});await stage(a);await confirm(a);
      check('after storage recovers a new confirmation removes the draft without adding history',await a.evaluate(()=>
        !ACTIVE && localStorage.getItem(DRAFT_KEY)===null && getState().sessions.length===0));await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),raw=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));
      await a.evaluate(()=>{window.__get=Storage.prototype.getItem;Storage.prototype.getItem=function(k){
        if(k===DRAFT_KEY)throw Error('read refused');return window.__get.call(this,k);};discardSession();});
      const r=await a.evaluate(()=>({active:!!ACTIVE,text:document.getElementById('toast').textContent,expected:t('workout.discardFailed')}));
      await a.evaluate(()=>{Storage.prototype.getItem=window.__get;});
      check('a refused draft read does not discard or mutate the workout',r.active && r.text===r.expected &&
        await a.evaluate(old=>localStorage.getItem(DRAFT_KEY)===old,raw));await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await a.setViewport({width:320,height:760});
      for(const theme of ['dark','paper'])for(const lang of ['en','fr','es','de','it','nl','ar']){
        await a.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('session');},{theme,lang});await stage(a);
        const r=await a.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {
          text:document.querySelector('[data-action-review]').textContent,expected:t('workout.discardConfirm'),cancel:t('btn.cancel'),
          focus:document.activeElement?.hasAttribute('data-action-cancel'),doc:document.documentElement.scrollWidth,view:innerWidth,
          scroll:d.scrollWidth,width:d.clientWidth,dir:document.documentElement.dir};});
        check(theme+' / '+lang+': translated discard review fits at 320px and focuses Cancel',r.text.includes(r.expected) && r.text.includes(r.cancel) &&
          r.focus && r.doc<=r.view && r.scroll<=r.width+1 && (lang==='ar'?r.dir==='rtl':r.dir!=='rtl'),JSON.stringify(r));
        await a.keyboard.press('Escape');
      }
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await otherWork(b);await a.waitForFunction(()=>DRAFT_CONFLICT);
      await a.setViewport({width:320,height:760});
      for(const lang of ['en','fr','es','de','it','nl','ar']){
        await a.evaluate(l=>{setLang(l);go('session');},lang);await stage(a);
        const r=await a.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {
          text:document.querySelector('[data-action-review]').textContent,expected:t('workout.discardLocalConfirm'),
          focus:document.activeElement?.hasAttribute('data-action-cancel'),doc:document.documentElement.scrollWidth,
          view:innerWidth,scroll:d.scrollWidth,width:d.clientWidth};});
        check('conflicted local-only discard is translated and fits at 320px: '+lang,r.text.includes(r.expected) && r.focus &&
          r.doc<=r.view && r.scroll<=r.width+1,JSON.stringify(r));await a.keyboard.press('Escape');
      }
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),raw=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));await stage(a);
      if(/^https?:/.test(url))await a.evaluate(async()=>{if(navigator.serviceWorker)await navigator.serviceWorker.ready;});
      await a.setOfflineMode(true);await click(a,'[data-act="cancelActionReview"]');
      check('cancelling discard offline preserves the draft bytes',await a.evaluate(old=>localStorage.getItem(DRAFT_KEY)===old && !!ACTIVE,raw));
      await stage(a);await confirm(a);await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot'));
      check('a confirmed offline discard stays discarded after reload',await a.evaluate(()=>
        !ACTIVE && localStorage.getItem(DRAFT_KEY)===null && getState().sessions.length===0));await ctx.close();
    }
    check('no native dialogs or uncaught errors in discard-review journeys',errors.length===0,errors.join('; '));
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\nDiscard review: '+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
