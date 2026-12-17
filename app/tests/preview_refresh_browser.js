/* A same-cache preview can be opened while development is in progress.
   Simulate a stale build on the same origin, change the service-worker bytes,
   and verify the existing cache is refreshed without rewriting the user's log. */
const fs=require('fs'),path=require('path'),http=require('http'),puppeteer=require('puppeteer');
const ROOT=path.resolve(__dirname,'..');let old=true,passed=0,failed=0;const errors=[];
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
  '.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png',
  '.jpg':'image/jpeg','.glb':'model/gltf-binary'};
const server=http.createServer((req,res)=>{
  let name;try{name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch(e){res.writeHead(400).end();return;}
  const file=path.resolve(ROOT,name==='/'?'index.html':'.'+name);
  if(!file.startsWith(ROOT+path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()){res.writeHead(404).end();return;}
  let data=fs.readFileSync(file);
  if(old && name==='/sw.js') data=Buffer.concat([data,Buffer.from('\n// Synthetic earlier preview build.\n')]);
  if(old && name==='/js/i18n/intelligence.js') data=Buffer.concat([data,Buffer.from('\nwindow.__stalePreviewAsset=true;\n')]);
  res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream',
    'Content-Length':data.length,'Cache-Control':'no-store'});res.end(data);
});
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const browser=await puppeteer.launch({headless:true,args:['--no-sandbox','--disable-setuid-sandbox',
    '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const ctx=await browser.createBrowserContext(),page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
    const url=`http://127.0.0.1:${server.address().port}/`;
    await page.goto(url,{waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    await page.evaluate(async()=>{chooseLang('en');finishOnboarding();const s=getState();
      s.sessions=[{id:'preview-saved',date:Date.now()-86400000,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:45,r:8}]}]}];
      saveState();await navigator.serviceWorker.ready;});
    await page.waitForFunction(async()=>{const c=await caches.open('ancestor-'+APP_BUILD),r=await c.match('./js/i18n/intelligence.js');
      return r && (await r.text()).includes('__stalePreviewAsset');},{timeout:45000});
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot') && !!navigator.serviceWorker.controller);
    check('the earlier preview is actually running a cached stale asset',await page.evaluate(()=>window.__stalePreviewAsset===true));
    check('the earlier preview has a saved workout before updating',await page.evaluate(()=>
      getState().sessions[0]?.id==='preview-saved' && getState().sessions[0]?.exercises[0].sets[0].w===45));
    old=false;
    await page.evaluate(async()=>{const r=await navigator.serviceWorker.ready;await r.update();});
    await page.waitForFunction(()=>!document.getElementById('updateFlag').hidden,{timeout:45000});
    check('a changed worker announces the same-cache preview update without forcing a reload',await page.evaluate(()=>
      window.__stalePreviewAsset===true && !document.getElementById('updateFlag').hidden));
    await page.waitForFunction(async()=>{const c=await caches.open('ancestor-'+APP_BUILD),r=await c.match('./js/i18n/intelligence.js');
      return r && !(await r.text()).includes('__stalePreviewAsset');},{timeout:45000});
    await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    check('reloading runs the refreshed asset and keeps the saved workout',await page.evaluate(()=>
      !window.__stalePreviewAsset && getState().sessions[0]?.id==='preview-saved' &&
      getState().sessions[0]?.exercises[0].sets[0].w===45 && typeof openIntelLighter==='function'));
    await page.setOfflineMode(true);await page.reload({waitUntil:'load'});await page.waitForFunction(()=>!document.getElementById('appBoot'));
    check('the refreshed preview and the preserved log also open offline',await page.evaluate(()=>
      !window.__stalePreviewAsset && getState().sessions[0]?.id==='preview-saved' && typeof openIntelLighter==='function'));
    check('the preview refresh raised no uncaught browser errors',errors.length===0,errors.join('; '));
    await ctx.close();
  }finally{await browser.close();await new Promise(r=>server.close(r));}
  console.log(`\n${passed} passed, ${failed} failed`);if(failed)process.exitCode=1;
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
