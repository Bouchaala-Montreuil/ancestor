/* Real-Chromium notice journeys. ANCESTOR_TEST_TARGET may be an HTTP PWA or
   the standalone file; the default is the modular file:// app. */
const path = require('path');
const fs = require('fs'), os = require('os'), zlib = require('zlib');
const { pathToFileURL } = require('url');
const puppeteer = require('puppeteer');
const target = process.env.ANCESTOR_TEST_TARGET || path.resolve(__dirname, '../index.html');
const url = /^https?:\/\//.test(target) ? target : pathToFileURL(path.resolve(target)).href;
let passed = 0, failed = 0; const errors = [];
function check(name, ok, detail){
  if(ok){ passed++; console.log('  PASS  ' + name); }
  else { failed++; console.error('  FAIL  ' + name + (detail ? ' — ' + detail : '')); }
}
async function click(page, selector){
  const el = await page.waitForSelector(selector, {visible:true});
  await el.evaluate(node => node.scrollIntoView({block:'center',inline:'nearest'}));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await el.click();
}
(async function(){
  const browser = await puppeteer.launch({headless:true,
    args:['--no-sandbox','--disable-setuid-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage();
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.setViewport({width:390,height:844,deviceScaleFactor:1});
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
    await page.goto(url,{waitUntil:'load'});
    await page.waitForFunction(() => !document.getElementById('appBoot'));
    await page.evaluate(() => {chooseLang('en');finishOnboarding();});
    await click(page,'#nav [data-nav="profile"]');
    await click(page,'[data-remember="profile-data"] > summary');
    check('Me → Data exposes the third-party notice disclosure',
      await page.evaluate(()=>document.querySelector('[data-third-party-notices] > summary')?.textContent === t('about.thirdParty')));
    await click(page,'[data-third-party-notices] > summary');
    let state = await page.evaluate(()=>({open:document.querySelector('[data-third-party-notices]').open,
      text:document.querySelector('.license-text').textContent}));
    check('opening the disclosure shows complete font and software terms and anatomy attribution',
      state.open && /Copyright © 2010-2026 three\.js authors/.test(state.text) &&
      /Copyright \(c\) 2016-2026 Arseny Kapoulkine/.test(state.text) &&
      /SIL OPEN FONT LICENSE Version 1\.1/.test(state.text) && /creativecommons\.org\/licenses\/by-sa\/4\.0/.test(state.text));
    await page.focus('[data-third-party-notices] > summary');
    await page.keyboard.press('Enter');
    check('the disclosure can be closed with the keyboard',await page.evaluate(()=>!document.querySelector('[data-third-party-notices]').open));
    await page.keyboard.press('Enter');
    check('the disclosure can be reopened with the keyboard',await page.evaluate(()=>document.querySelector('[data-third-party-notices]').open));

    await page.setViewport({width:320,height:760,deviceScaleFactor:1});
    for(const theme of ['dark','paper']){
      await page.evaluate(t=>setDisplay('theme',t),theme);
      for(const lang of ['en','fr','es','de','it','nl','ar']){
        state = await page.evaluate(l=>{
          switchLang(l);
          const data = document.querySelector('[data-remember="profile-data"]'); data.open = true;
          const details = document.querySelector('[data-third-party-notices]'); details.open = true;
          const pre = details.querySelector('pre'), label = details.querySelector('summary');
          return {label:label.textContent,expected:t('about.thirdParty'),lang:pre.lang,dir:pre.dir,
            docOverflow:document.documentElement.scrollWidth-innerWidth, preOverflow:pre.scrollWidth-pre.clientWidth,
            correctDir:document.documentElement.dir === (l==='ar'?'rtl':'ltr'),
            text:pre.textContent, theme:document.documentElement.dataset.theme || 'dark'};
        },lang);
        check(theme+' / '+lang+': translated disclosure and readable original notices fit at 320px',
          state.label===state.expected && state.lang==='en' && state.dir==='ltr' && state.correctDir &&
          state.docOverflow<=0 && state.preOverflow<=0 && state.theme===theme &&
          state.text.includes('three.js authors') && state.text.includes('SIL OPEN FONT LICENSE'),
          JSON.stringify({label:state.label,theme:state.theme,docOverflow:state.docOverflow,preOverflow:state.preOverflow,dir:state.dir}));
      }
    }

    // HTTP runs must use the currently installed cache, not the network; the
    // standalone file has no service worker and is already self-contained.
    if(/^https?:/.test(url)){
      await page.waitForFunction(async()=>{
        if(!('serviceWorker' in navigator)) return false;
        await navigator.serviceWorker.ready;
        const name='ancestor-'+APP_BUILD, names=await caches.keys();
        if(!names.includes(name)) return false;
        const cache=await caches.open(name);
        return !!(await cache.match('./index.html')) && !!(await cache.match('./js/ui/screens.js')) &&
               !!(await cache.match('./js/vendor/three-bundle.js'));
      },{timeout:30000});
    }
    await page.setOfflineMode(true);
    await page.reload({waitUntil:'load'});
    await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(()=>go('profile'));
    await page.waitForSelector('[data-remember="profile-data"] > summary');
    await click(page,'[data-remember="profile-data"] > summary');
    await click(page,'[data-third-party-notices] > summary');
    state=await page.evaluate(()=>({open:document.querySelector('[data-third-party-notices]').open,
      text:document.querySelector('.license-text').textContent,version:APP_BUILD}));
    check('the current notices remain readable after an offline reload',
      state.open && /three\.js authors/.test(state.text) && /Arseny Kapoulkine/.test(state.text) &&
      /SIL OPEN FONT LICENSE/.test(state.text) && /BodyParts3D/.test(state.text),state.version);
    await page.setOfflineMode(false);
    /* A syntactically valid but changed gzip must not run under the original
       standalone CSP. Use separate pages: the broken app is intentional. */
    if(!/^https?:\/\//.test(target) && fs.existsSync(target)){
      const original=fs.readFileSync(target,'utf8');
      if(original.includes('data-source="js/engine/intelligence.js"')){
        const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ancestor-csp-packed-'));
        try{
          for(const [file,name] of [['js/i18n/acc.js','TA'],['js/i18n/science.js','TSC'],['js/i18n/science2.js','TSC2'],['js/i18n/modes.js','WORKOUT_SAFETY'],['js/data/evidence.js','evidenceFor'],
            ['js/engine/intelligence.js','intelligenceSideStudy'],['js/ui/intelligence.js','openIntelSides'],
            ['js/ui/science.js','personalBlock']]){
            const re=new RegExp('(<script type="text/plain" id="[^"]+" data-source="'+file.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'">)([^<]+)(</script>)');
            const match=original.match(re);
            if(!match) throw new Error('missing packed payload '+file);
            const text=zlib.gunzipSync(Buffer.from(match[2],'base64')).toString('utf8')+'\nwindow.__packedTamper = true;\n';
            const altered=zlib.gzipSync(Buffer.from(text)).toString('base64');
            const brokenFile=path.join(dir,'broken.html');
            fs.writeFileSync(brokenFile,original.replace(re,(_,a,_b,c)=>a+altered+c));
            const broken=await ctx.newPage();
            await broken.evaluateOnNewDocument(()=>{
              window.__packedViolations=[];
              document.addEventListener('securitypolicyviolation',e=>window.__packedViolations.push(e.effectiveDirective));
            });
            await broken.goto(pathToFileURL(brokenFile).href,{waitUntil:'load',timeout:45000});
            await broken.waitForFunction(()=>window.__packedViolations?.length>0,{timeout:10000});
            const result=await broken.evaluate(n=>({executed:!!window.__packedTamper,
              defined:n==='TA' ? typeof TA : n==='TSC' ? typeof TSC : n==='TSC2' ? typeof TSC2 : typeof window[n], violations:window.__packedViolations}),name);
            check(file+': Chromium CSP blocks a changed compressed script',!result.executed && result.defined==='undefined' &&
              result.violations.some(x=>x.startsWith('script-src')),JSON.stringify(result));
            await broken.close();
          }
        } finally { fs.rmSync(dir,{recursive:true,force:true}); }
      }
    }
    check('no uncaught browser errors during the notice journeys',errors.length===0,errors.join('; '));
  } finally { await ctx.close(); await browser.close(); }
  console.log('\n'+passed+' passed, '+failed+' failed');
  if(failed) process.exitCode = 1;
})().catch(error=>{console.error(error.stack||error);process.exitCode = 1;});
