/* Targeted tests of the optional, observation-based intelligence layer.
   Uses only synthetic records. No claim of clinical or predictive validity. */
const fs=require('fs'), path=require('path');
const {JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..');
let passed=0,failed=0;
function check(name,ok,detail){
  if(ok){passed++;console.log('  PASS  '+name);}
  else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}
}
let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
html=html.replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,p)=>'<style>'+fs.readFileSync(path.join(root,p),'utf8')+'</style>');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(_,p)=>'<script>'+fs.readFileSync(path.join(root,p),'utf8')+'</script>');
const vc=new VirtualConsole(),errors=[];vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/index.html',virtualConsole:vc});
const w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;w.boot();w.chooseLang('en');w.finishOnboarding();
const D=86400000,H=3600000,now=+new Date('2026-10-30T12:00:00');
const plan={id:'A',name:'Upper',focus:['chest'],exercises:[{id:'bb-bench',sets:3,reps:[6,10],rir:2}]};
const state=()=>{const s=w.defaultState();s.profile.unit='kg';s.profile.shiftType='none';return s;};
const workout=(date,weight,reps=8,id='bb-bench')=>({id:'s'+date,date,startedAt:date-45*60000,planId:'A',
  exercises:[{id,plan:{sets:3},sets:[{w:weight,r:reps,rir:2}]}]});
function sleep(s){s.sleep=[{start:w.toLocalInput(now-13*H),end:w.toLocalInput(now-5*H)}];}
function clone(x){return JSON.parse(JSON.stringify(x));}

