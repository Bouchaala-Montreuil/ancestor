/* Planned-workout timeline using real workout and feeling controls. The
   assertions use synthetic records, not claims of clinical validity. */
const path=require('path'),{pathToFileURL}=require('url');
const puppeteer=require('puppeteer'),axe=require('axe-core'),startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;let passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function input(page,selector,value){await page.waitForSelector(selector,{visible:true,timeout:10000});
  await page.$eval(selector,(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},value);}
async function close(page){await click(page,'#sheetHost [data-act="closeSheet"]');}
async function history(page){await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-log"]').open=true;});}
async function record(page,weight){
  await page.evaluate(()=>go('session'));await click(page,'[data-act="startSession"][data-a1="A"]');
  await input(page,'#sf_0_0_load',String(weight));await input(page,'#sf_0_0_reps','8');
  await click(page,'#logbtn_0_0');await page.evaluate(()=>stopRest());
  await click(page,'[data-act="finishSession"]');await page.waitForSelector('#doneOverlay',{visible:true});
  await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');
}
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
      chooseLang('en');finishOnboarding();const s=getState(),now=Date.now(),D=86400000,H=3600000;
      Object.assign(s.profile,{unit:'kg',shiftType:'none',limits:[]});
      s.sessions=[{id:'baseline',date:now-10*D,startedAt:now-10*D-H,planId:'A',loadUnit:'kg',
        exercises:[{id:'bb-bench',plan:{sets:1},sets:[{w:50,r:8,rir:2}]}]}];
      s.sleep=[{id:'sleep',start:toLocalInput(now-12*H),end:toLocalInput(now-4*H)}];
      s.feelings=[{id:'ill',date:now-1000,illness:1}];
      s.plan={mode:'std',split:1,restSec:120,builtAt:now,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};
      saveState();go('session');
    });
    await record(page,60);
    let value=await page.evaluate(()=>{const s=getState(),x=s.sessions.find(x=>x.id!=='baseline');
      return {id:x?.id,at:x?.startedAt,snap:x?.decisionSnapshot,unit:x?.loadUnit,set:x?.exercises[0].sets[0]};});
    const firstId=value.id;
    check('a real first workout retains the illness-related postpone decision even after an explicit override',
      value.snap && value.snap.at===value.at && value.snap.status==='postpone' && value.snap.reasonKeys.includes('illness') &&
      value.unit==='kg' && value.set.w===60 && value.set.r===8,JSON.stringify(value));
    await page.evaluate(()=>openSheet('feel'));
    await click(page,'#fl_fatigue [data-act="pickFeel"][data-a2="1"]');await click(page,'[data-act="saveFeel"]');
    check('an actual feeling control saves an explicitly selected later fatigue report',await page.evaluate(()=>{
      const x=getState().feelings.at(-1);return x.fatigue===1 && x.fatigueChosen===true;}));
    await record(page,65);
    value=await page.evaluate(first=>{const s=getState(),source=s.sessions.find(x=>x.id===first),later=s.sessions.find(x=>x.id!=='baseline' && x.id!==first);
      const row=intelligenceSessionOutcome(s,source,Date.now()).items[0];return {first:source.id,later:later.id,
        before:row.followup?.before,after:row.followup?.after,target:row.nextTarget,expected:later.decisionSnapshot.exercises[0],
        feeling:intelligenceSessionOutcome(s,source,Date.now()).feeling};},firstId);
    check('the second real workout produces a later same-rep observation and stored next suggestion',
      value.before?.w===60 && value.after?.w===65 && value.after?.r===8 && value.target?.load===value.expected?.load && value.feeling?.level===1,JSON.stringify(value));
    await history(page);
    const index=await page.evaluate(id=>getState().sessions.findIndex(x=>x.id===id),firstId);
    const historyButton=`[data-remember="progress-log"] [data-act="openIntelWorkoutOutcome"][data-a1="${index}"]`;
    check('the workout history exposes the particular earlier session, not only the latest snapshot',await page.$(historyButton)!==null);
    await page.evaluate(()=>{window.__outcomeDisk=localStorage.getItem(STORE_KEY);window.__outcomeState=JSON.stringify(getState());});
    await click(page,historyButton);
    value=await page.evaluate(id=>{const s=getState(),x=s.sessions.find(row=>row.id===id),r=intelligenceSessionOutcome(s,x,Date.now()),
      d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,focus:d.contains(document.activeElement),
        intro:t('intel.outcomeIntro'),status:t('intel.outcomeStart',{status:t('intel.'+r.status)}),
        pair:intelOutcomePair(r.items[0].followup,r.unit),method:t('intel.outcomeMethod'),limit:t('intel.outcomeLimit'),
        fatigue:t('intel.outcomeFatigue',{level:t('feel.mild'),date:intelOutcomeTime(r.feeling.date)}),
        unchanged:window.__outcomeDisk===localStorage.getItem(STORE_KEY) && window.__outcomeState===JSON.stringify(s)};},firstId);
    check('the selected review shows the frozen decision, planned target, actual work, later pair and fatigue',
      value.text.includes(value.intro) && value.text.includes(value.status) && value.text.includes(value.pair) &&
      value.text.includes(value.fatigue) && value.text.includes(value.method) && value.text.includes(value.limit) && value.focus && value.unchanged,JSON.stringify(value));
    check('opening the review does not copy data, save a record or change the existing decision',value.unchanged);
    await page.keyboard.press('Escape');
    check('Escape closes the review and restores keyboard focus to its history control',await page.evaluate(sel=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement===document.querySelector(sel),historyButton));
    await click(page,historyButton);
    await page.keyboard.down('Shift');await page.keyboard.press('Tab');await page.keyboard.up('Shift');
    check('reverse Tab stays inside the review dialog',await page.evaluate(()=>document.querySelector('#sheetHost [role="dialog"]').contains(document.activeElement)));
    await close(page);
    /* A rendered control may become stale before activation. */
    value=await page.$eval(historyButton,b=>({idx:Number(b.dataset.a1),expected:b.dataset.a2}));
    await page.evaluate(({idx,expected})=>{const s=getState();s.sessions[idx].note='corrected';saveState();
      openIntelWorkoutOutcome(idx,expected);},value);
    check('a stale history control refuses to show a changed or different record',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.getElementById('toast').textContent===t('intel.sequenceStaleAction')));
    await history(page);await click(page,historyButton);
    check('reopening after the edit reads the new source without changing the frozen snapshot',await page.evaluate(id=>{
      const s=getState(),x=s.sessions.find(r=>r.id===id),d=document.querySelector('#sheetHost [role="dialog"]');
      return x.note==='corrected' && d.textContent.includes('60 kg') && !!x.decisionSnapshot;},firstId));
    await close(page);
    await page.evaluate(id=>{const s=getState(),x=s.sessions.find(r=>r.id===id);x.loadUnit='lb';saveState();},firstId);
    await history(page);await click(page,historyButton);
    check('different recorded load units withhold both the displayed actual and the later comparison',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return d.textContent.includes(t('intel.outcomeActualUnit')) &&
        d.textContent.includes(t('intel.outcomeFollowup.incompatible')) && !d.textContent.includes('60 kg');}));
    await close(page);await page.evaluate(id=>{getState().sessions.find(r=>r.id===id).loadUnit='kg';saveState();},firstId);
    await page.evaluate(id=>{const s=getState(),other=s.sessions.find(r=>r.id!=='baseline' && r.id!==id);
      window.__otherId=other.id;other.id=id;saveState();},firstId);
    await history(page);await click(page,historyButton);
    check('duplicate imported session IDs make the detailed review unavailable rather than matching the wrong workout',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return d.textContent.includes(t('intel.outcomeUnavailable')) && !d.textContent.includes('60 kg');}));
    await close(page);await page.evaluate(id=>{const s=getState(),rows=s.sessions.filter(r=>r.id===id);rows[1].id=window.__otherId;saveState();},firstId);
    await history(page);await click(page,historyButton);
    await page.evaluate(axe.source);
    value=await page.evaluate(async()=>{const r=await axe.run('#sheetHost [role="dialog"]',{resultTypes:['violations']});
      return {violations:r.violations.map(x=>x.id),incomplete:r.incomplete.map(x=>x.id)};});
    check('the outcome dialog has no automated axe violations; incompletes are not passes',value.violations.length===0,JSON.stringify(value));
    if(process.env.ANCESTOR_OUTCOME_SCREENS==='1'){
      await page.waitForFunction(()=>!document.getElementById('toast').classList.contains('on'),{timeout:5000});
      await page.screenshot({path:'/tmp/ancestor-v56-outcome-dark.png'});
    }
    await close(page);
    const numeric=await page.evaluate(first=>{
      const s=getState(),x=s.sessions.find(r=>r.id!=='baseline' && r.id!==first),index=s.sessions.indexOf(x);
      x.date=String(x.date);x.startedAt=String(x.startedAt);saveState();go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;
      window.__numericRaw=JSON.stringify(s);window.__numericDisk=localStorage.getItem(STORE_KEY);
      const b=document.querySelector('[data-remember="progress-intelligence"] [data-act="openIntelWorkoutOutcome"]');
      return {id:x.id,index,button:b && {index:Number(b.dataset.a1),checksum:b.dataset.a2,label:b.getAttribute('aria-label')},
        checksum:intelligenceResponseChecksum(x),label:dateLabel(Number(x.date))};
    },firstId);
    check('the overview resolves a numeric-string session clone to its unique raw record and accessible date',
      numeric.button && numeric.button.index===numeric.index && numeric.button.checksum===numeric.checksum &&
      numeric.button.label.includes(numeric.label),JSON.stringify(numeric));
    await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelWorkoutOutcome"]');
    check('the numeric-string overview control opens the correct actual workout without saving or relabelling',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return d && d.textContent.includes('65 kg') &&
        !d.textContent.includes(t('intel.outcomeUnavailable')) && JSON.stringify(getState())===window.__numericRaw &&
        localStorage.getItem(STORE_KEY)===window.__numericDisk;}));
    await close(page);await history(page);
    check('history shows a real localized date for the numeric-string workout',await page.evaluate(({index,label})=>{
      const button=document.querySelector(`[data-remember="progress-log"] [data-act="openIntelWorkoutOutcome"][data-a1="${index}"]`);
      return button && button.getAttribute('aria-label').includes(label) && button.closest('td').querySelector('.td-date')?.textContent===label;
    },numeric));
    await click(page,`[data-remember="progress-log"] [data-act="openIntelWorkoutOutcome"][data-a1="${numeric.index}"]`);
    check('the numeric-string history control opens that same saved workout',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return d && d.textContent.includes('65 kg') &&
        !d.textContent.includes(t('intel.outcomeUnavailable'));}));
    await close(page);
    await page.evaluate(({first,id})=>{const s=getState(),x=s.sessions.find(r=>r.id===id);x.id=first;saveState();
      go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;},{first:firstId,id:numeric.id});
    check('a duplicated ID prevents the overview from guessing which normalized source to review',await page.evaluate(()=>
      !document.querySelector('[data-remember="progress-intelligence"] [data-act="openIntelWorkoutOutcome"]')));
    await page.evaluate(({first,id})=>{const s=getState(),rows=s.sessions.filter(r=>r.id===first),x=rows.find(r=>typeof r.date==='string');
      x.id=id;x.date=Number(x.date);x.startedAt=Number(x.startedAt);saveState();},{first:firstId,id:numeric.id});
    for(const theme of ['dark','paper'])for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('progress');
        document.querySelector('[data-remember="progress-log"]').open=true;},{theme,lang});
      await click(page,historyButton);
      value=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,
        intro:t('intel.outcomeIntro'),method:t('intel.outcomeMethod'),limit:t('intel.outcomeLimit'),
        doc:document.documentElement.scrollWidth,view:innerWidth,width:d.scrollWidth,client:d.clientWidth,
        dir:document.documentElement.dir,label:d.getAttribute('aria-label')};});
      check(theme+' / '+lang+': translated read-only review fits at 320px',
        value.text.includes(value.intro) && value.text.includes(value.method) && value.text.includes(value.limit) &&
        !/intel\.outcome[A-Z]/.test(value.text) && value.doc<=value.view && value.width<=value.client+1 &&
        !!value.label && (lang==='ar'?value.dir==='rtl':value.dir!=='rtl'),JSON.stringify(value));
      if(process.env.ANCESTOR_OUTCOME_SCREENS==='1' && theme==='paper' && lang==='fr')
        await page.screenshot({path:'/tmp/ancestor-v56-outcome-paper-fr.png'});
      await close(page);
    }
    await page.evaluate(()=>{setLang('en');setDisplay('theme','dark');});
    if(!target){
      await page.evaluate(async()=>navigator.serviceWorker.ready);
      await page.waitForFunction(async()=>{const c=await caches.open('ancestor-'+APP_BUILD);return !!(await c.match('./js/ui/intelligence.js'));},{timeout:30000});
    }
    await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await history(page);await click(page,historyButton);
    check('the saved timeline and its limitations remain readable after offline reload',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');return d.textContent.includes('60 kg') && d.textContent.includes('65 kg') &&
        d.textContent.includes(t('intel.outcomeMethod')) && d.textContent.includes(t('intel.outcomeLimit'));}));
    check('the complete journey raises no uncaught browser errors',errors.length===0,errors.join('; '));
    await ctx.close();
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
