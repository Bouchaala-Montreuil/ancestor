/* Disposable Chromium journey for a user-authored prospective volume question.
   Later records are synthetic and do not establish real-world outcomes. */
const path=require('path'),{pathToFileURL}=require('url');
const puppeteer=require('puppeteer'),axe=require('axe-core'),startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;let passed=0,failed=0;const errors=[],dialogs=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function value(page,selector,v){await page.waitForSelector(selector,{visible:true,timeout:10000});
  await page.$eval(selector,(e,x)=>{e.value=x;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));},v);}
async function close(page){await click(page,'#sheetHost [data-act="closeSheet"]');}
async function openVolume(page){await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});
  await click(page,'[data-act="openIntelVolume"]');}
async function openQuestion(page){await openVolume(page);await click(page,'#sheetHost [data-act="openIntelVolumeQuestions"]');}
async function form(page){await click(page,'[data-volume-question="form"] > summary');}
async function choose(page){await value(page,'#intel_vq_ex','bb-bench');await value(page,'#intel_vq_days','1');
  await value(page,'#intel_vq_low','2');await value(page,'#intel_vq_high','6');await value(page,'#intel_vq_expectation','higher');}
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
    await page.emulateTimezone('UTC');await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{chooseLang('en');finishOnboarding();window.__clock=fromLocalInput('2026-04-05T08:00');Date.now=()=>window.__clock;
      const s=getState();Object.assign(s.profile,{unit:'kg',shiftType:'none',limits:[]});
      s.plan={mode:'std',split:1,restSec:120,builtAt:Date.now(),sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};
      const d=fromLocalInput('2026-04-01T10:00');s.sessions=[{id:'past',date:d,startedAt:d-3600000,planId:'A',loadUnit:'kg',
        exercises:[{id:'bb-bench',sets:[{w:90,r:8,rir:2}]}]}];
      s.feelings=[];s.sleep=[];s.intelligence.volumeQuestions=[];saveState();
      window.__initialPlan=JSON.stringify(s.plan);window.__past=JSON.stringify(s.sessions);
      window.__initial=JSON.stringify(s);window.__initialDisk=localStorage.getItem(STORE_KEY);});
    const initialPlan=await page.evaluate(()=>window.__initialPlan);
    await openQuestion(page);
    let v=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {
      focus:document.activeElement===d,title:d.getAttribute('aria-label'),open:d.querySelector('[data-volume-question="form"]').open,
      text:d.textContent,intro:t('intel.volumeQIntro'),privacy:t('intel.volumeQPrivacy'),method:t('intel.volumeQMethod'),limit:t('intel.volumeQLimit'),
      state:JSON.stringify(getState())===window.__initial,disk:localStorage.getItem(STORE_KEY)===window.__initialDisk};});
    check('the named question dialog opens immediately, with form and method behind disclosures',
      v.focus && v.title===await page.evaluate(()=>t('intel.volumeQOpen')) && !v.open && [v.intro,v.privacy,v.method,v.limit].every(x=>v.text.includes(x)),JSON.stringify(v));
    check('opening the question is read-only',v.state && v.disk);
    await page.focus('[data-volume-question="method"] > summary');await page.keyboard.press('Space');
    check('the counting method opens with the keyboard',await page.evaluate(()=>document.querySelector('[data-volume-question="method"]').open));
    await page.keyboard.press('Space');await page.keyboard.press('Escape');
    check('Escape restores focus to the original volume explorer trigger',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement.matches('[data-act="openIntelVolume"]')));
    await openQuestion(page);await form(page);await click(page,'[data-act="saveIntelVolumeQuestion"]');
    check('blank days, set totals and expectation cannot save a question',await page.evaluate(()=>
      getState().intelligence.volumeQuestions.length===0 && document.getElementById('toast').textContent===t('intel.volumeQInvalidChoice')));
    await choose(page);await value(page,'#intel_vq_high','2');await click(page,'[data-act="saveIntelVolumeQuestion"]');
    check('equal comparison levels are rejected rather than silently made different',await page.evaluate(()=>
      getState().intelligence.volumeQuestions.length===0 && document.getElementById('toast').textContent===t('intel.volumeQInvalidChoice')));
    await value(page,'#intel_vq_high','6');await page.evaluate(()=>{getState().profile.name='changed';saveIntelVolumeQuestion();});
    check('unsaved state changes invalidate the question before any write',await page.evaluate(()=>
      getState().intelligence.volumeQuestions.length===0 && localStorage.getItem(STORE_KEY)===window.__initialDisk &&
      document.getElementById('toast').textContent===t('intel.scheduleChanged')));
    await page.evaluate(()=>{getState().profile.name='';openIntelVolumeQuestions('bb-bench');});await form(page);await choose(page);
    const tab=await ctx.newPage();await tab.goto(url,{waitUntil:'load'});await tab.waitForFunction(()=>!document.getElementById('appBoot'));
    await tab.evaluate(()=>{const x=JSON.parse(localStorage.getItem(STORE_KEY));x.otherTabMarker='newer';localStorage.setItem(STORE_KEY,JSON.stringify(x));});
    const other=await tab.evaluate(()=>localStorage.getItem(STORE_KEY));await page.evaluate(()=>saveIntelVolumeQuestion());
    check('a newer other-tab record is not overwritten',await page.evaluate(raw=>localStorage.getItem(STORE_KEY)===raw &&
      getState().intelligence.volumeQuestions.length===0,other));await tab.close();
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{window.__clock=fromLocalInput('2026-04-05T08:00');Date.now=()=>window.__clock;});await openQuestion(page);await form(page);await choose(page);
    const tab2=await ctx.newPage();await tab2.goto(url,{waitUntil:'load'});await tab2.waitForFunction(()=>!document.getElementById('appBoot'));
    const bytes='{"unreadable-existing-draft":true}';await tab2.evaluate(raw=>localStorage.setItem(DRAFT_KEY,raw),bytes);
    await page.evaluate(()=>saveIntelVolumeQuestion());
    check('a protected draft in another tab blocks saving without replacing its bytes',await page.evaluate(raw=>
      localStorage.getItem(DRAFT_KEY)===raw && getState().intelligence.volumeQuestions.length===0,bytes));
    await tab2.evaluate(()=>localStorage.removeItem(DRAFT_KEY));await tab2.close();
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{window.__clock=fromLocalInput('2026-04-05T08:00');Date.now=()=>window.__clock;});await openQuestion(page);await form(page);await choose(page);
    /* Reload migration normalizes legacy set fields. Capture the actual log
       immediately before the question action, not before that migration. */
    const beforeSavePast=await page.evaluate(()=>JSON.stringify(getState().sessions));
    await page.evaluate(()=>{window.__beforeFailure=localStorage.getItem(STORE_KEY);window.__setItem=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===STORE_KEY) throw Error('injected refusal');return window.__setItem.call(this,k,v);};});
    await click(page,'[data-act="saveIntelVolumeQuestion"]');
    check('a refused write rolls back the candidate and leaves the input form open',await page.evaluate(()=>
      getState().intelligence.volumeQuestions.length===0 && localStorage.getItem(STORE_KEY)===window.__beforeFailure &&
      !!document.querySelector('#intel_vq_low') && document.getElementById('toast').textContent===t('intel.writeFailed')));
    await page.evaluate(()=>{Storage.prototype.setItem=window.__setItem;window.dispatchEvent(new Event('focus'));openIntelVolumeQuestions('bb-bench');});
    await form(page);await choose(page);await click(page,'[data-act="saveIntelVolumeQuestion"]');
    v=await page.evaluate(()=>{const s=getState(),q=s.intelligence.volumeQuestions[0],r=intelligenceVolumeQuestionReport(s,q,Date.now()),d=document.querySelector('#sheetHost');
      return {q,r,text:d.textContent,pending:t('intel.volumeQPending'),disk:JSON.parse(localStorage.getItem(STORE_KEY)).intelligence.volumeQuestions,
        plan:JSON.stringify(s.plan),past:JSON.stringify(s.sessions),draft:localStorage.getItem(DRAFT_KEY),active:!!ACTIVE};});
    check('a real user action saves the explicit question, unit, zone, creation time and expectation',
      v.q && v.q.exerciseId==='bb-bench' && v.q.muscle==='chest' && v.q.days===1 && v.q.low===2 && v.q.high===6 &&
      v.q.expectation==='higher' && v.q.zone==='UTC' && v.q.unit==='kg' && JSON.stringify(v.q)===JSON.stringify(v.disk[0]),JSON.stringify(v));
    check('the pending review has no invented prediction result or earlier outcome',
      v.r.status==='pending' && v.r.pairs.length===0 && v.r.median===null && v.text.includes(v.pending));
    check('saving does not change the program, existing logs or active draft',v.plan===initialPlan && v.past===beforeSavePast && v.draft===null && !v.active,
      JSON.stringify({planSame:v.plan===initialPlan,pastSame:v.past===beforeSavePast,draft:v.draft,active:v.active}));
    await page.evaluate(()=>saveIntelVolumeQuestion());
    check('a stale direct save invocation cannot duplicate a question',await page.evaluate(()=>getState().intelligence.volumeQuestions.length===1));
    await close(page);
    await page.evaluate(()=>{window.__clock=fromLocalInput('2026-04-05T11:00');go('session');selectPlanDay('A');
      document.querySelector('[data-remember="plan-intelligence-A"]').open=true;});
    check('planned-session context names the user question without changing the safety decision',await page.evaluate(()=>{
      const d=document.querySelector('[data-remember="plan-intelligence-A"]'),a=intelligencePlan(getState(),getState().plan.sessions[0],Date.now());
      const copy=JSON.parse(JSON.stringify(getState()));copy.intelligence.volumeQuestions=[];
      return d.textContent.includes(t('intel.volumeQPlan',{exercise:t('ex.bb-bench')})) &&
        JSON.stringify(a.decision)===JSON.stringify(intelligencePlan(copy,copy.plan.sessions[0],Date.now()).decision);}));
    await click(page,'[data-act="startSession"][data-a1="A"]');
    await value(page,'#sf_0_0_load','100');await value(page,'#sf_0_0_reps','8');await click(page,'#logbtn_0_0');await page.evaluate(()=>stopRest());
    await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});
    await click(page,'[data-act="openIntelVolume"]');await click(page,'#sheetHost [data-act="openIntelVolumeQuestions"]');
    await click(page,'[data-volume-question-record] [data-act="deleteIntelVolumeQuestion"]');
    check('a live workout protects its draft and prevents deleting a question',await page.evaluate(()=>
      !!ACTIVE && !!localStorage.getItem(DRAFT_KEY) && getState().intelligence.volumeQuestions.length===1 &&
      document.getElementById('toast').textContent===t('intel.scheduleProtected')));
    await close(page);await page.evaluate(()=>{openTrain();window.__clock+=30*60000;});
    await click(page,'[data-act="finishSession"]');await page.waitForSelector('#doneOverlay',{visible:true});
    await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');
    v=await page.evaluate(()=>{const s=getState(),q=s.intelligence.volumeQuestions[0];return {madeAt:q.madeAt,sessions:s.sessions,
      ok:s.sessions.some(x=>x.startedAt>=q.madeAt && x.startedAt<x.date &&
        x.exercises.some(e=>e.id==='bb-bench' && e.sets.some(set=>set.w===100 && set.r===8)))};});
    check('an actual in-app workout saved after the question has a known later start',v.ok,JSON.stringify(v));
    /* Add synthetic future weeks only after the real question and baseline.
       The mocked clock moves to the fixed cutoff before the review. */
    await page.evaluate(()=>{const s=getState(),q=s.intelligence.volumeQuestions[0],first=intelligenceVolumeQuestionWindow(q).first,H=3600000;
      for(let i=0;i<27;i++){
        const date=addDays(first,i*7)+10*H,n=i%6<3?2:6;
        s.sessions.push({id:'future-week-'+i,date,startedAt:date-H,planId:'A',loadUnit:'kg',exercises:[
          {id:'bb-bench',sets:[{w:100+i,r:8,rir:2}]},{id:'db-fly',sets:Array.from({length:n-1},()=>({w:10,r:10,rir:2}))}]});
      }
      saveState();});
    await openQuestion(page);
    check('future-dated workouts cannot create a result before their time',await page.evaluate(()=>{
      const s=getState(),r=intelligenceVolumeQuestionReport(s,s.intelligence.volumeQuestions[0],Date.now());return r.status==='pending' && r.pairs.length===0;}));
    await page.evaluate(()=>{const s=getState(),q=s.intelligence.volumeQuestions[0];window.__clock=intelligenceVolumeQuestionWindow(q).cutoff+3600000;
      const r=intelligenceVolumeQuestionReport(s,q,Date.now());window.__chosen=r.pairs.map(p=>[p.low.start,p.high.start]);
      for(const p of r.pairs){
        s.sessions.find(x=>x.date===p.low.baseline.date).exercises[0].sets[0].w=100;
        s.sessions.find(x=>x.date===p.low.outcome.date).exercises[0].sets[0].w=102;
        s.sessions.find(x=>x.date===p.high.baseline.date).exercises[0].sets[0].w=100;
        s.sessions.find(x=>x.date===p.high.outcome.date).exercises[0].sets[0].w=101;
      }
      const after=s.sessions.find(x=>x.date===r.pairs[0].low.outcome.date);
      s.feelings=[{id:'fatigue-realistic',date:after.startedAt-3600000,fatigue:3,fatigueChosen:true}];saveState();openIntelVolumeQuestions('bb-bench');});
    v=await page.evaluate(()=>{const s=getState(),q=s.intelligence.volumeQuestions[0],r=intelligenceVolumeQuestionReport(s,q,Date.now()),d=document.querySelector('[data-volume-question-record]');
      return {status:r.status,pairs:r.pairs.length,median:r.median,matches:r.matches,selection:r.pairs.map(p=>[p.low.start,p.high.start]),
        chosen:window.__chosen,text:d.textContent,summary:t('intel.volumeQSummary',{median:intelVolumeQuestionSigned(r.median),
          min:intelVolumeQuestionSigned(r.range[0]),max:intelVolumeQuestionSigned(r.range[1])}),differs:t('intel.volumeQDiffers'),
        pairText:d.querySelector('[data-volume-question="pairs"]')?.textContent,fatigue:t('feel.high'),noFatigue:t('intel.volumeQNoFatigue'),
        plan:JSON.stringify(s.plan)};});
    check('three prospective non-overlapping matched pairs show the actual median difference and expectation comparison',
      v.status==='observed' && v.pairs===3 && Math.abs(v.median+1)<1e-8 && v.matches===false &&
      JSON.stringify(v.selection)===JSON.stringify(v.chosen) && v.text.includes(v.summary) && v.text.includes(v.differs),JSON.stringify(v));
    check('explicit fatigue and missing fatigue remain separate instead of being inferred from performance',
      v.pairText.includes(v.fatigue) && v.pairText.includes(v.noFatigue));
    check('the later review has not changed the workout plan',v.plan===initialPlan);
    await page.focus('[data-volume-question="pairs"] > summary');await page.keyboard.press('Space');
    check('the source-pair disclosure opens with the keyboard and contains all six windows',await page.evaluate(()=>{
      const d=document.querySelector('[data-volume-question="pairs"]');return d.open && d.querySelectorAll('p.body-sm').length===6;}));
    v=await page.evaluate(()=>{const s=getState(),q=s.intelligence.volumeQuestions[0],sum=intelligenceResponseChecksum(q),old=q.low;
      q.low=3;deleteIntelVolumeQuestion(q.id,0,sum);const count=s.intelligence.volumeQuestions.length;
      const toastText=document.getElementById('toast').textContent;q.low=old;
      deleteIntelVolumeQuestion(q.id,0,intelligenceResponseChecksum(q));
      const reviewed=!!document.querySelector('[data-action-review]');cancelActionReview();
      return {count,after:s.intelligence.volumeQuestions.length,toastText,expected:t('intel.invalid'),reviewed};});
    check('stale deletion and cancelled confirmation cannot remove a question',v.count===1 && v.after===1 && v.toastText===v.expected && v.reviewed,JSON.stringify(v));
    v=await page.evaluate(()=>{const s=getState(),q=s.intelligence.volumeQuestions[0],raw=localStorage.getItem(STORE_KEY);
      deleteIntelVolumeQuestion(q.id,0,intelligenceResponseChecksum(q));
      const reviewed=!!document.querySelector('[data-action-review]');
      const other=JSON.parse(raw);other.changedDuringConfirmation='newer';localStorage.setItem(STORE_KEY,JSON.stringify(other));
      confirmActionReview();
      const out={count:s.intelligence.volumeQuestions.length,marker:JSON.parse(localStorage.getItem(STORE_KEY)).changedDuringConfirmation,
        toast:document.getElementById('toast').textContent,expected:t('data.actionChanged'),reviewed};
      localStorage.setItem(STORE_KEY,raw);return out;});
    check('a newer storage record arriving during delete confirmation is never overwritten',
      v.reviewed && v.count===1 && v.marker==='newer' && v.toast===v.expected,JSON.stringify(v));
    await page.emulateTimezone('America/New_York');await page.evaluate(()=>openIntelVolumeQuestions('bb-bench'));
    check('a changed device time zone visibly withholds rather than moving saved weeks',await page.evaluate(()=>
      document.querySelector('[data-volume-question-record]').textContent.includes(t('intel.volumeQStatus.zone'))));
    await page.emulateTimezone('UTC');await page.evaluate(()=>{getState().profile.unit='lb';openIntelVolumeQuestions('bb-bench');});
    check('a changed unit visibly withholds rather than relabelling historical loads',await page.evaluate(()=>
      document.querySelector('[data-volume-question-record]').textContent.includes(t('intel.volumeQStatus.unit'))));
    await page.evaluate(()=>{getState().profile.unit='kg';openIntelVolumeQuestions('bb-bench');});
    await page.evaluate(()=>{const s=getState();window.__beforeSourceEdit=JSON.stringify(s.sessions);
      s.sessions.filter(x=>String(x.id).startsWith('future-week-')).forEach(x=>{x.exercises[0].sets[0].skipped=true;});
      saveState();openIntelVolumeQuestions('bb-bench');});
    check('editing source sets re-evaluates the question instead of retaining a stale result',await page.evaluate(()=>{
      const s=getState(),r=intelligenceVolumeQuestionReport(s,s.intelligence.volumeQuestions[0],Date.now());
      return r.status==='ended' && r.pairs.length<3 && !document.querySelector('#sheetHost').textContent.includes(t('intel.volumeQDiffers'));}));
    await page.evaluate(()=>{getState().sessions=JSON.parse(window.__beforeSourceEdit);saveState();openIntelVolumeQuestions('bb-bench');});
    check('restoring the source records restores the same descriptive result',await page.evaluate(()=>{
      const s=getState(),r=intelligenceVolumeQuestionReport(s,s.intelligence.volumeQuestions[0],Date.now());
      return r.status==='observed' && r.matches===false && Math.abs(r.median+1)<1e-8;}));
    await page.waitForFunction(()=>!document.querySelector('#toast.on'),{timeout:5000});
    for(const theme of ['dark','paper'])for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(({theme,lang})=>{closeSheet();setLang(lang);setDisplay('theme',theme);go('progress');
        document.querySelector('[data-remember="progress-intelligence"]').open=true;openIntelVolumeQuestions('bb-bench');
        document.querySelector('[data-volume-question="method"]').open=true;
        document.querySelector('[data-volume-question="form"]').open=true;
        document.querySelector('[data-volume-question="pairs"]').open=true;},{theme,lang});
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      v=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,
        intro:t('intel.volumeQIntro'),method:t('intel.volumeQMethod'),limit:t('intel.volumeQLimit'),safety:t('intel.volumeQSafety'),
        differs:t('intel.volumeQDiffers'),doc:document.documentElement.scrollWidth,view:innerWidth,scroll:d.scrollWidth,client:d.clientWidth,
        dir:document.documentElement.dir,label:d.getAttribute('aria-label')};});
      check(theme+' / '+lang+': translated question and source details fit at 320px',
        [v.intro,v.method,v.limit,v.safety,v.differs].every(x=>v.text.includes(x)) && !/intel\.volumeQ/.test(v.text) &&
        v.doc<=v.view && v.scroll<=v.client+1 && !!v.label && (lang==='ar'?v.dir==='rtl':v.dir!=='rtl'),JSON.stringify(v));
      if((theme==='dark'&&['en','ar'].includes(lang))||(theme==='paper'&&['fr','ar'].includes(lang))){
        await page.evaluate(axe.source);const audit=await page.evaluate(async()=>{const r=await axe.run('#sheetHost [role="dialog"]',{resultTypes:['violations']});
          return {violations:r.violations.map(x=>({id:x.id,nodes:x.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})),incomplete:r.incomplete.map(x=>x.id)};});
        check(theme+' / '+lang+': expanded question has no automated axe violations',audit.violations.length===0,JSON.stringify(audit));
      }
      if(process.env.ANCESTOR_VOLUME_Q_SCREENS==='1' && ((theme==='dark'&&lang==='en')||(theme==='paper'&&lang==='fr')))
        await page.screenshot({path:'/tmp/ancestor-v61-volume-'+theme+'-'+lang+'.png'});
    }
    await page.evaluate(()=>{closeSheet();setLang('en');setDisplay('theme','dark');});
    if(!target){await page.evaluate(async()=>navigator.serviceWorker.ready);
      await page.waitForFunction(async()=>!!(await (await caches.open('ancestor-'+APP_BUILD)).match('./js/ui/intelligence.js')),{timeout:30000});}
    const clock=await page.evaluate(()=>window.__clock);await page.setOfflineMode(true);await page.reload({waitUntil:'load'});
    await page.waitForFunction(()=>!document.getElementById('appBoot'));await page.evaluate(now=>{window.__clock=now;Date.now=()=>window.__clock;},clock);
    await openQuestion(page);
    check('the saved question and subsequent observed result remain readable after offline reload',await page.evaluate(()=>{
      const s=getState(),q=s.intelligence.volumeQuestions[0],r=intelligenceVolumeQuestionReport(s,q,Date.now());
      return r.status==='observed' && r.pairs.length===3 && document.querySelector('#sheetHost').textContent.includes(t('intel.volumeQDiffers'));}));
    const backup=await page.evaluate(()=>exportJSON());
    const beforeDelete=await page.evaluate(()=>({sessions:JSON.stringify(getState().sessions),feelings:JSON.stringify(getState().feelings),plan:JSON.stringify(getState().plan)}));
    await click(page,'[data-volume-question-record] [data-act="deleteIntelVolumeQuestion"]');
    const deleteReview=await page.evaluate(()=>document.querySelector('[data-action-review]')?.textContent.includes(t('intel.volumeQDeleteConfirm')));
    await click(page,'[data-act="confirmActionReview"]');
    check('confirmed offline deletion preserves the program and original workout and fatigue logs',await page.evaluate(before=>{
      const s=getState();return s.intelligence.volumeQuestions.length===0 && JSON.stringify(s.sessions)===before.sessions &&
        JSON.stringify(s.feelings)===before.feelings && JSON.stringify(s.plan)===before.plan;},beforeDelete));
    check('deletion asks for in-page confirmation',deleteReview && dialogs.length===0);
    const imported=JSON.parse(backup),original=imported.intelligence.volumeQuestions[0];
    imported.intelligence.volumeQuestions=Array.from({length:14},(_,i)=>Object.assign({},original,{id:'imported-'+i}));
    imported.intelligence.volumeQuestions.push({id:'partial',exerciseId:'<script>not a label</script>',extra:'preserve me'});
    await page.evaluate(raw=>importJSON(raw),JSON.stringify(imported));
    await page.evaluate(()=>openIntelVolumeQuestions('bb-bench'));
    v=await page.evaluate(()=>({count:getState().intelligence.volumeQuestions.length,shown:document.querySelectorAll('[data-volume-question-record]').length,
      text:document.querySelector('#sheetHost').textContent,invalid:t('intel.volumeQInvalid'),limit:t('intel.volumeQCapacity'),
      extra:getState().intelligence.volumeQuestions[14].extra,script:!!document.querySelector('#sheetHost script'),
      saved:exportJSON(),disk:localStorage.getItem(STORE_KEY)}));
    check('normal JSON import retains all valid and partial questions, safely labels partial data and pages the first twelve',
      v.count===15 && v.shown===12 && v.text.includes(v.invalid) && v.text.includes(v.limit) && v.extra==='preserve me' && !v.script,
      JSON.stringify({count:v.count,shown:v.shown,hasInvalid:v.text.includes(v.invalid),hasLimit:v.text.includes(v.limit),extra:v.extra,script:v.script}));
    const importedView=v;
    await click(page,'[data-act="volumeQuestionPage"][data-a2="1"]');
    v=await page.evaluate(()=>({shown:document.querySelectorAll('[data-volume-question-record]').length,
      first:document.querySelector('[data-volume-question-record] [data-act="deleteIntelVolumeQuestion"]').dataset.a1,
      saved:exportJSON(),disk:localStorage.getItem(STORE_KEY)}));
    check('older imported questions remain reachable and navigation is read-only',
      v.shown===3 && v.first==='imported-2' && v.saved===importedView.saved && v.disk===importedView.disk,
      JSON.stringify({shown:v.shown,first:v.first,stateSame:v.saved===importedView.saved,diskSame:v.disk===importedView.disk}));
    await click(page,'[data-volume-question-record] [data-act="deleteIntelVolumeQuestion"]');await click(page,'[data-act="confirmActionReview"]');
    check('deleting a question on an older page removes exactly that entry and preserves the imported workout logs',await page.evaluate(before=>{
      const s=getState();return s.intelligence.volumeQuestions.length===14 && !s.intelligence.volumeQuestions.some(x=>x.id==='imported-2') &&
        s.intelligence.volumeQuestions.some(x=>x.id==='partial' && x.extra==='preserve me') &&
        JSON.stringify(s.sessions)===before.sessions && JSON.stringify(s.feelings)===before.feelings && JSON.stringify(s.plan)===before.plan;},beforeDelete));
    check('no uncaught browser errors occur',errors.length===0,errors.join('; '));
    await ctx.close();
    const fresh=await browser.createBrowserContext(),newPage=await fresh.newPage();
    newPage.on('pageerror',e=>errors.push(e.message));
    await newPage.setViewport({width:320,height:800,deviceScaleFactor:1});await newPage.emulateTimezone('UTC');
    await newPage.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await newPage.goto(url,{waitUntil:'load'});await newPage.waitForFunction(()=>!document.getElementById('appBoot'));
    await newPage.evaluate(()=>{chooseLang('en');finishOnboarding();const s=getState();s.sessions=[];
      s.plan={mode:'std',split:1,restSec:120,builtAt:Date.now(),sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};saveState();});
    await openQuestion(newPage);await form(newPage);await choose(newPage);await click(newPage,'[data-act="saveIntelVolumeQuestion"]');
    check('a planned exercise can be investigated prospectively before it has any history',await newPage.evaluate(()=>{
      const s=getState(),q=s.intelligence.volumeQuestions[0],r=intelligenceVolumeQuestionReport(s,q,Date.now());
      return s.sessions.length===0 && q.exerciseId==='bb-bench' && r.status==='pending' && r.pairs.length===0;}));
    await close(newPage);await newPage.evaluate(()=>{getState().plan=null;saveState();});await openQuestion(newPage);
    check('an existing question remains accessible if its plan and source history are removed',await newPage.evaluate(()=>
      getState().intelligence.volumeQuestions.length===1 && !!document.querySelector('[data-volume-question-record]') &&
      document.querySelector('#sheetHost').textContent.includes(t('intel.volumeQUnavailable'))));
    check('the no-history journey has no browser errors',errors.length===0,errors.join('; '));await fresh.close();
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
