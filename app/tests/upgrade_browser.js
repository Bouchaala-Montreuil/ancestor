/* Real Chromium upgrade from an older PWA on the same origin, including its
   workout draft and an offline reload. ANCESTOR_OLD_ROOT can supply a real
   v47–v61 app; v48–v61 seed optional intelligence for preservation.
   All data is disposable. Run after sourcing tools/chromium.sh. */
const fs=require('fs'),os=require('os'),path=require('path'),http=require('http');
const {execFileSync,spawnSync}=require('child_process');
const puppeteer=require('puppeteer');
const ROOT=path.resolve(__dirname,'..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'ancestor-upgrade-'));
const buildMatch=/const APP_BUILD = '(v\d+)'/.exec(fs.readFileSync(path.join(ROOT,'js/core/store.js'),'utf8'));
if(!buildMatch) throw new Error('Current application build is missing');
const newBuild=buildMatch[1], newCache='ancestor-'+newBuild;
let oldRoot=process.env.ANCESTOR_OLD_ROOT;
if(!oldRoot){
  try{
    const archive=execFileSync('git',['archive','76dc378','app'],{cwd:path.join(ROOT,'..'),maxBuffer:32*1024*1024});
    const unpack=spawnSync('tar',['-x','-C',temp],{input:archive});
    if(unpack.status!==0) throw new Error(String(unpack.stderr));
    oldRoot=path.join(temp,'app');
  }catch(e){
    fs.rmSync(temp,{recursive:true,force:true});
    console.error('Cannot obtain the v46 fixture; set ANCESTOR_OLD_ROOT to its app directory. '+e.message);
    process.exit(1);
  }
}
oldRoot=path.resolve(oldRoot);
if(!fs.existsSync(path.join(oldRoot,'index.html')) || !fs.existsSync(path.join(oldRoot,'js/core/store.js'))){
  fs.rmSync(temp,{recursive:true,force:true});
  throw new Error('Old app fixture is missing index.html or js/core/store.js: '+oldRoot);
}
let root=oldRoot,passed=0,failed=0;
function check(name,ok,detail){
  if(ok){passed++;console.log('  PASS  '+name);}
  else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}
}
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg',
  '.svg':'image/svg+xml','.glb':'model/gltf-binary'};
