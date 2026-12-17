/* Calendar-period report and real optional weigh-in journeys. Synthetic data. */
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
      chooseLang('en');finishOnboarding();const s=getState(),now=Date.now(),d=new Date(now),start=new Date(d.getFullYear(),d.getMonth(),1).getTime();
      Object.assign(s.profile,{unit:'kg',limits:[],shiftType:'none'});s.bodyweights=[];
      s.sessions=[{id:'prior',date:start-1,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:50,r:8}]}]},
        {id:'current',date:now-1000,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:60,r:8}]}]}];
      s.intelligence.measurements=[{date:start-1,site:'arm',side:'left',cm:31},{date:now-1000,site:'arm',side:'left',cm:32}];
      saveState();go('progress');document.querySelector('[data-remember="progress-weight"]').open=true;
      window.__priorDay=dateKey(addDays(start,-1));window.__futureDay=dateKey(addDays(startOfDay(now),1));
    });
    await click(page,'[data-remember="progress-weight"] .chip[data-act="openSheet"][data-a1="bw"]');
    await input(page,'#bw_v','68');await input(page,'#bw_d',await page.evaluate(()=>window.__futureDay));
    await click(page,'#sheetHost [data-act="saveBodyweightSheet"]');
    check('a future weigh-in is rejected in the real form without closing it or creating a record',await page.evaluate(()=>
      !!document.getElementById('bw_d') && getState().bodyweights.length===0));
    await input(page,'#bw_d',await page.evaluate(()=>window.__priorDay));await click(page,'#sheetHost [data-act="saveBodyweightSheet"]');
    check('a dated previous-period weigh-in saves its entered unit',await page.evaluate(()=>{
      const r=getState().bodyweights[0];return r?.w===68 && r.unit==='kg' && dateKey(r.date)===window.__priorDay &&
        JSON.parse(localStorage.getItem(STORE_KEY)).bodyweights[0].unit==='kg';}));
    await page.evaluate(()=>{go('progress');document.querySelector('[data-remember="progress-weight"]').open=true;});
    await click(page,'[data-remember="progress-weight"] .chip[data-act="openSheet"][data-a1="bw"]');
    await input(page,'#bw_v','72.3');
    const before=await page.evaluate(()=>Date.now());await click(page,'#sheetHost [data-act="saveBodyweightSheet"]');
    check('a weigh-in entered today is timestamped now, not at an invented future noon',await page.evaluate(before=>{
      const r=getState().bodyweights.find(x=>x.w===72.3);return r && r.unit==='kg' && r.date>=before && r.date<=Date.now();},before));
    await progress(page);await page.evaluate(()=>{window.__reportState=JSON.stringify(getState());window.__reportDisk=localStorage.getItem(STORE_KEY);});
    await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelReport"]');
    await click(page,'#sheetHost [data-act="openIntelReport"][data-a1="month"]');
    let value=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]'),r=intelligencePeriodReport(getState(),'month',Date.now());
      return {text:d.textContent,warning:t('intel.reportCalendarIntro'),pressed:d.querySelector('[data-a1="month"]').getAttribute('aria-pressed'),
        weight:r.bodyweight,start:dateKey(r.start),prior:dateKey(r.priorStart),state:JSON.stringify(getState())===window.__reportState,
        disk:localStorage.getItem(STORE_KEY)===window.__reportDisk};});
    check('the calendar month shows actual boundaries and explains unequal elapsed periods without writes',
      value.pressed==='true' && value.text.includes(value.warning) && value.text.includes(value.start) && value.text.includes(value.prior) &&
      value.weight.current.w===72.3 && value.weight.previous.w===68 && value.state && value.disk,JSON.stringify(value));
    await page.focus('#sheetHost [data-intel-report="bodyweight"] > summary');await page.keyboard.press('Enter');
    value=await page.evaluate(()=>{const d=document.querySelector('[data-intel-report="bodyweight"]');return {open:d.open,text:d.textContent,note:t('intel.reportWeightNote')};});
    check('the optional weight disclosure is keyboard-operable and distinguishes bodyweight from muscle mass',
      value.open && /72\.3\s*kg/.test(value.text) && /68\s*kg/.test(value.text) && value.text.includes(value.note),JSON.stringify(value));
    await click(page,'#sheetHost [data-act="openIntelReport"][data-a1="quarter"]');
    check('the quarter button updates the selected calendar boundaries and accessible pressed states',await page.evaluate(()=>{
      const d=document.querySelector('#sheetHost [role="dialog"]'),r=intelligencePeriodReport(getState(),'quarter',Date.now());
      return d.querySelector('[data-a1="quarter"]').getAttribute('aria-pressed')==='true' &&
        d.querySelector('[data-a1="month"]').getAttribute('aria-pressed')==='false' && d.textContent.includes(dateKey(r.start)) &&
        d.textContent.includes(dateKey(r.priorStart));}));
    await page.keyboard.press('Escape');
    check('Escape after changing calendar periods returns focus to the original report trigger',await page.evaluate(()=>
      !document.querySelector('#sheetHost [role="dialog"]') && document.activeElement?.dataset.act==='openIntelReport'));
    await page.evaluate(()=>{
      const s=getState();window.__weightBackup=JSON.stringify(s.bodyweights);s.bodyweights[s.bodyweights.length-1].unit='lb';saveState();go('progress');
      document.querySelector('[data-remember="progress-intelligence"]').open=true;
    });
    await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelReport"]');
    await click(page,'#sheetHost [data-act="openIntelReport"][data-a1="month"]');
    await click(page,'#sheetHost [data-intel-report="bodyweight"] > summary');
    check('a mismatched latest weight is withheld, not silently relabelled',await page.evaluate(()=>{
      const r=intelligencePeriodReport(getState(),'month',Date.now()),d=document.querySelector('[data-intel-report="bodyweight"]');
      return !r.bodyweight.current && r.bodyweight.withheld===1 && d.textContent.includes(t('intel.reportWeightWithheld',{n:1})) &&
        d.textContent.includes(t('intel.reportWeightPrevious',{before:68,unit:'kg',beforeDate:dateKey(r.bodyweight.previous.date)}));}));
    await close(page);await page.evaluate(()=>{
      const s=getState(),now=Date.now();s.bodyweights=[{id:'duplicate',date:now-20000,w:70,unit:'kg'},
        {id:'duplicate',date:now-10000,w:71,unit:'kg'}];saveState();go('progress');document.querySelector('[data-remember="progress-weight"]').open=true;
    });
    await click(page,'[data-remember="progress-weight"] .chip[data-act="openSheet"][data-a1="bw"]');
    await click(page,'#sheetHost [data-act="removeBodyweightRow"][data-a1="1"]');
    check('removing one imported duplicate-ID weight preserves the other',await page.evaluate(()=>
      getState().bodyweights.length===1 && getState().bodyweights[0].w===70));
    await close(page);await page.evaluate(()=>{const s=getState();s.bodyweights=JSON.parse(window.__weightBackup);saveState();});
    for(const theme of ['dark','paper'])for(const lang of ['en','fr','es','de','it','nl','ar']){
      await page.evaluate(({theme,lang})=>{setLang(lang);setDisplay('theme',theme);go('progress');
        document.querySelector('[data-remember="progress-intelligence"]').open=true;},{theme,lang});
      await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelReport"]');
      await click(page,'#sheetHost [data-act="openIntelReport"][data-a1="month"]');
      await click(page,'#sheetHost [data-intel-report="bodyweight"] > summary');
      value=await page.evaluate(()=>{const d=document.querySelector('#sheetHost [role="dialog"]'),b=d.querySelector('[data-intel-report="bodyweight"]');
        return {text:d.textContent,weight:b.textContent,intro:t('intel.reportCalendarIntro'),note:t('intel.reportWeightNote'),
          month:t('intel.reportmonth'),quarter:t('intel.reportquarter'),doc:document.documentElement.scrollWidth,view:innerWidth,
          width:d.scrollWidth,client:d.clientWidth,dir:document.documentElement.dir,labelled:!!d.getAttribute('aria-label')};});
      check(theme+' / '+lang+': calendar and optional weight disclosure fit and are translated',
        value.text.includes(value.intro) && value.text.includes(value.month) && value.text.includes(value.quarter) && value.weight.includes(value.note) &&
        value.doc<=value.view && value.width<=value.client+1 && value.labelled && (lang==='ar'?value.dir==='rtl':value.dir!=='rtl'),JSON.stringify(value));
      if(process.env.ANCESTOR_CALENDAR_SCREENS==='1' && theme==='paper' && lang==='fr')
        await page.screenshot({path:'/tmp/ancestor-v55-calendar-paper-fr.png'});
      await close(page);
    }
    await page.evaluate(()=>{setLang('en');setDisplay('theme','dark');go('progress');document.querySelector('[data-remember="progress-intelligence"]').open=true;});
    await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelReport"]');
    await click(page,'#sheetHost [data-act="openIntelReport"][data-a1="month"]');
    await click(page,'#sheetHost [data-intel-report="bodyweight"] > summary');await page.evaluate(axe.source);
    value=await page.evaluate(async()=>{const r=await axe.run('#sheetHost [role="dialog"]',{resultTypes:['violations']});
      return r.violations.map(x=>({id:x.id,nodes:x.nodes.length}));});
    check('the expanded calendar report has no automated axe violations',value.length===0,JSON.stringify(value));
    if(process.env.ANCESTOR_CALENDAR_SCREENS==='1') await page.screenshot({path:'/tmp/ancestor-v55-calendar-dark.png'});
    await close(page);
    if(!target){
      await page.evaluate(async()=>navigator.serviceWorker.ready);
      await page.waitForFunction(async()=>{const c=await caches.open('ancestor-'+APP_BUILD);return !!(await c.match('./js/ui/intelligence.js'));},{timeout:30000});
    }
    await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await progress(page);await click(page,'[data-remember="progress-intelligence"] [data-act="openIntelReport"]');
    await click(page,'#sheetHost [data-act="openIntelReport"][data-a1="month"]');await click(page,'#sheetHost [data-intel-report="bodyweight"] > summary');
    check('the calendar report and recorded weigh-ins remain available offline',await page.evaluate(()=>{
      const r=intelligencePeriodReport(getState(),'month',Date.now()),d=document.querySelector('[data-intel-report="bodyweight"]');
      return r.bodyweight.current?.w===72.3 && r.bodyweight.previous?.w===68 && d.textContent.includes(t('intel.reportWeightNote'));}));
    check('the full calendar journey produces no uncaught browser errors',errors.length===0,errors.join('; '));
    await ctx.close();
  }finally{await browser.close();if(server)await new Promise(r=>server.close(r));}
  console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
