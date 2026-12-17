/* Exploratory set-volume/strength patterns, using only synthetic records.
   These tests do not establish biological, clinical or predictive validity. */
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
function volumeFixture(){
  const s=state(),today=w.startOfDay(now),monday=w.addDays(today,-((new Date(today).getDay()+6)%7)),first=w.addDays(monday,-28*7);
  let load=50;
  for(let i=0;i<28;i++){
    if(i>0)load*=i<9?1.005:i<18?1.02:1.025;
    const start=w.addDays(first,i*7),date=start+10*H,n=i<9?2:i<18?4:6;
    s.sessions.push({id:'volume-'+i,date,startedAt:date-H,planId:'A',loadUnit:'kg',exercises:[
      {id:'bb-bench',sets:[{w:load,r:8,rir:2}]},
      {id:'db-fly',sets:Array.from({length:n-1},()=>({w:10,r:10,rir:2}))}
    ]});
  }
  return s;
}
function study(s){ return w.intelligenceVolumeStudy(s,'bb-bench',now,undefined,1); }
function median(values){ values=values.slice().sort((a,b)=>a-b); return values[Math.floor(values.length/2)]; }
function assertNonoverlap(shape,label){
  const weeks=shape.items.flatMap(item=>item.weeks).slice().sort((a,b)=>a.baseline.date-b.baseline.date);
  ok(weeks.length===9,label+' has exactly nine selected windows');
  ok(weeks.every((week,i)=>!i || week.baseline.date>weeks[i-1].outcome.date),label+' has strictly non-overlapping windows');
  ok(new Set(weeks.map(week=>week.start)).size===weeks.length,label+' uses each exposure week once');
}
function signature(shape){ return shape.items.map(x=>[x.sets,x.weeks.map(week=>week.start)]); }