const server=http.createServer((req,res)=>{
  let uri;
  try{uri=decodeURIComponent((req.url||'/').split('?')[0]);}catch(e){res.writeHead(400);res.end();return;}
  const file=path.resolve(root,uri==='/'?'index.html':'.'+uri);
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||fs.statSync(file).isDirectory()){
    res.writeHead(404);res.end();return;
  }
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});
  fs.createReadStream(file).pipe(res);
});
async function click(page,selector){
  const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  await el.click();
}
async function input(page,selector,value){
  await page.waitForSelector(selector,{visible:true});
  await page.$eval(selector,(e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));},value);
}
async function mirror(page){
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const r=indexedDB.open(IDB_NAME);r.onerror=()=>reject(r.error);r.onsuccess=()=>{
      const db=r.result,g=db.transaction(IDB_STORE,'readonly').objectStore(IDB_STORE).get(STORE_KEY);
      g.onerror=()=>{db.close();reject(g.error);};g.onsuccess=()=>{const value=g.result;db.close();resolve(value??null);};
    };
  }));
}
async function waitMirror(page){
  await page.waitForFunction(async()=>{
    const raw=localStorage.getItem(STORE_KEY);if(!raw)return false;
    return new Promise(resolve=>{const r=indexedDB.open(IDB_NAME);r.onerror=()=>resolve(false);r.onsuccess=()=>{
      const db=r.result;if(!db.objectStoreNames.contains(IDB_STORE)){db.close();resolve(false);return;}
      const g=db.transaction(IDB_STORE,'readonly').objectStore(IDB_STORE).get(STORE_KEY);
      g.onerror=()=>{db.close();resolve(false);};g.onsuccess=()=>{const ok=g.result===raw;db.close();resolve(ok);};
    };});
  },{timeout:10000});
}
(async function(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/';
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const ctx=await browser.createBrowserContext(),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  try{
    await page.setViewport({width:390,height:844});
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>{
      chooseLang('en');finishOnboarding();const s=getState();
      Object.assign(s.profile,{unit:'lb',sleepHours:6});
      const now=Date.now();
      s.sessions=[{id:'upgrade-history',date:now-30*86400000,exercises:[{id:'bb-bench',sets:[{w:100,r:8}]}]}];
      if(['v48','v49','v50','v51','v52','v53','v54','v55','v56','v57','v58','v59','v60','v61'].includes(APP_BUILD)){
        s.sessions.push({id:'upgrade-intelligence',date:now-2*86400000,loadUnit:'lb',
          exercises:[{id:'bb-bench',sets:[{w:110,r:8}]}]});
        s.intelligence.context={age:35,ageAt:now-1000,updatedAt:now-1000};
        s.intelligence.nutrition=[{id:'upgrade-nutrition',day:dateKey(now),date:startOfDay(now),protein:100}];
        s.intelligence.measurements=[{id:'upgrade-measurement',date:startOfDay(now),site:'arm',side:'left',cm:32}];
        s.intelligence.soreness=[{id:'upgrade-soreness',date:now-1000,muscle:'chest',level:1}];
        s.intelligence.forecasts=[{id:'upgrade-forecast',madeAt:now-3600000,forAt:now+3600000,
          status:'unknown',exerciseIds:['bb-bench'],reasonKeys:[],limitations:[]}];
      }
      if(APP_BUILD==='v51'){
        /* Produce both rows with the real old normaliser. It persisted side
           fields even when the split toggle was off. */
        const ex=EX_BY_ID.lunge, split={w:'20',r:'8',rL:'8',rR:'10',lrSplit:true};
        const on=normaliseLoggedSet(split,ex), off=normaliseLoggedSet(Object.assign({},split,{lrSplit:false}),ex);
        s.sessions.push({id:'upgrade-side-legacy',date:now-3*86400000,startedAt:now-3*86400000-60000,
          loadUnit:'lb',exercises:[{id:'lunge',sets:[on,off]}]});
      }
      if(APP_BUILD==='v52'||APP_BUILD==='v53'||APP_BUILD==='v54'||APP_BUILD==='v55'||APP_BUILD==='v56'||APP_BUILD==='v57'||APP_BUILD==='v58'||APP_BUILD==='v59'||APP_BUILD==='v60'||APP_BUILD==='v61'){
        /* Use the old version's real normaliser, not fabricated provenance metadata. */
        const split={w:'20',r:'8',rL:'8',rR:'10',lrSplit:true,rEnteredL:true,rEnteredR:true};
        const saved=normaliseLoggedSet(split,EX_BY_ID.lunge);
        s.sessions.push({id:'upgrade-side-v52',date:now-3*86400000,startedAt:now-3*86400000-60000,
          loadUnit:'lb',exercises:[{id:'lunge',sets:[saved]}]});
      }
      if(APP_BUILD==='v53'||APP_BUILD==='v54'||APP_BUILD==='v55'||APP_BUILD==='v56'||APP_BUILD==='v57'||APP_BUILD==='v58'||APP_BUILD==='v59'||APP_BUILD==='v60'||APP_BUILD==='v61'){
        s.sessions.find(x=>x.id==='upgrade-intelligence').startedAt=now-2*86400000-3600000;
        s.intelligence.responseProfileEnabled=true;
        s.sleep=[{id:'upgrade-sleep',start:toLocalInput(now-12*3600000),end:toLocalInput(now-4*3600000)}];
        s.feelings=[{id:'upgrade-feel',date:now-3600000,fatigue:2,fatigueChosen:true}];
      }
      s.plan={mode:'std',split:1,restSec:120,builtAt:Date.now(),sessions:[
        {id:'A',name:'Upper',focus:['chest'],exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]}]};
      if(APP_BUILD==='v54'||APP_BUILD==='v55'||APP_BUILD==='v56'||APP_BUILD==='v57'||APP_BUILD==='v58'||APP_BUILD==='v59'||APP_BUILD==='v60'||APP_BUILD==='v61'){
        /* The real v54 leaves this unmarked; v55 stamps its unit. */
        addBodyweight(170,now-1000);
        /* The review is made by the real old engine from three same-rep
           decline observations and its explicit fatigue report. */
        const latest=s.sessions.find(x=>x.id==='upgrade-intelligence');
        latest.date=now-4*86400000;latest.startedAt=latest.date-3600000;
        if(APP_BUILD==='v56'||APP_BUILD==='v57'||APP_BUILD==='v58'||APP_BUILD==='v59'||APP_BUILD==='v60'||APP_BUILD==='v61') s.intelligence.soreness.push({id:'upgrade-followup-soreness',
          date:latest.date+24*3600000,muscle:'chest',level:2});
        [130,120].forEach((load,i)=>{const date=now-(10-i*3)*86400000;
          s.sessions.push({id:'upgrade-decline-'+i,date,startedAt:date-3600000,planId:'A',loadUnit:'lb',
            exercises:[{id:'bb-bench',sets:[{w:load,r:8}]}]});
        });
        const review=intelligenceLighterCreate(s,s.plan.sessions[0],'bb-bench',now-1);
        if(!review) throw new Error(APP_BUILD+' fixture could not create its real lighter-week review: '+JSON.stringify({
          signal:intelligenceLighterSignal(s,s.plan.sessions[0],now-1),history:intelligenceLighterHistory(s,'bb-bench',now-1,'lb'),
          decision:decidePlan(s,s.plan.sessions[0],now-1)}));
        s.intelligence.lighterWeeks.push(Object.assign({id:'upgrade-lighter'},review));
      }
      if(APP_BUILD==='v57'||APP_BUILD==='v58'||APP_BUILD==='v59'||APP_BUILD==='v60'||APP_BUILD==='v61'){
        /* Exercise the real old forecast engine using disposable, dated input;
           the later assessment is synthetic and does not prove entry time. */
        const madeAt=now-2*86400000, target=madeAt+86400000;
        s.sleep.push({id:'upgrade-older-sleep',start:toLocalInput(madeAt-12*3600000),end:toLocalInput(madeAt-4*3600000)});
        const forecast=intelligenceForecast(s,s.plan.sessions[0],madeAt,target);
        if(!forecast || forecast.status==='unknown') throw new Error(APP_BUILD+' fixture could not create a usable old forecast');
        s.intelligence.forecasts.push(Object.assign({id:'upgrade-reviewed',outcome:'modify',reviewedAt:target+3600000},forecast));
      }
      saveState();go('session');
    });
    if(['v60','v61'].includes(await page.evaluate(()=>APP_BUILD))){
      /* Create the intention with the delivered old interface, not fabricated
         boundaries. The old record and protected draft must both survive. */
      await page.evaluate(()=>openIntelSchedule());
      await input(page,'#intel_schedule_available','3');await input(page,'#intel_schedule_intended','2');
      await click(page,'[data-act="saveIntelSchedule"]');
      check('the genuine old interface stores an explicit future schedule intention',await page.evaluate(()=>{
        const r=getState().intelligence.scheduleReviews[0];return !!r && r.availableDays===3 && r.intendedDays===2 && r.boundaries.length===8;}));
      await click(page,'#sheetHost [data-act="closeSheet"]');await page.evaluate(()=>go('session'));
    }
    if(await page.evaluate(()=>APP_BUILD)==='v61'){
      /* Save a genuine v61 question using its interface before upgrading. */
      await page.evaluate(()=>openIntelVolumeQuestions('bb-bench'));
      await click(page,'[data-volume-question="form"] > summary');
      await input(page,'#intel_vq_ex','bb-bench');await input(page,'#intel_vq_days','2');
      await input(page,'#intel_vq_low','4');await input(page,'#intel_vq_high','8');await input(page,'#intel_vq_expectation','unsure');
      await click(page,'[data-act="saveIntelVolumeQuestion"]');
      check('the real v61 interface stores a prospective volume question before upgrade',await page.evaluate(()=>{
        const q=getState().intelligence.volumeQuestions[0];return !!q && q.exerciseId==='bb-bench' && q.expectation==='unsure';}));
      await page.evaluate(()=>{closeSheet();go('session');});
    }
    await click(page,'[data-act="startSession"][data-a1="A"]');
    await input(page,'#sf_0_0_load','100');await input(page,'#sf_0_0_reps','8');
    await waitMirror(page);
    const before=await page.evaluate(async()=>{
      await navigator.serviceWorker.ready;
      return {build:APP_BUILD,profile:getState().profile,draft:localStorage.getItem(DRAFT_KEY),keys:await caches.keys(),
        sides:getState().sessions.find(x=>x.id==='upgrade-side-legacy')?.exercises[0].sets || [],
        v52Sides:getState().sessions.find(x=>x.id==='upgrade-side-v52')?.exercises[0].sets || [],
        lighter:getState().intelligence?.lighterWeeks?.[0] || null,
        forecast:getState().intelligence?.forecasts?.find(x=>x.id==='upgrade-reviewed') || null,
        schedule:getState().intelligence?.scheduleReviews?.[0] || null,
        question:getState().intelligence?.volumeQuestions?.[0] || null,weights:getState().bodyweights};
    });
    const legacy=JSON.parse(before.draft),oldMirror=await mirror(page),oldBuild=before.build,oldCache='ancestor-'+oldBuild;
    if(!['v46','v47','v48','v49','v50','v51','v52','v53','v54','v55','v56','v57','v58','v59','v60','v61'].includes(oldBuild) || Number(oldBuild.slice(1)) >= Number(newBuild.slice(1)))
      throw new Error('Expected a real v46–v61 fixture older than '+newBuild+'; found '+oldBuild);
    check(oldBuild+' fixture has a real saved workout with the correct draft provenance',
      legacy.exercises[0].sets[0].w==='100' && (oldBuild==='v46' ? !Object.hasOwn(legacy,'loadUnit') : legacy.loadUnit==='lb'));
    check('the old log and backup contain the entered history',before.keys.includes(oldCache) && oldMirror.includes('upgrade-history'));
    if(oldBuild==='v51') check('the real v51 normaliser retained identical side fields with split both on and off',
      before.sides.length===2 && before.sides.every(x=>x.r===8 && x.rL===8 && x.rR===10 && !('sideCapture' in x)));
    if(oldBuild==='v52'||oldBuild==='v53'||oldBuild==='v54'||oldBuild==='v55'||oldBuild==='v56'||oldBuild==='v57'||oldBuild==='v58'||oldBuild==='v59'||oldBuild==='v60'||oldBuild==='v61') check('the real '+oldBuild+' normaliser records explicitly entered sides',before.v52Sides.length===1 &&
      before.v52Sides[0].r===8 && before.v52Sides[0].rL===8 && before.v52Sides[0].rR===10 &&
      before.v52Sides[0].sideCapture==='split-entered-v52');

    if(oldBuild==='v53'||oldBuild==='v54'||oldBuild==='v55'||oldBuild==='v56'||oldBuild==='v57'||oldBuild==='v58'||oldBuild==='v59'||oldBuild==='v60'||oldBuild==='v61') check('the v53 fixture captured real opted-in context in the protected draft',
      !!legacy.decisionSnapshot?.responseProfile && legacy.decisionSnapshot.responseProfile.fatigue?.level===2 &&
      legacy.decisionSnapshot.responseProfile.sleep?.hours===8 && legacy.decisionSnapshot.responseProfile.items[0]?.baseline?.w===110);

    root=ROOT;
    await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
    await page.waitForFunction(async(n,o)=>{const k=await caches.keys();return k.includes(n)&&!k.includes(o);},{timeout:45000},newCache,oldCache);
    check('the new service worker activates its cache and retires the previous version',
      await page.evaluate(async(n,o)=>{const k=await caches.keys();return k.includes(n)&&!k.includes(o);},newCache,oldCache));
    await page.reload({waitUntil:'load'});await page.waitForFunction(b=>!document.getElementById('appBoot') && APP_BUILD===b,{},newBuild);
    let state=await page.evaluate(()=>({build:APP_BUILD,s:getState(),raw:RAW_DRAFT,disk:localStorage.getItem(DRAFT_KEY),
      unknown:!!DRAFT_UNIT_UNKNOWN,active:!!ACTIVE}));
    check(newBuild+' retains the lb log and does not opt an old sleep default into recovery',
      state.build===newBuild && state.s.profile.unit==='lb' && state.s.profile.sleepHours===6 &&
      state.s.profile.sleepBaselineEnabled===false && state.s.sessions[0].exercises[0].sets[0].w===100,JSON.stringify(state.s.profile));
    if(['v48','v49','v50','v51','v52','v53','v54','v55','v56','v57','v58','v59','v60','v61'].includes(oldBuild)){
      check(oldBuild+' optional context, nutrition, soreness, forecasts and measurements survive the upgrade',
        state.s.intelligence?.context?.age===35 && state.s.intelligence?.nutrition?.[0]?.protein===100 &&
        state.s.intelligence?.measurements?.[0]?.cm===32 && state.s.intelligence?.soreness?.[0]?.level===1 &&
        state.s.intelligence?.forecasts?.[0]?.id==='upgrade-forecast' && state.s.sessions.some(s=>s.id==='upgrade-intelligence'));
    }else{
      check('new optional intelligence defaults are empty and do not invent personal context',
        state.s.intelligence && Object.keys(state.s.intelligence.context).length===0 &&
        ['soreness','nutrition','measurements','experiments','forecasts','responses'].every(k=>Array.isArray(state.s.intelligence[k]) && state.s.intelligence[k].length===0));
    }
    if(oldBuild==='v57'||oldBuild==='v58'||oldBuild==='v59'||oldBuild==='v60'||oldBuild==='v61') check('the genuine '+oldBuild+' forecast and assessment survive unchanged and enter the new review',await page.evaluate(oldForecast=>{
      const s=getState(),before=JSON.stringify(s),f=s.intelligence.forecasts.find(x=>x.id==='upgrade-reviewed');
      const r=intelligenceForecastEvaluation(s,Date.now());
      return f && JSON.stringify(f)===JSON.stringify(oldForecast) && r.selected===1 && r.due===1 &&
        r.reported===1 && r.byStatus[f.status].reports.modify===1 && JSON.stringify(s)===before;
    },before.forecast));
    if(oldBuild==='v58') check('the v58 protected draft and old sessions gain no invented time option or timing history',await page.evaluate(()=>{
      const s=getState(),before=JSON.stringify(s),draft=ACTIVE,history=intelligenceTimeHistory(s,s.plan.sessions[0],Date.now());
      return !!draft && !!draft.decisionSnapshot && !Object.hasOwn(draft.decisionSnapshot,'timeOption') &&
        history.items.length===0 && JSON.stringify(s)===before && intelTimeProtected();
    }));
    if(oldBuild==='v59') check('v59 upgrade introduces no invented availability or saved intentions',
      Array.isArray(state.s.intelligence.scheduleReviews) && state.s.intelligence.scheduleReviews.length===0 &&
      state.s.profile.daysPerWeek===before.profile.daysPerWeek);
    if(oldBuild==='v60') check('the v60 schedule intention survives unchanged and no volume question is backfilled',
      JSON.stringify(state.s.intelligence.scheduleReviews[0])===JSON.stringify(before.schedule) &&
      Array.isArray(state.s.intelligence.volumeQuestions) && state.s.intelligence.volumeQuestions.length===0);
    if(oldBuild==='v61') check('the v61 question and schedule survive without backfilled priority metadata',
      JSON.stringify(state.s.intelligence.volumeQuestions[0])===JSON.stringify(before.question) &&
      JSON.stringify(state.s.intelligence.scheduleReviews[0])===JSON.stringify(before.schedule) &&
      legacy.decisionSnapshot && !Object.hasOwn(legacy.decisionSnapshot,'priorityOption') &&
      !Object.hasOwn(legacy.decisionSnapshot,'adaptationKind'));
    if(oldBuild==='v51'){
      const sides=state.s.sessions.find(x=>x.id==='upgrade-side-legacy')?.exercises[0].sets || [];
      check('v51 side fields survive migration without invented input provenance',sides.length===2 &&
        sides.every(x=>x.r===8 && x.rL===8 && x.rR===10 && !('sideCapture' in x)));
    }
    if(oldBuild==='v52'||oldBuild==='v53'||oldBuild==='v54'||oldBuild==='v55'||oldBuild==='v56'||oldBuild==='v57'||oldBuild==='v58'||oldBuild==='v59'||oldBuild==='v60'||oldBuild==='v61'){
      const side=state.s.sessions.find(x=>x.id==='upgrade-side-v52')?.exercises[0].sets[0];
      check('v52 side provenance and values survive the upgrade',side && side.r===8 && side.rL===8 && side.rR===10 && side.sideCapture==='split-entered-v52');
      if(oldBuild==='v52') check('v52 users remain opted out and the existing draft has no fabricated response context',
        state.s.intelligence.responseProfileEnabled===false &&
        !JSON.parse(state.disk)?.decisionSnapshot?.responseProfile);
    }
    if(oldBuild==='v54'||oldBuild==='v55'||oldBuild==='v56'||oldBuild==='v57'||oldBuild==='v58'||oldBuild==='v59'||oldBuild==='v60'||oldBuild==='v61'){
      check('the actual '+oldBuild+' lighter-week review survives unchanged',
        before.lighter && JSON.stringify(state.s.intelligence.lighterWeeks[0])===JSON.stringify(before.lighter));
      check('the real '+oldBuild+' weigh-in and its original unit provenance survive unchanged',
        before.weights.length===1 && before.weights[0].w===170 &&
        (oldBuild==='v54' ? !Object.hasOwn(before.weights[0],'unit') : before.weights[0].unit==='lb') &&
        JSON.stringify(state.s.bodyweights)===JSON.stringify(before.weights));
    } else check('legacy profiles receive an empty lighter-week log without altering their history',
      Array.isArray(state.s.intelligence.lighterWeeks) && state.s.intelligence.lighterWeeks.length===0);
    if(oldBuild==='v53'||oldBuild==='v54'||oldBuild==='v55'||oldBuild==='v56'||oldBuild==='v57'||oldBuild==='v58'||oldBuild==='v59'||oldBuild==='v60'||oldBuild==='v61') check('v53 response consent, source context and protected capture survive unchanged',
      state.s.intelligence.responseProfileEnabled===true && state.s.feelings[0]?.fatigueChosen===true &&
      state.s.sleep[0]?.id==='upgrade-sleep' &&
      JSON.stringify(JSON.parse(state.disk).decisionSnapshot.responseProfile)===JSON.stringify(legacy.decisionSnapshot.responseProfile));
    if(oldBuild==='v46'){
      check('the old unmarked draft is held byte-for-byte for an explicit unit choice',
        state.unknown && !state.active && state.raw===before.draft && state.disk===before.draft);
      await click(page,'#storeFlag [data-act="storeRecovery"]');
      await click(page,'[data-act="resolveDraftUnit"][data-a1="lb"]');
    } else {
      check('the '+oldBuild+' unit-marked draft is restored without an unnecessary unit choice',
        !state.unknown && state.active && JSON.parse(state.disk).loadUnit==='lb');
    }
    state=await page.evaluate(()=>({active:ACTIVE,unit:unit(),disk:JSON.parse(localStorage.getItem(DRAFT_KEY))}));
    check('the legacy workout resumes without changing 100 lb',
      state.unit==='lb' && state.active.loadUnit==='lb' && state.active.exercises[0].sets[0].w==='100' && state.disk.loadUnit==='lb');
    if(['v48','v49','v50','v51','v52','v53','v54','v55','v56','v57','v58','v59','v60','v61'].includes(oldBuild)) check('the prospective decision snapshot is not rewritten during upgrade',
      !!legacy.decisionSnapshot && JSON.stringify(state.active.decisionSnapshot)===JSON.stringify(legacy.decisionSnapshot));
    await waitMirror(page);
    await page.setOfflineMode(true);await page.reload({waitUntil:'load'});
    await page.waitForFunction(b=>!document.getElementById('appBoot') && APP_BUILD===b,{},newBuild);
    state=await page.evaluate(()=>({s:getState(),a:ACTIVE,unit:unit(),keys:[] }));
    check('the upgraded PWA reloads offline with the log, selected unit and workout intact',
      state.s.sessions.some(s=>s.id==='upgrade-history') && state.unit==='lb' && state.a.loadUnit==='lb' &&
      state.a.exercises[0].sets[0].w==='100');
    check('the saved mirror remains available after the upgrade and offline reload',(await mirror(page)).includes('upgrade-history'));
    check('new intelligence and reporting code is cached and usable after an offline upgrade',await page.evaluate(async(old)=>{
      const files=['js/engine/intelligence.js','js/ui/intelligence.js','js/i18n/intelligence.js','js/data/research_queue.js'];
      const cached=await Promise.all(files.map(f=>caches.match('./'+f)));
      const report=intelligencePeriodReport(getState(),30,Date.now());
      return cached.every(Boolean) && typeof trainingModel==='function' && typeof openIntelReport==='function' &&
        trainingModel(getState(),Date.now()).sessions.some(s=>s.id==='upgrade-history') &&
        (!['v48','v49','v50','v51','v52','v53','v54','v55','v56','v57','v58','v59','v60','v61'].includes(old) || (report.current.sessions>=1 && report.measurements.some(x=>x.current.cm===32) &&
          report.nutrition.nutrients.some(x=>x.key==='protein' && x.average===100)));
    },oldBuild));
    if(oldBuild==='v57'||oldBuild==='v58'||oldBuild==='v59'||oldBuild==='v60'||oldBuild==='v61') check('the '+oldBuild+' forecast review opens offline without changing saved data',await page.evaluate(()=>{
      const s=getState(),before=JSON.stringify(s),r=intelligenceForecastEvaluation(s,Date.now());
      openIntelForecasts();const d=document.querySelector('#sheetHost [role="dialog"]');
      const ok=r.selected===1 && r.reported===1 && d && d.querySelector('[data-forecast-review]') &&
        d.textContent.includes(t('intel.forecastReviewMethod')) && JSON.stringify(s)===before;
      closeSheet();return !!ok;
    }));
    if(oldBuild==='v59') check('the new schedule reflection opens offline without backfilling a goal or touching the protected draft',await page.evaluate(()=>{
      const s=getState(),before=JSON.stringify(s),draft=localStorage.getItem(DRAFT_KEY);openIntelSchedule();
      const d=document.querySelector('#sheetHost [role="dialog"]');
      const ok=d && d.textContent.includes(t('intel.scheduleNone')) && d.textContent.includes(t('intel.scheduleProtected')) &&
        !d.querySelector('[data-act="saveIntelSchedule"]') && s.intelligence.scheduleReviews.length===0 &&
        JSON.stringify(s)===before && localStorage.getItem(DRAFT_KEY)===draft;closeSheet();return !!ok;
    }));
    if(oldBuild==='v60'){
      check('the saved v60 schedule intention remains readable offline without touching its protected draft',await page.evaluate(old=>{
        const s=getState(),before=JSON.stringify(s),draft=localStorage.getItem(DRAFT_KEY);openIntelSchedule();
        const d=document.querySelector('#sheetHost [role="dialog"]'),r=s.intelligence.scheduleReviews[0];
        const ok=d && d.querySelector('[data-schedule-review]') && JSON.stringify(r)===JSON.stringify(old) &&
          JSON.stringify(s)===before && localStorage.getItem(DRAFT_KEY)===draft;closeSheet();return !!ok;
      },before.schedule));
      check('the new volume question opens offline with no invented question and respects the old live draft',await page.evaluate(()=>{
        const s=getState(),before=JSON.stringify(s),draft=localStorage.getItem(DRAFT_KEY);openIntelVolumeQuestions('bb-bench');
        const d=document.querySelector('#sheetHost [role="dialog"]');
        const ok=d && d.textContent.includes(t('intel.volumeQIntro')) && d.textContent.includes(t('intel.scheduleProtected')) &&
          !d.querySelector('[data-act="saveIntelVolumeQuestion"]') && s.intelligence.volumeQuestions.length===0 &&
          JSON.stringify(s)===before && localStorage.getItem(DRAFT_KEY)===draft;closeSheet();return !!ok;
      }));
    }
    if(oldBuild==='v61') check('the original question remains readable offline without touching the old live draft',await page.evaluate(old=>{
      const s=getState(),before=JSON.stringify(s),draft=localStorage.getItem(DRAFT_KEY),q=s.intelligence.volumeQuestions[0];
      openIntelVolumeQuestions('bb-bench');const d=document.querySelector('#sheetHost [role="dialog"]');
      const report=intelligenceVolumeQuestionReport(s,q,Date.now());
      const ok=d && report && report.status==='pending' && d.textContent.includes(t('intel.volumeQIntro')) &&
        d.textContent.includes(t('intel.scheduleProtected')) && JSON.stringify(q)===JSON.stringify(old) &&
        JSON.stringify(s)===before && localStorage.getItem(DRAFT_KEY)===draft;
      closeSheet();return !!ok;
    },before.question));
    check('the new frequency explorer opens offline after upgrade without fabricating enough observations',
      await page.evaluate(()=>{
        const before=JSON.stringify(getState()),study=intelligenceFrequencyStudy(getState(),'bb-bench',Date.now());
        openIntelFrequency('bb-bench');const d=document.querySelector('#sheetHost [role="dialog"]');
        const ok=d && d.textContent.includes(t('intel.frequencyStudyLimit')) && !study.matched &&
          JSON.stringify(getState())===before;closeSheet();return !!ok;
      }));
    check('the new volume explorer opens offline after upgrade without inventing baseline comparisons',
      await page.evaluate(()=>{
        const before=JSON.stringify(getState()),study=intelligenceVolumeStudy(getState(),'bb-bench',Date.now());
        openIntelVolume('bb-bench');const d=document.querySelector('#sheetHost [role="dialog"]');
        const ok=d && d.textContent.includes(t('intel.volumeStudyLimit')) && !study.showMedians &&
          JSON.stringify(getState())===before;closeSheet();return !!ok;
      }));
    if(oldBuild==='v51') check('the offline side view separates both v51 records as unverified and makes no write',
      await page.evaluate(()=>{
        const before=JSON.stringify(getState()),g=intelligenceSideStudy(getState(),Date.now()).groups.find(x=>x.id==='lunge');
        openIntelSides('lunge');const d=document.querySelector('#sheetHost [role="dialog"]');
        const ok=g && g.pairs.length===0 && g.unverified.length===2 && d && d.textContent.includes(t('intel.sideNone')) &&
          d.textContent.includes(t('intel.sideLegacy',{n:2})) && d.textContent.includes(t('intel.sideLegacyNote')) &&
          JSON.stringify(getState())===before;closeSheet();return !!ok;
      }));
    check('the response profile opens offline without backfilling old workout context or writing',
      await page.evaluate(old=>{
        const before=JSON.stringify(getState()),study=intelligenceResponseStudy(getState(),'bb-bench',Date.now());
        openIntelResponse('bb-bench');const d=document.querySelector('#sheetHost [role="dialog"]');
        const consent=(old==='v53'||old==='v54'||old==='v55'||old==='v56'||old==='v57'||old==='v58'||old==='v59'||old==='v60'||old==='v61') ? intelligenceData(getState()).responseProfileEnabled===true && d.textContent.includes(t('intel.responseOn')) :
          intelligenceData(getState()).responseProfileEnabled===false && d.textContent.includes(t('intel.responseOff'));
        const ok=study && study.observations.length===0 && consent && d.textContent.includes(t('intel.responseEmpty')) &&
          JSON.stringify(getState())===before;closeSheet();return !!ok;
      },oldBuild));
    const lighterOffline=await page.evaluate(()=>{
      const before=JSON.stringify(getState());openIntelLighter();const d=document.querySelector('#sheetHost [role="dialog"]');
      const result={count:getState().intelligence.lighterWeeks.length,none:d.textContent.includes(t('intel.lighterNone')),
        noStart:!d.querySelector('[data-act="startIntelLighter"]'),noWrite:JSON.stringify(getState())===before};
      closeSheet();return result;
    });
    check('the lighter-week view opens offline without backfilling or writing',
      (['v54','v55','v56','v57','v58','v59','v60','v61'].includes(oldBuild) ? lighterOffline.count===1 && !lighterOffline.none : lighterOffline.count===0 && lighterOffline.none) &&
      lighterOffline.noStart && lighterOffline.noWrite,JSON.stringify(lighterOffline));
    if(oldBuild==='v54') check('calendar reports work offline without inventing a unit for the legacy weigh-in',await page.evaluate(()=>{
      const before=JSON.stringify(getState()), report=intelligencePeriodReport(getState(),'month',Date.now());
      openIntelReport('month');const d=document.querySelector('#sheetHost [role="dialog"]');
      const ok=report && !report.bodyweight.current && report.bodyweight.withheld===1 && d &&
        d.textContent.includes(t('intel.reportWeightWithheld',{n:1})) && JSON.stringify(getState())===before;
      closeSheet();return !!ok;
    }));
    if(oldBuild==='v55'||oldBuild==='v56'||oldBuild==='v57'||oldBuild==='v58'||oldBuild==='v59'||oldBuild==='v60'||oldBuild==='v61') check('the unit-stamped '+oldBuild+' weigh-in remains usable in the offline calendar report',await page.evaluate(()=>{
      const before=JSON.stringify(getState()), report=intelligencePeriodReport(getState(),'month',Date.now());
      return report && report.bodyweight.current && report.bodyweight.current.w===170 &&
        report.bodyweight.current.unit==='lb' && report.bodyweight.withheld===0 && JSON.stringify(getState())===before;
    }));
    check('session context opens offline with only the order data the prior version saved',await page.evaluate(old=>{
      const before=JSON.stringify(getState()), p=getState().plan.sessions[0], a=intelligencePlan(getState(),p,Date.now());
      const html=intelPlanDetails(a,p.id);
      const sequence=ACTIVE.decisionSnapshot && ACTIVE.decisionSnapshot.sequence;
      return !!a.sequence && html.includes(t('intel.planSequenceIntro')) &&
        (old==='v55'||old==='v56'||old==='v57'||old==='v58'||old==='v59'||old==='v60'||old==='v61' ? sequence && sequence.items.length===1 && sequence.items[0].id==='bb-bench' : !sequence) &&
        !ACTIVE.sequenceReport && JSON.stringify(getState())===before;
    },oldBuild));
    if(oldBuild==='v52'||oldBuild==='v53'||oldBuild==='v54'||oldBuild==='v55'||oldBuild==='v56'||oldBuild==='v57'||oldBuild==='v58'||oldBuild==='v59'||oldBuild==='v60'||oldBuild==='v61') check('the offline side view retains the old explicitly entered pair',await page.evaluate(()=>{
      const g=intelligenceSideStudy(getState(),Date.now()).groups.find(x=>x.id==='lunge');
      return g && g.pairs.length===1 && g.pairs[0].left===8 && g.pairs[0].right===10;
    }));
    if(oldBuild==='v55'||oldBuild==='v56'||oldBuild==='v57'||oldBuild==='v58'||oldBuild==='v59'||oldBuild==='v60'||oldBuild==='v61'){
      await click(page,'#logbtn_0_0');await page.evaluate(()=>stopRest());
      await click(page,'[data-act="finishSession"]');await page.waitForSelector('#doneOverlay',{visible:true});
      await click(page,'#doneOverlay [data-act="closeCompletion"][data-a1="progress"]');
      check('the real '+oldBuild+' draft completes offline and its original snapshot feeds the new read-only review',await page.evaluate(oldSnapshot=>{
        const s=getState(), session=s.sessions.find(x=>x && x.decisionSnapshot && x.decisionSnapshot.at===oldSnapshot.at);
        const before=JSON.stringify(s),r=session && intelligenceSessionOutcome(s,session,Date.now());
        if(!r) return false;const row=r.items.find(x=>x.id==='bb-bench');
        const index=s.sessions.indexOf(session);openIntelWorkoutOutcome(index,intelligenceResponseChecksum(session));
        const d=document.querySelector('#sheetHost [role="dialog"]');
        const ok=JSON.stringify(session.decisionSnapshot)===JSON.stringify(oldSnapshot) && row && row.sets[0].w===100 &&
          row.followup && row.followup.status==='waiting' && d && d.textContent.includes('100 lb') &&
          d.textContent.includes(t('intel.outcomeLimit')) && JSON.stringify(s)===before;closeSheet();return !!ok;
      },legacy.decisionSnapshot));
      if(oldBuild==='v56'||oldBuild==='v57'||oldBuild==='v58'||oldBuild==='v59'||oldBuild==='v60'||oldBuild==='v61') check(oldBuild+' capture supplies recovery observations offline without copying new fields into the old draft',await page.evaluate(oldSnapshot=>{
        const s=getState(),before=JSON.stringify(s),r=intelligenceResponseStudy(s,'bb-bench',Date.now()),o=r.observations[0];
        const session=s.sessions.find(x=>x && x.decisionSnapshot && x.decisionSnapshot.at===oldSnapshot.at);
        openIntelResponse('bb-bench');const d=document.querySelector('#sheetHost [role="dialog"]');
        const ok=o && o.context.interval && o.context.interval.id==='upgrade-intelligence' &&
          o.context.soreness && o.context.soreness.id==='upgrade-followup-soreness' && o.context.soreness.value===2 &&
          session && JSON.stringify(session.decisionSnapshot)===JSON.stringify(oldSnapshot) &&
          !('interval' in oldSnapshot.responseProfile.items[0]) && !('soreness' in oldSnapshot.responseProfile.items[0]) &&
          d && d.textContent.includes(t('intel.responseRecoveryIntervalMethod')) &&
          d.textContent.includes(t('intel.responseRecoverySoreMethod')) && JSON.stringify(s)===before;
        closeSheet();return !!ok;
      },legacy.decisionSnapshot));
    }
    if(oldBuild==='v60'){
      /* After completing the old draft, create the new question offline using
         the upgraded interface; sibling records must survive the write. */
      await page.evaluate(()=>openIntelVolumeQuestions('bb-bench'));
      await click(page,'[data-volume-question="form"] > summary');
      await input(page,'#intel_vq_ex','bb-bench');await input(page,'#intel_vq_days','2');
      await input(page,'#intel_vq_low','4');await input(page,'#intel_vq_high','8');await input(page,'#intel_vq_expectation','unsure');
      await click(page,'[data-act="saveIntelVolumeQuestion"]');
      check('a new offline volume question preserves the v60 intention and completed workout',await page.evaluate(old=>{
        const s=getState(),q=s.intelligence.volumeQuestions[0],result=q && intelligenceVolumeQuestionReport(s,q,Date.now());
        return !!q && q.exerciseId==='bb-bench' && q.expectation==='unsure' && result.status==='pending' &&
          JSON.stringify(s.intelligence.scheduleReviews[0])===JSON.stringify(old.schedule) &&
          s.sessions.some(x=>x && x.decisionSnapshot && x.decisionSnapshot.at===old.snapshotAt) &&
          localStorage.getItem(DRAFT_KEY)===null && JSON.parse(localStorage.getItem(STORE_KEY)).intelligence.volumeQuestions.length===1;
      },{schedule:before.schedule,snapshotAt:legacy.decisionSnapshot.at}));
      await page.evaluate(()=>closeSheet());
    }
    if(oldBuild==='v61'){
      /* A second origin-isolated user creates records and a question in the
         genuine v61 interface. After the worker upgrade, the new priority
         preview, protected draft and completed review are exercised offline. */
      root=oldRoot;
      const priorityCtx=await browser.createBrowserContext(),pp=await priorityCtx.newPage();
      pp.on('pageerror',e=>errors.push(e.message));pp.on('dialog',d=>d.accept());
      await pp.setViewport({width:390,height:844});await pp.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
      await pp.goto(url,{waitUntil:'load'});await pp.waitForFunction(()=>!document.getElementById('appBoot'));
      await pp.evaluate(()=>{chooseLang('en');finishOnboarding();const s=getState(),now=Date.now(),H=3600000,D=24*H;
        Object.assign(s.profile,{unit:'kg',experience:'i',shiftType:'none',equipment:'gym',environment:'gym',
          limits:[],emphasis:'custom',priorities:['chest']});
        s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest','biceps'],exercises:[
          {id:'bb-bench',sets:3,reps:[6,10],rir:2},{id:'db-curl',sets:3,reps:[6,10],rir:2}]}]};
        function record(id,end){return {id,planId:'A',startedAt:end-H,date:end,loadUnit:'kg',
          exercises:s.plan.sessions[0].exercises.map((e,i)=>{const n=i?2:3;return {id:e.id,
            plan:{sets:n,reps:e.reps.slice(),rir:e.rir},sets:Array.from({length:n},()=>({w:i?10:50,r:10,rir:2}))};})};}
        s.sessions=[record('priority-old-1',now-12*D),record('priority-old-2',now-5*D)];
        s.sleep=[{id:'priority-old-sleep',start:toLocalInput(now-11*H),end:toLocalInput(now-3*H)}];
        s.feelings=[{id:'priority-old-feel',date:now-H,fatigue:0,fatigueChosen:true}];saveState();
      });
      await pp.evaluate(()=>openIntelVolumeQuestions('bb-bench'));
      await click(pp,'[data-volume-question="form"] > summary');
      await input(pp,'#intel_vq_ex','bb-bench');await input(pp,'#intel_vq_days','2');
      await input(pp,'#intel_vq_low','4');await input(pp,'#intel_vq_high','8');await input(pp,'#intel_vq_expectation','unsure');
      await click(pp,'[data-act="saveIntelVolumeQuestion"]');await waitMirror(pp);
      /* Seeded legacy-shaped session rows are normalised by v61 itself on
         reload; compare like-for-like old and new loaded records. */
      await pp.reload({waitUntil:'load'});await pp.waitForFunction(()=>!document.getElementById('appBoot'));await waitMirror(pp);
      const original=await pp.evaluate(async()=>{await navigator.serviceWorker.ready;return {question:JSON.stringify(getState().intelligence.volumeQuestions[0]),
        plan:JSON.stringify(getState().plan),log:JSON.stringify(getState().sessions),build:APP_BUILD};});
      check('the secondary fixture uses actual v61 files and saves its question before upgrading',original.build==='v61' && !!original.question);
      root=ROOT;await pp.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
      await pp.waitForFunction(async(n,o)=>{const k=await caches.keys();return k.includes(n)&&!k.includes(o);},{timeout:45000},newCache,oldCache);
      await pp.reload({waitUntil:'load'});await pp.waitForFunction(b=>!document.getElementById('appBoot')&&APP_BUILD===b,{},newBuild);
      await pp.setOfflineMode(true);await pp.reload({waitUntil:'load'});await pp.waitForFunction(()=>!document.getElementById('appBoot'));
      check('the real v61 plan, question and prior sessions survive an offline upgrade unchanged',await pp.evaluate(old=>
        JSON.stringify(getState().intelligence.volumeQuestions[0])===old.question && JSON.stringify(getState().plan)===old.plan &&
        JSON.stringify(getState().sessions)===old.log && localStorage.getItem(DRAFT_KEY)===null,original));
      await pp.evaluate(()=>{go('session');selectPlanDay('A');document.querySelector('[data-remember="plan-intelligence-A"]').open=true;
        document.querySelector('[data-intel-priority]').open=true;});
      await click(pp,'[data-act="previewIntelPriority"]');
      check('the upgraded offline preview uses the old records and acknowledges the saved volume question',await pp.evaluate(()=>{
        const o=INTEL_PRIORITY_PREVIEW?.option,el=document.querySelector('#intel-priority-result');
        return o && o.status==='option' && o.history.target.work.sessions===2 && o.history.donor.work.sessions===2 &&
          o.plan.exercises.map(x=>x.sets).join(',')==='4,2' && o.questions.length===1 && el.textContent.includes(t('intel.priorityQuestion'));}));
      await click(pp,'[data-act="startIntelPriority"]');
      const draft=await pp.evaluate(()=>({raw:localStorage.getItem(DRAFT_KEY),snap:JSON.stringify(ACTIVE?.decisionSnapshot),
        counts:ACTIVE?.exercises.map(x=>x.sets.length),question:JSON.stringify(getState().intelligence.volumeQuestions[0]),plan:JSON.stringify(getState().plan)}));
      check('the offline priority start preserves the v61 question and saved program in a protected draft',
        !!draft.raw && draft.counts.join(',')==='4,2' && draft.question===original.question && draft.plan===original.plan);
      await pp.reload({waitUntil:'load'});await pp.waitForFunction(()=>!document.getElementById('appBoot'));
      check('the upgraded offline reload restores the new draft and both progression floors',await pp.evaluate(old=>{
        if(!ACTIVE || localStorage.getItem(DRAFT_KEY)!==old.raw || JSON.stringify(ACTIVE.decisionSnapshot)!==old.snap) return false;
        const a=ACTIVE.exercises[0],b=ACTIVE.exercises[1],p=activeRecommendationPlan(a),q=activeRecommendationPlan(b);
        return p.plan.sets===4 && q.plan.sets===3 && recommend(getState(),a.id,Date.now(),p).rule==='R4' &&
          recommend(getState(),b.id,Date.now(),q).rule==='R4';
      },draft));
      await pp.evaluate(()=>openTrain());
      for(let e=0;e<draft.counts.length;e++)for(let n=0;n<draft.counts[e];n++){
        await input(pp,`#sf_${e}_${n}_load`,e?'12':'52.5');await input(pp,`#sf_${e}_${n}_reps`,'10');
        await click(pp,`#logbtn_${e}_${n}`);await pp.evaluate(()=>stopRest());
      }
      await click(pp,'[data-act="finishSession"]');await pp.waitForSelector('#doneOverlay',{visible:true});
      check('the priority outcome is reviewable offline without rewriting the real v61 question',await pp.evaluate(old=>{
        const s=getState(),r=s.sessions.find(x=>x.decisionSnapshot?.priorityOption),o=r && intelligencePriorityOutcome(s,r,Date.now());
        return o && o.matches && o.items[0].recorded===4 && o.items[1].recorded===2 && o.gateSources &&
          JSON.stringify(s.intelligence.volumeQuestions[0])===old.question && JSON.stringify(s.plan)===old.plan &&
          localStorage.getItem(DRAFT_KEY)===null;
      },original));
      await priorityCtx.close();
    }
    if(oldBuild==='v59'){
      /* A second isolated context starts an actual v59 time option, then
         upgrades that protected draft rather than manufacturing its metadata. */
      root=oldRoot;
      const timeCtx=await browser.createBrowserContext(),tp=await timeCtx.newPage();
      tp.on('pageerror',e=>errors.push(e.message));tp.on('dialog',d=>d.accept());
      await tp.setViewport({width:390,height:844});
      await tp.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
      await tp.goto(url,{waitUntil:'load'});await tp.waitForFunction(()=>!document.getElementById('appBoot'));
      await tp.evaluate(()=>{chooseLang('en');finishOnboarding();const s=getState(),now=Date.now();
        Object.assign(s.profile,{unit:'kg',shiftType:'none',limits:[],emphasis:'custom',priorities:['chest']});
        s.plan={mode:'std',split:1,restSec:120,sessions:[{id:'A',name:'Upper',focus:['chest','back','biceps'],exercises:[
          {id:'bb-bench',sets:3,reps:[6,10],rir:2},{id:'lat-pulldown',sets:3,reps:[6,10],rir:2},
          {id:'db-curl',sets:3,reps:[6,10],rir:2}]}]};
        s.sessions=[{id:'v59-curl',date:now-10*86400000,startedAt:now-10*86400000-1800000,loadUnit:'kg',
          exercises:[{id:'db-curl',plan:{sets:1,reps:[6,10],rir:2},sets:[{w:10,r:10,rir:2}]}]}];
        s.feelings=[];s.sleep=[];s.intelligence.soreness=[];saveState();go('session');selectPlanDay('A');
        document.querySelector('[data-remember="plan-intelligence-A"]').open=true;
        document.querySelector('[data-intel-time]').open=true;
      });
      await input(tp,'#intel_time_budget','25');await click(tp,'[data-act="previewIntelTime"]');
      const control=await tp.evaluate(()=>({status:INTEL_TIME_PREVIEW.option.status,
        full:recommend(getState(),'db-curl',Date.now(),getState().plan.sessions[0].exercises[2]),
        reduced:recommend(getState(),'db-curl',Date.now(),INTEL_TIME_PREVIEW.option.plan.exercises[2])}));
      check('genuine v59 time-option fixture has a positive progression-floor control',
        control.status==='shorter' && control.full.rule==='R4' && control.reduced.rule==='R3' && control.reduced.load>control.full.load);
      await click(tp,'[data-act="startIntelTime"]');await waitMirror(tp);
      const oldTime=await tp.evaluate(()=>({snapshot:JSON.stringify(ACTIVE.decisionSnapshot),
        draft:localStorage.getItem(DRAFT_KEY),plan:JSON.stringify(getState().plan),
        chosen:ACTIVE.exercises[2].plan.sets,original:ACTIVE.decisionSnapshot.timeOption.original[2].sets}));
      check('real v59 starts and stores the reduced-set workout as a protected draft',
        oldTime.chosen===1 && oldTime.original===3 && !!oldTime.draft);
      root=ROOT;
      await tp.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
      await tp.waitForFunction(async(n,o)=>{const k=await caches.keys();return k.includes(n)&&!k.includes(o);},{timeout:45000},newCache,oldCache);
      await tp.reload({waitUntil:'load'});await tp.waitForFunction(b=>!document.getElementById('appBoot') && APP_BUILD===b,{},newBuild);
      check(newBuild+' restores the real v59 time-option snapshot, original plan and draft bytes unchanged',await tp.evaluate(old=>
        !!ACTIVE && JSON.stringify(ACTIVE.decisionSnapshot)===old.snapshot && JSON.stringify(getState().plan)===old.plan &&
        localStorage.getItem(DRAFT_KEY)===old.draft && getState().intelligence.scheduleReviews.length===0,oldTime));
      check('the upgraded live recommendation still holds the original set floor',await tp.evaluate(()=>{
        const row=ACTIVE.exercises[2],p=recommendationPlan(getState(),row.id,'@active',2),r=recommend(getState(),row.id,Date.now(),p);
        return row.plan.sets===1 && p.plan.sets===3 && r.rule==='R4' && r.load===10;
      }));
      check('a missing chosen v59 snapshot slot after upgrade cannot bypass the original floor',await tp.evaluate(()=>{
        const row=ACTIVE.exercises[2],snap=ACTIVE.decisionSnapshot,removed=snap.exercises.splice(2,1)[0];
        const ref=recommendationPlan(getState(),row.id,'@active',2),rec=recommend(getState(),row.id,Date.now(),ref);
        snap.exercises.splice(2,0,removed);return ref.timeFloorUnknown===true && rec.rule==='R4' && rec.load===10;
      }));
      await tp.setOfflineMode(true);await tp.reload({waitUntil:'load'});await tp.waitForFunction(()=>!document.getElementById('appBoot'));
      check('the old time-option draft and original progression floor survive a subsequent offline reload',await tp.evaluate(old=>{
        const row=ACTIVE && ACTIVE.exercises[2],ref=row && recommendationPlan(getState(),row.id,'@active',2);
        return row && JSON.stringify(ACTIVE.decisionSnapshot)===old.snapshot && localStorage.getItem(DRAFT_KEY)===old.draft &&
          ref.plan.sets===3 && recommend(getState(),row.id,Date.now(),ref).rule==='R4';
      },oldTime));
      await timeCtx.close();
    }
    check('the upgrade journey raised no uncaught browser errors',errors.length===0,errors.join('; '));
  }finally{
    await browser.close();await new Promise(resolve=>server.close(resolve));fs.rmSync(temp,{recursive:true,force:true});
  }
  console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(error=>{console.error(error.stack||error);server.close();fs.rmSync(temp,{recursive:true,force:true});process.exitCode=1;});
