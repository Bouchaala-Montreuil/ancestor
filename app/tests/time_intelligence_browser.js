/* Disposable Chromium journeys for the explicit one-session time option.
   Recorded timings are observations, not validation of a duration prediction. */
const path=require('path'),{pathToFileURL}=require('url');
const puppeteer=require('puppeteer'),axe=require('axe-core'),startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;let passed=0,failed=0;const errors=[],dialogs=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function input(page,selector,value){await page.waitForSelector(selector,{visible:true,timeout:10000});
  await page.$eval(selector,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},value);}
async function planner(page){await page.evaluate(()=>{go('session');selectPlanDay('A');
  document.querySelector('[data-remember="plan-intelligence-A"]').open=true;
  document.querySelector('[data-intel-time]').open=true;});}
async function preview(page,budget='25'){await input(page,'#intel_time_budget',budget);await click(page,'[data-act="previewIntelTime"]');}
async function history(page){await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-log"]').open=true;});}
async function close(page){await click(page,'#sheetHost [data-act="closeSheet"]');}
(async()=>{
  const server=target?null:await startServer();
  const url=target?(/^https?:\/\//.test(target)?target:pathToFileURL(path.resolve(target)).href):`http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const ctx=await browser.createBrowserContext(),page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{dialogs.push(d.message());return d.accept();});
    await page.setViewport({width:320,height:800,deviceScaleFactor:1});
    const ax=await page.createCDPSession();await ax.send('Accessibility.enable');
    async function focusedName(){const tree=await ax.send('Accessibility.getFullAXTree');
      const nodes=tree.nodes.filter(n=>(n.properties||[]).some(p=>p.name==='focused' && p.value && p.value.value===true));
      const node=nodes[nodes.length-1];return node && node.name && node.name.value || '';}
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{
      chooseLang('en');finishOnboarding();window.__clock=Date.now();Date.now=()=>window.__clock;
      const s=getState();Object.assign(s.profile,{unit:'kg',shiftType:'none',limits:[],emphasis:'custom',priorities:['chest']});
      s.sessions=[];s.feelings=[];s.sleep=[];s.intelligence.soreness=[];
      s.plan={mode:'std',split:1,restSec:120,builtAt:Date.now(),sessions:[{id:'A',name:'Upper',focus:['chest','back','biceps'],exercises:[
        {id:'bb-bench',sets:3,reps:[6,10],rir:2},{id:'lat-pulldown',sets:3,reps:[6,10],rir:2},
        {id:'db-curl',sets:3,reps:[6,10],rir:2}]}]};saveState();
      window.__initial=JSON.stringify(s);window.__initialDisk=localStorage.getItem(STORE_KEY);window.__initialPlan=JSON.stringify(s.plan);
    });
    const initialPlan=await page.evaluate(()=>window.__initialPlan);
    await planner(page);
    let v=await page.evaluate(()=>({text:document.querySelector('[data-intel-time]').textContent,
      empty:t('intel.timeHistoryEmpty'),state:JSON.stringify(getState())===window.__initial,disk:localStorage.getItem(STORE_KEY)===window.__initialDisk,
      draft:localStorage.getItem(DRAFT_KEY),active:!!ACTIVE}));
    check('opening time planning is read-only and shows genuinely empty comparable history',
      v.text.includes(v.empty) && v.state && v.disk && v.draft===null && !v.active,JSON.stringify(v));
    await preview(page,'');
    check('a blank budget is rejected visibly and the result is keyboard focused',await page.evaluate(()=>
      document.querySelector('#intel-time-result').textContent.includes(t('intel.timeInvalid')) &&
      document.querySelector('#intel_time_budget').getAttribute('aria-invalid')==='true' &&
      document.activeElement.matches('#intel-time-result [data-time-status]') && !document.querySelector('[data-act="startIntelTime"]')));
    v=await focusedName();
    check('the focused invalid-budget result has its message in Chromium’s accessibility tree',
      v===await page.evaluate(()=>t('intel.timeInvalid')),JSON.stringify(v));
    await preview(page,'5');
    check('an unworkably small budget offers no shortcut or start button',await page.evaluate(()=>
      document.querySelector('#intel-time-result').textContent.includes(t('intel.timeUnfit',{minutes:intelResponseFormat(INTEL_TIME_PREVIEW.option.minMinutes)})) &&
      INTEL_TIME_PREVIEW.option.status==='unfit' && !document.querySelector('[data-act="startIntelTime"]')));
    await preview(page,'240');
    check('a budget above the model estimate does not remove sets',await page.evaluate(()=>
      INTEL_TIME_PREVIEW.option.status==='already' && !document.querySelector('[data-act="startIntelTime"]')));
    await preview(page);
    v=await page.evaluate(()=>{const p=INTEL_TIME_PREVIEW,o=p.option;return {option:o,state:JSON.stringify(getState())===window.__initial,
      disk:localStorage.getItem(STORE_KEY)===window.__initialDisk,draft:localStorage.getItem(DRAFT_KEY),
      text:document.querySelector('#intel-time-result').textContent,limit:t('intel.timeLimit'),privacy:t('intel.timePrivacy'),
      focus:document.activeElement.matches('#intel-time-result [data-time-status]'),start:!!document.querySelector('[data-act="startIntelTime"]')};});
    check('preview shows a real shorter option without changing the plan, log, disk or draft',v.option.status==='shorter' &&
      v.option.plan.exercises[0].sets===3 && v.option.plan.exercises[1].sets<3 && v.option.plan.exercises[2].sets<3 &&
      v.state && v.disk && v.draft===null && v.start && v.focus,JSON.stringify(v));
    check('the option exposes the heuristic limits and what starting would store',v.text.includes(v.limit) && v.text.includes(v.privacy));
    v=await focusedName();
    check('the focused option heading is named in Chromium’s accessibility tree',
      v.toLocaleLowerCase()===(await page.evaluate(()=>t('intel.timeOptionTitle'))).toLocaleLowerCase(),JSON.stringify(v));
    await input(page,'#intel_time_budget','26');
    check('editing the time immediately removes the previous actionable option',await page.evaluate(()=>
      !INTEL_TIME_PREVIEW && !document.querySelector('[data-act="startIntelTime"]') &&
      document.querySelector('#intel-time-result').textContent.includes(t('intel.timeStale'))));
    await page.evaluate(()=>startIntelTime('A'));
    check('a stale start invocation after input editing cannot create a workout',await page.evaluate(()=>
      !ACTIVE && localStorage.getItem(DRAFT_KEY)===null && document.getElementById('toast').textContent===t('intel.timeStale')));
    await preview(page);
    await page.evaluate(()=>{getState().plan.sessions[0].exercises[0].sets=4;startIntelTime('A');});
    check('an unsaved plan change invalidates the preview before any start',await page.evaluate(()=>
      !ACTIVE && localStorage.getItem(DRAFT_KEY)===null && document.getElementById('toast').textContent===t('intel.timeStale')));
    await page.evaluate(()=>{getState().plan.sessions[0].exercises[0].sets=3;render();});await preview(page);
    await page.evaluate(()=>{getState().feelings.push({id:'new-illness',date:Date.now(),illness:1});startIntelTime('A');});
    check('a new safety record invalidates an earlier preview without starting',await page.evaluate(()=>!ACTIVE && localStorage.getItem(DRAFT_KEY)===null));
    await page.evaluate(()=>render());await preview(page);
    check('a fresh STOP assessment blocks the shorter option',await page.evaluate(()=>
      INTEL_TIME_PREVIEW.option.status==='safety' && document.querySelector('#intel-time-result').textContent.includes(t('intel.timeSafety')) &&
      !document.querySelector('[data-act="startIntelTime"]')));
    await page.evaluate(()=>{getState().feelings=[];render();});await preview(page);
    await page.evaluate(()=>{window.__clock+=48*3600000;startIntelTime('A');});
    check('crossing a local calendar day requires a new preview',await page.evaluate(()=>
      !ACTIVE && localStorage.getItem(DRAFT_KEY)===null && document.getElementById('toast').textContent===t('intel.timeStale')));
    await page.evaluate(()=>{window.__clock-=48*3600000;render();});await preview(page);
    await page.evaluate(()=>{const s=getState();s.plan.sessions.push(JSON.parse(JSON.stringify(s.plan.sessions[0])));startIntelTime('A');});
    check('duplicate plan IDs cannot start an ambiguous option',await page.evaluate(()=>
      !ACTIVE && localStorage.getItem(DRAFT_KEY)===null && document.getElementById('toast').textContent===t('intel.timeStale')));
    await page.evaluate(()=>{const s=getState();s.plan.sessions.pop();s.profile.exercises=Object.assign({},s.profile.exercises,{'db-curl':false});saveState();render();});
    await preview(page);
    v=await page.evaluate(()=>{startIntelTime('A');const message=document.querySelector('[data-action-review]')?.textContent || '';
      cancelActionReview();return {message,active:!!ACTIVE,draft:localStorage.getItem(DRAFT_KEY)};});
    check('a time option retains the exercise-conflict confirmation and honours cancellation',
      v.message.includes(await page.evaluate(()=>t('ex.db-curl'))) && !v.active && v.draft===null,JSON.stringify(v));
    v=await page.evaluate(()=>{startIntelTime('A');const reviewed=!!document.querySelector('[data-action-review]');
      getState().plan.sessions[0].exercises[2].sets=4;confirmActionReview();
      return {reviewed,active:!!ACTIVE,draft:localStorage.getItem(DRAFT_KEY),toast:document.getElementById('toast').textContent};});
    check('the plan is rechecked after a confirmation review before any draft is created',
      v.reviewed && !v.active && v.draft===null && v.toast===await page.evaluate(()=>t('data.actionChanged')),JSON.stringify(v));
    await page.evaluate(()=>{getState().plan.sessions[0].exercises[2].sets=3;saveState();render();});await preview(page);
    const concurrentTab=await ctx.newPage();await concurrentTab.goto(url,{waitUntil:'load'});await concurrentTab.waitForFunction(()=>!document.getElementById('appBoot'));
    await click(page,'[data-act="startIntelTime"]');
    const concurrent=await concurrentTab.evaluate(()=>{getState().profile.name='other-tab-time';const ok=saveState();return {ok,raw:localStorage.getItem(STORE_KEY)};});
    await page.waitForFunction(()=>getState().profile.name==='other-tab-time' || STORE_CONFLICT);await click(page,'[data-act="confirmActionReview"]');
    check('a real second-tab save during the time-option conflict review prevents a stale start',await page.evaluate(o=>
      o.ok && localStorage.getItem(STORE_KEY)===o.raw && !ACTIVE && localStorage.getItem(DRAFT_KEY)===null &&
      document.getElementById('toast').textContent===t('data.actionChanged'),concurrent));
    await concurrentTab.close();await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{window.__clock=Date.now();Date.now=()=>window.__clock;
      delete getState().profile.exercises['db-curl'];saveState();});await planner(page);await preview(page);
    const tab=await ctx.newPage();await tab.goto(url,{waitUntil:'load'});await tab.waitForFunction(()=>!document.getElementById('appBoot'));
    await tab.evaluate(()=>{const x=JSON.parse(localStorage.getItem(STORE_KEY));x.otherTabMarker='newer bytes';
      localStorage.setItem(STORE_KEY,JSON.stringify(x));window.__other=localStorage.getItem(STORE_KEY);});
    const other=await tab.evaluate(()=>window.__other);
    await page.evaluate(()=>startIntelTime('A'));
    check('an other-tab main-record edit is protected even before a queued storage event',await page.evaluate(raw=>
      !ACTIVE && localStorage.getItem(STORE_KEY)===raw && localStorage.getItem(DRAFT_KEY)===null,other));
    await tab.close();await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{window.__clock=Date.now();Date.now=()=>window.__clock;});await planner(page);await preview(page);
    const tab2=await ctx.newPage();await tab2.goto(url,{waitUntil:'load'});await tab2.waitForFunction(()=>!document.getElementById('appBoot'));
    const protectedBytes='{"unreadable-existing-draft":true}';
    await tab2.evaluate(raw=>localStorage.setItem(DRAFT_KEY,raw),protectedBytes);
    await page.evaluate(()=>startIntelTime('A'));
    check('a draft created in another tab is never replaced by a time option',await page.evaluate(raw=>
      !ACTIVE && localStorage.getItem(DRAFT_KEY)===raw,protectedBytes));
    await tab2.evaluate(()=>localStorage.removeItem(DRAFT_KEY));await tab2.close();
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{window.__clock=Date.now();Date.now=()=>window.__clock;});await planner(page);await preview(page);
    await page.evaluate(()=>{window.__originalSetItem=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===DRAFT_KEY) throw new Error('injected draft refusal');return window.__originalSetItem.call(this,k,v);};});
    await click(page,'[data-act="startIntelTime"]');
    v=await page.evaluate(()=>({active:!!ACTIVE,failed:DRAFT_STORAGE_FAILED,disk:localStorage.getItem(DRAFT_KEY),
      flag:document.getElementById('storeFlag')?.textContent || '',option:ACTIVE?.decisionSnapshot?.timeOption,
      saved:JSON.stringify(getState().plan)}));
    check('a refused new-draft write keeps the workout in memory, warns and does not overwrite disk',
      v.active && v.failed && v.disk===null && !!v.option && v.saved===initialPlan,JSON.stringify(v));
    await page.evaluate(()=>{Storage.prototype.setItem=window.__originalSetItem;window.dispatchEvent(new Event('focus'));});
    check('retrying the draft after storage recovery persists the same option',await page.evaluate(()=>{
      const raw=localStorage.getItem(DRAFT_KEY),d=raw&&JSON.parse(raw);
      return !DRAFT_STORAGE_FAILED && d && d.startedAt===ACTIVE.startedAt && d.decisionSnapshot.timeOption.budget===25;
    }));
    const captured=await page.evaluate(()=>({plan:JSON.stringify(getState().plan),snapshot:JSON.stringify(ACTIVE.decisionSnapshot),
      counts:ACTIVE.exercises.map(e=>e.sets.length),rest:ACTIVE.restSec,started:ACTIVE.startedAt}));
    check('only the temporary workout changes sets and the original rest remains intact',
      captured.plan===initialPlan && captured.rest===120 &&
      captured.counts[0]===3 && captured.counts[1]<3 && captured.counts[2]<3,JSON.stringify(captured));
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    v=await page.evaluate(()=>({active:!!ACTIVE,snapshot:JSON.stringify(ACTIVE?.decisionSnapshot),
      plan:JSON.stringify(getState().plan),counts:ACTIVE?.exercises.map(e=>e.sets.length)}));
    check('a reload restores the protected draft, the exact start snapshot and the unchanged saved program',
      v.active && v.snapshot===captured.snapshot && v.plan===captured.plan && JSON.stringify(v.counts)===JSON.stringify(captured.counts),JSON.stringify(v));
    await page.evaluate(()=>{window.__clock=ACTIVE.startedAt;Date.now=()=>window.__clock;openTrain();});
    for(let e=0;e<captured.counts.length;e++)for(let n=0;n<captured.counts[e];n++){
      await input(page,`#sf_${e}_${n}_load`,e===2?'10':'50');await input(page,`#sf_${e}_${n}_reps`,'8');
      await click(page,`#logbtn_${e}_${n}`);await page.evaluate(()=>stopRest());
    }
    await page.evaluate(()=>{window.__clock=ACTIVE.startedAt+8*60000;});await click(page,'[data-act="togglePauseWorkout"]');
    await page.evaluate(()=>{window.__clock+=10*60000;});await click(page,'[data-act="togglePauseWorkout"]');
    await page.evaluate(()=>{window.__clock+=14*60000;});await click(page,'[data-act="finishSession"]');
    await page.waitForSelector('#doneOverlay',{visible:true});
    v=await page.evaluate(()=>{const s=getState(),r=s.sessions[0],o=intelligenceTimeOutcome(s,r,Date.now());return {r,o,plan:JSON.stringify(s.plan),
      raw:localStorage.getItem(STORE_KEY),draft:localStorage.getItem(DRAFT_KEY)};});
    check('finishing saves the start budget, estimates and original set counts with the actual workout',v.r?.decisionSnapshot?.timeOption?.budget===25 &&
      v.r.decisionSnapshot.timeOption.original.length===3 && v.plan===captured.plan && v.draft===null &&
      JSON.parse(v.raw).sessions[0].decisionSnapshot.timeOption.budget===25,JSON.stringify(v.o));
    check('wall elapsed and the timer excluding a manual pause are separate real observations',
      v.o?.elapsed===32 && v.o.timer===22 && v.o.matches && v.o.changes.length>0,JSON.stringify(v.o));
    await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');await history(page);
    await click(page,'[data-remember="progress-log"] [data-act="openIntelWorkoutOutcome"]');
    v=await page.evaluate(()=>{const d=document.querySelector('[data-intel-time-outcome]');return {text:d?.textContent,
      match:t('intel.timeOutcomeMatch'),limit:t('intel.timeOutcomeLimit'),title:t('intel.timeOutcomeTitle')};});
    check('the existing workout review displays recorded budget, both timings and matching work with limitations',
      v.text?.includes('25') && v.text.includes('32') && v.text.includes('22') && v.text.includes(v.title) &&
      v.text.includes(v.match) && v.text.includes(v.limit),JSON.stringify(v));
    await page.evaluate(axe.source);
    v=await page.evaluate(async()=>{const r=await axe.run('#sheetHost [role="dialog"]',{resultTypes:['violations']});return {violations:r.violations.map(x=>x.id),incomplete:r.incomplete.map(x=>x.id)};});
    check('the time outcome dialog has no automated axe violations; incomplete findings need human review',v.violations.length===0,JSON.stringify(v));
    await close(page);
    await page.evaluate(()=>{getState().sessions[0].exercises[0].sets.pop();saveState();});await history(page);
    await click(page,'[data-remember="progress-log"] [data-act="openIntelWorkoutOutcome"]');
    check('after a logged set is removed, the review explicitly says the work differs',await page.evaluate(()=>
      document.querySelector('[data-intel-time-outcome]').textContent.includes(t('intel.timeOutcomeDifferent'))));
    await close(page);
    await page.evaluate(()=>{const s=getState();s.sessions[0].exercises[0].sets.push({w:50,r:8,rir:2});saveState();});
    await page.evaluate(()=>{window.__clock+=8*86400000;});await planner(page);await preview(page);
    await page.evaluate(()=>{document.querySelector('[data-remember="plan-time-history-A-option"]').open=true;});
    check('a later preview shows the saved option timing without calling it a forecast',await page.evaluate(()=>{
      const h=document.querySelector('[data-remember="plan-time-history-A-option"]');return h &&
        h.textContent.includes(t('intel.timeHistorySmall',{n:intelResponseFormat(1)})) && h.textContent.includes('32') &&
        h.textContent.includes('22') && h.textContent.includes(t('intel.timeHistoryLimit'));}));
    /* Add explicitly synthetic comparable full-plan observations to check the
       actual history display and a warning when the estimate is optimistic. */
    await page.evaluate(()=>{const s=getState(),plan=s.plan.sessions[0],D=86400000,M=60000;
      [55,60,65].forEach((mins,i)=>{const start=Date.now()-(12+i*4)*D,snap=intelligenceDecisionSnapshot(s,plan,start);
        s.sessions.push({id:'synthetic-time-'+i,planId:'A',startedAt:start,date:start+mins*M,durationMs:(mins-5)*M,
          loadUnit:'kg',decisionSnapshot:snap,exercises:plan.exercises.map(x=>({id:x.id,
          plan:{sets:x.sets,reps:x.reps.slice(),rir:x.rir},sets:Array.from({length:x.sets},()=>({w:50,r:8,rir:2}))}))});});saveState();render();});
    await preview(page,'40');
    v=await page.evaluate(()=>({result:INTEL_TIME_PREVIEW.option,text:document.querySelector('#intel-time-result').textContent,
      warning:t('intel.timeHistoryOver',{median:intelResponseFormat(60)}),history:intelligenceTimeHistory(getState(),getState().plan.sessions[0],Date.now())}));
    check('three comparable recorded times warn when the arithmetic estimate fits but the elapsed median does not',
      v.result.status==='already' && v.history.median===60 && v.text.includes(v.warning),JSON.stringify(v));
    await preview(page);
    for(const theme of ['dark','paper'])for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('session');selectPlanDay('A');
        document.querySelector('[data-remember="plan-intelligence-A"]').open=true;document.querySelector('[data-intel-time]').open=true;},{theme,lang});
      await preview(page);
      v=await page.evaluate(()=>{const box=document.querySelector('[data-intel-time]'),result=document.querySelector('#intel-time-result');
        return {text:box.textContent,intro:t('intel.timeIntro'),limit:t('intel.timeLimit'),privacy:t('intel.timePrivacy'),
          historyLimit:t('intel.timeHistoryLimit'),start:t('intel.timeStart'),startButton:!!result.querySelector('[data-act="startIntelTime"]'),
          label:document.querySelector('label[for="intel_time_budget"]')?.textContent,
          doc:document.documentElement.scrollWidth,view:innerWidth,box:box.scrollWidth,client:box.clientWidth,dir:document.documentElement.dir};});
      check(theme+' / '+lang+': translated time option is usable at 320px',v.text.includes(v.intro) && v.text.includes(v.limit) &&
        v.text.includes(v.privacy) && v.text.includes(v.historyLimit) && /(90|٩٠)/.test(v.historyLimit) &&
        v.text.includes(v.start) && v.startButton && !!v.label &&
        !/intel\.time[A-Z]/.test(v.text) && v.doc<=v.view && v.box<=v.client+1 && (lang==='ar'?v.dir==='rtl':v.dir!=='rtl'),JSON.stringify(v));
      if((theme==='dark'&&['en','ar'].includes(lang))||(theme==='paper'&&['fr','ar'].includes(lang))){
        await page.evaluate(axe.source);
        const audit=await page.evaluate(async()=>{const r=await axe.run('[data-intel-time]',{resultTypes:['violations']});
          return {violations:r.violations.map(x=>x.id),incomplete:r.incomplete.map(x=>x.id)};});
        check(theme+' / '+lang+': expanded option has no automated axe violations',audit.violations.length===0,JSON.stringify(audit));
      }
      if(process.env.ANCESTOR_TIME_SCREENS==='1' && theme==='dark' && lang==='en')
        await page.screenshot({path:'/tmp/ancestor-v59-time-dark.png'});
      if(process.env.ANCESTOR_TIME_SCREENS==='1' && theme==='paper' && lang==='fr')
        await page.screenshot({path:'/tmp/ancestor-v59-time-paper-fr.png'});
    }
    /* A separate positive-control user has completed fewer prior sets than the
       original plan: reducing today's set count alone must not earn a load
       increase in the start snapshot, live fields, details or added set. */
    const probeCtx=await browser.createBrowserContext(),probe=await probeCtx.newPage();
    probe.on('pageerror',e=>errors.push(e.message));probe.on('dialog',d=>d.accept());
    await probe.setViewport({width:390,height:844});await probe.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await probe.goto(url,{waitUntil:'load'});await probe.waitForFunction(()=>!document.getElementById('appBoot'));
    await probe.evaluate(()=>{chooseLang('en');finishOnboarding();const s=getState(),now=Date.now();
      Object.assign(s.profile,{unit:'kg',shiftType:'none',limits:[],emphasis:'custom',priorities:['chest']});
      s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest','back','biceps'],exercises:[
        {id:'bb-bench',sets:3,reps:[6,10],rir:2},{id:'lat-pulldown',sets:3,reps:[6,10],rir:2},
        {id:'db-curl',sets:3,reps:[6,10],rir:2}]}]};
      s.sessions=[{id:'prior-incomplete',date:now-10*86400000,startedAt:now-10*86400000-1800000,loadUnit:'kg',exercises:[{
        id:'db-curl',plan:{sets:1,reps:[6,10],rir:2},sets:[{w:10,r:10,rir:2}]}]}];s.feelings=[];saveState();});
    await planner(probe);await preview(probe);
    v=await probe.evaluate(()=>{const s=getState(),o=INTEL_TIME_PREVIEW.option;
      return {full:recommend(s,'db-curl',Date.now(),s.plan.sessions[0].exercises[2]),
        reduced:recommend(s,'db-curl',Date.now(),o.plan.exercises[2])};});
    check('positive control: reducing the set floor alone could otherwise suggest a heavier curl',
      v.full.rule==='R4' && v.reduced.rule==='R3' && v.reduced.load>v.full.load,JSON.stringify(v));
    await click(probe,'[data-act="startIntelTime"]');
    v=await probe.evaluate(()=>{const row=ACTIVE.exercises[2],r=recommend(getState(),row.id,Date.now(),recommendationPlan(getState(),row.id,'@active',2));
      return {snap:ACTIVE.decisionSnapshot.exercises[2],row,details:r};});
    check('actual start fields, snapshot and live exercise details retain the original progression floor',
      v.snap.rule==='R4' && v.snap.load===10 && v.snap.planned===1 && v.row.plan.sets===1 &&
      v.row.sets.every(x=>Number(x.w)===10) && v.details.rule==='R4' && v.details.load===10,JSON.stringify(v));
    v=await probe.evaluate(()=>{const original=ACTIVE.decisionSnapshot.timeOption.original[2],before=original.sets;
      original.sets=null;const row=ACTIVE.exercises[2],reference=recommendationPlan(getState(),row.id,'@active',2);
      const rec=recommend(getState(),row.id,Date.now(),reference);original.sets=before;
      return {rec,reference,expected:t('intel.timeFloorUnknown'),unchanged:row.plan.sets===1};});
    check('damaged original set provenance holds progression and explains the missing information',
      v.rec.rule==='R4' && v.rec.load===10 && v.reference.timeFloorUnknown===true && v.unchanged &&
      v.rec.reasons.some(x=>x.text===v.expected),JSON.stringify(v));
    v=await probe.evaluate(()=>{
      const snap=ACTIVE.decisionSnapshot,row=ACTIVE.exercises[2],saved=snap.exercises.splice(2,1)[0];
      const reference=recommendationPlan(getState(),row.id,'@active',2);
      const rec=recommend(getState(),row.id,Date.now(),reference);
      snap.exercises.splice(2,0,saved);
      const added={id:'db-row',plan:{sets:1,reps:[6,10],rir:2}};
      return {reference,rec,added:activeRecommendationPlan(added),expected:t('intel.timeFloorUnknown')};
    });
    check('missing chosen snapshot slot with an original slot holds rather than treating it as an added exercise',
      v.reference.timeFloorUnknown===true && v.rec.rule==='R4' && v.rec.load===10 &&
      v.rec.reasons.some(x=>x.text===v.expected),JSON.stringify(v));
    check('a genuinely added exercise absent from both time-option lists is not given an invented floor',
      v.added.id==='db-row' && v.added.plan.sets===1 && !v.added.timeFloorUnknown,JSON.stringify(v.added));
    await probe.evaluate(()=>{const b=document.querySelector('[data-act="addSet"][data-a1="2"]');
      b.closest('.ex-block').open=true;b.closest('.ex-opts').open=true;});
    await click(probe,'[data-act="addSet"][data-a1="2"]');
    check('adding a live set also uses the original progression floor without changing the saved program',await probe.evaluate(()=>{
      const r=ACTIVE.exercises[2];return r.sets.length===2 && Number(r.sets[1].w)===10 && r.plan.sets===2 && getState().plan.sessions[0].exercises[2].sets===3;}));
    await probe.reload({waitUntil:'load'});await probe.waitForFunction(()=>!document.getElementById('appBoot'));
    check('the progression floor remains in force after restoring the time-option draft',await probe.evaluate(()=>{
      const row=ACTIVE.exercises[2],p=recommendationPlan(getState(),row.id,'@active',2);
      return row.plan.sets===2 && p.plan.sets===3 && recommend(getState(),row.id,Date.now(),p).rule==='R4';}));
    await probeCtx.close();
    await page.evaluate(()=>{setLang('en');setDisplay('theme','dark');});
    if(!target){await page.evaluate(async()=>navigator.serviceWorker.ready);
      await page.waitForFunction(async()=>{const c=await caches.open('ancestor-'+APP_BUILD);return !!(await c.match('./js/ui/intelligence.js'));},{timeout:30000});}
    const offlineClock=await page.evaluate(()=>window.__clock);
    await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    /* Keep the same simulated as-of instant across the reload: otherwise the
       deliberately advanced finish would become a future record. */
    await page.evaluate(now=>{window.__clock=now;Date.now=()=>window.__clock;},offlineClock);
    await history(page);await click(page,'[data-remember="progress-log"] [data-act="openIntelWorkoutOutcome"][data-a1="0"]');
    check('the recorded time-option outcome remains readable after offline reload',await page.evaluate(()=>{
      const d=document.querySelector('[data-intel-time-outcome]');return d && d.textContent.includes(t('intel.timeOutcomeMatch')) &&
        d.textContent.includes(t('intel.timeOutcomeLimit'));}));
    await close(page);await planner(page);await preview(page);
    check('the time preview remains functional offline without editing the saved program',await page.evaluate(expected=>
      INTEL_TIME_PREVIEW.option.status==='shorter' && !!document.querySelector('[data-act="startIntelTime"]') &&
      JSON.stringify(getState().plan)===expected,initialPlan));
    check('the complete time-option journey raises no uncaught browser errors',errors.length===0,errors.join('; '));
    await ctx.close();
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
