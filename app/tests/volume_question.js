/* Prospective volume questions, using synthetic records only. A directional
   match is not biological growth, a causal effect or predictive validation. */
const fs=require('fs'),path=require('path'),{JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..');let passed=0,failed=0;
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
let html=fs.readFileSync(path.join(root,'index.html'),'utf8')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,p)=>'<style>'+fs.readFileSync(path.join(root,p),'utf8')+'</style>')
  .replace(/<script src="([^"]+)"><\/script>/g,(_,p)=>'<script>'+fs.readFileSync(path.join(root,p),'utf8')+'</script>');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/index.html',virtualConsole:vc});
const w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;w.boot();w.chooseLang('en');w.finishOnboarding();
const H=3600000,clone=x=>JSON.parse(JSON.stringify(x));
const state=()=>{const s=w.defaultState();s.profile.unit='kg';s.profile.shiftType='none';return s;};
const first=w.fromLocalInput('2026-04-06T00:00'),madeAt=w.fromLocalInput('2026-04-05T08:00'),
  now=w.addDays(first,28*7)+12*H;
function workout(id,date,n,weight=100){return {id,date,startedAt:date-H,planId:'A',loadUnit:'kg',exercises:[
  {id:'bb-bench',sets:[{w:weight,r:8,rir:2}]},
  {id:'db-fly',sets:Array.from({length:n-1},()=>({w:10,r:10,rir:2}))}]};}