{
  const s=volumeFixture(),snapshot=JSON.stringify(s),z=study(s),shape=z.shape;
  ok(z.observations.length===26,'integration builds actual observations from the 26 completed weeks');
  ok(JSON.stringify(z.groups.map(g=>g.sets))==='[2,4,6]','integration groups real weekly primary-set totals');
  ok(shape.status==='flatter' && z.selectedDays===1 && shape.min===3,'rising and less steep selected medians yield only an exploratory flatter pattern');
  ok(JSON.stringify(shape.items.map(x=>x.sets))==='[2,4,6]','lowest, lower-middle and highest eligible totals are reported');
  assertNonoverlap(shape,'integrated shape');
  shape.items.forEach(item=>{
    ok(item.weeks.length===3,'three windows are reported for total '+item.sets);
    ok(item.median===median(item.weeks.map(x=>x.change)),'selected-subset median is derived from the displayed windows for '+item.sets);
    item.weeks.forEach(week=>ok(w.intelligenceVolumeShapeSource(s,'bb-bench',z.muscle,z.unit,week),'each selected window independently rechecks its actual sources'));
  });
  ok(JSON.stringify(s)===snapshot,'integration is read-only');
  ok(JSON.stringify(signature(study(s).shape))===JSON.stringify(signature(shape)),'selection is deterministic');
  const noGroup=study(s).shape.items[0].weeks[0];
  ok(w.intelligenceVolumeShapeSource(s,'bb-bench',z.muscle,z.unit,noGroup),'a valid selected source passes');
  const future=clone(s),same=future.sessions.find(x=>x.date===noGroup.baseline.date);
  future.sessions.push(Object.assign({},clone(same),{date:now+H,startedAt:now}));
  ok(JSON.stringify(signature(study(future).shape))===JSON.stringify(signature(shape)),
    'a known future duplicate session ID cannot contaminate an earlier as-of shape');
  const earlier=clone(s),later=earlier.sessions.find(x=>x.date===noGroup.baseline.date);
  earlier.sessions.push(Object.assign({},clone(later),{date:now-H,startedAt:now-2*H}));
  ok(JSON.stringify(signature(study(earlier).shape))!==JSON.stringify(signature(shape)),
    'an already-recorded duplicate session ID still withholds its ambiguous source');
}
{
  const s=volumeFixture(),z=study(s),groups=clone(z.groups);
  const unchanged=w.intelligenceVolumeShape(groups,1,()=>true);
  const signatureBefore=JSON.stringify(signature(unchanged));
  groups.forEach((g,i)=>g.weeks.forEach((week,j)=>{week.change=(i*11+j*17)-40;}));
  const changed=w.intelligenceVolumeShape(groups,1,()=>true);
  ok(JSON.stringify(signature(changed))===signatureBefore,'selection does not depend on the observed change values');
  groups.forEach((g,i)=>g.weeks.forEach(week=>{week.change=[0,2,6][i];}));
  ok(w.intelligenceVolumeShape(groups,1,()=>true).status==='other','a steeper high-total slope is not labelled flatter');
  groups.forEach((g,i)=>g.weeks.forEach(week=>{week.change=[0,3,2][i];}));
  ok(w.intelligenceVolumeShape(groups,1,()=>true).status==='other','a decreasing high-total median is not labelled a rising flatter pattern');
  groups.forEach((g,i)=>g.weeks.forEach(week=>{week.change=[0,4,8][i];}));
  ok(w.intelligenceVolumeShape(groups,1,()=>true).status==='other','equal slopes do not count as a flatter pattern');
  ok(w.intelligenceVolumeShape(groups.slice(0,2),1,()=>true).status==='insufficient','two distinct totals cannot define three levels');
  const tooFew=clone(groups);tooFew[0].weeks=tooFew[0].weeks.slice(0,2);
  ok(w.intelligenceVolumeShape(tooFew,1,()=>true).status==='insufficient','fewer than three observations at a level are insufficient');
  ok(w.intelligenceVolumeShape(groups,1,()=>false).status==='insufficient','unverifiable sources cannot enter the subset');
  const overlap=clone(groups);overlap.forEach(g=>g.weeks.forEach(week=>{week.baseline.date=1;week.outcome.date=2;}));
  ok(w.intelligenceVolumeShape(overlap,1,()=>true).status==='insufficient','nine overlapping windows cannot satisfy the threshold');
  const invalid=clone(groups);invalid[0].weeks.forEach(week=>{week.change=NaN;});
  ok(w.intelligenceVolumeShape(invalid,1,()=>true).status==='insufficient','non-finite changes are not outcomes');
  ok(w.intelligenceVolumeStudy(s,'not-an-exercise',now)===null,'unknown exercises do not produce a pattern');
  ok(w.intelligenceVolumeStudy(s,'bb-bench',now,undefined,7).selectedDays===1,'an unavailable requested stratum falls back to the disclosed available stratum');
}
/* The selector must backtrack, not simply accept the first locally available
   window. Check existence against an independent bounded brute-force search. */
{
  let seed=1987,feasible=0,infeasible=0;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed>>>8;};
  const monday=w.addDays(w.startOfDay(now),-((new Date(now).getDay()+6)%7)),first=w.addDays(monday,-80*7);
  for(let trial=0;trial<30;trial++){
    const groups=[2,4,6].map(sets=>({sets,weeks:[]})),all=[];let offset=0;
    for(let i=0;i<12;i++){
      const g=i%3,start=w.addDays(first,offset*7),end=w.addDays(start,7);
      const before=w.addDays(start,-1-random()%6)+10*H,after=w.addDays(end,random()%6)+10*H;
      const week={start,end,days:1,sets:groups[g].sets,baseline:{date:before},outcome:{date:after},change:g};
      groups[g].weeks.push(week);all.push({g,start:before,end:after});offset+=2+random()%2;
    }
    let exists=false;
    for(let mask=0;mask<(1<<all.length) && !exists;mask++){
      const chosen=all.filter((_,i)=>mask&(1<<i));
      if(chosen.length!==9 || [0,1,2].some(g=>chosen.filter(x=>x.g===g).length!==3))continue;
      chosen.sort((a,b)=>a.start-b.start);
      exists=chosen.every((x,i)=>!i || x.start>chosen[i-1].end);
    }
    if(exists)feasible++;else infeasible++;
    const actual=w.intelligenceVolumeShape(groups,1,()=>true);
    ok((actual.status!=='insufficient')===exists,'selector agrees with exhaustive non-overlap search, trial '+trial);
    if(actual.status!=='insufficient'){
      const weeks=actual.items.flatMap(item=>item.weeks).sort((a,b)=>a.baseline.date-b.baseline.date);
      ok(weeks.every((week,i)=>!i || week.baseline.date>weeks[i-1].outcome.date),'selected intervals do not overlap, trial '+trial);
    }
  }
  ok(feasible>0 && infeasible>0,'exhaustive fixtures include both feasible and infeasible searches');
}
/* Test the source guard independently of whether a different valid
   combination remains in the full study. Each mutation starts from real logs. */
{
  const original=volumeFixture(),originalStudy=study(original),chosen=originalStudy.shape.items[1].weeks[1];
  const exposureIndex=original.sessions.findIndex(x=>x.date>=chosen.start && x.date<chosen.end);
  const beforeIndex=original.sessions.findIndex(x=>x.date===chosen.baseline.date);
  const afterIndex=original.sessions.findIndex(x=>x.date===chosen.outcome.date);
  ok(exposureIndex>=0 && beforeIndex>=0 && afterIndex>=0,'test locates actual exposure, baseline and follow-up sessions');
  function rebound(s){
    const week=clone(chosen);
    week.baseline.set=s.sessions[beforeIndex].exercises[0].sets[0];
    week.outcome.set=s.sessions[afterIndex].exercises[0].sets[0];
    return week;
  }
  function guarded(label,mutate){
    const s=clone(original),week=rebound(s);mutate(s,week);
    ok(!w.intelligenceVolumeShapeSource(s,'bb-bench',originalStudy.muscle,originalStudy.unit,week),label);
  }
  guarded('uncommitted complete-looking primary set is excluded',(s)=>{s.sessions[exposureIndex].exercises[1].sets[0].committed=false;});
  guarded('non-boolean commit marker is excluded',(s)=>{s.sessions[exposureIndex].exercises[1].sets[0].committed='yes';});
  guarded('incomplete primary set is excluded',(s)=>{delete s.sessions[exposureIndex].exercises[1].sets[0].r;});
  guarded('malformed skipped flag is excluded',(s)=>{s.sessions[exposureIndex].exercises[1].sets[0].skipped='false';});
  guarded('malformed warmup flag is excluded',(s)=>{s.sessions[exposureIndex].exercises[1].sets[0].warmup='false';});
  guarded('invalid effort is excluded',(s)=>{s.sessions[exposureIndex].exercises[1].sets[0].rir=-1;});
  guarded('unknown exercise source is excluded',(s)=>{s.sessions[exposureIndex].exercises.push({id:'unknown',sets:[{w:5,r:5}]});});
  guarded('prototype-name exercise is unknown, not an inherited catalogue entry',(s)=>{s.sessions[exposureIndex].exercises.push({id:'toString',sets:[{w:5,r:5}]});});
  guarded('duplicate exercise entry is excluded',(s)=>{s.sessions[exposureIndex].exercises.push(clone(s.sessions[exposureIndex].exercises[1]));});
  guarded('missing exposure ID is excluded',(s)=>{delete s.sessions[exposureIndex].id;});
  guarded('duplicate session ID anywhere is excluded',(s)=>{s.sessions[0].id=s.sessions[exposureIndex].id;});
  guarded('duplicate timestamp anywhere is excluded',(s)=>{s.sessions[0].date=s.sessions[exposureIndex].date;});
  guarded('numeric-string timestamp collision with unrelated work is excluded',(s)=>{
    s.sessions[0].date=String(s.sessions[exposureIndex].date);s.sessions[0].exercises=[{id:'db-curl',sets:[{w:5,r:5}]}];
  });
  guarded('missing unit provenance is excluded',(s)=>{delete s.sessions[beforeIndex].loadUnit;});
  guarded('mismatched follow-up unit is excluded',(s)=>{s.sessions[afterIndex].loadUnit='lb';});
  guarded('non-string date is excluded',(s)=>{s.sessions[exposureIndex].date=String(s.sessions[exposureIndex].date);});
  guarded('malformed start chronology is excluded',(s)=>{s.sessions[exposureIndex].startedAt=s.sessions[exposureIndex].date+1;});
  guarded('overlapping session chronology is excluded',(s)=>{s.sessions[beforeIndex].startedAt=chosen.baseline.date-8*86400000;});
  guarded('uncertain exercise rows are excluded',(s)=>{s.sessions[exposureIndex].exercises=null;});
  guarded('mismatched primary-set total is excluded',(s,week)=>{week.sets++;});
  guarded('mismatched training-day count is excluded',(s,week)=>{week.days++;});
  guarded('mismatched exercise score is excluded',(s,week)=>{week.outcome.score++;});
  guarded('mismatched selected set is excluded',(s,week)=>{week.baseline.set=clone(week.baseline.set);week.baseline.set.w++;});
  guarded('non-Monday boundary is excluded',(s,week)=>{week.start+=86400000;});
  guarded('future or incomplete week is excluded',(s,week)=>{week.end=now+1;});
  guarded('unidentified undated activity is excluded',(s)=>{s.sessions.push({id:'undated',exercises:[{id:'missing',sets:[{w:2,r:5}]}]});});
  guarded('relevant undated activity is excluded',(s)=>{s.sessions.push({id:'undated',exercises:[{id:'bb-bench',sets:[{w:2,r:5}]}]});});
  const unrelated=clone(original);unrelated.sessions.push({id:'undated',exercises:[{id:'db-curl',sets:[{w:2,r:5}]}]});
  ok(w.intelligenceVolumeShapeSource(unrelated,'bb-bench',originalStudy.muscle,originalStudy.unit,rebound(unrelated)),'known unrelated undated exercise does not fabricate chest exposure');
  const warmup=clone(original);warmup.sessions[exposureIndex].exercises[1].sets.push({warmup:true,w:10,r:10});
  ok(w.intelligenceVolumeShapeSource(warmup,'bb-bench',originalStudy.muscle,originalStudy.unit,rebound(warmup)),'a correctly marked warm-up is not counted as a primary work set');
}
/* Explicit false markers are unperformed imports, not a new personal record
   or training exposure. Blank live drafts still use isSetComplete to log. */
{
  const ex=w.eval('EX_BY_ID["bb-bench"]'),s=state(),date=now-8*D;
  const draft={w:80,r:8,rir:2,committed:false};
  ok(w.isSetComplete(draft,ex),'a complete live draft remains eligible for the log action');
  ok(w.workingSets([draft]).length===0 && w.loggedSets([draft]).length===0 && !w.bestSetScore([draft],ex,{}),
    'an explicitly uncommitted set is not a logged or best set');
  s.sessions=[{id:'bad-import',date,startedAt:date-H,planId:'A',loadUnit:'kg',exercises:[{id:'bb-bench',sets:[draft]}]}];
  ok(!w.intelligenceRecordedSession(s.sessions[0]),'an uncommitted-only import is not a recorded session');
  ok(!w.trainingModel(s,now).exercises['bb-bench'] && !w.trainingModel(s,now).muscles.chest.last,
    'an uncommitted-only import cannot create shared muscle or exercise history');
  ok(w.exerciseHistory('bb-bench',s,now).length===0 && w.recommend(s,'bb-bench',now,{id:'bb-bench',sets:3,reps:[6,10],rir:2}).kind==='baseline',
    'an uncommitted-only import cannot create a progression baseline');
  ok(!w.lastTrainedByMuscle(s,now).chest,'an uncommitted-only import cannot create a recovery exposure');
  const source=state(),madeAt=now-D;
  source.sessions=[{id:'forecast-history',date:madeAt-3*D,startedAt:madeAt-3*D-H,planId:'A',loadUnit:'kg',
    exercises:[{id:'bb-bench',sets:[{w:60,r:8,rir:2}]}]}];
  source.sleep=[{id:'forecast-sleep',start:w.toLocalInput(madeAt-12*H),end:w.toLocalInput(madeAt-4*H)}];
  const forecast=w.intelligenceForecast(source,{id:'A',focus:['chest'],exercises:[{id:'bb-bench',sets:3,reps:[6,10],rir:2}]},madeAt,now)||{};
  forecast.id='forecast-uncommitted';s.intelligence.forecasts=[forecast];
  ok(!!w.intelligenceForecastMetadata(forecast),'forecast outcome fixture comes from real logged history and sleep');
  s.sessions[0].date=now+H;s.sessions[0].startedAt=now;
  s.sessions[0].decisionSnapshot={version:1,at:now,planId:'A',exercises:[{id:'bb-bench'}]};
  ok(w.intelligenceForecastSession(s,forecast,now+2*H)===null,'uncommitted work cannot be linked as a forecast outcome');
  s.sessions[0].exercises[0].sets=[{w:80,r:8,rir:2}];
  ok(w.intelligenceForecastSession(s,forecast,now+2*H)===s.sessions[0],'the same eligible session becomes a match only when work was logged');
  const legacy={w:60,r:8,rir:2};
  ok(w.workingSets([legacy]).length===1 && !!w.bestSetScore([legacy],ex,{}),'legacy saved sets without a commit marker remain usable');
  const malformed={w:60,r:8,committed:'false'};
  ok(!w.workingSets([malformed]).length && !w.bestSetScore([malformed],ex,{}),'non-boolean imported commit markers are not evidence');
  const malformedPlan={id:'A',exercises:[{id:'toString',sets:3,reps:[6,10],rir:2}]};
  ok(!w.validPlanSession(malformedPlan) && w.decidePlan(state(),malformedPlan,now).state==='unknown',
    'prototype-name IDs are unknown and cannot crash or validate a plan');
  ok(w.intelligenceDecisionSnapshot(state(),malformedPlan,now).exercises.length===0,
    'an unknown prototype-name exercise cannot create a prospective recommendation');
  const corrupt=state();corrupt.sessions=[{id:'unknown',date:now-H,startedAt:now-2*H,
    exercises:[{id:{toString:0},sets:[{w:10,r:8}]}]}];
  let rejected=false;try{w.prepareImport(JSON.stringify(corrupt));}catch(e){rejected=e.code==='invalid';}
  ok(rejected,'an imported object exercise ID is rejected before the existing log can be replaced');
  ok(w.intelligencePeriodReport(corrupt,30,now).unknownExercises &&
    w.intelligencePlan(corrupt,{id:'A',exercises:[{id:'bb-bench',sets:3,reps:[6,10],rir:2}]},now).status==='unknown',
    'malformed exercise IDs cannot crash the shared report or create training history');
}
{
  const s=volumeFixture(),a=study(s),week=a.shape.items[1].weeks[1];
  const i=s.sessions.findIndex(x=>x.date>=week.start && x.date<week.end);
  s.sessions[i].exercises[1].sets[0].committed=false;
  const adjusted=study(s);
  ok(adjusted.unknownWeeks>0 && !adjusted.observations.some(x=>x.start===week.start),
    'an uncommitted primary set withholds the whole weekly total rather than creating a lower one');
  ok(adjusted.shape.items.flatMap(x=>x.weeks).every(x=>x.start!==week.start),
    'a partially uncommitted week cannot enter a selected shape');
  const baseline=volumeFixture(),b=study(baseline),bw=b.shape.items[1].weeks[1];
  const j=baseline.sessions.findIndex(x=>x.date===bw.baseline.date);
  baseline.sessions[j].exercises[0].sets.push({w:90,r:8,committed:false});
  ok(!study(baseline).observations.some(x=>x.start===bw.start),
    'an uncommitted baseline row is ambiguous rather than falling back to an older valid set');
  const follow=volumeFixture(),f=study(follow),fw=f.shape.items[1].weeks[1];
  const k=follow.sessions.findIndex(x=>x.date===fw.outcome.date);
  follow.sessions[k].exercises[0].sets.push({w:90,r:8,committed:false});
  ok(!study(follow).observations.some(x=>x.start===fw.start),
    'an uncommitted first follow-up is ambiguous rather than silently reduced');
}
/* Nutrition does not change the current forecast. Freeze it anyway so later
   features cannot accidentally consume a future-dated record. */
{
  const s=volumeFixture(),plan={id:'A',exercises:[{id:'bb-bench',sets:3,reps:[6,10],rir:2}]};
  s.sleep=[{start:w.toLocalInput(now-13*H),end:w.toLocalInput(now-5*H)}];
  s.intelligence.nutrition=[{id:'past',day:w.dateKey(now-D),protein:70},{id:'future',day:w.dateKey(now+D),protein:80}];
  const prior=w.intelligencePlan;let frozen=null;
  try{
    w.intelligencePlan=function(state,plan,when,model){
      if(when===now+D)frozen=state.intelligence.nutrition.map(x=>x.id);
      return prior(state,plan,when,model);
    };
    const f=w.intelligenceForecast(s,plan,now,now+D);
    ok(f && f.loggedSleep && f.relevantHistory && frozen && frozen.length===1 && frozen[0]==='past',
      'forecast extrapolation freezes nutrition to records dated no later than creation');
  }finally{w.intelligencePlan=prior;}
}
for(const lang of ['en','fr','es','de','it','nl','ar']){
  w.setLang(lang);
  for(const key of ['volumeShapeTitle','volumeShapeIntro','volumeShapeMethod','volumeShapeInsufficient','volumeShapeFlatter','volumeShapeOther','volumeShapeLine','volumeShapeWindows','volumeShapeLimit']){
    const raw=w.eval('T['+JSON.stringify(lang)+']["intel."+'+JSON.stringify(key)+']');
    const en=w.eval('T.en["intel."+'+JSON.stringify(key)+']');
    const tokens=x=>[...(x.match(/\{[^{}]+\}/g)||[])].sort().join(',');
    const text=w.t('intel.'+key,{n:3,sets:2,change:'+1'});
    ok(typeof raw==='string' && raw.trim() && tokens(raw)===tokens(en) && !/\{(?:n|sets|change)\}/.test(text),lang+' '+key+' translated with substitutions');
  }
}
w.setLang('en');
ok(errors.length===0,'no uncaught JSDOM errors');
console.log('volume-shape intelligence: '+passed+' passed, '+failed+' failed');dom.window.close();if(failed)process.exitCode=1;
