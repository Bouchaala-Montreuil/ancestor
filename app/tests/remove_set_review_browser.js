/* Chromium regression for deleting a set containing user input. Records are
   synthetic; localStorage freshness checks are not atomic across tabs. */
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
async function stage(page){await page.evaluate(()=>{document.querySelector('.ex-block .setcard .set-opts').open=true;});
  await click(page,'[data-act="removeSet"][data-a1="0"][data-a2="0"]');
  await page.waitForSelector('[data-act="confirmActionReview"]',{visible:true});}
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
  try{
    {
      const {ctx,a}=await fresh(),raw=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));await stage(a);
      const r=await a.evaluate(()=>({text:document.querySelector('[data-action-review]').textContent,
        expected:t('workout.removeConfirm'),focus:document.activeElement?.hasAttribute('data-action-cancel'),
        n:ACTIVE.exercises[0].sets.length,first:ACTIVE.exercises[0].sets[0]}));
      check('the review names the consequence, focuses Cancel and keeps the logged set pending',
        r.text.includes(r.expected) && r.focus && r.n===2 && r.first.w==='60' && r.first.committed);
      await a.evaluate(axe.source);const audit=await a.evaluate(async()=>{const r=await axe.run('#sheetHost [role="dialog"]',
        {resultTypes:['violations','incomplete']});return {violations:r.violations.map(x=>x.id),incomplete:r.incomplete.map(x=>x.id)};});
      check('the removal review has no automated axe violations; incomplete results need human review',audit.violations.length===0,JSON.stringify(audit));
      await a.keyboard.press('Escape');
      check('Escape cancels removal, restores focus and retains the exact draft',await a.evaluate(old=>
        !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.getAttribute('data-act')==='removeSet' &&
        ACTIVE.exercises[0].sets.length===2 && localStorage.getItem(DRAFT_KEY)===old,raw));
      await stage(a);await click(a,'[data-act="cancelActionReview"]');
      check('Cancel also preserves the set and its saved bytes',await a.evaluate(old=>
        ACTIVE.exercises[0].sets.length===2 && localStorage.getItem(DRAFT_KEY)===old,raw));await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await stage(a);
      await input(b,'#sf_0_1_load','75');await input(b,'#sf_0_1_reps','5');
      const other=await b.evaluate(()=>({ok:!DRAFT_STORAGE_FAILED,raw:localStorage.getItem(DRAFT_KEY)}));
      await a.waitForFunction(()=>DRAFT_CONFLICT);await click(a,'[data-act="confirmActionReview"]');await changed(a);
      check('a real second-tab set saved during review is not overwritten by removing the first set',await a.evaluate(o=>{
        const draft=JSON.parse(localStorage.getItem(DRAFT_KEY));return o.ok && localStorage.getItem(DRAFT_KEY)===o.raw &&
          draft.exercises[0].sets.length===2 && draft.exercises[0].sets[0].w==='60' &&
          draft.exercises[0].sets[1].w==='75' && draft.exercises[0].sets[1].r==='5' && ACTIVE.exercises[0].sets.length===2;},other));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await stage(a);
      const other=await b.evaluate(()=>{addSession({id:'other-log',date:Date.now(),exercises:[]});
        return {ok:!STORAGE_FAILED,raw:localStorage.getItem(STORE_KEY)};});
      await a.waitForFunction(()=>getState().sessions.some(x=>x.id==='other-log') || STORE_CONFLICT);
      await click(a,'[data-act="confirmActionReview"]');await changed(a);
      check('a newer second-tab history save invalidates the removal without erasing it or the active set',await a.evaluate(o=>
        o.ok && localStorage.getItem(STORE_KEY)===o.raw && JSON.parse(o.raw).sessions.some(x=>x.id==='other-log') &&
        ACTIVE.exercises[0].sets.length===2,other));await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await stage(a);await a.evaluate(()=>setVal(0,1,'w','77'));
      const raw=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));await click(a,'[data-act="confirmActionReview"]');await changed(a);
      check('a changed same-tab input invalidates the review without losing that input',await a.evaluate(old=>
        localStorage.getItem(DRAFT_KEY)===old && ACTIVE.exercises[0].sets.length===2 && ACTIVE.exercises[0].sets[1].w==='77',raw));await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await stage(a);
      const raw=await a.evaluate(()=>{window.__set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===DRAFT_KEY)throw new Error('quota');return window.__set.call(this,k,v);};return localStorage.getItem(DRAFT_KEY);});
      await click(a,'[data-act="confirmActionReview"]');
      check('a refused draft write leaves the original saved draft intact and visibly marks the in-memory removal unsaved',await a.evaluate(old=>
        localStorage.getItem(DRAFT_KEY)===old && JSON.parse(old).exercises[0].sets.length===2 && ACTIVE.exercises[0].sets.length===1 &&
        DRAFT_STORAGE_FAILED && !document.getElementById('storeFlag').hidden &&
        document.getElementById('storeFlag').textContent.includes(t('workout.draftTitle')),raw));
      await a.evaluate(()=>{Storage.prototype.setItem=window.__set;window.dispatchEvent(new Event('focus'));});
      await a.waitForFunction(()=>!DRAFT_STORAGE_FAILED);
      check('after storage recovers, the explicitly reviewed removal is persisted once',await a.evaluate(()=>{
        const d=JSON.parse(localStorage.getItem(DRAFT_KEY));return d.exercises[0].sets.length===1 &&
          JSON.stringify(d)===JSON.stringify(ACTIVE);}));await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await a.setViewport({width:320,height:760});
      for(const theme of ['dark','paper'])for(const lang of ['en','fr','es','de','it','nl','ar']){
        await a.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('session');},{theme,lang});await stage(a);
        const r=await a.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {
          text:document.querySelector('[data-action-review]').textContent,expected:t('workout.removeConfirm'),cancel:t('btn.cancel'),
          focus:document.activeElement?.hasAttribute('data-action-cancel'),doc:document.documentElement.scrollWidth,view:innerWidth,
          scroll:d.scrollWidth,width:d.clientWidth,dir:document.documentElement.dir};});
        check(theme+' / '+lang+': translated set review fits at 320px and focuses Cancel',r.text.includes(r.expected) && r.text.includes(r.cancel) &&
          r.focus && r.doc<=r.view && r.scroll<=r.width+1 && (lang==='ar'?r.dir==='rtl':r.dir!=='rtl'),JSON.stringify(r));
        await a.keyboard.press('Escape');
      }
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await stage(a);
      if(/^https?:/.test(url))await a.evaluate(async()=>{if(navigator.serviceWorker)await navigator.serviceWorker.ready;});
      await a.setOfflineMode(true);await click(a,'[data-act="confirmActionReview"]');
      const raw=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));await a.reload({waitUntil:'load'});
      await a.waitForFunction(()=>!document.getElementById('appBoot'));
      check('the confirmed removal survives offline reload and retains the original working-set target',await a.evaluate(old=>{
        const e=ACTIVE?.exercises[0];return !!old && localStorage.getItem(DRAFT_KEY)===old && e?.sets.length===1 && e.plan.sets===2;},raw));
      await ctx.close();
    }
    check('no native dialogs or uncaught errors in set-removal reviews',errors.length===0,errors.join('; '));
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\nSet removal review: '+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
