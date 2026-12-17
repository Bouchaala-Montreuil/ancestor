/* Synthetic time-planning and recorded-timing tests. These do not validate
   duration forecasts, adherence, biological benefit or medical safety. */
const fs=require('fs'),path=require('path'),{JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..');let passed=0,failed=0;
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
let html=fs.readFileSync(path.join(root,'index.html'),'utf8')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,p)=>'<style>'+fs.readFileSync(path.join(root,p),'utf8')+'</style>')
  .replace(/<script src="([^"]+)"><\/script>/g,(_,p)=>'<script>'+fs.readFileSync(path.join(root,p),'utf8')+'</script>');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/index.html',virtualConsole:vc});
const w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;w.boot();w.chooseLang('en');w.finishOnboarding();
const H=3600000,D=24*H,M=60000,now=+new Date('2026-10-30T12:00:00');
const clone=x=>JSON.parse(JSON.stringify(x));
const plan={id:'A',name:'Upper',focus:['chest','back','biceps'],exercises:[
  {id:'bb-bench',sets:3,reps:[6,10],rir:2},{id:'lat-pulldown',sets:3,reps:[6,10],rir:2},
  {id:'db-curl',sets:3,reps:[6,10],rir:2}]};
function state(){const s=w.defaultState();Object.assign(s.profile,{unit:'kg',shiftType:'none',emphasis:'custom',priorities:['chest']});
  s.plan={mode:'std',split:1,restSec:120,sessions:[clone(plan)]};return s;}
