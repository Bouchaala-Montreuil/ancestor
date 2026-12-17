/* Calendar reports and optional bodyweight provenance using synthetic data. */
const fs=require('fs'),path=require('path'),{JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..');let passed=0,failed=0;
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
html=html.replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,p)=>'<style>'+fs.readFileSync(path.join(root,p),'utf8')+'</style>');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(_,p)=>'<script>'+fs.readFileSync(path.join(root,p),'utf8')+'</script>');
const vc=new VirtualConsole(),errors=[];vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/index.html',virtualConsole:vc});
const w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;w.boot();w.chooseLang('en');w.finishOnboarding();
const D=86400000,H=3600000,now=+new Date('2026-10-30T12:00:00');
const clone=x=>JSON.parse(JSON.stringify(x));
const state=()=>{const s=w.defaultState();s.profile.unit='kg';s.profile.shiftType='none';return s;};
function ok(condition,name){check(name,condition);}
const stamp=s=>w.fromLocalInput(s), key=w.dateKey;
{
  const at=stamp('2024-03-15T12:00'),m=w.intelligenceReportWindow('month',at),q=w.intelligenceReportWindow('quarter',at);
  ok(key(m.start)==='2024-03-01' && key(m.priorStart)==='2024-02-01','March compares against leap-year February');
  ok(key(q.start)==='2024-01-01' && key(q.priorStart)==='2023-10-01','Q1 compares against the previous calendar-year Q4');
  const jan=w.intelligenceReportWindow('month',stamp('2025-01-01T00:00'));
  ok(key(jan.start)==='2025-01-01' && key(jan.priorStart)==='2024-12-01','January crosses the year boundary');
  const quarter=w.intelligenceReportWindow('quarter',stamp('2025-11-20T12:00'));
  ok(key(quarter.start)==='2025-10-01' && key(quarter.priorStart)==='2025-07-01','Q4 starts in October and follows Q3');
  ok(w.intelligenceReportWindow('year',at)===null && w.intelligenceReportWindow('quarter',Infinity)===null,'invalid periods and dates are rejected');
  for(const n of [30,90]){
    const r=w.intelligenceReportWindow(n,at),start=w.addDays(w.startOfDay(at),1-n);
    ok(r.start===start && r.priorStart===w.addDays(start,-n),'rolling '+n+'-day windows remain unchanged');
  }
}
{
  const at=stamp('2024-03-15T12:00'),start=stamp('2024-03-01T00:00'),prior=stamp('2024-02-01T00:00'),s=state();
  const session=(id,date,wgt)=>({id,date,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:wgt,r:8}]}]});
  s.sessions=[session('older',prior-1,30),session('prior-first',prior,40),session('prior-last',start-1,50),
    session('current-first',start,60),session('now',at,65),session('future',at+1,200)];
  s.intelligence.measurements=[{site:'arm',side:'left',cm:31,date:start-1},
    {site:'arm',side:'left',cm:32,date:at},{site:'arm',side:'left',cm:60,date:at+1}];
  s.bodyweights=[{id:'p0',date:prior,w:70,unit:'kg'},{id:'p',date:start-1,w:71,unit:'kg'},
    {id:'c0',date:start,w:72,unit:'kg'},{id:'c',date:at,w:73,unit:'kg'},
    {id:'f',date:at+0.5,w:99,unit:'kg'},{id:'undated',w:80,unit:'kg'}];
  s.feelings=[{date:at,fatigue:1},{date:at+0.5,fatigue:3}];
  const before=JSON.stringify(s),r=w.intelligencePeriodReport(s,'month',at);
  ok(r.start===start && r.priorStart===prior && r.current.sessions===2 && r.previous.sessions===2,'calendar counts honor inclusive now and half-open period boundaries');
  ok(r.current.sets===2 && r.previous.sets===2 && r.strength[0].current.set.w===65 && r.strength[0].previous.set.w===50,
    'calendar strength and set counts use actual eligible period records');
  ok(r.measurements[0].current.cm===32 && r.measurements[0].previous.cm===31,'calendar measurements remain separate from performance');
  ok(r.bodyweight.current.w===73 && r.bodyweight.previous.w===71 && r.bodyweight.undated===1 && !r.bodyweight.withheld,
    'calendar bodyweight uses latest recorded units and flags undated entries');
  ok(r.fatigue.n===1 && r.fatigue.high===0,'fractional timestamps just after now remain future data');
  ok(JSON.stringify(s)===before,'calendar reports do not edit any records');
  const q=w.intelligencePeriodReport(s,'quarter',at);
  ok(q.bodyweight.current.w===73 && !q.bodyweight.previous,'calendar quarter does not treat the same-quarter weight as prior');
  const changed=clone(s);changed.bodyweights=changed.bodyweights.filter(x=>x.id!=='c');
  changed.bodyweights.push({id:'no-unit',date:at,w:74});
  let bw=w.intelligencePeriodReport(changed,'month',at).bodyweight;
  ok(!bw.current && bw.previous.w===71 && bw.withheld===1,'a unit-unknown latest weigh-in is withheld instead of falling back');
  changed.bodyweights.find(x=>x.id==='no-unit').unit='lb';bw=w.intelligencePeriodReport(changed,'month',at).bodyweight;
  ok(!bw.current && bw.withheld===1,'a mismatched recorded unit is not silently relabelled');
  changed.bodyweights.find(x=>x.id==='no-unit').unit='kg';changed.bodyweights.push({id:'dupe',date:at,w:75,unit:'kg'});
  bw=w.intelligencePeriodReport(changed,'month',at).bodyweight;
  ok(!bw.current && bw.withheld===1,'duplicate latest timestamps are ambiguous even with matching units');
  changed.bodyweights=changed.bodyweights.filter(x=>x.id!=='dupe');changed.bodyweights.find(x=>x.id==='no-unit').w=NaN;
  bw=w.intelligencePeriodReport(changed,'month',at).bodyweight;
  ok(!bw.current && bw.withheld===1,'an invalid latest value cannot be replaced by a favourable earlier one');
  changed.bodyweights=clone(s.bodyweights);changed.bodyweights.find(x=>x.id==='p').unit='lb';
  bw=w.intelligencePeriodReport(changed,'month',at).bodyweight;
  ok(bw.current.w===73 && !bw.previous && bw.withheld===1,'a mismatched previous unit withholds only that period');
  changed.profile.unit=null;bw=w.intelligencePeriodReport(changed,'month',at).bodyweight;
  ok(!bw.current && !bw.previous && bw.withheld===2,'an unknown current display unit withholds both weigh-ins');
  const none=w.intelligencePeriodReport(state(),'month',at).bodyweight;
  ok(!none.current && !none.previous && !none.withheld && !none.undated,'bodyweight is optional and never invented');
}
{
  const s=state();s.profile.unit='kg';s.bodyweights=[
    {date:now-D,w:80,unit:'kg'},{date:now-2*D,w:180,unit:'lb'},
    {date:now-3*D,w:70},{date:now-4*D,w:99,unit:'unknown'}];
  w.convertStateUnits(s,'lb');
  ok(s.bodyweights[0].unit==='lb' && Math.abs(s.bodyweights[0].w-w.convertWeight(80,'kg','lb'))<1e-9,
    'a matching stamped weigh-in is converted and its unit is updated');
  ok(s.bodyweights[1].w===180 && s.bodyweights[1].unit==='lb','a conflicting explicit unit is preserved, not converted twice');
  ok(!Object.hasOwn(s.bodyweights[2],'unit') && Math.abs(s.bodyweights[2].w-w.convertWeight(70,'kg','lb'))<1e-9,
    'a legacy conversion does not invent missing unit provenance');
  ok(s.bodyweights[3].w===99 && s.bodyweights[3].unit==='unknown','an invalid explicit unit is preserved without conversion');
  const actual=w.getState();actual.profile.unit='kg';actual.bodyweights=[];
  const added=w.addBodyweight(77.3,now-D);
  ok(added && added.unit==='kg' && added.w===77.3 && added.date===now-D,'new optional weigh-ins save their actual entry unit');
  actual.profile.unit='lb';const next=w.addBodyweight(165,now);
  ok(next && next.unit==='lb' && next.w===165,'new weigh-ins follow the unit in use at entry time');
  const current=Date.now(),matching={id:'same',date:current-3*D,w:70,unit:'kg'},
    legacy={id:'same',date:current-2*D,w:71},mismatched={id:'m',date:current-D,w:180,unit:'lb'},
    future={id:'future',date:current+D,w:100,unit:'kg'};
  actual.profile.unit='kg';actual.bodyweights=[matching,legacy,mismatched,future];
  const panel=w.bodyweightTrendPanel(actual);
  ok(panel.includes(w.t('intel.weightTrendAssumed')) && panel.includes(w.t('intel.weightTrendExcluded',{n:2})) &&
    !panel.includes('180 kg'),'the existing chart warns about assumed legacy units and excludes conflicting/future records');
  ok(w.latestUsableBodyweight(actual,current)===71,'a future or incompatible weigh-in cannot become the current profile weight');
  actual.bodyweights.push({id:'tied',date:legacy.date,w:72,unit:'kg'});
  ok(w.latestUsableBodyweight(actual,current)===null,'a tied latest timestamp does not choose a profile weight arbitrarily');
  actual.bodyweights=[matching,legacy,mismatched];w.openSheet('bw');
  const sheet=w.document.querySelector('#sheetHost [role="dialog"]');
  ok(sheet.textContent.includes('180 lb') && sheet.textContent.includes(w.t('intel.weightUnitUnknown')),
    'history retains and labels actual or unknown units rather than relabelling them');
  ok(sheet.querySelectorAll('[data-act="removeBodyweightRow"]').length===3,'each individual weight record has an indexed removal control');
  w.removeBodyweightRow(1);
  ok(actual.bodyweights.length===2 && actual.bodyweights[0]===matching && actual.bodyweights[1]===mismatched,
    'removing one duplicate-ID weigh-in preserves the other record');
  w.closeSheet();actual.bodyweights=[];w.openSheet('bw');
  w.document.getElementById('bw_v').value='75';
  w.document.getElementById('bw_d').value=key(w.addDays(w.startOfDay(Date.now()),1));
  w.saveBodyweightSheet();
  ok(actual.bodyweights.length===0 && !!w.document.getElementById('bw_d'),'a future date is refused without closing the form or changing the log');
  w.document.getElementById('bw_d').value=key(Date.now());const before=Date.now();w.saveBodyweightSheet();const after=Date.now();
  ok(actual.bodyweights.length===1 && actual.bodyweights[0].date>=before && actual.bodyweights[0].date<=after && actual.bodyweights[0].unit==='kg',
    'a weigh-in entered today stores the actual entry time and current unit');
}
for(const lang of ['en','fr','es','de','it','nl','ar']){
  w.setLang(lang);
  for(const keyName of ['reportmonth','reportquarter','reportCalendarIntro','reportWeightNote','reportWeightPair','reportWeightCurrent',
    'reportWeightPrevious','reportWeightEmpty','reportWeightWithheld','reportWeightUndated','weightTrendAssumed','weightTrendExcluded','weightTrendNone','weightUnitUnknown']){
    const raw=w.eval('T['+JSON.stringify(lang)+']["intel."+'+JSON.stringify(keyName)+']');
    const en=w.eval('T.en["intel."+'+JSON.stringify(keyName)+']');
    const tokens=x=>[...(x.match(/\{[^{}]+\}/g)||[])].sort().join(',');
    ok(typeof raw==='string' && !!raw.trim() && tokens(raw)===tokens(en),lang+' '+keyName+' translated with matching placeholders');
  }
}
w.setLang('en');ok(errors.length===0,'no uncaught JSDOM errors');
console.log('calendar reports: '+passed+' passed, '+failed+' failed');dom.window.close();if(failed)process.exitCode=1;
