/* Real Chromium import-review journeys. All logs and files are synthetic.
   ANCESTOR_TEST_TARGET selects an HTTP PWA or the single-file release. */
'use strict';
const fs=require('fs'),os=require('os'),path=require('path'),{pathToFileURL}=require('url');
const puppeteer=require('puppeteer'),axe=require('axe-core'),startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ancestor-import-review-'));
const filename='backup-<img src=x onerror=alert(1)>.json', file=path.join(tmp,filename);
fs.writeFileSync(file,JSON.stringify({version:3,profile:{unit:'kg',name:'Imported'},sessions:[{
  id:'imported',date:1700000000000,exercises:[{id:'bb-bench',sets:[{w:55,r:8}]}]}]}));
let passed=0,failed=0;const errors=[];
function check(name,ok,detail){
  if(ok){passed++;console.log('  PASS  '+name);}
  else {failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}
}
async function click(page,selector){
  const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();
}
async function profileData(page){
  await page.evaluate(()=>{go('profile');document.querySelector('[data-remember="profile-data"]').open=true;});
}
async function review(page){
  const chooser=page.waitForFileChooser({timeout:10000});await click(page,'[data-act="doImport"]');
  await (await chooser).accept([file]);await page.waitForSelector('#sheetHost [data-act="confirmImport"]',{visible:true});
}
async function waitMessage(page,key){
  await page.waitForFunction(k=>document.getElementById('toast')?.textContent===t(k),{timeout:10000},key);
}
(async()=>{
  const server=target?null:await startServer();
  const url=target?(/^https?:\/\//.test(target)?target:pathToFileURL(path.resolve(target)).href):`http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  async function ready(page){
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport({width:390,height:844});await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
  }
  async function fresh(){
    const ctx=await browser.createBrowserContext(),a=await ctx.newPage();await ready(a);
    await a.evaluate(()=>{
      chooseLang('en');finishOnboarding();const s=getState();s.profile.unit='kg';
      s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};
      addSession({id:'before',name:'Before',date:Date.now()-86400000,exercises:[]});
    });
    return {ctx,a};
  }
  async function second(ctx){const b=await ctx.newPage();await ready(b);return b;}
  try{
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await profileData(a);await review(a);
      let r=await a.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {
        focus:document.activeElement?.hasAttribute('data-import-cancel'),description:d.getAttribute('aria-describedby'),
        text:d.textContent,selected:t('data.importSelected',{name:'backup-<img src=x onerror=alert(1)>.json'}),
        child:d.querySelector('img'),before:localStorage.getItem(STORE_KEY)};});
      check('the real file picker opens a labelled, cancel-focused review and escapes the file name',
        r.focus && r.description==='import-confirm-copy' && r.text.includes(r.selected) && !r.child);
      await a.evaluate(axe.source);
      const audit=await a.evaluate(async()=>{const a=await axe.run('#sheetHost [role="dialog"]',{resultTypes:['violations','incomplete']});
        return {violations:a.violations.map(x=>x.id),incomplete:a.incomplete.map(x=>x.id)};});
      check('the import review has no automated axe violations; incomplete results still require human review',
        audit.violations.length===0,JSON.stringify(audit));
      const other=await b.evaluate(()=>{addSession({id:'other-tab',name:'Other',date:Date.now(),exercises:[]});
        return {saved:!STORAGE_FAILED,raw:localStorage.getItem(STORE_KEY)};});
      await a.waitForFunction(()=>getState().sessions.some(x=>x.id==='other-tab') || STORE_CONFLICT);
      await click(a,'#sheetHost [data-act="confirmImport"]');await waitMessage(a,'data.importChanged');
      r=await a.evaluate(()=>({raw:localStorage.getItem(STORE_KEY),s:getState(),open:!!document.querySelector('#sheetHost [role="dialog"]')}));
      check('a save from another tab during review is retained instead of being replaced by the import',
        other.saved && r.raw===other.raw && JSON.parse(r.raw).sessions.some(x=>x.id==='other-tab') &&
        !r.s.sessions.some(x=>x.id==='imported') && !r.open);
      await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot'));await profileData(a);await review(a);
      await click(a,'#sheetHost [data-act="confirmImport"]');
      r=await a.evaluate(()=>({s:getState(),raw:JSON.parse(localStorage.getItem(STORE_KEY))}));
      check('after reviewing the newer log and selecting the file again, a fresh confirmation can import it',
        r.s.sessions[0].id==='imported' && r.raw.sessions[0].id==='imported' && r.s.profile.name==='Imported');
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh(),b=await second(ctx);await profileData(a);await review(a);
      await b.evaluate(()=>{go('session');startSession('A');});
      const draft=await b.evaluate(()=>localStorage.getItem(DRAFT_KEY));await a.waitForFunction(()=>DRAFT_CONFLICT);
      const old=await b.evaluate(()=>localStorage.getItem(STORE_KEY));
      await click(a,'#sheetHost [data-act="confirmImport"]');await waitMessage(a,'data.importChanged');
      const r=await a.evaluate(()=>({draft:localStorage.getItem(DRAFT_KEY),raw:localStorage.getItem(STORE_KEY),s:getState()}));
      check('a workout started in another tab during review blocks replacement and preserves the protected draft',
        !!draft && r.draft===draft && r.raw===old && !r.s.sessions.some(x=>x.id==='imported'));
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await profileData(a);await review(a);
      const old=await a.evaluate(()=>{const raw=localStorage.getItem(STORE_KEY);getState().profile.name='Unsaved in this tab';return raw;});
      await click(a,'#sheetHost [data-act="confirmImport"]');await waitMessage(a,'data.importChanged');
      const r=await a.evaluate(()=>({name:getState().profile.name,raw:localStorage.getItem(STORE_KEY)}));
      check('a same-tab in-memory edit during review also blocks replacement without discarding that edit',
        r.name==='Unsaved in this tab' && r.raw===old);
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();
      const r=await a.evaluate(()=>{const old=localStorage.getItem(STORE_KEY),draft='{"startedAt":123,"exercises":[]}';
        localStorage.setItem(DRAFT_KEY,draft);let code='';
        try{importJSON(JSON.stringify({version:3,profile:{unit:'kg'},sessions:[]}));}catch(e){code=e.code;}
        return {code,raw:localStorage.getItem(STORE_KEY),old,draft:localStorage.getItem(DRAFT_KEY),expected:draft,conflict:DRAFT_CONFLICT};});
      check('the core import guard rechecks a newly appeared draft even before any storage event',
        r.code==='unsaved' && r.raw===r.old && r.draft===r.expected && r.conflict);
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await profileData(a);
      await a.evaluate(()=>{window.__readText=FileReader.prototype.readAsText;
        FileReader.prototype.readAsText=function(f){window.__heldReader=this;window.__heldFile=f;};});
      const chooser=a.waitForFileChooser({timeout:10000});await click(a,'[data-act="doImport"]');await (await chooser).accept([file]);
      await a.waitForFunction(()=>!!window.__heldReader);const old=await a.evaluate(()=>localStorage.getItem(STORE_KEY));
      await a.evaluate(()=>{go('home');window.__readText.call(window.__heldReader,window.__heldFile);});await waitMessage(a,'data.importChanged');
      const r=await a.evaluate(()=>({raw:localStorage.getItem(STORE_KEY),review:!!document.querySelector('#sheetHost [data-act="confirmImport"]')}));
      check('a delayed file read cannot open a destructive review after the person navigates away',r.raw===old && !r.review);
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await a.setViewport({width:320,height:760});
      for(const theme of ['dark','paper']) for(const lang of ['en','fr','es','de','it','nl','ar']){
        await a.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('profile');
          document.querySelector('[data-remember="profile-data"]').open=true;},{theme,lang});
        await review(a);
        const r=await a.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {
          text:d.textContent,warning:t('data.importConfirm'),selected:t('data.importSelected',{name:'backup-<img src=x onerror=alert(1)>.json'}),
          cancel:t('btn.cancel'),focus:document.activeElement?.hasAttribute('data-import-cancel'),
          doc:document.documentElement.scrollWidth,view:innerWidth,scroll:d.scrollWidth,width:d.clientWidth,dir:document.documentElement.dir};});
        check(theme+' / '+lang+': the translated review fits at 320px with keyboard focus',
          r.text.replace(/\s+/g,' ').includes(r.warning.replace(/\s+/g,' ').trim()) && r.text.includes(r.selected) &&
          r.text.includes(r.cancel) && r.focus && r.doc<=r.view && r.scroll<=r.width+1 &&
          (lang==='ar'?r.dir==='rtl':r.dir!=='rtl'),JSON.stringify(r));
        await a.keyboard.press('Escape');
      }
      await ctx.close();
    }
    {
      const {ctx,a}=await fresh();await profileData(a);
      if(/^https?:/.test(url)) await a.evaluate(async()=>{if(navigator.serviceWorker) await navigator.serviceWorker.ready;});
      await a.setOfflineMode(true);await review(a);await click(a,'#sheetHost [data-act="confirmImport"]');
      await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot'));
      const r=await a.evaluate(()=>({s:getState(),raw:JSON.parse(localStorage.getItem(STORE_KEY))}));
      check('a deliberately confirmed import remains available after an offline reload',
        r.s.profile.name==='Imported' && r.s.sessions[0].id==='imported' && r.raw.sessions[0].id==='imported');
      await ctx.close();
    }
    check('no uncaught browser errors in import-review journeys',errors.length===0,errors.join('; '));
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(tmp,{recursive:true,force:true});}
  console.log('\nImport review: '+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
