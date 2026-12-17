/* Forecast review: synthetic, local, observational records. These tests do
   not establish real-world forecast accuracy, recovery or clinical safety. */
const fs=require('fs'),path=require('path'),{JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..');let passed=0,failed=0;
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
let html=fs.readFileSync(path.join(root,'index.html'),'utf8')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,p)=>'<style>'+fs.readFileSync(path.join(root,p),'utf8')+'</style>')
  .replace(/<script src="([^"]+)"><\/script>/g,(_,p)=>'<script>'+fs.readFileSync(path.join(root,p),'utf8')+'</script>');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/index.html',virtualConsole:vc});
const w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;w.boot();w.chooseLang('en');w.finishOnboarding();
const H=3600000,D=24*H,now=+new Date('2026-10-30T12:00:00'),clone=x=>JSON.parse(JSON.stringify(x));
const plan={id:'A',name:'Upper',focus:['chest'],exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]};
function state(){
  const s=w.defaultState();Object.assign(s.profile,{unit:'kg',shiftType:'none'});
  s.plan={mode:'std',split:1,restSec:120,sessions:[clone(plan)]};
  s.sessions=[{id:'baseline',date:now-20*D,startedAt:now-20*D-H,planId:'A',loadUnit:'kg',
    exercises:[{id:'bb-bench',sets:[{w:50,r:8,rir:2}]}]}];
  s.sleep=[{id:'sleep',start:w.toLocalInput(now-13*H),end:w.toLocalInput(now-5*H)}];
  return s;
}
const template=w.intelligenceForecast(state(),plan,now,now+D);
function forecast(id,target,status='ready',outcome=null){
  return Object.assign({},template,{id,version:1,madeAt:target-D,forAt:target,status,
    outcome,reviewedAt:outcome ? target+H : null});
}
function session(s,id,start,end,status='ready'){
  const snap=w.intelligenceDecisionSnapshot(s,plan,start);snap.status=status;
  return {id,startedAt:start,date:end,planId:'A',loadUnit:'kg',decisionSnapshot:snap,
    exercises:[{id:'bb-bench',sets:[{w:60,r:8,rir:2}]}]};
}
const cohort=s=>w.intelligenceForecastCohort(s,now),evaluate=s=>w.intelligenceForecastEvaluation(s,now);
{
  const s=state(),before=JSON.stringify(s),r=evaluate(s);
  check('a fresh user has no fabricated forecast review or assessment',r.visible===0 && r.selected===0 && r.due===0 && r.reported===0);
  check('building an empty review does not change logs or opt the user into capture',JSON.stringify(s)===before && !s.intelligence.forecasts.length);
  check('the template comes from the real forecast engine with recorded inputs',template && template.version===1 &&
    template.relevantHistory && template.loggedSleep && template.status==='ready');
}
{
  const target=now-5*D,valid=forecast('valid',target,'ready','modify');
  const cases=[
    ['missing ID',f=>delete f.id],['blank ID',f=>f.id='  '],['unsupported version',f=>f.version=2],
    ['missing creation',f=>delete f.madeAt],['non-finite target',f=>f.forAt=Infinity],
    ['out-of-range Date',f=>f.forAt=9e15],['object timestamp',f=>f.madeAt={toString:null}],
    ['zero horizon',f=>f.forAt=f.madeAt],['backwards horizon',f=>f.forAt=f.madeAt-1],
    ['over-seven-day horizon',f=>f.forAt=f.madeAt+7*D+1],['unknown forecast',f=>f.status='unknown'],
    ['missing relevant history',f=>f.relevantHistory=false],['missing logged sleep',f=>f.loggedSleep=false],
    ['missing plan ID',f=>f.planId=''],['object plan ID',f=>f.planId={toString:null}],
    ['missing exercises',f=>f.exerciseIds=[]],['unknown exercise',f=>f.exerciseIds=['__proto__']],
    ['object exercise',f=>f.exerciseIds=[{toString:null}]],['too many exercise slots',f=>f.exerciseIds=Array(121).fill('bb-bench')]
  ];
  cases.forEach(([name,mutate])=>{const s=state(),f=clone(valid);mutate(f);s.intelligence.forecasts=[f];let r;
    try{r=cohort(s);}catch(e){errors.push(name+': '+e.message);}
    check(name+' is withheld without inventing a forecast',!!r && r.selected.length===0 && r.withheld===1);});
  const max=state();max.intelligence.forecasts=[Object.assign(clone(valid),{forAt:valid.madeAt+7*D})];
  check('the forecast engine’s seven-day horizon is inclusive',cohort(max).selected.length===1);
  const future=state();future.intelligence.forecasts=[valid,forecast('valid',now+3*D)];
  check('a later-created duplicate does not leak into an earlier as-of cohort',cohort(future).selected.length===1 && cohort(future).withheld===0);
  const missing=state();missing.intelligence.forecasts=[null,{}];
  check('malformed rows are disclosed as withheld without a crash',cohort(missing).visible===2 && cohort(missing).withheld===2);
}
{
  const s=state(),t=now-8*D;
  const first=forecast('first',t,'ready',null),repeat=forecast('repeat',t+H,'postpone','postpone');
  const boundary=forecast('boundary',t+D,'modify','ready'),future=forecast('future',now+H,'ready',null);
  s.intelligence.forecasts=[repeat,boundary,future,first];
  const before=JSON.stringify(s),r=cohort(s),e=evaluate(s);
  check('windows are selected by target time with exactly 24 elapsed hours accepted',
    r.selected.map(x=>x.id).join(',')==='first,boundary,future' && r.withheld===1);
  check('a not-yet-reached target is pending and does not contribute an outcome',e.selected===3 && e.due===2 && e.pending===1);
  check('an unreported selected forecast is missing, not a negative outcome',e.reported===1 && e.missing===1 && e.byStatus.ready.reported===0);
  check('the review shows actual feedback in the original forecast category',
    e.byStatus.modify.reports.ready===1 && e.byStatus.ready.reports.postpone===0);
  const modified=clone(s);modified.intelligence.forecasts.find(x=>x.id==='first').outcome='postpone';
  modified.intelligence.forecasts.find(x=>x.id==='first').reviewedAt=t+H;
  modified.intelligence.forecasts.find(x=>x.id==='repeat').outcome='ready';
  check('changing later outcomes cannot change which forecasts are selected',
    cohort(modified).selected.map(x=>x.id).join(',')===r.selected.map(x=>x.id).join(','));
  check('review and selection are read-only',JSON.stringify(s)===before);
  const reversed=clone(s);reversed.intelligence.forecasts.reverse();
  check('input order cannot change a non-tied selection',cohort(reversed).selected.map(x=>x.id).join(',')===r.selected.map(x=>x.id).join(','));
  const older=state(),a=forecast('older',t,'ready',null),b=forecast('later-save',t,'ready','postpone');b.madeAt++;
  older.intelligence.forecasts=[b,a];
  check('the earliest saved forecast wins a shared target even if a later one has feedback',cohort(older).selected[0].id==='older' && evaluate(older).reported===0);
  const tie=state(),x=forecast('a',t,'ready','ready'),y=forecast('b',t,'ready','postpone'),z=forecast('c',t+H,'ready','modify');
  tie.intelligence.forecasts=[x,y,z,forecast('next',t+D,'ready','ready')];
  check('exact creation-and-target ties are withheld without selecting a convenient outcome',
    cohort(tie).selected.map(v=>v.id).join(',')==='next' && cohort(tie).withheld===3);
  const dup=state();dup.intelligence.forecasts=[forecast('same',t,'ready','ready'),forecast('same',t+2*D,'ready','modify')];
  check('duplicate IDs withhold both saved sources',cohort(dup).selected.length===0 && cohort(dup).withheld===2);
}
{
  const t=now-6*D,f=forecast('assessment',t,'ready','modify');
  check('an explicit post-target assessment is usable',w.intelligenceForecastReported(f,now)==='modify');
  const cases=[['before target',x=>x.reviewedAt=t-1],['future review',x=>x.reviewedAt=now+1],
    ['missing time',x=>delete x.reviewedAt],['unknown assessment',x=>x.outcome='unknown'],
    ['empty assessment',x=>x.outcome=null],['object assessment',x=>x.outcome={}]];
  cases.forEach(([name,mutate])=>{const x=clone(f);mutate(x);
    check(name+' is not counted as feedback',w.intelligenceForecastReported(x,now)===null);});
  const atTarget=clone(f);atTarget.reviewedAt=t;
  check('a report at the target instant is not treated as earlier feedback',w.intelligenceForecastReported(atTarget,now)==='modify');
  const late=clone(f);late.reviewedAt=now;
  check('late feedback remains a report rather than proof of when it was felt',w.intelligenceForecastReported(late,now)==='modify');
}
{
  const s=state(),t=now-16*D;
  s.intelligence.forecasts=Array.from({length:5},(_,i)=>forecast('review-'+i,t+i*3*D,'ready',i<3?'modify':'ready'));
  const before=JSON.stringify(s),next=w.intelligenceForecast(s,plan,now,now+D);
  check('five separate windows with three adverse reports can make a later forecast more cautious',
    next.status==='modify' && next.cautiousFromFeedback && next.priorReviews===5 && next.priorReadyMismatches===3);
  check('creating the cautious estimate does not mutate existing forecasts or the plan',JSON.stringify(s)===before);
  const duplicate=state();duplicate.intelligence.forecasts=Array.from({length:6},(_,i)=>forecast('repeat-'+i,t+i*H,'ready','postpone'));
  const noInflation=w.intelligenceForecast(duplicate,plan,now,now+D);
  check('repeated forecasts near one target cannot create a five-review caution signal',
    !noInflation.cautiousFromFeedback && noInflation.priorReviews===1);
  const unreported=state();unreported.intelligence.forecasts=[];
  for(let i=0;i<5;i++){
    unreported.intelligence.forecasts.push(forecast('unreported-'+i,t+i*3*D,'ready',null));
    unreported.intelligence.forecasts.push(forecast('reported-'+i,t+i*3*D+H,'ready','postpone'));
  }
  const notCherryPicked=w.intelligenceForecast(unreported,plan,now,now+D);
  check('a missing earlier assessment is not replaced by a later reviewed forecast in the same window',
    !notCherryPicked.cautiousFromFeedback && notCherryPicked.priorReviews===0);
  const safety=clone(s);safety.feelings.push({id:'illness',date:now-H,illness:1});
  const hardStop=w.intelligenceForecast(safety,plan,now,now+2*D);
  check('current illness safety remains postpone even with the feedback heuristic',hardStop.currentSafety && hardStop.status==='postpone');
  check('the forecast review itself never changes the underlying safety decision',
    JSON.stringify(w.decidePlan(safety,plan,now))===JSON.stringify((evaluate(safety),w.decidePlan(safety,plan,now))));
}
{
  const s=state(),t=now-4*D,f=forecast('forecast',t,'ready','modify');
  const work=session(s,'work',t+H,t+2*H,'modify');s.sessions.push(work);
  s.feelings=[{id:'feel',date:t+3*H,fatigue:2,fatigueChosen:true}];s.intelligence.forecasts=[f];
  const before=JSON.stringify(s),r=evaluate(s),row=r.byStatus.ready;
  check('a unique completed workout with the same saved planned sequence is a possible match',w.intelligenceForecastSession(s,f,now)===work);
  check('the separate explicit fatigue report is read from its original source',w.intelligenceForecastFeeling(s,f,now)===s.feelings[0]);
  check('forecast, report, start decision and fatigue remain separate in the aggregate',
    row.due===1 && row.reports.modify===1 && row.starts.modify===1 && row.fatigue[2]===1 &&
    r.reported===1 && r.sessions===1 && r.feelings===1);
  check('reviewing these observations writes no new records',JSON.stringify(s)===before);
  check('nothing after an earlier as-of time is shown prematurely',
    w.intelligenceForecastSession(s,f,t-H)===null && w.intelligenceForecastFeeling(s,f,t-H)===null &&
    w.intelligenceForecastEvaluation(s,t-H).pending===1);
  const futureDuplicate=clone(s);futureDuplicate.intelligence.forecasts.push(forecast('forecast',now+3*D));
  futureDuplicate.sessions.push(Object.assign(clone(futureDuplicate.sessions[1]),{date:now+D,startedAt:now+D-H}));
  futureDuplicate.feelings.push({id:'feel',date:now+D,fatigue:1,fatigueChosen:true});
  check('later-created duplicate IDs do not change a past workout or fatigue observation',
    w.intelligenceForecastSession(futureDuplicate,futureDuplicate.intelligence.forecasts[0],now)===futureDuplicate.sessions[1] &&
    w.intelligenceForecastFeeling(futureDuplicate,futureDuplicate.intelligence.forecasts[0],now)===futureDuplicate.feelings[0]);
  const numeric=clone(s);numeric.sessions[1].date=String(numeric.sessions[1].date);numeric.sessions[1].startedAt=String(numeric.sessions[1].startedAt);
  const numericBefore=JSON.stringify(numeric);
  check('valid digit-string workout times resolve to the original without mutation',
    w.intelligenceForecastSession(numeric,numeric.intelligence.forecasts[0],now)===numeric.sessions[1] && JSON.stringify(numeric)===numericBefore);
  const cases=[
    ['missing workout ID',x=>delete x.sessions[1].id],
    ['duplicate workout ID outside the window',x=>x.sessions.push(Object.assign(clone(x.sessions[1]),{date:t-3*D,startedAt:t-3*D-H}))],
    ['second possible workout',x=>x.sessions.push(session(x,'other',t+4*H,t+5*H,'ready'))],
    ['zero-duration workout',x=>x.sessions[1].date=x.sessions[1].startedAt],
    ['completion before start',x=>x.sessions[1].date=x.sessions[1].startedAt-1],
    ['completion in the future',x=>x.sessions[1].date=now+H],
    ['snapshot created before the recorded start',x=>x.sessions[1].decisionSnapshot.at--],
    ['missing snapshot',x=>delete x.sessions[1].decisionSnapshot],
    ['wrong snapshot version',x=>x.sessions[1].decisionSnapshot.version=2],
    ['different planned sequence',x=>x.sessions[1].decisionSnapshot.exercises[0].id='bb-squat'],
    ['wrong plan',x=>x.sessions[1].planId='B'],
    ['empty workout',x=>x.sessions[1].exercises=[]],
    ['same start instant in another workout',x=>x.sessions.push({id:'other',startedAt:t+H,date:t+8*H,planId:'B',exercises:[]})],
    ['same completion instant in another workout',x=>x.sessions.push({id:'other',startedAt:t-2*H,date:t+2*H,planId:'B',exercises:[]})],
    ['duplicate forecast ID',x=>x.intelligence.forecasts.push(clone(x.intelligence.forecasts[0]))]
  ];
  cases.forEach(([name,mutate])=>{const x=clone(s);mutate(x);
    check(name+' is not guessed as one matching workout',w.intelligenceForecastSession(x,x.intelligence.forecasts[0],now)===null);});
  for(const delta of [-12*H,12*H]){
    const x=clone(s),start=t+delta;x.sessions[1].startedAt=start;x.sessions[1].date=start+H;x.sessions[1].decisionSnapshot.at=start;
    check('the '+delta/H+' hour workout-window boundary is inclusive',!!w.intelligenceForecastSession(x,x.intelligence.forecasts[0],now));
  }
  const outside=clone(s);outside.sessions[1].startedAt=t+12*H+1;outside.sessions[1].date=t+13*H+1;
  outside.sessions[1].decisionSnapshot.at=outside.sessions[1].startedAt;
  check('a workout beyond the twelve-hour window is not selected',w.intelligenceForecastSession(outside,outside.intelligence.forecasts[0],now)===null);
  const prior=clone(s);prior.intelligence.forecasts[0].madeAt=t-H;prior.sessions[1].startedAt=t-2*H;
  prior.sessions[1].date=t-H;prior.sessions[1].decisionSnapshot.at=t-2*H;
  check('a workout started before the forecast is not its outcome',w.intelligenceForecastSession(prior,prior.intelligence.forecasts[0],now)===null);
}
{
  const s=state(),t=now-4*D,f=forecast('f',t);s.intelligence.forecasts=[f];
  const good={id:'f1',date:t+H,fatigue:0,fatigueChosen:true};s.feelings=[good];
  check('an explicitly selected zero fatigue is distinct from a missing report',w.intelligenceForecastFeeling(s,f,now)===good);
  const legacy=clone(s);delete legacy.feelings[0].fatigueChosen;
  check('an older unmarked zero is not promoted to an explicit report',w.intelligenceForecastFeeling(legacy,legacy.intelligence.forecasts[0],now)===null);
  const oldNonzero=clone(s);delete oldNonzero.feelings[0].fatigueChosen;oldNonzero.feelings[0].fatigue=2;
  check('an eligible older nonzero report remains visible',w.intelligenceForecastFeeling(oldNonzero,oldNonzero.intelligence.forecasts[0],now)?.fatigue===2);
  const boundary=clone(s);boundary.feelings[0].date=t+36*H;
  check('the 36-hour reported-fatigue window is inclusive',!!w.intelligenceForecastFeeling(boundary,boundary.intelligence.forecasts[0],now));
  boundary.feelings[0].date++;
  check('a report beyond 36 hours is not substituted',w.intelligenceForecastFeeling(boundary,boundary.intelligence.forecasts[0],now)===null);
  const cases=[
    ['missing report ID',x=>delete x.feelings[0].id],
    ['duplicate report ID',x=>x.feelings.push({id:'f1',date:t-3*D,fatigue:1})],
    ['two explicit reports at the same instant',x=>x.feelings.push({id:'f2',date:t+H,fatigue:2,fatigueChosen:true})],
    ['duplicate saved forecast ID',x=>x.intelligence.forecasts.push(clone(x.intelligence.forecasts[0]))],
    ['undated explicit report',x=>x.feelings.push({id:'f2',fatigue:2,fatigueChosen:true})],
    ['invalid first explicit report',x=>{x.feelings[0].fatigue=8;x.feelings.push({id:'f2',date:t+2*H,fatigue:2,fatigueChosen:true});}]
  ];
  cases.forEach(([name,mutate])=>{const x=clone(s);mutate(x);
    check(name+' withholds fatigue rather than choosing a convenient report',w.intelligenceForecastFeeling(x,x.intelligence.forecasts[0],now)===null);});
  const next=clone(s);next.feelings.push({id:'f2',date:t+2*H,fatigue:2,fatigueChosen:true});
  check('the earliest usable self-report is selected independent of its level',w.intelligenceForecastFeeling(next,next.intelligence.forecasts[0],now)?.id==='f1');
  next.feelings.shift();
  check('deleting the first source changes the current observation, not a copied forecast field',
    w.intelligenceForecastFeeling(next,next.intelligence.forecasts[0],now)?.id==='f2' && !('fatigue' in next.intelligence.forecasts[0]));
}
{
  const s=state(),t=now-5*D,a=forecast('a',t,'ready','ready'),b=forecast('b',t+D,'modify','postpone');
  const shared=session(s,'shared',t+12*H,t+13*H,'ready');
  s.intelligence.forecasts=[a,b];s.sessions.push(shared);s.feelings=[{id:'shared-feel',date:t+D+H,fatigue:1,fatigueChosen:true}];
  check('a boundary workout may individually be possible for either adjacent forecast',
    w.intelligenceForecastSession(s,a,now)===shared && w.intelligenceForecastSession(s,b,now)===shared);
  check('a single fatigue report may be context for two individual forecast windows',
    w.intelligenceForecastFeeling(s,a,now)===s.feelings[0] && w.intelligenceForecastFeeling(s,b,now)===s.feelings[0]);
  const e=evaluate(s);
  check('summary counts never reuse the same workout or fatigue source',e.due===2 && e.reported===2 && e.sessions===1 && e.feelings===1);
  check('the first selected forecast receives the shared observations without duplicating them',
    e.byStatus.ready.sessions===1 && e.byStatus.modify.sessions===0 && e.byStatus.ready.feelings===1 && e.byStatus.modify.feelings===0);
}
{
  const fallA=+new Date('2026-10-25T00:30:00Z'),fallB=+new Date('2026-10-25T01:30:00Z');
  const a=w.intelOutcomeTime(fallA),b=w.intelOutcomeTime(fallB);
  check('forecast-related time formatting includes seconds and UTC offsets',/UTC[+−]\d\d:\d\d/.test(a) && /UTC[+−]\d\d:\d\d/.test(b));
  if(process.env.TZ==='Europe/Paris') check('the repeated Paris fall-back hour has distinct displayed offsets',a.includes('UTC+02:00') && b.includes('UTC+01:00'));
  const s=state(),first=forecast('dst-a',fallA-D,'ready','ready'),second=forecast('dst-b',fallA,'ready','ready');
  s.intelligence.forecasts=[first,second];
  check('cohort spacing uses 24 elapsed hours across daylight-saving transitions',cohort(s).selected.length===2);
}
check('no uncaught JSDOM errors',errors.length===0,errors.join('; '));
dom.window.close();console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
