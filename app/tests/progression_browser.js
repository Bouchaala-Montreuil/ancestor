/* Chromium journey for goal-specific targets, saved plans and conservative
   recommendations. Set ANCESTOR_TEST_TARGET to HTTP or the standalone file. */
const path=require('path');
const {pathToFileURL}=require('url');
const puppeteer=require('puppeteer');
const startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;
let passed=0,failed=0;const errors=[];
function check(name,ok,detail){
  if(ok){passed++;console.log('  PASS  '+name);}
  else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}
}
async function click(page,selector){
  const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await el.click();
}
async function input(page,selector,value){
  await page.waitForSelector(selector,{visible:true});
  await page.$eval(selector,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},value);
}
(async function(){
  const server=target?null:await startServer();
  const url=target?(/^https?:\/\//.test(target)?target:pathToFileURL(path.resolve(target)).href):
    `http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const ctx=await browser.createBrowserContext(),page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
    await page.setViewport({width:320,height:800,deviceScaleFactor:1});
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{
      chooseLang('en');finishOnboarding();const s=getState();s.profile.unit='kg';s.sessions=[];
      s.plan={mode:'std',split:2,restSec:120,builtAt:Date.now(),sessions:[
        {id:'A',name:'Strength',focus:['chest'],exercises:[{id:'bb-bench',sets:3,reps:[4,7],rir:3}]},
        {id:'B',name:'Higher reps',focus:['chest'],exercises:[{id:'bb-bench',sets:2,reps:[8,12],rir:2}]}
      ]};saveState();go('session');selectPlanDay('A');
    });
    let state=await page.evaluate(()=>({text:document.querySelector('.plan-ex-row').textContent,
      plan:getState().plan.sessions[0].exercises[0]}));
    check('the strength-plan card displays its saved range and effort',
      /4\s*[–-]\s*7/.test(state.text) && /RIR\s*3/.test(state.text),state.text);
    await click(page,'[data-act="startSession"][data-a1="A"]');
    state=await page.evaluate(()=>({text:document.querySelector('.ex-block').textContent,
      sets:ACTIVE.exercises[0].sets.length,plan:ACTIVE.exercises[0].plan}));
    check('the live workout retains the same three-set range and effort',
      state.sets===3 && state.plan.sets===3 && state.plan.reps.join(',')==='4,7' &&
      /4\s*[–-]\s*7/.test(state.text) && /RIR\s*3/.test(state.text),JSON.stringify(state));
    await input(page,'#sf_0_0_load','100');await input(page,'#sf_0_0_reps','7');await input(page,'#sf_0_0_rir','3');
    await click(page,'#logbtn_0_0');await page.evaluate(()=>stopRest());
    await click(page,'.ex-block .ex-opts > summary');
    await click(page,'.ex-block [data-act="skipSet"]');await click(page,'.ex-block [data-act="skipSet"]');
    await click(page,'.heavy [data-act="finishSession"]');await page.waitForSelector('#doneOverlay',{visible:true});
    state=await page.evaluate(()=>({session:getState().sessions[0],draft:localStorage.getItem(DRAFT_KEY)}));
    check('finishing one set preserves the original three-set prescription and only the completed work',
      state.session.exercises[0].plan.sets===3 && state.session.exercises[0].sets.length===1 && state.draft===null,JSON.stringify(state));
    await click(page,'[data-act="closeCompletion"][data-a1="progress"]');
    await page.evaluate(()=>{go('session');selectPlanDay('A');});
    state=await page.evaluate(()=>{const p=getState().plan.sessions[0].exercises[0],r=recommend(getState(),p.id,Date.now(),p);
      return {r,text:document.querySelector('.plan-ex-row').textContent,reason:t('progress.incompleteSets',{n:1,m:3})};});
    check('the next recommendation holds the load and explains the incomplete prescription',
      state.r.rule==='R4' && state.r.load===100 && state.text.includes(state.reason),JSON.stringify(state));
    await click(page,'.plan-ex-row details > summary');
    await click(page,'.plan-ex-row [data-act="openWhy"]');
    state=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      range:t('why.data.repRange',{lo:4,hi:7}),effort:t('why.data.effortTarget',{rir:3}),reason:t('progress.incompleteSets',{n:1,m:3})}));
    check('Why shows the same range, effort and missing-set reason as the selected plan',
      state.text.includes(state.range) && state.text.includes(state.effort) && state.text.includes(state.reason),JSON.stringify(state));
    await click(page,'#sheetHost [data-act="closeSheet"]');
    for(const lang of ['en','fr','es','de','it','nl','ar']){
      state=await page.evaluate(l=>{setLang(l);render();return {reason:t('progress.incompleteSets',{n:1,m:3}),
        text:document.querySelector('.plan-ex-row').textContent,width:document.documentElement.scrollWidth,view:innerWidth};},lang);
      check('the incomplete-plan reason is translated and fits at 320px: '+lang,
        state.text.includes(state.reason) && state.width<=state.view+1,JSON.stringify(state));
    }
    await page.evaluate(()=>{setLang('en');selectPlanDay('B');});
    state=await page.evaluate(()=>document.querySelector('.plan-ex-row').textContent);
    check('a second day with the same exercise displays its own 8–12 range and RIR 2',
      /8\s*[–-]\s*12/.test(state) && /RIR\s*2/.test(state),state);
    await click(page,'.plan-ex-row details > summary');
    await click(page,'.plan-ex-row [data-act="openExerciseDetail"]');
    state=await page.evaluate(()=>({title:document.querySelector('#sheetHost [role="dialog"] .chips .flag.accent').textContent,
      body:document.querySelector('#sheetHost [role="dialog"]').textContent}));
    check('exercise detail uses the selected second-day range in its primary target',/8\s*[–-]\s*12/.test(state.title) && !/4\s*[–-]\s*7/.test(state.title),JSON.stringify(state));
    await click(page,'#sheetHost [data-act="openWhy"]');
    state=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      range:t('why.data.repRange',{lo:8,hi:12}),effort:t('why.data.effortTarget',{rir:2})}));
    check('detail-to-Why retains the exact second-day plan context',state.text.includes(state.range) && state.text.includes(state.effort),JSON.stringify(state));
    await click(page,'#sheetHost [data-act="closeSheet"]');
    await click(page,'.plan-ex-title');
    state=await page.evaluate(()=>document.querySelector('#sheetHost [role="dialog"] .chips .flag.accent').textContent);
    check('the exercise title also opens the selected day’s detail',/8\s*[–-]\s*12/.test(state) && !/4\s*[–-]\s*7/.test(state),state);
    await click(page,'#sheetHost [data-act="closeSheet"]');
    await page.evaluate(()=>selectPlanDay('A'));
    await click(page,'[data-act="startSession"][data-a1="A"]');
    for(let i=0;i<3;i++){
      await input(page,`#sf_0_${i}_load`,i===1?'80':'100');await input(page,`#sf_0_${i}_reps`,'7');
      await input(page,`#sf_0_${i}_rir`,'3');await click(page,`#logbtn_0_${i}`);await page.evaluate(()=>stopRest());
    }
    await click(page,'.heavy [data-act="finishSession"]');await page.waitForSelector('#doneOverlay',{visible:true});
    await click(page,'[data-act="closeCompletion"][data-a1="progress"]');
    await page.evaluate(()=>{go('session');selectPlanDay('A');});
    state=await page.evaluate(()=>{const p=getState().plan.sessions[0].exercises[0],r=recommend(getState(),p.id,Date.now(),p);
      return {r,text:document.querySelector('.plan-ex-row').textContent,reason:t('progress.mixedSets')};});
    check('three logged sets at mixed weights hold the lighter level rather than increasing the heaviest',
      state.r.rule==='R4' && state.r.load===80 && state.text.includes(state.reason),JSON.stringify(state));
    /* Live adjustments are real actions: an extra working set is a target, an
       extra warm-up is not, and an omitted extra cannot earn an increase. */
    await page.evaluate(()=>{const s=getState();s.sessions=[{id:'complete-prior',date:Date.now()-86400000,exercises:[{
      id:'bb-bench',plan:{sets:3,reps:[4,7],rir:3},sets:[{w:100,r:7,rir:3},{w:100,r:7,rir:3},{w:100,r:7,rir:3}]}]}];
      saveState();render();});
    await click(page,'[data-act="startSession"][data-a1="A"]');
    await click(page,'.ex-block .ex-opts > summary');
    await click(page,'.ex-block [data-act="addSet"]');
    state=await page.evaluate(()=>({plan:ACTIVE.exercises[0].plan.sets,slots:ACTIVE.exercises[0].sets.length}));
    check('adding a working set changes the live saved target',state.plan===4 && state.slots===4,JSON.stringify(state));
    await click(page,'[data-act="openExerciseDetail"][data-a2="@active"][data-a3="0"]');
    state=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      reason:t('progress.incompleteSets',{n:3,m:4}),r:recommend(getState(),'bb-bench',Date.now(),ACTIVE.exercises[0])}));
    check('live detail immediately uses the adjusted target instead of suggesting an increase',
      state.r.rule==='R4' && state.r.load===100 && state.text.includes(state.reason),JSON.stringify(state));
    await click(page,'#sheetHost [data-act="openWhy"]');
    state=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
      reason:t('progress.incompleteSets',{n:3,m:4})}));
    check('live Why explains the newly adjusted set count',state.text.includes(state.reason),JSON.stringify(state));
    await click(page,'#sheetHost [data-act="closeSheet"]');
    await click(page,'[data-act="setOptionsOpen"][data-a1="0"][data-a2="3"]');
    await click(page,'[data-act="toggleWarmup"][data-a1="0"][data-a2="3"]');
    state=await page.evaluate(()=>({plan:ACTIVE.exercises[0].plan.sets,warmup:ACTIVE.exercises[0].sets[3].warmup}));
    check('marking that extra as warm-up removes it from the working target',state.plan===3 && state.warmup,JSON.stringify(state));
    await click(page,'.ex-block [data-act="addSet"]');
    state=await page.evaluate(()=>({plan:ACTIVE.exercises[0].plan.sets,note:document.querySelector('.ex-opts').textContent}));
    check('adding a different working set restores the higher target and explains the rule',
      state.plan===4 && /original working-set target/i.test(state.note),JSON.stringify(state));
    for(const lang of ['en','fr','es','de','it','nl','ar']){
      state=await page.evaluate(l=>{setLang(l);render();return {note:t('workout.setTargetNote'),
        text:document.querySelector('.ex-opts').textContent,width:document.documentElement.scrollWidth,view:innerWidth};},lang);
      check('live set-adjustment guidance is translated and fits at 320px: '+lang,
        state.text.includes(state.note) && state.width<=state.view+1,JSON.stringify(state));
    }
    await page.evaluate(()=>{setLang('en');ACTIVE.exercises.push(newActiveExercise({id:'bb-bench',sets:1,reps:[10,15],rir:4}));render();});
    await click(page,'[data-act="exOpen"][data-a3="1"]');
    await click(page,'[data-act="exerciseOptionsOpen"][data-a1="1"]');
    await click(page,'[data-act="openExerciseDetail"][data-a2="@active"][data-a3="1"]');
    state=await page.evaluate(()=>document.querySelector('#sheetHost [role="dialog"] .chips .flag.accent').textContent);
    check('a duplicate live exercise opens its own target, not the first matching movement',/10\s*[–-]\s*15/.test(state),state);
    await click(page,'#sheetHost [data-act="openWhy"]');
    state=await page.evaluate(()=>document.querySelector('#sheetHost [role="dialog"]').textContent);
    check('live detail-to-Why preserves the duplicate row’s target and effort',/10\s*[–-]\s*15/.test(state) && /RIR\s*4/.test(state),state.slice(0,700));
    await click(page,'#sheetHost [data-act="closeSheet"]');
    await page.evaluate(()=>{ACTIVE.exercises.splice(1,1);saveDraft();render();});
    for(let i=0;i<3;i++){
      await input(page,`#sf_0_${i}_load`,'100');await input(page,`#sf_0_${i}_reps`,'7');
      await input(page,`#sf_0_${i}_rir`,'3');await click(page,`#logbtn_0_${i}`);await page.evaluate(()=>stopRest());
    }
    await click(page,'.ex-block [data-act="skipSet"]');await click(page,'.ex-block [data-act="skipSet"]');
    await click(page,'.heavy [data-act="finishSession"]');
    state=await page.evaluate(()=>({text:document.querySelector('[data-action-review]')?.textContent,
      warning:t('workout.finishUnstored'),active:!!ACTIVE}));
    check('finishing the skipped warm-up first reviews which entered details will be omitted',
      !!state.active && !!state.text && state.text.includes(state.warning),JSON.stringify(state));
    await click(page,'[data-act="confirmActionReview"]');await page.waitForSelector('#doneOverlay',{visible:true});
    state=await page.evaluate(()=>{const s=getState(),last=s.sessions[s.sessions.length-1];
      return {entry:last.exercises[0],out:recordOutcome(last),r:recommend(s,'bb-bench',Date.now(),s.plan.sessions[0].exercises[0])};});
    check('finishing with the extra working set skipped saves three results against four planned',
      state.entry.plan.sets===4 && state.entry.sets.length===3 && state.out.setsCredited===3 && state.out.pct===75 && state.out.complete===false,JSON.stringify(state));
    check('the next recommendation explains the missing added set rather than increasing',
      state.r.rule==='R4' && state.r.load===100 && /3.*4/.test(state.r.reasons[0].text),JSON.stringify(state.r));
    await click(page,'[data-act="closeCompletion"][data-a1="progress"]');

    /* Metres are stored internally; every visible target must convert its
       bounds, not just change the suffix, in both directions. */
    for(const [unit,range] of [['kg','25–45 m'],['lb','82–147.6 ft']]){
      await page.evaluate(u=>{const s=getState();s.profile.unit=u;s.sessions=[];
        s.plan={mode:'std',split:2,restSec:120,builtAt:Date.now(),sessions:[
          {id:'C',name:'Carry',focus:['forearms'],exercises:[{id:'farmer-carry',sets:2,reps:[25,45],rir:2}]}]};
        saveState();go('session');selectPlanDay('C');},unit);
      state=await page.evaluate(()=>({card:document.querySelector('.plan-ex-row').textContent,
        print:printSheet(getState(),Date.now(),{planId:'C'})}));
      check(unit+': plan card and blank print use the saved distance bounds',state.card.includes(range) && state.print.includes(range),JSON.stringify(state));
      await click(page,'.plan-ex-title');
      state=await page.evaluate(()=>document.querySelector('#sheetHost [role="dialog"] .chips .flag.accent').textContent);
      check(unit+': exercise detail displays the same converted distance',state.includes(range),state);
      await click(page,'#sheetHost [data-act="openWhy"]');
      state=await page.evaluate(()=>document.querySelector('#sheetHost [role="dialog"]').textContent);
      check(unit+': Why reports the same numeric range and unit',state.includes(range),state.slice(0,700));
      await click(page,'#sheetHost [data-act="closeSheet"]');
      await click(page,'[data-act="startSession"][data-a1="C"]');
      state=await page.evaluate(()=>({live:document.querySelector('.ex-block .flag.accent').textContent,
        bounds:ACTIVE.exercises[0].plan.reps}));
      check(unit+': live target matches the plan while stored bounds remain metres',state.live.includes(range) && state.bounds.join(',')==='25,45',JSON.stringify(state));
      await page.evaluate(()=>{discardSession();confirmActionReview();});
    }
    check('the progression journey raised no uncaught browser errors',errors.length===0,errors.join('; '));
    await ctx.close();
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log(`\n${passed} passed, ${failed} failed`);if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