function fixture(expectation='higher'){
  const s=state();s.sessions.push(workout('baseline',w.fromLocalInput('2026-04-05T12:00'),2));
  for(let i=0;i<27;i++) s.sessions.push(workout('week-'+i,w.addDays(first,i*7)+10*H,i%6<3?2:6,100+i));
  const q=Object.assign({id:'volume-q'},w.intelligenceVolumeQuestionCreate(s,'bb-bench',1,2,6,expectation,madeAt));
  s.intelligence.volumeQuestions=[q];return {s,q};
}
function report(x,at=now){return w.intelligenceVolumeQuestionReport(x.s,x.q,at);}
function source(s,date){return s.sessions.find(x=>x.date===date);}
{
  const s=state(),before=JSON.stringify(s),p={id:'A',exercises:[{id:'bb-bench',sets:3,reps:[6,10],rir:2}]};
  s.plan={restSec:120,sessions:[p]};const decision=JSON.stringify(w.decidePlan(s,p,madeAt));
  const draft=w.intelligenceVolumeQuestionCreate(s,'bb-bench',1,2,6,'higher',madeAt);
  check('a valid prospective question is only an in-memory candidate, with no saved target or training data',
    draft && draft.madeAt===madeAt && draft.muscle==='chest' && draft.unit==='kg' && s.intelligence.volumeQuestions.length===0);
  check('creating the candidate does not change safety or underlying program',
    JSON.stringify(w.decidePlan(s,p,madeAt))===decision && JSON.parse(before).intelligence.volumeQuestions.length===0);
  const invalid=[
    ['unknown exercise','unknown',1,2,6,'higher'],['bodyweight movement','push-up',1,2,6,'higher'],
    ['zero days','bb-bench',0,2,6,'higher'],['fractional days','bb-bench',1.5,2,6,'higher'],
    ['string days','bb-bench','1',2,6,'higher'],['zero low','bb-bench',1,0,6,'higher'],
    ['same totals','bb-bench',1,4,4,'higher'],['reversed totals','bb-bench',1,6,2,'higher'],
    ['fractional sets','bb-bench',1,2,6.5,'higher'],['over input limit','bb-bench',1,2,101,'higher'],
    ['missing expectation','bb-bench',1,2,6,''],['unknown expectation','bb-bench',1,2,6,'better']
  ];
  invalid.forEach(([name,id,days,low,high,e])=>check(name+' cannot create a question',
    w.intelligenceVolumeQuestionCreate(s,id,days,low,high,e,madeAt)===null));
  check('a stated non-directional expectation is allowed without a fabricated prediction',
    !!w.intelligenceVolumeQuestionCreate(s,'bb-bench',7,1,100,'unsure',madeAt));
  s.intelligence.volumeQuestions=Array.from({length:12},()=>draft);
  check('creation is bounded to twelve saved questions',w.intelligenceVolumeQuestionCreate(s,'bb-bench',1,2,6,'higher',madeAt)===null);
  s.profile.unit='stone';s.intelligence.volumeQuestions=[];
  check('unknown unit cannot label future load observations',w.intelligenceVolumeQuestionCreate(s,'bb-bench',1,2,6,'higher',madeAt)===null);
}
{
  const x=fixture(),before=JSON.stringify(x.s),early=report(x,madeAt),r=report(x);
  check('creation starts pending with no before-creation outcomes',early.status==='pending' && early.pairs.length===0 && early.median===null);
  check('the question has a next-Monday start and fixed 26-week exposure horizon plus follow-up',
    r.window.first===first && r.window.cutoff===w.addDays(first,27*7));
  check('a dense, eligible history produces exactly three prospective disjoint matched pairs',
    r.status==='observed' && r.pairs.length===3 && r.lowWeeks>2 && r.highWeeks>2 &&
    r.pairs.every((p,i,a)=>p.low.sets===2 && p.high.sets===6 && p.low.days===1 && p.high.days===1 &&
      p.low.before.reps===8 && p.low.after.reps===8 && p.high.before.reps===8 && p.high.after.reps===8 &&
      (!i || p.start>a[i-1].end) && p.start>=madeAt));
  check('the report is deterministic and never mutates source logs or question',
    JSON.stringify(x.s)===before && JSON.stringify(report(x))===JSON.stringify(r));
  for(const p of r.pairs){
    source(x.s,p.low.baseline.date).exercises[0].sets[0].w=100;
    source(x.s,p.low.outcome.date).exercises[0].sets[0].w=102;
    source(x.s,p.high.baseline.date).exercises[0].sets[0].w=100;
    source(x.s,p.high.outcome.date).exercises[0].sets[0].w=101;
  }
  const changed=report(x);
  check('pair selection does not use measured load changes',
    JSON.stringify(changed.pairs.map(p=>[p.low.start,p.high.start]))===JSON.stringify(r.pairs.map(p=>[p.low.start,p.high.start])));
  check('the median paired difference uses actual same-repetition first-slot load changes',
    Math.abs(changed.median+1)<1e-8 && changed.direction==='notHigher' && changed.matches===false &&
    changed.range.every(n=>Math.abs(n+1)<1e-8));
  x.q.expectation='notHigher';check('the saved user expectation is compared descriptively, not learned as a rule',report(x).matches===true);
  x.q.expectation='unsure';check('an unspecified expectation never receives a match verdict',report(x).matches===null);
  for(const p of changed.pairs){source(x.s,p.high.outcome.date).exercises[0].sets[0].w=102;}
  check('a zero difference at display precision has no invented directional match',
    report(x).direction===null && report(x).matches===null && Math.abs(report(x).median)<1e-9);
}
{
  const x=fixture(),r=report(x),pair=r.pairs[0],after=source(x.s,pair.low.outcome.date);
  const feeling={id:'fatigue',date:after.startedAt-H,fatigue:3,fatigueChosen:true};x.s.feelings=[feeling];
  let result=report(x),one=result.pairs.find(p=>p.low.start===pair.low.start);
  check('an explicitly reported post-exposure, pre-follow-up fatigue level appears as separate context',
    one.low.fatigue && one.low.fatigue.id==='fatigue' && one.low.fatigue.level===3 && one.high.fatigue===null);
  x.s.feelings.push({...feeling,id:'other'});result=report(x);one=result.pairs.find(p=>p.low.start===pair.low.start);
  check('same-time competing fatigue reports are withheld',one.low.fatigue===null);
  x.s.feelings=[{...feeling,fatigue:0,fatigueChosen:false}];result=report(x);one=result.pairs.find(p=>p.low.start===pair.low.start);
  check('an unchosen default zero is unknown, not no fatigue',one.low.fatigue===null);
  x.s.feelings=[{...feeling,date:after.startedAt}];result=report(x);one=result.pairs.find(p=>p.low.start===pair.low.start);
  check('a fatigue entry at or after workout start is not a prior report',one.low.fatigue===null);
  x.s.feelings=[feeling,{id:'undated',fatigue:2,fatigueChosen:true}];result=report(x);one=result.pairs.find(p=>p.low.start===pair.low.start);
  check('an unplaceable explicit fatigue report withholds the association',one.low.fatigue===null);
}
{
  const x=fixture(),r=report(x),week=r.pairs[0].low;
  function changed(mutator){const copy={s:clone(x.s)};copy.q=copy.s.intelligence.volumeQuestions[0];mutator(copy.s,copy.q);return report(copy);}
  function lacks(r,start){return !r.pairs.some(p=>p.low.start===start || p.high.start===start);}
  check('a baseline starting before question creation is not prospective',lacks(changed((s,q)=>{
    source(s,week.baseline.date).startedAt=q.madeAt-1;}),week.start));
  check('a missing or migrated-equal start cannot establish prospective source chronology',lacks(changed(s=>{
    const row=source(s,week.baseline.date);row.startedAt=row.date;}),week.start));
  check('mismatched recorded load units withhold the affected window',lacks(changed(s=>{
    source(s,week.outcome.date).loadUnit='lb';}),week.start));
  check('changed repetition count withholds the affected first-slot comparison',lacks(changed(s=>{
    source(s,week.outcome.date).exercises[0].sets[0].r=9;}),week.start));
  check('zero load cannot create a ratio or comparison',lacks(changed(s=>{
    source(s,week.outcome.date).exercises[0].sets[0].w=0;}),week.start));
  check('an unknown possible exercise cannot silently reduce the weekly total',lacks(changed(s=>{
    source(s,w.addDays(week.start,0)+10*H).exercises.push({id:'unknown',sets:[{w:1,r:1}]});}),week.start));
  check('an uncommitted relevant set cannot become a lower volume total',lacks(changed(s=>{
    source(s,w.addDays(week.start,0)+10*H).exercises[1].sets[0].committed=false;}),week.start));
  check('an overlapping unrelated workout with known timestamps withholds the affected comparison',lacks(changed(s=>{
    const a=source(s,week.outcome.date);s.sessions.push({id:'overlap',date:a.date+H/4,startedAt:a.startedAt+H/4,
      exercises:[{id:'db-curl',sets:[{w:5,r:8}]}]});}),week.start));
  check('an undated possible primary workout withholds rather than invents a total',changed(s=>{
    s.sessions.push({id:'undated',exercises:[{id:'bb-bench',sets:[{w:1,r:1}]}]});}).pairs.length===0);
  check('an unrelated undated workout does not fabricate chest work',changed(s=>{
    s.sessions.push({id:'undated',exercises:[{id:'db-curl',sets:[{w:1,r:1}]}]});}).pairs.length===3);
  const future=changed(s=>{const item=source(s,week.outcome.date);s.sessions.push({...clone(item),date:now+H,startedAt:now});});
  check('a future duplicate session ID cannot contaminate an earlier as-of comparison',
    JSON.stringify(future.pairs.map(p=>[p.low.start,p.high.start]))===JSON.stringify(r.pairs.map(p=>[p.low.start,p.high.start])));
  const afterHorizon=changed(s=>{const item=source(s,week.outcome.date);s.sessions.push({...clone(item),date:r.window.cutoff+H,startedAt:r.window.cutoff});});
  check('later workouts cannot change the frozen horizon of a completed question',
    JSON.stringify(afterHorizon.pairs.map(p=>[p.low.start,p.high.start]))===JSON.stringify(r.pairs.map(p=>[p.low.start,p.high.start])));
}
{
  const x=fixture(),r=report(x);x.s.profile.unit='lb';
  check('a changed profile unit withholds rather than relabels results',report(x).status==='unit');
  x.s.profile.unit='kg';const original=w.Intl.DateTimeFormat;
  w.Intl.DateTimeFormat=function(){return {resolvedOptions:()=>({timeZone:'Pacific/Auckland'})};};
  check('a changed device time zone withholds rather than shifting local weeks',report(x).status==='zone');
  w.Intl.DateTimeFormat=original;
  const duplicate={...x.q};x.s.intelligence.volumeQuestions.push(duplicate);
  check('duplicate question IDs withhold their comparisons',report(x).status==='ambiguous');
  duplicate.madeAt=now+H;
  check('a future-created duplicate question cannot change an earlier as-of report',report(x).status===r.status);
  const p={id:'A',exercises:[{id:'bb-bench',sets:2,reps:[6,10],rir:2}]};x.s.plan={restSec:120,sessions:[p]};
  x.s.feelings=[{id:'ill',date:madeAt+H,illness:1}];
  const when=madeAt+2*H, withQ=w.intelligencePlan(x.s,p,when),without=clone(x.s);without.intelligence.volumeQuestions=[];
  check('the planned-session context exposes one current matching question without overriding illness STOP',
    withQ.context.volumeQuestions.length===1 && withQ.context.volumeQuestions[0].exerciseId==='bb-bench' &&
    withQ.decision.state==='stop' && JSON.stringify(withQ.decision)===JSON.stringify(w.intelligencePlan(without,p,when).decision));
  check('a future question is absent from prior planned-session context',
    w.intelligencePlan(x.s,p,madeAt-1).context.volumeQuestions.length===0);
}
{
  const old=state();delete old.intelligence.volumeQuestions;
  const imported=w.prepareImport(JSON.stringify(old));
  check('older exports migrate additively without inventing a question',Array.isArray(imported.intelligence.volumeQuestions) && !imported.intelligence.volumeQuestions.length);
  const x=fixture(),restored=w.prepareImport(JSON.stringify(x.s));
  check('a saved question survives import without rewriting its fields',
    JSON.stringify(restored.intelligence.volumeQuestions)===JSON.stringify(x.s.intelligence.volumeQuestions));
  const partial=clone(x.s);partial.intelligence.volumeQuestions=[{id:'incomplete',version:1}];
  const preserved=w.prepareImport(JSON.stringify(partial));
  check('an incomplete structurally safe question remains available for deletion',
    preserved.intelligence.volumeQuestions.length===1 && !w.intelligenceVolumeQuestionMetadata(preserved.intelligence.volumeQuestions[0]));
  let rejected=0;
  for(const bad of [{volumeQuestions:{}},{volumeQuestions:[null]},{volumeQuestions:[{exerciseId:[]}]},
    {volumeQuestions:[{low:{n:2}}]},{volumeQuestions:[{zone:[]}]}]){
    const s=state();s.intelligence=bad;try{w.prepareImport(JSON.stringify(s));}catch(e){if(e.code==='invalid')rejected++;}
  }
  check('unsafe nested question imports are rejected without silently replacing data',rejected===5);
}
{
  const row={exercises:[{id:'bb-bench',sets:[{warmup:true,w:40,r:8},{w:70,r:8,rir:2},{w:100,r:8,rir:1}]}]};
  check('the first recorded working-set slot is selected instead of the highest-scoring set',
    w.intelligenceVolumeQuestionFirst(row,'bb-bench').weight===70);
  row.exercises[0].sets[1].r=8.5;
  check('fractional first-slot repetitions cannot enter a same-repetition comparison',
    w.intelligenceVolumeQuestionFirst(row,'bb-bench')===null);
  check('malformed pair candidates do not throw or produce observations',
    w.intelligenceVolumeQuestionPairs([{sets:2},{sets:6}],2,6).length===0);
}
/* Compare the date-only greedy interval selection with exhaustive search over
   all candidate pair spans in small deterministic fixtures. */
{
  let seed=1067;const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed>>>16)%n;};
  let feasible=0,empty=0;
  for(let trial=0;trial<100;trial++){
    const base=madeAt+H, rows=[];
    for(let i=0;i<8;i++){
      const start=base+i*100*H,span=(1+rnd(4))*30*H,sets=rnd(2)?2:6,reps=rnd(2)?8:10;
      rows.push({sets,start:start+H,baseline:{date:start},outcome:{date:start+span},
        before:{reps,weight:10+rnd(90)},after:{reps,weight:10+rnd(90)}});
    }
    const candidates=[];
    for(const a of rows.filter(x=>x.sets===2)) for(const b of rows.filter(x=>x.sets===6)){
      if(a.before.reps!==b.before.reps || !(a.outcome.date<b.baseline.date || b.outcome.date<a.baseline.date)) continue;
      candidates.push({start:Math.min(a.baseline.date,b.baseline.date),end:Math.max(a.outcome.date,b.outcome.date)});
    }
    function brute(last){let best=0;for(const c of candidates) if(c.start>last) best=Math.max(best,1+brute(c.end));return Math.min(3,best);}
    const actual=w.intelligenceVolumeQuestionPairs(rows,2,6);
    if(actual.length) feasible++;else empty++;
    check('date-only pair selection agrees with exhaustive interval search, case '+trial,actual.length===brute(0));
    const mutated=clone(rows);mutated.forEach(v=>{v.before.weight=rnd(999)+1;v.after.weight=rnd(999)+1;});
    check('load changes do not affect pair selection, case '+trial,
      JSON.stringify(actual.map(p=>[p.low.start,p.high.start]))===
      JSON.stringify(w.intelligenceVolumeQuestionPairs(mutated,2,6).map(p=>[p.low.start,p.high.start])));
  }
  check('exhaustive fixtures cover both feasible and infeasible pairings',feasible>0 && empty>0);
}
/* Exercise full local calendar weeks through both DST directions. Boundary
   lengths differ by one hour (or half an hour on Lord Howe), and the following
   week must finish before a candidate is visible. UTC supplies the control. */
{
  const zone=w.intelligenceVolumeQuestionZone(), examples={
    'UTC':[['2026-03-22','2026-03-23',168],['2026-10-18','2026-10-19',168]],
    'Europe/Paris':[['2026-03-22','2026-03-23',167],['2026-10-18','2026-10-19',169]],
    'America/New_York':[['2026-03-01','2026-03-02',167],['2026-10-25','2026-10-26',169]],
    'Australia/Lord_Howe':[['2026-03-29','2026-03-30',168.5],['2026-09-27','2026-09-28',167.5]]
  };
  for(const [sunday,monday,hours] of examples[zone] || []){
    const s=state(),created=w.fromLocalInput(sunday+'T08:00'),start=w.fromLocalInput(monday+'T00:00'),end=w.addDays(start,7),followEnd=w.addDays(end,7);
    s.sessions=[workout('dst-baseline',w.fromLocalInput(sunday+'T12:00'),2),workout('dst-exposure',start+10*H,2),
      workout('dst-followup',end+10*H,2,102)];
    const q=Object.assign({id:'dst-question'},w.intelligenceVolumeQuestionCreate(s,'bb-bench',1,2,6,'higher',created));
    s.intelligence.volumeQuestions=[q];
    const early=w.intelligenceVolumeQuestionReport(s,q,followEnd-1),ready=w.intelligenceVolumeQuestionReport(s,q,followEnd);
    check(zone+' '+monday+': next local Monday remains the exposure start',w.intelligenceVolumeQuestionWindow(q).first===start);
    check(zone+' '+monday+': the calendar exposure week has the correct elapsed hours',(end-start)/H===hours);
    check(zone+' '+monday+': incomplete following week is not an eligible comparison',early.lowWeeks===0 && early.pairs.length===0);
    check(zone+' '+monday+': completed following week yields the observed candidate',ready.lowWeeks===1 && ready.highWeeks===0 && ready.median===null);
  }
}
{
  const x=fixture(),r=report(x);x.s.sessions=[];
  const end=report(x,r.window.cutoff);
  check('the bounded period can end with insufficient observations, not a negative result',
    end.status==='ended' && end.pairs.length===0 && end.median===null);
  check('absence of three pairs never creates an expectation verdict',end.direction===null && end.matches===null);
}
check('no uncaught JSDOM errors',errors.length===0,errors.join('; '));
console.log('\n'+passed+' passed, '+failed+' failed');dom.window.close();if(failed)process.exitCode=1;
