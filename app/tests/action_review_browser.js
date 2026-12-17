/* Chromium tests for in-page intelligence-action reviews. The data are
   synthetic. Freshness checks reduce stale writes but localStorage has no atomic
   compare-and-swap, so they cannot rule out every simultaneous write. */
'use strict';
const path=require('path'),{pathToFileURL}=require('url'),puppeteer=require('puppeteer'),axe=require('axe-core');
const startServer=require('./static_server'),target=process.env.ANCESTOR_TEST_TARGET;
let passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function input(page,selector,value){await page.waitForSelector(selector,{visible:true});
  await page.$eval(selector,(n,v)=>{n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));},value);}
async function nutrition(page){await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});
  await click(page,'[data-act="openIntelNutrition"]');}
async function stageDelete(page){await click(page,'[data-act="deleteIntelEntry"][data-a1="nutrition"]');
  await page.waitForSelector('[data-act="confirmActionReview"]',{visible:true});}
async function stageReplace(page){await click(page,'[data-act="saveIntelNutrition"]');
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
    await a.evaluate(()=>{chooseLang('en');finishOnboarding();const s=getState(),now=Date.now();s.profile.unit='kg';
      s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};
      s.sessions=[{id:'before',date:now-86400000,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:40,r:8}]}]}];
      s.intelligence=Object.assign({},s.intelligence,{nutrition:[{id:'today',day:dateKey(now),date:startOfDay(now),protein:100,water:2}]});saveState();});
    await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot'));return {ctx,a};}
  async function second(ctx){const b=await ctx.newPage();await ready(b);return b;}
  try{
    {
      const {ctx,a}=await fresh();await nutrition(a);await input(a,'#intel_n_protein','120');
      const raw=await a.evaluate(()=>localStorage.getItem(STORE_KEY));await stageDelete(a);
      const r=await a.evaluate(()=>({text:document.querySelector('[data-action-review]').textContent,expected:t('intel.deleteConfirm'),
        focused:document.activeElement?.hasAttribute('data-action-cancel'),value:document.querySelector('#intel_n_protein').value}));
      check('the deletion review explains its scope, focuses Cancel and preserves unsaved nutrition inputs',r.text.includes(r.expected) && r.focused && r.value==='120');
      await a.evaluate(axe.source);const audit=await a.evaluate(async()=>{const x=await axe.run('#sheetHost [role="dialog"]',
        {resultTypes:['violations','incomplete']});return {violations:x.violations.map(v=>v.id),incomplete:x.incomplete.map(v=>v.id)};});
      check('the in-page review has no automated axe violations; incomplete checks need human review',audit.violations.length===0,JSON.stringify(audit));
      await a.keyboard.press('Escape');
      check('Escape dismisses only the review, returns focus and retains the pending form and saved record',await a.evaluate(old=>
        !document.querySelector('[data-action-review]') && !!document.querySelector('#sheetHost [role="dialog"]') &&
        document.activeElement?.getAttribute('data-act')==='deleteIntelEntry' && document.querySelector('#intel_n_protein').value==='120' &&
        localStorage.getItem(STORE_KEY)===old && getState().intelligence.nutrition.length===1,raw));
      await stageDelete(a);await click(a,'[data-act="cancelActionReview"]');
      check('the Cancel button also leaves the form and stored record unchanged',await a.evaluate(old=>
        !document.querySelector('[data-action-review]') && document.querySelector('#intel_n_protein').value==='120' &&
        localStorage.getItem(STORE_KEY)===old,raw));await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await nutrition(a);await stageDelete(a);
      const other=await b.evaluate(()=>{addSession({id:'other-tab',date:Date.now(),exercises:[]});
        return {saved:!STORAGE_FAILED,raw:localStorage.getItem(STORE_KEY)};});
      await a.waitForFunction(()=>getState().sessions.some(x=>x.id==='other-tab') || STORE_CONFLICT);
      await click(a,'[data-act="confirmActionReview"]');await changed(a);
      const r=await a.evaluate(()=>({raw:localStorage.getItem(STORE_KEY),foods:getState().intelligence.nutrition.length}));
      check('a real second-tab workout save during deletion review is not overwritten',
        other.saved && r.raw===other.raw && JSON.parse(r.raw).sessions.some(x=>x.id==='other-tab') && r.foods===1);
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await nutrition(a);await stageDelete(a);
      await b.evaluate(()=>{go('session');startSession('A');});const draft=await b.evaluate(()=>localStorage.getItem(DRAFT_KEY));
      await a.waitForFunction(()=>DRAFT_CONFLICT);await click(a,'[data-act="confirmActionReview"]');await changed(a);
      check('a workout started in another tab during review protects its draft and the selected record',await a.evaluate(d=>
        !!d && localStorage.getItem(DRAFT_KEY)===d && getState().intelligence.nutrition.length===1,draft));await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await nutrition(a);await stageDelete(a);const raw=await a.evaluate(()=>localStorage.getItem(STORE_KEY));
      await input(a,'#intel_n_protein','130');await click(a,'[data-act="confirmActionReview"]');await changed(a);
      check('changing a pending input during review invalidates deletion without losing the typed value',await a.evaluate(old=>
        localStorage.getItem(STORE_KEY)===old && document.querySelector('#intel_n_protein').value==='130' &&
        getState().intelligence.nutrition.length===1,raw));await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await nutrition(a);
      const other=await b.evaluate(()=>{getState().intelligence.nutrition[0].protein=145;saveState();return localStorage.getItem(STORE_KEY);});
      await a.waitForFunction(()=>getState().intelligence.nutrition[0].protein===145);
      await click(a,'[data-act="deleteIntelEntry"][data-a1="nutrition"]');
      check('a stale displayed delete control cannot target a record edited in another tab',await a.evaluate(old=>
        !document.querySelector('[data-action-review]') && localStorage.getItem(STORE_KEY)===old &&
        getState().intelligence.nutrition[0].protein===145 && document.getElementById('toast').textContent===t('intel.invalid'),other));
      await input(a,'#intel_n_protein','150');await click(a,'[data-act="saveIntelNutrition"]');await changed(a);
      check('a stale nutrition form cannot replace an unseen edit and retains the typed replacement',await a.evaluate(old=>
        !document.querySelector('[data-action-review]') && localStorage.getItem(STORE_KEY)===old &&
        getState().intelligence.nutrition[0].protein===145 && document.querySelector('#intel_n_protein').value==='150',other));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await nutrition(a);await input(a,'#intel_n_protein','155');await stageReplace(a);
      const other=await b.evaluate(()=>{addSession({id:'during-replacement',date:Date.now(),exercises:[]});return localStorage.getItem(STORE_KEY);});
      await a.waitForFunction(()=>getState().sessions.some(x=>x.id==='during-replacement') || STORE_CONFLICT);
      await click(a,'[data-act="confirmActionReview"]');await changed(a);
      check('a second-tab workout saved during replacement review survives, as does the pending input',await a.evaluate(old=>
        localStorage.getItem(STORE_KEY)===old && JSON.parse(old).sessions.some(x=>x.id==='during-replacement') &&
        getState().intelligence.nutrition[0].protein===100 && document.querySelector('#intel_n_protein').value==='155',other));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();
      await a.evaluate(()=>{const s=getState();s.sessions[0].decisionSnapshot={responseProfile:{items:[]}};
        s.intelligence.responseProfileEnabled=true;saveState();openIntelResponse();});
      const b=await second(ctx);
      const other=await b.evaluate(()=>{addSession({id:'new-copy',date:Date.now(),exercises:[],
        decisionSnapshot:{responseProfile:{items:[]}}});return localStorage.getItem(STORE_KEY);});
      await a.waitForFunction(()=>getState().sessions.some(x=>x.id==='new-copy') || STORE_CONFLICT);
      await click(a,'[data-act="clearIntelResponse"]');await changed(a);
      check('an outdated clear-copies control does not delete newly saved response snapshots',await a.evaluate(old=>{
        const s=getState();return localStorage.getItem(STORE_KEY)===old && !document.querySelector('[data-action-review]') &&
          s.intelligence.responseProfileEnabled && s.sessions.filter(x=>x.decisionSnapshot?.responseProfile).length===2;},other));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await a.evaluate(()=>{getState().intelligence.lighterWeeks=[{id:'review',exerciseId:'bb-bench'}];
        saveState();openIntelLighter('A');});const b=await second(ctx);
      const other=await b.evaluate(()=>{getState().intelligence.lighterWeeks[0].note='edited elsewhere';saveState();return localStorage.getItem(STORE_KEY);});
      await a.waitForFunction(()=>getState().intelligence.lighterWeeks[0].note==='edited elsewhere');
      await click(a,'[data-act="deleteIntelLighter"]');
      check('an outdated lighter-week delete control cannot target a changed review',await a.evaluate(old=>
        localStorage.getItem(STORE_KEY)===old && getState().intelligence.lighterWeeks[0].note==='edited elsewhere' &&
        !document.querySelector('[data-action-review]') && document.getElementById('toast').textContent===t('intel.invalid'),other));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await nutrition(a);await stageDelete(a);
      const raw=await a.evaluate(()=>{window.__set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===STORE_KEY)throw new Error('quota');return window.__set.call(this,k,v);};return localStorage.getItem(STORE_KEY);});
      await click(a,'[data-act="confirmActionReview"]');
      check('a refused delete rolls back the in-memory change and retains the original disk bytes',await a.evaluate(old=>
        localStorage.getItem(STORE_KEY)===old && getState().intelligence.nutrition[0].protein===100 && STORAGE_FAILED &&
        document.getElementById('toast').textContent===t('intel.writeFailed'),raw));
      await a.evaluate(()=>{Storage.prototype.setItem=window.__set;});await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await nutrition(a);await input(a,'#intel_n_protein','160');await stageReplace(a);
      const raw=await a.evaluate(()=>{window.__set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===STORE_KEY)throw new Error('quota');return window.__set.call(this,k,v);};return localStorage.getItem(STORE_KEY);});
      await click(a,'[data-act="confirmActionReview"]');
      check('a refused replacement rolls back the record and keeps the user’s unsaved value',await a.evaluate(old=>
        localStorage.getItem(STORE_KEY)===old && getState().intelligence.nutrition[0].protein===100 &&
        document.querySelector('#intel_n_protein').value==='160' && STORAGE_FAILED &&
        document.getElementById('toast').textContent===t('intel.writeFailed'),raw));
      await a.evaluate(()=>{Storage.prototype.setItem=window.__set;window.dispatchEvent(new Event('focus'));});
      await a.waitForFunction(()=>!STORAGE_FAILED);await stageReplace(a);await click(a,'[data-act="confirmActionReview"]');
      check('after storage recovery a newly reviewed replacement commits once and removes blank fields',await a.evaluate(()=>{
        const n=getState().intelligence.nutrition;return n.length===1 && n[0].protein===160 && !('water' in n[0]) &&
          JSON.parse(localStorage.getItem(STORE_KEY)).intelligence.nutrition[0].protein===160;}));await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await a.setViewport({width:320,height:760});
      for(const theme of ['dark','paper'])for(const lang of ['en','fr','es','de','it','nl','ar']){
        await a.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);},{theme,lang});await nutrition(a);await stageDelete(a);
        const r=await a.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {
          text:document.querySelector('[data-action-review]').textContent,expected:t('intel.deleteConfirm'),cancel:t('btn.cancel'),
          focused:document.activeElement?.hasAttribute('data-action-cancel'),doc:document.documentElement.scrollWidth,view:innerWidth,
          scroll:d.scrollWidth,width:d.clientWidth,dir:document.documentElement.dir};});
        check(theme+' / '+lang+': review is translated, focuses Cancel and fits at 320px',r.text.includes(r.expected) &&
          r.text.includes(r.cancel) && r.focused && r.doc<=r.view && r.scroll<=r.width+1 &&
          (lang==='ar'?r.dir==='rtl':r.dir!=='rtl'),JSON.stringify(r));
        await click(a,'[data-act="cancelActionReview"]');await click(a,'#sheetHost [data-act="closeSheet"]');
      }
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await nutrition(a);await input(a,'#intel_n_protein','170');await stageReplace(a);
      if(/^https?:/.test(url)) await a.evaluate(async()=>{if(navigator.serviceWorker) await navigator.serviceWorker.ready;});
      await a.setOfflineMode(true);await click(a,'[data-act="confirmActionReview"]');
      await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot'));
      check('a reviewed replacement persists across an offline reload without changing the workout log',await a.evaluate(()=>{
        const s=getState(),disk=JSON.parse(localStorage.getItem(STORE_KEY));return s.intelligence.nutrition.length===1 &&
          s.intelligence.nutrition[0].protein===170 && !('water' in s.intelligence.nutrition[0]) &&
          disk.intelligence.nutrition[0].protein===170 && s.sessions.length===1 && s.sessions[0].id==='before';}));
      await nutrition(a);await stageDelete(a);await click(a,'[data-act="confirmActionReview"]');await a.reload({waitUntil:'load'});
      await a.waitForFunction(()=>!document.getElementById('appBoot'));
      check('a reviewed deletion also persists offline and leaves the workout intact',await a.evaluate(()=>
        getState().intelligence.nutrition.length===0 && getState().sessions.length===1 && getState().sessions[0].id==='before'));
      await ctx.close();
    }
    check('the review journeys raised no native dialogs or uncaught errors',errors.length===0,errors.join('; '));
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\nAction review: '+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
