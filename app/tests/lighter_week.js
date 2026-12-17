/* Synthetic checks for optional, exercise-specific lighter-week reviews.
   The thresholds are engineering choices, not proof of recovery or causality. */
const fs=require('fs'),path=require('path');
const {JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..');let passed=0,failed=0;
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
html=html.replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,p)=>'<style>'+fs.readFileSync(path.join(root,p),'utf8')+'</style>');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(_,p)=>'<script>'+fs.readFileSync(path.join(root,p),'utf8')+'</script>');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/index.html',virtualConsole:vc});
const w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;w.boot();w.chooseLang('en');w.finishOnboarding();
const H=3600000,D=86400000,now=+new Date(2026,9,30,12,0,0);
const plan={id:'A',name:'Upper',focus:['chest'],exercises:[{id:'bb-bench',sets:2,reps:[6,10],rir:2}]};
const clone=x=>JSON.parse(JSON.stringify(x));
const workout=(date,weight,id,sets)=>({id:id,date:date,startedAt:date-H,planId:'A',loadUnit:'kg',
  exercises:[{id:'bb-bench',sets:sets || [{w:weight,r:8,rir:2}]}]});
function filled(){const s=w.defaultState();s.profile.unit='kg';s.plan={sessions:[clone(plan)]};
  s.sessions=[workout(now-12*D,80,'a'),workout(now-8*D,75,'b'),workout(now-4*D,70,'c')];
  s.feelings=[{id:'f',date:now-H,fatigue:2,fatigueChosen:true}];return s;}
const signal=s=>w.intelligenceLighterSignal(s,plan,now);
const create=s=>w.intelligenceLighterCreate(s,plan,'bb-bench',now);
const report=(s,r,at)=>w.intelligenceLighterReport(s,r,at);

