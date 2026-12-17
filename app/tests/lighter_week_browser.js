/* Real Chromium review, storage, workout and offline journeys; synthetic data.
   ANCESTOR_TEST_TARGET can point to the actual standalone release. */
const path=require('path'),{pathToFileURL}=require('url');
const puppeteer=require('puppeteer'),axe=require('axe-core'),startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;let passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function input(page,selector,value){await page.waitForSelector(selector,{visible:true,timeout:10000});
  await page.$eval(selector,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));},value);}
async function fold(page){await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});
  await page.waitForSelector('[data-act="openIntelLighter"]',{visible:true});}
async function close(page){await click(page,'#sheetHost [data-act="closeSheet"]');}
(async()=>{
  const server=target?null:await startServer();
  const url=target?(/^https?:\/\//.test(target)?target:pathToFileURL(path.resolve(target)).href):`http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const ctx=await browser.createBrowserContext(),page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    await page.setViewport({width:320,height:800,deviceScaleFactor:1});
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{
      chooseLang('en');finishOnboarding();const s=getState(),now=Date.now(),D=86400000,H=3600000;s.profile.unit='kg';
      s.sessions=[12,8,4].map((n,i)=>({id:'baseline-'+i,date:now-n*D,startedAt:now-n*D-H,planId:'A',loadUnit:'kg',
        exercises:[{id:'bb-bench',sets:[{w:80-5*i,r:8,rir:2},{w:50,r:8,rir:2}]}]}));
      s.feelings=[];s.plan={mode:'std',split:1,restSec:120,builtAt:now,sessions:[
        {id:'A',name:'Upper',focus:['chest'],exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};
      saveState();go('session');
    });
    check('no review or lighter-week notice appears without an explicit fatigue report',await page.evaluate(()=>
      intelligenceData(getState()).lighterWeeks.length===0 && !document.querySelector('[data-act="openIntelLighter"]')));
    await page.evaluate(()=>openSheet('feel'));
    await click(page,'#fl_fatigue [data-act="pickFeel"][data-a2="2"]');await click(page,'[data-act="saveFeel"]');
    await page.evaluate(()=>go('session'));
    let value=await page.evaluate(()=>({note:document.body.textContent.includes(t('intel.lighterPlanNote')),
      button:!!document.querySelector('[data-act="openIntelLighter"][data-a1="A"]'),
      decision:decidePlan(getState(),getState().plan.sessions[0],Date.now())}));
    check('the actual selected plan exposes a review only for the logged multi-signal pattern',value.note && value.button && value.decision.severity<3,JSON.stringify(value));
    const initialDecision={state:value.decision.state,severity:value.decision.severity,reasons:value.decision.reasons.map(r=>r.k)};
    await click(page,'[data-act="openIntelLighter"][data-a1="A"]');
    value=await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,criteria:t('intel.lighterCriteria'),
        privacy:t('intel.lighterPrivacy'),intro:t('intel.lighterIntro'),limit:t('intel.lighterLimit'),
        count:getState().intelligence.lighterWeeks.length};
    });
    check('the candidate shows the three actual sets, selected fatigue, unvalidated rules and privacy before any write',
      value.count===0 && value.text.includes(value.criteria) && value.text.includes(value.privacy) && value.text.includes(value.intro) &&
      value.text.includes(value.limit) && value.text.includes('80') && value.text.includes('75') && value.text.includes('70'),JSON.stringify(value));
    await page.evaluate(()=>{window.__disk=localStorage.getItem(STORE_KEY);window.__before=JSON.stringify(getState());
      localStorage.setItem(DRAFT_KEY,'{"protected":true}');});
    await click(page,'[data-act="startIntelLighter"]');
    check('a protected draft blocks starting without altering the draft or log',await page.evaluate(()=>
      document.getElementById('toast').textContent===t('intel.lighterProtected') && localStorage.getItem(DRAFT_KEY)==='{"protected":true}' &&
      localStorage.getItem(STORE_KEY)===window.__disk && JSON.stringify(getState())===window.__before));
    await page.evaluate(()=>openIntelLighter('A'));
    check('an already-protected draft is explained before presenting any start button',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return d.textContent.includes(t('intel.lighterProtected')) &&
        !d.querySelector('[data-act="startIntelLighter"]');
    }));
    await page.evaluate(()=>{localStorage.removeItem(DRAFT_KEY);openIntelLighter('A');});
    await page.evaluate(()=>{window.__originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
      if(k===STORE_KEY) throw new DOMException('synthetic quota','QuotaExceededError');return window.__originalSet.call(this,k,v);};});
    await click(page,'[data-act="startIntelLighter"]');
    check('a refused start write rolls back the review and leaves its form and saved record intact',await page.evaluate(()=>
      getState().intelligence.lighterWeeks.length===0 && localStorage.getItem(STORE_KEY)===window.__disk &&
      JSON.stringify(getState())===window.__before && !!document.querySelector('#sheetHost [role="dialog"]') &&
      document.getElementById('toast').textContent===t('intel.writeFailed')));
    await page.evaluate(()=>{Storage.prototype.setItem=window.__originalSet;window.dispatchEvent(new Event('focus'));});
    await page.waitForFunction(()=>!STORAGE_FAILED);await click(page,'[data-act="startIntelLighter"]');
    value=await page.evaluate(()=>{
      const s=getState(),r=s.intelligence.lighterWeeks[0],saved=JSON.parse(localStorage.getItem(STORE_KEY));
      return {r,saved:saved.intelligence.lighterWeeks[0],decision:decidePlan(s,s.plan.sessions[0],Date.now()),
        active:!!intelligenceLighterActive(s,Date.now()),text:document.querySelector('#sheetHost [role="dialog"]').textContent};
    });
    check('an explicit start persists one frozen review and keeps the existing recommendation',
      value.r && value.r.samples.map(x=>x.w).join(',')==='80,75,70' && value.r.fatigue.level===2 &&
      value.r.priorWork.sets===2 && JSON.stringify(value.r)===JSON.stringify(value.saved) && value.active &&
      value.decision.state===initialDecision.state && value.decision.severity===initialDecision.severity &&
      JSON.stringify(value.decision.reasons.map(r=>r.k))===JSON.stringify(initialDecision.reasons) &&
      value.text.includes('seven-day'),JSON.stringify(value));
    const startedReview=value.r;
    await page.keyboard.press('Escape');
    check('Escape immediately after start restores focus to the actual plan trigger',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.dataset.act==='openIntelLighter'));
    await click(page,'[data-act="openIntelLighter"][data-a1="A"]');
    check('an active review cannot be started twice and explains that targets remain unchanged',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return getState().intelligence.lighterWeeks.length===1 &&
        !d.querySelector('[data-act="startIntelLighter"]') && d.textContent.includes(t('intel.lighterIntro'));
    }));
    await close(page);
    /* Temporarily report illness: the existing stop signal wins and even a
       direct stale action must refuse a new event. */
    await page.evaluate(()=>{const s=getState();s.intelligence.lighterWeeks=[];s.feelings[0].illness=1;saveState();go('session');});
    value=await page.evaluate(()=>({decision:decidePlan(getState(),getState().plan.sessions[0],Date.now()),
      button:!!document.querySelector('[data-act="openIntelLighter"]')}));
    check('an illness stop warning is not replaced by the optional lighter-week notice',
      value.decision.state==='stop' && !value.button,JSON.stringify(value));
    await fold(page);await click(page,'[data-act="openIntelLighter"]');
    check('the review explains that stop/rest takes priority and offers no start action',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return d.textContent.includes(t('intel.lighterSafety')) &&
        !d.querySelector('[data-act="startIntelLighter"]');
    }));
    await page.evaluate(()=>startIntelLighter('A','bb-bench'));
    check('a stale direct start cannot bypass the safety decision',await page.evaluate(()=>getState().intelligence.lighterWeeks.length===0 &&
      document.getElementById('toast').textContent===t('intel.lighterChanged')));
    await close(page);
    /* Restore the review captured by the real start, without changing its
       original timestamps or the saved fatigue record. */
    await page.evaluate(r=>{if(!r) throw new Error('missing review fixture');
      const s=getState();delete s.feelings[0].illness;s.intelligence.lighterWeeks=[r];saveState();},startedReview);

    /* Move the app clock forward while using the real workout and feeling
       controls. A fixed Date.now is advanced before each finish so that actual
       start/finish chronology remains verifiable. */
    await page.evaluate(()=>{window.__reviewStart=getState().intelligence.lighterWeeks[0].startedAt;
      window.__fakeNow=window.__reviewStart+2*86400000;Date.now=()=>window.__fakeNow;go('session');});
    await click(page,'[data-act="startSession"][data-a1="A"]');
    if(!await page.$eval('[data-act="exOpen"][data-a1="bb-bench"][data-a3="0"]',e=>e.parentElement.open))
      await click(page,'[data-act="exOpen"][data-a1="bb-bench"][data-a3="0"]');
    await input(page,'#sf_0_0_load','65');await input(page,'#sf_0_0_reps','8');await click(page,'#logbtn_0_0');
    await page.evaluate(()=>{stopRest();window.__fakeNow+=3600000;});await click(page,'[data-act="finishSession"]');
    await page.waitForSelector('#doneOverlay',{visible:true});await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');
    await page.evaluate(()=>{window.__fakeNow=window.__reviewStart+8*86400000;});
    value=await page.evaluate(()=>{const s=getState(),r=s.intelligence.lighterWeeks[0];return intelligenceLighterReport(s,r,Date.now());});
    check('a real lighter-week workout produces a completed-set count after the seven-day window',
      value.evidence && value.finished && value.prior.sets===2 && value.during.sets===1 && value.outcome.status==='waiting',JSON.stringify(value));
    await fold(page);await click(page,'[data-act="openIntelLighter"]');
    check('an unfinished follow-up window explains missing or ambiguous fatigue without claiming none will be recorded',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return d.textContent.includes(t('intel.lighterNoFatigue')) &&
        d.textContent.includes('so far') && d.textContent.includes(t('intel.lighterOutcome.waiting'));
    }));
    await close(page);await page.evaluate(()=>openSheet('feel'));await click(page,'#fl_fatigue [data-act="pickFeel"][data-a2="1"]');
    await click(page,'[data-act="saveFeel"]');
    check('a later feeling is recorded explicitly, without treating it as biological recovery',await page.evaluate(()=>{
      const s=getState(),r=s.intelligence.lighterWeeks[0],f=intelligenceLighterReport(s,r,Date.now()).feeling;
      return f && f.level===1 && s.feelings.some(x=>x.id===f.id && x.fatigueChosen===true);
    }));
    await page.evaluate(()=>{window.__fakeNow=window.__reviewStart+9*86400000;go('session');});
    await click(page,'[data-act="startSession"][data-a1="A"]');
    if(!await page.$eval('[data-act="exOpen"][data-a1="bb-bench"][data-a3="0"]',e=>e.parentElement.open))
      await click(page,'[data-act="exOpen"][data-a1="bb-bench"][data-a3="0"]');
    await input(page,'#sf_0_0_load','72');await input(page,'#sf_0_0_reps','8');await click(page,'#logbtn_0_0');
    await page.evaluate(()=>{stopRest();window.__fakeNow+=3600000;});await click(page,'[data-act="finishSession"]');
    await page.waitForSelector('#doneOverlay',{visible:true});await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');
    await fold(page);await click(page,'[data-act="openIntelLighter"]');
    value=await page.evaluate(()=>{const s=getState(),r=s.intelligence.lighterWeeks[0],result=intelligenceLighterReport(s,r,Date.now()),
      d=document.querySelector('#sheetHost [role="dialog"]');return {result,text:d.textContent,limit:t('intel.lighterLimit'),
        prior:t('intel.lighterPrior',{sets:'2',sessions:'1'}),during:t('intel.lighterDuring',{sets:'1',sessions:'1'})};});
    check('the first real post-window workout is compared with the frozen same-rep baseline',
      value.result.outcome.status==='available' && value.result.outcome.before.w===70 && value.result.outcome.after.w===72 &&
      value.result.feeling.level===1 && value.text.includes(value.prior) && value.text.includes(value.during) && value.text.includes(value.limit),JSON.stringify(value));
    await close(page);
    await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-log"]').open=true;});
    await click(page,'[data-act="openSessionEditor"][data-a1="baseline-2"]');
    await input(page,'#ed_0_w','68');await click(page,'[data-act="saveEditedSet"][data-a1="0"]');
    await click(page,'[data-act="closeSessionEditor"]');await fold(page);await click(page,'[data-act="openIntelLighter"]');
    check('editing the original best set through history visibly withholds the stale comparison',await page.evaluate(()=>{
      const s=getState(),v=intelligenceLighterReport(s,s.intelligence.lighterWeeks[0],Date.now()),d=document.querySelector('#sheetHost [role="dialog"]');
      return !v.evidence && v.outcome===null && d.textContent.includes(t('intel.lighterEvidenceMissing'));
    }));
    await close(page);await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-log"]').open=true;});
    await click(page,'[data-act="openSessionEditor"][data-a1="baseline-2"]');
    await input(page,'#ed_0_w','70');await click(page,'[data-act="saveEditedSet"][data-a1="0"]');
    await click(page,'[data-act="closeSessionEditor"]');
    check('restoring the recorded best value permits only the matching performance comparison again',await page.evaluate(()=>{
      const s=getState(),v=intelligenceLighterReport(s,s.intelligence.lighterWeeks[0],Date.now());
      return v.evidence && v.outcome.status==='available' && v.outcome.after.w===72;
    }));
    for(const theme of ['dark','paper']) for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('progress');
        document.querySelector('[data-remember="progress-intelligence"]').open=true;},{theme,lang});
      await click(page,'[data-act="openIntelLighter"]');
      value=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,
        title:t('intel.lighterOpen'),criteria:t('intel.lighterCriteria'),limit:t('intel.lighterLimit'),time:t('intel.lighterTime'),
        doc:document.documentElement.scrollWidth,view:innerWidth,dialog:d.scrollWidth,client:d.clientWidth,
        dir:document.documentElement.dir,theme:document.documentElement.dataset.theme||'dark'};});
      check(`review, recorded evidence and limitations fit at 320px in ${theme}/${lang}`,
        value.text.includes(value.title) && value.text.includes(value.criteria) && value.text.includes(value.limit) &&
        value.text.includes(value.time) && value.doc<=value.view+1 && value.dialog<=value.client+1 && value.theme===theme &&
        (lang!=='ar'||value.dir==='rtl'),JSON.stringify(value));
      if(lang==='en'||lang==='ar'){
        await page.evaluate(axe.source);
        const violations=await page.evaluate(async()=>{const r=await axe.run('#sheetHost',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
          return r.violations.map(v=>v.id+': '+v.nodes.map(n=>n.target.join(' ')).join(', '));});
        check(`review dialog has no automated WCAG A/AA violations in ${theme}/${lang}`,violations.length===0,violations.join('; '));
      }
      if(theme==='dark'&&lang==='en'){
        for(let i=0;i<8;i++) await page.keyboard.press('Tab');
        check('keyboard focus remains inside the review dialog',await page.evaluate(()=>
          document.querySelector('#sheetHost [role="dialog"]').contains(document.activeElement)));
      }
      await close(page);
    }
    await page.evaluate(()=>{setLang('en');setDisplay('theme','dark');});
    if(/^https?:\/\//.test(url)){
      await page.waitForFunction(async()=>{if(!('serviceWorker' in navigator))return false;await navigator.serviceWorker.ready;
        const c=await caches.open('ancestor-'+APP_BUILD);return !!(await c.match('./index.html')) &&
          !!(await c.match('./js/engine/intelligence.js')) && !!(await c.match('./js/ui/intelligence.js'));},{timeout:45000});
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot') && !!navigator.serviceWorker.controller);
    }
    await page.setOfflineMode(true);await page.reload({waitUntil:'load',timeout:45000});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{const r=getState().intelligence.lighterWeeks[0];window.__fakeNow=r.startedAt+10*86400000;Date.now=()=>window.__fakeNow;});
    await fold(page);await click(page,'[data-act="openIntelLighter"]');
    check('the persisted review and later outcome reload offline',await page.evaluate(()=>{
      const s=getState(),r=s.intelligence.lighterWeeks[0],v=intelligenceLighterReport(s,r,Date.now()),d=document.querySelector('#sheetHost [role="dialog"]');
      return v.evidence && v.outcome.status==='available' && v.outcome.after.w===72 && v.during.sets===1 && d.textContent.includes(t('intel.lighterLimit'));
    }));
    await page.setOfflineMode(false);
    await close(page);await click(page,'#nav [data-nav="profile"]');
    if(!await page.$eval('[data-remember="profile-programme"]',el=>el.open))
      await click(page,'[data-remember="profile-programme"] > summary');
    await click(page,'[data-act="setP"][data-a1="unit"][data-a2="lb"]');
    await fold(page);await click(page,'[data-act="openIntelLighter"]');
    value=await page.evaluate(()=>{const s=getState(),r=s.intelligence.lighterWeeks[0],v=intelligenceLighterReport(s,r,Date.now()),
      d=document.querySelector('#sheetHost [role="dialog"]');return {unit:s.profile.unit,reviewUnit:r.unit,evidence:v.evidence,
        prior:v.prior,outcome:v.outcome,text:d.textContent,notice:t('intel.lighterEvidenceMissing')};});
    check('a real kg-to-lb switch preserves the snapshot and visibly withholds unsupported comparisons',
      value.unit==='lb' && value.reviewUnit==='kg' && !value.evidence && !value.prior && !value.outcome && value.text.includes(value.notice),JSON.stringify(value));
    await page.evaluate(()=>{window.__reviewBefore=JSON.stringify(getState());window.__reviewDisk=localStorage.getItem(STORE_KEY);
      window.__originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===STORE_KEY) throw new DOMException('synthetic quota','QuotaExceededError');return window.__originalSet.call(this,k,v);};});
    await click(page,'[data-act="deleteIntelLighter"]');await click(page,'[data-act="confirmActionReview"]');
    check('a refused deletion leaves the review and original records intact in memory and on disk',await page.evaluate(()=>
      JSON.stringify(getState())===window.__reviewBefore && localStorage.getItem(STORE_KEY)===window.__reviewDisk &&
      document.getElementById('toast').textContent===t('intel.writeFailed')));
    await page.evaluate(()=>{Storage.prototype.setItem=window.__originalSet;window.dispatchEvent(new Event('focus'));});
    await page.waitForFunction(()=>!STORAGE_FAILED);await click(page,'[data-act="deleteIntelLighter"]');
    await click(page,'[data-act="confirmActionReview"]');
    value=await page.evaluate(()=>{const s=getState(),saved=JSON.parse(localStorage.getItem(STORE_KEY)),exported=JSON.parse(exportJSON());
      return {reviews:s.intelligence.lighterWeeks.length,saved:saved.intelligence.lighterWeeks.length,
        exported:exported.intelligence.lighterWeeks.length,sessions:s.sessions.length,feelings:s.feelings.length,
        baseline:s.sessions.some(x=>x.id==='baseline-0'),text:document.querySelector('#sheetHost [role="dialog"]').textContent,
        empty:t('intel.lighterNone')};});
    check('confirmed deletion removes review copies from the current log and export but preserves source records',
      value.reviews===0 && value.saved===0 && value.exported===0 && value.sessions===5 && value.feelings===2 &&
      value.baseline && value.text.includes(value.empty),JSON.stringify(value));
    await close(page);await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    check('the deletion survives a reload',await page.evaluate(()=>getState().intelligence.lighterWeeks.length===0 && getState().sessions.length===5));
    check('the review journeys raised no uncaught browser errors',errors.length===0,errors.join('; '));
    await ctx.close();
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log(`\n${passed} passed, ${failed} failed`);if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
