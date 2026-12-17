/* Browser coverage for the read-only, exploratory strength/volume disclosure.
   Synthetic records only; no clinical or predictive validity is implied. */
const path=require('path'),{pathToFileURL}=require('url');
const puppeteer=require('puppeteer'),axe=require('axe-core'),startServer=require('./static_server');
const target=process.env.ANCESTOR_TEST_TARGET;let passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
async function click(page,selector){const el=await page.waitForSelector(selector,{visible:true,timeout:10000});
  await el.evaluate(e=>e.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await el.click();}
async function input(page,selector,value){await page.waitForSelector(selector,{visible:true,timeout:10000});
  await page.$eval(selector,(el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));},value);}
async function progress(page){await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});}
async function open(page){await click(page,'[data-act="openIntelVolume"]');await input(page,'#intel_volume_ex','bb-bench');await click(page,'[data-act="refreshIntelVolume"]');}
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
      chooseLang('en');finishOnboarding();const s=getState(),now=Date.now(),H=3600000;
      Object.assign(s.profile,{unit:'kg',limits:[],shiftType:'none'});
      const monday=addDays(startOfDay(now),-((new Date(now).getDay()+6)%7)),first=addDays(monday,-28*7);
      s.sessions=[];let load=50;
      for(let i=0;i<28;i++){
        if(i>0)load*=i<9?1.005:i<18?1.02:1.025;
        const date=addDays(first,i*7)+10*H,n=i<9?2:i<18?4:6;
        s.sessions.push({id:'volume-'+i,date,startedAt:date-H,planId:'A',loadUnit:'kg',exercises:[
          {id:'bb-bench',sets:[{w:load,r:8,rir:2}]},{id:'db-fly',sets:Array.from({length:n-1},()=>({w:10,r:10,rir:2}))}]});
      }
      s.plan={mode:'std',split:1,restSec:120,builtAt:now,sessions:[{id:'A',name:'Upper',focus:['chest'],
        exercises:[{id:'bb-bench',sets:3,reps:[6,10],rir:2}]}]};
      window.__shapeSessions=JSON.stringify(s.sessions);saveState();go('progress');
      document.querySelector('[data-remember="progress-intelligence"]').open=true;
      window.__beforeState=JSON.stringify(s);window.__beforeDisk=localStorage.getItem(STORE_KEY);
      window.__decisionAt=now;window.__decision=JSON.stringify(decidePlan(s,s.plan.sessions[0],now));
    });
    await open(page);
    let value=await page.evaluate(()=>({open:document.querySelector('[data-intel-volume="shape"]')?.open,
      hasShape:!!document.querySelector('[data-intel-volume="shape"]'),
      state:JSON.stringify(getState())===window.__beforeState,disk:localStorage.getItem(STORE_KEY)===window.__beforeDisk,
      decision:JSON.stringify(decidePlan(getState(),getState().plan.sessions[0],window.__decisionAt))===window.__decision}));
    check('the optional pattern starts collapsed and viewing the study changes no record or decision',
      value.hasShape && !value.open && value.state && value.disk && value.decision,JSON.stringify(value));
    await page.focus('#sheetHost [data-intel-volume="shape"] > summary');await page.keyboard.press('Enter');
    value=await page.evaluate(()=>{const d=document.querySelector('[data-intel-volume="shape"]'),study=intelligenceVolumeStudy(getState(),'bb-bench',Date.now(),undefined,1);
      const text=d.textContent;return {open:d.open,status:study.shape.status,items:study.shape.items.map(x=>({sets:x.sets,median:x.median,n:x.weeks.length})),
        text,intro:t('intel.volumeShapeIntro'),method:t('intel.volumeShapeMethod',{n:3}),found:t('intel.volumeShapeFlatter'),limit:t('intel.volumeShapeLimit'),
        labels:study.shape.items.map(x=>{const n=Math.round(x.median*10)/10;return t('intel.volumeShapeLine',{sets:x.sets,change:n>0?'+'+n:String(n),n:x.weeks.length});})};});
    check('keyboard opens an accurately labelled possible performance shape with explicit non-causal limits',
      value.open && value.status==='flatter' && value.items.map(x=>x.sets+':'+x.n).join(',')==='2:3,4:3,6:3' &&
      [value.intro,value.method,value.found,value.limit,...value.labels].every(x=>value.text.includes(x)),JSON.stringify(value));
    await page.focus('#sheetHost [data-intel-volume="shape-windows"] > summary');await page.keyboard.press('Enter');
    value=await page.evaluate(()=>{const d=document.querySelector('[data-intel-volume="shape-windows"]'),study=intelligenceVolumeStudy(getState(),'bb-bench',Date.now(),undefined,1);
      const rows=study.shape.items.flatMap(x=>x.weeks);return {open:d.open,n:d.querySelectorAll('p.body-sm').length,text:d.textContent,
        dates:rows.map(x=>[dateKey(x.start),dateKey(x.baseline.date),dateKey(x.outcome.date)]),
        disjoint:rows.sort((a,b)=>a.baseline.date-b.baseline.date).every((x,i,a)=>!i || x.baseline.date>a[i-1].outcome.date)};});
    check('a second keyboard disclosure traces all nine non-overlapping selected windows to their actual dates',
      value.open && value.n===9 && value.disjoint && value.dates.every(d=>d.every(x=>value.text.includes(x))),JSON.stringify(value));
    await page.keyboard.press('Escape');
    check('Escape after refresh and nested disclosures returns focus to the volume trigger',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.dataset.act==='openIntelVolume'));
    await page.evaluate(()=>{
      const s=getState();s.sessions.forEach(x=>x.exercises[0].sets[0].w=50);saveState();go('progress');
      document.querySelector('[data-remember="progress-intelligence"]').open=true;
    });
    await open(page);await click(page,'#sheetHost [data-intel-volume="shape"] > summary');
    check('an other-shaped subset is disclosed without ruling out diminishing returns',await page.evaluate(()=>{
      const study=intelligenceVolumeStudy(getState(),'bb-bench',Date.now()),d=document.querySelector('[data-intel-volume="shape"]');
      return study.shape.status==='other' && d.textContent.includes(t('intel.volumeShapeOther')) && !d.textContent.includes(t('intel.volumeShapeFlatter'));}));
    await close(page);await page.evaluate(()=>{
      const s=getState();s.sessions=JSON.parse(window.__shapeSessions).slice(-5);saveState();go('progress');
      document.querySelector('[data-remember="progress-intelligence"]').open=true;
    });
    await open(page);await click(page,'#sheetHost [data-intel-volume="shape"] > summary');
    check('a sparse history reports insufficient evidence rather than a fabricated curve',await page.evaluate(()=>{
      const study=intelligenceVolumeStudy(getState(),'bb-bench',Date.now()),d=document.querySelector('[data-intel-volume="shape"]');
      return study.shape.status==='insufficient' && d.textContent.includes(t('intel.volumeShapeInsufficient')) &&
        !d.querySelector('[data-intel-volume="shape-windows"]');}));
    await close(page);await page.evaluate(()=>{const s=getState();s.sessions=JSON.parse(window.__shapeSessions);saveState();});
    for(const theme of ['dark','paper']) for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('progress');
        document.querySelector('[data-remember="progress-intelligence"]').open=true;},{theme,lang});
      await open(page);await click(page,'#sheetHost [data-intel-volume="shape"] > summary');
      value=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]'),shape=d.querySelector('[data-intel-volume="shape"]');
        return {text:shape.textContent,intro:t('intel.volumeShapeIntro'),method:t('intel.volumeShapeMethod',{n:3}),
          result:t('intel.volumeShapeFlatter'),limit:t('intel.volumeShapeLimit'),
          doc:document.documentElement.scrollWidth,view:innerWidth,width:d.scrollWidth,client:d.clientWidth,
          dir:document.documentElement.dir,labelled:!!d.getAttribute('aria-label')};});
      check(theme+' / '+lang+': translated disclosure fits a 320px viewport',
        [value.intro,value.method,value.result,value.limit].every(x=>value.text.includes(x)) &&
        !/intel\.volumeShape/.test(value.text) && value.doc<=value.view && value.width<=value.client+1 && value.labelled &&
        (lang==='ar'?value.dir==='rtl':value.dir!=='rtl'),JSON.stringify(value));
      if(process.env.ANCESTOR_VOLUME_SCREENS==='1' && theme==='paper' && lang==='fr')
        await page.screenshot({path:'/tmp/ancestor-v55-volume-paper-fr.png'});
      await close(page);
    }
    await page.evaluate(()=>{setLang('en');setDisplay('theme','dark');go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});
    await open(page);await click(page,'#sheetHost [data-intel-volume="shape"] > summary');
    await click(page,'#sheetHost [data-intel-volume="shape-windows"] > summary');
    await page.evaluate(axe.source);
    value=await page.evaluate(async()=>{const r=await axe.run('#sheetHost [role="dialog"]',{resultTypes:['violations']});
      return r.violations.map(x=>({id:x.id,nodes:x.nodes.length}));});
    check('the expanded volume disclosure has no automated axe violations',value.length===0,JSON.stringify(value));
    if(process.env.ANCESTOR_VOLUME_SCREENS==='1') await page.screenshot({path:'/tmp/ancestor-v55-volume-dark.png'});
    await close(page);
    if(!target){
      await page.evaluate(async()=>navigator.serviceWorker.ready);
      await page.waitForFunction(async()=>{const c=await caches.open('ancestor-'+APP_BUILD);return !!(await c.match('./js/ui/intelligence.js'));},{timeout:30000});
    }
    await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await progress(page);await open(page);await click(page,'#sheetHost [data-intel-volume="shape"] > summary');
    check('the selected performance pattern and its limits remain available after an offline reload',await page.evaluate(()=>{
      const d=document.querySelector('[data-intel-volume="shape"]');return intelligenceVolumeStudy(getState(),'bb-bench',Date.now()).shape.status==='flatter' &&
        d.textContent.includes(t('intel.volumeShapeFlatter')) && d.textContent.includes(t('intel.volumeShapeLimit'));}));
    check('the disclosure journey produces no uncaught browser errors',errors.length===0,errors.join('; '));
    await ctx.close();
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