{
  const s=filled(),before=JSON.stringify(s),recommendation=JSON.stringify(w.decidePlan(s,plan,now));
  const x=signal(s),r=create(s),assessment=w.intelligencePlan(s,plan,now);
  check('old and fresh states have no review without an explicit start',w.defaultState().intelligence.lighterWeeks.length===0 &&
    w.migrate({version:3,profile:{},sessions:[]}).intelligence.lighterWeeks.length===0);
  check('three declining same-rep loads and explicit moderate fatigue produce one transparent signal',
    x.candidates.length===1 && !x.blocked && x.candidates[0].samples.map(v=>v.w).join(',')==='80,75,70' &&
    x.fatigue.id==='f' && x.fatigue.level===2);
  check('the shared plan assessment carries the same signal without altering the safety verdict',
    assessment.lighter.candidates.length===1 && JSON.stringify(assessment.decision)===recommendation && JSON.stringify(s)===before);
  check('a prospective review fixes its exercise, unit, times and original evidence without writing',
    r && r.startedAt===now && r.endAt===now+7*D && r.planId==='A' && r.exerciseId==='bb-bench' && r.unit==='kg' &&
    r.samples.length===3 && r.fatigue.id==='f' && r.priorWork.sets===1 && JSON.stringify(s)===before);
  check('the newly created review is not an event until a user saves it',w.intelligenceLighterActive(s,now)===null);
  r.id='review';s.intelligence.lighterWeeks.push(r);
  check('an active review blocks a second overlapping review',w.intelligenceLighterActive(s,now)===r && !create(s));
  check('a stored review does not change the underlying training recommendation',
    JSON.stringify(w.decidePlan(s,plan,now))===recommendation);
  check('a review has no follow-up before its full seven-day window ends',
    report(s,r,now+6*D).finished===false && report(s,r,now+6*D).outcome===null);
  check('a later review can be started only after the active interval ends',
    w.intelligenceLighterActive(s,now+7*D)===null);
}
{
  const mutations=[
    s=>s.feelings=[],
    s=>{delete s.feelings[0].fatigueChosen;},
    s=>{s.feelings[0].fatigue=1;},
    s=>{s.feelings[0].date=now-37*H;},
    s=>s.feelings.push(clone(s.feelings[0])),
    s=>s.feelings.push({id:'later-unknown',date:now-1000,fatigue:null}),
    s=>s.sessions.pop(),
    s=>{s.sessions[1].exercises[0].sets[0].w=80;},
    s=>{s.sessions[0].exercises[0].sets[0].w=72;},
    s=>{s.sessions[1].exercises[0].sets[0].r=9;},
    s=>{s.sessions[0].date=now-29*D;s.sessions[0].startedAt=now-29*D-H;},
    s=>{s.sessions[2].date=now-15*D;s.sessions[2].startedAt=now-15*D-H;},
    s=>{s.sessions[0].date=s.sessions[1].date+H;s.sessions[0].startedAt=s.sessions[1].date;},
    s=>{delete s.sessions[1].startedAt;},
    s=>{s.sessions[1].startedAt=s.sessions[1].date+1000;},
    s=>{s.sessions[1].startedAt=s.sessions[0].date-H;},
    s=>{s.sessions[2].startedAt=s.sessions[1].date-H;},
    s=>{delete s.sessions[1].id;},
    s=>{s.sessions[1].id=s.sessions[0].id;},
    s=>{s.sessions[1].loadUnit='lb';},
    s=>{delete s.sessions[1].loadUnit;},
    s=>{s.sessions[1].exercises[0].sets.push({w:'',r:8});},
    s=>{s.sessions[1].exercises[0].sets[0].committed=false;},
    s=>{s.sessions[1].exercises[0].sets[0].skipped='false';},
    s=>{s.sessions[1].exercises[0].sets[0].warmup='false';},
    s=>{s.sessions[1].exercises.push(clone(s.sessions[1].exercises[0]));},
    s=>{s.sessions[2].exercises[0].sets[0].w=76;},
    s=>{s.sessions[0].exercises[0].sets[0].w=71;s.sessions[1].exercises[0].sets[0].w=70.5;},
    s=>{s.profile.unit='lb';}
  ];
  mutations.forEach((f,i)=>{const s=filled();f(s);check('insufficient or ambiguous trigger is withheld ('+i+')',signal(s).candidates.length===0);});
  const s=filled();s.sessions.push(workout(now-D,65,'newest',[{w:65,r:8,skipped:'false'}]));
  check('a malformed later set cannot be skipped to resurrect an older signal',signal(s).candidates.length===0);
  const skipped=filled();skipped.sessions.push(workout(now-D,65,'skipped',[{w:65,r:8,skipped:true}]));
  check('a genuinely skipped later row does not masquerade as performed work',signal(skipped).candidates.length===1);
  const undated=filled();undated.sessions.push(workout(null,65,'undated'));
  check('an undated row for the exercise cannot be silently ordered behind the three candidates',signal(undated).candidates.length===0);
  undated.sessions.at(-1).exercises[0].id='ohp';
  check('an undated unrelated exercise does not fabricate or block this exercise history',signal(undated).candidates.length===1);
  const unrecognisable=filled();unrecognisable.sessions.push({id:'unknown',date:now-D});
  check('a newer unrecognisable session cannot be ignored when selecting the trigger',signal(unrecognisable).candidates.length===0);
  const undatedFeel=filled();undatedFeel.feelings.push({id:'no-time',fatigue:1,fatigueChosen:true});
  check('an explicitly selected fatigue report without a date withholds the trigger',signal(undatedFeel).candidates.length===0);
  const duplicate=clone(plan);duplicate.exercises.push(clone(duplicate.exercises[0]));
  check('a duplicated exercise in a planned session is not eligible',
    w.intelligenceLighterSignal(filled(),duplicate,now).candidates.length===0);
  const unrecognised=clone(plan);unrecognised.exercises[0].id='__proto__';
  check('unknown or nonloaded exercises cannot become signals',
    w.intelligenceLighterSignal(filled(),unrecognised,now).candidates.length===0 &&
    w.intelligenceLighterHistory(filled(),'pushup',now,'kg')===null);
  const stop=filled();stop.feelings[0].illness=1;
  const warning=signal(stop);
  check('illness keeps the existing stop decision and blocks starting an easier-week review',
    w.decidePlan(stop,plan,now).state==='stop' && warning.blocked && warning.candidates.length===1 && !create(stop));
  const sore=filled();sore.intelligence.soreness=[{id:'sore',date:now-H,muscle:'chest',level:3}];
  check('severe local soreness blocks the review rather than overriding rest advice',signal(sore).blocked && !create(sore));
  const edge=filled();edge.sessions[0].exercises[0].sets[0].w=80;edge.sessions[1].exercises[0].sets[0].w=78;
  edge.sessions[2].exercises[0].sets[0].w=76;
  check('exactly a five percent total decline qualifies but a smaller one does not',
    signal(edge).candidates.length===1 && (edge.sessions[2].exercises[0].sets[0].w=76.01,signal(edge).candidates.length===0));
  const limit=filled();[28,20,14].forEach((n,i)=>{limit.sessions[i].date=now-n*D;limit.sessions[i].startedAt=now-n*D-H;});
  limit.feelings[0].date=now-36*H;
  check('the 28-day, 14-day and 36-hour trigger boundaries are inclusive',signal(limit).candidates.length===1);
  limit.sessions[0].date--;limit.sessions[0].startedAt--;
  check('the oldest set one millisecond outside 28 days is excluded',signal(limit).candidates.length===0);
  limit.sessions[0].date++;limit.sessions[0].startedAt++;limit.sessions[2].date--;limit.sessions[2].startedAt--;
  check('the latest set one millisecond outside 14 days is excluded',signal(limit).candidates.length===0);
  limit.sessions[2].date++;limit.sessions[2].startedAt++;limit.feelings[0].date--;
  check('fatigue one millisecond outside 36 hours is excluded',signal(limit).candidates.length===0);
  for(const date of [new Date(2026,2,7,12),new Date(2026,2,28,12),new Date(2026,9,24,12),new Date(2026,9,31,12)]){
    const at=+date,x=filled();x.sessions=[12,8,4].map((n,i)=>workout(at-n*D,80-5*i,'dst-'+i));
    x.feelings=[{id:'dst-f',date:at-H,fatigue:2,fatigueChosen:true}];
    const row=w.intelligenceLighterCreate(x,plan,'bb-bench',at);
    check('the '+w.dateKey(at)+' local-DST-adjacent review uses exactly 168 elapsed hours and distinct dates',
      row && row.endAt-row.startedAt===168*H && new Set(row.samples.map(v=>w.dateKey(v.date))).size===3);
  }
}
{
  const s=filled(),r=create(s);r.id='one';s.intelligence.lighterWeeks.push(r);
  const during=workout(now+2*D,65,'during',[{w:65,r:8},{w:20,r:8,warmup:true},{w:60,r:8,skipped:true}]);
  s.sessions.push(during);
  let x=report(s,r,now+7*D);
  check('finished review counts only saved working sets in equal seven-day finish-time windows',
    x.finished && x.evidence && x.prior.sets===1 && x.prior.sessions===1 && x.during.sets===1 && x.during.sessions===1);
  check('no future workout or feeling is invented as an outcome',x.outcome.status==='waiting' && x.feeling===null);
  check('the unlogged exercise is not a fabricated no-training claim',
    w.intelligenceLighterWork(s,'bb-bench',now,now+D,now+7*D).sets===0);
  s.sessions.push(workout(now+9*D,72,'post'));s.feelings.push({id:'after',date:now+8*D,fatigue:1,fatigueChosen:true});
  x=report(s,r,now+10*D);
  check('the first same-rep follow-up shows actual load change from the frozen last baseline',
    x.evidence && x.outcome.status==='available' && x.outcome.before.w===70 && x.outcome.after.w===72 &&
    Math.abs(x.outcome.change-(72/70-1)*100)<1e-9);
  check('the first explicitly selected later fatigue report is displayed as a separate self-report',
    x.feeling && x.feeling.id==='after' && x.feeling.level===1);
  const afterEnd=clone(s);afterEnd.feelings.push({id:'late',date:now+15*D,fatigue:3,fatigueChosen:true});
  check('later feelings outside the seven-day follow-up window cannot replace the first report',report(afterEnd,r,now+16*D).feeling.id==='after');
  const future=clone(s);future.sessions[4].date=now+20*D;future.sessions[4].startedAt=now+20*D-H;
  check('a future follow-up is not used as an outcome',report(future,r,now+10*D).outcome.status==='waiting');
  const missingFollowup=filled(),miss=create(missingFollowup);miss.id='miss';
  check('after 28 days without an outcome the review reports none rather than a predicted result',
    report(missingFollowup,miss,now+36*D).outcome.status==='none');
  const boundary=filled(),br=create(boundary);boundary.sessions.push(workout(br.endAt,65,'at-end'));
  let bounded=report(boundary,br,br.endAt);
  check('work completed exactly at the end is not counted during and a straddling workout cannot be a follow-up',
    bounded.during.sets===0 && bounded.outcome.status==='incompatible');
  const last=filled(),lr=create(last);last.sessions.push(workout(lr.endAt+28*D,72,'last-possible'));
  last.feelings.push({id:'last-feel',date:lr.endAt+7*D,fatigue:1,fatigueChosen:true});
  bounded=report(last,lr,lr.endAt+28*D);
  check('a workout at the 28-day endpoint and a feeling at the seven-day endpoint are retained',
    bounded.outcome.status==='available' && bounded.feeling.id==='last-feel');
  last.sessions[3].date++;last.sessions[3].startedAt++;last.feelings[1].date++;
  bounded=report(last,lr,lr.endAt+28*D+1);
  check('one millisecond beyond either follow-up endpoint is excluded',bounded.outcome.status==='none' && bounded.feeling===null);
  const prior=clone(s);prior.sessions[2].exercises[0].sets.push({w:50,r:8});
  check('changing prior work invalidates its frozen count while an unchanged best baseline remains usable',
    report(prior,r,now+10*D).prior===null && report(prior,r,now+10*D).evidence);
  const changed=clone(s);changed.sessions[2].exercises[0].sets[0].w=69;
  check('correcting a source baseline withholds the saved trigger and its follow-up comparison',
    !report(changed,r,now+10*D).evidence && report(changed,r,now+10*D).outcome===null);
  const removed=clone(s);removed.feelings.shift();
  check('deleting the original fatigue source withholds the trigger and outcome',
    !report(removed,r,now+10*D).evidence && report(removed,r,now+10*D).outcome===null);
  const backdated=clone(s);backdated.sessions.push(workout(now-D,60,'backdated'));
  check('a backdated workout invalidates the captured latest three and prior-work checksum',
    !report(backdated,r,now+10*D).evidence && report(backdated,r,now+10*D).prior===null);
  const undated=clone(s);undated.sessions.push(workout(null,60,'undated'));
  check('an undated relevant workout withholds both trigger and period counts rather than inventing an ordering',
    !report(undated,r,now+10*D).evidence && report(undated,r,now+10*D).prior===null &&
    report(undated,r,now+10*D).during===null && report(undated,r,now+10*D).outcome===null);
  const units=clone(s);w.convertStateUnits(units,'lb');
  check('a profile unit conversion withholds comparisons instead of relabelling frozen evidence',
    !report(units,r,now+10*D).evidence && report(units,r,now+10*D).outcome===null);
  const ambiguous=clone(s);ambiguous.feelings.push(clone(ambiguous.feelings[1]));
  check('a duplicate later feeling is not arbitrarily selected',report(ambiguous,r,now+10*D).feeling===null);
  const invalidFeeling=clone(s);invalidFeeling.feelings[1].fatigue='bad';
  invalidFeeling.feelings.push({id:'later-valid',date:now+9*D,fatigue:1,fatigueChosen:true});
  check('an invalid first explicit feeling is not replaced by a later valid report',report(invalidFeeling,r,now+10*D).feeling===null);
  const missingFeelDate=clone(s);missingFeelDate.feelings.push({id:'undated-feel',fatigue:1,fatigueChosen:true});
  check('an undated explicit feeling withholds the trigger and later feeling',
    !report(missingFeelDate,r,now+10*D).evidence && report(missingFeelDate,r,now+10*D).feeling===null);
  const missingRows=clone(s);missingRows.sessions.push({id:'unknown-first',date:now+8*D});
  check('an unrecognisable first post-window session cannot be skipped for a later better workout',
    report(missingRows,r,now+10*D).outcome.status==='incompatible');
  missingRows.sessions.at(-1).date=now+10*D;
  check('an unrecognisable session after the first relevant follow-up does not alter that result',
    report(missingRows,r,now+10*D).outcome.status==='available');
  const incomplete=clone(s);incomplete.sessions[3].exercises[0].sets.push({w:'',r:8});
  check('an incomplete relevant set makes the period count unknown, not smaller',report(incomplete,r,now+10*D).during===null);
  const overlap=clone(s), overlapping=workout(now+2*D+H,60,'overlap');overlapping.startedAt=now+2*D-H;
  overlap.sessions.push(overlapping);
  check('overlapping recorded workouts make the period count unknown instead of double-counting',
    report(overlap,r,now+10*D).during===null);
  const malformed=clone(s);malformed.sessions.push({id:'bad',date:now+D,exercises:{}});
  check('a malformed session inside a window cannot be assumed to contain no relevant work',report(malformed,r,now+10*D).during===null);
}
{
  const base=filled(),r=create(base);r.id='review';
  const changes=[
    x=>{x.sessions[3].loadUnit='lb';},
    x=>{delete x.sessions[3].startedAt;},
    x=>{x.sessions[3].startedAt=r.endAt-H;},
    x=>{x.sessions[3].startedAt=x.sessions[3].date+1;},
    x=>{x.sessions[3].exercises[0].sets=[{w:75,r:9}];},
    x=>{x.sessions[3].exercises[0].sets=[{w:'',r:8}];},
    x=>{x.sessions[3].exercises[0].sets[0].committed=false;},
    x=>{x.sessions[3].exercises[0].sets[0].warmup='false';},
    x=>{x.sessions[3].exercises.push(clone(x.sessions[3].exercises[0]));},
    x=>{x.sessions[3].id='a';},
    x=>{x.sessions.push(clone(x.sessions[3]));}
  ];
  changes.forEach((change,i)=>{const s=clone(base);s.sessions.push(workout(now+9*D,72,'first'));change(s);
    s.sessions.push(workout(now+12*D,90,'later'));
    const result=report(s,r,now+13*D);
    check('an incompatible first follow-up cannot be replaced with a later result ('+i+')',
      result && (result.outcome?.status==='incompatible' || (!result.evidence && result.outcome===null)));});
  const split=clone(base);split.sessions.push(workout(now+9*D,72,'first',[{w:72,r:8}]));
  split.sessions[3].exercises[0].sets[0].w=true;
  check('boolean imported values cannot become an actual follow-up load',report(split,r,now+10*D).outcome.status==='incompatible');
}
{
  const s=filled(),r=create(s);r.id='x';s.intelligence.lighterWeeks.push(r);
  const valid=w.prepareImport(JSON.stringify(s));
  check('valid review copies survive import unchanged',JSON.stringify(valid.intelligence.lighterWeeks)===JSON.stringify(s.intelligence.lighterWeeks));
  const bad=[{lighterWeeks:{}},{lighterWeeks:[{samples:{}}]},{lighterWeeks:[{samples:[{w:{}}]}]},
    {lighterWeeks:[{fatigue:[]}]},{lighterWeeks:[{fatigue:{level:'2'}}]},
    {lighterWeeks:[{priorWork:{sets:{}}}]},{lighterWeeks:[{startedAt:{}}]}];
  bad.forEach((v,i)=>{let refused=false;try{w.prepareImport(JSON.stringify({version:3,profile:{},sessions:[],intelligence:v}));}catch(e){refused=e.code==='invalid';}
    check('unsafe nested review imports are refused without replacing the log ('+i+')',refused);});
  const hostile=clone(r);hostile.samples='bad';
  check('a malformed review is safely preserved but never evaluated',report(s,hostile,now+8*D)===null);
  const keys=w.eval('Object.keys(INTEL_LIGHTER_COPY)'),langs=w.eval('LANGS.slice()');
  const text=(lang,key)=>w.eval(`T[${JSON.stringify(lang)}][${JSON.stringify('intel.'+key)}]`);
  const placeholders=v=>(v.match(/\{[a-zA-Z]+\}/g)||[]).sort().join(',');
  check('every lighter-week interface string exists in all seven languages',
    keys.every(k=>langs.every(l=>typeof text(l,k)==='string' && text(l,k).trim())));
  check('translated lighter-week strings preserve all English interpolation placeholders',
    keys.every(k=>langs.every(l=>placeholders(text(l,k))===placeholders(text('en',k)))));
  check('all model cases raised no uncaught JSDOM errors',errors.length===0,errors.join('; '));
}
dom.window.close();console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
