/* Real Chromium forecast save/review/workout journeys, using disposable data.
   These checks cannot validate biological recovery or predictive accuracy. */
const path=require('path'),{pathToFileURL}=require('url');
const puppeteer=require('puppeteer'),axe=require('axe-core'),startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;let passed=0,failed=0;const errors=[],dialogs=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function input(page,selector,value){await page.waitForSelector(selector,{visible:true,timeout:10000});
  await page.$eval(selector,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));},value);}
async function progress(page){await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});}
async function forecasts(page){await progress(page);await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelForecasts"]');}
async function close(page){await click(page,'#sheetHost [data-act="closeSheet"]');}
(async()=>{
  const server=target?null:await startServer();
  const url=target?(/^https?:\/\//.test(target)?target:pathToFileURL(path.resolve(target)).href):`http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const ctx=await browser.createBrowserContext(),page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',d=>{dialogs.push(d.message());return d.accept();});
    await page.setViewport({width:320,height:800,deviceScaleFactor:1});
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{
      chooseLang('en');finishOnboarding();window.__clock=Date.now();Date.now=()=>window.__clock;
      const s=getState(),now=Date.now(),H=3600000,D=86400000;
      Object.assign(s.profile,{unit:'kg',shiftType:'none',limits:[]});
      s.sessions=[{id:'baseline',date:now-10*D,startedAt:now-10*D-H,planId:'A',loadUnit:'kg',
        exercises:[{id:'bb-bench',plan:{sets:1},sets:[{w:50,r:8,rir:2}]}]}];
      s.sleep=[{id:'sleep',start:toLocalInput(now-12*H),end:toLocalInput(now-4*H)}];s.feelings=[];
      s.plan={mode:'std',split:1,restSec:120,builtAt:now,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};saveState();
      window.__initial=JSON.stringify(s);window.__initialDisk=localStorage.getItem(STORE_KEY);
    });
    await forecasts(page);
    let value=await page.evaluate(()=>({buttons:document.querySelectorAll('#sheetHost [data-act="saveIntelForecast"]').length,
      summary:!!document.querySelector('#sheetHost [data-forecast-review]'),count:getState().intelligence.forecasts.length,
      unchanged:window.__initial===JSON.stringify(getState()) && window.__initialDisk===localStorage.getItem(STORE_KEY)}));
    check('opening available forecasts creates no forecast, review or storage write',value.buttons===2 && !value.summary && value.count===0 && value.unchanged,JSON.stringify(value));
    await click(page,'#sheetHost [data-act="saveIntelForecast"][data-a1="24"]');
    value=await page.evaluate(()=>getState().intelligence.forecasts[0]);
    check('the real save control records the original future forecast and inputs',
      value && value.id && value.version===1 && value.forAt-value.madeAt===86400000 &&
      value.status==='ready' && value.loggedSleep && value.relevantHistory && !value.outcome,JSON.stringify(value));
    const firstId=value.id,firstTarget=value.forAt;
    await page.evaluate(()=>{window.__clock+=1000;});await forecasts(page);
    await click(page,'#sheetHost [data-act="saveIntelForecast"][data-a1="24"]');
    await forecasts(page);await click(page,'#sheetHost [data-forecast-review] > summary');
    value=await page.evaluate(()=>{const r=intelligenceForecastEvaluation(getState(),Date.now());
      return {r,text:document.querySelector('#sheetHost [data-forecast-review]').textContent,
        expected:t('intel.forecastReviewCounts',{total:'2',selected:'1',due:'0',pending:'1',withheld:'1'})};});
    check('repeated saved forecasts near one target are visibly withheld before any result',
      value.r.visible===2 && value.r.selected===1 && value.r.pending===1 && value.r.withheld===1 && value.text.includes(value.expected),JSON.stringify(value.r));
    await close(page);await page.evaluate(t=>{window.__clock=t+2000;},firstTarget);await forecasts(page);
    const feedback='#sheetHost [data-act="reviewIntelForecast"][data-a3="0"][data-a2="modify"]';
    await page.waitForSelector(feedback,{visible:true});
    check('feedback choices describe the person’s assessment rather than another app estimate',
      await page.$eval(feedback,b=>b.textContent===t('intel.forecastAnswer.modify')));
    await page.evaluate(()=>{const f=getState().intelligence.forecasts[0];f.note='changed after rendering';});
    await click(page,feedback);
    check('a stale feedback control refuses to attach a report to an edited forecast',await page.evaluate(()=>
      !getState().intelligence.forecasts[0].outcome && !!document.querySelector('#sheetHost [role="dialog"]') &&
      document.getElementById('toast').textContent===t('intel.invalid')));
    await page.evaluate(()=>{delete getState().intelligence.forecasts[0].note;
      window.__originalSetItem=Storage.prototype.setItem;window.__beforeFailed=localStorage.getItem(STORE_KEY);
      Storage.prototype.setItem=function(k,v){if(k===STORE_KEY) throw new Error('injected storage refusal');return window.__originalSetItem.call(this,k,v);};});
    await click(page,feedback);
    check('a refused feedback write rolls back the assessment and preserves the stored source',await page.evaluate(()=>
      !getState().intelligence.forecasts[0].outcome && localStorage.getItem(STORE_KEY)===window.__beforeFailed &&
      !!document.querySelector('#sheetHost [role="dialog"]')));
    await page.evaluate(()=>{Storage.prototype.setItem=window.__originalSetItem;window.dispatchEvent(new Event('focus'));});
    await click(page,feedback);
    value=await page.evaluate(()=>getState().intelligence.forecasts[0]);
    check('after storage recovery, the actual feedback control saves exactly one later assessment',
      value.id===firstId && value.outcome==='modify' && value.reviewedAt>=value.forAt &&
      await page.evaluate(()=>getState().intelligence.forecasts.length)===2,JSON.stringify(value));
    await forecasts(page);
    const deletion='#sheetHost [data-act="deleteIntelEntry"][data-a1="forecasts"][data-a3="0"]';
    const beforeDialogs=dialogs.length;
    await page.evaluate(()=>{getState().intelligence.forecasts[0].note='changed before deletion';});
    await click(page,deletion);
    check('a stale delete control refuses a changed forecast before confirmation',
      dialogs.length===beforeDialogs && await page.evaluate(()=>getState().intelligence.forecasts.length===2 &&
        getState().intelligence.forecasts[0].outcome==='modify' && !document.querySelector('[data-action-review]')));
    await page.evaluate(()=>{delete getState().intelligence.forecasts[0].note;});await close(page);
    await page.evaluate(()=>{go('session');selectPlanDay('A');});
    await click(page,'[data-act="startSession"][data-a1="A"]');
    await input(page,'#sf_0_0_load','60');await input(page,'#sf_0_0_reps','8');await click(page,'#logbtn_0_0');
    await page.evaluate(()=>{stopRest();window.__clock+=60000;});
    await click(page,'[data-act="finishSession"]');await page.waitForSelector('#doneOverlay',{visible:true});
    await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');
    await page.evaluate(()=>openSheet('feel'));
    await click(page,'#fl_fatigue [data-act="pickFeel"][data-a2="2"]');await click(page,'[data-act="saveFeel"]');
    value=await page.evaluate(id=>{const s=getState(),f=s.intelligence.forecasts.find(x=>x.id===id),work=intelligenceForecastSession(s,f,Date.now()),
      feeling=intelligenceForecastFeeling(s,f,Date.now());return {work,feeling,report:intelligenceForecastEvaluation(s,Date.now())};},firstId);
    check('a real later workout and explicitly selected fatigue link to the saved forecast as separate observations',
      value.work?.decisionSnapshot?.at===value.work?.startedAt && value.work?.exercises[0]?.sets[0]?.w===60 &&
      value.feeling?.fatigue===2 && value.feeling?.fatigueChosen===true && value.report.sessions===1 &&
      value.report.feelings===1 && value.report.reported===1,JSON.stringify(value));
    await page.evaluate(()=>{
      /* Extra disposable records exercise all three category rows and a
         missing assessment; they are not claims of real user observations. */
      const s=getState(),f=s.intelligence.forecasts[0],now=Date.now(),D=86400000;
      s.intelligence.forecasts.push(Object.assign({},f,{id:'synthetic-review',madeAt:now-7*D,forAt:now-6*D,
        status:'modify',outcome:'ready',reviewedAt:now-6*D+3600000}));
      s.intelligence.forecasts.push(Object.assign({},f,{id:'synthetic-missing',madeAt:now-10*D,forAt:now-9*D,
        status:'postpone',outcome:null,reviewedAt:null}));
      s.feelings.push({id:'safety-illness',date:now,illness:1});saveState();
      window.__beforeReview=JSON.stringify(s);window.__beforeReviewDisk=localStorage.getItem(STORE_KEY);
      window.__decision=JSON.stringify(decidePlan(s,s.plan.sessions[0],now));
    });
    await forecasts(page);await click(page,'#sheetHost [data-forecast-review] > summary');
    value=await page.evaluate(id=>{const s=getState(),r=intelligenceForecastEvaluation(s,Date.now()),d=document.querySelector('#sheetHost [role="dialog"]'),
      f=s.intelligence.forecasts.find(x=>x.id===id),work=intelligenceForecastSession(s,f,Date.now());
      const start=work && (INTEL_FORECAST_STATES.includes(work.decisionSnapshot.status)?work.decisionSnapshot.status:'unknown');
      return {r,text:d.textContent,groups:d.querySelectorAll('[data-forecast-status]').length,
        counts:t('intel.forecastReviewCounts',{total:'4',selected:'3',due:'3',pending:'0',withheld:'1'}),
        reports:t('intel.forecastReviewReports',{n:'2',due:'3',missing:'1'}),method:t('intel.forecastReviewMethod'),
        sources:t('intel.forecastReviewSources'),start:t('intel.outcomeStart',{status:t('intel.'+start)}),
        unchanged:window.__beforeReview===JSON.stringify(s) && window.__beforeReviewDisk===localStorage.getItem(STORE_KEY),
        safety:decidePlan(s,s.plan.sessions[0],Date.now()).state,decisionUnchanged:window.__decision===JSON.stringify(decidePlan(s,s.plan.sessions[0],Date.now()))};},firstId);
    check('the disclosure separates all forecast categories, assessments, start decisions and fatigue',
      value.groups===3 && value.r.selected===3 && value.r.due===3 && value.r.withheld===1 && value.r.reported===2 &&
      value.r.missing===1 && value.r.sessions===1 && value.r.feelings===1 && value.text.includes(value.counts) &&
        value.text.includes(value.reports) && value.text.includes(value.start) && value.text.includes('60 kg') &&
        value.text.includes(value.method) && value.text.includes(value.sources) &&
        value.text.includes(await page.evaluate(()=>t('intel.forecastAnswer.modify'))),JSON.stringify(value));
    check('opening the review is read-only and the existing illness STOP remains authoritative',
      value.unchanged && value.safety==='stop' && value.decisionUnchanged,JSON.stringify(value));
    await page.evaluate(()=>document.querySelector('#sheetHost [data-forecast-review] > summary').focus());
    await page.keyboard.press('Tab');
    check('keyboard focus stays within the expanded forecast review',await page.evaluate(()=>
      document.querySelector('#sheetHost [role="dialog"]').contains(document.activeElement)));
    await page.keyboard.press('Escape');
    check('Escape closes the forecast review and returns focus to its trigger',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.dataset.act==='openIntelForecasts'));
    for(const theme of ['dark','paper']) for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);},{theme,lang});
      await forecasts(page);await click(page,'#sheetHost [data-forecast-review] > summary');
      value=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,
        title:t('intel.forecastReviewTitle'),method:t('intel.forecastReviewMethod'),sources:t('intel.forecastReviewSources'),
        doc:document.documentElement.scrollWidth,view:innerWidth,width:d.scrollWidth,client:d.clientWidth,
        dir:document.documentElement.dir,label:d.getAttribute('aria-label')};});
      check(`${theme}/${lang}: translated review and limits fit at 320px`,value.text.includes(value.title) &&
        value.text.includes(value.method) && value.text.includes(value.sources) && !/intel\.forecastReview/.test(value.text) &&
        value.doc<=value.view+1 && value.width<=value.client+1 && value.label && (lang==='ar'?value.dir==='rtl':value.dir!=='rtl'),JSON.stringify(value));
      if(lang==='en'||lang==='ar'){
        await page.evaluate(axe.source);
        const audit=await page.evaluate(async()=>{const r=await axe.run('#sheetHost [role="dialog"]',{resultTypes:['violations','incomplete']});
          return {violations:r.violations.map(x=>x.id),incomplete:r.incomplete.map(x=>x.id)};});
        check(`${theme}/${lang}: no automated axe violations in the expanded forecast review`,audit.violations.length===0,JSON.stringify(audit));
      }
      if(process.env.ANCESTOR_FORECAST_SCREENS==='1' && theme==='dark' && lang==='en')
        await page.screenshot({path:'/tmp/ancestor-v58-forecast-dark.png'});
      await close(page);
    }
    await page.evaluate(()=>{setLang('en');setDisplay('theme','dark');});
    await page.setViewport({width:1024,height:800,deviceScaleFactor:1});await forecasts(page);
    await click(page,'#sheetHost [data-forecast-review] > summary');
    check('the expanded forecast review fits a desktop viewport',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return document.documentElement.scrollWidth<=innerWidth+1 &&
        d.scrollWidth<=d.clientWidth+1 && d.textContent.includes(t('intel.forecastReviewMethod'));}));
    await close(page);
    if(!target){
      await page.evaluate(async()=>navigator.serviceWorker.ready);
      await page.waitForFunction(async()=>{const c=await caches.open('ancestor-'+APP_BUILD);return !!(await c.match('./js/ui/intelligence.js'));},{timeout:30000});
    }
    const clock=await page.evaluate(()=>window.__clock);
    await page.evaluateOnNewDocument(t=>{window.__clock=t;Date.now=()=>window.__clock;},clock);
    await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await forecasts(page);await click(page,'#sheetHost [data-forecast-review] > summary');
    value=await page.evaluate(()=>intelligenceForecastEvaluation(getState(),Date.now()));
    check('the actual saved review and linked observations survive an offline reload',
      value.visible===4 && value.selected===3 && value.reported===2 && value.sessions===1 && value.feelings===1,JSON.stringify(value));
    await click(page,'#sheetHost [data-act="deleteIntelEntry"][data-a1="forecasts"][data-a3="1"]');
    const reviewed=await page.evaluate(()=>document.querySelector('[data-action-review]')?.textContent.includes(t('intel.deleteConfirm')));
    await click(page,'[data-act="confirmActionReview"]');
    value=await page.evaluate(()=>({count:getState().intelligence.forecasts.length,r:intelligenceForecastEvaluation(getState(),Date.now())}));
    check('the real confirmed delete works offline and removes only the selected duplicate forecast',
      reviewed && dialogs.length===beforeDialogs && value.count===3 && value.r.selected===3 && value.r.withheld===0 && value.r.reported===2,JSON.stringify(value));
    await page.setOfflineMode(false);
    check('no uncaught browser errors during forecast journeys',errors.length===0,errors.join('; '));
  } finally {await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
