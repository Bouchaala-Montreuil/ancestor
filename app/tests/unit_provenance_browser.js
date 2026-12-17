/* Browser journeys for explicit historical-unit review, persistence and
   failure/race protection. The records are synthetic, not proof of provenance. */
const path=require('path'),{pathToFileURL}=require('url'),puppeteer=require('puppeteer'),axe=require('axe-core');
const startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;
let passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
const near=(a,b,e=1e-8)=>Number.isFinite(+a) && Math.abs(+a-b)<e;
async function click(page,selector){
  const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(n=>n.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await el.click();
}
async function input(page,selector,value){
  await page.waitForSelector(selector,{visible:true});
  await page.$eval(selector,(n,v)=>{n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}));},value);
}
async function profileUnits(page){
  await page.evaluate(()=>go('profile'));
  if(!await page.$eval('[data-remember="profile-programme"]',e=>e.open))
    await click(page,'[data-remember="profile-programme"] > summary');
}
const unitButton=u=>`[data-act="setP"][data-a1="unit"][data-a2="${u}"]`;
const choice=u=>`[data-act="resolveHistoryUnit"][data-a1="${u}"]`;
async function openEditor(page){
  await page.evaluate(()=>go('progress'));
  if(!await page.$eval('[data-remember="progress-log"]',e=>e.open)) await click(page,'[data-remember="progress-log"] > summary');
  await click(page,'[data-act="openSessionEditor"][data-a1="latest"][data-a2="0"][data-a3="1"]');
  await page.waitForSelector('[data-history-unit-review]',{visible:true});
}
(async function(){
  const server=target?null:await startServer();
  const url=target?(/^https?:\/\//.test(target)?target:pathToFileURL(path.resolve(target)).href):`http://127.0.0.1:${server.address().port}/`;
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  async function fresh(){
    const ctx=await browser.createBrowserContext(),page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport({width:390,height:844});await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{
      chooseLang('en');finishOnboarding();const s=getState(),now=Date.now(),D=86400000,H=3600000;
      Object.assign(s.profile,{unit:'kg',bodyweight:75,experience:'i'});
      s.sessions=[{id:'older',date:now-8*D,startedAt:now-8*D-H,loadUnit:'kg',planId:'A',name:'Upper',
        exercises:[{id:'bb-bench',plan:{sets:1,reps:[6,10],rir:2},sets:[{w:50,r:8,rir:2,committed:true}]}]},
        {id:'latest',date:now-2*D,startedAt:now-2*D-H,loadUnit:'lb',planId:'A',name:'Upper',
        decisionSnapshot:{version:1,at:now-2*D-H,planId:'A',loadUnit:'kg',exercises:[{id:'bb-bench',load:55}]},
        exercises:[{id:'bb-bench',plan:{sets:1,reps:[6,10],rir:2},sets:[{w:200,r:8,rir:2,committed:true}]},
          {id:'assisted-pullup',sets:[{a:40,r:8,committed:true}]},{id:'pushup',sets:[{w:0,r:12,committed:true}]}]}];
      s.bodyweights=[{id:'bw',date:now-3*D,w:180,unit:'lb'}];
      s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};saveState();
    });
    /* Exercise the persisted/migrated shape rather than only hand-built rows. */
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    return {ctx,page};
  }
  async function second(ctx){
    const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport({width:390,height:844});await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));return page;
  }
  try{
    {
      const {ctx,page}=await fresh();
      let r=await page.evaluate(()=>{
        go('session');const s=getState(),r=recommend(s,'bb-bench',Date.now(),s.plan.sessions[0].exercises[0]);
        return {r,body:document.body.textContent,hold:t('intel.unitProgressHold'),no:t('intel.unitNoSuggestion'),
          first:t('train.firsttime'),push:recommend(s,'pushup',Date.now(),{sets:1,reps:[8,12],rir:2})};
      });
      check('the real plan shows an uncertain-unit hold instead of the previous workout or a first-time message',
        r.r.unitUnclear && r.body.includes(r.hold) && r.body.includes(r.no) && !r.body.includes('200 kg') && !r.r.reasons.some(x=>x.text===r.first));
      check('unloaded work in the same uncertain workout remains available',!r.push.unitUnclear && r.push.prev.reps===12);
      await page.evaluate(()=>go('progress'));
      r=await page.evaluate(()=>({html:document.body.textContent,withheld:t('intel.unitVolumeWithheld'),
        raw:t('intel.unitHistoryWithheld'),chart:t('intel.unitChartWithheld',{n:1})}));
      check('the actual progress screen withholds ambiguous load-volume and labels the history',
        r.html.includes(r.withheld) && r.html.includes(r.raw) && r.html.includes(r.chart) && !r.html.includes('200 kg'));
      await openEditor(page);
      r=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');return {text:d.textContent,
        save:d.querySelector('[data-act="saveEditedSet"]').disabled,buttons:d.querySelectorAll('[data-act="resolveHistoryUnit"]').length,
        a:document.querySelector('#ed_0_w')?.value,b:document.querySelector('#ed_0_r')?.value};});
      check('the editor displays all workout values without guessing a unit and disables weight saving',
        r.text.includes('200') && r.text.includes('40') && r.text.includes('lb') && r.save && r.buttons===2 && r.a==='200' && r.b==='8');
      await page.evaluate(axe.source);
      const audit=await page.evaluate(async()=>{const a=await axe.run('#sheetHost [role="dialog"]',{resultTypes:['violations','incomplete']});
        return {violations:a.violations.map(v=>v.id),incomplete:a.incomplete.map(v=>v.id)};});
      check('the unit-review dialog has no automated axe violations; incomplete checks still need human review',
        audit.violations.length===0,JSON.stringify(audit));
      const before=await page.evaluate(()=>JSON.stringify(getState().sessions[1]));
      await click(page,choice('lb'));
      r=await page.evaluate(()=>({focus:document.activeElement?.hasAttribute('data-unit-confirm'),
        text:document.querySelector('[data-unit-confirm]')?.textContent,expected:t('intel.unitConfirmDialog',{from:'lb',to:'kg'})}));
      check('the second confirmation step is visible, keyboard-focused and explains the conversion',r.focus && r.text===r.expected);
      await click(page,'[data-act="cancelHistoryUnit"]');
      check('cancelling the explicit confirmation leaves the entire workout unchanged',
        await page.evaluate(old=>JSON.stringify(getState().sessions[1])===old,before));
      await input(page,'#ed_0_w','201');await click(page,choice('lb'));
      r=await page.evaluate(()=>({toast:document.querySelector('#toast').textContent,expected:t('intel.unitEditorUnsaved'),
        disk:JSON.parse(localStorage.getItem(STORE_KEY)).sessions[1].exercises[0].sets[0].w}));
      check('unsaved editor inputs block confirmation without changing the stored numbers',r.toast===r.expected && r.disk===200);
      await click(page,'[data-act="closeSessionEditor"]');await openEditor(page);
      const translated=await page.evaluate(()=>{
        const out=[];for(const lang of ['en','fr','es','de','it','nl','ar']){
          setLang(lang);renderSessionEditor();const d=document.querySelector('#sheetHost [role="dialog"]');
          out.push(d.textContent.includes(t('intel.unitEditorHelp')) &&
            d.textContent.includes(t('intel.unitConfirmChoice',{unit:'kg'})) && !d.textContent.includes('intel.unit'));
        }setLang('en');renderSessionEditor();return out;
      });
      check('the actual review dialog is translated with substitutions in all seven languages',translated.every(Boolean),JSON.stringify(translated));
      await click(page,choice('lb'));await click(page,'[data-act="confirmHistoryUnit"]');
      r=await page.evaluate(()=>({s:getState(),disk:JSON.parse(localStorage.getItem(STORE_KEY)),
        rec:recommend(getState(),'bb-bench',Date.now(),getState().plan.sessions[0].exercises[0]),
        warning:!!document.querySelector('[data-history-unit-review]')}));
      check('confirming current lb values converts every weight and assistance value exactly once to kg',
        near(r.s.sessions[1].exercises[0].sets[0].w,200*0.45359237) &&
        near(r.s.sessions[1].exercises[1].sets[0].a,40*0.45359237) && r.s.sessions[1].loadUnit==='kg' &&
        !r.s.sessions[1].unitUncertain && near(r.disk.sessions[1].exercises[0].sets[0].w,200*0.45359237));
      check('confirmation leaves the original prospective snapshot untouched and restores eligible progression',
        JSON.stringify(r.s.sessions[1].decisionSnapshot)===JSON.stringify(JSON.parse(before).decisionSnapshot) &&
        !r.rec.unitUnclear && near(r.rec.prev.load,200*0.45359237) && !r.warning);
      await click(page,'[data-act="closeSessionEditor"]');
      if(/^https?:/.test(url)) await page.evaluate(async()=>{if(navigator.serviceWorker) await navigator.serviceWorker.ready;});
      await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
      r=await page.evaluate(()=>({s:getState(),r:recommend(getState(),'bb-bench',Date.now(),getState().plan.sessions[0].exercises[0])}));
      check('the confirmed result and unchanged snapshot survive an offline reload',
        r.s.sessions[1].loadUnit==='kg' && near(r.s.sessions[1].exercises[0].sets[0].w,200*0.45359237) &&
        JSON.stringify(r.s.sessions[1].decisionSnapshot)===JSON.stringify(JSON.parse(before).decisionSnapshot) && !r.r.unitUnclear);
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await page.evaluate(()=>go('session'));
      await click(page,'[data-act="startSession"][data-a1="A"]');
      const r=await page.evaluate(()=>({a:ACTIVE,disk:JSON.parse(localStorage.getItem(DRAFT_KEY)),
        no:t('intel.unitNoSuggestion')}));
      check('starting a workout with ambiguous latest history leaves the load input blank rather than copying an older weight',
        r.a.exercises[0].sets[0].w==='' && r.disk.exercises[0].sets[0].w==='');
      check('the protected prospective snapshot records the unit hold and no numeric load',
        r.a.decisionSnapshot.exercises[0].unitUnclear===true && r.a.decisionSnapshot.exercises[0].load===null &&
        r.disk.decisionSnapshot.exercises[0].unitUnclear===true);
      await input(page,'#sf_0_0_load','60');await input(page,'#sf_0_0_reps','8');
      await click(page,'#logbtn_0_0');await page.evaluate(()=>stopRest());
      await click(page,'[data-act="finishSession"]');await page.waitForSelector('#doneOverlay',{visible:true});
      await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');
      const finished=await page.evaluate(()=>{const s=getState(),x=s.sessions.find(v=>v.id!=='older' && v.id!=='latest');
        return {idx:s.sessions.indexOf(x),snapshot:x?.decisionSnapshot,actual:x?.exercises?.[0]?.sets?.[0],unit:x?.loadUnit};});
      check('logging a real workout retains the original no-load suggestion alongside the entered kg result',
        finished.snapshot?.exercises[0]?.unitUnclear===true && finished.snapshot.exercises[0].load===null &&
        finished.actual?.w===60 && finished.actual.r===8 && finished.unit==='kg');
      await page.evaluate(()=>{document.querySelector('[data-remember="progress-log"]').open=true;});
      const review=`[data-remember="progress-log"] [data-act="openIntelWorkoutOutcome"][data-a1="${finished.idx}"]`;
      await click(page,review);
      let outcome=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]');
        return {text:d.textContent,held:t('intel.unitNoSuggestion'),method:t('intel.outcomeMethod'),limit:t('intel.outcomeLimit')};});
      check('the recorded outcome compares the frozen unit hold with the actual entered set without inventing a target',
        outcome.text.includes(outcome.held) && outcome.text.includes('60 kg') && outcome.text.includes(outcome.method) &&
        outcome.text.includes(outcome.limit) && !outcome.text.includes('200 kg'));
      await click(page,'#sheetHost [data-act="closeSheet"]');
      if(/^https?:/.test(url)) await page.evaluate(async()=>{if(navigator.serviceWorker) await navigator.serviceWorker.ready;});
      await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
      await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-log"]').open=true;});
      await click(page,review);
      outcome=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
        held:t('intel.unitNoSuggestion')}));
      check('the held suggestion and recorded result remain reviewable offline',
        outcome.text.includes(outcome.held) && outcome.text.includes('60 kg'));
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await openEditor(page);
      const before=await page.evaluate(()=>({memory:JSON.stringify(getState().sessions[1]),raw:localStorage.getItem(STORE_KEY)}));
      await page.evaluate(()=>{window.__unitSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===STORE_KEY) throw new Error('quota');return window.__unitSet.call(this,k,v);};});
      await click(page,choice('lb'));await click(page,'[data-act="confirmHistoryUnit"]');
      const r=await page.evaluate(()=>({memory:JSON.stringify(getState().sessions[1]),raw:localStorage.getItem(STORE_KEY),failed:STORAGE_FAILED,
        toast:document.querySelector('#toast').textContent,expected:t('intel.writeFailed')}));
      check('a failed confirmation write rolls the in-memory conversion back and preserves disk bytes',
        r.memory===before.memory && r.raw===before.raw && r.failed && r.toast===r.expected);
      await page.evaluate(()=>{Storage.prototype.setItem=window.__unitSet;});await ctx.close();
    }
    {
      const {ctx,page:a}=await fresh(),b=await second(ctx);await openEditor(a);
      const before=await a.evaluate(()=>JSON.stringify(getState().sessions[1]));
      await click(a,choice('lb'));
      const competing=await b.evaluate(()=>{getState().profile.name='Changed in other tab';const ok=saveState();
        return {ok,disk:JSON.parse(localStorage.getItem(STORE_KEY)).profile.name};});
      await a.waitForFunction(()=>STORE_CONFLICT);
      await click(a,'[data-act="confirmHistoryUnit"]');
      const r=await a.evaluate(()=>({memory:JSON.stringify(getState().sessions[1]),disk:JSON.parse(localStorage.getItem(STORE_KEY)),
        toast:document.querySelector('#toast').textContent,expected:t('intel.unitEditorStale')}));
      check('a competing write while the in-page confirmation is open is preserved instead of overwritten',
        competing.ok && competing.disk==='Changed in other tab' && r.memory===before &&
        r.disk.profile.name==='Changed in other tab' && r.disk.sessions[1].exercises[0].sets[0].w===200 && r.toast===r.expected,
        JSON.stringify({competing,memorySame:r.memory===before,name:r.disk.profile.name,weight:r.disk.sessions[1].exercises[0].sets[0].w,toast:r.toast,expected:r.expected}));
      await ctx.close();
    }
    {
      const {ctx,page:a}=await fresh(),b=await second(ctx);await openEditor(a);
      await b.evaluate(()=>{go('session');startSession('A');});
      await a.waitForFunction(()=>DRAFT_CONFLICT);
      const draft=await a.evaluate(()=>localStorage.getItem(DRAFT_KEY));await click(a,choice('lb'));
      const r=await a.evaluate(()=>({disk:localStorage.getItem(DRAFT_KEY),main:JSON.parse(localStorage.getItem(STORE_KEY)),
        toast:document.querySelector('#toast').textContent,expected:t('intel.unitEditorStale')}));
      check('a separately opened workout draft blocks historical confirmation and remains byte-identical',
        !!draft && r.disk===draft && r.main.sessions[1].exercises[0].sets[0].w===200 && r.toast===r.expected);
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await page.evaluate(()=>{go('progress');openSheet('bw');});
      let r=await page.evaluate(()=>({text:document.querySelector('#sheetHost [role="dialog"]').textContent,
        buttons:document.querySelectorAll('[data-act="resolveBodyweightUnit"]').length}));
      check('a conflicting weigh-in remains visible with its own recorded marker and a per-entry review',
        r.text.includes('180 lb') && r.buttons===2);
      const beforeProfile=await page.evaluate(()=>getState().profile.bodyweight);
      await input(page,'#bw_v','77');await click(page,'[data-act="resolveBodyweightUnit"][data-a1="0"][data-a2="lb"]');
      r=await page.evaluate(()=>({v:document.querySelector('#bw_v').value,toast:document.querySelector('#toast').textContent,
        expected:t('intel.weightUnsaved'),w:getState().bodyweights[0].w}));
      check('a pending weigh-in blocks unit review without discarding the form input',r.v==='77' && r.w===180 && r.toast===r.expected);
      await input(page,'#bw_v',String(beforeProfile));
      await click(page,'[data-act="resolveBodyweightUnit"][data-a1="0"][data-a2="lb"]');
      r=await page.evaluate(()=>({focus:document.activeElement?.hasAttribute('data-unit-confirm'),
        text:document.querySelector('[data-unit-confirm]')?.textContent,expected:t('intel.weightConfirmDialog',{value:180,from:'lb',to:'kg'})}));
      check('weigh-in review presents a separate focused confirmation step',r.focus && r.text===r.expected);
      await click(page,'[data-act="confirmBodyweightUnit"]');
      r=await page.evaluate(()=>({s:getState(),disk:JSON.parse(localStorage.getItem(STORE_KEY))}));
      check('confirming one weigh-in converts only that entry and does not overwrite the separately entered profile weight',
        near(r.s.bodyweights[0].w,180*0.45359237) && r.s.bodyweights[0].unit==='kg' &&
        near(r.disk.bodyweights[0].w,180*0.45359237) && r.s.profile.bodyweight===beforeProfile);
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();
      await page.evaluate(()=>{getState().sessions[0].id='latest';saveState();});
      await openEditor(page);await click(page,choice('lb'));await click(page,'[data-act="confirmHistoryUnit"]');
      const r=await page.evaluate(()=>getState().sessions);
      check('indexed review resolves only the chosen workout when imported IDs are duplicated',
        r[0].id==='latest' && r[1].id==='latest' && r[0].exercises[0].sets[0].w===50 &&
        r[0].loadUnit==='kg' && near(r[1].exercises[0].sets[0].w,200*0.45359237) && r[1].loadUnit==='kg');
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await profileUnits(page);
      const snap=await page.evaluate(()=>JSON.stringify(getState().sessions[1].decisionSnapshot));
      await click(page,unitButton('lb'));
      let r=await page.evaluate(()=>({s:getState(),toast:document.querySelector('#toast').textContent,
        expected:t('intel.unitSwitchSummary',{n:1,m:1})}));
      check('a real unit switch quarantines both conflicts, converts the matching source and explains the result',
        r.s.profile.unit==='lb' && r.s.sessions[1].unitUncertain && r.s.sessions[1].exercises[0].sets[0].w===200 &&
        r.s.bodyweights[0].unitUncertain && r.s.bodyweights[0].w===180 &&
        r.s.sessions[0].loadUnit==='lb' && near(r.s.sessions[0].exercises[0].sets[0].w,50/0.45359237) && r.toast===r.expected);
      await click(page,unitButton('kg'));await click(page,unitButton('lb'));
      await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
      r=await page.evaluate(()=>({s:getState(),r:recommend(getState(),'bb-bench',Date.now(),getState().plan.sessions[0].exercises[0])}));
      check('repeated switches and reload cannot erase either quarantine or rewrite the decision snapshot',
        r.s.sessions[1].unitUncertain && r.s.bodyweights[0].unitUncertain && r.r.unitUnclear &&
        r.s.sessions[1].exercises[0].sets[0].w===200 && r.s.bodyweights[0].w===180 &&
        JSON.stringify(r.s.sessions[1].decisionSnapshot)===snap);
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await page.evaluate(()=>{go('progress');openSheet('bw');});
      await click(page,'[data-act="resolveBodyweightUnit"][data-a1="0"][data-a2="lb"]');
      await input(page,'#bw_v','78');await click(page,'[data-act="confirmBodyweightUnit"]');
      let r=await page.evaluate(()=>({value:document.querySelector('#bw_v').value,w:getState().bodyweights[0].w,
        toast:document.querySelector('#toast').textContent,expected:t('intel.weightUnsaved')}));
      check('a weigh-in edited after the first confirmation step blocks the final save',
        r.value==='78' && r.w===180 && r.toast===r.expected);
      await click(page,'[data-act="cancelBodyweightUnit"]');
      check('cancelling that review retains the newly entered weigh-in form value',
        await page.$eval('#bw_v',el=>el.value)==='78');
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();await page.evaluate(()=>{go('progress');openSheet('bw');});
      const old=await page.evaluate(()=>({row:JSON.stringify(getState().bodyweights[0]),raw:localStorage.getItem(STORE_KEY)}));
      await click(page,'[data-act="resolveBodyweightUnit"][data-a1="0"][data-a2="lb"]');
      await page.evaluate(()=>{window.__bwSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){
        if(k===STORE_KEY) throw new Error('quota');return window.__bwSet.call(this,k,v);};});
      await click(page,'[data-act="confirmBodyweightUnit"]');
      const r=await page.evaluate(()=>({row:JSON.stringify(getState().bodyweights[0]),raw:localStorage.getItem(STORE_KEY),
        failed:STORAGE_FAILED,toast:document.querySelector('#toast').textContent,expected:t('intel.writeFailed')}));
      check('a failed weigh-in confirmation rolls back the row and does not alter disk',
        r.row===old.row && r.raw===old.raw && r.failed && r.toast===r.expected);
      await page.evaluate(()=>{Storage.prototype.setItem=window.__bwSet;});await ctx.close();
    }
    {
      const {ctx,page:a}=await fresh(),b=await second(ctx);await a.evaluate(()=>{go('progress');openSheet('bw');});
      await click(a,'[data-act="resolveBodyweightUnit"][data-a1="0"][data-a2="lb"]');
      const saved=await b.evaluate(()=>{getState().profile.name='Other tab';return saveState();});
      await a.waitForFunction(()=>STORE_CONFLICT);await click(a,'[data-act="confirmBodyweightUnit"]');
      const r=await a.evaluate(()=>({disk:JSON.parse(localStorage.getItem(STORE_KEY)),
        toast:document.querySelector('#toast').textContent,expected:t('intel.unitEditorStale')}));
      check('an intervening cross-tab write also blocks a pending weigh-in confirmation',
        saved && r.disk.profile.name==='Other tab' && r.disk.bodyweights[0].w===180 && r.toast===r.expected);
      await ctx.close();
    }
    {
      const {ctx,page}=await fresh();
      await page.evaluate(()=>{const s=getState();s.sessions[1].exercises[0].sets.push({w:'bad',r:5,committed:true});saveState();
        openSessionEditor('latest',0,1);});
      const r=await page.evaluate(()=>({text:document.querySelector('[data-history-unit-review]').textContent,
        disabled:[...document.querySelectorAll('[data-act="resolveHistoryUnit"]')].every(x=>x.disabled),
        message:t('intel.unitInvalidValues')}));
      check('malformed stored values are displayed and cannot be stamped as converted',
        r.disabled && r.text.includes('bad') && r.text.includes(r.message));
      await ctx.close();
    }
    check('no uncaught browser exceptions during unit-provenance journeys',errors.length===0,errors.join('; '));
  }catch(e){failed++;console.error('  ERROR  '+(e.stack||e));}
  finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log(`\nUnit-provenance browser: ${passed} passed, ${failed} failed`);if(failed)process.exitCode=1;
})();
