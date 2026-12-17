/* Real opt-in, soreness form, workout, recovery context, plan link, source
   corrections, accessibility and offline paths. All records are synthetic. */
const path=require('path'),{pathToFileURL}=require('url');
const puppeteer=require('puppeteer'),axe=require('axe-core'),startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;let passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function input(page,selector,value){await page.waitForSelector(selector,{visible:true});
  await page.$eval(selector,(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},value);}
async function progress(page){await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});}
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
      chooseLang('en');finishOnboarding();const s=getState(),now=Date.now(),H=3600000;
      Object.assign(s.profile,{unit:'kg',shiftType:'none',limits:[]});
      s.sessions=[{id:'baseline',date:now-20*H,startedAt:now-21*H,planId:'A',loadUnit:'kg',
        exercises:[{id:'bb-bench',plan:{sets:1},sets:[{w:50,r:8,rir:2}]}]}];
      s.plan={mode:'std',split:1,restSec:120,builtAt:now,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};
      saveState();
    });
    await progress(page);await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelSoreness"]');
    await page.select('#intel_muscle','chest');await page.select('#intel_sore','2');
    await click(page,'[data-act="saveIntelSoreness"]');
    let value=await page.evaluate(()=>getState().intelligence.soreness[0]);
    check('the real optional form records an explicitly chosen local soreness level',
      value && value.muscle==='chest' && value.level===2 && value.id && value.date>0,JSON.stringify(value));
    await progress(page);await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelResponse"]');
    check('personal response capture remains off until the person opts in',await page.evaluate(()=>
      !getState().intelligence.responseProfileEnabled && document.querySelector('#sheetHost [role="dialog"]').textContent.includes(t('intel.responseOff'))));
    await click(page,'[data-act="toggleIntelResponse"]');await close(page);
    await page.evaluate(()=>go('session'));await click(page,'[data-act="startSession"][data-a1="A"]');
    value=await page.evaluate(()=>({start:ACTIVE?.startedAt,snap:ACTIVE?.decisionSnapshot?.responseProfile,
      draft:JSON.parse(localStorage.getItem(DRAFT_KEY))}));
    check('an actual planned start captures the existing work checksum but does not copy soreness or an interval',
      value.snap && value.snap.items[0].work?.sets===1 && !('soreness' in value.snap.items[0]) &&
      !('interval' in value.snap.items[0]) && JSON.stringify(value.snap)===JSON.stringify(value.draft.decisionSnapshot.responseProfile),JSON.stringify(value));
    const start=value.start;
    await input(page,'#sf_0_0_load','55');await input(page,'#sf_0_0_reps','8');
    await click(page,'#logbtn_0_0');await page.evaluate(()=>stopRest());
    await click(page,'[data-act="finishSession"]');await page.waitForSelector('#doneOverlay',{visible:true});
    await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');
    value=await page.evaluate(start=>{const s=getState(),r=intelligenceResponseStudy(s,'bb-bench',Date.now()),o=r.observations.find(x=>x.startedAt===start);
      return {o,source:s.intelligence.soreness[0],count:r.observations.length};},start);
    check('the real saved workout links its 50→55 kg same-rep pair to the logged interval and separate soreness report',
      value.count===1 && value.o?.before.w===50 && value.o.after.w===55 && value.o.context.interval?.id==='baseline' &&
      value.o.context.interval.value>=20 && value.o.context.soreness?.id===value.source.id && value.o.context.soreness.value===2,JSON.stringify(value));
    const sorenessSource=value.source;
    await progress(page);await page.evaluate(()=>{window.__before=JSON.stringify(getState());window.__disk=localStorage.getItem(STORE_KEY);});
    await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelResponse"]');
    await click(page,'#sheetHost [data-response="observations"] > summary');
    await click(page,'#sheetHost [data-response="recovery"] > summary');
    value=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,
      interval:t('intel.responseFactor.interval'),sore:t('intel.responseFactor.soreness'),method:t('intel.responseRecoveryIntervalMethod'),
      soreMethod:t('intel.responseRecoverySoreMethod'),limit:t('intel.responseRecoveryGroupsNote'),
      threshold:t('intel.responseThreshold',{n:'5'}),noWrites:JSON.stringify(getState())===window.__before && localStorage.getItem(STORE_KEY)===window.__disk};});
    check('the personal log exposes actual values, both methods, insufficient-sample threshold and limitations without writes',
      value.text.includes('50 kg') && value.text.includes('55 kg') && value.text.includes(value.interval) && value.text.includes(value.sore) &&
      value.text.includes(value.method) && value.text.includes(value.soreMethod) && value.text.includes(value.limit) &&
      value.text.includes(value.threshold) && value.noWrites,JSON.stringify(value));
    await page.evaluate(()=>document.querySelector('#sheetHost [data-response="recovery"] > summary').focus());
    await page.keyboard.press('Tab');
    check('keyboard focus remains inside the expanded recovery dialog',await page.evaluate(()=>
      document.querySelector('#sheetHost [role="dialog"]').contains(document.activeElement)));
    await page.keyboard.press('Escape');
    check('Escape closes the expanded recovery view and restores focus to its trigger',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.dataset.act==='openIntelResponse'));
    await page.evaluate(()=>{
      const s=getState(),D=86400000,H=3600000,origin=Date.now()-75*D,plan=s.plan.sessions[0];let prior=origin;
      s.sessions.push({id:'series-base',date:origin,startedAt:origin-H,planId:'A',loadUnit:'kg',
        exercises:[{id:'bb-bench',plan:{sets:1},sets:[{w:50,r:8,rir:2}]}]});
      for(let i=0;i<20;i++){
        const at=prior+(i<10?2:4)*D;
        s.intelligence.soreness.push({id:'series-sore-'+i,muscle:'chest',date:prior+H,level:i<10?0:2});
        const snap=intelligenceDecisionSnapshot(s,plan,at);
        s.sessions.push({id:'series-'+i,date:at+H,startedAt:at,planId:'A',loadUnit:'kg',decisionSnapshot:snap,
          exercises:[{id:'bb-bench',plan:{sets:1},sets:[{w:51+i,r:8,rir:2}]}]});prior=at+H;
      }
      saveState();
    });
    await progress(page);await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelResponse"]');
    await click(page,'#sheetHost [data-response="recovery"] > summary');
    await click(page,'#sheetHost [data-response="group-interval"] > summary');
    await click(page,'#sheetHost [data-response="group-soreness"] > summary');
    value=await page.evaluate(()=>{const r=intelligenceResponseStudy(getState(),'bb-bench',Date.now()),d=document.querySelector('#sheetHost [role="dialog"]');
      const medians=k=>t('intel.responseMedians',{low:intelResponsePercent(r.recoveryGroups[k].lowMedian),
        high:intelResponsePercent(r.recoveryGroups[k].highMedian)});
      return {n:r.observations.length,interval:r.recoveryGroups.interval,soreness:r.recoveryGroups.soreness,
        text:d.textContent,intervalMedian:medians('interval'),soreMedian:medians('soreness')};});
    check('thresholded interval and soreness comparisons show medians from non-reused synthetic observations',
      value.n===21 && value.interval.enough && value.soreness.enough && value.interval.n===11 && value.soreness.n===11 &&
      value.text.includes(value.intervalMedian) && value.text.includes(value.soreMedian),JSON.stringify({n:value.n,interval:value.interval.n,soreness:value.soreness.n}));
    await close(page);
    await page.evaluate(()=>{const s=getState();s.feelings.push({id:'safety-stop',date:Date.now(),illness:1});saveState();go('session');
      document.querySelector('[data-remember="plan-intelligence-A"]').open=true;
      window.__planRead=JSON.stringify(s);window.__planDisk=localStorage.getItem(STORE_KEY);});
    value=await page.evaluate(()=>{const s=getState(),p=s.plan.sessions[0],d=document.querySelector('[data-remember="plan-intelligence-A"]'),
      b=d.querySelector('[data-act="openIntelResponse"][data-a1="bb-bench"]');return {stop:decidePlan(s,p,Date.now()).state,
        link:!!b,text:d.textContent,expected:t('intel.planResponseLink',{exercise:t('ex.bb-bench')}),
        noWrite:JSON.stringify(s)===window.__planRead && localStorage.getItem(STORE_KEY)===window.__planDisk};});
    check('the plan links to the matching response log while the existing illness STOP remains authoritative',
      value.stop==='stop' && value.link && value.text.includes(value.expected) && value.noWrite,JSON.stringify(value));
    await click(page,'[data-remember="plan-intelligence-A"] [data-act="openIntelResponse"][data-a1="bb-bench"]');
    check('the plan link opens the selected exercise without saving or changing the safety decision',await page.evaluate(()=>{
      const s=getState(),d=document.querySelector('#sheetHost [role="dialog"]');return d.querySelector('#intel_response_ex').value==='bb-bench' &&
        decidePlan(s,s.plan.sessions[0],Date.now()).state==='stop' && JSON.stringify(s)===window.__planRead &&
        localStorage.getItem(STORE_KEY)===window.__planDisk;}));
    await close(page);
    for(const theme of ['dark','paper'])for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('progress');
        document.querySelector('[data-remember="progress-intelligence"]').open=true;},{theme,lang});
      await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelResponse"]');
      await click(page,'#sheetHost [data-response="recovery"] > summary');
      value=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,
        title:t('intel.responseRecoveryTitle'),interval:t('intel.responseRecoveryIntervalMethod'),sore:t('intel.responseRecoverySoreMethod'),
        limit:t('intel.responseRecoveryGroupsNote'),doc:document.documentElement.scrollWidth,view:innerWidth,
        width:d.scrollWidth,client:d.clientWidth,dir:document.documentElement.dir,label:d.getAttribute('aria-label')};});
      check(`${theme}/${lang}: translated recovery context and limits fit at 320px`,
        value.text.includes(value.title) && value.text.includes(value.interval) && value.text.includes(value.sore) &&
        value.text.includes(value.limit) && !/intel\.responseRecovery/.test(value.text) && value.doc<=value.view+1 &&
        value.width<=value.client+1 && value.label && (lang==='ar'?value.dir==='rtl':value.dir!=='rtl'),JSON.stringify(value));
      if(lang==='en'||lang==='ar'){
        await page.evaluate(axe.source);
        const audit=await page.evaluate(async()=>{const r=await axe.run('#sheetHost [role="dialog"]',{resultTypes:['violations','incomplete']});
          return {violations:r.violations.map(x=>x.id),incomplete:r.incomplete.map(x=>x.id)};});
        check(`${theme}/${lang}: no automated axe violations in the expanded recovery view`,audit.violations.length===0,JSON.stringify(audit));
      }
      if(process.env.ANCESTOR_RECOVERY_SCREENS==='1' && theme==='dark' && lang==='en')
        await page.screenshot({path:'/tmp/ancestor-v57-recovery-dark.png'});
      await close(page);
    }
    await page.evaluate(()=>{setLang('en');setDisplay('theme','dark');});
    await page.setViewport({width:1024,height:800,deviceScaleFactor:1});
    await progress(page);await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelResponse"]');
    await click(page,'#sheetHost [data-response="recovery"] > summary');
    check('expanded recovery details also fit a desktop viewport',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return document.documentElement.scrollWidth<=innerWidth+1 &&
        d.scrollWidth<=d.clientWidth+1 && d.textContent.includes(t('intel.responseRecoveryGroupsNote'));}));
    await close(page);await page.setViewport({width:320,height:800,deviceScaleFactor:1});
    await progress(page);await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelSoreness"]');
    await click(page,`#sheetHost [data-act="deleteIntelEntry"][data-a1="soreness"][data-a2="${sorenessSource.id}"]`);
    await click(page,'[data-act="confirmActionReview"]');
    value=await page.evaluate(({start,id})=>{const s=getState(),o=intelligenceResponseStudy(s,'bb-bench',Date.now()).observations.find(x=>x.startedAt===start);
      return {soreness:o?.context.soreness,interval:o?.context.interval,hasSource:s.intelligence.soreness.some(x=>x.id===id)};},
      {start,id:sorenessSource.id});
    check('deleting the original soreness report through the real form removes it from the observation without inventing zero',
      value.soreness===null && value.interval?.id==='baseline' && !value.hasSource,JSON.stringify(value));
    await page.evaluate(source=>{const s=getState();s.intelligence.soreness.push(source);saveState();},sorenessSource);
    await page.evaluate(()=>{const s=getState();s.sessions.find(x=>x.id==='baseline').exercises[0].sets.push({w:20,r:6,rir:2});saveState();});
    await progress(page);await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelResponse"]');
    value=await page.evaluate(start=>{const s=getState(),o=intelligenceResponseStudy(s,'bb-bench',Date.now()).observations.find(x=>x.startedAt===start);
      return {interval:o?.context.interval,soreness:o?.context.soreness,work:o?.context.work};},start);
    check('correcting earlier work invalidates only the checksum-derived interval, not the independently reported soreness',
      value.interval===null && value.work===null && value.soreness?.value===2,JSON.stringify(value));
    await close(page);
    await page.evaluate(()=>{const s=getState();s.sessions.find(x=>x.id==='baseline').exercises[0].sets.pop();saveState();});
    if(!target){
      await page.evaluate(async()=>navigator.serviceWorker.ready);
      await page.waitForFunction(async()=>{const c=await caches.open('ancestor-'+APP_BUILD);return !!(await c.match('./js/ui/intelligence.js'));},{timeout:30000});
    }
    await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await progress(page);await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelResponse"]');
    await click(page,'#sheetHost [data-response="recovery"] > summary');
    value=await page.evaluate(start=>{const s=getState(),r=intelligenceResponseStudy(s,'bb-bench',Date.now()),o=r.observations.find(x=>x.startedAt===start),
      text=document.querySelector('#sheetHost [role="dialog"]').textContent;
      return {interval:o?.context.interval,soreness:o?.context.soreness,n:r.observations.length,text,limit:t('intel.responseRecoveryGroupsNote')};},start);
    check('the original checksum-derived interval, soreness and caveats remain usable after offline reload',
      value.interval?.id==='baseline' && value.soreness?.value===2 && value.n===21 && value.text.includes(value.limit));
    check('the recovery journey raised no uncaught browser errors',errors.length===0,errors.join('; '));
    await ctx.close();
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
