/* Chromium historical-session deletion with synthetic logs. The in-page
   confirmation rechecks storage, source identity, edits and the active draft;
   localStorage still cannot provide an atomic compare-and-swap. */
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
async function editor(page){await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-log"]').open=true;});
  await click(page,'[data-act="openSessionEditor"][data-a1="latest"][data-a3="1"]');}
async function stage(page){await click(page,'[data-act="deleteWholeSession"]');
  await page.waitForSelector('[data-act="confirmHistoryDelete"]',{visible:true});}
async function stale(page){await page.waitForFunction(()=>document.getElementById('toast')?.textContent===t('intel.unitEditorStale'),{timeout:10000});}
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
      s.sessions=[{id:'older',date:now-5*86400000,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:40,r:8}]}]},
        {id:'latest',date:now-2*86400000,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:50,r:8}]}]}];
      s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};saveState();});
    await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot'));return {ctx,a};}
  async function second(ctx){const b=await ctx.newPage();await ready(b);return b;}
  try{
    {
      const {ctx,a}=await fresh();await editor(a);await input(a,'#ed_0_w','51');
      const before=await a.evaluate(()=>localStorage.getItem(STORE_KEY));await stage(a);
      const r=await a.evaluate(()=>({focus:document.activeElement?.hasAttribute('data-history-delete-cancel'),
        text:document.querySelector('[data-history-delete-review]').textContent,expected:t('hist.deleteSessionConfirm'),
        value:document.querySelector('#ed_0_w').value}));
      check('the in-page session-delete review states its scope, focuses Cancel and retains pending inputs',
        r.focus && r.text.includes(r.expected) && r.value==='51');
      await a.evaluate(axe.source);const audit=await a.evaluate(async()=>{const a=await axe.run('#sheetHost [role="dialog"]',
        {resultTypes:['violations','incomplete']});return {violations:a.violations.map(v=>v.id),incomplete:a.incomplete.map(v=>v.id)};});
      check('the session-delete review has no automated axe violations; incomplete checks still need human review',
        audit.violations.length===0,JSON.stringify(audit));
      await click(a,'[data-act="cancelHistoryDelete"]');
      const after=await a.evaluate(()=>({raw:localStorage.getItem(STORE_KEY),v:document.querySelector('#ed_0_w').value,
        count:getState().sessions.length}));
      check('cancelling keeps both the saved session and its unsaved editor input',after.raw===before && after.v==='51' && after.count===2);
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await editor(a);await stage(a);
      const other=await b.evaluate(()=>{addSession({id:'other-tab',date:Date.now(),exercises:[]});
        return {saved:!STORAGE_FAILED,raw:localStorage.getItem(STORE_KEY)};});
      await a.waitForFunction(()=>STORE_CONFLICT);await click(a,'[data-act="confirmHistoryDelete"]');await stale(a);
      const r=await a.evaluate(()=>({raw:localStorage.getItem(STORE_KEY),ids:getState().sessions.map(x=>x.id)}));
      check('a cross-tab save during deletion review is not overwritten and the selected workout stays intact',
        other.saved && r.raw===other.raw && JSON.parse(r.raw).sessions.some(x=>x.id==='other-tab') && r.ids.includes('latest'));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await editor(a);await stage(a);
      await b.evaluate(()=>{go('session');startSession('A');});const draft=await b.evaluate(()=>localStorage.getItem(DRAFT_KEY));
      await a.waitForFunction(()=>DRAFT_CONFLICT);await click(a,'[data-act="confirmHistoryDelete"]');await stale(a);
      const r=await a.evaluate(()=>({draft:localStorage.getItem(DRAFT_KEY),ids:getState().sessions.map(x=>x.id)}));
      check('a workout opened in another tab during deletion review is protected',!!draft && r.draft===draft && r.ids.includes('latest'));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await editor(a);await stage(a);await input(a,'#ed_0_w','52');
      const raw=await a.evaluate(()=>localStorage.getItem(STORE_KEY));await click(a,'[data-act="confirmHistoryDelete"]');await stale(a);
      const r=await a.evaluate(()=>({raw:localStorage.getItem(STORE_KEY),v:document.querySelector('#ed_0_w').value,
        ids:getState().sessions.map(x=>x.id)}));
      check('a new unsaved editor value invalidates confirmation without losing that input',r.raw===raw && r.v==='52' && r.ids.includes('latest'));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await editor(a);await stage(a);
      const raw=await a.evaluate(()=>{window.__set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===STORE_KEY)throw new Error('quota');return window.__set.call(this,k,v);};return localStorage.getItem(STORE_KEY);});
      await click(a,'[data-act="confirmHistoryDelete"]');
      const r=await a.evaluate(()=>({raw:localStorage.getItem(STORE_KEY),ids:getState().sessions.map(x=>x.id),failed:STORAGE_FAILED,
        toast:document.getElementById('toast').textContent,expected:t('intel.writeFailed')}));
      check('a failed deletion write restores the in-memory session and keeps the original disk bytes',
        r.raw===raw && r.ids.includes('latest') && r.failed && r.toast===r.expected);
      await a.evaluate(()=>{Storage.prototype.setItem=window.__set;});await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await a.setViewport({width:320,height:760});
      for(const theme of ['dark','paper']) for(const lang of ['en','fr','es','de','it','nl','ar']){
        await a.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);},{theme,lang});await editor(a);await stage(a);
        const r=await a.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {
          text:document.querySelector('[data-history-delete-review]').textContent,expected:t('hist.deleteSessionConfirm'),
          cancel:t('btn.cancel'),focus:document.activeElement?.hasAttribute('data-history-delete-cancel'),
          doc:document.documentElement.scrollWidth,view:innerWidth,scroll:d.scrollWidth,width:d.clientWidth,dir:document.documentElement.dir};});
        check(theme+' / '+lang+': translated delete review fits at 320px and focuses Cancel',
          r.text.includes(r.expected) && r.text.includes(r.cancel) && r.focus && r.doc<=r.view && r.scroll<=r.width+1 &&
          (lang==='ar'?r.dir==='rtl':r.dir!=='rtl'),JSON.stringify(r));
        await click(a,'[data-act="cancelHistoryDelete"]');await click(a,'[data-act="closeSessionEditor"]');
      }
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await editor(a);await stage(a);
      if(/^https?:/.test(url)) await a.evaluate(async()=>{if(navigator.serviceWorker) await navigator.serviceWorker.ready;});
      await a.setOfflineMode(true);await click(a,'[data-act="confirmHistoryDelete"]');
      await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot'));
      const r=await a.evaluate(()=>({s:getState(),disk:JSON.parse(localStorage.getItem(STORE_KEY))}));
      check('an explicitly confirmed deletion persists after offline reload while retaining other sessions',
        r.s.sessions.length===1 && r.s.sessions[0].id==='older' && r.disk.sessions.length===1 && r.disk.sessions[0].id==='older');
      await ctx.close();
    }
    check('no unexpected native dialogs or uncaught errors in history-delete journeys',errors.length===0,errors.join('; '));
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\nHistory delete: '+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