{
  const fresh=state(), d=w.decide(fresh,['bb-bench'],now), p=w.intelligencePlan(fresh,plan,now);
  check('fresh state has only optional empty intelligence collections',Object.keys(fresh.intelligence.context).length===0 &&
    ['soreness','nutrition','measurements','experiments','forecasts','responses'].every(k=>Array.isArray(fresh.intelligence[k]) && !fresh.intelligence[k].length));
  check('no relevant workout cannot produce a readiness score or training verdict',d.state==='unknown' && d.ratio===null && p.status==='unknown');
  check('the missing inputs identify history, sleep and fatigue without requiring age',
    ['muscleHistory','sleep','fatigue'].every(x=>p.missing.includes(x)) && !p.missing.includes('age'));
  const old=state();delete old.intelligence;old.profile.name='Original';old.sessions=[workout(now-D,50)];
  const migrated=w.migrate(clone(old));
  check('older data gains optional collections without replacing profile or workouts',migrated.profile.name==='Original' &&
    migrated.sessions.length===1 && migrated.sessions[0].exercises[0].sets[0].w===50 && Array.isArray(migrated.intelligence.forecasts));
  let rejected=0;
  for(const bad of [{soreness:{}},{nutrition:[null]},{context:[]}]){
    try{w.prepareImport(JSON.stringify(Object.assign(clone(old),{intelligence:bad})));}catch(e){if(e.code==='invalid')rejected++;}
  }
  check('malformed optional collection shapes are rejected rather than silently erased',rejected===3);
  let nested=0;
  const beforeImport=JSON.stringify(w.getState()), beforeDisk=w.localStorage.getItem(w.eval('STORE_KEY'));
  for(const bad of [
    {nutrition:[{id:'n',day:{toString:0},protein:30}]},
    {measurements:[{id:'m',date:now,cm:{value:31}}]},
    {experiments:[{id:'e',hypothesis:{text:'x'}}]},
    {forecasts:[{id:'f',exerciseIds:['bb-bench',{}]}]},
    {context:{age:{years:16}}}
  ]){
    try{w.prepareImport(JSON.stringify(Object.assign(clone(old),{intelligence:bad})));}catch(e){if(e.code==='invalid')nested++;}
  }
  check('unsafe nested optional field shapes are rejected without overwriting the current log',
    nested===5 && JSON.stringify(w.getState())===beforeImport && w.localStorage.getItem(w.eval('STORE_KEY'))===beforeDisk);
  const duplicates=Object.assign(clone(old),{intelligence:{nutrition:[{id:'same',day:'2026-10-01',protein:10},
    {id:'same',day:'2026-10-01',protein:20},{day:'2026-10-02',water:1}]}});
  check('duplicate or missing IDs remain preserved on import for individual review',
    w.prepareImport(JSON.stringify(duplicates)).intelligence.nutrition.length===3);
  let badPlan=0;
  for(const plan of [{sessions:{}},{sessions:[{id:'A',exercises:{}}]},
    {sessions:[{id:'A',exercises:[{id:{toString:0},sets:3,reps:[6,10],rir:2}]}]},
    {sessions:[{id:'A',exercises:[{id:'bb-bench',sets:3,reps:{lo:6},rir:2}]}]},
    {sessions:[{exercises:[]}]},{sessions:[{id:'A',exercises:[]},{id:'A',exercises:[]}]}]){
    try{w.prepareImport(JSON.stringify(Object.assign(clone(old),{plan})));}catch(e){if(e.code==='invalid')badPlan++;}
  }
  check('malformed nested plan shapes are refused without replacing the current record',
    badPlan===6 && JSON.stringify(w.getState())===beforeImport && w.localStorage.getItem(w.eval('STORE_KEY'))===beforeDisk);
}
{
  const s=state(), date=now-2*D;
  s.sessions=[{id:'one',date,planId:'A',exercises:[
    {id:'bb-bench',plan:{sets:3},sets:[{w:60,r:8},{w:60,r:8},{w:30,r:10,warmup:true},{w:60,r:8,skipped:true},{w:'',r:8}]},
    {id:'bb-bench',sets:[{w:60,r:7}]}, {id:'__proto__',sets:[{w:50,r:8}]}]},
    workout(now+D,200,10)];
  const m=w.trainingModel(s,now), chest=m.muscles.chest, tri=m.muscles.triceps;
  check('working sets count direct and secondary involvement without warmups, skipped or incomplete sets',
    chest.direct7===3 && chest.secondary7===0 && tri.secondary7===3,JSON.stringify({chest,tri}));
  const volume=w.muscleVolume(s,now-7*D,now), chestWeight=w.eval("EX_BY_ID['bb-bench'].m.find(x=>x[0]==='chest')[1]");
  check('weighted muscle review and sparkline exclude warm-ups, skipped, incomplete, unknown and future work',
    Math.abs(volume.chest.sets-3*chestWeight)<1e-8 && w.volumeSparkline(s,20,now).points.length===1 &&
    w.volumeSparkline(s,20,now).points[0].v===3,
    JSON.stringify({weighted:volume.chest.sets,spark:w.volumeSparkline(s,20,now)}));
  check('exercise history and chart do not treat future records as past performance',
    w.exerciseHistory('bb-bench',s,now).every(r=>r.date<=now) &&
    w.sessionSeries(s,'bb-bench',0,now).length===1,
    JSON.stringify({history:w.exerciseHistory('bb-bench',s,now),chart:w.sessionSeries(s,'bb-bench',0,now)}));
  const shells=state();shells.sessions=[{date:now,exercises:[]},workout(now+D,100),
    {date:now,exercises:[{id:'bb-bench',sets:[{w:'',r:8}]}]}];
  check('future workouts, empty shells and incomplete entries do not earn milestones or populate the dashboard',
    w.intelligenceRecordedSessions(shells,now).length===0 && w.trainingMilestones(shells,now).every(x=>!x.earned) &&
    w.heroLine(shells,{state:'unknown'},'unknown',null,now)===w.t('home.heroFirst') &&
    w.contextualInsight(shells,now,{state:'unknown'}).text===w.t('home.insightEmpty'));
  const records=state();records.sessions=[workout(now-3*D,40),workout(now-D,50)];
  check('milestones calculate records from the supplied history rather than the currently open log',
    w.trainingMilestones(records,now).find(x=>x.id==='first-pr').earned);
  check('duplicate rows within one workout are a single exercise exposure with all working sets',
    m.exercises['bb-bench'].length===1 && m.exercises['bb-bench'][0].sets.length===3 && chest.days7.length===1);
  check('future workouts are excluded from the central model',m.sessions.length===1 && chest.last===date);
  check('prototype-like unknown exercise IDs are not interpreted as real movements',m.unknownExercises.includes('__proto__') && !m.exercises['__proto__']);
  const dated=state();dated.sessions=[workout(String(date),50)];
  check('legacy numeric-string session dates remain usable without modifying stored data',
    w.trainingModel(dated,now).muscles.chest.last===date && typeof dated.sessions[0].date==='string');
  check('unknown muscle has no invented recovered state',w.intelligenceMuscle(state(),'chest',now).status==='unknown');
  const sorenessOnly=state();sorenessOnly.intelligence.soreness=[{date:now-H,muscle:'chest',level:2}];
  const view=w.intelligenceOverview(sorenessOnly,now);
  check('a local soreness report is visible even before any workout has been logged',
    view.includes(w.t('mg.chest')) && view.includes(w.t('intel.soreness')) && view.includes(w.t('feel.moderate')));
  const source=w.eval("EVIDENCE.find(e=>e.id==='schoenfeld-2016-volume')"),
    missing=w.eval("EVIDENCE.find(e=>!e.sample)");
  check('evidence cards show captured methods and sample sizes, and label unrecorded details',
    w.evidenceCard(source,false).includes('15 studies; 34 groups') &&
    w.evidenceCard(missing,false).includes(w.t('intel.evidenceMissing')) &&
    w.sciEvidence().includes(w.t('intel.evidenceCaveat')));
}
{
  const s=state();s.sessions=[workout(now-8*D,60)];sleep(s);
  const basic=w.decide(s,['bb-bench'],now);
  check('an old relevant workout with no adverse inputs can be assessed',basic.state==='train' && basic.ratio!==null);
  const mixed={id:'mixed',exercises:[plan.exercises[0],{id:'bb-squat',sets:2,reps:[5,8],rir:2}]};
  const partial=w.decide(s,['bb-bench','bb-squat'],now), assessment=w.intelligencePlan(s,mixed,now);
  check('missing history for part of a plan cannot become a full-session readiness score or train verdict',
    partial.state==='unknown' && partial.ratio===null && partial.uncertainties.some(x=>x.includes(w.t('mg.quads'))) &&
    assessment.status==='unknown' && assessment.missing.includes('muscleHistory'));
  check('a forecast also withholds a full-plan result when one involved muscle has no history',
    w.intelligenceForecast(s,mixed,now,now+D).status==='unknown');
  const unrecognised={id:'unknown',exercises:[plan.exercises[0],{id:'not-in-the-library'}]};
  const unknownPlan=w.intelligencePlan(s,unrecognised,now);
  check('an unrecognised exercise cannot disappear from an otherwise known full-session assessment',
    unknownPlan.status==='unknown' && unknownPlan.decision.ratio===null && unknownPlan.missing.includes('plan') &&
    unknownPlan.decision.uncertainties.includes(w.t('intel.unknownPlanExercise')) &&
    w.intelligenceForecast(s,unrecognised,now,now+D)===null);
  const partialSafety=clone(s);partialSafety.intelligence.soreness=[{date:now-H,muscle:'quads',level:3}];
  const safetyDecision=w.decide(partialSafety,['bb-bench','bb-squat'],now);
  check('a serious local safety report still wins over incomplete history without inventing a percentage',
    safetyDecision.severity>=3 && safetyDecision.state==='rest' && safetyDecision.ratio===null);
  s.intelligence.context={age:16,ageAt:now-2*D,medical:'no',stress:'low',stressAt:now,updatedAt:now-2*D};
  const minor=w.decide(s,['bb-bench'],now);
  check('a recorded under-18 age only adds caution and a reason',minor.severity>=2 && minor.reasons.some(x=>x.k==='ageContext'));
  s.intelligence.context={age:27,ageAt:now-2*D,medical:'yes',stress:'low',stressAt:now,updatedAt:now-2*D};
  const medical=w.decide(s,['bb-bench'],now);
  check('an optional medical situation adds caution rather than a diagnosis',medical.severity>=2 && medical.reasons.some(x=>x.k==='medicalContext'));
  s.intelligence.context={age:27,ageAt:now-2*D,medical:'no',stress:'high',stressAt:now-H,updatedAt:now-H};
  check('recent high stress adds a reason and cannot upgrade the decision',w.decide(s,['bb-bench'],now).reasons.some(x=>x.k==='stressContext'));
  check('stale stress no longer contributes a readiness reason',!w.decide(s,['bb-bench'],now+4*D).reasons.some(x=>x.k==='stressContext'));
  s.intelligence.context.family='yes';
  const family=w.decide(s,['bb-bench'],now);
  check('family constraints produce a scheduling reminder without inventing a severity score',
    family.reasons.some(x=>x.k==='familyContext') && family.severity===w.decide(Object.assign({},s,{intelligence:{context:Object.assign({},s.intelligence.context,{family:'no'})}}),['bb-bench'],now).severity);
  s.intelligence.context.updatedAt=now+D;
  check('a future context update is not projected backwards',!w.decide(s,['bb-bench'],now).reasons.some(x=>x.k==='stressContext'));
  s.intelligence.context={};s.intelligence.soreness=[{id:'s',date:now-H,muscle:'chest',level:3}];
  const sore=w.decide(s,['bb-bench'],now), leg=w.decide(s,['bb-squat'],now);
  check('severe local soreness adds rest-level caution for involved muscles',sore.severity>=3 && sore.reasons.some(x=>x.k==='localSoreness'));
  check('local chest soreness does not create a chest reason for an unrelated leg exercise',!leg.reasons.some(x=>x.k==='localSoreness'));
  check('local soreness expires after 48 hours rather than becoming permanent',!w.latestLocalSoreness(s,'chest',now+49*H));
  s.intelligence.soreness.push({id:'future',date:now+H,muscle:'chest',level:0});
  check('future soreness cannot hide a current report',w.latestLocalSoreness(s,'chest',now).level===3);
  s.feelings=[{date:now-H,illness:1}];s.intelligence.soreness=[];
  check('existing illness stop still wins over optional context',w.decide(s,['bb-bench'],now).state==='stop');
}
{
  const s=state();s.sessions=[workout(now-8*D,60)];sleep(s);
  const invalid={id:'A',name:'Upper',focus:['chest'],exercises:[plan.exercises[0],{id:'unrecognised',sets:3,reps:[6,10],rir:2}]};
  s.plan={sessions:[invalid],restSec:120};
  const d=w.decidePlan(s,invalid,now), a=w.intelligencePlan(s,invalid,now);
  check('an unusable plan yields the same unknown verdict in assessment and explanation, without a score',
    d.state==='unknown' && d.ratio===null && a.status==='unknown' && a.decision.state===d.state &&
    w.explainDecision(s,invalid.exercises.map(e=>e.id),now,invalid).what===w.t('decision.unknown'));
  check('an invalid plan has no fabricated duration and the printable plan names the problem',
    w.estimatedMinutes(invalid,120)===null && w.printSheet(s,now,{planId:'A'}).includes(w.t('intel.planInvalidEntry',{exercise:'unrecognised'})));
  const huge={id:'bb-bench',sets:1e15,reps:[6,10],rir:2};
  check('a huge imported set count cannot be expanded or given an estimated duration',
    !w.validPlanExercise(huge) && w.estimatedMinutes({exercises:[huge]},120)===null);
  const empty={id:'E',exercises:[]}, onlyUnknown={id:'U',exercises:[{id:'missing',sets:3,reps:[6,10],rir:2}]};
  check('an empty plan is not startable or forecastable and has no estimated duration',
    !w.validPlanSession(empty) && w.estimatedMinutes(empty,120)===null && w.intelligenceForecast(s,empty,now,now+D)===null);
  const safety=clone(s);safety.feelings=[{date:now-H,illness:1}];
  check('a safety stop takes priority even if no planned exercise is recognised',
    w.intelligencePlan(safety,onlyUnknown,now).status==='postpone' &&
    w.intelligencePlan(safety,onlyUnknown,now).decision.state==='stop');
  const live=w.getState(), oldPlan=live.plan, oldSessions=live.sessions;
  live.plan=clone(s.plan);live.sessions=clone(s.sessions);w.saveState();w.go('session');w.selectPlanDay('A');
  check('an invalid planned row remains visible and disables starting, rather than being silently dropped',
    w.document.querySelector('#screenBody').textContent.includes(w.t('intel.planInvalidEntry',{exercise:'unrecognised'})) &&
    w.document.querySelector('[data-act="startSession"][data-a1="A"]').disabled);
  w.startSession('A');
  check('a stale start handler cannot create a draft for an invalid plan',!w.ANC.active);
  w.togglePlanEdit();
  const remove=w.document.querySelector('[data-act="removePlanExercise"][data-a1="A"][data-a2="1"]');
  check('the user can explicitly remove the unrecognised planned row',!!remove);
  if(remove) remove.click();
  w.startSession('A');
  check('the repaired plan can start with its remaining recognised exercise',!!w.ANC.active && w.ANC.active.exercises.length===1);
  w.clearDraft();w.eval("ACTIVE=null; SESSION_SUB='plan'; PLAN_EDIT=false;");
  live.plan=oldPlan;live.sessions=oldSessions;w.saveState();w.go('home');
}
{
  const s=state(), at=w.fromLocalInput('2026-03-30T06:00');
  const day=n=>w.dateKey(w.addDays(w.startOfDay(at),n));
  s.intelligence.nutrition=[
    {id:'one',day:day(0),protein:0}, {id:'dup',day:day(0),protein:120},
    {id:'edge',day:day(-13),water:1}, {id:'old',day:day(-14),protein:30},
    {id:'future',day:day(1),protein:30}, {id:'invalid',day:'2026-02-31',protein:40},
    {id:'empty',day:day(-2)}, {id:'bad',day:day(-3),protein:-5}
  ];
  check('nutrition counts distinct valid local calendar days, including today and the 14-day boundary',
    w.trainingModel(s,at).nutritionDays14===2);
  check('malformed, empty, future and out-of-range nutrition entries do not become model data',
    [s.intelligence.nutrition[4],s.intelligence.nutrition[5],s.intelligence.nutrition[6],s.intelligence.nutrition[7]]
      .every(r=>w.intelligenceNutritionDay(r,at)===null));
  const actual=w.getState(), before=actual.intelligence, live=Date.now();
  const liveDay=n=>w.dateKey(w.addDays(w.startOfDay(live),n));
  actual.intelligence=Object.assign({},before,{nutrition:[
    {id:'a',day:liveDay(0),protein:999}, {id:'b',day:liveDay(0),protein:1},
    {id:'c',day:liveDay(-1),protein:100}, {id:'d',day:liveDay(-2),protein:90},
    {id:'bad',day:'2026-02-31',protein:888}
  ]});
  w.openIntelNutrition();
  const text=w.document.querySelector('#sheetHost').textContent;
  const pair=w.t('intel.nutrientPair',{name:w.t('intel.protein'),latest:100,lastDay:liveDay(-1),
    previous:90,previousDay:liveDay(-2),unit:'g'});
  check('duplicate days are disclosed and excluded from observed nutrition comparisons',
    text.includes(w.t('intel.duplicateNutrition')) && text.includes(pair));
  w.closeSheet();
  actual.intelligence=Object.assign({},before,{nutrition:[
    {id:'same',day:liveDay(-1),protein:10},{id:'same',day:liveDay(-1),protein:20},
    {day:liveDay(0),water:1}]});
  w.openIntelNutrition();
  const removeMissing=w.document.querySelector('[data-act="deleteIntelEntry"][data-a3="2"]');
  removeMissing.click();w.confirmActionReview();
  check('an imported entry without an ID can be deleted individually',actual.intelligence.nutrition.length===2 &&
    actual.intelligence.nutrition.every(r=>r.id==='same'));
  w.deleteIntelEntry('nutrition','same');
  check('an ambiguous ID alone never deletes multiple entries',actual.intelligence.nutrition.length===2);
  w.openIntelNutrition();
  w.document.querySelector('[data-act="deleteIntelEntry"][data-a3="1"]').click();w.confirmActionReview();
  check('a duplicate-ID entry is deleted by its displayed row without deleting the other',
    actual.intelligence.nutrition.length===1 && actual.intelligence.nutrition[0].protein===10);
  w.closeSheet();actual.intelligence=before;w.saveState();
  s.sessions=[{date:now-D,exercises:[]},{date:now-2*D,exercises:[{id:'bb-bench',sets:[{w:'',r:8}]}]},
    {date:now-3*D,exercises:[{id:'bb-bench',sets:[{w:20,r:8,warmup:true}]}]},workout(now-4*D,50)];
  check('the session count excludes empty and incomplete imports while retaining recorded warm-ups',
    w.trainingModel(s,now).sessionsByTrailingWeek.reduce((a,b)=>a+b,0)===2);
}
{
  const s=state();s.sessions=[workout(now-8*D,60)];sleep(s);
  const f=w.intelligenceForecast(s,plan,now,now+D);
  check('forecast requires relevant history plus logged sleep',f && f.loggedSleep && f.relevantHistory && f.status==='ready',JSON.stringify(f));
  const empty=w.intelligenceForecast(state(),plan,now,now+D);
  check('empty history produces an unknown forecast, never a ready forecast',empty && empty.status==='unknown');
  const usual=clone(s);usual.sleep=[];usual.profile.sleepBaselineEnabled=true;usual.profile.sleepBaselineSince=now-D;usual.profile.sleepHours=8;
  check('a usual-sleep estimate cannot masquerade as a logged-sleep forecast input',w.intelligenceForecast(usual,plan,now,now+D).status==='unknown');
  const future=clone(s);future.sessions.push(workout(now+H,5));future.feelings.push({date:now+H,illness:1});
  future.sleep.push({start:w.toLocalInput(now+H),end:w.toLocalInput(now+5*H)});
  future.intelligence.soreness.push({id:'later',date:now+H,muscle:'chest',level:3});
  const f2=w.intelligenceForecast(future,plan,now,now+D);
  check('future sessions, symptoms, sleep and local reports cannot leak into a forecast',
    f2.status===f.status && JSON.stringify(f2.reasonKeys)===JSON.stringify(f.reasonKeys),JSON.stringify({f,f2}));
  const safety=clone(s);safety.feelings=[{date:now-H,illness:1}];
  const caution=w.intelligenceForecast(safety,plan,now,now+48*H);
  check('a forecast cannot assume a current hard-stop symptom has resolved',caution.currentSafety && caution.status==='postpone');
  const review=clone(s);
  /* Separate plausible saved windows, not five copies of one forecast time. */
  review.intelligence.forecasts=Array.from({length:5},(_,i)=>Object.assign({},f,{id:'f'+i,status:'ready',
    outcome:i<3?'modify':'ready',madeAt:now-(15-i*3)*D,forAt:now-(14-i*3)*D,reviewedAt:now-(14-i*3)*D+H}));
  const cautious=w.intelligenceForecast(review,plan,now,now+D);
  check('repeated adverse prospective feedback can only make future estimates more cautious',
    cautious.cautiousFromFeedback && cautious.status==='modify' && cautious.priorReviews===5);
  review.intelligence.forecasts.forEach(x=>x.forAt=now+D);
  check('future or out-of-order feedback cannot change a forecast',!w.intelligenceForecast(review,plan,now,now+D).cautiousFromFeedback);
  const match=clone(s), later=workout(now+D+H,65);
  later.startedAt=now+D;later.decisionSnapshot=w.intelligenceDecisionSnapshot(s,plan,now+D);
  match.sessions.push(later);
  check('a later completed workout with the same prospective plan snapshot can link to a forecast',
    !!w.intelligenceForecastSession(match,f,now+2*D));
  check('a future completed record is not linked before its completion date',w.intelligenceForecastSession(match,f,now)===null);
  later.startedAt=now-H;
  check('a workout begun before the forecast cannot be its outcome',w.intelligenceForecastSession(match,f,now+2*D)===null);
  later.startedAt=now+D;later.decisionSnapshot.exercises[0].id='bb-squat';
  check('a recycled plan ID with a different starting exercise sequence cannot be linked',
    w.intelligenceForecastSession(match,f,now+2*D)===null);
  later.decisionSnapshot.exercises[0].id='bb-bench';later.exercises=[];
  check('an empty session shell cannot become a forecast outcome',w.intelligenceForecastSession(match,f,now+2*D)===null);
  later.exercises=workout(now+D+H,65).exercises;delete later.decisionSnapshot;
  check('a legacy session without the original starting plan cannot be asserted as a match',
    w.intelligenceForecastSession(match,f,now+2*D)===null);
  match.feelings=[{id:'before',date:now+D-H,fatigue:3},{id:'first',date:now+D+H,fatigue:2},
    {id:'later',date:now+D+2*H,fatigue:1},{id:'remote',date:now+D+40*H,fatigue:3},
    {id:'malformed',date:now+D+H,fatigue:'2'}];
  check('forecast context uses the first valid fatigue report after the forecast, never earlier or future feedback',
    w.intelligenceForecastFeeling(match,f,now)===null &&
    w.intelligenceForecastFeeling(match,f,now+2*D).fatigue===2);
  match.feelings=[{date:now+D+40*H,fatigue:3}];
  check('a remote fatigue report is not attributed to the forecast window',
    w.intelligenceForecastFeeling(match,f,now+4*D)===null);
  check('forecasts reject past targets and horizons beyond seven days',
    w.intelligenceForecast(s,plan,now,now-H)===null && w.intelligenceForecast(s,plan,now,now+8*D)===null);
}
{
  const s=state();
  s.sessions=[workout(now-12*D,50),workout(now-11*D,51),workout(now-10*D,52),
    workout(now-6*D,55),workout(now-5*D,56),workout(now-4*D,57),workout(now+D,1000)];
  const e={exerciseId:'bb-bench',baselineAt:now-13*D,changeAt:now-8*D,endAt:now-D,createdAt:now-14*D};
  const result=w.intelligenceExperiment(s,e,now);
  check('experiment requires separate comparable sessions in both periods',result.enough && result.before===3 && result.after===3);
  check('experiment compares observed performance but does not assert causation or growth',
    result.direction==='up' && result.limitations.includes('observational') && result.limitations.includes('performanceNotGrowth'));
  check('future sessions are excluded from experiment outcomes',result.after===3);
  const thin=w.intelligenceExperiment(s,Object.assign({},e,{changeAt:now-5*D}),now);
  check('fewer than three after observations withholds experiment direction',!thin.enough && thin.direction===null);
  check('a hypothesis recorded after the change is labelled retrospective',w.intelligenceExperiment(s,Object.assign({},e,{createdAt:now-7*D}),now).retrospective);
  check('missing or future hypothesis timestamps cannot imply prospective provenance',
    w.intelligenceExperiment(s,Object.assign({},e,{createdAt:null}),now).retrospective===null &&
    w.intelligenceExperiment(s,Object.assign({},e,{createdAt:now+D}),now).retrospective===null);
  check('a comparison ending in the future remains marked as ongoing',
    !w.intelligenceExperiment(s,Object.assign({},e,{endAt:now+D}),now).finished);
  const bw=state();bw.sessions=Array.from({length:6},(_,i)=>({date:now-(12-i)*D,exercises:[{id:'pushup',sets:[{w:0,r:8+i}]}]}));
  const b=w.intelligenceExperiment(bw,Object.assign({},e,{exerciseId:'pushup'}),now);
  check('bodyweight-loaded trends abstain without historic bodyweight provenance',!b.enough && b.direction===null);
}
{
  const s=state();s.sessions=[workout(now-8*D,60)];sleep(s);
  const pre=w.intelligenceDecisionSnapshot(s,plan,now);s.sessions.push(workout(now+H,100));
  const oldLoad=pre.exercises[0].load;
  check('session snapshot contains pre-session exercise targets and timestamp',pre.at===now && pre.planId==='A' && pre.exercises.length===1 && pre.exercises[0].id==='bb-bench');
  check('later workout results cannot mutate a prospective snapshot',pre.exercises[0].load===oldLoad);
  const reviewSession={date:now+H,startedAt:now,loadUnit:'kg',decisionSnapshot:clone(pre),exercises:[
    {id:'bb-bench',sets:[{w:60,r:8},{w:'',r:8}]},{id:'bb-bench',sets:[{w:65,r:6}]}]};
  reviewSession.decisionSnapshot.exercises.push(clone(pre.exercises[0]));
  const review=w.intelSessionReview(s,reviewSession);
  const reviewDoc=new JSDOM(review).window.document;
  check('repeated exercise targets are withheld and valid logged sets are combined only once',
    reviewDoc.querySelectorAll('p.body-sm').length===1 && review.includes(w.t('intel.duplicateSession')) &&
    review.includes(w.t('intel.targetUnknown')) && review.includes('2 sets logged'));
  check('a completed-session review is withheld when its chronology is impossible',
    w.intelSessionReview(s,Object.assign({},reviewSession,{date:now-H}))==='');
  const units=clone(reviewSession);units.decisionSnapshot.exercises=[pre.exercises[0]];units.loadUnit='lb';
  check('a prospective load target is withheld when the recorded unit provenance differs',
    w.intelSessionReview(s,units).includes(w.t('intel.unitUnknown')));
  const m=w.intelligenceFindings(s,now);
  check('every mapped research identifier resolves to a real local evidence card',
    Object.values(m.evidence).flat().every(id=>!!w.evidence(id)));
  const pending=w.eval('RESEARCH_CANDIDATES');
  check('the new literature candidate is explicitly unreviewed and cannot drive a rule',pending.length===1 &&
    pending[0].pmid==='41343037' && pending[0].studies===67 && pending[0].participants===2058 &&
    pending[0].status==='pending-independent-review' && !w.evidence(pending[0].id));
  s.adaptation.chest={obs:2,mult:1.5};const below=w.recoveryDays(s,'chest',now);
  s.adaptation.chest.obs=3;const enough=w.recoveryDays(s,'chest',now);
  check('learned recovery adjustment stays inactive before the existing observation threshold',below.learned===1);
  check('learned recovery adjustment is bounded once the threshold is reached',enough.learned===1.5);
  s.adaptation.chest.mult=30;
  check('a malformed learned multiplier cannot exceed the conservative bound',w.recoveryDays(s,'chest',now).learned===1.5);
  const nav=state();nav.plan={sessions:[plan,{id:'B',name:'Lower',focus:['quads'],exercises:[{id:'bb-squat',sets:2,reps:[5,8],rir:2}]}]};
  const first=w.nextSession(nav,now).session.id;nav.sessions=[{date:now+D,planId:first,exercises:[]}];
  check('a future session cannot change which plan is next',w.nextSession(nav,now).session.id===first);
  nav.sessions=[{date:now,planId:first,exercises:[]}];
  check('an empty session shell cannot count as a completed plan day',w.nextSession(nav,now).session.id===first);
  nav.sessions=[];nav.intelligence.soreness=[{id:'local',date:now-H,muscle:'chest',level:3}];
  check('session ordering can avoid a recently very sore muscle without inventing a numeric score',
    w.nextSession(nav,now).session.id==='B' && w.decide(nav,['bb-bench'],now).severity>=3);
}
{
  const blank=state(), empty=w.intelligencePeriodReport(blank,30,now);
  check('an empty 30-day report exposes missing sleep, nutrition, measurements and performance rather than invented data',
    empty.current.sessions===0 && empty.current.sets===0 && empty.sleep.average===null && !empty.fatigue.n &&
    !empty.strength.length && !empty.other.length && !empty.measurements.length && !empty.nutrition.nutrients.length &&
    w.intelligencePeriodReport(blank,31,now)===null);
  const s=state(), start=w.addDays(w.startOfDay(now),-29), previousStart=w.addDays(start,-30);
  const entry=(date,load,unit='kg')=>({id:'reused',date,loadUnit:unit,exercises:[{id:'bb-bench',sets:[{w:load,r:8}]}]});
  s.sessions=[entry(previousStart-1,25),entry(start-1,50),
    {id:'reused',date:start,loadUnit:'kg',exercises:[{id:'bb-bench',sets:[{w:60,r:8},
      {w:40,r:8,warmup:true},{w:60,r:8,skipped:true},{w:'',r:8}]},
      {id:'pushup',sets:[{r:12}]},{id:'plank',sets:[{t:45}]},{id:'not-in-library',sets:[{r:4}]}]},
    {date:now,exercises:[]},entry(now+H,200)];
  s.sleep=[{start:w.toLocalInput(now-14*H),end:w.toLocalInput(now-6*H)},
    {start:w.toLocalInput(now-14*H),end:w.toLocalInput(now-6*H)},
    {start:w.toLocalInput(now+H),end:w.toLocalInput(now+9*H)},
    {start:'bad',end:'bad'}];
  s.feelings=[{date:now-H,fatigue:3},{date:now-2*H,fatigue:0,fatigueChosen:true},{date:now-3*H,fatigue:'3'},
    {date:now+H,fatigue:3}];
  const day1=w.dateKey(w.addDays(w.startOfDay(now),-1)),day2=w.dateKey(w.addDays(w.startOfDay(now),-2)),
    duplicate=w.dateKey(w.addDays(w.startOfDay(now),-3));
  s.intelligence.nutrition=[{day:day1,protein:100,water:0},{day:day2,protein:120},
    {day:duplicate,protein:20},{day:duplicate,protein:200},{day:'2099-01-01',protein:1000},
    {day:day1,protein:'wrong'}];
  s.intelligence.measurements=[{date:start-1,site:'arm',side:'left',cm:31},
    {date:start,site:'arm',side:'left',cm:32},{date:start+H,site:'arm',side:'right',cm:33},
    {date:start,site:'waist',side:'notApplicable',cm:80},{date:start,site:'waist',side:'notApplicable',cm:81},
    {date:now+H,site:'arm',side:'left',cm:100},{date:start,site:'chest',side:'left',cm:'90'}];
  const raw=JSON.stringify(s), report=w.intelligencePeriodReport(s,30,now);
  check('report windows use local calendar dates and exact inclusive/exclusive boundaries',
    report.start===start && report.priorStart===previousStart && report.current.sessions===1 &&
    report.previous.sessions===1 && report.current.sets===3 && report.previous.sets===1,JSON.stringify(report));
  check('report counts only completed working sets, preserves duplicate session IDs and flags unknown exercises',report.unknownExercises);
  check('report separates comparable strength from repetitions and hold performance',
    report.strength.length===1 && report.strength[0].current.set.w===60 && report.strength[0].previous.set.w===50 &&
    report.strength[0].current.score>report.strength[0].previous.score &&
    report.other.some(x=>x.id==='pushup') && report.other.some(x=>x.id==='plank'));
  check('report pairs tape measurements only for the same site and side, and withholds duplicate timestamps',
    report.measurements.find(x=>x.site==='arm' && x.side==='left').previous.cm===31 &&
    report.measurements.find(x=>x.site==='arm' && x.side==='right').previous===null &&
    !report.measurements.some(x=>x.site==='waist') && report.ambiguousMeasurements===1);
  check('sleep and fatigue are self-reported observations; duplicate and future sleep is not counted',
    report.sleep.n===1 && report.sleep.average===8 && report.fatigue.n===2 && report.fatigue.high===1);
  const protein=report.nutrition.nutrients.find(x=>x.key==='protein'), water=report.nutrition.nutrients.find(x=>x.key==='water');
  check('nutrition averages use only unambiguous valid recorded values, including an explicit zero',
    protein.n===2 && protein.average===110 && water.n===1 && water.average===0 && report.nutrition.duplicateDays===1,
    JSON.stringify(report.nutrition));
  check('building a report does not change or save any user records',JSON.stringify(s)===raw);
  check('90-day reports expand the local window without including the future',
    w.intelligencePeriodReport(s,90,now).current.sessions===3 && w.intelligencePeriodReport(s,90,now).current.sets===5);
  const units=clone(s); units.sessions=[entry(start-1,50,'lb'),entry(start,60,'kg')];
  let unitReport=w.intelligencePeriodReport(units,30,now);
  check('different recorded unit provenance prevents a false strength comparison',
    unitReport.strength.length===1 && unitReport.strength[0].previous===null && unitReport.withheld>0);
  units.sessions=[entry(start,60,null)];unitReport=w.intelligencePeriodReport(units,30,now);
  check('a strength entry with unknown load units is withheld rather than relabelled',!unitReport.strength.length && unitReport.withheld>0);
  units.sessions=[entry(start,60),entry(start,70)];unitReport=w.intelligencePeriodReport(units,30,now);
  check('simultaneous sessions with ambiguous ordering do not become a latest strength result',!unitReport.strength.length && unitReport.withheld>0);
}
{
  /* Separate exposure and follow-up weeks so the observations can be checked
     without relying on demo records or the user's own storage. */
  const at=w.fromLocalInput('2026-11-02T12:00'), monday=w.startOfDay(at);
  const s=state();
  const make=(date,id,sets)=>({date,loadUnit:'kg',exercises:[{id,sets}]});
  const start=i=>w.addDays(monday,-14*(i+1));
  const makeSet=(weight=30)=>({w:weight,r:8});
  for(let i=0;i<8;i++){
    const begin=start(i), count=i<6 ? (i%2 ? 2:1) : 3;
    const days=count===1 ? [4] : count===2 ? [2,2] : [2,1,1];
    days.forEach((n,j)=>s.sessions.push(make(w.addDays(begin,j*2)+10*H,'db-fly',Array.from({length:n},()=>makeSet()))));
    s.sessions.push(make(w.addDays(begin,7)+10*H,'bb-bench',[{w:20,r:5,warmup:true},makeSet(50+i*5),
      {w:300,r:8,skipped:true}]));
  }
  /* Secondary chest work is neither another primary day nor another set. */
  s.sessions.push(make(w.addDays(start(0),3)+10*H,'ohp',[makeSet()]));
  s.sessions.push(make(w.addDays(start(0),8)+10*H,'bb-bench',[makeSet(200)]));
  s.sessions.push(make(w.addDays(start(0),-7*30)+10*H,'db-fly',[makeSet()]));
  s.sessions.push(make(at+H,'bb-bench',[makeSet(999)]));
  const raw=JSON.stringify(s), study=w.intelligenceFrequencyStudy(s,'bb-bench',at);
  const obs=study.observations.find(o=>o.start===start(0));
  check('frequency study counts completed primary-muscle sets and distinct local completion days, not secondary work',
    obs && obs.days===1 && obs.sets===4,JSON.stringify(obs));
  check('frequency outcomes use the best working set in the first session of the complete following week',
    obs && obs.outcome.date===w.addDays(start(0),7)+10*H && obs.outcome.set.w===50 &&
    Math.abs(obs.outcome.score-w.e1rm(50,8))<1e-8,JSON.stringify(obs));
  check('three frequency groups come from actual eligible weeks; the most-matched groups win without using results',
    study.counts.map(x=>x.days+':'+x.n).join(',')==='1:3,2:3,3:2' &&
    study.matched.lowDays===1 && study.matched.highDays===2 && study.matched.pairs.length===3,JSON.stringify(study.counts));
  check('no exposure week is reused and every matched pair differs by at most one set',
    new Set(study.matched.pairs.flatMap(p=>[p.low.start,p.high.start])).size===6 &&
    study.matched.pairs.every(p=>Math.abs(p.low.sets-p.high.sets)<=1));
  check('three-pair medians describe later estimated strength without a claimed optimum',
    study.matched.enough && Math.abs(study.matched.lowMedian-w.e1rm(60,8))<1e-8 &&
    Math.abs(study.matched.highMedian-w.e1rm(65,8))<1e-8 && !('optimal' in study.matched));
  check('frequency exploration is read-only and ignores future and out-of-window sessions',
    JSON.stringify(s)===raw && study.observations.every(o=>o.start>=w.addDays(monday,-27*7) && o.outcome.date<=at));
  const shifted=w.intelligenceFrequencyStudy(s,'bb-bench',w.addDays(at,5));
  check('Monday–Sunday local-calendar blocks remain stable through the same week',
    JSON.stringify(study.counts)===JSON.stringify(shifted.counts) && study.observations.every((o,i)=>o.start===shifted.observations[i].start));
  const earlier=w.addDays(monday,-5)+12*H, early=w.intelligenceFrequencyStudy(s,'bb-bench',earlier);
  check('an exposure whose following week has not completely elapsed is not used',
    !early.observations.some(o=>o.start===start(0)) && obs.start===start(0));
  check('unknown, bodyweight and distance-based exercises cannot produce a loaded frequency comparison',
    w.intelligenceFrequencyStudy(s,'missing',at)===null && w.intelligenceFrequencyStudy(s,'pushup',at)===null &&
    w.intelligenceFrequencyStudy(s,'plank',at)===null);
  const altered=clone(s);altered.sessions.forEach(row=>{if(row.exercises[0].id==='bb-bench') row.exercises[0].sets.forEach(x=>{if(!x.skipped)x.w=400;});});
  const sameChoice=w.intelligenceFrequencyStudy(altered,'bb-bench',at);
  check('frequency groups and matched weeks are selected without consulting performance scores',
    sameChoice.matched.lowDays===study.matched.lowDays && sameChoice.matched.highDays===study.matched.highDays &&
    JSON.stringify(sameChoice.matched.pairs.map(p=>[p.low.start,p.high.start]))===
      JSON.stringify(study.matched.pairs.map(p=>[p.low.start,p.high.start])));
  const tie=w.eval("EX_BY_ID['db-fly']"), savedMuscles=tie.m;
  tie.m=[['shoulders',0.5],['chest',0.5]];
  const tied=w.intelligenceFrequencyStudy(s,'bb-bench',at);
  tie.m=savedMuscles;
  check('a muscle tied for the highest exercise-map role still counts as primary',
    tied.observations.find(o=>o.start===start(0))?.sets===4);
  const bad=clone(s), target=bad.sessions.find(x=>x.date===w.addDays(start(0),7)+10*H);
  target.loadUnit='lb';
  let result=w.intelligenceFrequencyStudy(bad,'bb-bench',at);
  check('a follow-up with different or missing recorded unit is withheld rather than relabelled',
    !result.observations.some(o=>o.start===start(0)) && result.ambiguousFollowup>0);
  delete target.loadUnit;result=w.intelligenceFrequencyStudy(bad,'bb-bench',at);
  check('missing follow-up unit provenance is also withheld',!result.observations.some(o=>o.start===start(0)));
  target.loadUnit='kg';target.exercises[0].sets.push({w:'',r:8});result=w.intelligenceFrequencyStudy(bad,'bb-bench',at);
  check('an incomplete set in the first follow-up makes its best result ambiguous',
    !result.observations.some(o=>o.start===start(0)) && result.ambiguousFollowup>0);
  target.exercises[0].sets.pop();bad.sessions.push(clone(target));result=w.intelligenceFrequencyStudy(bad,'bb-bench',at);
  check('duplicate same-time follow-up sessions are withheld instead of arbitrarily ordered',
    !result.observations.some(o=>o.start===start(0)) && result.ambiguousFollowup>0);
  const chronology=clone(s), following=chronology.sessions.find(x=>x.date===w.addDays(start(0),7)+10*H);
  following.startedAt=following.date+H;result=w.intelligenceFrequencyStudy(chronology,'bb-bench',at);
  check('an impossible workout start after its completion invalidates the follow-up',
    !result.observations.some(o=>o.start===start(0)) && result.ambiguousFollowup>0);
  following.startedAt=w.addDays(start(0),7)-H;result=w.intelligenceFrequencyStudy(chronology,'bb-bench',at);
  check('a follow-up begun before the exposure week ended is not confidently ordered after it',
    !result.observations.some(o=>o.start===start(0)) && result.ambiguousFollowup>0);
  following.startedAt=w.addDays(start(0),7);result=w.intelligenceFrequencyStudy(chronology,'bb-bench',at);
  check('a follow-up beginning at the next local week boundary has valid chronology',
    result.observations.some(o=>o.start===start(0)));
  const unknown=clone(s), exposure=unknown.sessions.find(x=>x.date===start(0)+10*H);
  exposure.exercises.push({id:'unknown-import'});result=w.intelligenceFrequencyStudy(unknown,'bb-bench',at);
  check('unknown exercises with missing set arrays exclude the affected workload week without crashing',
    !result.observations.some(o=>o.start===start(0)) && result.unknownWeeks>0);
  exposure.exercises.pop();exposure.exercises.push({id:'unknown-import',sets:[{r:8}]});
  result=w.intelligenceFrequencyStudy(unknown,'bb-bench',at);
  check('unknown completed-looking work cannot be silently omitted from a matched week',
    !result.observations.some(o=>o.start===start(0)) && result.unknownWeeks>0);
  exposure.exercises.pop();exposure.exercises.push({id:'db-fly',sets:[{w:'',r:8}]});
  result=w.intelligenceFrequencyStudy(unknown,'bb-bench',at);
  check('incomplete known primary work also excludes the affected exposure week',
    !result.observations.some(o=>o.start===start(0)) && result.unknownWeeks>0);
  exposure.exercises.pop();unknown.sessions.push(clone(exposure));
  result=w.intelligenceFrequencyStudy(unknown,'bb-bench',at);
  check('separate primary-work sessions with identical timestamps cannot double-count an exposure week',
    !result.observations.some(o=>o.start===start(0)) && result.unknownWeeks>0);
  unknown.sessions.pop();exposure.startedAt=exposure.date+H;result=w.intelligenceFrequencyStudy(unknown,'bb-bench',at);
  check('impossible workout chronology makes an exposure week uncertain',
    !result.observations.some(o=>o.start===start(0)) && result.unknownWeeks>0);
  delete exposure.startedAt;exposure.exercises.push({id:'unknown-import',sets:[{r:8,skipped:true},{r:8,warmup:true}]});
  result=w.intelligenceFrequencyStudy(unknown,'bb-bench',at);
  check('unknown skipped or warm-up-only rows do not invent primary working-set exposure',
    result.observations.some(o=>o.start===start(0)));
  const thin=clone(s);thin.sessions=thin.sessions.filter(row=>row.date>=start(3));
  const few=w.intelligenceFrequencyStudy(thin,'bb-bench',at);
  check('fewer than three matched pairs show raw observations but withhold medians',
    few.matched && few.matched.pairs.length<3 && !few.matched.enough && few.matched.lowMedian===null && few.matched.highMedian===null);
  const sparse=state();sparse.sessions=[make(start(0)+10*H,'db-fly',[makeSet()])];
  const noFollow=w.intelligenceFrequencyStudy(sparse,'bb-bench',at);
  check('primary work without a recorded follow-up remains unknown rather than zero performance',
    noFollow.missingFollowup===1 && !noFollow.matched && !noFollow.observations.length);
  const none=w.intelligenceFrequencyStudy(state(),'bb-bench',at);
  check('an empty history yields no matched pair, median or fabricated frequency',
    !none.observations.length && !none.matched && !none.counts.length);
  /* Exhaustively compare the sorted matching algorithm with a brute-force
     maximum over small set-count combinations, including duplicate totals. */
  const sequences=[[]];
  for(let n=1;n<=3;n++){
    const grow=(list)=>{if(list.length===n){sequences.push(list);return;}for(let v=1;v<=4;v++)grow(list.concat(v));};grow([]);
  }
  function maximum(a,b,i=0){
    if(i===a.length)return 0;
    let best=maximum(a,b,i+1);
    b.forEach((v,j)=>{if(Math.abs(a[i]-v)<=1) best=Math.max(best,1+maximum(a,b.filter((_,k)=>k!==j),i+1));});
    return best;
  }
  let maximumMatching=true;
  for(const a of sequences) for(const b of sequences){
    const wrap=x=>x.map((sets,start)=>({sets,start}));
    if(w.intelligenceFrequencyPairs(wrap(a),wrap(b)).length!==maximum(a,b))maximumMatching=false;
  }
  check('one-set-tolerance pairing attains the maximum non-reused match count on exhaustive small cases',maximumMatching);
  const offByOne=w.intelligenceFrequencyPairs([{sets:4,start:1},{sets:6,start:2}],
    [{sets:5,start:3},{sets:7,start:4}]);
  check('one-set differences can match while larger workload differences cannot',
    offByOne.length===2 && !w.intelligenceFrequencyPairs([{sets:1,start:1}],[{sets:3,start:2}]).length);
  let calendarOK=true;
  for(const anchor of ['2026-03-09T12:00','2026-03-30T12:00','2026-10-26T12:00','2026-11-02T12:00']){
    const clock=w.fromLocalInput(anchor), week=w.startOfDay(clock), begin=w.addDays(week,-14), end=w.addDays(begin,7);
    const dst=state();dst.sessions=[make(begin-1,'db-fly',[makeSet()]),make(begin,'db-fly',[makeSet()]),
      make(end-1,'db-fly',[makeSet()]),make(end,'bb-bench',[makeSet(50)]),make(week,'bb-bench',[makeSet(500)])];
    const r=w.intelligenceFrequencyStudy(dst,'bb-bench',clock), row=r.observations.find(x=>x.start===begin);
    if(!row || row.end!==end || row.days!==2 || row.sets!==2 || row.outcome.date!==end || row.outcome.set.w!==50 ||
       new Date(row.start).getDay()!==1 || new Date(row.end).getDay()!==1) calendarOK=false;
  }
  check('calendar boundaries stay Monday–Sunday across spring and autumn DST weeks',calendarOK);
}
{
  /* Synthetic alternate exposure/follow-up weeks allow a real previous-week
     baseline, three distinct set totals and a second training-day group. */
  const at=w.fromLocalInput('2026-11-02T12:00'), monday=w.startOfDay(at), s=state();
  const start=i=>w.addDays(monday,-14*(i+1)), record=(id,date,exercise,sets)=>
    ({id,date,loadUnit:'kg',exercises:[{id:exercise,sets}]});
  for(let i=0;i<12;i++){
    const begin=start(i), total=i<9 ? [4,6,8][i%3] : 5, days=i<9 ? [total/2,total/2] : [total];
    days.forEach((n,j)=>s.sessions.push(record('vol-work-'+i+'-'+j,w.addDays(begin,j*2)+10*H,'db-fly',
      Array.from({length:n},()=>({w:30,r:8})))));
    s.sessions.push(record('vol-follow-'+i,w.addDays(begin,7)+10*H,'bb-bench',[{w:100-i*3,r:8}]));
  }
  s.sessions.push(record('vol-earliest-baseline',w.addDays(start(11),-7)+10*H,'bb-bench',[{w:64,r:8}]));
  s.sessions.push(record('future',at+H,'bb-bench',[{w:999,r:8}]));
  const raw=JSON.stringify(s), study=w.intelligenceVolumeStudy(s,'bb-bench',at), first=study.observations.find(x=>x.start===start(0));
  check('volume exploration holds recorded training days constant and groups exact primary-set totals',
    study.selectedDays===2 && study.groups.map(g=>g.sets+':'+g.weeks.length).join(',')==='4:3,6:3,8:3' &&
    study.dayCounts.map(x=>x.days+':'+x.n).join(',')==='1:3,2:9',JSON.stringify(study.dayCounts));
  check('volume exploration uses a previous-week baseline and first following-week session of the same exercise',
    first && first.baseline.date===w.addDays(start(0),-7)+10*H && first.baseline.set.w===97 &&
    first.outcome.date===w.addDays(start(0),7)+10*H && first.outcome.set.w===100 &&
    Math.abs(first.change-3/97*100)<1e-8,JSON.stringify(first));
  check('median changes are the median of individual estimated-strength percentage changes',
    study.showMedians && Math.abs(study.groups[0].median-3/88*100)<1e-8 &&
    Math.abs(study.groups[1].median-3/85*100)<1e-8 && Math.abs(study.groups[2].median-3/82*100)<1e-8,
    JSON.stringify(study.groups.map(g=>g.median)));
  check('the volume view neither changes the source records nor claims a dose response, optimum or growth',
    JSON.stringify(s)===raw && !('optimal' in study) && !('doseResponse' in study) && !('growth' in study));
  const day1=w.intelligenceVolumeStudy(s,'bb-bench',at,null,1);
  check('the user can select a different observed training-day count without mixing groups',
    day1.selectedDays===1 && day1.groups.length===1 && day1.groups[0].sets===5 &&
    day1.groups[0].weeks.length===3 && !day1.showMedians && day1.groups[0].median===null);
  check('an unavailable training-day selection falls back to the most-observed group',
    w.intelligenceVolumeStudy(s,'bb-bench',at,null,7).selectedDays===2);
  const altered=clone(s);
  altered.sessions.forEach((row,i)=>{if(row.exercises[0].id==='bb-bench') row.exercises[0].sets[0].w=40+i*7;});
  const chosen=w.intelligenceVolumeStudy(altered,'bb-bench',at);
  check('default day group and exact set groups are chosen without looking at performance values',
    chosen.selectedDays===study.selectedDays && chosen.groups.map(g=>g.sets+':'+g.weeks.length).join(',')===
      study.groups.map(g=>g.sets+':'+g.weeks.length).join(','));
  const sparse=clone(s);
  sparse.sessions=sparse.sessions.filter(row=>!/^vol-work-(1|2|5|8)-/.test(row.id));
  const thin=w.intelligenceVolumeStudy(sparse,'bb-bench',at);
  check('medians are withheld unless two different set totals have at least three eligible weeks each',
    thin.groups.some(g=>g.weeks.length===3) && thin.groups.some(g=>g.weeks.length===2) &&
    !thin.showMedians && thin.groups.every(g=>g.median===null),JSON.stringify(thin.groups.map(g=>[g.sets,g.weeks.length,g.median])));
  const noPrior=clone(s);noPrior.sessions=noPrior.sessions.filter(row=>row.id!=='vol-follow-1');
  let bad=w.intelligenceVolumeStudy(noPrior,'bb-bench',at);
  check('a missing previous-week baseline is excluded rather than treated as zero change',
    bad.missingBaseline>0 && !bad.observations.some(x=>x.start===start(0)));
  const unit=clone(s);unit.sessions.find(row=>row.id==='vol-follow-1').loadUnit='lb';
  bad=w.intelligenceVolumeStudy(unit,'bb-bench',at);
  check('a mismatched recorded baseline unit excludes the observation',
    bad.ambiguousBaseline>0 && !bad.observations.some(x=>x.start===start(0)));
  delete unit.sessions.find(row=>row.id==='vol-follow-1').loadUnit;
  bad=w.intelligenceVolumeStudy(unit,'bb-bench',at);
  check('unknown baseline unit provenance also excludes the observation',
    bad.ambiguousBaseline>0 && !bad.observations.some(x=>x.start===start(0)));
  const zero=clone(s);zero.sessions.find(row=>row.id==='vol-follow-1').exercises[0].sets[0].w=0;
  bad=w.intelligenceVolumeStudy(zero,'bb-bench',at);
  check('a zero estimated baseline cannot create an infinite percentage change',
    bad.ambiguousBaseline>0 && !bad.observations.some(x=>x.start===start(0)));
  const tiny=clone(s);tiny.sessions.find(row=>row.id==='vol-follow-1').exercises[0].sets[0].w=Number.MIN_VALUE;
  bad=w.intelligenceVolumeStudy(tiny,'bb-bench',at);
  check('overflowing percentage changes are withheld instead of displayed as infinity',
    bad.ambiguousBaseline>0 && !bad.observations.some(x=>x.start===start(0)));
  const ambiguous=clone(s), baseline=ambiguous.sessions.find(row=>row.id==='vol-follow-1');
  ambiguous.sessions.push(clone(baseline));bad=w.intelligenceVolumeStudy(ambiguous,'bb-bench',at);
  check('duplicate same-time baseline sessions cannot be arbitrarily ordered',
    bad.ambiguousBaseline>0 && !bad.observations.some(x=>x.start===start(0)));
  const impossible=clone(s);impossible.sessions.find(row=>row.id==='vol-follow-1').startedAt=baseline.date+H;
  bad=w.intelligenceVolumeStudy(impossible,'bb-bench',at);
  check('an impossible baseline start and completion order is excluded from volume observations',
    bad.ambiguousBaseline>0 && !bad.observations.some(x=>x.start===start(0)));
  const incomplete=clone(s);incomplete.sessions.push(record('unfinished-baseline',baseline.date+H,'bb-bench',[{w:'',r:8}]));
  bad=w.intelligenceVolumeStudy(incomplete,'bb-bench',at);
  check('an incomplete later baseline row cannot silently fall back to an earlier valid session',
    bad.ambiguousBaseline>0 && !bad.observations.some(x=>x.start===start(0)));
  const early=clone(s);early.sessions.push(record('earlier-high',baseline.date-H,'bb-bench',[{w:300,r:8}]));
  early.sessions.find(row=>row.id==='vol-follow-1').exercises[0].sets.push({w:50,r:8});
  const chosenBaseline=w.intelligenceVolumeStudy(early,'bb-bench',at).observations.find(x=>x.start===start(0));
  check('the baseline uses the best working set of the latest session, not the strongest session in that week',
    chosenBaseline && chosenBaseline.baseline.date===baseline.date && chosenBaseline.baseline.set.w===97);
  const outcome=clone(s);outcome.sessions.find(row=>row.id==='vol-follow-0').loadUnit='lb';
  bad=w.intelligenceVolumeStudy(outcome,'bb-bench',at);
  check('unit ambiguity in the follow-up is inherited from the shared frequency observation model',
    bad.ambiguousFollowup>0 && !bad.observations.some(x=>x.start===start(0)));
  const unknown=clone(s);unknown.sessions.find(row=>row.id==='vol-work-0-0').exercises.push({id:'unknown-import',sets:[{r:8}]});
  bad=w.intelligenceVolumeStudy(unknown,'bb-bench',at);
  check('unknown or incomplete exposure work cannot disappear from the volume comparison',
    bad.unknownWeeks>0 && !bad.observations.some(x=>x.start===start(0)));
  const premature=w.intelligenceVolumeStudy(s,'bb-bench',w.addDays(monday,-5)+12*H);
  check('future or not-yet-complete follow-up weeks cannot enter the volume view',
    !premature.observations.some(x=>x.start===start(0)) && study.observations.every(x=>x.outcome.date<=at));
  const empty=w.intelligenceVolumeStudy(state(),'bb-bench',at);
  check('an empty history has no invented baseline, groups, median or training-day selection',
    !empty.observations.length && !empty.groups.length && !empty.selectedDays && !empty.showMedians);
  check('unknown, bodyweight and timed exercises cannot become loaded volume-performance outcomes',
    w.intelligenceVolumeStudy(s,'unknown',at)===null && w.intelligenceVolumeStudy(s,'pushup',at)===null &&
    w.intelligenceVolumeStudy(s,'plank',at)===null);
  let calendarOK=true;
  for(const anchor of ['2026-03-09T12:00','2026-03-30T12:00','2026-10-26T12:00','2026-11-02T12:00']){
    const clock=w.fromLocalInput(anchor), week=w.startOfDay(clock), begin=w.addDays(week,-14), end=w.addDays(begin,7), dst=state();
    dst.sessions=[record('before',begin-1,'bb-bench',[{w:50,r:8}]),
      record('work',begin,'db-fly',[{w:20,r:8}]),record('after',end,'bb-bench',[{w:55,r:8}])];
    const r=w.intelligenceVolumeStudy(dst,'bb-bench',clock), row=r.observations.find(x=>x.start===begin);
    if(!row || row.baseline.date!==begin-1 || row.outcome.date!==end || Math.abs(row.change-10)>1e-8) calendarOK=false;
  }
  check('volume baselines and follow-ups respect local-calendar boundaries through DST transitions',calendarOK);
  check('median helper rejects empty/non-finite data and avoids overflow for large even values',
    w.intelligenceMedian([])===null && w.intelligenceMedian([1,Infinity])===null && w.intelligenceMedian([1e308,1e308])===1e308);
}
{
  const s=state(), start=w.addDays(w.startOfDay(now),-89), good=(left,right)=>
    ({w:20,r:Math.min(left,right),rL:left,rR:right,sideCapture:'split-entered-v52'});
  const session=(id,date,sets,extra={})=>Object.assign({id,date,startedAt:date-1000,
    exercises:[{id:'lunge',sets}]},extra);
  s.sessions=[session('today',now-1000,[good(8,10),good(12,10),good(10,10),{w:20,r:7},
    {w:20,r:8,rL:8,rR:9},{w:20,r:7,rL:7,rR:7,sideCapture:'split-prefilled-v52'},
    {w:20,r:8,rL:8,rR:10,sideCapture:'edited-summary'},
    {w:20,r:9,rL:8,rR:10,sideCapture:'split-entered-v52'},
    {w:20,r:8,rL:8,sideCapture:'split-entered-v52'},
    {w:20,r:8.5,rL:8.5,rR:9,sideCapture:'split-entered-v52'},
    Object.assign(good(9,10),{warmup:true}),Object.assign(good(9,10),{skipped:true}),
    Object.assign(good(9,10),{committed:false}),Object.assign(good(9,10),{w:null})]),
    session('boundary',start,[good(8,9)],{startedAt:start}),
    session('too-old',start-1,[good(1,2)],{startedAt:start-1}),
    session('future',now+1,[good(99,100)]),
    session('bad-start',now-3000,[good(4,5)],{startedAt:now-2000}),
    session('duplicate-a',now-4000,[good(4,5)]),session('duplicate-b',now-4000,[good(4,5)]),
    {id:'timed',date:now-5000,exercises:[{id:'side-plank',sets:[
      {t:20,tL:30,tR:20,sideCapture:'split-entered-v52'}, {t:10,tL:10,tR:10}]}]},
    {id:'other',date:now-6000,exercises:[{id:'bb-bench',sets:[good(1,3)]}]}];
  s.sessions[0].exercises.push({id:'lunge',sets:[good(5,6)]});
  const before=JSON.stringify(s), study=w.intelligenceSideStudy(s,now), g=study.groups.find(x=>x.id==='lunge');
  check('side observations use the shared model without changing personal records',
    JSON.stringify(s)===before && study.days===90 && study.start===start && g && study.groups.length===2);
  check('side counts compare only confirmed pairs within each exercise and set',
    g.pairs.length===5 && g.leftHigher===1 && g.rightHigher===3 && g.equal===1 &&
    g.pairs.every(p=>p.date>=start && p.date<=now),JSON.stringify(g));
  check('older and newly prefilled fields stay visible but never create confirmed equality',
    g.unverified.length===2 && g.unverified.some(x=>x.left===8 && x.right===9) &&
    g.unverified.some(x=>x.left===7 && x.right===7) && g.equal===1);
  check('missing, conflicting, edited, invalid and chronologically ambiguous side fields are not equality',
    g.missing===1 && g.ambiguous===7,JSON.stringify({missing:g.missing,ambiguous:g.ambiguous}));
  const timed=study.groups.find(x=>x.id==='side-plank');
  check('timed unilateral pairs are seconds, never combined with repetition pairs',
    timed.kind==='time' && timed.pairs.length===1 && timed.leftHigher===1 && timed.unverified.length===1);
  check('empty or unsupported histories do not invent side observations',
    w.intelligenceSideStudy(state(),now).groups.length===0 && !study.groups.some(x=>x.id==='bb-bench'));
  const ex=w.eval("EX_BY_ID['lunge']"), hold=w.eval("EX_BY_ID['side-plank']");
  for(const bad of [null,'',0,-1,NaN,Infinity,[],{},true,'  ',1.5]){
    check('invalid repetition side cannot become a pair: '+String(bad),
      w.explicitSidePair({w:20,r:8,rL:bad,rR:8},ex)===null);
  }
  check('time pairs may contain positive decimals but must match the saved summary',
    !!w.explicitSidePair({t:1.25,tL:2.5,tR:1.25},hold) &&
    w.explicitSidePair({t:2,tL:2.5,tR:1.25},hold)===null);
  const split={w:'20',r:'8',rL:'8',rR:'10',lrSplit:true,rEnteredL:true,rEnteredR:true}, saved=w.normaliseLoggedSet(split,ex);
  const combined=w.normaliseLoggedSet(Object.assign({},split,{lrSplit:false}),ex);
  check('new split-mode saves persist both explicitly entered sides and provenance',
    saved.r===8 && saved.rL===8 && saved.rR===10 && saved.sideCapture==='split-entered-v52');
  const prefilled=w.normaliseLoggedSet(Object.assign({},split,{rEnteredR:false}),ex);
  check('a pair with even one untouched prefill is retained but marked unverified',
    prefilled.rL===8 && prefilled.rR===10 && prefilled.sideCapture==='split-prefilled-v52');
  check('turning split mode off no longer saves hidden side values or split provenance',
    combined.r===8 && !('rL' in combined) && !('rR' in combined) && !('sideCapture' in combined));
  check('a visible split requires two valid fields consistent with its combined value',
    w.isSetComplete(split,ex) && !w.isSetComplete(Object.assign({},split,{rR:''}),ex) &&
    !w.isSetComplete(Object.assign({},split,{r:9}),ex) &&
    w.missingFields(Object.assign({},split,{rR:''}),ex).includes('reps'));
  const timedSave=w.normaliseLoggedSet({t:'20',tL:'30',tR:'20',lrSplit:true,tEnteredL:true,tEnteredR:true},hold);
  check('a timed split records seconds and mode without manufacturing repetitions',
    timedSave.t===20 && timedSave.tL===30 && timedSave.tR===20 && timedSave.r===null && timedSave.sideCapture==='split-entered-v52');
  check('inconsistent and invalid side values are not presented as a trustworthy pair in history',
    !/L 8/.test(w.formatSet({w:20,r:9,rL:8,rR:10},ex,s.profile)) &&
    !/L 8/.test(w.formatSet({w:20,r:8,rL:8,rR:10,sideCapture:'edited-summary'},ex,s.profile)));
  const restored=w.prepareImport(JSON.stringify(s));
  check('migration and export preserve old side fields without fabricating provenance',
    restored.sessions[0].exercises[0].sets[4].rL===8 && !('sideCapture' in restored.sessions[0].exercises[0].sets[4]) &&
    restored.sessions[0].exercises[0].sets[0].sideCapture==='split-entered-v52');
  let calendar=true;
  for(const anchor of ['2026-03-09T12:00','2026-03-30T12:00','2026-10-26T12:00','2026-11-02T12:00']){
    const at=w.fromLocalInput(anchor), first=w.addDays(w.startOfDay(at),-89), c=state();
    c.sessions=[session('first',first,[good(4,5)],{startedAt:first}),
      session('old',first-1,[good(2,3)],{startedAt:first-1}),session('today',at,[good(5,6)],{startedAt:at}),
      session('future',at+1,[good(8,9)])];
    const result=w.intelligenceSideStudy(c,at).groups[0];
    if(!result || result.pairs.length!==2 || result.pairs[0].date!==first || result.pairs[1].date!==at) calendar=false;
  }
  check('the inclusive 90-local-day window respects boundaries through DST transitions',calendar);
}
{
  const keys=w.eval('Object.keys(INTEL_COPY).concat(Object.keys(INTEL_REPORT_COPY),Object.keys(INTEL_FREQUENCY_COPY),Object.keys(INTEL_VOLUME_COPY),Object.keys(INTEL_SIDE_COPY))');
  const langs=['en','fr','es','de','it','nl','ar'];
  let all=true,placeholders=true;
  for(const lang of langs){
    const result=w.eval(`({${keys.map(k=>JSON.stringify(k)+':T['+JSON.stringify(lang)+']["intel."+'+JSON.stringify(k)+']').join(',')}})`);
    const en=w.eval(`({${keys.map(k=>JSON.stringify(k)+':T.en["intel."+'+JSON.stringify(k)+']').join(',')}})`);
    for(const key of keys){
      const value=result[key];if(typeof value!=='string' || !value.trim()) all=false;
      const a=(String(en[key]).match(/\{[^}]+\}/g)||[]).sort().join(','),b=(String(value).match(/\{[^}]+\}/g)||[]).sort().join(',');
      if(a!==b) placeholders=false;
    }
  }
  check('every intelligence copy key has a non-empty translation in seven languages',all);
  check('all translations preserve the English interpolation placeholders',placeholders);
  check('new evidence references and UI translations load without uncaught script errors',errors.length===0,errors.join('; '));
}
console.log(`\n${passed} passed, ${failed} failed`);w.close();if(failed)process.exitCode=1;
