/* Real Chromium journeys for optional intelligence inputs, safety,
   prospective snapshots, privacy, localization and storage failures. */
const path=require('path');const {pathToFileURL}=require('url');
const puppeteer=require('puppeteer'),axe=require('axe-core');
const startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;
let passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,sel){
  const el=await page.waitForSelector(sel,{visible:true,timeout:10000});
  await el.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();
}
async function input(page,sel,value){
  await page.waitForSelector(sel,{visible:true});
  await page.$eval(sel,(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},value);
}
async function openFold(page){
  await page.evaluate(()=>{go('progress');const d=document.querySelector('[data-remember="progress-intelligence"]');if(d)d.open=true;});
  await page.waitForSelector('[data-act="openIntelContext"]',{visible:true});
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
      chooseLang('en');finishOnboarding();const s=getState();s.profile.unit='kg';s.profile.shiftType='none';s.sessions=[];
      s.plan={mode:'std',split:2,restSec:120,builtAt:Date.now(),sessions:[
        {id:'A',name:'Upper',focus:['chest'],exercises:[{id:'bb-bench',sets:3,reps:[6,10],rir:2}]},
        {id:'B',name:'Lower',focus:['quads'],exercises:[{id:'bb-squat',sets:2,reps:[5,8],rir:2}]}
      ]};saveState();go('home');
    });
    let value=await page.evaluate(()=>({decision:decide(getState(),['bb-bench'],Date.now()),
      screen:document.querySelector('#screenBody').textContent,missing:t('intel.unknown')}));
    check('empty-history Today is unknown, with no fabricated readiness percentage',
      value.decision.state==='unknown' && value.decision.ratio===null && value.screen.includes(value.missing),JSON.stringify(value));
    await page.evaluate(()=>{go('session');selectPlanDay('A');});
    value=await page.evaluate(()=>({text:document.querySelector('.plan-days').textContent,unknown:t('intel.unknown')}));
    check('the planner also shows unknown instead of an invented 100 percent',value.text.includes(value.unknown) && !value.text.includes('100%'),JSON.stringify(value));

    await page.evaluate(()=>{
      const s=getState();window.__planBeforeInvalid=JSON.parse(JSON.stringify(s.plan));
      s.plan.sessions=[s.plan.sessions[0]];
      s.plan.sessions[0].exercises.push({id:'not-in-library',sets:1000000000000000,reps:[6,10],rir:2});
      saveState();go('home');
    });
    value=await page.evaluate(()=>({text:document.querySelector('#screenBody').textContent,
      label:t('intel.planInvalidEntry',{exercise:'not-in-library'}),duration:estimatedMinutes(getState().plan.sessions[0],120)}));
    check('Today identifies an invalid imported row without inventing a target or duration',value.text.includes(value.label) && value.duration===null,JSON.stringify(value));
    await page.evaluate(()=>{startSession('A');go('session');selectPlanDay('A');});
    value=await page.evaluate(()=>({active:!!ACTIVE,disabled:document.querySelector('[data-act="startSession"][data-a1="A"]').disabled,
      text:document.querySelector('#screenBody').textContent,warning:t('intel.planInvalidBody')}));
    check('both a stale direct launch and the planner block invalid prescriptions',!value.active && value.disabled && value.text.includes(value.warning));
    await click(page,'[data-act="togglePlanEdit"]');await click(page,'[data-act="removePlanExercise"][data-a1="A"][data-a2="1"]');
    await click(page,'[data-act="startSession"][data-a1="A"]');
    check('the invalid row can be explicitly removed and the remaining plan started',await page.evaluate(()=>
      !!ACTIVE && ACTIVE.exercises.length===1 && ACTIVE.exercises[0].id==='bb-bench'));
    await page.evaluate(()=>{discardSession();confirmActionReview();const s=getState();s.plan=window.__planBeforeInvalid;PLAN_EDIT=false;saveState();go('home');});

    await openFold(page);await click(page,'[data-act="openIntelReport"][data-a1="30"]');
    check('a first-use report admits missing strength, sleep, fatigue and measurements',await page.evaluate(()=>{
      const text=document.querySelector('#sheetHost [role="dialog"]').textContent;
      return ['reportStrengthEmpty','reportSleepEmpty','reportFatigueEmpty','reportMeasurementEmpty']
        .every(k=>text.includes(t('intel.'+k)));
    }));
    await close(page);
    await page.evaluate(()=>{window.__emptyFrequencyState=JSON.stringify(getState());window.__emptyFrequencyDisk=localStorage.getItem(STORE_KEY);});
    await click(page,'[data-act="openIntelFrequency"]');
    check('first-use frequency exploration reports insufficient exercise history without inventing data or changing the record',
      await page.evaluate(()=>{const text=document.querySelector('#sheetHost [role="dialog"]').textContent;
        return text.includes(t('intel.frequencyStudyEmpty')) && !document.querySelector('#intel_freq_ex') &&
          JSON.stringify(getState())===window.__emptyFrequencyState && localStorage.getItem(STORE_KEY)===window.__emptyFrequencyDisk;}));
    await close(page);await click(page,'[data-act="openIntelVolume"]');
    check('first-use volume exploration reports missing exercise history and remains read-only',
      await page.evaluate(()=>{const text=document.querySelector('#sheetHost [role="dialog"]').textContent;
        return text.includes(t('intel.frequencyStudyEmpty')) && text.includes(t('intel.volumeStudyLimit')) &&
          !document.querySelector('#intel_volume_ex') && JSON.stringify(getState())===window.__emptyFrequencyState &&
          localStorage.getItem(STORE_KEY)===window.__emptyFrequencyDisk;}));
    await close(page);await click(page,'[data-act="openIntelContext"]');
    value=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      privacy:t('intel.privacy'),sex:document.querySelector('#intel_sex').value,medical:document.querySelector('#intel_medical').value}));
    check('personal context is optional and its local, unencrypted export policy is visible',
      value.text.includes(value.privacy) && value.sex==='' && value.medical==='');
    await input(page,'#intel_age','16');await input(page,'#intel_sex','other');await input(page,'#intel_medical','yes');
    await input(page,'#intel_family','yes');await input(page,'#intel_stress','high');await click(page,'[data-act="saveIntelContext"]');
    value=await page.evaluate(()=>({c:getState().intelligence.context,d:decide(getState(),['bb-bench'],Date.now()),
      exp:JSON.parse(exportJSON()).intelligence.context}));
    check('age, sex, illness, family and stress save only when supplied',
      value.c.age===16 && value.c.sex==='other' && value.c.medical==='yes' && value.c.family==='yes' && value.c.stress==='high');
    check('optional age and condition contribute conservative, explained caution',
      value.d.severity>=2 && value.d.reasons.some(r=>r.k==='ageContext') && value.d.reasons.some(r=>r.k==='medicalContext'));
    check('optional context is included in explicit user exports',value.exp.family==='yes' && value.exp.age===16);
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    check('optional context survives a full reload',await page.evaluate(()=>getState().intelligence.context.medical==='yes'));
    await openFold(page);await click(page,'[data-act="openIntelContext"]');
    for(const [sel,v] of [['#intel_age',''],['#intel_sex',''],['#intel_medical',''],['#intel_family',''],['#intel_stress','']])await input(page,sel,v);
    await click(page,'[data-act="saveIntelContext"]');
    check('clearing optional context removes the answers rather than inferring no',await page.evaluate(()=>{
      const c=getState().intelligence.context;return c.age===null && c.sex===null && c.medical===null && c.family===null && c.stress===null;
    }));

    await openFold(page);await click(page,'[data-act="openIntelSoreness"]');
    await input(page,'#intel_muscle','chest');await input(page,'#intel_sore','3');await click(page,'[data-act="saveIntelSoreness"]');
    value=await page.evaluate(()=>({rows:getState().intelligence.soreness,d:decide(getState(),['bb-bench'],Date.now())}));
    check('a real local soreness entry influences the planned session conservatively',
      value.rows.length===1 && value.rows[0].level===3 && value.d.severity>=3 && value.d.reasons.some(r=>r.k==='localSoreness'));
    await openFold(page);await click(page,'[data-act="openIntelSoreness"]');await click(page,'[data-act="deleteIntelEntry"][data-a1="soreness"]');
    await click(page,'[data-act="confirmActionReview"]');
    check('an optional local report can be deleted',await page.evaluate(()=>getState().intelligence.soreness.length===0));

    await openFold(page);await click(page,'[data-act="openIntelNutrition"]');
    await click(page,'[data-act="saveIntelNutrition"]');
    check('empty nutrition entries are refused while the form stays open',await page.evaluate(()=>
      getState().intelligence.nutrition.length===0 && !!document.querySelector('#intel_n_protein')));
    await input(page,'#intel_n_protein','100');await input(page,'#intel_n_water','2');await click(page,'[data-act="saveIntelNutrition"]');
    check('partial daily protein and water totals are stored without targets',await page.evaluate(()=>{
      const a=getState().intelligence.nutrition;return a.length===1 && a[0].protein===100 && a[0].water===2 && !('energy' in a[0]);
    }));
    await openFold(page);await click(page,'[data-act="openIntelNutrition"]');await input(page,'#intel_n_protein','110');
    await click(page,'[data-act="saveIntelNutrition"]');await click(page,'[data-act="confirmActionReview"]');
    check('replacing a day is explicit and does not silently retain blank fields',await page.evaluate(()=>{
      const a=getState().intelligence.nutrition;return a.length===1 && a[0].protein===110 && !('water' in a[0]);
    }));
    await openFold(page);await click(page,'[data-act="openIntelMeasurements"]');
    await input(page,'#intel_m_site','arm');await input(page,'#intel_m_side','left');await input(page,'#intel_m_cm','31');
    await page.evaluate(()=>{window._intelSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
      if(k===STORE_KEY)throw new Error('simulated primary write failure');return window._intelSetItem.call(this,k,v);};});
    await click(page,'[data-act="saveIntelMeasurement"]');
    value=await page.evaluate(()=>({count:getState().intelligence.measurements.length,open:!!document.querySelector('#intel_m_cm'),failed:STORAGE_FAILED}));
    check('a refused primary write preserves the form and does not append an unsaved measurement',value.count===0 && value.open && value.failed,JSON.stringify(value));
    await page.evaluate(()=>{Storage.prototype.setItem=window._intelSetItem;});await click(page,'[data-act="saveIntelMeasurement"]');
    check('retry saves exactly one measurement after storage recovers',await page.evaluate(()=>getState().intelligence.measurements.length===1 && !STORAGE_FAILED));
    await openFold(page);await click(page,'[data-act="openIntelMeasurements"]');
    const yesterday=await page.evaluate(()=>dateKey(addDays(startOfDay(Date.now()),-1)));
    await input(page,'#intel_m_day',yesterday);await input(page,'#intel_m_site','arm');await input(page,'#intel_m_side','left');await input(page,'#intel_m_cm','30');
    await click(page,'[data-act="saveIntelMeasurement"]');await openFold(page);await click(page,'[data-act="openIntelMeasurements"]');
    value=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,expected:t('intel.measureChange',{n:1})}));
    check('matching site and side are compared as tape measurements, not muscle growth',value.text.includes(value.expected));await close(page);

    await page.evaluate(()=>{
      const s=getState(),n=Date.now(),D=86400000;
      s.plan.sessions=[{id:'A',name:'Upper',focus:['chest'],exercises:[{id:'bb-bench',sets:3,reps:[6,10],rir:2}]}];
      s.sessions=Array.from({length:6},(_,i)=>({id:'fixture'+i,date:n-(15-i*2)*D,
        startedAt:n-(15-i*2)*D-3600000,planId:'A',exercises:[{id:'bb-bench',plan:{sets:3},sets:[{w:50+i*2,r:8,rir:2}]}]}));
      s.sleep=[{start:toLocalInput(n-12*3600000),end:toLocalInput(n-4*3600000)}];saveState();
    });
    await openFold(page);await click(page,'[data-act="openIntelExperiments"]');
    const dates=await page.evaluate(()=>{const n=Date.now(),D=86400000;return [dateKey(n-16*D),dateKey(n-9*D),dateKey(n-D)];});
    await input(page,'#intel_e_hyp','Does a schedule change coincide with my performance?');await input(page,'#intel_e_ex','bb-bench');
    await input(page,'#intel_e_variable','frequency');await input(page,'#intel_e_baseline',dates[0]);await input(page,'#intel_e_change',dates[1]);
    await input(page,'#intel_e_end',dates[2]);await click(page,'[data-act="saveIntelExperiment"]');
    await openFold(page);await click(page,'[data-act="openIntelExperiments"]');
    value=await page.evaluate(()=>({count:getState().intelligence.experiments.length,text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      counts:t('intel.experimentCounts',{before:3,after:3}),limit:t('intel.experimentLimit')}));
    check('experiment form stores a hypothesis and reports actual before/after samples with limitations',
      value.count===1 && value.text.includes(value.counts) && value.text.includes(value.limit),JSON.stringify(value));await close(page);

    await openFold(page);await click(page,'[data-act="openIntelForecasts"]');
    value=await page.evaluate(()=>({buttons:document.querySelectorAll('[data-act="saveIntelForecast"]').length,
      text:document.querySelector('#sheetHost [role="dialog"]').textContent}));
    check('logged history and sleep expose prospective, explicitly uncertain forecasts',value.buttons>0 && value.text.includes('biological measurement'),JSON.stringify(value));
    if(value.buttons){
      await click(page,'[data-act="saveIntelForecast"][data-a1="24"]');
      value=await page.evaluate(()=>getState().intelligence.forecasts[0]);
      check('saving a forecast records a future time, status and original inputs',value && value.forAt>value.madeAt && value.planId==='A' && value.loggedSleep);
      await page.evaluate(()=>{const when=getState().intelligence.forecasts[0].forAt;Date.now=()=>when+1000;});
      await openFold(page);await click(page,'[data-act="openIntelForecasts"]');
      await click(page,'[data-act="reviewIntelForecast"][data-a2="modify"]');
      check('later explicit feedback is saved against the original forecast',await page.evaluate(()=>{
        const f=getState().intelligence.forecasts[0];return f.outcome==='modify' && f.reviewedAt>=f.forAt && f.madeAt<f.forAt;
      }));
      /* A clock-controlled later workout is made through the real logger, not
         inserted as a fabricated forecast outcome. */
      await page.evaluate(()=>{go('session');selectPlanDay('A');});
      await click(page,'[data-act="startSession"][data-a1="A"]');
      await input(page,'#sf_0_0_load','60');await input(page,'#sf_0_0_reps','8');
      await click(page,'#logbtn_0_0');await page.evaluate(()=>{
        stopRest();const finishAt=Date.now()+60000;Date.now=()=>finishAt;finishSession();
      });
      await page.waitForSelector('#doneOverlay',{visible:true});
      await page.evaluate(()=>{closeCompletion('progress');openSheet('feel');pickFeel('fatigue',2);saveFeel();});
      await openFold(page);await click(page,'[data-act="openIntelForecasts"]');
      value=await page.evaluate(()=>{
        const f=getState().intelligence.forecasts[0],session=intelligenceForecastSession(getState(),f,Date.now());
        const text=document.querySelector('#sheetHost [role="dialog"]').textContent;
        return {matched:!!session,text,fatigue:!!intelligenceForecastFeeling(getState(),f,Date.now()),
          match:t('intel.matchSession',{date:session?dateKey(session.date):''}),limit:t('intel.reviewLimit'),
          hint:t('intel.sessionReviewHint')};
      });
      check('a later real workout and fatigue report are shown with the forecast without claiming validated accuracy',
        value.matched && value.fatigue && value.text.includes(value.match) &&
        value.text.includes('last saved set: 60 kg · 8 reps · 1 sets logged') && value.text.includes(value.hint) &&
        value.text.includes('Fatigue reported') && value.text.includes(value.limit),JSON.stringify(value));
      await close(page);
    }
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{go('session');selectPlanDay('A');});
    await click(page,'[data-act="openWhy"][data-a1="decision"][data-a3="A"]');
    value=await page.evaluate(()=>({plan:WHY_PRESENTED && WHY_PRESENTED.planId,text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      hint:t('intel.choiceHint')}));
    check('Why follows the selected plan and explains that a choice does not alter it',value.plan==='A' && value.text.includes(value.hint));
    await click(page,'#sheetHost [data-act="acceptWhy"]');
    check('accepting the explanation records an explicit prospective choice',await page.evaluate(()=>{
      const r=getState().intelligence.responses[0];return !!r && r.choice==='accept' && r.planId==='A' && r.snapshot && r.presentedAt<=r.recordedAt;
    }));
    await page.evaluate(()=>{go('session');selectPlanDay('A');});await click(page,'[data-act="startSession"][data-a1="A"]');
    value=await page.evaluate(()=>({start:ACTIVE.startedAt,snap:ACTIVE.decisionSnapshot}));
    check('starting a workout captures a recommendation before results are logged',value.snap && value.snap.at===value.start && value.snap.exercises[0].id==='bb-bench');
    await input(page,'#sf_0_0_load','70');await input(page,'#sf_0_0_reps','8');await click(page,'#logbtn_0_0');await page.evaluate(()=>stopRest());
    await click(page,'.ex-block .ex-opts > summary');await click(page,'.ex-block [data-act="skipSet"]');await click(page,'.ex-block [data-act="skipSet"]');
    await click(page,'.heavy [data-act="finishSession"]');await page.waitForSelector('#doneOverlay',{visible:true});
    value=await page.evaluate(()=>getState().sessions[getState().sessions.length-1]);
    check('finished session contains the original snapshot and subsequent actual set',
      value.decisionSnapshot.at===value.startedAt && value.exercises[0].sets[0].w===70 && value.loadUnit==='kg');
    await click(page,'[data-act="closeCompletion"][data-a1="progress"]');await openFold(page);
    value=await page.evaluate(()=>({text:document.querySelector('[data-remember="progress-intelligence"]').textContent,
      expected:t('intel.sessionReviewHint')}));
    check('Progress compares that snapshot with the recorded set and states its limits',value.text.includes(value.expected) && /70\s*kg/.test(value.text),value.text.slice(0,900));

    /* A report combines real records without interpreting them as growth. */
    await page.evaluate(()=>{
      const s=getState(),now=Date.now(),start=addDays(startOfDay(now),-29);
      window.__reportBackup=JSON.parse(JSON.stringify({sessions:s.sessions,sleep:s.sleep,feelings:s.feelings,
        nutrition:s.intelligence.nutrition,measurements:s.intelligence.measurements}));
      s.sessions=[{id:'old',date:addDays(start,-1)+3600000,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:50,r:8}]}]},
        {id:'new',date:now-3600000,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:60,r:8}]},{id:'pushup',sets:[{r:12}]}]}];
      s.sleep=[{start:toLocalInput(now-14*3600000),end:toLocalInput(now-6*3600000)}];
      s.feelings=[{date:now-1800000,fatigue:3}];
      s.intelligence.nutrition=[{day:dateKey(now),protein:115,water:2}];
      s.intelligence.measurements=[{date:addDays(start,-1),site:'arm',side:'left',cm:31},
        {date:addDays(startOfDay(now),-1),site:'arm',side:'left',cm:32}];
      saveState();go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;
    });
    await click(page,'[data-act="openIntelReport"]');
    value=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      note:t('intel.reportLimit'),selected:document.querySelector('#sheetHost [data-a1="30"]').getAttribute('aria-pressed'),
      report:intelligencePeriodReport(getState(),30,Date.now())}));
    check('the real report separates recorded strength, other performance, measurements and context',
      /50\s*kg/.test(value.text) && /60\s*kg/.test(value.text) && /12\s*reps/.test(value.text) &&
      /31\s*cm/.test(value.text) && /32\s*cm/.test(value.text) && value.text.includes('115') &&
      value.text.includes(value.note) && value.selected==='true' && value.report.current.sessions===1,JSON.stringify(value));
    await click(page,'#sheetHost [data-act="openIntelReport"][data-a1="90"]');
    value=await page.evaluate(()=>({pressed:document.querySelector('#sheetHost [data-a1="90"]').getAttribute('aria-pressed'),
      report:intelligencePeriodReport(getState(),90,Date.now()),focusInside:document.querySelector('#sheetHost [role="dialog"]').contains(document.activeElement)}));
    check('switching to 90 calendar days updates the real data and the selected state',
      value.pressed==='true' && value.report.current.sessions===2,JSON.stringify(value));
    await page.keyboard.press('Escape');
    check('Escape closes the report and returns focus to its trigger',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.dataset.act==='openIntelReport'));
    await page.evaluate(()=>{
      const s=getState(),b=window.__reportBackup;s.sessions=b.sessions;s.sleep=b.sleep;s.feelings=b.feelings;
      s.intelligence.nutrition=b.nutrition;s.intelligence.measurements=b.measurements;saveState();go('progress');
      window.__frequencyBackup=JSON.parse(JSON.stringify(s.sessions));
      const now=Date.now(),today=startOfDay(now),monday=addDays(today,-((new Date(today).getDay()+6)%7));
      s.sessions=[];
      for(let i=0;i<6;i++){
        const begin=addDays(monday,-14*(i+1)),days=i%2?[2,2]:[4];
        days.forEach((n,j)=>s.sessions.push({id:'freq-exposure-'+i+'-'+j,date:addDays(begin,j*2)+36000000,loadUnit:'kg',
          exercises:[{id:'db-fly',sets:Array.from({length:n},()=>({w:30,r:8}))}]}));
        s.sessions.push({id:'freq-follow-'+i,date:addDays(begin,7)+36000000,loadUnit:'kg',
          exercises:[{id:'bb-bench',sets:[{w:50+i*5,r:8}]}]});
      }
      /* A second muscle keeps the prior frequency fixture independent. */
      for(let i=0;i<12;i++){
        const begin=addDays(monday,-14*(i+1)),total=i<9?[4,6,8][i%3]:5,days=i<9?[total/2,total/2]:[total];
        days.forEach((n,j)=>s.sessions.push({id:'vol-work-'+i+'-'+j,date:addDays(begin,j*2)+36000000,loadUnit:'kg',
          exercises:[{id:'leg-ext',sets:Array.from({length:n},()=>({w:30,r:8}))}]}));
        s.sessions.push({id:'vol-follow-'+i,date:addDays(begin,7)+36000000,loadUnit:'kg',
          exercises:[{id:'bb-squat',sets:[{w:100-i*3,r:8}]}]});
      }
      s.sessions.push({id:'vol-earliest',date:addDays(monday,-14*12-7)+36000000,loadUnit:'kg',
        exercises:[{id:'bb-squat',sets:[{w:64,r:8}]}]});
      saveState();go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;
      window.__frequencyState=JSON.stringify(s);window.__frequencyDisk=localStorage.getItem(STORE_KEY);
    });
    await click(page,'[data-act="openIntelFrequency"]');
    await input(page,'#intel_freq_ex','bb-bench');await click(page,'[data-act="refreshIntelFrequency"]');
    await click(page,'#sheetHost [data-intel-frequency="pairs"] > summary');
    value=await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]'),study=intelligenceFrequencyStudy(getState(),'bb-bench',Date.now());
      return {text:d.textContent,study,selected:document.querySelector('#intel_freq_ex').value,
        state:JSON.stringify(getState())===window.__frequencyState,disk:localStorage.getItem(STORE_KEY)===window.__frequencyDisk,
        note:t('intel.frequencyStudyLimit'),threshold:t('intel.frequencyStudyThreshold')};
    });
    check('the frequency sheet shows actual matched weeks, follow-up sets, medians and explicit observational limits',
      value.selected==='bb-bench' && value.study.matched?.pairs.length===3 && value.study.matched.enough &&
      /50\s*kg/.test(value.text) && /75\s*kg/.test(value.text) && value.text.includes('Training days: 1') &&
      value.text.includes('Training days: 2') && value.text.includes(value.note) &&
      value.text.includes(value.threshold) && value.state && value.disk,JSON.stringify(value));
    await input(page,'#intel_freq_ex','db-fly');await click(page,'[data-act="refreshIntelFrequency"]');
    check('the exercise picker updates the read-only comparison without changing records',await page.evaluate(()=>
      document.querySelector('#intel_freq_ex').value==='db-fly' && JSON.stringify(getState())===window.__frequencyState &&
      localStorage.getItem(STORE_KEY)===window.__frequencyDisk));
    await page.keyboard.press('Escape');
    check('Escape after refreshing frequency returns focus to the original trigger',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.dataset.act==='openIntelFrequency'));
    await page.evaluate(()=>{
      const s=getState();window.__frequencyFull=JSON.parse(JSON.stringify(s.sessions));
      s.sessions=s.sessions.filter(row=>/^freq-(exposure|follow)-[0-3](?:-|$)/.test(row.id));
      saveState();go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;
    });
    await click(page,'[data-act="openIntelFrequency"]');await input(page,'#intel_freq_ex','bb-bench');
    await click(page,'[data-act="refreshIntelFrequency"]');
    value=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      expected:t('intel.frequencyStudyInsufficient',{n:3}),study:intelligenceFrequencyStudy(getState(),'bb-bench',Date.now())}));
    check('a sparse real sheet shows individual pairs but withholds medians below the display threshold',
      value.study.matched?.pairs.length===2 && value.study.matched.lowMedian===null &&
      value.text.includes(value.expected) && !value.text.includes('Median estimated'),JSON.stringify(value));
    await close(page);
    await page.evaluate(()=>{
      const s=getState();s.sessions=JSON.parse(JSON.stringify(window.__frequencyFull));
      s.sessions.find(x=>x.id==='freq-follow-0').loadUnit='lb';saveState();go('progress');
      document.querySelector('[data-remember="progress-intelligence"]').open=true;
    });
    await click(page,'[data-act="openIntelFrequency"]');await input(page,'#intel_freq_ex','bb-bench');
    await click(page,'[data-act="refreshIntelFrequency"]');
    value=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      study:intelligenceFrequencyStudy(getState(),'bb-bench',Date.now())}));
    check('the sheet discloses a follow-up excluded for unit ambiguity instead of displaying a false median',
      value.study.ambiguousFollowup>0 && value.text.includes('unit-mismatched follow-up') &&
      !value.study.observations.some(o=>o.outcome.set.w===50),JSON.stringify(value));
    await close(page);await page.evaluate(()=>{
      getState().sessions=JSON.parse(JSON.stringify(window.__frequencyFull));saveState();go('progress');
      document.querySelector('[data-remember="progress-intelligence"]').open=true;
      window.__volumeState=JSON.stringify(getState());window.__volumeDisk=localStorage.getItem(STORE_KEY);
    });
    await click(page,'[data-act="openIntelVolume"]');await input(page,'#intel_volume_ex','bb-squat');
    await click(page,'[data-act="refreshIntelVolume"]');await click(page,'#sheetHost [data-intel-volume="weeks"] > summary');
    value=await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]'),study=intelligenceVolumeStudy(getState(),'bb-squat',Date.now());
      return {text:d.textContent,study,exercise:document.querySelector('#intel_volume_ex').value,
        days:document.querySelector('#intel_volume_days').value,state:JSON.stringify(getState())===window.__volumeState,
        disk:localStorage.getItem(STORE_KEY)===window.__volumeDisk,note:t('intel.volumeStudyLimit')};
    });
    check('volume exploration shows real baseline and follow-up sets, same-day groups and non-causal limits without writes',
      value.exercise==='bb-squat' && value.days==='2' && value.study.showMedians &&
      value.study.groups.map(g=>g.sets+':'+g.weeks.length).join(',')==='4:3,6:3,8:3' &&
      /97\s*kg/.test(value.text) && /100\s*kg/.test(value.text) && value.text.includes('median estimated change:') &&
      value.text.includes(value.note) && value.state && value.disk,JSON.stringify(value));
    await input(page,'#intel_volume_days','1');await click(page,'[data-act="refreshIntelVolume"]');
    value=await page.evaluate(()=>({selected:document.querySelector('#intel_volume_days').value,
      text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      expected:t('intel.volumeStudyInsufficient',{n:3}),state:JSON.stringify(getState())===window.__volumeState}));
    check('switching training-day groups retains sparse observations but withholds unsupported medians',
      value.selected==='1' && value.text.includes(value.expected) && !value.text.includes('median estimated change:') && value.state,JSON.stringify(value));
    await input(page,'#intel_volume_ex','bb-bench');await click(page,'[data-act="refreshIntelVolume"]');
    await input(page,'#intel_volume_ex','bb-squat');await click(page,'[data-act="refreshIntelVolume"]');
    check('changing exercises resets a stale day filter to the most-observed group for the new exercise',
      await page.evaluate(()=>document.querySelector('#intel_volume_days').value==='2' &&
        JSON.stringify(getState())===window.__volumeState && localStorage.getItem(STORE_KEY)===window.__volumeDisk));
    await page.keyboard.press('Escape');
    check('Escape immediately after volume refresh returns focus to its original trigger',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.dataset.act==='openIntelVolume'));
    await page.evaluate(()=>{
      getState().sessions.find(x=>x.id==='vol-follow-1').loadUnit='lb';saveState();go('progress');
      document.querySelector('[data-remember="progress-intelligence"]').open=true;
    });
    await click(page,'[data-act="openIntelVolume"]');await input(page,'#intel_volume_ex','bb-squat');
    await click(page,'[data-act="refreshIntelVolume"]');
    value=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      study:intelligenceVolumeStudy(getState(),'bb-squat',Date.now())}));
    check('volume exploration discloses an excluded baseline with mismatched unit provenance',
      value.study.ambiguousBaseline>0 && value.text.includes('unit-mismatched baseline results') &&
      !value.study.observations.some(o=>o.outcome.set.w===100),JSON.stringify(value));
    await close(page);await page.evaluate(()=>{
      getState().sessions=JSON.parse(JSON.stringify(window.__frequencyFull));saveState();go('progress');
    });

    for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(l=>{setLang(l);go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;},lang);
      await click(page,'[data-act="openIntelContext"]');
      value=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
        label:t('intel.context'),age:t('intel.age'),width:document.documentElement.scrollWidth,view:innerWidth,
        dir:document.documentElement.dir,inputs:[...document.querySelectorAll('#sheetHost input,#sheetHost select')].every(e=>!!e.labels && e.labels.length>0)}));
      check('optional context is translated, labelled and fits at 320px: '+lang,
        value.text.includes(value.age) && value.width<=value.view+1 && value.inputs && (lang!=='ar' || value.dir==='rtl'),JSON.stringify(value));
      if(lang==='en' || lang==='ar'){
        await page.evaluate(axe.source);
        const report=await page.evaluate(async()=>{const r=await axe.run('#sheetHost',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
          return r.violations.map(v=>v.id+': '+v.nodes.map(n=>n.target.join(' ')).join(', '));});
        check('context dialog has no automated WCAG A/AA violations: '+lang,report.length===0,report.join('; '));
      }
      await close(page);
      await click(page,'[data-act="openIntelReport"][data-a1="30"]');
      value=await page.evaluate(()=>{
        const d=document.querySelector('#sheetHost [role="dialog"]');
        return {text:d.textContent,title:t('intel.report'),note:t('intel.reportLimit'),
          width:document.documentElement.scrollWidth,view:innerWidth,dialog:d.scrollWidth,client:d.clientWidth,
          selected:d.querySelector('[data-a1="30"]').getAttribute('aria-pressed')};
      });
      check('the report is translated, labelled and fits at 320px: '+lang,
        value.text.includes(value.title) && value.text.includes(value.note) && value.width<=value.view+1 &&
        value.dialog<=value.client+1 && value.selected==='true',JSON.stringify(value));
      if(lang==='en' || lang==='ar'){
        await page.evaluate(axe.source);
        const report=await page.evaluate(async()=>{const r=await axe.run('#sheetHost',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
          return r.violations.map(v=>v.id+': '+v.nodes.map(n=>n.target.join(' ')).join(', '));});
        check('report dialog has no automated WCAG A/AA violations: '+lang,report.length===0,report.join('; '));
      }
      await close(page);
      await click(page,'[data-act="openIntelFrequency"]');await input(page,'#intel_freq_ex','bb-bench');
      await click(page,'[data-act="refreshIntelFrequency"]');
      await click(page,'#sheetHost [data-intel-frequency="method"] > summary');
      await click(page,'#sheetHost [data-intel-frequency="pairs"] > summary');
      value=await page.evaluate(()=>{
        const d=document.querySelector('#sheetHost [role="dialog"]'),sel=d.querySelector('#intel_freq_ex');
        return {text:d.textContent,title:t('intel.frequencyStudy'),note:t('intel.frequencyStudyLimit'),
          method:t('intel.frequencyStudyMethodNote'),label:!!sel.labels && sel.labels.length>0,
          width:document.documentElement.scrollWidth,view:innerWidth,dialog:d.scrollWidth,client:d.clientWidth,
          selected:sel.value,dir:document.documentElement.dir};
      });
      check('frequency comparison is translated, labelled, detailed and fits at 320px: '+lang,
        value.text.includes(value.title) && value.text.includes(value.note) && value.text.includes(value.method) &&
        value.label && value.selected==='bb-bench' && value.width<=value.view+1 && value.dialog<=value.client+1 &&
        (lang!=='ar' || value.dir==='rtl'),JSON.stringify(value));
      if(lang==='en' || lang==='ar'){
        await page.evaluate(axe.source);
        const report=await page.evaluate(async()=>{const r=await axe.run('#sheetHost',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
          return r.violations.map(v=>v.id+': '+v.nodes.map(n=>n.target.join(' ')).join(', '));});
        check('frequency dialog has no automated WCAG A/AA violations: '+lang,report.length===0,report.join('; '));
      }
      await close(page);
      await click(page,'[data-act="openIntelVolume"]');await input(page,'#intel_volume_ex','bb-squat');
      await click(page,'[data-act="refreshIntelVolume"]');
      await click(page,'#sheetHost [data-intel-volume="method"] > summary');
      await click(page,'#sheetHost [data-intel-volume="weeks"] > summary');
      value=await page.evaluate(()=>{
        const d=document.querySelector('#sheetHost [role="dialog"]');
        return {text:d.textContent,title:t('intel.volumeStudy'),note:t('intel.volumeStudyLimit'),method:t('intel.volumeStudyMethod'),
          labelled:[...d.querySelectorAll('select')].every(sel=>!!sel.labels && sel.labels.length>0),
          width:document.documentElement.scrollWidth,view:innerWidth,dialog:d.scrollWidth,client:d.clientWidth,
          exercise:d.querySelector('#intel_volume_ex').value,days:d.querySelector('#intel_volume_days').value,dir:document.documentElement.dir};
      });
      check('volume comparison is translated, labelled, detailed and fits at 320px: '+lang,
        value.text.includes(value.title) && value.text.includes(value.note) && value.text.includes(value.method) &&
        value.labelled && value.exercise==='bb-squat' && value.days==='2' && value.width<=value.view+1 &&
        value.dialog<=value.client+1 && (lang!=='ar' || value.dir==='rtl'),JSON.stringify(value));
      if(lang==='en' || lang==='ar'){
        await page.evaluate(axe.source);
        const report=await page.evaluate(async()=>{const r=await axe.run('#sheetHost',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
          return r.violations.map(v=>v.id+': '+v.nodes.map(n=>n.target.join(' ')).join(', '));});
        check('volume dialog has no automated WCAG A/AA violations: '+lang,report.length===0,report.join('; '));
      }
      await close(page);
    }
    await page.evaluate(()=>{
      setLang('en');const s=getState();window.__beforeDuplicateSessions=JSON.parse(JSON.stringify(s.sessions));
      const now=Date.now();s.sessions=[{id:'same',date:now-2000,exercises:[{id:'bb-bench',sets:[{w:40,r:8}]}]},
        {id:'same',date:now-1000,exercises:[{id:'bb-bench',sets:[{w:60,r:8}]}]}];
      saveState();go('progress');document.querySelector('[data-remember="progress-log"]').open=true;
    });
    await click(page,'[data-act="openSessionEditor"][data-a1="same"][data-a3="1"]');
    await input(page,'#ed_0_w','75');await click(page,'[data-act="saveEditedSet"][data-a1="0"]');
    check('real history editing targets the selected duplicate-ID row',await page.evaluate(()=>{
      const a=getState().sessions;return a[0].exercises[0].sets[0].w===40 && a[1].exercises[0].sets[0].w===75;
    }));
    await click(page,'[data-act="deleteWholeSession"]');
    await click(page,'[data-act="confirmHistoryDelete"]');
    check('real history deletion removes only the selected duplicate-ID row',await page.evaluate(()=>{
      const a=getState().sessions;return a.length===1 && a[0].exercises[0].sets[0].w===40;
    }));
    await page.evaluate(()=>{getState().sessions=window.__beforeDuplicateSessions;saveState();go('science');setSciView('evidence');});
    value=await page.evaluate(()=>({text:document.querySelector('#screenBody').textContent,
      expected:t('intel.researchQueueHint'),research:t('intel.researchQueue'),study:RESEARCH_CANDIDATES[0]}));
    check('research watchlist is shown as an offline, unreviewed candidate rather than an active rule',
      value.text.includes(value.expected) && value.text.includes(value.research) && value.text.includes(value.study.pmid) &&
      value.study.status==='pending-independent-review',JSON.stringify(value));
    if(/^https?:\/\//.test(url)){
      await page.waitForFunction(async()=>{
        if(!('serviceWorker' in navigator))return false;
        await navigator.serviceWorker.ready;
        const c=await caches.open('ancestor-'+APP_BUILD);
        return !!(await c.match('./index.html')) && !!(await c.match('./js/engine/intelligence.js'));
      },{timeout:45000});
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot') && !!navigator.serviceWorker.controller);
    }
    await page.setOfflineMode(true);
    await page.reload({waitUntil:'load',timeout:45000});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await openFold(page);await click(page,'[data-act="openIntelReport"][data-a1="30"]');
    value=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      heading:t('intel.reportStrength'),sessions:getState().sessions.length,logged:intelligencePeriodReport(getState(),30,Date.now()).current.sessions}));
    check('the report reloads offline with the saved personal training log',
      value.text.includes(value.heading) && value.sessions>0 && value.logged>0,JSON.stringify(value));
    await close(page);await click(page,'[data-act="openIntelFrequency"]');await input(page,'#intel_freq_ex','bb-bench');
    await click(page,'[data-act="refreshIntelFrequency"]');
    value=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      note:t('intel.frequencyStudyLimit'),study:intelligenceFrequencyStudy(getState(),'bb-bench',Date.now())}));
    check('volume-matched frequency observations and their limitations also work after an offline reload',
      value.study.matched?.pairs.length===3 && value.text.includes(value.note) && value.text.includes('Median estimated'),JSON.stringify(value));
    await close(page);await click(page,'[data-act="openIntelVolume"]');await input(page,'#intel_volume_ex','bb-squat');
    await click(page,'[data-act="refreshIntelVolume"]');
    value=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      note:t('intel.volumeStudyLimit'),study:intelligenceVolumeStudy(getState(),'bb-squat',Date.now())}));
    check('volume and estimated-strength observations reload offline with their limitations and actual records',
      value.study.showMedians && value.study.groups.length===3 && value.text.includes(value.note) &&
      value.text.includes('median estimated change:'),JSON.stringify(value));
    await close(page);await page.setOfflineMode(false);
    check('intelligence journeys raised no uncaught browser errors',errors.length===0,errors.join('; '));
    await ctx.close();
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log(`\n${passed} passed, ${failed} failed`);if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
