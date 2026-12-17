/* Real Chromium journey for the voluntary priority trade. Synthetic records
   and automated accessibility checks are not medical or usability review. */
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
  document.querySelector('[data-intel-priority]').open=true;});}
async function preview(page){await click(page,'[data-act="previewIntelPriority"]');}
async function history(page){await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-log"]').open=true;});}
async function close(page){await click(page,'#sheetHost [data-act="closeSheet"]');}
async function restore(page){await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
  await page.evaluate(()=>{window.__clock=Date.now();Date.now=()=>window.__clock;});await planner(page);}
(async()=>{
  const server=target?null:await startServer();
  const url=target?(/^https?:\/\//.test(target)?target:pathToFileURL(path.resolve(target)).href):`http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const ctx=await browser.createBrowserContext(),page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{dialogs.push(d.message());return d.accept();});
    await page.setViewport({width:320,height:800,deviceScaleFactor:1});
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    const ax=await page.createCDPSession();await ax.send('Accessibility.enable');
    async function focusedName(){const tree=await ax.send('Accessibility.getFullAXTree');
      const nodes=tree.nodes.filter(n=>(n.properties||[]).some(p=>p.name==='focused' && p.value && p.value.value===true));
      const node=nodes[nodes.length-1];return node && node.name && node.name.value || '';}
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{chooseLang('en');finishOnboarding();window.__clock=Date.now();Date.now=()=>window.__clock;
      const s=getState();Object.assign(s.profile,{unit:'kg',experience:'i',shiftType:'none',equipment:'gym',environment:'gym',
        limits:[],emphasis:'balanced',priorities:[]});
      s.sessions=[];s.feelings=[];s.sleep=[];s.intelligence.soreness=[];
      s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest','biceps'],exercises:[
        {id:'bb-bench',sets:3,reps:[6,10],rir:2},{id:'db-bench',sets:2,reps:[6,10],rir:2},
        {id:'db-curl',sets:3,reps:[6,10],rir:2},{id:'hammer-curl',sets:2,reps:[6,10],rir:2}]}]};saveState();});
    await planner(page);
    check('with no stated focus the disclosure explains how to choose one without starting a workout',await page.evaluate(()=>{
      const box=document.querySelector('[data-intel-priority]');return box.textContent.includes(t('intel.priorityStatus.priorities')) &&
        !!box.querySelector('[data-act="go"][data-a1="profile"]') && !ACTIVE && localStorage.getItem(DRAFT_KEY)===null;}));
    await page.evaluate(()=>{const s=getState();s.profile.emphasis='custom';s.profile.priorities=['chest'];saveState();render();});
    check('missing muscle history is visible rather than cleared by a zero severity',await page.evaluate(()=>
      document.querySelector('[data-intel-priority]').textContent.includes(t('intel.priorityStatus.unknown')) &&
      !document.querySelector('[data-act="previewIntelPriority"]')));
    await page.evaluate(()=>{const s=getState(),H=3600000,D=24*H;
      function record(id,end){return {id,date:end,startedAt:end-H,loadUnit:'kg',planId:'A',
        exercises:s.plan.sessions[0].exercises.map((e,i)=>{const n=i===0?3:2;
          return {id:e.id,plan:{sets:n,reps:e.reps.slice(),rir:e.rir},
            sets:Array.from({length:n},()=>({w:i<2?50:10,r:10,rir:2,committed:true}))};})};}
      s.sessions=[record('older',Date.now()-12*D),record('latest',Date.now()-5*D)];saveState();render();});
    check('without recent sleep and explicit fatigue reports no option is offered',await page.evaluate(()=>
      document.querySelector('[data-intel-priority]').textContent.includes(t('intel.priorityStatus.context')) &&
      !document.querySelector('[data-act="previewIntelPriority"]')));
    await page.evaluate(()=>{const s=getState(),H=3600000,now=Date.now();
      s.sleep=[{id:'sleep',start:toLocalInput(now-11*H),end:toLocalInput(now-3*H),quality:4}];
      s.feelings=[{id:'feeling',date:now-H,fatigue:0,fatigueChosen:true,illness:0,joint:0,soreness:0}];saveState();render();
      window.__initial=JSON.stringify(s);window.__initialDisk=localStorage.getItem(STORE_KEY);window.__initialPlan=JSON.stringify(s.plan);});
    const initialPlan=await page.evaluate(()=>window.__initialPlan);
    let v=await page.evaluate(()=>({c:intelligencePriorityCandidates(getState(),getState().plan.sessions[0],Date.now()),
      target:document.querySelector('#intel_priority_target')?.value,donor:document.querySelector('#intel_priority_donor')?.value,
      state:JSON.stringify(getState())===window.__initial,disk:localStorage.getItem(STORE_KEY)===window.__initialDisk,draft:localStorage.getItem(DRAFT_KEY)}));
    check('eligible focus, history and reports expose two explicit choices read-only',v.c.status==='available' &&
      v.c.targets.length===2 && v.c.donors.length===2 && v.target==='bb-bench' && v.donor==='db-curl' && v.state && v.disk && v.draft===null,JSON.stringify(v));
    await preview(page);
    v=await page.evaluate(()=>{const o=INTEL_PRIORITY_PREVIEW.option,box=document.querySelector('#intel-priority-result');return {o,
      state:JSON.stringify(getState())===window.__initial,disk:localStorage.getItem(STORE_KEY)===window.__initialDisk,
      text:box.textContent,limit:t('intel.priorityLimit'),privacy:t('intel.priorityPrivacy'),
      start:!!box.querySelector('[data-act="startIntelPriority"]'),focus:document.activeElement.matches('[data-priority-status]'),draft:localStorage.getItem(DRAFT_KEY)};});
    check('preview transfers exactly one planned set, leaves the saved plan and storage untouched, and waits for consent',
      v.o.status==='option' && v.o.plan.exercises.map(x=>x.sets).join(',')==='4,2,2,2' &&
      v.state && v.disk && v.draft===null && v.start && v.focus,JSON.stringify(v));
    check('preview includes real source context and its non-equivalence, uncertainty and privacy limitations',v.text.includes(v.limit) &&
      v.text.includes(v.privacy) && v.o.history.target.work.sessions===2 && v.o.history.target.baseline.w===50 &&
      v.o.history.donor.baseline.w===10 && v.o.gate.sleep.hours===8 && v.o.gate.fatigue.level===0);
    v=await focusedName();check('the preview heading receives named Chromium accessibility focus',
      v.toLocaleLowerCase()===(await page.evaluate(()=>t('intel.priorityOptionTitle'))).toLocaleLowerCase(),JSON.stringify(v));
    await input(page,'#intel_priority_target','db-bench');
    check('changing a recipient immediately removes the stale start button',await page.evaluate(()=>!INTEL_PRIORITY_PREVIEW &&
      !document.querySelector('[data-act="startIntelPriority"]') && document.querySelector('#intel-priority-result').textContent.includes(t('intel.priorityStale'))));
    await input(page,'#intel_priority_donor','hammer-curl');await preview(page);
    check('the person can select a different eligible pair and preview just that pair',await page.evaluate(()=>
      INTEL_PRIORITY_PREVIEW.option.targetId==='db-bench' && INTEL_PRIORITY_PREVIEW.option.donorId==='hammer-curl' &&
      INTEL_PRIORITY_PREVIEW.option.plan.exercises.map(x=>x.sets).join(',')==='3,3,3,1'));
    await page.evaluate(()=>{const s=getState();window.__priorRow=s.sessions[0].exercises.splice(1,1)[0];saveState();render();});
    await preview(page);
    check('insufficient history for the selected exercise is explained instead of inventing an option',await page.evaluate(()=>
      INTEL_PRIORITY_PREVIEW.option.status==='history' && document.querySelector('#intel-priority-result').textContent.includes(t('intel.priorityStatus.history')) &&
      !document.querySelector('[data-act="startIntelPriority"]')));
    await page.evaluate(()=>{const s=getState();s.sessions[0].exercises.splice(1,0,window.__priorRow);
      window.__priorStart=s.sessions[0].startedAt;s.sessions[0].startedAt=s.sessions[0].date;saveState();render();});
    await input(page,'#intel_priority_target','bb-bench');await input(page,'#intel_priority_donor','db-curl');await preview(page);
    check('a legacy start equal to completion cannot establish separate prior workouts',await page.evaluate(()=>
      INTEL_PRIORITY_PREVIEW.option.status==='history' && !document.querySelector('[data-act="startIntelPriority"]')));
    await page.evaluate(()=>{getState().sessions[0].startedAt=window.__priorStart;saveState();render();});await preview(page);
    v=await page.evaluate(()=>{startIntelPriority('A');const message=document.querySelector('[data-action-review]')?.textContent || '';
      cancelActionReview();return {message,active:!!ACTIVE,draft:localStorage.getItem(DRAFT_KEY)};});
    check('declining the explicit start confirmation preserves the original plan and draft',
      v.message.includes('Bench') && v.message.includes('Curl') && !v.active && v.draft===null,JSON.stringify(v));
    await page.evaluate(()=>{getState().feelings.push({id:'ill',date:Date.now(),illness:1});startIntelPriority('A');});
    check('new illness invalidates a previous preview without starting',await page.evaluate(()=>!ACTIVE &&
      localStorage.getItem(DRAFT_KEY)===null && document.getElementById('toast').textContent===t('intel.priorityStale')));
    await page.evaluate(()=>render());
    check('the freshly assessed stop signal removes the priority controls',await page.evaluate(()=>
      document.querySelector('[data-intel-priority]').textContent.includes(t('intel.priorityStatus.safety')) &&
      !document.querySelector('[data-act="previewIntelPriority"]')));
    await page.evaluate(()=>{const s=getState();s.feelings.pop();s.feelings.push({id:'earlier-illness',date:Date.now()-2*3600000,illness:1});render();});
    check('an older recent illness is not cleared by a newer fatigue-only report',await page.evaluate(()=>
      document.querySelector('[data-intel-priority]').textContent.includes(t('intel.priorityStatus.safety')) &&
      !document.querySelector('[data-act="previewIntelPriority"]')));
    await page.evaluate(()=>{getState().feelings.pop();render();});await preview(page);
    await page.evaluate(()=>{getState().plan.sessions[0].exercises[0].sets=4;startIntelPriority('A');});
    check('an unsaved plan edit invalidates the preview before creating a draft',await page.evaluate(()=>!ACTIVE &&
      localStorage.getItem(DRAFT_KEY)===null && document.getElementById('toast').textContent===t('intel.priorityStale')));
    await page.evaluate(()=>{getState().plan.sessions[0].exercises[0].sets=3;render();});await preview(page);
    await page.evaluate(()=>{window.__clock+=2*86400000;startIntelPriority('A');});
    check('crossing a local calendar day requires a fresh preview',await page.evaluate(()=>!ACTIVE &&
      localStorage.getItem(DRAFT_KEY)===null && document.getElementById('toast').textContent===t('intel.priorityStale')));
    await page.evaluate(()=>{window.__clock-=2*86400000;render();});await preview(page);
    v=await page.evaluate(()=>{startIntelPriority('A');const reviewed=!!document.querySelector('[data-action-review]');
      getState().plan.sessions[0].exercises[0].sets=4;confirmActionReview();
      return {reviewed,active:!!ACTIVE,draft:localStorage.getItem(DRAFT_KEY),toast:document.getElementById('toast').textContent};});
    check('state is revalidated after the confirmation before any draft write',v.reviewed && !v.active && v.draft===null &&
      v.toast===await page.evaluate(()=>t('data.actionChanged')),JSON.stringify(v));
    await page.evaluate(()=>{getState().plan.sessions[0].exercises[0].sets=3;render();});await preview(page);
    v=await page.evaluate(()=>{startIntelPriority('A');const reviewed=!!document.querySelector('[data-action-review]');
      const s=JSON.parse(localStorage.getItem(STORE_KEY));s.otherTabMarker='during-confirmation';localStorage.setItem(STORE_KEY,JSON.stringify(s));
      confirmActionReview();return {reviewed,active:!!ACTIVE,draft:localStorage.getItem(DRAFT_KEY),raw:localStorage.getItem(STORE_KEY),toast:document.getElementById('toast').textContent};});
    check('a main-record change during confirmation is never overwritten',v.reviewed && !v.active && v.draft===null &&
      JSON.parse(v.raw).otherTabMarker==='during-confirmation' && v.toast===await page.evaluate(()=>t('data.actionChanged')),JSON.stringify(v));
    await restore(page);await preview(page);
    const tab=await ctx.newPage();await tab.goto(url,{waitUntil:'load'});await tab.waitForFunction(()=>!document.getElementById('appBoot'));
    await click(page,'[data-act="startIntelPriority"]');
    const concurrent=await tab.evaluate(()=>{getState().profile.name='other-tab-priority';const ok=saveState();return {ok,raw:localStorage.getItem(STORE_KEY)};});
    await page.waitForFunction(()=>getState().profile.name==='other-tab-priority' || STORE_CONFLICT);
    await click(page,'[data-act="confirmActionReview"]');
    check('a real second-tab save during the priority review prevents starting the stale option',await page.evaluate(o=>
      o.ok && localStorage.getItem(STORE_KEY)===o.raw && !ACTIVE && localStorage.getItem(DRAFT_KEY)===null &&
      document.getElementById('toast').textContent===t('data.actionChanged'),concurrent));
    await restore(page);await preview(page);
    const protectedBytes='{"unreadable-existing-draft":true}';
    await tab.evaluate(raw=>localStorage.setItem(DRAFT_KEY,raw),protectedBytes);
    await page.evaluate(()=>startIntelPriority('A'));
    check('an other-tab protected draft is never replaced by a focus version',await page.evaluate(raw=>
      !ACTIVE && localStorage.getItem(DRAFT_KEY)===raw,protectedBytes));
    await tab.evaluate(()=>localStorage.removeItem(DRAFT_KEY));await tab.close();await restore(page);await preview(page);
    /* Exercise both themes and all languages while the option is still valid. */
    for(const theme of ['dark','paper'])for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('session');selectPlanDay('A');
        document.querySelector('[data-remember="plan-intelligence-A"]').open=true;document.querySelector('[data-intel-priority]').open=true;},{theme,lang});
      await preview(page);
      v=await page.evaluate(()=>{const box=document.querySelector('[data-intel-priority]'),result=document.querySelector('#intel-priority-result');
        return {text:box.textContent,intro:t('intel.priorityIntro'),limit:t('intel.priorityLimit'),privacy:t('intel.priorityPrivacy'),
          start:t('intel.priorityStart'),button:!!result.querySelector('[data-act="startIntelPriority"]'),
          labels:['intel_priority_target','intel_priority_donor'].map(id=>document.querySelector(`label[for="${id}"]`)?.textContent),
          doc:document.documentElement.scrollWidth,view:innerWidth,box:box.scrollWidth,client:box.clientWidth,dir:document.documentElement.dir};});
      check(theme+' / '+lang+': translated priority option is usable at 320px',v.text.includes(v.intro) && v.text.includes(v.limit) &&
        v.text.includes(v.privacy) && v.text.includes(v.start) && v.button && v.labels.every(Boolean) &&
        !/intel\.priority[A-Z]/.test(v.text) && v.doc<=v.view && v.box<=v.client+1 && (lang==='ar'?v.dir==='rtl':v.dir!=='rtl'),JSON.stringify(v));
      if((theme==='dark'&&['en','ar'].includes(lang))||(theme==='paper'&&['fr','ar'].includes(lang))){
        await page.evaluate(axe.source);const audit=await page.evaluate(async()=>{const r=await axe.run('[data-intel-priority]',{resultTypes:['violations']});
          return {violations:r.violations.map(x=>x.id),incomplete:r.incomplete.map(x=>x.id)};});
        check(theme+' / '+lang+': expanded priority option has no automated axe violations',audit.violations.length===0,JSON.stringify(audit));
      }
      if(process.env.ANCESTOR_PRIORITY_SCREENS==='1' && theme==='dark' && lang==='en') await page.screenshot({path:'/tmp/ancestor-v62-priority-dark.png'});
      if(process.env.ANCESTOR_PRIORITY_SCREENS==='1' && theme==='paper' && lang==='fr') await page.screenshot({path:'/tmp/ancestor-v62-priority-paper-fr.png'});
    }
    await page.evaluate(()=>{setLang('en');setDisplay('theme','dark');go('session');selectPlanDay('A');
      document.querySelector('[data-remember="plan-intelligence-A"]').open=true;document.querySelector('[data-intel-priority]').open=true;});
    await preview(page);
    v=await page.evaluate(()=>{const s=getState(),o=INTEL_PRIORITY_PREVIEW.option;return {
      targetFull:recommend(s,'bb-bench',Date.now(),s.plan.sessions[0].exercises[0]),
      targetChosen:recommend(s,'bb-bench',Date.now(),o.plan.exercises[0]),
      donorFull:recommend(s,'db-curl',Date.now(),s.plan.sessions[0].exercises[2]),
      donorChosen:recommend(s,'db-curl',Date.now(),o.plan.exercises[2])};});
    check('positive controls show why both the donor and recipient progression floors matter',
      v.targetFull.rule==='R3' && v.targetChosen.rule==='R4' && v.donorFull.rule==='R4' && v.donorChosen.rule==='R3',JSON.stringify(v));
    await page.evaluate(()=>{window.__originalSetItem=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===DRAFT_KEY) throw new Error('injected draft refusal');return window.__originalSetItem.call(this,k,v);};});
    await click(page,'[data-act="startIntelPriority"]');
    const startReview=await page.$eval('[data-action-review]',el=>el.textContent);
    await click(page,'[data-act="confirmActionReview"]');
    v=await page.evaluate(()=>({active:!!ACTIVE,failed:DRAFT_STORAGE_FAILED,disk:localStorage.getItem(DRAFT_KEY),
      snap:ACTIVE?.decisionSnapshot,plan:JSON.stringify(getState().plan),counts:ACTIVE?.exercises.map(e=>e.sets.length)}));
    check('a refused draft write retains the chosen workout in memory without overwriting disk',v.active && v.failed && v.disk===null &&
      v.snap?.adaptationKind==='priority-v1' && v.plan===initialPlan && v.counts.join(',')==='4,2,2,2',JSON.stringify(v));
    await page.evaluate(()=>{Storage.prototype.setItem=window.__originalSetItem;window.dispatchEvent(new Event('focus'));});
    check('retrying after storage recovery persists the same priority metadata',await page.evaluate(()=>{
      const raw=localStorage.getItem(DRAFT_KEY),d=raw&&JSON.parse(raw);return !DRAFT_STORAGE_FAILED && d &&
        d.startedAt===ACTIVE.startedAt && d.decisionSnapshot.priorityOption.targetId==='bb-bench';}));
    v=await page.evaluate(()=>{const t=ACTIVE.exercises[0],d=ACTIVE.exercises[2];return {
      target:recommend(getState(),t.id,Date.now(),recommendationPlan(getState(),t.id,'@active',0)),
      donor:recommend(getState(),d.id,Date.now(),recommendationPlan(getState(),d.id,'@active',2)),
      t,tSnap:ACTIVE.decisionSnapshot.exercises[0],d,dSnap:ACTIVE.decisionSnapshot.exercises[2],rest:ACTIVE.restSec};});
    check('the actual snapshot, live fields and details keep both conservative progression floors',
      v.tSnap.rule==='R4' && v.tSnap.planned===4 && v.target.rule==='R4' && v.t.sets.every(x=>Number(x.w)===50) &&
      v.dSnap.rule==='R4' && v.dSnap.planned===2 && v.donor.rule==='R4' && v.d.sets.every(x=>Number(x.w)===10) && v.rest===120,JSON.stringify(v));
    v=await page.evaluate(()=>{const snap=ACTIVE.decisionSnapshot,row=ACTIVE.exercises[2],entry=snap.exercises.splice(2,1)[0];
      const ref=recommendationPlan(getState(),row.id,'@active',2),rec=recommend(getState(),row.id,Date.now(),ref);
      snap.exercises.splice(2,0,entry);return {unknown:ref.priorityFloorUnknown,rule:rec.rule,load:rec.load,
        reason:rec.reasons.some(r=>r.text===t('intel.priorityFloorUnknown'))};});
    check('a damaged chosen snapshot holds progression and explains the missing floor',v.unknown && v.rule==='R4' && v.load===10 && v.reason,JSON.stringify(v));
    v=await page.evaluate(()=>{addSet(2);const r=ACTIVE.exercises[2].sets[2];const out={w:Number(r.w),count:ACTIVE.exercises[2].plan.sets};removeSet(2,2);return out;});
    check('an added live donor set uses the protected progression floor',v.w===10 && v.count===3,JSON.stringify(v));
    const captured=await page.evaluate(()=>({plan:JSON.stringify(getState().plan),snapshot:JSON.stringify(ACTIVE.decisionSnapshot),
      draft:localStorage.getItem(DRAFT_KEY),counts:ACTIVE.exercises.map(e=>e.sets.length),started:ACTIVE.startedAt}));
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    v=await page.evaluate(()=>({active:!!ACTIVE,snapshot:JSON.stringify(ACTIVE?.decisionSnapshot),plan:JSON.stringify(getState().plan),
      counts:ACTIVE?.exercises.map(e=>e.sets.length),draft:localStorage.getItem(DRAFT_KEY)}));
    check('reload restores the protected priority draft, exact snapshot and unchanged plan',v.active && v.snapshot===captured.snapshot &&
      v.plan===captured.plan && JSON.stringify(v.counts)===JSON.stringify(captured.counts) && v.draft===captured.draft,JSON.stringify(v));
    await page.evaluate(()=>{window.__clock=ACTIVE.startedAt;Date.now=()=>window.__clock;openTrain();});
    for(let e=0;e<captured.counts.length;e++)for(let n=0;n<captured.counts[e];n++){
      await input(page,`#sf_${e}_${n}_load`,e<2?'52.5':'12');await input(page,`#sf_${e}_${n}_reps`,'10');
      await click(page,`#logbtn_${e}_${n}`);await page.evaluate(()=>stopRest());
    }
    await page.evaluate(()=>{window.__clock=ACTIVE.startedAt+30*60000;});await click(page,'[data-act="finishSession"]');
    await page.waitForSelector('#doneOverlay',{visible:true});
    v=await page.evaluate(()=>{const s=getState(),r=s.sessions.find(x=>x.decisionSnapshot?.adaptationKind==='priority-v1'),
      o=r&&intelligencePriorityOutcome(s,r,Date.now());return {r,o,plan:JSON.stringify(s.plan),raw:localStorage.getItem(STORE_KEY),draft:localStorage.getItem(DRAFT_KEY)};});
    check('finishing records the chosen metadata and actual sets without changing the saved plan',v.r?.decisionSnapshot?.priorityOption?.targetId==='bb-bench' &&
      v.r.decisionSnapshot.priorityOption.original.length===4 && v.plan===captured.plan && v.draft===null &&
      !!JSON.parse(v.raw).sessions.find(x=>x.decisionSnapshot?.priorityOption),JSON.stringify(v.o));
    check('the outcome compares original, chosen and actual counts and compatible loads',v.o?.matches && v.o.gateSources &&
      v.o.items[0].before===3 && v.o.items[0].planned===4 && v.o.items[0].recorded===4 &&
      v.o.items[1].before===3 && v.o.items[1].planned===2 && v.o.items[1].recorded===2 &&
      v.o.items[0].comparison.after===52.5 && v.o.items[1].comparison.after===12,JSON.stringify(v.o));
    await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');await history(page);
    await click(page,'[data-remember="progress-log"] [data-act="openIntelWorkoutOutcome"]');
    v=await page.evaluate(()=>{const d=document.querySelector('[data-intel-priority-outcome]');return {text:d?.textContent,
      match:t('intel.priorityOutcomeMatch'),limit:t('intel.priorityOutcomeLimit'),title:t('intel.priorityOutcomeTitle')};});
    check('the workout review displays the real priority outcome and non-causal limitations',
      v.text?.includes('52.5') && v.text.includes('12') && v.text.includes(v.title) && v.text.includes(v.match) && v.text.includes(v.limit),JSON.stringify(v));
    await page.evaluate(axe.source);v=await page.evaluate(async()=>{const r=await axe.run('#sheetHost [role="dialog"]',{resultTypes:['violations']});
      return {violations:r.violations.map(x=>x.id),incomplete:r.incomplete.map(x=>x.id)};});
    check('the priority outcome dialog has no automated axe violations; incompletes need human review',v.violations.length===0,JSON.stringify(v));
    await close(page);
    /* Add a disposable later workout and reported fatigue to exercise the
       existing follow-up review; neither observation establishes cause. */
    await page.evaluate(()=>{const s=getState(),r=s.sessions.find(x=>x.decisionSnapshot?.priorityOption),start=r.date+5*86400000;
      s.sessions.push({id:'later-comparison',planId:'A',startedAt:start,date:start+20*60000,loadUnit:'kg',
        exercises:[{id:'bb-bench',sets:[{w:55,r:10,rir:2}]},{id:'db-curl',sets:[{w:14,r:10,rir:2}]}]});
      s.feelings.push({id:'later-fatigue',date:r.date+3600000,fatigue:2,fatigueChosen:true});
      window.__clock=start+21*60000;saveState();});
    await history(page);await click(page,'[data-remember="progress-log"] [data-act="openIntelWorkoutOutcome"]');
    v=await page.evaluate(()=>{const s=getState(),r=s.sessions.find(x=>x.decisionSnapshot?.priorityOption),report=intelligenceSessionOutcome(s,r,Date.now()),
      text=document.querySelector('#sheetHost [role="dialog"]')?.textContent;return {report,text,later:t('intel.outcomeLater')};});
    check('the existing review separately shows a later matching workout and reported fatigue',v.report?.items[0]?.followup?.status==='available' &&
      v.report.items[0].followup.after.w===55 && v.report.feeling?.level===2 && v.text.includes(v.later) && v.text.includes('55'),JSON.stringify(v.report));
    await close(page);
    await page.evaluate(()=>{const s=getState(),r=s.sessions.find(x=>x.decisionSnapshot?.priorityOption);r.exercises[2].sets.pop();saveState();});
    await history(page);await click(page,'[data-remember="progress-log"] [data-act="openIntelWorkoutOutcome"]');
    check('after a logged set is removed the review explicitly reports a mismatch',await page.evaluate(()=>
      document.querySelector('[data-intel-priority-outcome]').textContent.includes(t('intel.priorityOutcomeDifferent'))));
    await close(page);
    await page.evaluate(()=>{const s=getState();s.sessions.find(x=>x.id==='older').exercises[0].sets[0].w=49;saveState();});
    await history(page);await click(page,'[data-remember="progress-log"] [data-act="openIntelWorkoutOutcome"]');
    check('editing an earlier source withholds its comparison in the visible review',await page.evaluate(()=>
      document.querySelector('[data-intel-priority-outcome]').textContent.includes(t('intel.prioritySourceChanged'))));
    await close(page);
    if(!url.startsWith('file:')) await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    /* Retain the synthetic follow-up instant after reload rather than making
       the deliberately advanced workout and fatigue report future records. */
    await page.evaluate(()=>{window.__clock=getState().sessions.find(x=>x.id==='later-comparison').date+60000;
      Date.now=()=>window.__clock;});
    await history(page);await click(page,'[data-remember="progress-log"] [data-act="openIntelWorkoutOutcome"]');
    check('the recorded priority outcome remains available after an offline reload',await page.evaluate(()=>{
      const d=document.querySelector('[data-intel-priority-outcome]');return d && d.textContent.includes(t('intel.priorityOutcomeTitle')) &&
        d.textContent.includes(t('intel.priorityOutcomeDifferent')) && d.textContent.includes(t('intel.prioritySourceChanged'));}));
    check('the real priority journey raised no uncaught browser errors',errors.length===0,errors.join('; '));
    check('the in-page confirmation named the chosen exercises',startReview.includes('Bench') && startReview.includes('Curl') && dialogs.length===0,dialogs.join('; '));
    await ctx.close();
  }finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
  console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
