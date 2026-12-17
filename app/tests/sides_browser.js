/* End-to-end split-side logging and read-only observations. All data is synthetic.
   ANCESTOR_TEST_TARGET may point to the standalone file; default is the PWA. */
const path=require('path'),{pathToFileURL}=require('url');
const puppeteer=require('puppeteer'),axe=require('axe-core'),startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;
let passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){
  const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await el.click();
}
async function input(page,selector,value){
  await page.waitForSelector(selector,{visible:true,timeout:10000});
  await page.$eval(selector,(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},value);
}
async function fold(page){
  await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});
  await page.waitForSelector('[data-act="openIntelSides"]',{visible:true});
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
    await page.evaluate(()=>{chooseLang('en');finishOnboarding();const s=getState();s.sessions=[];s.profile.unit='kg';saveState();});
    await fold(page);
    await page.evaluate(()=>{window.__emptySidesState=JSON.stringify(getState());window.__emptySidesDisk=localStorage.getItem(STORE_KEY);});
    await click(page,'[data-act="openIntelSides"]');
    check('the empty side view explains how to start and writes no data',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]');
      return d.textContent.includes(t('intel.sideEmpty')) && d.textContent.includes(t('intel.sideLimit')) &&
        !d.querySelector('#intel_side_ex') && JSON.stringify(getState())===window.__emptySidesState &&
        localStorage.getItem(STORE_KEY)===window.__emptySidesDisk;
    }));
    await close(page);

    // Use the real live workout, split controls, inputs and save path.
    const indices=await page.evaluate(()=>{
      startCustomSession();addExerciseToActive('lunge');addExerciseToActive('side-plank');
      const lunge=ACTIVE.exercises.findIndex(e=>e.id==='lunge'),timed=ACTIVE.exercises.findIndex(e=>e.id==='side-plank');
      while(ACTIVE.exercises[lunge].sets.length<4) addSet(lunge);
      return {lunge,timed};
    });
    const i=indices.lunge,j=indices.timed;
    await click(page,`[data-act="exOpen"][data-a1="lunge"][data-a3="${i}"]`);
    await click(page,`[data-act="toggleLrSplit"][data-a1="${i}"][data-a2="0"]`);
    check('inspecting split mode alone does not turn suggested values into performed work',await page.evaluate(k=>
      ACTIVE.exercises[k].sets[0].entered===false && ACTIVE.exercises[k].sets[0].committed===false,i));
    await input(page,`#sf_${i}_0_load`,'20');await input(page,`#sf_${i}_0_rL`,'8');await input(page,`#sf_${i}_0_rR`,'');
    let value=await page.evaluate(k=>{
      const left=document.getElementById(`sf_${k}_0_rL`),right=document.getElementById(`sf_${k}_0_rR`);
      const card=left.closest('.setcard');
      return {disabled:document.getElementById(`logbtn_${k}_0`).disabled,text:card.textContent,
        hint:t('intel.sideNeedPair'),prefill:t('intel.sidePrefillHint'),labels:[left,right].map(e=>e.labels[0]?.textContent),
        exercise:t('ex.lunge'),metric:t('session.reps')};
    },i);
    check('a missing side blocks split logging with a specific, live explanation and prefill disclosure',
      value.disabled && value.text.includes(value.hint) && value.text.includes(value.prefill),JSON.stringify(value));
    check('split-side inputs have distinct labels including exercise, metric and set context',
      value.labels.every(x=>x && x.includes(value.exercise) && x.includes(value.metric)) && value.labels[0]!==value.labels[1],JSON.stringify(value.labels));
    await input(page,`#sf_${i}_0_rR`,'10');
    check('both valid sides make the split set loggable',await page.evaluate(k=>!document.getElementById(`logbtn_${k}_0`).disabled,i));
    await click(page,`#logbtn_${i}_0`);await page.evaluate(()=>stopRest());

    await input(page,`#sf_${i}_1_load`,'15');await input(page,`#sf_${i}_1_reps`,'12');
    await click(page,`[data-act="toggleLrSplit"][data-a1="${i}"][data-a2="1"]`);
    value=await page.evaluate(k=>({left:document.getElementById(`sf_${k}_1_rL`).value,
      right:document.getElementById(`sf_${k}_1_rR`).value,text:document.getElementById(`sf_${k}_1_rL`).closest('.setcard').textContent,
      note:t('intel.sidePrefillHint')}),i);
    check('enabling split mode discloses that both fields can be prefilled',value.left==='12' && value.right==='12' && value.text.includes(value.note),JSON.stringify(value));
    await input(page,`#sf_${i}_1_rL`,'8');await input(page,`#sf_${i}_1_rR`,'10');
    await click(page,`#logbtn_${i}_1`);await page.evaluate(()=>stopRest());
    await click(page,`[data-act="toggleLrSplit"][data-a1="${i}"][data-a2="1"]`);
    check('changing split mode on a logged set marks it uncommitted',await page.evaluate(k=>{
      const x=ACTIVE.exercises[k].sets[1];return !x.lrSplit && !x.committed && !x.rEnteredL && !x.rEnteredR;
    },i));
    await input(page,`#sf_${i}_1_reps`,'9');await click(page,`#logbtn_${i}_1`);await page.evaluate(()=>stopRest());
    await input(page,`#sf_${i}_2_load`,'10');await input(page,`#sf_${i}_2_reps`,'7');
    await click(page,`[data-act="toggleLrSplit"][data-a1="${i}"][data-a2="2"]`);
    await input(page,`#sf_${i}_2_rL`,'7');await input(page,`#sf_${i}_2_rR`,'7');
    await click(page,`#logbtn_${i}_2`);await page.evaluate(()=>stopRest());
    await input(page,`#sf_${i}_3_load`,'8');await input(page,`#sf_${i}_3_reps`,'6');
    await click(page,`[data-act="toggleLrSplit"][data-a1="${i}"][data-a2="3"]`);
    await click(page,`#logbtn_${i}_3`);await page.evaluate(()=>stopRest());

    await click(page,`[data-act="exOpen"][data-a1="side-plank"][data-a3="${j}"]`);
    await click(page,`[data-act="toggleLrSplit"][data-a1="${j}"][data-a2="0"]`);
    await input(page,`#sf_${j}_0_tL`,'30');await input(page,`#sf_${j}_0_tR`,'25');
    await click(page,`#logbtn_${j}_0`);await page.evaluate(()=>stopRest());
    await click(page,'[data-act="finishSession"]');
    await page.waitForSelector('#doneOverlay',{visible:true});
    value=await page.evaluate(()=>{
      const s=getState(),row=s.sessions[s.sessions.length-1],lunges=row.exercises.find(x=>x.id==='lunge').sets;
      return {id:row.id,lunges,hold:row.exercises.find(x=>x.id==='side-plank').sets[0],
        sides:intelligenceSideStudy(s,Date.now()).groups};
    });
    check('the real save path records split provenance and does not persist hidden sides when split was off',
      value.lunges.length===4 && value.lunges[0].rL===8 && value.lunges[0].rR===10 && value.lunges[0].sideCapture==='split-entered-v52' &&
      value.lunges[1].r===9 && !('rL' in value.lunges[1]) && !('rR' in value.lunges[1]) && !('sideCapture' in value.lunges[1]) &&
      value.lunges[2].rL===7 && value.lunges[2].rR===7 && value.lunges[2].sideCapture==='split-entered-v52' &&
      value.lunges[3].rL===6 && value.lunges[3].rR===6 && value.lunges[3].sideCapture==='split-prefilled-v52',JSON.stringify(value.lunges));
    check('timed split saves seconds, not repetitions, and retains mode provenance',
      value.hold.tL===30 && value.hold.tR===25 && value.hold.t===25 && value.hold.r===null && value.hold.sideCapture==='split-entered-v52',JSON.stringify(value.hold));
    await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');

    // Copying a prior split into an open split editor must keep summary and
    // side fields coherent, rather than silently retaining stale draft sides.
    const copyIndex=await page.evaluate(()=>{startCustomSession();addExerciseToActive('lunge');return ACTIVE.exercises.findIndex(e=>e.id==='lunge');});
    await click(page,`[data-act="exOpen"][data-a1="lunge"][data-a3="${copyIndex}"]`);
    await click(page,`[data-act="toggleLrSplit"][data-a1="${copyIndex}"][data-a2="0"]`);
    await click(page,`[data-act="copyPrevToExercise"][data-a1="${copyIndex}"]`);
    value=await page.evaluate(k=>({set:ACTIVE.exercises[k].sets[0],ready:isSetComplete(ACTIVE.exercises[k].sets[0],EX_BY_ID.lunge),
      saved:normaliseLoggedSet(ACTIVE.exercises[k].sets[0],EX_BY_ID.lunge)}),copyIndex);
    check('using the previous split keeps values coherent but never treats copied entries as newly entered',
      value.ready && value.set.r==='8' && value.set.rL==='8' && value.set.rR==='10' &&
      value.saved.sideCapture==='split-prefilled-v52',JSON.stringify(value));
    await page.evaluate(()=>{discardSession();confirmActionReview();});

    await page.evaluate(()=>{
      const s=getState(),n=Date.now(),record=s.sessions.find(x=>x.exercises.some(e=>e.id==='lunge'));
      window.__sideRecordId=record.id;
      s.sessions.push({id:'legacy-side-fields',date:n-2*86400000,startedAt:n-2*86400000-60000,exercises:[
        {id:'lunge',sets:[{w:20,r:8,rL:8,rR:9},{w:20,r:8,rL:8},{w:20,r:9,rL:8,rR:10}]}]});
      saveState();go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;
      window.__sideReadState=JSON.stringify(s);window.__sideReadDisk=localStorage.getItem(STORE_KEY);
    });
    await click(page,'[data-act="openIntelSides"]');await input(page,'#intel_side_ex','lunge');
    await click(page,'[data-act="refreshIntelSides"]');
    await click(page,'#sheetHost [data-intel-sides="pairs"] > summary');
    await click(page,'#sheetHost [data-intel-sides="unverified"] > summary');
    value=await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]'),g=intelligenceSideStudy(getState(),Date.now()).groups.find(x=>x.id==='lunge');
      return {text:d.textContent,g,limits:t('intel.sideLimit'),legacy:t('intel.sideLegacyNote'),
        excluded:t('intel.sideExcluded',{missing:1,ambiguous:2}),state:JSON.stringify(getState())===window.__sideReadState,
        disk:localStorage.getItem(STORE_KEY)===window.__sideReadDisk};
    });
    check('the populated view counts entered pairs but separates prefilled and older data without writes',
      value.g.pairs.length===2 && value.g.rightHigher===1 && value.g.equal===1 && value.g.unverified.length===2 &&
      value.g.missing===1 && value.g.ambiguous===2 && /left: 8 reps; right: 10 reps/.test(value.text) &&
      value.text.includes(value.limits) && value.text.includes(value.legacy) && value.text.includes(value.excluded) && value.state && value.disk,JSON.stringify(value));
    await input(page,'#intel_side_ex','side-plank');await click(page,'[data-act="refreshIntelSides"]');
    await click(page,'#sheetHost [data-intel-sides="pairs"] > summary');
    check('switching to a timed exercise shows its own seconds and never pools repetitions',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]'),g=intelligenceSideStudy(getState(),Date.now()).groups.find(x=>x.id==='side-plank');
      return g.kind==='time' && g.pairs.length===1 && g.leftHigher===1 && /left: 30 s; right: 25 s/.test(d.textContent);
    }));
    await page.keyboard.press('Escape');
    check('Escape immediately after side-view refresh closes the dialog and returns focus to its trigger',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.dataset.act==='openIntelSides'));

    // The existing editor only knows the combined value; changing it must not
    // silently bless or discard the old side entries.
    value=await page.evaluate(()=>{
      go('progress');document.querySelector('[data-remember="progress-log"]').open=true;
      const s=getState(),si=s.sessions.findIndex(x=>x.id===window.__sideRecordId),ei=s.sessions[si].exercises.findIndex(x=>x.id==='lunge');
      return {si,ei,id:window.__sideRecordId};
    });
    await click(page,`[data-act="openSessionEditor"][data-a1="${value.id}"][data-a2="${value.ei}"][data-a3="${value.si}"]`);
    check('the history editor warns that a combined-value correction affects side comparisons',await page.evaluate(()=>
      document.querySelector('#sheetHost [role="dialog"]').textContent.includes(t('intel.sideEditWarning'))));
    await input(page,'#ed_0_w','21');await click(page,'[data-act="saveEditedSet"][data-a1="0"]');
    check('correcting only shared load preserves split provenance',await page.evaluate(()=>{
      const row=getState().sessions.find(x=>x.id===window.__sideRecordId).exercises.find(x=>x.id==='lunge').sets[0];
      return row.w===21 && row.sideCapture==='split-entered-v52' && row.rL===8 && row.rR===10;
    }));
    await input(page,'#ed_0_r','9');await click(page,'[data-act="saveEditedSet"][data-a1="0"]');
    check('correcting the combined reps preserves raw side fields but marks them unusable, including in exports',await page.evaluate(()=>{
      const s=getState(),row=s.sessions.find(x=>x.id===window.__sideRecordId).exercises.find(x=>x.id==='lunge').sets[0];
      const exported=JSON.parse(exportJSON()).sessions.find(x=>x.id===window.__sideRecordId).exercises.find(x=>x.id==='lunge').sets[0];
      const g=intelligenceSideStudy(s,Date.now()).groups.find(x=>x.id==='lunge');
      return row.r===9 && row.rL===8 && row.rR===10 && row.sideCapture==='edited-summary' && exported.rL===8 &&
        exported.sideCapture==='edited-summary' && g.pairs.length===1 && g.ambiguous===3 && !/L 8/.test(formatSet(row,EX_BY_ID.lunge,s.profile));
    }));
    await input(page,'#ed_0_r','8');await click(page,'[data-act="saveEditedSet"][data-a1="0"]');
    check('reverting a combined edit does not silently restore side provenance',await page.evaluate(()=>{
      const s=getState(),row=s.sessions.find(x=>x.id===window.__sideRecordId).exercises.find(x=>x.id==='lunge').sets[0];
      return row.r===8 && row.rL===8 && row.rR===10 && row.sideCapture==='edited-summary' &&
        intelligenceSideStudy(s,Date.now()).groups.find(x=>x.id==='lunge').pairs.length===1;
    }));
    await click(page,'[data-act="closeSessionEditor"]');

    // An imported saved set can carry the live-only split toggle. A shared
    // history correction must not keep validating stale hidden side values.
    value=await page.evaluate(()=>{
      const s=getState(),date=Date.now()-4*86400000;
      s.sessions.push({id:'imported-live-split',date,startedAt:date-60000,loadUnit:'kg',exercises:[
        {id:'bulgarian-split',sets:[{w:20,r:8,rL:8,rR:10,lrSplit:true,sideCapture:'split-entered-v52'}]}]});
      saveState();go('progress');document.querySelector('[data-remember="progress-log"]').open=true;
      return {index:s.sessions.findIndex(x=>x.id==='imported-live-split')};
    });
    await click(page,`[data-act="openSessionEditor"][data-a1="imported-live-split"][data-a2="0"][data-a3="${value.index}"]`);
    await input(page,'#ed_0_r','9');await click(page,'[data-act="saveEditedSet"][data-a1="0"]');
    check('editing an imported live-split flag saves the shared correction, preserves raw sides and restores completeness',await page.evaluate(()=>{
      const s=getState(),row=s.sessions.find(x=>x.id==='imported-live-split').exercises[0].sets[0];
      const out=JSON.parse(exportJSON()).sessions.find(x=>x.id==='imported-live-split').exercises[0].sets[0];
      return row.r===9 && row.rL===8 && row.rR===10 && row.lrSplit===false && row.sideCapture==='edited-summary' &&
        isSetComplete(row,EX_BY_ID['bulgarian-split']) && out.lrSplit===false && out.rL===8 &&
        trainingModel(s,Date.now()).exercises['bulgarian-split'][0].sets.length===1;
    }));
    await click(page,'[data-act="closeSessionEditor"]');

    for(const theme of ['dark','paper']) for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('progress');
        document.querySelector('[data-remember="progress-intelligence"]').open=true;},{theme,lang});
      await click(page,'[data-act="openIntelSides"]');await input(page,'#intel_side_ex','lunge');
      await click(page,'[data-act="refreshIntelSides"]');
      await click(page,'#sheetHost [data-intel-sides="pairs"] > summary');
      await click(page,'#sheetHost [data-intel-sides="unverified"] > summary');
      value=await page.evaluate(()=>{
        const d=document.querySelector('#sheetHost [role="dialog"]'),sel=d.querySelector('#intel_side_ex');
        return {text:d.textContent,title:t('intel.sideStudy'),note:t('intel.sideLimit'),legacy:t('intel.sideLegacyNote'),
          labelled:!!sel.labels && sel.labels.length>0,exercise:sel.value,doc:document.documentElement.scrollWidth,view:innerWidth,
          dialog:d.scrollWidth,client:d.clientWidth,dir:document.documentElement.dir,theme:document.documentElement.dataset.theme||'dark',
          open:[...d.querySelectorAll('details')].every(x=>x.open)};
      });
      check(`side observations, caveats and details fit at 320px in ${theme}/${lang}`,
        value.text.includes(value.title) && value.text.includes(value.note) && value.text.includes(value.legacy) && value.labelled &&
        value.exercise==='lunge' && value.doc<=value.view+1 && value.dialog<=value.client+1 && value.open && value.theme===theme &&
        (lang!=='ar' || value.dir==='rtl'),JSON.stringify(value));
      if(lang==='en' || lang==='ar'){
        await page.evaluate(axe.source);
        const violations=await page.evaluate(async()=>{const r=await axe.run('#sheetHost',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});
          return r.violations.map(v=>v.id+': '+v.nodes.map(n=>n.target.join(' ')).join(', '));});
        check(`side dialog has no automated WCAG A/AA violations in ${theme}/${lang}`,violations.length===0,violations.join('; '));
      }
      if(theme==='dark' && lang==='en'){
        for(let k=0;k<8;k++) await page.keyboard.press('Tab');
        check('keyboard focus remains inside the open side-observations dialog',await page.evaluate(()=>
          document.querySelector('#sheetHost [role="dialog"]').contains(document.activeElement)));
      }
      await close(page);
    }
    await page.evaluate(()=>{setLang('en');setDisplay('theme','dark');});
    if(/^https?:\/\//.test(url)){
      await page.waitForFunction(async()=>{
        if(!('serviceWorker' in navigator))return false;await navigator.serviceWorker.ready;
        const c=await caches.open('ancestor-'+APP_BUILD);
        return !!(await c.match('./index.html')) && !!(await c.match('./js/engine/intelligence.js')) && !!(await c.match('./js/ui/intelligence.js'));
      },{timeout:45000});
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot') && !!navigator.serviceWorker.controller);
    }
    await page.setOfflineMode(true);await page.reload({waitUntil:'load',timeout:45000});
    await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await fold(page);await click(page,'[data-act="openIntelSides"]');await input(page,'#intel_side_ex','lunge');
    await click(page,'[data-act="refreshIntelSides"]');
    value=await page.evaluate(()=>{
      const s=getState(),d=document.querySelector('#sheetHost [role="dialog"]'),g=intelligenceSideStudy(s,Date.now()).groups.find(x=>x.id==='lunge');
      return {g,text:d.textContent,note:t('intel.sideLimit'),legacy:t('intel.sideLegacy',{n:2})};
    });
    check('the side view reloads offline with entered, excluded and unverified records intact',
      value.g.pairs.length===1 && value.g.ambiguous===3 && value.g.unverified.length===2 && value.text.includes(value.note) && value.text.includes(value.legacy),JSON.stringify(value));
    await close(page);await page.setOfflineMode(false);
    check('the side journeys raised no uncaught browser errors',errors.length===0,errors.join('; '));
    await ctx.close();
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log(`\n${passed} passed, ${failed} failed`);if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
