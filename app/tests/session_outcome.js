/* Synthetic, read-only planned-workout timeline tests. These do not validate
   recommendations, establish causation or substitute for a clinical review. */
const fs=require('fs'),path=require('path');
const {JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..');let passed=0,failed=0;
function check(name,ok,detail){
  if(ok){passed++;console.log('  PASS  '+name);}
  else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}
}
let html=fs.readFileSync(path.join(root,'index.html'),'utf8')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,p)=>'<style>'+fs.readFileSync(path.join(root,p),'utf8')+'</style>')
  .replace(/<script src="([^"]+)"><\/script>/g,(_,p)=>'<script>'+fs.readFileSync(path.join(root,p),'utf8')+'</script>');
const vc=new VirtualConsole(),errors=[];vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/index.html',virtualConsole:vc});
const w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;w.boot();w.chooseLang('en');w.finishOnboarding();
const H=3600000,D=24*H,now=+new Date('2026-10-30T12:00:00'),begin=now-8*D;
const clone=x=>JSON.parse(JSON.stringify(x));
const exercise=(id,sets)=>({id,sets});
const plan={id:'A',name:'Upper',focus:['chest'],exercises:[
  {id:'bb-bench',sets:2,reps:[6,10],rir:2},{id:'ohp',sets:2,reps:[6,10],rir:2}]};
