/* Real planned session, opt-in, voluntary order report, source edits,
   rollback, translations, keyboard and offline journeys. Synthetic data only. */
const path=require('path'),{pathToFileURL}=require('url');
const puppeteer=require('puppeteer'),axe=require('axe-core'),startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;let passed=0,failed=0,acceptDialog=true;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function input(page,selector,value){await page.waitForSelector(selector,{visible:true,timeout:10000});
  await page.$eval(selector,(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},value);}
async function close(page){await click(page,'#sheetHost [data-act="closeSheet"]');}
async function progress(page){await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});}
(async()=>{
  const server=target?null:await startServer();
  const url=target?(/^https?:\/\//.test(target)?target:pathToFileURL(path.resolve(target)).href):`http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const ctx=await browser.createBrowserContext(),page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>acceptDialog?d.accept():d.dismiss());
    await page.setViewport({width:320,height:800,deviceScaleFactor:1});
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{
      chooseLang('en');finishOnboarding();const s=getState(),now=Date.now(),D=86400000,H=3600000;
      Object.assign(s.profile,{unit:'kg',emphasis:'custom',priorities:['chest'],limits:[]});
      s.sessions=[{id:'baseline',date:now-4*D,startedAt:now-4*D-H,planId:'A',loadUnit:'kg',
        exercises:[{id:'bb-bench',plan:{sets:1},sets:[{w:50,r:8,rir:2}]}]}];
      s.sleep=[{id:'sleep',start:toLocalInput(now-12*H),end:toLocalInput(now-4*H)}];
      s.feelings=[{id:'fatigue',date:now-H,fatigue:1,fatigueChosen:true}];
      s.intelligence.nutrition=[{id:'food',day:dateKey(addDays(startOfDay(now),-1)),protein:90}];
      s.plan={mode:'std',split:1,restSec:120,builtAt:now,sessions:[{id:'A',name:'Upper',focus:['chest'],exercises:[
        {id:'ohp',sets:2,reps:[6,10],rir:2},{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};
      saveState();go('session');
    });
    let value=await page.evaluate(()=>({before:JSON.stringify(getState()),disk:localStorage.getItem(STORE_KEY),
      decision:decidePlan(getState(),getState().plan.sessions[0],Date.now()),order:getState().plan.sessions[0].exercises.map(x=>x.id)}));
    const initialDecision=value.decision;
    await page.evaluate(()=>{window.__readDisk=localStorage.getItem(STORE_KEY);window.__readState=JSON.stringify(getState());});
    await click(page,'[data-remember="plan-intelligence-A"] > summary');
    value=await page.evaluate(()=>{const d=document.querySelector('[data-remember="plan-intelligence-A"]');return {text:d.textContent,
      intro:t('intel.planSequenceIntro'),nutrition:t('intel.planNutrition',{n:1}),sleep:t('intel.planSleepLogged',{n:1,h:8}),
      priority:t('intel.planPriority',{n:2,exercise:t('ex.bb-bench'),muscle:t('mg.chest')}),open:d.open,
      noWrites:localStorage.getItem(STORE_KEY)===window.__readDisk && JSON.stringify(getState())===window.__readState};});
    check('the plan disclosure combines logged sleep, nutrition, mapped overlap and chosen focus',value.open &&
      value.text.includes(value.intro) && value.text.includes(value.nutrition) && value.text.includes(value.sleep) &&
      value.text.includes(value.priority) && value.text.includes('Barbell Bench Press') && value.noWrites,JSON.stringify(value));
    check('the contextual disclosure never changes the existing safety decision or plan',await page.evaluate(initial=>{
      const d=decidePlan(getState(),getState().plan.sessions[0],Date.now());return d.state===initial.state && d.severity===initial.severity &&
        getState().plan.sessions[0].exercises.map(x=>x.id).join(',')==='ohp,bb-bench';},initialDecision));
    await click(page,'[data-act="togglePlanEdit"]');
    value=await page.evaluate(()=>{const b=document.querySelector('[data-act="movePlanExercise"][data-a2="1"][data-a3="-1"]');return b &&
      {label:b.getAttribute('aria-label'),expected:t('intel.moveUp',{exercise:t('ex.bb-bench')})};});
    check('manual reorder arrows have translated, exercise-specific accessible names',value && value.label===value.expected);
    await click(page,'[data-act="movePlanExercise"][data-a2="1"][data-a3="-1"]');
    check('only an explicit manual move changes the plan',await page.evaluate(()=>getState().plan.sessions[0].exercises.map(x=>x.id).join(',')==='bb-bench,ohp'));
    await click(page,'[data-act="movePlanExercise"][data-a2="1"][data-a3="-1"]');
    check('a second manual move restores the original sequence',await page.evaluate(()=>getState().plan.sessions[0].exercises.map(x=>x.id).join(',')==='ohp,bb-bench'));
    await click(page,'[data-act="togglePlanEdit"]');
    await page.evaluate(()=>{const s=getState();s.feelings.push({id:'ill',date:Date.now(),illness:1});saveState();go('session');});
    acceptDialog=false;await click(page,'[data-act="startSession"][data-a1="A"]');acceptDialog=true;
    check('the existing illness stop warning and a cancelled confirmation still prevent a start',await page.evaluate(()=>
      decidePlan(getState(),getState().plan.sessions[0],Date.now()).state==='stop' && !ACTIVE));
    await page.evaluate(()=>{getState().feelings=getState().feelings.filter(x=>x.id!=='ill');saveState();});
    await progress(page);await click(page,'[data-act="openIntelResponse"]');
    check('the response profile starts off and its optional privacy disclosure is visible',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return !getState().intelligence.responseProfileEnabled &&
        d.textContent.includes(t('intel.responseOff')) && d.textContent.includes(t('intel.responsePrivacy'));
    }));
    await click(page,'[data-act="toggleIntelResponse"]');
    check('only explicit opt-in enables copying eligible response context',await page.evaluate(()=>
      getState().intelligence.responseProfileEnabled===true && JSON.parse(localStorage.getItem(STORE_KEY)).intelligence.responseProfileEnabled===true));
    await close(page);await page.evaluate(()=>go('session'));
    await click(page,'[data-act="startSession"][data-a1="A"]');
    value=await page.evaluate(()=>({snap:ACTIVE?.decisionSnapshot,draft:JSON.parse(localStorage.getItem(DRAFT_KEY)),start:ACTIVE?.startedAt}));
    check('the planned order and eligible baseline are frozen in the real protected draft, but no priority or order answer is copied',
      value.snap && value.snap.sequence.items.map(x=>x.id).join(',')==='ohp,bb-bench' && !('priority' in value.snap.sequence) &&
      !!value.snap.responseProfile && value.snap.responseProfile.items.some(x=>x.id==='bb-bench' && x.baseline.w===50) &&
      !('sequenceReport' in value.draft) && JSON.stringify(value.snap.sequence)===JSON.stringify(value.draft.decisionSnapshot.sequence),JSON.stringify(value));
    const frozen=JSON.stringify(value.snap.sequence);
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    check('a reload restores the exact frozen plan instead of reconstructing it',await page.evaluate(x=>
      !!ACTIVE && JSON.stringify(ACTIVE.decisionSnapshot.sequence)===x,frozen));
    for(const [i,id,sets] of [[0,'ohp',2],[1,'bb-bench',1]]){
      const opener=`[data-act="exOpen"][data-a1="${id}"][data-a3="${i}"]`;
      if(!await page.$eval(opener,e=>e.parentElement.open)) await click(page,opener);
      for(let j=0;j<sets;j++){
        await input(page,`#sf_${i}_${j}_load`,id==='ohp'?'30':'55');await input(page,`#sf_${i}_${j}_reps`,'8');
        await click(page,`#logbtn_${i}_${j}`);await page.evaluate(()=>stopRest());
      }
    }
    await click(page,'[data-act="finishSession"]');await page.waitForSelector('#doneOverlay',{visible:true});
    await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');await progress(page);
    value=await page.evaluate(()=>{const s=getState(),session=s.sessions.find(x=>x.id!=='baseline'),study=intelligenceResponseStudy(s,'bb-bench',Date.now());
      window.__sequenceId=session.id;return {id:session.id,sets:session.exercises.map(x=>x.sets.length),report:session.sequenceReport,
        sequence:study.observations[0]?.context.sequence,n:study.sequenceGroup.n,baseline:study.observations[0]?.before.w,after:study.observations[0]?.after.w};});
    check('a real saved workout yields the actual same-rep result, but no claimed exercise order',
      value.sets.join(',')==='2,1' && !value.report && value.sequence===null && value.n===0 && value.baseline===50 && value.after===55,JSON.stringify(value));
    await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelSequence"]');
    value=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,
      intro:t('intel.sequenceIntro'),privacy:t('intel.sequencePrivacy'),question:t('intel.sequenceQuestion'),
      unanswered:t('intel.sequenceUnanswered'),yes:d.querySelector('[data-a2="planned"]')?.getAttribute('aria-pressed')};});
    check('the review explains the voluntary question, privacy, missing set times and unanswered state',
      value.text.includes(value.intro) && value.text.includes(value.privacy) && value.text.includes(value.question) &&
      value.text.includes(value.unanswered) && value.yes==='false',JSON.stringify(value));
    await page.evaluate(()=>{window.__disk=localStorage.getItem(STORE_KEY);window.__originalSet=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===STORE_KEY) throw new DOMException('synthetic quota','QuotaExceededError');return window.__originalSet.call(this,k,v);};});
    await click(page,'#sheetHost [data-act="saveIntelSequence"][data-a2="planned"]');
    check('a refused order-report write rolls back without damaging the workout or closing the form',await page.evaluate(()=>{
      const session=getState().sessions.find(x=>x.id===window.__sequenceId);return !session.sequenceReport &&
        localStorage.getItem(STORE_KEY)===window.__disk && !!document.querySelector('#sheetHost [role="dialog"]') &&
        document.getElementById('toast').textContent===t('intel.writeFailed');}));
    await page.evaluate(()=>{Storage.prototype.setItem=window.__originalSet;window.dispatchEvent(new Event('focus'));});
    await page.waitForFunction(()=>!STORAGE_FAILED);
    await click(page,'#sheetHost [data-act="saveIntelSequence"][data-a2="planned"]');
    value=await page.evaluate(()=>{const s=getState(),session=s.sessions.find(x=>x.id===window.__sequenceId),study=intelligenceResponseStudy(s,'bb-bench',Date.now());
      return {report:session.sequenceReport,prior:intelligenceSequencePrior(s,session,'bb-bench',Date.now()),
        context:study.observations[0]?.context.sequence,n:study.sequenceGroup.n,enough:study.sequenceGroup.enough,
        disk:JSON.parse(localStorage.getItem(STORE_KEY)).sessions.find(x=>x.id===session.id).sequenceReport,
        pressed:document.querySelector('#sheetHost [data-a2="planned"]')?.getAttribute('aria-pressed')};});
    check('an explicit answer persists and joins the two logged earlier mapped sets to the actual outcome',
      value.report?.choice==='planned' && JSON.stringify(value.report)===JSON.stringify(value.disk) && value.prior?.value===2 &&
      value.context?.value===2 && value.n===1 && !value.enough && value.pressed==='true',JSON.stringify(value));
    await page.keyboard.press('Escape');
    check('Escape immediately after saving returns focus to the real order-review trigger',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.dataset.act==='openIntelSequence'));
    await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelSequence"]');
    await click(page,'#sheetHost [data-act="saveIntelSequence"][data-a2="different"]');
    check('a different/interleaved answer removes the sequence context without changing the workout',await page.evaluate(()=>{
      const s=getState(),x=s.sessions.find(x=>x.id===window.__sequenceId);return x.sequenceReport.choice==='different' &&
        x.exercises[0].sets.length===2 && intelligenceResponseStudy(s,'bb-bench',Date.now()).sequenceGroup.n===0;}));
    await click(page,'#sheetHost [data-act="saveIntelSequence"][data-a2="unsure"]');
    check('an unsure answer also never becomes a claimed order',await page.evaluate(()=>{
      const s=getState(),x=s.sessions.find(x=>x.id===window.__sequenceId);return x.sequenceReport.choice==='unsure' &&
        !intelligenceSequencePrior(s,x,'bb-bench',Date.now());}));
    await click(page,'#sheetHost [data-act="saveIntelSequence"][data-a2="planned"]');await close(page);
    await click(page,'[data-act="openIntelResponse"]');
    value=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,
      title:t('intel.responseFactor.sequence'),method:t('intel.responseSequenceMethod'),threshold:t('intel.responseThreshold',{n:5})};});
    check('the shared response profile exposes the observed order factor and withholds under-threshold medians',
      value.text.includes(value.title) && value.text.includes(value.method) && value.text.includes(value.threshold),JSON.stringify(value));
    await click(page,'#sheetHost [data-response="group-sequence"] > summary');
    check('the sequence comparison reveals its actual pair and reported count, not a made-up fatigue value',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return d.textContent.includes('50 kg') && d.textContent.includes('55 kg') &&
        d.textContent.includes(t('intel.responseSequenceValue',{value:'2',muscle:t('mg.chest')}));}));
    await close(page);
    /* Exercise the real history editor: deleting one of two preceding sets
       changes the checksum but leaves the workout and its planned rows intact. */
    await page.evaluate(()=>{document.querySelector('[data-remember="progress-log"]').open=true;});
    await click(page,'[data-remember="progress-log"] [data-act="openSessionEditor"][data-a2="0"]');
    await click(page,'#sheetHost [data-act="deleteEditedSet"][data-a1="0"]');await close(page);
    await progress(page);await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelSequence"]');
    check('a real set deletion makes the earlier answer stale rather than revising it silently',await page.evaluate(()=>{
      const s=getState(),x=s.sessions.find(x=>x.id===window.__sequenceId),d=document.querySelector('#sheetHost [role="dialog"]');
      return x.exercises[0].sets.length===1 && d.textContent.includes(t('intel.sequenceChanged')) &&
        !intelligenceSequenceReport(s,x,Date.now()) && intelligenceResponseStudy(s,'bb-bench',Date.now()).sequenceGroup.n===0;}));
    await click(page,'#sheetHost [data-act="saveIntelSequence"][data-a2="planned"]');
    check('a new explicit answer uses the corrected one-set count',await page.evaluate(()=>{
      const s=getState(),x=s.sessions.find(x=>x.id===window.__sequenceId);return intelligenceSequencePrior(s,x,'bb-bench',Date.now())?.value===1;}));
    await page.evaluate(()=>{window.__disk=localStorage.getItem(STORE_KEY);window.__originalSet=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===STORE_KEY) throw new DOMException('synthetic quota','QuotaExceededError');return window.__originalSet.call(this,k,v);};});
    await click(page,'#sheetHost [data-act="deleteIntelSequence"]');await click(page,'[data-act="confirmActionReview"]');
    check('a refused deletion restores the report and saved bytes',await page.evaluate(()=>{
      const x=getState().sessions.find(x=>x.id===window.__sequenceId);return x.sequenceReport?.choice==='planned' &&
        localStorage.getItem(STORE_KEY)===window.__disk && document.getElementById('toast').textContent===t('intel.writeFailed');}));
    await page.evaluate(()=>{Storage.prototype.setItem=window.__originalSet;window.dispatchEvent(new Event('focus'));});
    await page.waitForFunction(()=>!STORAGE_FAILED);await click(page,'#sheetHost [data-act="deleteIntelSequence"]');
    await click(page,'[data-act="confirmActionReview"]');
    check('explicit deletion removes only the order report; the workout and response snapshot remain',await page.evaluate(()=>{
      const s=getState(),x=s.sessions.find(x=>x.id===window.__sequenceId),disk=JSON.parse(localStorage.getItem(STORE_KEY)).sessions.find(row=>row.id===x.id);
      return !x.sequenceReport && x.exercises[0].sets.length===1 && !!x.decisionSnapshot.responseProfile &&
        !intelligenceSequencePrior(s,x,'bb-bench',Date.now()) && !disk?.sequenceReport;}));
    await close(page);
    /* Check all seven languages in both themes at a narrow viewport. */
    for(const theme of ['dark','paper']) for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('session');
        document.querySelector('[data-remember="plan-intelligence-A"]').open=true;},{theme,lang});
      value=await page.evaluate(()=>{const d=document.querySelector('[data-remember="plan-intelligence-A"]');return {
        text:d.textContent,intro:t('intel.planSequenceIntro'),sleep:t('intel.planSleepLogged',{n:1,h:8}),
        doc:document.documentElement.scrollWidth,view:innerWidth,dir:document.documentElement.dir};});
      const planOK=value.text.includes(value.intro) && !/intel\.plan[A-Z]/.test(value.text) && value.doc<=value.view &&
        (lang==='ar'?value.dir==='rtl':value.dir!=='rtl');
      await progress(page);await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelSequence"]');
      value=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,
        question:t('intel.sequenceQuestion'),privacy:t('intel.sequencePrivacy'),method:t('intel.responseSequenceMethod'),
        doc:document.documentElement.scrollWidth,view:innerWidth,width:d.scrollWidth,client:d.clientWidth,
        labelled:!!d.getAttribute('aria-label'),group:!!d.querySelector('[role="group"][aria-label]')};});
      check(theme+' / '+lang+': plan and optional report fit and remain fully translated',planOK && value.text.includes(value.question) &&
        value.text.includes(value.privacy) && value.text.includes(value.method) && value.doc<=value.view && value.width<=value.client+1 &&
        value.labelled && value.group,JSON.stringify(value));
      if(process.env.ANCESTOR_SEQUENCE_SCREENS==='1' && theme==='paper' && lang==='fr')
        await page.screenshot({path:'/tmp/ancestor-v55-sequence-paper-fr.png'});
      await close(page);
    }
    await page.evaluate(()=>{setLang('en');setDisplay('theme','dark');go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});
    await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelSequence"]');
    await page.evaluate(axe.source);
    value=await page.evaluate(async()=>{const r=await axe.run('#sheetHost [role="dialog"]',{resultTypes:['violations']});
      return r.violations.map(x=>({id:x.id,nodes:x.nodes.length}));});
    check('the new order dialog has no automated axe violations',value.length===0,JSON.stringify(value));
    if(process.env.ANCESTOR_SEQUENCE_SCREENS==='1') await page.screenshot({path:'/tmp/ancestor-v55-sequence-dark.png'});
    await close(page);
    if(!target){
      await page.evaluate(async()=>navigator.serviceWorker.ready);
      await page.waitForFunction(async()=>{const c=await caches.open('ancestor-'+APP_BUILD);return !!(await c.match('./js/ui/intelligence.js'));},{timeout:30000});
    }
    await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await progress(page);await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelSequence"]');
    check('the saved workout, optional review and privacy explanation remain available offline',await page.evaluate(()=>{
      const s=getState(),x=s.sessions.find(x=>x.id===window.__sequenceId) || s.sessions.find(x=>x.id!=='baseline'),d=document.querySelector('#sheetHost [role="dialog"]');
      return x && x.exercises[0].sets.length===1 && !x.sequenceReport && d.textContent.includes(t('intel.sequencePrivacy')) &&
        d.textContent.includes(t('intel.sequenceUnanswered'));}));
    check('the full journey produces no uncaught browser errors',errors.length===0,errors.join('; '));
    await ctx.close();
  }finally{await browser.close();if(server) await new Promise(r=>server.close(r));}
  console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
