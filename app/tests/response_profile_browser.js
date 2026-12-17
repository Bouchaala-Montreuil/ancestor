/* Real opt-in, workout, draft, outcome, privacy and offline journeys.
   All data is synthetic. ANCESTOR_TEST_TARGET may select the standalone file. */
const path=require('path'),{pathToFileURL}=require('url');
const puppeteer=require('puppeteer'),axe=require('axe-core'),startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;let passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){
  const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();
}
async function input(page,selector,value){
  await page.waitForSelector(selector,{visible:true,timeout:10000});
  await page.$eval(selector,(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},value);
}
async function fold(page){
  await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});
  await page.waitForSelector('[data-act="openIntelResponse"]',{visible:true});
}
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
      chooseLang('en');finishOnboarding();const s=getState(),now=Date.now();s.profile.unit='kg';
      s.sessions=[{id:'baseline',date:now-3*86400000,startedAt:now-3*86400000-1800000,planId:'A',loadUnit:'kg',
        exercises:[{id:'bb-bench',plan:{sets:1},sets:[{w:50,r:8,rir:2}]}]}];
      s.sleep=[{id:'sleep-source',start:toLocalInput(now-12*3600000),end:toLocalInput(now-4*3600000)}];
      s.feelings=[];s.intelligence.nutrition=[{id:'food-source',day:dateKey(addDays(startOfDay(now),-1)),protein:90}];
      s.plan={mode:'std',split:1,restSec:120,builtAt:now,sessions:[
        {id:'A',name:'Upper',focus:['chest'],exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};saveState();
      openSheet('feel');
    });
    let value=await page.evaluate(()=>({choices:[...document.querySelectorAll('#fl_fatigue .chip')].map(x=>x.getAttribute('aria-pressed')),
      hint:document.querySelector('#sheetHost [role="dialog"]').textContent.includes(t('intel.responseFatigueHint'))}));
    check('fatigue starts unanswered and the optional choice is explained accessibly',value.choices.every(x=>x==='false') && value.hint,JSON.stringify(value));
    await click(page,'#fl_fatigue [data-act="pickFeel"][data-a2="2"]');
    await click(page,'[data-act="saveFeel"]');
    check('a deliberate fatigue selection is saved with explicit provenance',await page.evaluate(()=>{
      const f=getState().feelings[0];return f && f.fatigue===2 && f.fatigueChosen===true;
    }));
    await fold(page);await page.evaluate(()=>{window.__emptyState=JSON.stringify(getState());window.__emptyDisk=localStorage.getItem(STORE_KEY);});
    await click(page,'[data-act="openIntelResponse"]');
    check('the empty off-by-default view discloses copies, exports, privacy and does not write',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');
      return d.textContent.includes(t('intel.responseOff')) && d.textContent.includes(t('intel.responsePrivacy')) &&
        d.textContent.includes(t('intel.responseEmpty')) && JSON.stringify(getState())===window.__emptyState &&
        localStorage.getItem(STORE_KEY)===window.__emptyDisk && !d.querySelector('#intel_response_ex');
    }));
    await page.evaluate(()=>{
      window.__responseDisk=localStorage.getItem(STORE_KEY);window.__responseOriginalSet=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===STORE_KEY) throw new DOMException('synthetic quota','QuotaExceededError');
        return window.__responseOriginalSet.call(this,k,v);};
    });
    await click(page,'[data-act="toggleIntelResponse"]');
    check('a refused opt-in write leaves capture off, preserves the disk record and keeps the dialog open',await page.evaluate(()=>
      !getState().intelligence.responseProfileEnabled && localStorage.getItem(STORE_KEY)===window.__responseDisk &&
      !!document.querySelector('#sheetHost [role="dialog"]') && document.getElementById('toast').textContent===t('intel.writeFailed')));
    await page.evaluate(()=>{Storage.prototype.setItem=window.__responseOriginalSet;});
    await click(page,'[data-act="toggleIntelResponse"]');
    check('explicit opt-in persists and the same dialog explains capture is on',await page.evaluate(()=>
      getState().intelligence.responseProfileEnabled===true && JSON.parse(localStorage.getItem(STORE_KEY)).intelligence.responseProfileEnabled===true &&
      document.querySelector('#sheetHost [role="dialog"]').textContent.includes(t('intel.responseOn'))));
    await close(page);await page.evaluate(()=>go('session'));
    await click(page,'[data-act="startSession"][data-a1="A"]');
    value=await page.evaluate(()=>({capture:ACTIVE?.decisionSnapshot?.responseProfile,draft:JSON.parse(localStorage.getItem(DRAFT_KEY)),
      started:ACTIVE?.startedAt}));
    check('a real planned start stores eligible context and baseline in the protected draft',value.capture && value.capture.at===value.started &&
      value.capture.items[0].baseline.w===50 && value.capture.items[0].work.sets===1 && value.capture.sleep.hours===8 &&
      value.capture.fatigue.level===2 && value.capture.protein.protein===90 &&
      JSON.stringify(value.capture)===JSON.stringify(value.draft.decisionSnapshot.responseProfile),JSON.stringify(value));
    const frozen=JSON.stringify(value.capture);
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    check('reload resumes the same prospective context without recalculation',await page.evaluate(expected=>
      !!ACTIVE && JSON.stringify(ACTIVE.decisionSnapshot.responseProfile)===expected &&
      JSON.stringify(JSON.parse(localStorage.getItem(DRAFT_KEY)).decisionSnapshot.responseProfile)===expected,frozen));
    await fold(page);await click(page,'[data-act="openIntelResponse"]');
    await page.evaluate(()=>{window.__draftBefore=localStorage.getItem(DRAFT_KEY);window.__stateBefore=JSON.stringify(getState());});
    await click(page,'[data-act="clearIntelResponse"]');
    check('clearing is blocked while an active draft could retain copies',await page.evaluate(()=>
      document.getElementById('toast').textContent===t('intel.responseClearBlocked') &&
      localStorage.getItem(DRAFT_KEY)===window.__draftBefore && JSON.stringify(getState())===window.__stateBefore));
    await click(page,'[data-act="toggleIntelResponse"]');
    check('stopping future capture does not rewrite the in-progress snapshot',await page.evaluate(expected=>
      getState().intelligence.responseProfileEnabled===false && !!ACTIVE &&
      JSON.stringify(ACTIVE.decisionSnapshot.responseProfile)===expected &&
      JSON.stringify(JSON.parse(localStorage.getItem(DRAFT_KEY)).decisionSnapshot.responseProfile)===expected,frozen));
    await close(page);await page.evaluate(()=>go('session'));
    if(!await page.$eval('[data-act="exOpen"][data-a1="bb-bench"][data-a3="0"]',e=>e.parentElement.open))
      await click(page,'[data-act="exOpen"][data-a1="bb-bench"][data-a3="0"]');
    await input(page,'#sf_0_0_load','52');await input(page,'#sf_0_0_reps','8');
    await click(page,'#logbtn_0_0');await page.evaluate(()=>stopRest());
    await click(page,'[data-act="finishSession"]');await page.waitForSelector('#doneOverlay',{visible:true});
    value=await page.evaluate(()=>{
      const s=getState(),out=s.sessions.find(x=>x.id!=='baseline'),study=intelligenceResponseStudy(s,'bb-bench',Date.now());
      return {out,study,enabled:s.intelligence.responseProfileEnabled};
    });
    check('the real save path keeps the frozen start context and compares the later same-rep lift',
      value.enabled===false && value.out && JSON.stringify(value.out.decisionSnapshot.responseProfile)===frozen &&
      value.study.observations.length===1 && value.study.observations[0].before.w===50 &&
      value.study.observations[0].after.w===52 && Math.abs(value.study.observations[0].change-4)<1e-8,JSON.stringify(value));
    await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');
    await fold(page);await page.evaluate(()=>{window.__viewState=JSON.stringify(getState());window.__viewDisk=localStorage.getItem(STORE_KEY);});
    await click(page,'[data-act="openIntelResponse"]');await click(page,'#sheetHost [data-response="observations"] > summary');
    value=await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,
        note:t('intel.responseLimit'),off:t('intel.responseOff'),method:t('intel.responseMethod'),
        noWrites:JSON.stringify(getState())===window.__viewState && localStorage.getItem(STORE_KEY)===window.__viewDisk,
        labels:!!d.querySelector('#intel_response_ex')?.labels?.length};
    });
    check('the raw pair, four contexts, limitations and off state are visible without writing',
      value.text.includes('50 kg') && value.text.includes('52 kg') && value.text.includes('90 g') &&
      value.text.includes('8 h') && value.text.includes(value.note) && value.text.includes(value.off) &&
      value.text.includes(value.method) && value.noWrites && value.labels,JSON.stringify(value));
    await close(page);
    // Build a larger synthetic history through the same prospective snapshot
    // function to exercise thresholded summaries and all translations.
    await page.evaluate(()=>{
      const s=getState(),D=86400000,H=3600000,origin=Date.now()-70*D,plan=s.plan.sessions[0];
      s.intelligence.responseProfileEnabled=true;
      const base=origin-3*D;s.sessions.push({id:'series-baseline',date:base,startedAt:base-1800000,planId:'A',loadUnit:'kg',
        exercises:[{id:'bb-bench',plan:{sets:1},sets:[{w:50,r:8,rir:2}]}]});
      for(let i=0;i<20;i++){
        const at=origin+i*3*D,hrs=i<10?6:8;
        s.sleep.push({id:'series-sleep-'+i,start:toLocalInput(at-(hrs+3)*H),end:toLocalInput(at-3*H)});
        s.feelings.push({id:'series-feel-'+i,date:at-H,fatigue:i<10?0:3,fatigueChosen:true});
        s.intelligence.nutrition.push({id:'series-food-'+i,day:dateKey(addDays(startOfDay(at),-1)),protein:i<10?60:120});
        const snap=intelligenceDecisionSnapshot(s,plan,at);
        s.sessions.push({id:'series-'+i,date:at+H,startedAt:at,planId:'A',loadUnit:'kg',decisionSnapshot:snap,
          exercises:[{id:'bb-bench',plan:{sets:1},sets:[{w:51+i,r:8,rir:2}]}]});
      }
      s.intelligence.responseProfileEnabled=false;saveState();
    });
    await fold(page);await click(page,'[data-act="openIntelResponse"]');
    await click(page,'#sheetHost [data-response="group-sleep"] > summary');
    value=await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]'),study=intelligenceResponseStudy(getState(),'bb-bench',Date.now());
      return {text:d.textContent,n:study.observations.length,sleep:study.groups.sleep,scale:t('intel.responseFatigueScale'),
        cutoff:t('intel.responseFatigueCut',{n:'1.5'}),medianPrefix:t('intel.responseMedians',{low:'X',high:'Y'}).split('X')[0]};
    });
    check('thresholded summaries and their inspectable pairs use the real captured synthetic records',
      value.n===21 && value.sleep.enough && value.sleep.low.length>=5 && value.sleep.high.length>=5 &&
      value.text.includes(value.medianPrefix) && value.text.includes(value.scale) && !value.text.includes('feel.undefined'),JSON.stringify({n:value.n,sleep:value.sleep,cutoff:value.cutoff}));
    await click(page,'[data-act="refreshIntelResponse"]');await page.keyboard.press('Escape');
    check('Escape immediately after profile refresh closes the dialog and returns focus to its trigger',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.dataset.act==='openIntelResponse'));
    for(const theme of ['dark','paper']) for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('progress');
        document.querySelector('[data-remember="progress-intelligence"]').open=true;},{theme,lang});
      await click(page,'[data-act="openIntelResponse"]');await click(page,'#sheetHost [data-response="observations"] > summary');
      await click(page,'#sheetHost [data-response="group-sleep"] > summary');
      value=await page.evaluate(()=>{
        const d=document.querySelector('#sheetHost [role="dialog"]'),sel=d.querySelector('#intel_response_ex');
        return {text:d.textContent,title:t('intel.responseProfile'),privacy:t('intel.responsePrivacy'),limit:t('intel.responseLimit'),
          grouping:t('intel.responseGrouping'),labelled:!!sel?.labels?.length,exercise:sel?.value,
          doc:document.documentElement.scrollWidth,view:innerWidth,dialog:d.scrollWidth,client:d.clientWidth,
          dir:document.documentElement.dir,theme:document.documentElement.dataset.theme||'dark'};
      });
      check(`profile, context, privacy and limits fit at 320px in ${theme}/${lang}`,
        value.text.includes(value.title) && value.text.includes(value.privacy) && value.text.includes(value.limit) &&
        value.text.includes(value.grouping) && value.labelled && value.exercise==='bb-bench' && value.doc<=value.view+1 &&
        value.dialog<=value.client+1 && value.theme===theme && (lang!=='ar'||value.dir==='rtl'),JSON.stringify(value));
      if(lang==='en'||lang==='ar'){
        await page.evaluate(axe.source);
        const violations=await page.evaluate(async()=>{const r=await axe.run('#sheetHost',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
          return r.violations.map(v=>v.id+': '+v.nodes.map(n=>n.target.join(' ')).join(', '));});
        check(`response dialog has no automated WCAG A/AA violations in ${theme}/${lang}`,violations.length===0,violations.join('; '));
      }
      if(theme==='dark'&&lang==='en'){
        for(let i=0;i<8;i++) await page.keyboard.press('Tab');
        check('keyboard focus remains inside the response dialog',await page.evaluate(()=>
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
    await page.setOfflineMode(true);await page.reload({waitUntil:'load',timeout:45000});
    await page.waitForFunction(()=>!document.getElementById('appBoot'));await fold(page);await click(page,'[data-act="openIntelResponse"]');
    value=await page.evaluate(()=>({study:intelligenceResponseStudy(getState(),'bb-bench',Date.now()),
      text:document.querySelector('#sheetHost [role="dialog"]').textContent,limit:t('intel.responseLimit')}));
    check('the profile reloads offline with prospective pairs and uncertainty intact',
      value.study.observations.length===21 && value.study.groups.sleep.enough && value.text.includes(value.limit));
    await page.setOfflineMode(false);
    await close(page);await click(page,'#nav [data-nav="profile"]');
    if(!await page.$eval('[data-remember="profile-programme"]',el=>el.open))
      await click(page,'[data-remember="profile-programme"] > summary');
    await click(page,'[data-act="setP"][data-a1="unit"][data-a2="lb"]');
    await click(page,'#nav [data-nav="progress"]');await fold(page);await click(page,'[data-act="openIntelResponse"]');
    value=await page.evaluate(()=>{
      const s=getState(),study=intelligenceResponseStudy(s,'bb-bench',Date.now());
      return {unit:s.profile.unit,observations:study.observations.length,excluded:study.excluded,
        snapshot:s.sessions.find(x=>x.decisionSnapshot?.responseProfile)?.decisionSnapshot.responseProfile.unit,
        text:document.querySelector('#sheetHost [role="dialog"]').textContent,
        count:t('intel.responseCount',{n:'0',excluded:String(study.excluded)})};
    });
    check('a real unit change keeps snapshots intact and visibly withholds provenance-mismatched pairs',
      value.unit==='lb' && value.snapshot==='kg' && value.observations===0 && value.excluded===21 && value.text.includes(value.count),JSON.stringify(value));
    await page.evaluate(()=>{window.__beforeClear={sessions:getState().sessions.length,sleep:getState().sleep.length,
      feelings:getState().feelings.length,food:getState().intelligence.nutrition.length,
      reasons:JSON.stringify(getState().sessions.find(x=>x.id!=='baseline' && x.decisionSnapshot)?.decisionSnapshot.reasonKeys)};
      window.__responseBeforeClear=JSON.stringify(getState());window.__responseDisk=localStorage.getItem(STORE_KEY);
      window.__responseOriginalSet=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===STORE_KEY) throw new DOMException('synthetic quota','QuotaExceededError');
        return window.__responseOriginalSet.call(this,k,v);};
    });
    await click(page,'[data-act="clearIntelResponse"]');await click(page,'[data-act="confirmActionReview"]');
    check('a refused clear rolls back the whole in-memory change and preserves the disk record',await page.evaluate(()=>
      JSON.stringify(getState())===window.__responseBeforeClear && localStorage.getItem(STORE_KEY)===window.__responseDisk &&
      !!document.querySelector('#sheetHost [role="dialog"]') && document.getElementById('toast').textContent===t('intel.writeFailed')));
    await page.evaluate(()=>{Storage.prototype.setItem=window.__responseOriginalSet;window.dispatchEvent(new Event('focus'));});
    await page.waitForFunction(()=>!STORAGE_FAILED);
    check('the normal storage retry recovers without applying the refused clear',await page.evaluate(()=>
      JSON.stringify(getState())===window.__responseBeforeClear && localStorage.getItem(STORE_KEY)===JSON.stringify(getState())));
    await click(page,'[data-act="clearIntelResponse"]');await click(page,'[data-act="confirmActionReview"]');
    value=await page.evaluate(()=>{
      const s=getState(),exported=JSON.parse(exportJSON()),saved=JSON.parse(localStorage.getItem(STORE_KEY));
      return {counts:[s.sessions.length,s.sleep.length,s.feelings.length,s.intelligence.nutrition.length],before:window.__beforeClear,
        enabled:s.intelligence.responseProfileEnabled,copies:s.sessions.filter(x=>x.decisionSnapshot && 'responseProfile' in x.decisionSnapshot).length,
        exportedCopies:exported.sessions.filter(x=>x.decisionSnapshot && 'responseProfile' in x.decisionSnapshot).length,
        savedCopies:saved.sessions.filter(x=>x.decisionSnapshot && 'responseProfile' in x.decisionSnapshot).length,
        reasons:JSON.stringify(s.sessions.find(x=>x.id!=='baseline' && x.decisionSnapshot)?.decisionSnapshot.reasonKeys),
        text:document.querySelector('#sheetHost [role="dialog"]').textContent,empty:t('intel.responseEmpty')};
    });
    check('clearing copies stops capture, preserves original logs and recommendations, and updates disk and export',
      !value.enabled && value.copies===0 && value.exportedCopies===0 && value.savedCopies===0 &&
      value.counts.join(',')===[value.before.sessions,value.before.sleep,value.before.feelings,value.before.food].join(',') &&
      value.reasons===value.before.reasons && value.text.includes(value.empty),JSON.stringify(value));
    await close(page);await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    check('clear and opt-out survive a reload',await page.evaluate(()=>!getState().intelligence.responseProfileEnabled &&
      getState().sessions.every(x=>!x.decisionSnapshot || !('responseProfile' in x.decisionSnapshot))));
    check('the response journeys raised no uncaught browser errors',errors.length===0,errors.join('; '));
    await ctx.close();
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log(`\n${passed} passed, ${failed} failed`);if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
