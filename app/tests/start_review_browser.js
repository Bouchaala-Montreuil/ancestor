/* Real Chromium tests for planned/custom starts and in-page safety reviews.
   The workouts are synthetic. Cross-tab checks are optimistic; localStorage
   does not offer atomic compare-and-swap. */
'use strict';
const path=require('path'),{pathToFileURL}=require('url'),puppeteer=require('puppeteer'),axe=require('axe-core');
const startServer=require('./static_server'),target=process.env.ANCESTOR_TEST_TARGET;
let passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function stage(page){await click(page,'[data-act="startSession"][data-a1="A"]');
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
  async function fresh(conflict=false){const ctx=await browser.createBrowserContext(),a=await ctx.newPage();await ready(a);
    await a.evaluate(conflict=>{chooseLang('en');finishOnboarding();const s=getState(),now=Date.now();
      Object.assign(s.profile,{unit:'kg',equipment:'gym',environment:'gym',needs:{},limits:[],positions:[],
        exercises:conflict?{'bb-bench':false}:{}});
      s.sessions=[];s.feelings=[{id:'ill',date:now,illness:1,joint:0,soreness:0,fatigue:0}];
      s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};saveState();go('session');},conflict);
    return {ctx,a};}
  async function second(ctx){const b=await ctx.newPage();await ready(b);return b;}
  try{
    {
      const {ctx,a}=await fresh();const raw=await a.evaluate(()=>localStorage.getItem(STORE_KEY));await stage(a);
      let r=await a.evaluate(()=>({text:document.querySelector('[data-action-review]').textContent,
        title:t('workout.stopTitle'),warning:t('workout.stopConfirm'),focus:document.activeElement?.hasAttribute('data-action-cancel')}));
      check('the stop review explains the safety recommendation and focuses Cancel',r.text.includes(r.title) && r.text.includes(r.warning) && r.focus);
      await a.evaluate(axe.source);const audit=await a.evaluate(async()=>{const x=await axe.run('#sheetHost [role="dialog"]',
        {resultTypes:['violations','incomplete']});return {violations:x.violations.map(v=>v.id),incomplete:x.incomplete.map(v=>v.id)};});
      check('the stop review has no automated axe violations; incomplete checks need human review',audit.violations.length===0,JSON.stringify(audit));
      await a.keyboard.press('Escape');
      check('Escape cancels start, restores focus and leaves the stored plan and draft untouched',await a.evaluate(old=>
        !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.getAttribute('data-act')==='startSession' &&
        !ACTIVE && localStorage.getItem(DRAFT_KEY)===null && localStorage.getItem(STORE_KEY)===old,raw));
      await stage(a);await click(a,'[data-act="cancelActionReview"]');
      check('the Cancel button also declines the stop warning',await a.evaluate(()=>!ACTIVE && localStorage.getItem(DRAFT_KEY)===null));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(true);await stage(a);await confirm(a);
      const r=await a.evaluate(()=>({text:document.querySelector('[data-action-review]')?.textContent || '',
        name:t('ex.bb-bench'),focus:document.activeElement?.hasAttribute('data-action-cancel'),draft:localStorage.getItem(DRAFT_KEY)}));
      check('an incompatible exercise gets a separate named review after the stop acknowledgement',
        r.text.includes(r.name) && r.focus && r.draft===null,JSON.stringify(r));
      await click(a,'[data-act="cancelActionReview"]');
      check('declining the second review still creates no workout',await a.evaluate(()=>!ACTIVE && localStorage.getItem(DRAFT_KEY)===null));
      await stage(a);await confirm(a);await confirm(a);
      check('accepting both reviews creates the named workout and retains the stop decision snapshot',await a.evaluate(()=>{
        const raw=localStorage.getItem(DRAFT_KEY),d=raw&&JSON.parse(raw);
        return ACTIVE?.exercises[0].id==='bb-bench' && d?.exercises[0].id==='bb-bench' &&
          d.decisionSnapshot?.status==='postpone' && d.decisionSnapshot.reasonKeys.includes('illness');}));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await stage(a);
      const other=await b.evaluate(()=>{getState().plan.sessions[0].exercises[0].id='bb-squat';const ok=saveState();
        return {ok,raw:localStorage.getItem(STORE_KEY)};});
      await a.waitForFunction(()=>getState().plan.sessions[0].exercises[0].id==='bb-squat' || STORE_CONFLICT);
      await confirm(a);await changed(a);
      check('a real plan saved in a second tab during the stop review cannot start the obsolete plan',await a.evaluate(o=>
        o.ok && localStorage.getItem(STORE_KEY)===o.raw && !ACTIVE && localStorage.getItem(DRAFT_KEY)===null &&
        JSON.parse(o.raw).plan.sessions[0].exercises[0].id==='bb-squat',other));await ctx.close();
    }
    {
      const {ctx,a}=await fresh(true),b=await second(ctx);await stage(a);await confirm(a);
      const other=await b.evaluate(()=>{getState().plan.sessions[0].exercises[0].id='bb-squat';const ok=saveState();
        return {ok,raw:localStorage.getItem(STORE_KEY)};});
      await a.waitForFunction(()=>getState().plan.sessions[0].exercises[0].id==='bb-squat' || STORE_CONFLICT);
      await confirm(a);await changed(a);
      check('a real second-tab edit during the later exercise-conflict review also blocks start',await a.evaluate(o=>
        o.ok && localStorage.getItem(STORE_KEY)===o.raw && !ACTIVE && localStorage.getItem(DRAFT_KEY)===null,other));await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await stage(a);
      await b.evaluate(()=>{getState().feelings=[];saveState();startSession('A');});
      const draft=await b.evaluate(()=>localStorage.getItem(DRAFT_KEY));await a.waitForFunction(()=>DRAFT_CONFLICT);
      await confirm(a);await changed(a);
      check('a workout opened in a second tab during review remains the only saved draft',await a.evaluate(d=>
        !!d && localStorage.getItem(DRAFT_KEY)===d && !ACTIVE,draft));await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);
      await click(a,'[data-remember="plan-options"] > summary');await click(a,'[data-act="startCustomSession"]');
      const other=await b.evaluate(()=>{addSession({id:'other-custom',date:Date.now(),exercises:[]});
        return {ok:!STORAGE_FAILED,raw:localStorage.getItem(STORE_KEY)};});
      await a.waitForFunction(()=>getState().sessions.some(x=>x.id==='other-custom') || STORE_CONFLICT);await confirm(a);await changed(a);
      check('custom start also rejects a newer second-tab log rather than starting from stale context',await a.evaluate(o=>
        o.ok && localStorage.getItem(STORE_KEY)===o.raw && !ACTIVE && localStorage.getItem(DRAFT_KEY)===null,other));await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await a.evaluate(()=>{window.__clock=Date.now();Date.now=()=>window.__clock;});await stage(a);
      await a.evaluate(()=>{window.__clock+=48*86400000;});await confirm(a);await changed(a);
      check('crossing a local calendar day while the review is open requires a fresh recommendation',await a.evaluate(()=>
        !ACTIVE && localStorage.getItem(DRAFT_KEY)===null));await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await stage(a);await a.evaluate(()=>{getState().plan.sessions[0].exercises[0].sets=3;});
      await confirm(a);await changed(a);
      check('same-tab unsaved changes during review prevent a stale start without discarding the edit',await a.evaluate(()=>
        !ACTIVE && localStorage.getItem(DRAFT_KEY)===null && getState().plan.sessions[0].exercises[0].sets===3));await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await stage(a);await a.evaluate(()=>{window.__set=Storage.prototype.setItem;
        Storage.prototype.setItem=function(k,v){if(k===DRAFT_KEY)throw new Error('quota');return window.__set.call(this,k,v);};});
      await confirm(a);
      check('a refused draft write keeps the reviewed workout in memory and reports the failure',await a.evaluate(()=>
        !!ACTIVE && DRAFT_STORAGE_FAILED && localStorage.getItem(DRAFT_KEY)===null &&
        !document.querySelector('#storeFlag').hidden && document.querySelector('#storeFlag').textContent.includes(t('workout.draftTitle'))));
      await a.evaluate(()=>{Storage.prototype.setItem=window.__set;window.dispatchEvent(new Event('focus'));});
      await a.waitForFunction(()=>!DRAFT_STORAGE_FAILED && !!localStorage.getItem(DRAFT_KEY));
      check('the same reviewed draft is saved after storage recovers',await a.evaluate(()=>
        JSON.parse(localStorage.getItem(DRAFT_KEY)).startedAt===ACTIVE.startedAt));await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await a.setViewport({width:320,height:760});
      for(const theme of ['dark','paper'])for(const lang of ['en','fr','es','de','it','nl','ar']){
        await a.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('session');},{theme,lang});await stage(a);
        const r=await a.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {
          text:document.querySelector('[data-action-review]').textContent,title:t('workout.stopTitle'),warning:t('workout.stopConfirm'),
          cancel:t('btn.cancel'),focus:document.activeElement?.hasAttribute('data-action-cancel'),doc:document.documentElement.scrollWidth,
          view:innerWidth,scroll:d.scrollWidth,width:d.clientWidth,dir:document.documentElement.dir};});
        check(theme+' / '+lang+': translated stop review focuses Cancel and fits at 320px',r.text.includes(r.title) &&
          r.text.includes(r.warning) && r.text.includes(r.cancel) && r.focus && r.doc<=r.view && r.scroll<=r.width+1 &&
          (lang==='ar'?r.dir==='rtl':r.dir!=='rtl'),JSON.stringify(r));
        await a.keyboard.press('Escape');
      }
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await stage(a);
      if(/^https?:/.test(url))await a.evaluate(async()=>{if(navigator.serviceWorker)await navigator.serviceWorker.ready;});
      await a.setOfflineMode(true);await confirm(a);const draft=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));
      await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot'));
      check('a reviewed stop override remains a recoverable draft after offline reload',await a.evaluate(d=>
        !!d && localStorage.getItem(DRAFT_KEY)===d && ACTIVE?.exercises[0].id==='bb-bench' &&
        ACTIVE.decisionSnapshot?.status==='postpone',draft));await ctx.close();
    }
    check('no native dialogs or uncaught errors in start-review journeys',errors.length===0,errors.join('; '));
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\nStart review: '+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
