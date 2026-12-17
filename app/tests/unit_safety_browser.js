/* Real Chromium journeys for weight units, storage failures and cross-tab
   drafts. ANCESTOR_TEST_TARGET may point to the HTTP or standalone app. */
const path=require('path');
const {pathToFileURL}=require('url');
const puppeteer=require('puppeteer');
const startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;
let passed=0,failed=0;const errors=[];
function check(name,ok,detail){
  if(ok){passed++;console.log('  PASS  '+name);}
  else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}
}
const near=(a,b,e=1e-8)=>Number.isFinite(+a)&&Math.abs(+a-b)<e;
async function click(page,selector){
  const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await el.click();
}
async function profileUnits(page){
  await click(page,'#nav [data-nav="profile"]');
  if(!await page.$eval('[data-remember="profile-programme"]',e=>e.open))
    await click(page,'[data-remember="profile-programme"] > summary');
}
const unitButton=u=>`[data-act="setP"][data-a1="unit"][data-a2="${u}"]`;
async function input(page,selector,val){
  await page.waitForSelector(selector,{visible:true});
  await page.$eval(selector,(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));},val);
}
async function readMirror(page){
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const r=indexedDB.open(IDB_NAME);r.onerror=()=>reject(r.error);r.onsuccess=()=>{
      const db=r.result,g=db.transaction(IDB_STORE,'readonly').objectStore(IDB_STORE).get(STORE_KEY);
      g.onerror=()=>{db.close();reject(g.error);};g.onsuccess=()=>{const value=g.result;db.close();resolve(value ?? null);};
    };
  }));
}
async function waitMirror(page){
  await page.waitForFunction(async()=>{
    const raw=localStorage.getItem(STORE_KEY);if(!raw)return false;
    return new Promise(resolve=>{const r=indexedDB.open(IDB_NAME);r.onerror=()=>resolve(false);r.onsuccess=()=>{
      const db=r.result;if(!db.objectStoreNames.contains(IDB_STORE)){db.close();resolve(false);return;}
      const g=db.transaction(IDB_STORE,'readonly').objectStore(IDB_STORE).get(STORE_KEY);
      g.onerror=()=>{db.close();resolve(false);};g.onsuccess=()=>{const ok=g.result===raw;db.close();resolve(ok);};
    };});
  },{timeout:10000});
}
(async function(){
  const server=target?null:await startServer();
  const url=target?(/^https?:\/\//.test(target)?target:pathToFileURL(path.resolve(target)).href):
    `http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  async function fresh(){
    const ctx=await browser.createBrowserContext(),page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport({width:390,height:844,deviceScaleFactor:1});
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{
      chooseLang('en');finishOnboarding();
      const s=getState();Object.assign(s.profile,{unit:'kg',bodyweight:73.25});
      s.bodyweights=[{id:'bw',date:Date.now()-1000,w:72.33}];
      s.sessions=[{id:'history',name:'Past',date:Date.now()-20*86400000,exercises:[
        {id:'bb-bench',sets:[{w:100,r:8}]},{id:'assisted-pullup',sets:[{a:20,r:7}]},
        {id:'farmer-carry',sets:[{w:30,d:100,t:45}]}]}];
      s.plan={mode:'std',split:1,restSec:120,builtAt:Date.now(),sessions:[
        {id:'A',name:'Upper',focus:['chest'],exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};
      saveState();
    });
    return {ctx,page};
  }
  async function second(ctx){
    const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport({width:390,height:844,deviceScaleFactor:1});
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    return page;
  }
  try{
    {
      const {ctx,page}=await fresh();await profileUnits(page);
      const before=await page.evaluate(()=>JSON.stringify(getState().plan));
      await click(page,unitButton('lb'));
      let r=await page.evaluate(()=>({s:getState(),disk:JSON.parse(localStorage.getItem(STORE_KEY)),
        hint:document.body.textContent.includes(t('unit.historyWarning')),aria:document.querySelector('[data-act="setP"][data-a1="unit"][data-a2="lb"]').getAttribute('aria-pressed')}));
      const ex=r.s.sessions[0].exercises;
      check('the visible lb selector converts existing loads, assistance, bodyweight and their saved copy',
        r.s.profile.unit==='lb' && near(ex[0].sets[0].w,220.46226218487757) && near(ex[1].sets[0].a,44.09245243697551) &&
        near(r.s.profile.bodyweight,161.4886070504,1e-8) && near(r.s.bodyweights[0].w,159.4603542383,1e-8) &&
        near(r.disk.sessions[0].exercises[0].sets[0].w,220.46226218487757),JSON.stringify(r.s.profile));
      check('distance, elapsed time and plan are unchanged and the old-relabelling caveat is visible',
        ex[2].sets[0].d===100 && ex[2].sets[0].t===45 && JSON.stringify(r.s.plan)===before && r.hint && r.aria==='true');
      await click(page,unitButton('kg'));
      r=await page.evaluate(()=>({s:getState(),disk:JSON.parse(localStorage.getItem(STORE_KEY))}));
      check('the visible kg selector round-trips without rounding history to equipment increments',
        r.s.profile.unit==='kg' && near(r.s.sessions[0].exercises[0].sets[0].w,100) &&
        near(r.s.sessions[0].exercises[1].sets[0].a,20) && near(r.s.profile.bodyweight,73.25) &&
        near(r.s.bodyweights[0].w,72.33) && near(r.disk.sessions[0].exercises[0].sets[0].w,100));
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();
      const plan=await page.evaluate(()=>{const p=JSON.stringify(getState().plan);replayOnboarding();onbGo(8);return p;});
      await click(page,unitButton('lb'));
      const r=await page.evaluate(()=>({s:getState(),warning:document.body.textContent.includes(t('unit.historyWarning'))}));
      check('the onboarding selector uses the same precise conversion without rebuilding an existing plan',
        r.s.profile.unit==='lb' && near(r.s.sessions[0].exercises[0].sets[0].w,220.46226218487757) &&
        near(r.s.sessions[0].exercises[1].sets[0].a,44.09245243697551) && JSON.stringify(r.s.plan)===plan && r.warning);
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await profileUnits(page);
      const broken='{"startedAt":123,"exercises":[';
      await page.evaluate(raw=>localStorage.setItem(DRAFT_KEY,raw),broken);
      await click(page,unitButton('lb'));
      let r=await page.evaluate(()=>({unit:getState().profile.unit,draft:localStorage.getItem(DRAFT_KEY),conflict:DRAFT_CONFLICT}));
      check('a newly discovered draft blocks unit switching without touching its bytes',r.unit==='kg' && r.draft===broken && r.conflict);
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
      r=await page.evaluate(()=>({active:!!ACTIVE,raw:RAW_DRAFT,disk:localStorage.getItem(DRAFT_KEY)}));
      check('an unreadable draft remains protected after reload',!r.active && r.raw===broken && r.disk===broken);
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await page.evaluate(()=>go('session'));
      await click(page,'[data-act="startSession"][data-a1="A"]');
      await input(page,'#sf_0_0_load','60');await input(page,'#sf_0_0_reps','8');
      const before=await page.evaluate(()=>localStorage.getItem(DRAFT_KEY));await profileUnits(page);
      await click(page,unitButton('lb'));
      const r=await page.evaluate(()=>({unit:getState().profile.unit,active:ACTIVE,disk:localStorage.getItem(DRAFT_KEY),
        toast:document.getElementById('toast').textContent,expected:t('unit.finishFirst')}));
      check('the actual selector refuses a unit change while a workout is open',
        r.unit==='kg' && r.active.loadUnit==='kg' && r.active.exercises[0].sets[0].w==='60' && r.disk===before && r.toast===r.expected);
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();
      await page.evaluate(()=>{getState().plan.sessions[0].exercises=[{id:'assisted-pullup',sets:1,reps:[8,12],rir:2}];saveState();go('session');});
      await click(page,'[data-act="startSession"][data-a1="A"]');
      await input(page,'#sf_0_0_reps','10');await input(page,'#sf_0_0_assist','-2');
      let r=await page.evaluate(()=>({disabled:document.querySelector('#logbtn_0_0').disabled,
        hint:document.querySelector('#sethint_0_0').textContent,hidden:document.querySelector('#sethint_0_0').hidden,
        expected:t('log.invalidNonnegative'),min:document.querySelector('#sf_0_0_assist').min}));
      check('negative assistance is rejected with a live, understandable explanation',
        r.disabled && !r.hidden && r.hint===r.expected && r.min==='0',JSON.stringify(r));
      await input(page,'#sf_0_0_assist','0');
      r=await page.evaluate(()=>({disabled:document.querySelector('#logbtn_0_0').disabled,hidden:document.querySelector('#sethint_0_0').hidden}));
      check('a recorded zero assistance is accepted and clears the validation message',!r.disabled && r.hidden);
      await click(page,'#logbtn_0_0');
      check('logging zero assistance preserves it as a real value',
        await page.evaluate(()=>ACTIVE.exercises[0].sets[0].committed && ACTIVE.exercises[0].sets[0].a==='0'));
      await ctx.close();
    }
    {
      const {ctx,page:a}=await fresh();const b=await second(ctx);
      await a.evaluate(()=>go('session'));await click(a,'[data-act="startSession"][data-a1="A"]');
      await input(a,'#sf_0_0_load','60');await input(a,'#sf_0_0_reps','8');
      await a.evaluate(()=>{ACTIVE.exercises[0].sets[0].a='20';ACTIVE.exercises[0].sets[0].d=100;ACTIVE.exercises[0].sets[0].t='30';saveDraft();});
      await b.waitForFunction(()=>DRAFT_CONFLICT);
      const blocked=await b.evaluate(()=>{setP('unit','lb');return {u:getState().profile.unit,toast:document.getElementById('toast').textContent};});
      check('another tab cannot directly change units once it sees a conflicting workout',blocked.u==='kg');
      /* Emulate the unavoidable interleaving: another tab passed its draft check
         just before the draft was created, then committed the profile write. */
      await b.evaluate(()=>{convertStateUnits(getState(),'lb');saveState();});
      await a.waitForFunction(()=>ACTIVE?.loadUnit==='lb' && getState().profile.unit==='lb');
      let r=await a.evaluate(()=>({a:ACTIVE,disk:JSON.parse(localStorage.getItem(DRAFT_KEY)),toast:document.getElementById('toast').textContent}));
      const set=r.a.exercises[0].sets[0];
      check('a cross-tab race converts the marked in-memory and saved draft, including assistance',
        near(set.w,132.2773573109,1e-8) && near(set.a,44.09245243698,1e-8) && r.disk.loadUnit==='lb' &&
        near(r.disk.exercises[0].sets[0].w,132.2773573109,1e-8));
      check('cross-tab conversion leaves reps, time and metres intact and warns before continuing',
        set.r==='8' && set.t==='30' && set.d===100 && /converted/i.test(r.toast));
      await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot'));
      r=await a.evaluate(()=>({a:ACTIVE,unit:getState().profile.unit}));
      check('reloading the reconciled draft does not convert it twice',r.unit==='lb' && r.a.loadUnit==='lb' &&
        near(r.a.exercises[0].sets[0].w,132.2773573109,1e-8));
      await ctx.close();
    }
    {
      const {ctx,page:a}=await fresh();const b=await second(ctx);
      await a.evaluate(()=>go('session'));await click(a,'[data-act="startSession"][data-a1="A"]');
      await input(a,'#sf_0_0_load','60');await input(a,'#sf_0_0_reps','8');
      await a.evaluate(()=>{window.__draftSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===DRAFT_KEY) throw new Error('quota');return window.__draftSet.call(this,k,v);};});
      await b.evaluate(()=>{convertStateUnits(getState(),'lb');saveState();});
      await a.waitForFunction(()=>ACTIVE?.loadUnit==='lb' && DRAFT_STORAGE_FAILED);
      let r=await a.evaluate(()=>({unit:unit(),a:ACTIVE,disk:JSON.parse(localStorage.getItem(DRAFT_KEY)),failed:DRAFT_STORAGE_FAILED}));
      check('a refused draft write keeps converted work in memory and the original marked disk draft',
        r.unit==='lb' && r.failed && near(r.a.exercises[0].sets[0].w,132.2773573109,1e-8) &&
        r.disk.loadUnit==='kg' && r.disk.exercises[0].sets[0].w==='60');
      await a.evaluate(()=>{Storage.prototype.setItem=window.__draftSet;});
      await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot'));
      r=await a.evaluate(()=>({a:ACTIVE,disk:JSON.parse(localStorage.getItem(DRAFT_KEY))}));
      check('after reload the original marked disk draft is safely converted exactly once',
        r.a.loadUnit==='lb' && r.disk.loadUnit==='lb' && near(r.a.exercises[0].sets[0].w,132.2773573109,1e-8));
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();
      const raw=await page.evaluate(()=>{
        const draft={startedAt:123,planId:'A',name:'Legacy',restSec:120,exercises:[
          {id:'bb-bench',sets:[{w:'100',a:'20',r:'8',d:100,t:'30',entered:true}]}]};
        const raw=JSON.stringify(draft);localStorage.setItem(DRAFT_KEY,raw);return raw;
      });
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
      let r=await page.evaluate(()=>({active:!!ACTIVE,raw:RAW_DRAFT,disk:localStorage.getItem(DRAFT_KEY),unknown:!!DRAFT_UNIT_UNKNOWN,
        title:document.querySelector('#storeFlag .sf-t').textContent,expected:t('unit.draftTitle')}));
      check('an unmarked legacy workout remains byte-for-byte protected until its unit is confirmed',
        !r.active && r.unknown && r.raw===raw && r.disk===raw && r.title===r.expected);
      await click(page,'#storeFlag [data-act="storeRecovery"]');
      check('legacy recovery asks for a known unit and also offers the original download',
        await page.evaluate(()=>!!document.querySelector('[data-act="resolveDraftUnit"][data-a1="kg"]') &&
          !!document.querySelector('[data-act="resolveDraftUnit"][data-a1="lb"]') &&
          !!document.querySelector('[data-act="downloadUnreadableDraft"]')));
      await click(page,'[data-act="resolveDraftUnit"][data-a1="lb"]');
      r=await page.evaluate(()=>({a:ACTIVE,disk:JSON.parse(localStorage.getItem(DRAFT_KEY)),raw:RAW_DRAFT}));
      check('explicitly choosing lb restores and converts both fields to the current kg profile',
        r.raw===null && r.a.loadUnit==='kg' && r.disk.loadUnit==='kg' &&
        near(r.a.exercises[0].sets[0].w,45.359237) && near(r.a.exercises[0].sets[0].a,9.0718474) &&
        r.a.exercises[0].sets[0].d===100 && r.a.exercises[0].sets[0].r==='8');
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await profileUnits(page);
      await page.evaluate(()=>{window.__stateSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===STORE_KEY) throw new Error('quota');return window.__stateSet.call(this,k,v);};});
      await click(page,unitButton('lb'));
      let r=await page.evaluate(()=>({mem:getState(),disk:JSON.parse(localStorage.getItem(STORE_KEY)),failed:STORAGE_FAILED,flag:!document.getElementById('storeFlag').hidden}));
      check('a refused profile write shows a storage warning and preserves the old disk record',
        r.failed && r.flag && r.mem.profile.unit==='lb' && r.disk.profile.unit==='kg' &&
        near(r.mem.sessions[0].exercises[0].sets[0].w,220.46226218487757) && r.disk.sessions[0].exercises[0].sets[0].w===100);
      await page.evaluate(()=>{Storage.prototype.setItem=window.__stateSet;retryStore();});
      r=await page.evaluate(()=>({disk:JSON.parse(localStorage.getItem(STORE_KEY)),failed:STORAGE_FAILED}));
      check('retry saves the converted state without a second conversion',
        !r.failed && r.disk.profile.unit==='lb' && near(r.disk.sessions[0].exercises[0].sets[0].w,220.46226218487757));
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();
      const bad='{"version":3,"sessions":[';
      await page.evaluate(raw=>{
        localStorage.setItem(STORE_KEY,raw);
        localStorage.setItem(DRAFT_KEY,JSON.stringify({startedAt:123,loadUnit:'lb',name:'Marked',exercises:[
          {id:'bb-bench',sets:[{w:'100',r:'8',entered:true}]}]}));
      },bad);
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
      let r=await page.evaluate(()=>({failed:LOAD_FAILED,display:unit(),fallback:profileUnit(),a:ACTIVE,
        raw:localStorage.getItem(STORE_KEY)}));
      check('an unreadable main record never relabels a marked lb draft using the kg fallback profile',
        r.failed && r.display==='lb' && r.fallback==='kg' && r.a.exercises[0].sets[0].w==='100' && r.raw===bad);
      await page.evaluate(()=>finishSession());
      r=await page.evaluate(()=>({active:!!ACTIVE,raw:localStorage.getItem(STORE_KEY),count:getState().sessions.length}));
      check('finishing is blocked until the unreadable main record is resolved',r.active && r.raw===bad && r.count===0);
      await page.evaluate(()=>{URL.createObjectURL=()=> 'blob:test';HTMLAnchorElement.prototype.click=function(){};});
      await click(page,'#storeFlag [data-act="storeRecovery"]');
      r=await page.evaluate(()=>({active:ACTIVE,disk:JSON.parse(localStorage.getItem(DRAFT_KEY)),unit:unit(),failed:LOAD_FAILED}));
      check('after explicit main-record recovery the marked draft converts into the new profile unit',
        !r.failed && r.unit==='kg' && r.active.loadUnit==='kg' && near(r.active.exercises[0].sets[0].w,45.359237) && r.disk.loadUnit==='kg');
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();
      const bad='{"version":3,"sessions":[';
      const raw=await page.evaluate(broken=>{
        const draft=JSON.stringify({startedAt:456,name:'Unknown',exercises:[{id:'bb-bench',sets:[{w:'100',r:'8'}]}]});
        localStorage.setItem(STORE_KEY,broken);localStorage.setItem(DRAFT_KEY,draft);return draft;
      },bad);
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
      let r=await page.evaluate(()=>({failed:LOAD_FAILED,active:!!ACTIVE,unknown:!!DRAFT_UNIT_UNKNOWN,raw:RAW_DRAFT,
        disk:localStorage.getItem(DRAFT_KEY)}));
      check('an unmarked draft beside a damaged main record is never guessed from the fallback profile',
        r.failed && !r.active && r.unknown && r.raw===raw && r.disk===raw);
      await page.evaluate(()=>{URL.createObjectURL=()=> 'blob:test';HTMLAnchorElement.prototype.click=function(){};});
      await click(page,'#storeFlag [data-act="storeRecovery"]');
      r=await page.evaluate(()=>({failed:LOAD_FAILED,active:!!ACTIVE,unknown:!!DRAFT_UNIT_UNKNOWN,raw:RAW_DRAFT}));
      check('recovering the main record still leaves the unmarked workout waiting for an explicit choice',
        !r.failed && !r.active && r.unknown && r.raw===raw);
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();
      await page.evaluate(()=>{convertStateUnits(getState(),'lb');saveState();});await waitMirror(page);
      const old=await readMirror(page);
      await page.evaluate(()=>{
        localStorage.setItem(DRAFT_KEY,JSON.stringify({startedAt:987,loadUnit:'lb',name:'Pending mirror',exercises:[
          {id:'bb-bench',sets:[{w:'100',r:'8',entered:true}]}]}));
        localStorage.removeItem(STORE_KEY);
      });
      await page.evaluateOnNewDocument(()=>{
        const open=indexedDB.open.bind(indexedDB);let hold=true;
        indexedDB.open=function(...args){const r=open(...args);if(!hold||args[0]!=='ancestor_vault')return r;hold=false;
          const proxy={get result(){return r.result;},onupgradeneeded:null,onsuccess:null,onerror:null,onblocked:null};
          r.onupgradeneeded=e=>proxy.onupgradeneeded?.(e);r.onsuccess=e=>{window.__releaseMirror=()=>proxy.onsuccess?.(e);};
          r.onerror=e=>proxy.onerror?.(e);r.onblocked=e=>proxy.onblocked?.(e);return proxy;};
      });
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot') && typeof window.__releaseMirror==='function');
      let r=await page.evaluate(()=>({pending:DRAFT_MAIN_PENDING,unit:unit(),profile:profileUnit(),active:ACTIVE,
        disk:JSON.parse(localStorage.getItem(DRAFT_KEY)),mirror:MIRROR_UNCHECKED}));
      check('while mirror recovery is pending a marked draft keeps its actual lb unit and unchanged bytes',
        r.pending && r.mirror && r.profile==='kg' && r.unit==='lb' && r.active.exercises[0].sets[0].w==='100' && r.disk.loadUnit==='lb',JSON.stringify(r));
      await page.evaluate(()=>finishSession());
      r=await page.evaluate(()=>({pending:DRAFT_MAIN_PENDING,active:!!ACTIVE,toast:document.getElementById('toast').textContent,expected:t('unit.mirrorPending')}));
      check('an unresolved mirror blocks finishing without discarding the workout',r.pending&&r.active&&r.toast===r.expected);
      await page.setViewport({width:320,height:800,deviceScaleFactor:1});
      for(const lang of ['en','fr','es','de','it','nl','ar']){
        const note=await page.evaluate(l=>{setLang(l);finishSession();const n=document.getElementById('toast');
          ACTS.storeRecovery();const panel=document.querySelector('#sheetHost [role=dialog]');
          const result={text:n.textContent,expected:t('unit.mirrorPending'),width:n.scrollWidth,client:n.clientWidth,
            sheet:panel&&panel.textContent.includes(t('unit.pendingSheet')),
            sheetWidth:panel&&panel.scrollWidth,sheetClient:panel&&panel.clientWidth,
            page:document.documentElement.scrollWidth,view:innerWidth};closeSheet();return result;},lang);
        check('pending-backup guidance and actions are translated and fit at 320px: '+lang,
          note.text===note.expected && note.width<=note.client+1 && note.sheet &&
          note.sheetWidth<=note.sheetClient+1 && note.page<=note.view+1,JSON.stringify(note));
      }
      r=await page.evaluate(async()=>{
        setLang('en');let blob,name;const create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;
        URL.createObjectURL=b=>{blob=b;return 'blob:workout-copy';};HTMLAnchorElement.prototype.click=function(){name=this.download;};
        document.querySelector('[data-act="storeRecovery"]').click();
        const buttons=!!document.querySelector('[data-act="retryPendingMirror"]') && !!document.querySelector('[data-act="downloadPendingDraft"]');
        document.querySelector('[data-act="downloadPendingDraft"]').click();
        URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;
        const copy=JSON.parse(await blob.text());closeSheet();
        return {buttons,name,unit:copy.loadUnit,weight:copy.exercises[0].sets[0].w,
          toast:document.getElementById('toast').textContent,expected:t('data.exportStarted')};
      });
      check('an unchecked mirror offers a separate marked workout copy, without claiming the file was saved',
        r.buttons && r.name==='ancestor-workout-draft.json' && r.unit==='lb' && r.weight==='100' && r.toast===r.expected,JSON.stringify(r));
      await page.evaluate(()=>window.__releaseMirror());
      await page.waitForFunction(()=>!DRAFT_MAIN_PENDING && getState().sessions.some(s=>s.id==='history'));
      r=await page.evaluate(()=>({unit:unit(),profile:profileUnit(),active:ACTIVE,disk:JSON.parse(localStorage.getItem(DRAFT_KEY))}));
      check('mirror recovery restores the original lb profile and history without converting the draft twice',
        r.unit==='lb' && r.profile==='lb' && r.active.exercises[0].sets[0].w==='100' && r.disk.loadUnit==='lb' && old.includes('history'),JSON.stringify(r));
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await waitMirror(page);
      await page.evaluate(async()=>{
        await new Promise((resolve,reject)=>{const r=indexedDB.open(IDB_NAME);r.onerror=()=>reject(r.error);r.onsuccess=()=>{
          const db=r.result,tx=db.transaction(IDB_STORE,'readwrite');tx.objectStore(IDB_STORE).delete(STORE_KEY);
          tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);
        };});
        localStorage.setItem(DRAFT_KEY,JSON.stringify({startedAt:451,loadUnit:'lb',name:'No mirror',exercises:[
          {id:'bb-bench',sets:[{w:'100',r:'8',entered:true}]}]}));localStorage.removeItem(STORE_KEY);
      });
      await page.reload({waitUntil:'load'});
      await page.waitForFunction(()=>!document.getElementById('appBoot') && ACTIVE && !DRAFT_MAIN_PENDING && !MIRROR_UNCHECKED);
      let r=await page.evaluate(()=>({unit:unit(),active:ACTIVE,disk:JSON.parse(localStorage.getItem(DRAFT_KEY)),marker:localStorage.getItem(IDB_UNCHECKED_KEY)}));
      check('an empty mirror settles an orphan draft exactly once into the fallback unit',
        r.unit==='kg' && r.active.loadUnit==='kg' && near(r.active.exercises[0].sets[0].w,45.359237) &&
        r.disk.loadUnit==='kg' && r.marker===null,JSON.stringify(r));
      await page.evaluate(()=>finishSession());
      r=await page.evaluate(()=>({active:!!ACTIVE,unit:profileUnit(),sessions:getState().sessions,draft:localStorage.getItem(DRAFT_KEY)}));
      check('after an empty mirror has been checked the converted workout can be saved',
        !r.active && r.unit==='kg' && r.sessions.length===1 && near(r.sessions[0].exercises[0].sets[0].w,45.359237) && r.draft===null,JSON.stringify(r));
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await waitMirror(page);
      const raw=await page.evaluate(()=>{
        const d=JSON.stringify({startedAt:452,loadUnit:'lb',name:'Unavailable mirror',exercises:[
          {id:'bb-bench',sets:[{w:'100',r:'8',entered:true}]}]});
        localStorage.setItem(DRAFT_KEY,d);localStorage.removeItem(STORE_KEY);return d;
      });
      await page.evaluateOnNewDocument(()=>{
        const open=indexedDB.open.bind(indexedDB);indexedDB.open=function(...args){
          if(args[0]!=='ancestor_vault')return open(...args);
          const request={onerror:null,onblocked:null};queueMicrotask(()=>request.onerror?.());return request;
        };
      });
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot') && MIRROR_UNCHECKED);
      await page.evaluate(()=>finishSession());
      let r=await page.evaluate(()=>({pending:DRAFT_MAIN_PENDING,active:ACTIVE,unit:unit(),draft:localStorage.getItem(DRAFT_KEY),
        marker:localStorage.getItem(IDB_UNCHECKED_KEY),toast:document.getElementById('toast').textContent,expected:t('unit.mirrorPending')}));
      check('an unavailable mirror leaves the original draft and unit intact and blocks finishing',
        r.pending && r.unit==='lb' && r.active.exercises[0].sets[0].w==='100' && r.draft===raw && r.marker==='1' && r.toast===r.expected,JSON.stringify(r));
      await click(page,'#storeFlag [data-act="storeRecovery"]');
      await click(page,'[data-act="retryPendingMirror"]');
      await page.waitForFunction(()=>document.getElementById('toast').textContent===t('data.archiveFailed'));
      r=await page.evaluate(()=>({pending:DRAFT_MAIN_PENDING,unchecked:MIRROR_UNCHECKED,draft:localStorage.getItem(DRAFT_KEY),active:!!ACTIVE}));
      check('a failed backup retry keeps the pending workout and warning instead of silently settling',
        r.pending && r.unchecked && r.active && r.draft===raw,JSON.stringify(r));
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await waitMirror(page);const older=await readMirror(page);
      await page.evaluate(()=>{
        localStorage.setItem(DRAFT_KEY,JSON.stringify({startedAt:455,loadUnit:'lb',name:'Prior marker',exercises:[
          {id:'bb-bench',sets:[{w:'100',r:'8',entered:true}]}]}));
        localStorage.removeItem(STORE_KEY);localStorage.setItem(IDB_UNCHECKED_KEY,'1');
      });
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
      let r=await page.evaluate(()=>({pending:DRAFT_MAIN_PENDING,unchecked:MIRROR_UNCHECKED,unit:unit(),active:ACTIVE}));
      check('an unchecked marker surviving a reload keeps the draft unit and older mirror protected',
        r.pending && r.unchecked && r.unit==='lb' && r.active.exercises[0].sets[0].w==='100' && await readMirror(page)===older,JSON.stringify(r));
      await page.evaluate(()=>{URL.createObjectURL=()=> 'blob:test';HTMLAnchorElement.prototype.click=function(){};});
      await click(page,'#storeFlag [data-act="storeRecovery"]');await click(page,'[data-act="retryPendingMirror"]');
      await page.waitForFunction(()=>!DRAFT_MAIN_PENDING && !MIRROR_UNCHECKED);
      r=await page.evaluate(()=>({unit:unit(),active:ACTIVE,archives:Object.keys(localStorage)
        .filter(k=>k.startsWith(STORE_KEY+'.damaged.')).map(k=>localStorage.getItem(k))}));
      check('retrying a surviving marker archives the earlier log and converts the separate workout once',
        r.archives.includes(older) && r.unit==='kg' && r.active.loadUnit==='kg' &&
        near(r.active.exercises[0].sets[0].w,45.359237),JSON.stringify(r));
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await page.evaluate(()=>{convertStateUnits(getState(),'lb');saveState();});await waitMirror(page);
      const raw=await page.evaluate(()=>{
        const d=JSON.stringify({startedAt:453,name:'Legacy pending',exercises:[{id:'bb-bench',sets:[{w:'100',r:'8',entered:true}]}]});
        localStorage.setItem(DRAFT_KEY,d);localStorage.removeItem(STORE_KEY);return d;
      });
      await page.evaluateOnNewDocument(()=>{
        const open=indexedDB.open.bind(indexedDB);let hold=true;indexedDB.open=function(...args){const r=open(...args);
          if(!hold||args[0]!=='ancestor_vault')return r;hold=false;
          const p={get result(){return r.result;},onupgradeneeded:null,onsuccess:null,onerror:null,onblocked:null};
          r.onupgradeneeded=e=>p.onupgradeneeded?.(e);r.onsuccess=e=>{window.__releaseMirror=()=>p.onsuccess?.(e);};
          r.onerror=e=>p.onerror?.(e);r.onblocked=e=>p.onblocked?.(e);return p;};
      });
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot') && typeof window.__releaseMirror==='function');
      let r=await page.evaluate(()=>({unknown:!!DRAFT_UNIT_UNKNOWN,pending:DRAFT_MAIN_PENDING,active:!!ACTIVE,draft:localStorage.getItem(DRAFT_KEY)}));
      check('an unmarked legacy draft is not guessed while mirror recovery is pending',
        r.unknown && r.pending && !r.active && r.draft===raw,JSON.stringify(r));
      await click(page,'#storeFlag [data-act="storeRecovery"]');await click(page,'[data-act="resolveDraftUnit"][data-a1="lb"]');
      r=await page.evaluate(()=>({pending:DRAFT_MAIN_PENDING,unit:unit(),active:ACTIVE,disk:JSON.parse(localStorage.getItem(DRAFT_KEY))}));
      check('choosing the legacy unit marks the draft without converting against the unchecked fallback',
        r.pending && r.unit==='lb' && r.active.exercises[0].sets[0].w==='100' && r.disk.loadUnit==='lb',JSON.stringify(r));
      await page.evaluate(()=>window.__releaseMirror());
      await page.waitForFunction(()=>!DRAFT_MAIN_PENDING && getState().sessions.some(s=>s.id==='history'));
      r=await page.evaluate(()=>({unit:unit(),active:ACTIVE,disk:JSON.parse(localStorage.getItem(DRAFT_KEY))}));
      check('the recovered profile retains the explicitly selected legacy unit and workout',
        r.unit==='lb' && r.active.exercises[0].sets[0].w==='100' && r.disk.loadUnit==='lb',JSON.stringify(r));
      await ctx.close();
    }
    {
      const {ctx,page:a}=await fresh();await a.evaluate(()=>{convertStateUnits(getState(),'lb');saveState();});await waitMirror(a);
      const raw=await a.evaluate(()=>localStorage.getItem(STORE_KEY));const b=await second(ctx);
      await a.evaluate(()=>{localStorage.setItem(DRAFT_KEY,JSON.stringify({startedAt:454,loadUnit:'kg',name:'Other tab recovery',exercises:[
        {id:'bb-bench',sets:[{w:'100',r:'8',entered:true}]}]}));localStorage.removeItem(STORE_KEY);});
      await a.evaluateOnNewDocument(()=>{
        const open=indexedDB.open.bind(indexedDB);let hold=true;indexedDB.open=function(...args){const r=open(...args);
          if(!hold||args[0]!=='ancestor_vault')return r;hold=false;
          const p={get result(){return r.result;},onupgradeneeded:null,onsuccess:null,onerror:null,onblocked:null};
          r.onupgradeneeded=e=>p.onupgradeneeded?.(e);r.onsuccess=e=>{window.__releaseMirror=()=>p.onsuccess?.(e);};
          r.onerror=e=>p.onerror?.(e);r.onblocked=e=>p.onblocked?.(e);return p;};
      });
      await a.reload({waitUntil:'load'});await a.waitForFunction(()=>!document.getElementById('appBoot') && typeof window.__releaseMirror==='function');
      await b.evaluate(data=>{localStorage.setItem(STORE_KEY,data);localStorage.removeItem(IDB_UNCHECKED_KEY);},raw);
      await a.waitForFunction(()=>!DRAFT_MAIN_PENDING && !MIRROR_UNCHECKED && profileUnit()==='lb');
      await a.evaluate(()=>window.__releaseMirror());
      const r=await a.evaluate(()=>({unit:unit(),active:ACTIVE,disk:JSON.parse(localStorage.getItem(DRAFT_KEY)),
        count:getState().sessions.length,conflict:DRAFT_CONFLICT}));
      check('another tab resolving the primary settles the draft against that recovered unit exactly once',
        !r.conflict && r.unit==='lb' && r.count===1 && r.active.loadUnit==='lb' &&
        near(r.active.exercises[0].sets[0].w,220.4622621849) && r.disk.loadUnit==='lb' &&
        near(r.disk.exercises[0].sets[0].w,220.4622621849),JSON.stringify(r));
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();
      await page.evaluate(()=>{getState().sessions[0].startedAt=123456;saveState();});await waitMirror(page);
      await page.evaluate(()=>{
        localStorage.setItem(DRAFT_KEY,JSON.stringify({startedAt:123456,loadUnit:'kg',name:'Already saved',exercises:[
          {id:'bb-bench',sets:[{w:'100',r:'8',entered:true}]}]}));localStorage.removeItem(STORE_KEY);
      });
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot') && !DRAFT_MAIN_PENDING && getState().sessions.some(s=>s.id==='history'));
      const r=await page.evaluate(()=>({active:ACTIVE,draft:localStorage.getItem(DRAFT_KEY),count:getState().sessions.length,
        warning:document.querySelector('#storeFlag .sf-t').textContent,expected:t('data.draftRecordedTitle')}));
      check('a recovered completed session keeps its potentially different draft for comparison without creating a duplicate',
        r.active?.startedAt===123456 && r.draft!==null && r.count===1 && r.warning===r.expected,JSON.stringify(r));
      await page.evaluate(()=>finishSession());
      check('the recovered draft cannot be saved as a second session or silently removed',await page.evaluate(()=>
        !!ACTIVE && !!localStorage.getItem(DRAFT_KEY) && getState().sessions.length===1));
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await waitMirror(page);const oldMirror=await readMirror(page);
      await page.evaluate(()=>{
        localStorage.removeItem(STORE_KEY);
        localStorage.setItem(DRAFT_KEY,JSON.stringify({startedAt:789,loadUnit:'lb',name:'Read failure',exercises:[
          {id:'bb-bench',sets:[{w:'100',r:'8',entered:true}]}]}));
      });
      await page.evaluateOnNewDocument(()=>{
        window.__blockedRead=true;window.__getBefore=Storage.prototype.getItem;
        Storage.prototype.getItem=function(k){if(window.__blockedRead && k==='ancestor.state.v1')throw Error('read blocked');
          return window.__getBefore.call(this,k);};
      });
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
      let r=await page.evaluate(()=>({active:ACTIVE,unit:unit(),readFailed:STORAGE_READ_FAILED}));
      check('a failed main-record read retains the marked workout’s original display unit',
        r.readFailed && r.unit==='lb' && r.active.exercises[0].sets[0].w==='100');
      await page.evaluate(()=>{window.__blockedRead=false;retryStore();});
      r=await page.evaluate(()=>({active:ACTIVE,unit:unit(),readFailed:STORAGE_READ_FAILED,pending:DRAFT_MAIN_PENDING,unchecked:MIRROR_UNCHECKED,
        disk:JSON.parse(localStorage.getItem(DRAFT_KEY))}));
      check('a read retry keeps the old mirror and draft unit protected instead of assuming the fallback is authoritative',
        !r.readFailed && r.pending && r.unchecked && r.unit==='lb' && r.active.exercises[0].sets[0].w==='100' &&
        r.disk.loadUnit==='lb' && await readMirror(page)===oldMirror,JSON.stringify(r));
      await page.evaluate(()=>{URL.createObjectURL=()=> 'blob:test';HTMLAnchorElement.prototype.click=function(){};});
      await click(page,'#storeFlag [data-act="storeRecovery"]');
      await click(page,'[data-act="retryPendingMirror"]');
      await page.waitForFunction(()=>!DRAFT_MAIN_PENDING && !MIRROR_UNCHECKED);
      r=await page.evaluate(()=>({active:ACTIVE,unit:unit(),disk:JSON.parse(localStorage.getItem(DRAFT_KEY)),
        archived:Object.keys(localStorage).filter(k=>k.startsWith(STORE_KEY+'.damaged.')).map(k=>localStorage.getItem(k))}));
      check('explicitly archiving the earlier mirror permits a single conversion to the current profile',
        r.unit==='kg' && r.active.loadUnit==='kg' && near(r.active.exercises[0].sets[0].w,45.359237) &&
        r.disk.loadUnit==='kg' && r.archived.includes(oldMirror),JSON.stringify(r));
      await ctx.close();
    }
    {
      const {ctx,page:a}=await fresh();const b=await second(ctx);
      await a.evaluate(()=>openSheet('bw'));await input(a,'#bw_v','80');
      await b.evaluate(()=>{convertStateUnits(getState(),'lb');saveState();});
      await a.waitForFunction(()=>STORE_CONFLICT);
      let r=await a.evaluate(()=>({unit:unit(),value:document.getElementById('bw_v').value,
        warning:document.querySelector('[data-storage-sheet-warning]')?.textContent}));
      check('an open bodyweight sheet keeps its old unit and explains the cross-tab conflict',
        r.unit==='kg' && r.value==='80' && /export/i.test(r.warning||''));
      await click(a,'[data-act="saveBodyweightSheet"]');
      r=await a.evaluate(()=>({memory:getState().bodyweights.some(b=>b.w===80),disk:JSON.parse(localStorage.getItem(STORE_KEY)).profile.bodyweight,conflict:STORE_CONFLICT}));
      check('the bodyweight edit stays in this tab for export and does not overwrite the other unit',
        r.conflict && r.memory && near(r.disk,161.4886070504,1e-8));
      await ctx.close();
    }
    {
      const {ctx,page:a}=await fresh();const b=await second(ctx);
      await a.evaluate(()=>openSessionEditor('history',0));
      await input(a,'#ed_0_w','95');
      await b.evaluate(()=>{convertStateUnits(getState(),'lb');saveState();});
      await a.waitForFunction(()=>STORE_CONFLICT);
      let r=await a.evaluate(()=>({u:getState().profile.unit,value:document.getElementById('ed_0_w').value,
        warning:document.querySelector('[data-storage-sheet-warning]')?.textContent}));
      check('an open history editor retains its kg inputs and explains an external write conflict',
        r.u==='kg' && r.value==='95' && /export/i.test(r.warning||''));
      await click(a,'[data-act="saveEditedSet"][data-a1="0"]');
      r=await a.evaluate(()=>({local:getState().sessions[0].exercises[0].sets[0].w,
        disk:JSON.parse(localStorage.getItem(STORE_KEY)).sessions[0].exercises[0].sets[0].w,
        conflict:STORE_CONFLICT,toast:document.getElementById('toast').textContent}));
      check('saving the edit keeps it in this tab for export without overwriting the other tab',
        r.conflict && r.local===95 && near(r.disk,220.46226218487757) && r.toast!==await a.evaluate(()=>t('hist.edited')));
      await ctx.close();
    }
    check('no uncaught browser errors in the unit journeys',errors.length===0,errors.join('; '));
  } finally {await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log(`\n${passed} passed, ${failed} failed`);if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
