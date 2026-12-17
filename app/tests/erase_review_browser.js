/* Chromium two-step erase review, including changes while it is open.
   All records are synthetic; localStorage checks cannot be atomic across tabs. */
'use strict';
const path=require('path'),{pathToFileURL}=require('url'),puppeteer=require('puppeteer'),axe=require('axe-core');
const startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;
let passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){
  const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();
}
async function profileData(page){await page.evaluate(()=>{go('profile');document.querySelector('[data-remember="profile-data"]').open=true;});}
async function first(page){await click(page,'[data-act="doErase"]');await page.waitForSelector('#sheetHost [data-act="advanceErase"]',{visible:true});}
async function next(page){await click(page,'#sheetHost [data-act="advanceErase"]');await page.waitForSelector('#sheetHost [data-act="confirmErase"]',{visible:true});}
async function changed(page){await page.waitForFunction(()=>document.getElementById('toast')?.textContent===t('data.eraseChanged'),{timeout:10000});}
(async()=>{
  const server=target?null:await startServer();
  const url=target?(/^https?:\/\//.test(target)?target:pathToFileURL(path.resolve(target)).href):`http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  async function ready(page){
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',async d=>{errors.push('unexpected native dialog: '+d.type());await d.dismiss();});
    await page.setViewport({width:390,height:844});await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
  }
  async function fresh(){
    const ctx=await browser.createBrowserContext(),a=await ctx.newPage();await ready(a);
    await a.evaluate(()=>{chooseLang('en');finishOnboarding();const s=getState();s.profile.unit='kg';
      s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};
      addSession({id:'before',name:'Before',date:Date.now()-86400000,exercises:[]});});
    return {ctx,a};
  }
  async function second(ctx){const b=await ctx.newPage();await ready(b);return b;}
  try{
    {
      const {ctx,a}=await fresh();await profileData(a);const before=await a.evaluate(()=>localStorage.getItem(STORE_KEY));await first(a);
      let r=await a.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {
        text:d.textContent,warning:t('you.erase.warn'),focus:document.activeElement?.hasAttribute('data-erase-cancel'),
        desc:d.getAttribute('aria-describedby')};});
      check('first erase step describes the irreversible scope and focuses Cancel',
        r.text.includes(r.warning) && r.focus && r.desc==='erase-confirm-copy');
      await a.evaluate(axe.source);const audit=await a.evaluate(async()=>{const r=await axe.run('#sheetHost [role="dialog"]',
        {resultTypes:['violations','incomplete']});return {violations:r.violations.map(x=>x.id),incomplete:r.incomplete.map(x=>x.id)};});
      check('the first erase review has no automated axe violations; incomplete checks require human review',audit.violations.length===0,JSON.stringify(audit));
      await a.keyboard.press('Escape');
      check('Escape at the first step keeps the original log',await a.evaluate(old=>!document.querySelector('#sheetHost [role="dialog"]') &&
        localStorage.getItem(STORE_KEY)===old,before));
      await first(a);await next(a);
      r=await a.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
        sure:t('dlg.confirm'),focus:document.activeElement?.hasAttribute('data-erase-cancel')}));
      check('the second erase step remains explicit and focuses Cancel',r.text.includes(r.sure) && r.focus);
      await a.keyboard.press('Escape');
      check('Escape at the second step also keeps the original log',await a.evaluate(old=>localStorage.getItem(STORE_KEY)===old,before));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await profileData(a);await first(a);
      const other=await b.evaluate(()=>{addSession({id:'other-before-step-two',date:Date.now(),exercises:[]});
        return {saved:!STORAGE_FAILED,raw:localStorage.getItem(STORE_KEY)};});
      await a.waitForFunction(()=>getState().sessions.some(x=>x.id==='other-before-step-two') || STORE_CONFLICT);
      await click(a,'#sheetHost [data-act="advanceErase"]');await changed(a);
      const r=await a.evaluate(()=>({raw:localStorage.getItem(STORE_KEY),review:!!document.querySelector('#sheetHost [role="dialog"]')}));
      check('a different tab saving before the second erase step invalidates the review without deleting its log',
        other.saved && r.raw===other.raw && JSON.parse(r.raw).sessions.some(x=>x.id==='other-before-step-two') && !r.review);
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await profileData(a);await first(a);await next(a);
      const other=await b.evaluate(()=>{addSession({id:'other-after-step-two',date:Date.now(),exercises:[]});
        return {saved:!STORAGE_FAILED,raw:localStorage.getItem(STORE_KEY)};});
      await a.waitForFunction(()=>getState().sessions.some(x=>x.id==='other-after-step-two') || STORE_CONFLICT);
      await click(a,'#sheetHost [data-act="confirmErase"]');await changed(a);
      const r=await a.evaluate(()=>({raw:localStorage.getItem(STORE_KEY),view:VIEW}));
      check('a different tab saving after the second erase step invalidates final confirmation',
        other.saved && r.raw===other.raw && JSON.parse(r.raw).sessions.some(x=>x.id==='other-after-step-two') && r.view==='profile');
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await profileData(a);await first(a);await next(a);
      await b.evaluate(()=>{go('session');startSession('A');});
      const draft=await b.evaluate(()=>localStorage.getItem(DRAFT_KEY)),raw=await b.evaluate(()=>localStorage.getItem(STORE_KEY));
      await a.waitForFunction(()=>DRAFT_CONFLICT);await click(a,'#sheetHost [data-act="confirmErase"]');await changed(a);
      const r=await a.evaluate(()=>({draft:localStorage.getItem(DRAFT_KEY),raw:localStorage.getItem(STORE_KEY)}));
      check('a different tab starting a workout during confirmation preserves both draft and log',!!draft && r.draft===draft && r.raw===raw);
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await profileData(a);await first(a);await next(a);
      const raw=await b.evaluate(()=>{localStorage.setItem(STORE_KEY+'.damaged.new','unreadable but valuable');return localStorage.getItem(STORE_KEY);});
      await click(a,'#sheetHost [data-act="confirmErase"]');await changed(a);
      const r=await a.evaluate(()=>({archive:localStorage.getItem(STORE_KEY+'.damaged.new'),raw:localStorage.getItem(STORE_KEY)}));
      check('a newly archived damaged record also invalidates erasure even without a main-key storage event',
        r.archive==='unreadable but valuable' && r.raw===raw);
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await profileData(a);await first(a);await next(a);
      const raw=await a.evaluate(()=>{const r=localStorage.getItem(STORE_KEY);getState().profile.name='unsaved';return r;});
      await click(a,'#sheetHost [data-act="confirmErase"]');await changed(a);
      const r=await a.evaluate(()=>({raw:localStorage.getItem(STORE_KEY),name:getState().profile.name}));
      check('a same-tab unsaved edit during confirmation is not discarded',r.raw===raw && r.name==='unsaved');
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await profileData(a);
      const before=await a.evaluate(()=>{const raw=localStorage.getItem(STORE_KEY);window.__get=Storage.prototype.getItem;
        Storage.prototype.getItem=function(){throw new Error('read blocked');};return raw;});
      await click(a,'[data-act="doErase"]');
      await a.evaluate(()=>{Storage.prototype.getItem=window.__get;});
      const r=await a.evaluate(()=>({raw:localStorage.getItem(STORE_KEY),toast:document.getElementById('toast').textContent,
        expected:t('data.eraseFailed'),review:!!document.querySelector('#sheetHost [role="dialog"]')}));
      check('unreadable storage prevents erasure before any confirmation or deletion',r.raw===before && r.toast===r.expected && !r.review);
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await a.setViewport({width:320,height:760});
      for(const theme of ['dark','paper']) for(const lang of ['en','fr','es','de','it','nl','ar']){
        await a.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('profile');
          document.querySelector('[data-remember="profile-data"]').open=true;},{theme,lang});
        const before=await a.evaluate(()=>localStorage.getItem(STORE_KEY));await first(a);
        const one=await a.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {
          text:d.textContent,warning:t('you.erase.warn'),focus:document.activeElement?.hasAttribute('data-erase-cancel'),
          doc:document.documentElement.scrollWidth,view:innerWidth,scroll:d.scrollWidth,width:d.clientWidth,dir:document.documentElement.dir};});
        await next(a);
        const two=await a.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
          sure:t('dlg.confirm'),focus:document.activeElement?.hasAttribute('data-erase-cancel')}));
        await a.keyboard.press('Escape');
        check(theme+' / '+lang+': both translated erase steps fit at 320px and cancel without deletion',
          one.text.includes(one.warning) && one.focus && one.doc<=one.view && one.scroll<=one.width+1 &&
          (lang==='ar'?one.dir==='rtl':one.dir!=='rtl') && two.text.includes(two.sure) && two.focus &&
          await a.evaluate(raw=>localStorage.getItem(STORE_KEY)===raw,before),JSON.stringify({one,two}));
      }
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await profileData(a);
      if(/^https?:/.test(url)) await a.evaluate(async()=>{if(navigator.serviceWorker) await navigator.serviceWorker.ready;});
      await a.setOfflineMode(true);await first(a);await next(a);await click(a,'#sheetHost [data-act="confirmErase"]');
      await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot'));
      const r=await a.evaluate(()=>({raw:localStorage.getItem(STORE_KEY),draft:localStorage.getItem(DRAFT_KEY),onboarded:getState().onboarded}));
      check('two fresh confirmations erase the saved log offline and it stays erased after offline reload',
        r.raw===null && r.draft===null && !r.onboarded);
      await ctx.close();
    }
    check('no unexpected native dialogs or uncaught browser errors in erase-review journeys',errors.length===0,errors.join('; '));
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\nErase review: '+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