function record(s,p,id,start,elapsed,timer=elapsed){
  const snapshot=w.intelligenceDecisionSnapshot(s,p,start);
  return {id,planId:p.id,startedAt:start,date:start+elapsed*M,durationMs:timer*M,loadUnit:'kg',decisionSnapshot:snapshot,
    exercises:p.exercises.map(x=>({id:x.id,plan:{sets:x.sets,reps:x.reps.slice(),rir:x.rir},
      sets:Array.from({length:x.sets},()=>({w:x.id==='db-curl'?10:50,r:8,rir:2,committed:true}))}))};
}
const history=(s,p=plan,at=now)=>w.intelligenceTimeHistory(s,p,at);
const choice=(s,budget=25,p=plan,at=now)=>w.intelligenceTimeOption(s,p,budget,at);
{
  const s=state(),before=JSON.stringify(s),r=history(s),decision=JSON.stringify(w.decidePlan(s,plan,now));
  check('empty history has no fabricated durations or median',r.items.length===0 && r.min===null && r.max===null && r.median===null);
  const o=choice(s);check('an explicit budget produces a voluntary shorter candidate',o.status==='shorter' && o.minutes<=25 && o.originalMinutes>25);
  check('analysis does not mutate the saved plan, profile, logs or safety decision',JSON.stringify(s)===before && JSON.stringify(w.decidePlan(s,plan,now))===decision);
  check('candidate preserves all exercise IDs, order, reps, effort and rest setting',o.plan.exercises.every((x,i)=>
    x.id===plan.exercises[i].id && JSON.stringify(x.reps)===JSON.stringify(plan.exercises[i].reps) && x.rir===plan.exercises[i].rir) && s.plan.restSec===120);
  check('each movement retains at least one set and no working-set count grows',o.plan.exercises.every((x,i)=>x.sets>=1 && x.sets<=plan.exercises[i].sets));
  check('explicit chest priority is preserved while other movements can be reduced first',o.plan.exercises[0].sets===3 &&
    o.plan.exercises.slice(1).some(x=>x.sets<3));
  check('the estimate is the existing arithmetic estimate, not an invented new timing score',
    o.originalMinutes===w.estimatedMinutes(plan,120) && o.minutes===w.estimatedMinutes(o.plan,120));
  check('opening an option never starts a workout or sets a deadline',!w.eval('ACTIVE') && !Object.hasOwn(s,'timeBudget'));
  const again=choice(s);check('same inputs select the same changes',JSON.stringify(o)===JSON.stringify(again));
  const fits=choice(s,240);check('a plan that already fits the arithmetic budget is not shortened',fits.status==='already' && !fits.plan);
  const unfit=choice(s,5);check('when even one set per exercise exceeds the budget the candidate is withheld',
    unfit.status==='unfit' && unfit.minMinutes>5 && !unfit.plan);
  for(const value of [null,undefined,NaN,Infinity,-1,0,4,241,1.5,'25',true,{},[]])
    check('non-integer, out-of-range or untrusted budget is rejected ('+String(value)+')',w.intelligenceTimeOption(s,plan,value,now).status==='invalid');
}
{
  const s=state(), start=now-10*D;
  s.sessions=[{id:'one-prior-curl-set',date:start+30*M,startedAt:start,loadUnit:'kg',exercises:[{
    id:'db-curl',plan:{sets:1,reps:[6,10],rir:2},sets:[{w:10,r:10,rir:2}]}]}];
  const o=choice(s),original=plan.exercises[2],short=o.plan.exercises[2];
  const full=w.recommend(s,'db-curl',now,original), reduced=w.recommend(s,'db-curl',now,short);
  const snap=w.intelligenceDecisionSnapshot(s,o.plan,now,plan),item=snap.exercises.find(x=>x.id==='db-curl');
  check('positive control: a reduced set floor could otherwise turn an incomplete history into a heavier suggestion',
    full.rule==='R4' && reduced.rule==='R3' && reduced.load>full.load);
  check('the time-option snapshot preserves the original progression floor while recording the chosen count',
    item && item.rule===full.rule && item.load===full.load && item.planned===short.sets);
  const unknown=w.recommend(s,'db-curl',now,Object.assign({},short,{timeFloorUnknown:true}));
  check('unknown original set provenance holds progression without inventing a set count',
    unknown.rule==='R4' && unknown.load===full.load && unknown.reasons.some(x=>x.text===w.t('intel.timeFloorUnknown')));
  const noMatch=clone(plan);noMatch.exercises[2].id='db-row';
  check('an unrelated source plan cannot be used as a different exercise’s progression reference',
    w.intelligenceDecisionSnapshot(s,o.plan,now,noMatch).exercises.find(x=>x.id==='db-curl').rule===reduced.rule);
}
{
  const mutations=[
    ['missing plan',s=>s.plan.sessions[0]=null],['missing day ID',s=>delete s.plan.sessions[0].id],
    ['unknown exercise',s=>s.plan.sessions[0].exercises[0].id='__proto__'],
    ['repeated movement slot',s=>s.plan.sessions[0].exercises[1].id='bb-bench'],
    ['missing set count',s=>delete s.plan.sessions[0].exercises[0].sets],
    ['missing target range',s=>delete s.plan.sessions[0].exercises[0].reps],
    ['missing effort target',s=>delete s.plan.sessions[0].exercises[0].rir],
    ['too many movements',s=>s.plan.sessions[0].exercises=Array.from({length:51},()=>clone(plan.exercises[0]))],
    ['missing rest',s=>delete s.plan.restSec],['zero rest',s=>s.plan.restSec=0],
    ['negative rest',s=>s.plan.restSec=-1],['invalid rest',s=>s.plan.restSec=Infinity],['object rest',s=>s.plan.restSec={}]
  ];
  for(const [name,mutate] of mutations){const s=state();mutate(s);const before=JSON.stringify(s);let o;
    try{o=choice(s,25,s.plan.sessions[0]);}catch(e){errors.push(name+': '+e.message);}
    check(name+' withholds the time option without mutation',o && o.status==='invalid' && JSON.stringify(s)===before);}
  const ill=state();ill.feelings=[{id:'ill',date:now-H,illness:1}];
  check('illness STOP blocks the shorter option rather than offering a workaround',w.decidePlan(ill,plan,now).state==='stop' && choice(ill).status==='safety');
  const sore=state();sore.intelligence.soreness=[{id:'sore',date:now-H,muscle:'chest',level:3}];
  check('severe local soreness blocks the shorter option',w.decidePlan(sore,plan,now).severity>=3 && choice(sore).status==='safety');
  const current=state();current.sessions=[{id:'recent',date:now-H,startedAt:now-2*H,exercises:[{id:'bb-bench',sets:[{w:40,r:8}]}]}];
  check('a current rest decision cannot be bypassed by reducing sets',w.decidePlan(current,plan,now).severity>=3 && choice(current).status==='safety');
}
{
  const s=state();s.sessions=[record(s,plan,'a',now-10*D,20,18),record(s,plan,'b',now-8*D,40,35),record(s,plan,'c',now-6*D,30,27)];
  const before=JSON.stringify(s),r=history(s);
  check('three unambiguous exact-plan sessions produce recorded elapsed range and median',
    r.items.length===3 && r.min===20 && r.max===40 && r.median===30 && r.excluded===0);
  check('elapsed start-to-finish and the timer excluding explicit pauses remain separate',
    r.items[0].elapsed===20 && r.items[0].timer===18 && r.items[1].elapsed===40 && r.items[1].timer===35);
  check('historical analysis is read-only and ordered by completion',JSON.stringify(s)===before && r.items.map(x=>x.id).join(',')==='a,b,c');
  const one=clone(s);one.sessions=one.sessions.slice(0,2);check('fewer than three observations never produce a median',history(one).items.length===2 && history(one).median===null);
  const numeric=clone(s);numeric.sessions[0].startedAt=String(numeric.sessions[0].startedAt);numeric.sessions[0].date=String(numeric.sessions[0].date);
  check('valid digit-string start and completion are read without rewriting the source',history(numeric).items.length===3 && typeof numeric.sessions[0].date==='string');
  const future=clone(s),later=clone(future.sessions[0]);later.startedAt=now+D;later.date=now+D+20*M;later.decisionSnapshot.at=later.startedAt;future.sessions.push(later);
  check('a future record with the same ID does not change an earlier as-of history',history(future).items.length===3 && history(future).median===30);
  const old=clone(s);old.sessions[0].startedAt=now-100*D;old.sessions[0].date=old.sessions[0].startedAt+20*M;
  old.sessions[0].decisionSnapshot.at=old.sessions[0].startedAt;
  check('sessions outside the 90 local-calendar-day window are not included',history(old).items.length===2 && history(old).excluded===0);
  const boundary=clone(s),edge=w.addDays(w.startOfDay(now),-89);
  boundary.sessions[0].date=edge;boundary.sessions[0].startedAt=edge-20*M;boundary.sessions[0].decisionSnapshot.at=edge-20*M;
  check('the first instant of the 90-local-calendar-day window is included across local offset changes',history(boundary).items.length===3);
  boundary.sessions[0].date=edge-1;boundary.sessions[0].startedAt=edge-20*M-1;boundary.sessions[0].decisionSnapshot.at=edge-20*M-1;
  check('one millisecond before that local-calendar boundary is excluded',history(boundary).items.length===2);
  const adjacent=clone(s);adjacent.sessions.push({id:'adjacent',date:adjacent.sessions[0].date+H,
    startedAt:adjacent.sessions[0].date,exercises:[]});
  check('a separate session starting exactly at the prior finish is not treated as an overlap',history(adjacent).items.length===3);
  const cases=[
    ['missing source ID',x=>delete x.sessions[0].id],['duplicate source ID',x=>{x.sessions[1].id=x.sessions[0].id;}],
    ['zero duration',x=>x.sessions[0].durationMs=0],['missing duration',x=>delete x.sessions[0].durationMs],
    ['text duration',x=>x.sessions[0].durationMs='1000'],['boolean duration',x=>x.sessions[0].durationMs=true],
    ['negative duration',x=>x.sessions[0].durationMs=-1],['non-finite duration',x=>x.sessions[0].durationMs=Infinity],
    ['timer longer than elapsed plus tolerance',x=>x.sessions[0].durationMs=x.sessions[0].date-x.sessions[0].startedAt+2001],
    ['zero wall duration',x=>x.sessions[0].date=x.sessions[0].startedAt],
    ['completion before start',x=>x.sessions[0].date=x.sessions[0].startedAt-1],
    ['missing start',x=>delete x.sessions[0].startedAt],['wrong snapshot version',x=>x.sessions[0].decisionSnapshot.version=2],
    ['snapshot time differs',x=>x.sessions[0].decisionSnapshot.at--],['different snapshot plan',x=>x.sessions[0].decisionSnapshot.planId='B'],
    ['missing start snapshot',x=>delete x.sessions[0].decisionSnapshot],
    ['missing planned targets',x=>delete x.sessions[0].exercises[0].plan],
    ['different saved repetitions',x=>x.sessions[0].exercises[0].plan.reps=[8,12]],
    ['different saved effort target',x=>x.sessions[0].exercises[0].plan.rir=3],
    ['different saved set target',x=>x.sessions[0].exercises[0].plan.sets=4],
    ['different snapshot set target',x=>x.sessions[0].decisionSnapshot.exercises[0].planned=4],
    ['partial logged work',x=>x.sessions[0].exercises[0].sets.pop()],
    ['uncommitted work',x=>x.sessions[0].exercises[0].sets[0].committed=false],
    ['malformed work',x=>x.sessions[0].exercises[0].sets[0].r={}],
    ['extra work',x=>x.sessions[0].exercises[0].sets.push({w:40,r:8})],
    ['skipped recorded slots',x=>x.sessions[0].exercises[0].skippedCount=1],
    ['different exercise',x=>x.sessions[0].exercises[0].id='db-bench'],
    ['extra exercise',x=>x.sessions[0].exercises.push({id:'db-row',sets:[{w:20,r:8}]})],
    ['duplicated completion',x=>x.sessions.push({id:'other',date:x.sessions[0].date,startedAt:x.sessions[0].date-H,exercises:[]})],
    ['overlapping session',x=>x.sessions.push({id:'other',date:x.sessions[0].date+H,startedAt:x.sessions[0].startedAt+M,exercises:[]})],
    ['undated start ending inside',x=>x.sessions.push({id:'other',date:x.sessions[0].startedAt+M,exercises:[]})]
  ];
  for(const [name,mutate] of cases){const x=clone(s);mutate(x);let report;
    try{report=history(x);}catch(e){errors.push(name+': '+e.message);}
    check(name+' is excluded from comparable timings',!!report && !report.items.some(z=>z.id==='a') && report.items.length<3,name);}
  const near=clone(s);near.sessions[0].durationMs=near.sessions[0].date-near.sessions[0].startedAt+2000;
  check('the 2-second finish/timer sampling tolerance is inclusive',history(near).items.length===3);
  const warm=clone(s);warm.sessions[0].exercises[0].sets.push({w:20,r:5,warmup:true,committed:true});
  check('additional warm-ups are not counted as prescribed working sets',history(warm).items.length===3);
}
{
  const s=state(),o=choice(s),start=now-2*D,session=record(s,o.plan,'short',start,32,22);
  session.decisionSnapshot.timeOption={version:1,budget:o.budget,originalMinutes:o.originalMinutes,minutes:o.minutes,
    original:plan.exercises.map(x=>({id:x.id,sets:x.sets}))};s.sessions=[session];
  const before=JSON.stringify(s),r=w.intelligenceTimeOutcome(s,session,now);
  check('the saved option compares budget and original estimate with actual elapsed and timer',r && r.budget===25 &&
    r.originalMinutes===o.originalMinutes && r.minutes===o.minutes && r.elapsed===32 && r.timer===22 && r.matches);
  check('the review identifies only the genuine original-to-option set reductions',r && r.changes.length===2 &&
    r.changes.every(x=>x.before===3 && x.after===o.plan.exercises.find(e=>e.id===x.id).sets && x.after<x.before));
  check('chosen-plan timing is read from the same saved source without changing it',JSON.stringify(s)===before && history(s,o.plan).items.length===1);
  const partial=clone(s);partial.sessions[0].exercises[0].sets.pop();
  check('partial logged work is visible as different, never called a completed option',w.intelligenceTimeOutcome(partial,partial.sessions[0],now)?.matches===false);
  const extra=clone(s);extra.sessions[0].exercises.push({id:'db-row',sets:[{w:10,r:8}]});
  check('additional or substituted work is not presented as an exact match',w.intelligenceTimeOutcome(extra,extra.sessions[0],now)?.matches===false);
  const cases=[['missing budget',x=>delete x.decisionSnapshot.timeOption.budget],
    ['invalid original estimate',x=>x.decisionSnapshot.timeOption.originalMinutes=1],
    ['estimated option exceeds budget',x=>x.decisionSnapshot.timeOption.minutes=26],
    ['zero option estimate',x=>x.decisionSnapshot.timeOption.minutes=0],
    ['unknown metadata version',x=>x.decisionSnapshot.timeOption.version=2],
    ['changed source ID',x=>x.decisionSnapshot.timeOption.original[0].id='bb-squat'],
    ['no reduction',x=>x.decisionSnapshot.timeOption.original.forEach((r,i)=>r.sets=x.decisionSnapshot.exercises[i].planned)],
    ['duplicated plan slot',x=>{x.decisionSnapshot.exercises[1].id=x.decisionSnapshot.exercises[0].id;x.decisionSnapshot.timeOption.original[1].id=x.decisionSnapshot.exercises[0].id;}],
    ['missing elapsed timer',x=>delete x.durationMs],['wrong start snapshot',x=>x.decisionSnapshot.at++]];
  for(const [name,mutate] of cases){const x=clone(s);mutate(x.sessions[0]);
    check(name+' does not create an apparently valid time review',w.intelligenceTimeOutcome(x,x.sessions[0],now)===null);}
}
check('no uncaught JSDOM errors',errors.length===0,errors.join('; '));
dom.window.close();console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
