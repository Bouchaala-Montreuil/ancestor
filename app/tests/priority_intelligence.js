/* Synthetic one-session priority-trade and provenance tests. They do not
   establish medical safety, muscle growth, causality or model accuracy. */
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
const base={id:'A',name:'Upper',focus:['chest','biceps'],exercises:[
  {id:'bb-bench',sets:3,reps:[6,10],rir:2},{id:'db-curl',sets:3,reps:[6,10],rir:2}]};
function record(id,end,benchN=3,curlN=2){return {id,date:end,startedAt:end-H,loadUnit:'kg',planId:'A',
  exercises:[{id:'bb-bench',plan:{sets:benchN,reps:[6,10],rir:2},sets:Array.from({length:benchN},()=>({w:50,r:10,rir:2,committed:true}))},
    {id:'db-curl',plan:{sets:curlN,reps:[6,10],rir:2},sets:Array.from({length:curlN},()=>({w:10,r:10,rir:2,committed:true}))}]};}
function state(){const s=w.defaultState();Object.assign(s.profile,{unit:'kg',experience:'i',shiftType:'none',equipment:'gym',environment:'gym',
  emphasis:'custom',priorities:['chest']});s.plan={mode:'std',split:1,restSec:120,sessions:[clone(base)]};
  s.sessions=[record('older',now-12*D),record('latest',now-5*D)];
  s.sleep=[{id:'sleep',start:w.toLocalInput(now-11*H),end:w.toLocalInput(now-3*H),quality:4}];
  s.feelings=[{id:'feeling',date:now-H,fatigue:0,fatigueChosen:true,illness:0,joint:0,soreness:0}];return s;}
const candidate=(s,at=now)=>w.intelligencePriorityCandidates(s,s.plan.sessions[0],at);
const option=(s,at=now,target='bb-bench',donor='db-curl')=>w.intelligencePriorityOption(s,s.plan.sessions[0],target,donor,at);
function metadata(s,o){return {version:1,targetId:o.targetId,donorId:o.donorId,muscle:o.muscle,priorities:o.priorities.slice(),
  unit:o.unit,gate:clone(o.gate),history:clone(o.history),original:s.plan.sessions[0].exercises.map(e=>clone(e))};}