function workout(id,start,date,rows,unit='kg'){
  return {id,startedAt:start,date,planId:'A',loadUnit:unit,exercises:rows};
}
function fixture(){
  const s=w.defaultState();Object.assign(s.profile,{unit:'kg',shiftType:'none'});
  s.sessions=[workout('baseline',begin-3*D-H,begin-3*D,[exercise('bb-bench',[{w:50,r:8}])])];
  s.sleep=[{id:'sleep',start:w.toLocalInput(begin-12*H),end:w.toLocalInput(begin-4*H)}];
  const snap=w.intelligenceDecisionSnapshot(s,plan,begin);
  const first=workout('first',begin,begin+H,[exercise('bb-bench',[{w:60,r:8},{w:60,r:8}]),
    exercise('ohp',[]),exercise('db-bench',[{w:20,r:8}])]);first.decisionSnapshot=snap;s.sessions.push(first);
  const nextStart=begin+4*D, nextSnap=w.intelligenceDecisionSnapshot(s,plan,nextStart);
  const next=workout('next',nextStart,nextStart+H,[exercise('bb-bench',[{w:70,r:8},{w:71,r:6}])]);
  next.decisionSnapshot=nextSnap;s.sessions.push(next);
  s.feelings=[{id:'later-feel',date:first.date+4*H,fatigue:2,fatigueChosen:true}];
  return s;
}
const report=s=>w.intelligenceSessionOutcome(s,s.sessions[1],now);
const by=(r,id='bb-bench')=>r && r.items.find(x=>x.id===id);
{
  const s=fixture(),before=JSON.stringify(s),decision=JSON.stringify(w.decidePlan(s,plan,now)),r=report(s),b=by(r);
  check('review derives the saved starting status and reason categories without recalculating the past',
    r && r.status===s.sessions[1].decisionSnapshot.status && JSON.stringify(r.reasons)===JSON.stringify(s.sessions[1].decisionSnapshot.reasonKeys));
  check('the frozen target is linked to the unique matching exercise and planned count',
    b.target && b.target.id==='bb-bench' && b.target.load===s.sessions[1].decisionSnapshot.exercises[0].load && b.planned===2);
  check('recorded work keeps only the actual working sets and the original unit',
    b.work==='recorded' && b.sets.length===2 && b.sets[1].w===60 && b.unitOK && r.unit==='kg');
  check('the first later completed same-rep loaded result is linked in a bounded window',
    b.followup.status==='available' && b.followup.before.w===60 && b.followup.before.r===8 &&
    b.followup.date===s.sessions[2].date && b.followup.after.w===70 && Math.abs(b.followup.change-100/6)<1e-8);
  check('the next target is the subsequently saved snapshot, not a recomputed present-day suggestion',
    b.nextTarget && b.nextTarget.load===s.sessions[2].decisionSnapshot.exercises[0].load);
  check('an explicit later feeling is shown separately, not a claimed consequence of training',
    r.feeling && r.feeling.id==='later-feel' && r.feeling.level===2 && r.feeling.date===s.sessions[1].date+4*H);
  check('an unperformed planned exercise remains no recorded work, not a failed session',
    by(r,'ohp').work==='none' && by(r,'ohp').sets.length===0 && by(r,'ohp').followup===null);
  check('other recorded work remains its own exercise rather than an inferred substitution',
    r.extra.length===1 && r.extra[0].id==='db-bench' && r.extra[0].sets.length===1);
  check('building the report changes neither the log nor the safety decision',
    JSON.stringify(s)===before && JSON.stringify(w.decidePlan(s,plan,now))===decision);
  check('the view never claims accuracy, growth or causation',w.t('intel.outcomeLimit').includes('predictive accuracy') &&
    w.t('intel.outcomeLimit').includes('Safety advice comes first'));
}
{
  const s=fixture(), end=s.sessions[1].date, beforeNext=s.sessions[2].startedAt-1;
  check('a later workout is never used before its completion',
    by(w.intelligenceSessionOutcome(s,s.sessions[1],beforeNext)).followup.status==='waiting');
  check('a later feeling is not visible before its actual recorded time',
    w.intelligenceSessionOutcome(s,s.sessions[1],end+H).feeling===null);
  s.sessions.splice(2,1);
  check('a missing follow-up stays waiting during the 28-day interval',by(report(s)).followup.status==='waiting');
  check('after the window a missing follow-up is reported as none, not a negative result',
    by(w.intelligenceSessionOutcome(s,s.sessions[1],end+29*D)).followup.status==='none');
}
{
  const s=fixture();
  s.sessions.push(workout('later',begin+6*D,begin+6*D+H,[exercise('bb-bench',[{w:90,r:8}])]));
  s.sessions[2].exercises[0].sets=[{w:70,r:7}];
  check('a first incompatible repetition count is not skipped for a favourable later result',by(report(s)).followup.status==='incompatible');
  s.sessions[2].exercises[0].sets=[{w:70,r:8},{w:'',r:8}];
  check('an incomplete set in the first later exercise withholds its entire comparison',by(report(s)).followup.status==='incompatible');
  s.sessions[2].exercises[0].sets=[{w:70,r:8,committed:false}];
  check('an explicitly uncommitted follow-up is never treated as performed work',by(report(s)).followup.status==='incompatible');
  s.sessions[2].exercises[0].sets=[{w:70,r:8,warmup:'false'}];
  check('a malformed warm-up flag cannot hide a first result',by(report(s)).followup.status==='incompatible');
  s.sessions[2].exercises[0].sets=[{w:70,r:8}];s.sessions[2].loadUnit='lb';
  check('a different recorded later load unit prevents a comparison',by(report(s)).followup.status==='incompatible');
  s.sessions[2].loadUnit='kg';s.sessions[2].startedAt=s.sessions[1].date-1;
  check('overlapping workouts cannot establish the order of the compared work',by(report(s)).followup.status==='incompatible');
}
{
  const s=fixture();s.sessions.push(workout('tied',begin+2*D,s.sessions[2].date,[exercise('bb-bench',[{w:72,r:8}])]));
  check('two completed workouts at the first follow-up timestamp are withheld',by(report(s)).followup.status==='incompatible');
  s.sessions.pop();s.sessions.push(workout('same-end',begin-1,s.sessions[1].date,[exercise('bb-bench',[{w:62,r:8}])]));
  check('a relevant workout tied to the original completion cannot be silently skipped',by(report(s)).followup.status==='incompatible');
  s.sessions.pop();s.sessions.push({id:'undated',exercises:[exercise('bb-bench',[{w:62,r:8}])]});
  check('an undated relevant workout leaves the later order unknown',by(report(s)).followup.status==='incompatible');
}
{
  const s=fixture();delete s.sessions[2].decisionSnapshot;
  let b=by(report(s));
  check('later work can be shown without pretending an unsaved future suggestion exists',
    b.followup.status==='available' && b.nextTarget===null);
  const template=fixture().sessions[2].decisionSnapshot;
  const mutations=[x=>x.at++,x=>x.planId='B',x=>x.version=2,x=>x.loadUnit='lb',
    x=>x.exercises.push(clone(x.exercises[0])),x=>x.exercises[0].unit='lb',
    x=>x.exercises[0].axis='time',x=>x.exercises[0].mode='timed',
    x=>x.exercises[0].rangeUnit='time',x=>x.exercises[0].targetReps={n:8},
    x=>x.exercises[0].load='heavy',x=>x.exercises[0].load=-1];
  for(const [i,mutate] of mutations.entries()){
    s.sessions[2].decisionSnapshot=clone(template);mutate(s.sessions[2].decisionSnapshot);
    b=by(report(s));check('malformed or mismatched future suggestion is withheld '+(i+1),
      b.followup.status==='available' && b.nextTarget===null);
  }
}
{
  const s=fixture(),first=s.sessions[1];first.decisionSnapshot.exercises.push(clone(first.decisionSnapshot.exercises[0]));
  let b=by(report(s));
  check('repeated planned exercise slots have neither a fabricated target nor a matched outcome',
    b.work==='ambiguous' && b.target===null && b.planned===null && b.followup===null);
  first.decisionSnapshot.exercises.pop();first.exercises.push(exercise('bb-bench',[{w:65,r:8}]));
  b=by(report(s));check('repeated logged rows cannot be matched to one planned slot',b.work==='ambiguous' && b.followup===null);
  first.exercises.pop();first.exercises[0].sets.push({w:70,r:8,committed:false});
  b=by(report(s));check('incomplete or uncommitted current work is not presented as a complete exposure',b.work==='ambiguous' && b.followup===null);
  first.exercises[0].sets.pop();first.loadUnit='lb';b=by(report(s));
  check('current loaded values are withheld when the recorded and current units differ',!b.unitOK && b.followup.status==='incompatible');
  const overview=w.intelSessionReview(s,first);
  check('the compact review also refuses to relabel a mismatched actual load as the current unit',
    overview.includes(w.t('intel.outcomeActualUnit')) && !overview.includes('60 kg'));
}
{
  const base=fixture();
  const mutations=[x=>delete x.sessions[1].decisionSnapshot,x=>x.sessions[1].decisionSnapshot.version=2,
    x=>x.sessions[1].startedAt++,x=>x.sessions[1].date=x.sessions[1].startedAt,
    x=>x.sessions[1].date=now+D,x=>x.sessions[1].decisionSnapshot.planId='B',
    x=>{x.sessions[1].planId='';x.sessions[1].decisionSnapshot.planId='';},
    x=>x.sessions[1].decisionSnapshot.exercises=[],x=>x.sessions[1].exercises={},
    x=>x.sessions.push(clone(x.sessions[1])),x=>delete x.sessions[1].id];
  for(const [i,mutate] of mutations.entries()){
    const s=clone(base);mutate(s);
    check('missing, duplicated or impossible source is withheld '+(i+1),report(s)===null);
  }
  const bad=clone(base);bad.sessions[1].decisionSnapshot.status='not-a-status';
  check('an unknown stored decision cannot be relabelled as ready',report(bad).status==='unknown');
  bad.sessions[1].decisionSnapshot.reasonKeys=['toString','sleep'];
  check('unexpected reason keys remain data rather than inherited labels',
    report(bad).reasons.includes('toString') && report(bad).reasons.includes('sleep'));
}
{
  const s=fixture(), original=s.sessions[1].date;s.sessions[1].date=String(original);
  const before=JSON.stringify(s),r=report(s),normalized=w.trainingModel(s,now).sessions.find(x=>x.id==='first');
  check('a unique numeric-string completion remains the original read-only source for the detailed review',
    r && by(r).followup.status==='available' && by(r).followup.before.date===original &&
    by(r).followup.after.w===70 && r.feeling?.level===2 && JSON.stringify(s)===before);
  const compact=w.intelSessionReview(s,normalized),checksum=w.intelligenceResponseChecksum(s.sessions[1]);
  check('the normalized overview clone exposes the correct indexed original and its raw checksum',
    normalized!==s.sessions[1] && normalized.date===original && compact.includes('data-act="openIntelWorkoutOutcome" data-a1="1"') &&
    compact.includes('data-a2="'+checksum+'"') && compact.includes(w.dateLabel(original)));
  s.sessions[1].startedAt=String(s.sessions[1].startedAt);
  const normalizedStart=w.trainingModel(s,now).sessions.find(x=>x.id==='first');
  check('a numeric-string start is compared as the same instant without rewriting either stored timestamp',
    by(report(s)).followup.status==='available' && w.intelSessionReview(s,normalizedStart).includes('data-act="openIntelWorkoutOutcome"') &&
    typeof s.sessions[1].startedAt==='string' && typeof s.sessions[1].date==='string');
  const stale=w.trainingModel(s,now).sessions.find(x=>x.id==='first');s.sessions[1].note='edited after rendering';
  check('a changed source is not guessed from its stale normalized clone',!w.intelSessionReview(s,stale).includes('data-act="openIntelWorkoutOutcome"'));
  delete s.sessions[1].note;s.sessions.push(clone(s.sessions[1]));
  check('duplicated IDs prevent choosing a normalized overview source and detailed matching',
    !w.intelSessionReview(s,normalized).includes('data-act="openIntelWorkoutOutcome"') && report(s)===null);
  for(const date of ['',true,{},'2026-10-30','-1','12.5']){
    const x=fixture();x.sessions[1].date=date;
    let value;try{value=report(x);}catch(e){value='threw '+e.message;}
    check('unsafe or non-digit session date is not coerced: '+JSON.stringify(date),value===null,String(value));
    const start=fixture();start.sessions[1].startedAt=date;
    check('unsafe or non-digit start time is not coerced: '+JSON.stringify(date),report(start)===null);
  }
}
{
  const s=fixture(),t=s.sessions[1].date;
  s.feelings=[{id:'old-zero',date:t+H,fatigue:0},{id:'valid',date:t+2*H,fatigue:1,fatigueChosen:true}];
  check('an unselected old zero is not reported as explicitly absent fatigue',report(s).feeling.id==='valid');
  s.feelings=[{id:'f',date:t+H,fatigue:2,fatigueChosen:true},{id:'g',date:t+H,fatigue:3,fatigueChosen:true}];
  check('simultaneous feeling entries are ambiguous, rather than selecting a preferred report',report(s).feeling===null);
  s.feelings=[{id:'f',date:t+H,fatigue:9,fatigueChosen:true},{id:'g',date:t+2*H,fatigue:1,fatigueChosen:true}];
  check('a malformed first explicit feeling is not skipped for a later report',report(s).feeling===null);
  s.feelings=[{id:'f',date:t+49*H,fatigue:1,fatigueChosen:true}];
  check('a feeling beyond 48 hours is not presented as the nearby report',report(s).feeling===null);
  s.feelings=[{id:'f',fatigue:2,fatigueChosen:true},{id:'g',date:t+H,fatigue:1,fatigueChosen:true}];
  check('an undated explicit report prevents inventing a first feeling',report(s).feeling===null);
}
{
  const s=fixture(),snap=s.sessions[1].decisionSnapshot;
  const db=w.eval('EX_BY_ID');let valid=0;
  for(const ex of Object.values(db)){
    const p={id:'T',name:'Test',focus:[],exercises:[{id:ex.id,sets:1,reps:[6,10],rir:2}]};
    if(!w.validPlanSession(p))continue;
    const generated=w.intelligenceDecisionSnapshot(s,p,begin), item=generated.exercises[0];
    if(item && w.intelligenceSessionTarget(generated,item.id,'kg')) valid++;
    else check('generated target survives mode validation: '+ex.id,false,JSON.stringify(item));
  }
  check('generated snapshot targets across the exercise catalogue are handled',valid>70,String(valid));
  const bad=clone(snap);bad.exercises[0].id={toString:null};
  check('an object exercise ID cannot reach catalogue coercion',w.intelligenceSessionTarget(bad,'bb-bench','kg')===null);
  const corrupt=clone(s);corrupt.sessions.push({id:'hostile',date:{toString:null},exercises:[exercise('bb-bench',[{w:5,r:8}])]});
  let safe=false;try{safe=by(report(corrupt)).followup.status==='incompatible';}catch(_){}
  check('hostile undated imported values are withheld without a coercion crash',safe);
}
{
  const first=+new Date('2026-10-25T00:30:15Z'),second=+new Date('2026-10-25T01:30:45Z');
  const a=w.intelOutcomeTime(first),b=w.intelOutcomeTime(second);
  check('outcome timestamps retain seconds and a numeric UTC offset',/30:15 UTC[+−]\d\d:\d\d/.test(a) &&
    /30:45 UTC[+−]\d\d:\d\d/.test(b),a+' / '+b);
  if(process.env.TZ==='Europe/Paris') check('the repeated fall-back hour has distinct offsets',
    a.includes('02:30:15 UTC+02:00') && b.includes('02:30:45 UTC+01:00'),a+' / '+b);
}
check('no unexpected script errors during the model tests',errors.length===0,errors.join('; '));
dom.window.close();console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
