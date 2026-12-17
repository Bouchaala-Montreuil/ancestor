/* Disposable Chromium journey for optional prospective schedule reflection.
   Workout records here are test data, not proof of real-world adherence. */
const path=require('path'),{pathToFileURL}=require('url');
const puppeteer=require('puppeteer'),axe=require('axe-core'),startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;let passed=0,failed=0;const errors=[],dialogs=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function value(page,selector,v){await page.waitForSelector(selector,{visible:true,timeout:10000});
  await page.$eval(selector,(e,x)=>{e.value=x;e.dispatchEvent(new Event('change',{bubbles:true}));},v);}
async function close(page){await click(page,'#sheetHost [data-act="closeSheet"]');}
async function openProgress(page){await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});
  await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelSchedule"]');}
async function choose(page,a='3',b='2'){await value(page,'#intel_schedule_available',a);await value(page,'#intel_schedule_intended',b);}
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
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{chooseLang('en');finishOnboarding();window.__clock=fromLocalInput('2026-10-30T12:00');Date.now=()=>window.__clock;
      const s=getState(),at=Date.now(),today=bioDayStart(at,7);
      Object.assign(s.profile,{unit:'kg',daysPerWeek:3,usualWake:7,shiftType:'none',limits:[]});
      s.plan={mode:'std',split:1,restSec:120,builtAt:at,sessions:[{id:'A',name:'Upper',focus:['chest'],exercises:[
        {id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};
      s.sessions=[{id:'one',date:today+3600000,startedAt:today+1800000,planId:'A',loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:40,r:8}]}]},
        {id:'two',date:today+3*3600000,startedAt:today+2.5*3600000,planId:'A',loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:40,r:8}]}]}];
      s.feelings=[];s.sleep=[];s.intelligence.soreness=[];s.intelligence.scheduleReviews=[];s.shifts=[];saveState();go('home');
      document.querySelector('[data-remember="home-week"]').open=true;
    });
    let v=await page.evaluate(()=>{const d=document.querySelector('[data-remember="home-week"]'),m=trainingMilestones(getState(),Date.now()).find(x=>x.id==='weekly-goal');
      return {n:d.querySelector('[data-num-key="home.thisWeek"]')?.getAttribute('data-num-to'),text:d.textContent,
        hint:t('intel.scheduleHomeLimit'),setting:t('home.ofPlanned',{n:3}),earned:m.earned,cur:m.cur,
        summary:d.querySelector('summary').textContent,summaryExpected:t('intel.scheduleHomeSummary',{n:numExpr(1)})};});
    check('home compares one logged day, not two sessions, with the current three-day setting',
      v.n==='1' && v.cur===1 && !v.earned && v.text.includes(v.setting) && v.text.includes(v.hint),JSON.stringify(v));
    check('the collapsed home summary labels recorded days rather than claiming planned sessions',
      v.summary.includes(v.summaryExpected) && !v.summary.includes('1 / 3'),JSON.stringify(v.summary));
    await page.evaluate(()=>{const s=getState(),today=bioDayStart(Date.now(),7),one=s.sessions[0],two=s.sessions[1];
      one.date=bioDayOffset(today,-8,7)+3600000;one.startedAt=one.date-1800000;
      two.date=bioDayOffset(today,-15,7)+3600000;two.startedAt=two.date-1800000;
      const b=intelligenceScheduleNext(s,Date.now());s.shifts=[{id:'night',start:toLocalInput(b[0]+15*3600000),end:toLocalInput(b[1]+3600000)}];
      saveState();render();document.querySelector('[data-remember="home-week"]').open=true;
      window.__initial=JSON.stringify(s);window.__initialDisk=localStorage.getItem(STORE_KEY);window.__initialPlan=JSON.stringify(s.plan);});
    const initialPlan=await page.evaluate(()=>window.__initialPlan);
    await click(page,'[data-remember="home-week"] [data-act="openIntelSchedule"]');
    v=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,
      title:d.getAttribute('aria-label'),focus:document.activeElement===d,
      history:d.querySelectorAll('[data-intel-schedule="history"] .body-sm:not([data-schedule-recent])').length,
      recent:d.querySelector('[data-schedule-recent]')?.textContent,recentExpected:t('intel.scheduleRecent',{n:intelResponseFormat(0)}),
      shift:t('intel.scheduleShifts',{n:intelResponseFormat(2)}),shiftLimit:t('intel.scheduleShiftLimit'),
      historyLimit:t('intel.scheduleHistoryLimit'),setting:t('intel.scheduleSetting',{n:intelResponseFormat(3)}),
      privacy:t('intel.schedulePrivacy'),safety:t('intel.scheduleSafety'),empty:t('intel.scheduleNone'),
      available:document.getElementById('intel_schedule_available').value,intended:document.getElementById('intel_schedule_intended').value,
      state:JSON.stringify(getState())===window.__initial,disk:localStorage.getItem(STORE_KEY)===window.__initialDisk,draft:localStorage.getItem(DRAFT_KEY)};});
    check('schedule dialog opens from Today with a named, immediately focused dialog and four complete periods',
      v.title===await page.evaluate(()=>t('intel.scheduleOpen')) && v.focus && v.history===4 && v.recent===v.recentExpected,JSON.stringify(v));
    check('recorded overnight shift overlap and its availability limits are shown',v.text.includes(v.shift) && v.text.includes(v.shiftLimit),JSON.stringify(v));
    check('history, possible default, optional local storage and safety limits are explicit',
      [v.historyLimit,v.setting,v.privacy,v.safety,v.empty].every(x=>v.text.includes(x)),JSON.stringify(v));
    check('opening history is read-only and neither choice is silently preselected',
      v.available==='' && v.intended==='' && v.state && v.disk && v.draft===null,JSON.stringify(v));
    check('the four-period history is a collapsed disclosure rather than obscuring the current summary',
      await page.evaluate(()=>!document.querySelector('[data-intel-schedule="history-details"]').open));
    await page.focus('[data-intel-schedule="history-details"] summary');await page.keyboard.press('Space');
    check('the history disclosure opens with the keyboard and exposes all four periods and their counting method',
      await page.evaluate(()=>{const d=document.querySelector('[data-intel-schedule="history-details"]');
        return d.open && d.querySelectorAll('.body-sm').length===4 && d.textContent.includes(t('intel.scheduleHistoryLimit'));}));
    await page.keyboard.press('Space');await page.evaluate(()=>document.querySelector('#sheetHost [role="dialog"]').focus());
    await page.keyboard.press('Tab');
    check('keyboard navigation reaches the named close control',await page.evaluate(()=>
      document.activeElement.matches('#sheetHost [data-act="closeSheet"]')));
    await page.keyboard.press('Escape');
    check('Escape closes the dialog and restores focus to its opener',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement.matches('[data-act="openIntelSchedule"]')));
    await page.emulateTimezone('Europe/Paris');
    await click(page,'[data-remember="home-week"] [data-act="openIntelSchedule"]');
    await page.evaluate(()=>{getState().shifts.push({id:'repeated-clock',start:'2026-10-25T02:30',end:'2026-10-25T04:00'});openIntelSchedule();});
    check('a repeated fall-back clock time visibly makes the shift unplaceable',await page.evaluate(()=>
      document.querySelector('#sheetHost').textContent.includes(t('intel.scheduleShiftUnknown')) &&
      intelligenceScheduleShifts(getState(),intelligenceScheduleNext(getState(),Date.now())).unplaced));
    await page.evaluate(()=>getState().shifts.pop());await page.emulateTimezone('UTC');await close(page);
    await click(page,'[data-remember="home-week"] [data-act="openIntelSchedule"]');
    await click(page,'[data-act="saveIntelSchedule"]');
    check('blank availability and intention cannot be saved',await page.evaluate(()=>
      document.getElementById('toast').textContent===t('intel.scheduleInvalidChoice') && getState().intelligence.scheduleReviews.length===0));
    await choose(page,'2','3');await click(page,'[data-act="saveIntelSchedule"]');
    check('intended days greater than explicitly available days are refused',await page.evaluate(()=>
      document.getElementById('toast').textContent===t('intel.scheduleInvalidChoice') && getState().intelligence.scheduleReviews.length===0));
    await choose(page);
    await page.evaluate(()=>{getState().profile.name='changed while open';saveIntelSchedule();});
    check('an unsaved state change invalidates the shown proposal without writing',await page.evaluate(()=>
      getState().intelligence.scheduleReviews.length===0 && localStorage.getItem(STORE_KEY)===window.__initialDisk &&
      document.getElementById('toast').textContent===t('intel.scheduleChanged')));
    await page.evaluate(()=>{getState().profile.name='';openIntelSchedule();});await choose(page);
    await page.evaluate(()=>{window.__clock+=2*86400000;saveIntelSchedule();});
    check('crossing an anchored boundary requires a fresh preview',await page.evaluate(()=>
      getState().intelligence.scheduleReviews.length===0 && document.getElementById('toast').textContent===t('intel.scheduleChanged')));
    await page.evaluate(()=>{window.__clock-=2*86400000;openIntelSchedule();});await choose(page);
    const tab=await ctx.newPage();await tab.goto(url,{waitUntil:'load'});await tab.waitForFunction(()=>!document.getElementById('appBoot'));
    await tab.evaluate(()=>{const x=JSON.parse(localStorage.getItem(STORE_KEY));x.otherTabMarker='newer';localStorage.setItem(STORE_KEY,JSON.stringify(x));});
    const other=await tab.evaluate(()=>localStorage.getItem(STORE_KEY));
    await page.evaluate(()=>saveIntelSchedule());
    check('a newer other-tab record is never overwritten by an old proposal',await page.evaluate(raw=>
      localStorage.getItem(STORE_KEY)===raw && getState().intelligence.scheduleReviews.length===0,other));
    await tab.close();await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{window.__clock=fromLocalInput('2026-10-30T12:00');Date.now=()=>window.__clock;});await openProgress(page);await choose(page);
    const tab2=await ctx.newPage();await tab2.goto(url,{waitUntil:'load'});await tab2.waitForFunction(()=>!document.getElementById('appBoot'));
    const protectedBytes='{"unreadable-existing-draft":true}';await tab2.evaluate(raw=>localStorage.setItem(DRAFT_KEY,raw),protectedBytes);
    await page.evaluate(()=>saveIntelSchedule());
    check('a protected draft created in another tab blocks saving without replacing its bytes',await page.evaluate(raw=>
      localStorage.getItem(DRAFT_KEY)===raw && getState().intelligence.scheduleReviews.length===0,protectedBytes));
    await tab2.evaluate(()=>localStorage.removeItem(DRAFT_KEY));await tab2.close();
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{window.__clock=fromLocalInput('2026-10-30T12:00');Date.now=()=>window.__clock;});await openProgress(page);await choose(page);
    await page.evaluate(()=>{window.__beforeFailure=localStorage.getItem(STORE_KEY);window.__savedSetItem=Storage.prototype.setItem;
      Storage.prototype.setItem=function(k,v){if(k===STORE_KEY) throw new Error('injected refusal');return window.__savedSetItem.call(this,k,v);};});
    await click(page,'[data-act="saveIntelSchedule"]');
    v=await page.evaluate(()=>({count:getState().intelligence.scheduleReviews.length,disk:localStorage.getItem(STORE_KEY)===window.__beforeFailure,
      form:!!document.querySelector('#intel_schedule_available'),toast:document.getElementById('toast').textContent,expected:t('intel.writeFailed')}));
    check('a refused main-record write rolls back the candidate and keeps the form',
      v.count===0 && v.disk && v.form && v.toast===v.expected,JSON.stringify(v));
    await page.evaluate(()=>{Storage.prototype.setItem=window.__savedSetItem;window.dispatchEvent(new Event('focus'));});
    await page.evaluate(()=>openIntelSchedule());await choose(page);await click(page,'[data-act="saveIntelSchedule"]');
    v=await page.evaluate(()=>{const r=getState().intelligence.scheduleReviews[0],d=document.querySelector('#sheetHost [role="dialog"]');
      return {r,count:getState().intelligence.scheduleReviews.length,text:d.textContent,pending:t('intel.schedulePending'),
        conflict:t('intel.scheduleConflict.overlap'),chosen:t('intel.scheduleChosen',{available:intelResponseFormat(3),intended:intelResponseFormat(2)}),
        disk:JSON.parse(localStorage.getItem(STORE_KEY)).intelligence.scheduleReviews,plan:JSON.stringify(getState().plan),draft:localStorage.getItem(DRAFT_KEY),
        active:!!ACTIVE,save:!!d.querySelector('[data-act="saveIntelSchedule"]')};});
    check('an explicit intention saves only the two chosen counts and fixed future boundaries',
      v.count===1 && v.r.availableDays===3 && v.r.intendedDays===2 && v.r.boundaries.length===8 &&
      v.r.madeAt<v.r.boundaries[0] && JSON.stringify(v.disk[0])===JSON.stringify(v.r),JSON.stringify(v));
    check('the pending intention is visible and an overlapping second intention cannot be created',
      v.text.includes(v.pending) && v.text.includes(v.chosen) && v.text.includes(v.conflict) && !v.save,JSON.stringify(v));
    check('saving an intention leaves the workout plan and draft untouched',v.plan===initialPlan && v.draft===null && !v.active);
    const review=v.r;
    await page.evaluate(()=>saveIntelSchedule());
    check('a direct stale save invocation cannot duplicate the intention',await page.evaluate(()=>getState().intelligence.scheduleReviews.length===1));
    await close(page);
    await page.evaluate(()=>{window.__clock=getState().intelligence.scheduleReviews[0].boundaries[0]+3600000;go('session');selectPlanDay('A');
      document.querySelector('[data-remember="plan-intelligence-A"]').open=true;});
    check('the planned-session context shows the current explicit intention without calling it readiness advice',await page.evaluate(()=>{
      const d=document.querySelector('[data-remember="plan-intelligence-A"]');return d.textContent.includes(t('intel.schedulePlanContext',{
        available:intelResponseFormat(3),intended:intelResponseFormat(2),recorded:intelResponseFormat(0)}));}));
    await click(page,'[data-act="startSession"][data-a1="A"]');
    await value(page,'#sf_0_0_load','40');await value(page,'#sf_0_0_reps','8');
    await click(page,'#logbtn_0_0');await page.evaluate(()=>stopRest());
    await page.evaluate(()=>{go('home');document.querySelector('[data-remember="home-week"]').open=true;});
    await click(page,'[data-remember="home-week"] [data-act="openIntelSchedule"]');
    await click(page,'[data-schedule-review] [data-act="deleteIntelSchedule"]');
    check('a live workout protects the draft and prevents deleting an intention',await page.evaluate(()=>
      !!ACTIVE && !!localStorage.getItem(DRAFT_KEY) && getState().intelligence.scheduleReviews.length===1 &&
      document.getElementById('toast').textContent===t('intel.scheduleProtected')));
    await close(page);await page.evaluate(()=>{openTrain();window.__clock+=30*60000;});
    await click(page,'[data-act="finishSession"]');await page.waitForSelector('#doneOverlay',{visible:true});
    await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');await openProgress(page);
    v=await page.evaluate(()=>{const s=getState(),r=s.intelligence.scheduleReviews[0],out=intelligenceScheduleReport(s,r,Date.now()),
      d=document.querySelector('[data-schedule-review]');return {out,text:d.textContent,ongoing:t('intel.scheduleOngoing',{n:intelResponseFormat(1)}),
      note:document.querySelector('#sheetHost').textContent,limit:t('intel.scheduleReviewLimit'),plan:JSON.stringify(s.plan),
      session:s.sessions.find(x=>x.startedAt===r.boundaries[0]+3600000)};});
    check('a real in-app workout is counted once in the ongoing window, without claiming adherence',
      v.out.status==='ongoing' && v.out.recorded===1 && v.text.includes(v.ongoing) && v.note.includes(v.limit) && !!v.session,JSON.stringify(v.out));
    check('the saved program remains unchanged after the user records the workout',v.plan===initialPlan);
    await page.evaluate(()=>{window.__clock=getState().intelligence.scheduleReviews[0].boundaries[7];openIntelSchedule();});
    v=await page.evaluate(()=>{const s=getState(),r=s.intelligence.scheduleReviews[0],o=intelligenceScheduleReport(s,r,Date.now());
      return {o,text:document.querySelector('[data-schedule-review]').textContent,
        result:t('intel.scheduleFinished',{n:intelResponseFormat(1)}),chosen:t('intel.scheduleChosen',{available:intelResponseFormat(3),intended:intelResponseFormat(2)})};});
    check('after the window ends the saved intention and the single logged day remain separate observations',
      v.o.status==='finished' && v.o.recorded===1 && v.text.includes(v.result) && v.text.includes(v.chosen),JSON.stringify(v));
    await page.evaluate(()=>{const s=getState(),r=s.intelligence.scheduleReviews[0],one=s.sessions.find(x=>x.startedAt===r.boundaries[0]+3600000);
      const duplicate=JSON.parse(JSON.stringify(one));duplicate.startedAt=r.boundaries[2]+3600000;duplicate.date=duplicate.startedAt+1800000;
      s.sessions.push(duplicate);saveState();openIntelSchedule();});
    check('duplicated source IDs visibly withhold the ambiguous workout days',await page.evaluate(()=>{
      const s=getState(),r=s.intelligence.scheduleReviews[0],o=intelligenceScheduleReport(s,r,Date.now());
      return o.recorded===0 && o.ambiguous===2 && document.querySelector('#sheetHost').textContent.includes(t('intel.scheduleSourcesUncertain'));}));
    await page.evaluate(()=>{const s=getState();s.sessions.pop();saveState();openIntelSchedule();});
    check('removing the duplicate restores the identifiable recorded day',await page.evaluate(()=>{
      const s=getState(),o=intelligenceScheduleReport(s,s.intelligence.scheduleReviews[0],Date.now());return o.recorded===1 && o.ambiguous===0;}));
    v=await page.evaluate(()=>{const s=getState(),r=s.intelligence.scheduleReviews[0],sum=intelligenceResponseChecksum(r),before=r.availableDays;
      r.availableDays=4;deleteIntelSchedule(r.id,0,sum);const count=s.intelligence.scheduleReviews.length;
      const toastText=document.getElementById('toast').textContent;r.availableDays=before;
      deleteIntelSchedule(r.id,0,intelligenceResponseChecksum(r));
      const reviewed=!!document.querySelector('[data-action-review]');cancelActionReview();
      return {count,after:s.intelligence.scheduleReviews.length,toastText,expected:t('intel.invalid'),reviewed};});
    check('a stale delete control or cancelled confirmation cannot delete an intention',
      v.count===1 && v.after===1 && v.toastText===v.expected && v.reviewed,JSON.stringify(v));
    const fixed=await page.evaluate(()=>JSON.stringify(getState().intelligence.scheduleReviews[0].boundaries));
    await page.emulateTimezone('America/New_York');await page.evaluate(()=>openIntelSchedule());
    check('changing device time zone does not move saved boundaries and is explained',await page.evaluate(expected=>{
      const r=getState().intelligence.scheduleReviews[0],d=document.querySelector('[data-schedule-review]');
      return JSON.stringify(r.boundaries)===expected && d.textContent.includes(t('intel.scheduleSavedZone',{
        zone:r.zone||'—',time:numExpr(wakeTime(r.anchor))})) && intelligenceScheduleReport(getState(),r,Date.now()).recorded===1;
    },fixed));
    await page.emulateTimezone('UTC');
    /* The preceding deliberately invalid action produces a transient toast.
       Audit the settled dialog, not text visually occluded by that toast. */
    await page.waitForFunction(()=>!document.querySelector('#toast.on'),{timeout:5000});
    for(const theme of ['dark','paper'])for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(({theme,lang})=>{closeSheet();setLang(lang);setDisplay('theme',theme);go('progress');
        document.querySelector('[data-remember="progress-intelligence"]').open=true;openIntelSchedule();
        document.querySelector('[data-intel-schedule="history-details"]').open=true;},{theme,lang});
      /* Let theme styles and the newly inserted sheet reach a painted frame. */
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
      v=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]'),r=getState().intelligence.scheduleReviews[0];
        return {text:d.textContent,intro:t('intel.scheduleIntro'),history:t('intel.scheduleHistoryLimit'),
          safety:t('intel.scheduleSafety'),limit:t('intel.scheduleReviewLimit'),chosen:t('intel.scheduleChosen',{
            available:intelResponseFormat(r.availableDays),intended:intelResponseFormat(r.intendedDays)}),
          doc:document.documentElement.scrollWidth,view:innerWidth,scroll:d.scrollWidth,client:d.clientWidth,
          dir:document.documentElement.dir,label:d.getAttribute('aria-label')};});
      check(theme+' / '+lang+': translated review remains usable at 320px',
        v.text.includes(v.intro) && v.text.includes(v.history) && v.text.includes(v.safety) && v.text.includes(v.limit) &&
        v.text.includes(v.chosen) && !/intel\.schedule[A-Z]/.test(v.text) && v.doc<=v.view && v.scroll<=v.client+1 &&
        (lang==='ar'?v.dir==='rtl':v.dir!=='rtl') && !!v.label,JSON.stringify(v));
      if((theme==='dark'&&['en','ar'].includes(lang))||(theme==='paper'&&['fr','ar'].includes(lang))){
        await page.evaluate(axe.source);
        const audit=await page.evaluate(async()=>{const r=await axe.run('#sheetHost [role="dialog"]',{resultTypes:['violations']});
          return {violations:r.violations.map(x=>({id:x.id,nodes:x.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})),
            incomplete:r.incomplete.map(x=>x.id)};});
        check(theme+' / '+lang+': schedule dialog has no automated axe violations',audit.violations.length===0,JSON.stringify(audit));
      }
      if(process.env.ANCESTOR_SCHEDULE_SCREENS==='1' && theme==='dark' && lang==='en')
        await page.screenshot({path:'/tmp/ancestor-v60-schedule-dark.png'});
      if(process.env.ANCESTOR_SCHEDULE_SCREENS==='1' && theme==='paper' && lang==='fr')
        await page.screenshot({path:'/tmp/ancestor-v60-schedule-paper-fr.png'});
    }
    await page.evaluate(()=>{closeSheet();setLang('en');setDisplay('theme','dark');});
    if(!target){await page.evaluate(async()=>navigator.serviceWorker.ready);
      await page.waitForFunction(async()=>{const c=await caches.open('ancestor-'+APP_BUILD);return !!(await c.match('./js/ui/intelligence.js'));},{timeout:30000});}
    const clock=await page.evaluate(()=>window.__clock);await page.setOfflineMode(true);await page.reload({waitUntil:'load'});
    await page.waitForFunction(()=>!document.getElementById('appBoot'));await page.evaluate(now=>{window.__clock=now;Date.now=()=>window.__clock;},clock);
    await openProgress(page);
    check('saved intention and later recorded outcome remain readable offline after reload',await page.evaluate(()=>{
      const s=getState(),r=s.intelligence.scheduleReviews[0],o=intelligenceScheduleReport(s,r,Date.now()),d=document.querySelector('#sheetHost');
      return o.status==='finished' && o.recorded===1 && d.textContent.includes(t('intel.scheduleReviewLimit')) &&
        d.textContent.includes(t('intel.scheduleFinished',{n:intelResponseFormat(1)}));}));
    const beforeDelete=await page.evaluate(()=>({plan:JSON.stringify(getState().plan),sessions:JSON.stringify(getState().sessions),shifts:JSON.stringify(getState().shifts)}));
    await click(page,'[data-schedule-review] [data-act="deleteIntelSchedule"]');
    const deleteReview=await page.evaluate(()=>document.querySelector('[data-action-review]')?.textContent.includes(t('intel.scheduleDeleteConfirm')));
    await click(page,'[data-act="confirmActionReview"]');
    check('deleting the intention offline preserves the actual program, workouts and shifts',await page.evaluate(before=>{
      const s=getState();return s.intelligence.scheduleReviews.length===0 && JSON.stringify(s.plan)===before.plan &&
        JSON.stringify(s.sessions)===before.sessions && JSON.stringify(s.shifts)===before.shifts &&
        document.querySelector('#sheetHost').textContent.includes(t('intel.scheduleNone'));},beforeDelete));
    await choose(page,'0','0');await click(page,'[data-act="saveIntelSchedule"]');
    check('zero availability and a zero-day intention can be explicitly saved offline without changing the plan',await page.evaluate(before=>{
      const s=getState(),r=s.intelligence.scheduleReviews[0];return r && r.availableDays===0 && r.intendedDays===0 &&
        JSON.stringify(s.plan)===before.plan && JSON.stringify(s.sessions)===before.sessions;},beforeDelete));
    check('deletion asks for explicit in-page confirmation and the complete journey has no page errors',
      deleteReview && dialogs.length===0 && errors.length===0,errors.join('; '));
    await ctx.close();
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