function completed(){
  const s=state(),o=option(s),snap=w.intelligenceDecisionSnapshot(s,o.plan,now,s.plan.sessions[0]);
  snap.adaptationKind='priority-v1';snap.priorityOption=metadata(s,o);
  const session={id:'new',planId:'A',startedAt:now,date:now+30*M,durationMs:30*M,loadUnit:'kg',decisionSnapshot:snap,
    exercises:o.plan.exercises.map(x=>({id:x.id,plan:{sets:x.sets,reps:x.reps.slice(),rir:x.rir},
      sets:Array.from({length:x.sets},()=>({w:x.id==='db-curl'?12:52.5,r:10,rir:2,committed:true}))}))};
  s.sessions.push(session);return {s,o,snap,session};
}
function outcome(s){return w.intelligencePriorityOutcome(s,s.sessions.find(x=>x && x.id==='new'),now+40*M);}
function active(snapshot,row){w.__testActive={decisionSnapshot:snapshot};w.eval('ACTIVE=window.__testActive');return w.activeRecommendationPlan(row);}
{
  const s=state(),before=JSON.stringify(s),d=JSON.stringify(w.decidePlan(s,s.plan.sessions[0],now));
  const c=candidate(s),o=option(s);
  check('explicit chest focus and compatible records expose eligible movements',c.status==='available' &&
    c.targets.join(',')==='bb-bench' && c.donors.join(',')==='db-curl' && c.cap===5);
  check('eligible recorded context offers a voluntary one-set trade',o.status==='option');
  check('the decision does not mutate logs, settings, plan or readiness',JSON.stringify(s)===before &&
    JSON.stringify(w.decidePlan(s,s.plan.sessions[0],now))===d);
  check('the chosen counts transfer exactly one set and preserve the total',o.plan.exercises[0].sets===4 &&
    o.plan.exercises[1].sets===2 && o.plan.exercises.reduce((a,b)=>a+b.sets,0)===6);
  check('exercise IDs, order, repetitions, RIR, session details and rest remain unchanged',
    o.plan.exercises.every((x,i)=>x.id===base.exercises[i].id && JSON.stringify(x.reps)===JSON.stringify(base.exercises[i].reps) &&
      x.rir===base.exercises[i].rir) && o.plan.name===base.name && s.plan.restSec===120);
  check('target and donor use their actual prior 28-day same-exercise counts',o.history.target.work.sets===6 &&
    o.history.donor.work.sets===4 && o.history.target.work.sessions===2 && o.history.donor.work.sessions===2);
  check('last eligible load-and-repetition baselines retain source ID, date and unit',o.history.target.baseline.id==='latest' &&
    o.history.target.baseline.w===50 && o.history.target.baseline.r===10 && o.history.donor.baseline.w===10 && o.unit==='kg');
  check('a unique recent sleep and explicitly chosen fatigue value are captured as reports',o.gate.sleep.hours===8 &&
    o.gate.sleep.id==='sleep' && o.gate.fatigue.id==='feeling' && o.gate.fatigue.level===0);
  check('no volume question is invented',Array.isArray(o.questions) && !o.questions.length);
  check('the same inputs return the same result',JSON.stringify(option(s))===JSON.stringify(o));
  const targetOrig=w.recommend(s,'bb-bench',now,s.plan.sessions[0].exercises[0]);
  const targetChosen=w.recommend(s,'bb-bench',now,o.plan.exercises[0]);
  const donorOrig=w.recommend(s,'db-curl',now,s.plan.sessions[0].exercises[1]);
  const donorChosen=w.recommend(s,'db-curl',now,o.plan.exercises[1]);
  check('positive control: reducing donor sets alone would incorrectly allow a heavier load',
    donorOrig.rule==='R4' && donorChosen.rule==='R3' && donorChosen.load>donorOrig.load);
  check('positive control: the increased target requires its higher selected set count',
    targetOrig.rule==='R3' && targetChosen.rule==='R4' && targetChosen.load<targetOrig.load);
  const snap=w.intelligenceDecisionSnapshot(s,o.plan,now,s.plan.sessions[0]);snap.adaptationKind='priority-v1';snap.priorityOption=metadata(s,o);
  check('the start snapshot preserves the donor floor and uses the increased recipient floor',
    snap.exercises[0].planned===4 && snap.exercises[0].rule===targetChosen.rule &&
    snap.exercises[1].planned===2 && snap.exercises[1].rule===donorOrig.rule);
  const row=(id,n)=>({id,plan:{sets:n,reps:[6,10],rir:2},sets:[]});
  const refD=active(snap,row('db-curl',2)),refT=active(snap,row('bb-bench',4));
  check('live donor keeps the original floor',refD.plan.sets===3 && w.recommend(s,'db-curl',now,refD).rule==='R4');
  check('live recipient keeps the increased floor',refT.plan.sets===4 && w.recommend(s,'bb-bench',now,refT).rule==='R4');
  check('removing live recipient slots cannot weaken its original chosen floor',active(snap,row('bb-bench',1)).plan.sets===4);
  check('adding live donor slots may only raise its floor',active(snap,row('db-curl',6)).plan.sets===6);
  const added=row('lat-pulldown',1);check('a movement absent from both intact lists can be added normally',active(snap,added)===added);
  w.eval('ACTIVE=null');
}
{
  const s=state(),p=s.plan.sessions[0];
  for(const [name,mutate,expected] of [
    ['balanced focus',x=>x.profile.emphasis='balanced','priorities'],
    ['empty custom focus',x=>x.profile.priorities=[],'priorities'],
    ['unknown focus',x=>x.profile.priorities=['invented'],'priorities'],
    ['recipient already at cap',x=>x.plan.sessions[0].exercises[0].sets=5,'pair'],
    ['one-set donor',x=>x.plan.sessions[0].exercises[1].sets=1,'pair'],
    ['beginner recipient at two-set cap',x=>{x.profile.experience='b';x.plan.sessions[0].exercises[0].sets=2;},'pair'],
    ['unknown experience gets beginner cap',x=>x.profile.experience=null,'pair'],
    ['duplicate movement IDs',x=>x.plan.sessions[0].exercises[1].id='bb-bench','invalid'],
    ['unknown exercise ID',x=>x.plan.sessions[0].exercises[1].id='unknown','invalid'],
    ['invalid target count',x=>x.plan.sessions[0].exercises[0].sets=0,'invalid'],
    ['invalid rest',x=>x.plan.restSec=0,'invalid'],
    ['unknown load unit',x=>x.profile.unit='stone','invalid'],
    ['empty workout',x=>x.plan.sessions[0].exercises=[],'invalid'],
    ['unrecorded muscle history',x=>{x.sessions=[];},'unknown'],
    ['illness',x=>x.feelings[0].illness=1,'safety'],
    ['recent illness followed by fatigue-only check-in',x=>x.feelings.push({id:'prior-illness',date:now-2*H,illness:1}),'safety'],
    ['undated illness report',x=>x.feelings.push({id:'undated-illness',illness:1}),'safety'],
    ['high joint pain',x=>x.feelings[0].joint=3,'safety'],
    ['earlier recent joint pain',x=>x.feelings.push({id:'prior-pain',date:now-2*H,joint:2}),'safety'],
    ['malformed recent pain',x=>x.feelings.push({id:'unclear-pain',date:now-2*H,joint:'unknown'}),'safety'],
    ['moderate fatigue',x=>x.feelings[0].fatigue=2,'safety'],
    ['local soreness',x=>x.intelligence.soreness.push({id:'sore',date:now-H,muscle:'chest',level:2}),'safety'],
    ['earlier recent local soreness followed by a lower report',x=>x.intelligence.soreness.push(
      {id:'sore',date:now-2*H,muscle:'chest',level:2},{id:'less-sore',date:now-H,muscle:'chest',level:0}),'safety'],
    ['undated concerning local soreness',x=>x.intelligence.soreness.push({id:'undated-sore',muscle:'chest',level:2}),'safety'],
    ['malformed recent local soreness',x=>x.intelligence.soreness.push({id:'unclear-sore',date:now-H,muscle:'chest',level:'unknown'}),'safety'],
    ['damaged soreness collection',x=>x.intelligence.soreness={unknown:true},'safety'],
    ['reported medical context',x=>x.intelligence.context={updatedAt:now-H,medical:'yes'},'safety'],
    ['reported under-18 age',x=>x.intelligence.context={updatedAt:now-H,age:17,ageAt:now-H},'safety'],
    ['high stress',x=>x.intelligence.context={updatedAt:now-H,stress:'high',stressAt:now-H},'safety'],
    ['stated exercise exclusion',x=>x.profile.exercises={'db-curl':false},'safety'],
    ['stated exercise limitation',x=>x.profile.limits=['shoulder'],'safety'],
    ['equipment exclusion',x=>x.profile.equipment='minimal','safety'],
    ['current lighter-week review',x=>x.intelligence.lighterWeeks=[{version:1,startedAt:now-D,endAt:now+6*D}],'lighter'],
    ['active lighter review with a damaged version',x=>x.intelligence.lighterWeeks=[{version:99,startedAt:now-D,endAt:now+6*D}],'lighter'],
    ['undated lighter review',x=>x.intelligence.lighterWeeks=[{id:'unknown'}],'lighter'],
    ['damaged lighter review collection',x=>x.intelligence.lighterWeeks={unknown:true},'lighter'],
    ['no sleep record',x=>x.sleep=[],'context'],
    ['old sleep record',x=>{x.sleep[0].start=w.toLocalInput(now-35*H);x.sleep[0].end=w.toLocalInput(now-27*H);},'context'],
    ['future sleep record',x=>{x.sleep[0].start=w.toLocalInput(now+H);x.sleep[0].end=w.toLocalInput(now+9*H);},'context'],
    ['duplicate sleep ID',x=>x.sleep.push({...x.sleep[0],start:w.toLocalInput(now-30*H),end:w.toLocalInput(now-22*H)}),'context'],
    ['overlapping sleep reports',x=>x.sleep.push({...x.sleep[0],id:'other'}),'context'],
    ['no fatigue report',x=>x.feelings=[],'context'],
    ['unselected zero fatigue',x=>delete x.feelings[0].fatigueChosen,'context'],
    ['fatigue selected false',x=>x.feelings[0].fatigueChosen=false,'context'],
    ['old fatigue report',x=>x.feelings[0].date=now-37*H,'context'],
    ['future fatigue report',x=>x.feelings[0].date=now+H,'context'],
    ['duplicate fatigue ID',x=>x.feelings.push({...x.feelings[0],date:now-2*H}),'context'],
    ['tied fatigue timestamps',x=>x.feelings.push({...x.feelings[0],id:'other'}),'context'],
    ['undated chosen fatigue',x=>x.feelings.push({id:'undated',fatigue:0,fatigueChosen:true}),'context']
  ]){
    const x=clone(s);mutate(x);const result=candidate(x);
    check(name+' withholds the priority option',result.status===expected,JSON.stringify(result));
  }
  const short=clone(s);short.sleep=[{id:'short',start:w.toLocalInput(now-9*H),end:w.toLocalInput(now-3*H)}];
  check('a zero-severity but warned sleep assessment still blocks adding target work',
    w.decidePlan(short,short.plan.sessions[0],now).severity===0 && candidate(short).status==='safety');
  const b=clone(s);b.profile.experience='b';b.plan.sessions[0].exercises[0].sets=1;
  check('a beginner can only preview an increase up to the two-set option guard',candidate(b).status==='available' &&
    option(b).plan.exercises[0].sets===2);
  const overlap=clone(s);overlap.plan.sessions[0].exercises.push({id:'ohp',sets:3,reps:[6,10],rir:2});
  /* OHP has a non-priority primary (shoulders) but also maps the focus chest. */
  const structural=w.intelligencePriorityCandidates(overlap,overlap.plan.sessions[0],now);
  check('a donor involving the priority muscle secondarily is not eligible',
    structural.status!=='available' || !structural.donors.includes('ohp'));
  const overlapOnly=clone(s);overlapOnly.plan.sessions[0].exercises[1].id='ohp';
  check('a nonpriority primary cannot hide secondary involvement of the focus muscle',candidate(overlapOnly).status==='pair');
  const multiple=clone(s);multiple.profile.priorities=['chest','arms'];
  check('a donor cannot involve any other explicitly prioritised muscle either',candidate(multiple).status==='pair');
  check('invalid selected exercises cannot create a trade',option(s,now,'db-curl','bb-bench').status==='invalid' &&
    option(s,now,'bb-bench','bb-bench').status==='invalid' && option(s,now,'bb-bench','missing').status==='invalid');
}
{
  const s=state();
  for(const [name,mutate] of [
    ['one target history',x=>x.sessions[0].exercises=x.sessions[0].exercises.filter(r=>r.id!=='bb-bench')],
    ['one donor history',x=>x.sessions[0].exercises=x.sessions[0].exercises.filter(r=>r.id!=='db-curl')],
    ['missing source ID',x=>delete x.sessions[0].id],
    ['missing source start',x=>delete x.sessions[0].startedAt],
    ['migrated start equal to completion',x=>x.sessions[0].startedAt=x.sessions[0].date],
    ['duplicate source IDs',x=>x.sessions[0].id=x.sessions[1].id],
    ['duplicate completion times',x=>x.sessions[0].date=x.sessions[1].date],
    ['overlapping workouts',x=>x.sessions[1].startedAt=x.sessions[0].date-H],
    ['latest unit mismatch',x=>x.sessions[1].loadUnit='lb'],
    ['duplicate exercise row',x=>x.sessions[0].exercises.push(clone(x.sessions[0].exercises[0]))],
    ['uncommitted source set',x=>x.sessions[0].exercises[0].sets[0].committed=false],
    ['malformed source flag',x=>x.sessions[0].exercises[0].sets[0].warmup='false'],
    ['malformed source weight',x=>x.sessions[0].exercises[0].sets[0].w={}],
    ['unexpected split-side field in a non-unilateral source',x=>x.sessions[0].exercises[0].sets[0].rL=9],
    ['malformed split-side flag in a source',x=>x.sessions[0].exercises[0].sets[0].lrSplit='false'],
    ['undated possible exposure',x=>x.sessions.push({id:'undated',exercises:[{id:'bb-bench',sets:[{w:50,r:10}]}]})],
    ['unknown row in a source workout',x=>x.sessions[0].exercises.push({sets:[{w:50,r:10}]})],
    ['later ambiguous source set',x=>x.sessions[1].exercises[0].sets[0].r=null]
  ]){
    const x=clone(s);mutate(x);let r;try{r=option(x);}catch(e){errors.push(name+': '+e.message);}
    check(name+' cannot establish the selected history',!!r && r.status!=='option',JSON.stringify(r));
  }
  const future=clone(s),original=option(s);future.sessions.push({...clone(future.sessions[1]),date:now+D,startedAt:now+H});
  const f=option(future);
  check('a future completion with the same ID cannot become earlier history',f.status==='option' &&
    JSON.stringify(f.history)===JSON.stringify(original.history),JSON.stringify(f));
  const spanning=clone(s);spanning.sessions.push({...clone(spanning.sessions[1]),id:'ongoing',date:now+H,startedAt:now-H});
  check('a known workout spanning the as-of time withholds the affected exercise history',option(spanning).status!=='option');
  const oldUnit=clone(s);oldUnit.sessions[0].loadUnit='lb';const unitlessCount=option(oldUnit);
  check('set counts do not compare an older different-unit load, while the latest baseline keeps its matching unit',
    unitlessCount.status==='option' && unitlessCount.history.target.work.sets===6 && unitlessCount.history.target.baseline.w===50);
  const edge=clone(s);edge.sessions[0].date=now-28*D;edge.sessions[0].startedAt=edge.sessions[0].date-H;
  check('the exact elapsed 28-day lower bound is included',option(edge).status==='option');
  edge.sessions[0].date--;edge.sessions[0].startedAt--;
  check('a workout one millisecond before the 28-day bound does not establish two observations',option(edge).status==='history');
  /* The option deliberately uses 28 elapsed 24-hour periods, not 28 local
     dates. Repeat exact-boundary checks around transitions in several zones. */
  for(const local of ['2026-03-15T12:00:00','2026-10-15T12:00:00','2026-11-08T12:00:00']){
    const at=+new Date(local),x=state();x.sessions=[record('boundary',at-28*D),record('latest',at-5*D)];
    check(local+': exact elapsed boundary remains included across offset changes',
      w.intelligencePriorityHistory(x,'bb-bench',at,'kg')?.work.sessions===2);
    x.sessions[0].date--;x.sessions[0].startedAt--;
    check(local+': one millisecond outside the elapsed boundary is excluded across offset changes',
      w.intelligencePriorityHistory(x,'bb-bench',at,'kg')===null);
  }
}
{
  const {s,o,snap,session}=completed(),r=outcome(s);
  check('the completed option has a structurally validated start snapshot',!!w.intelligencePrioritySnapshot(snap));
  check('the review separates original, chosen and actually recorded sets',r && r.items[0].before===3 &&
    r.items[0].planned===4 && r.items[0].recorded===4 && r.items[1].before===3 && r.items[1].planned===2 && r.items[1].recorded===2);
  check('matching rows and prescriptions are reported as matched',r && r.matches);
  check('prior recorded sources and report sources can be rechecked',r && r.gateSources && r.items.every(x=>x.historyOK));
  check('matching-repetition observations retain both prior and actual loads',r && r.items[0].comparison.before.w===50 &&
    r.items[0].comparison.after===52.5 && r.items[1].comparison.before.w===10 && r.items[1].comparison.after===12);
  const general=w.intelligenceSessionOutcome(s,session,now+40*M);
  check('the existing outcome and later-follow-up mechanism also sees the actual option counts',general &&
    general.items[0].planned===4 && general.items[1].planned===2 && general.items.every(x=>x.followup.status==='waiting'));
  const later=clone(s),finish=now+30*M,follow=record('later',now+5*D,3,2);
  follow.exercises[0].sets.forEach(x=>x.w=55);follow.exercises[1].sets.forEach(x=>x.w=14);
  later.sessions.push(follow);later.feelings.push({id:'after-fatigue',date:finish+H,fatigue:2,fatigueChosen:true});
  const laterSession=later.sessions.find(x=>x.id==='new'),laterReview=w.intelligenceSessionOutcome(later,laterSession,now+6*D);
  check('the existing later review compares the first compatible follow-up and separately reports later fatigue',
    laterReview && laterReview.items[0].followup.status==='available' && laterReview.items[0].followup.after.w===55 &&
    laterReview.items[1].followup.status==='available' && laterReview.items[1].followup.after.w===14 &&
    laterReview.feeling && laterReview.feeling.id==='after-fatigue' && laterReview.feeling.level===2);
  const firstBad=clone(later),early=record('earlier-incompatible',now+3*D,3,2);early.loadUnit='lb';firstBad.sessions.push(early);
  const withheld=w.intelligenceSessionOutcome(firstBad,firstBad.sessions.find(x=>x.id==='new'),now+6*D);
  check('an incompatible first follow-up is not skipped in favour of a more favourable later one',
    withheld && withheld.items.every(x=>x.followup.status==='incompatible'));
  const changed=clone(s);changed.sessions[0].exercises[0].sets[0].w=49;const changedR=outcome(changed);
  check('editing a prior target source withholds its comparison without fabricating a new baseline',changedR &&
    !changedR.items[0].historyOK && changedR.items[0].comparison===null && changedR.items[1].historyOK);
  const removed=clone(s);removed.sessions=removed.sessions.filter(x=>x.id!=='older');
  check('deleting a prior source withholds both historical comparisons',outcome(removed).items.every(x=>!x.historyOK && !x.comparison));
  const unit=clone(s);unit.profile.unit='lb';
  check('a changed display unit cannot relabel prior weights',outcome(unit).items.every(x=>!x.historyOK && !x.comparison));
  const noRep=clone(s);noRep.sessions.find(x=>x.id==='new').exercises[0].sets.forEach(x=>x.r=8);
  check('no matching-repetition set yields no invented target comparison',outcome(noRep).items[0].comparison===null);
  const split=clone(s);split.sessions.find(x=>x.id==='new').exercises[1].sets[0].lrSplit=true;
  check('split unilateral data is not treated as a shared-repetition comparison',outcome(split).items[1].comparison===null);
  const different=clone(s),row=different.sessions.find(x=>x.id==='new').exercises[1];row.sets.pop();row.skippedCount=1;
  const dr=outcome(different);check('a skipped set is recorded separately and does not falsely match the option',
    dr && !dr.matches && dr.items[1].recorded===1);
  const omitted=clone(s);omitted.sessions.find(x=>x.id==='new').exercises.pop();
  check('a missing exercise row is unknown rather than zero recorded work',outcome(omitted).items[1].recorded===null && !outcome(omitted).matches);
  const empty=clone(s);empty.sessions.find(x=>x.id==='new').exercises[1].sets=[];
  check('an explicitly present empty set list is zero recorded, not proof of no outside work',outcome(empty).items[1].recorded===0);
  const invalid=clone(s);invalid.sessions.find(x=>x.id==='new').exercises[1].sets[0].committed=false;
  check('an uncommitted actual set makes that count unknown',outcome(invalid).items[1].recorded===null && !outcome(invalid).matches);
  const planEdit=clone(s);planEdit.sessions.find(x=>x.id==='new').exercises[0].plan.rir=4;
  check('changed saved effort targets do not match the preview',!outcome(planEdit).matches);
  const sleep=clone(s);sleep.sleep=[];
  check('deleting a sleep source withholds verification of the start context',!outcome(sleep).gateSources);
  const competing=clone(s);competing.sleep.push({...competing.sleep[0],id:'overlap'});
  check('adding a competing backdated sleep report withholds start context verification',!outcome(competing).gateSources);
  const feel=clone(s);feel.feelings[0].fatigue=1;
  check('editing the fatigue source withholds start context verification',!outcome(feel).gateSources);
  const fatigue=clone(s);fatigue.feelings.push({id:'undated',fatigueChosen:true,fatigue:0});
  check('an undated fatigue source prevents verifying the captured context',!outcome(fatigue).gateSources);
  const duplicate=clone(s);duplicate.sessions.push({...clone(duplicate.sessions.find(x=>x.id==='new')),id:'other'});
  check('a tied or overlapping completion makes the option review unavailable',outcome(duplicate)===null);
  const future=clone(s);check('a not-yet-completed workout cannot be reviewed',w.intelligencePriorityOutcome(future,
    future.sessions.find(x=>x.id==='new'),now+20*M)===null);
  const beforeRead=JSON.stringify(s);outcome(s);w.intelligenceSessionOutcome(s,session,now+40*M);
  check('reading the outcome does not change the saved plan or recorded data',JSON.stringify(s)===beforeRead);
}
{
  const {s,snap}=completed();
  for(const [name,mutate] of [
    ['missing marker',x=>delete x.adaptationKind],['wrong marker',x=>x.adaptationKind='other'],
    ['missing option',x=>delete x.priorityOption],['different option version',x=>x.priorityOption.version=2],
    ['combined time and priority options',x=>x.timeOption={version:1}],
    ['missing original entry',x=>x.priorityOption.original.pop()],
    ['missing chosen entry',x=>x.exercises.pop()],['duplicate chosen ID',x=>x.exercises[1].id=x.exercises[0].id],
    ['swapped original IDs',x=>x.priorityOption.original.reverse()],
    ['zero original donor',x=>x.priorityOption.original[1].sets=0],
    ['extra target set',x=>x.exercises[0].planned++],['unchanged donor count',x=>x.exercises[1].planned++],
    ['zero chosen donor',x=>x.exercises[1].planned=0],['target over five',x=>{x.priorityOption.original[0].sets=5;x.exercises[0].planned=6;}],
    ['empty priority list',x=>x.priorityOption.priorities=[]],['duplicate priority muscle',x=>x.priorityOption.priorities.push('chest')],
    ['invented priority muscle',x=>x.priorityOption.priorities=['invented']],
    ['wrong target muscle',x=>x.priorityOption.muscle='biceps'],
    ['donor also prioritised',x=>x.priorityOption.priorities.push('biceps')],
    ['missing sleep context',x=>delete x.priorityOption.gate.sleep],['missing fatigue context',x=>delete x.priorityOption.gate.fatigue],
    ['changed sleep duration',x=>x.priorityOption.gate.sleep.hours=9],['future sleep',x=>x.priorityOption.gate.sleep.end=now],
    ['future fatigue',x=>x.priorityOption.gate.fatigue.date=now],['invalid fatigue',x=>x.priorityOption.gate.fatigue.level=4],
    ['different unit',x=>x.priorityOption.unit='lb'],['no history',x=>delete x.priorityOption.history]
  ]){
    const copy=clone(snap);mutate(copy);
    check(name+' cannot establish a valid frozen priority choice',w.intelligencePrioritySnapshot(copy)===null);
    const row={id:'db-curl',plan:{sets:2,reps:[6,10],rir:2},sets:[]}, ref=active(copy,row);
    check(name+' holds live donor progression instead of inventing its floor',ref.priorityFloorUnknown===true &&
      w.recommend(s,'db-curl',now,ref).rule==='R4');
    const result=clone(s);result.sessions.find(x=>x.id==='new').decisionSnapshot=copy;
    check(name+' makes its retrospective choice review unavailable',outcome(result)===null);
  }
  const stripped=clone(snap);delete stripped.adaptationKind;delete stripped.priorityOption;
  check('stripping both marker and option is indistinguishable from an ordinary imported snapshot',
    active(stripped,{id:'db-curl',plan:{sets:2},sets:[]}).priorityFloorUnknown!==true);
  w.eval('ACTIVE=null');
}
{
  const copy=w.eval('INTEL_PRIORITY_COPY'),langs=w.eval('LANGS');
  const placeholders=s=>(s.match(/\{[^{}]+\}/g)||[]).sort().join('|');
  for(const [key,values] of Object.entries(copy)){
    check(key+' exists in all seven languages',values.length===7 && values.every(x=>typeof x==='string' && x.trim()));
    check(key+' preserves the same interpolation placeholders in all languages',values.every(x=>placeholders(x)===placeholders(values[0])));
    check(key+' is installed in each language dictionary',langs.every((lang,i)=>w.eval('T')[lang]['intel.'+key]===values[i]));
  }
}

if(errors.length) {errors.forEach(e=>console.error('  ERROR '+e));failed+=errors.length;}
console.log(`Priority intelligence: ${passed}/${passed+failed}`);dom.window.close();if(failed)process.exit(1);
