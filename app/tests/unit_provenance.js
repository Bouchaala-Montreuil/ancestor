/* Synthetic unit-provenance regressions. These protect recorded numbers and
   comparisons; they do not establish what unit an old record really used. */
const fs=require('fs'),path=require('path'),{JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..'); let passed=0,failed=0;
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
const clone=x=>JSON.parse(JSON.stringify(x));
const near=(a,b,e=1e-8)=>Number.isFinite(+a) && Math.abs(+a-b)<e;
let html=fs.readFileSync(path.join(root,'index.html'),'utf8')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,p)=>'<style>'+fs.readFileSync(path.join(root,p),'utf8')+'</style>')
  .replace(/<script src="([^"]+)"><\/script>/g,(_,p)=>'<script>'+fs.readFileSync(path.join(root,p),'utf8')+'</script>');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/index.html',virtualConsole:vc});
const w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;w.boot();w.chooseLang('en');w.finishOnboarding();
const now=Date.now(),D=86400000,H=3600000;
const plan={id:'A',name:'Upper',focus:['chest'],exercises:[{id:'bb-bench',sets:3,reps:[6,10],rir:2}]};
const record=(id,days,unit,weight=60)=>({id,date:now-days*D,startedAt:now-days*D-H,planId:'A',name:'Upper',
  ...(unit===undefined?{}:{loadUnit:unit}),exercises:[{id:'bb-bench',plan:{sets:3,reps:[6,10],rir:2},
    sets:[{w:weight,r:10,rir:2,committed:true},{w:weight,r:10,rir:2,committed:true},{w:weight,r:10,rir:2,committed:true}]}]});
const state=()=>{const s=w.defaultState();s.profile.unit='kg';s.profile.shiftType='none';s.plan={mode:'std',split:1,restSec:120,sessions:[clone(plan)]};return s;};
{
  const s=state();s.profile.bodyweight=72.5;
  const snap={version:1,loadUnit:'kg',exercises:[{id:'bb-bench',load:60}]};
  const a=record('kg',3,'kg',60), legacy=record('legacy',4,undefined,40);
  a.decisionSnapshot=clone(snap);a.exercises.push({id:'assisted-pullup',sets:[{a:'12.5',w:'2.5',r:8,t:30,d:100}]});
  s.sessions=[legacy,a];s.bodyweights=[{id:'known',date:now-D,w:72.5,unit:'kg'},
    {id:'old',date:now-2*D,w:70}];
  const frozen=JSON.stringify(a.decisionSnapshot),original=clone(s);
  w.convertStateUnits(s,'lb');
  check('a matching marked session is converted and its marker follows the numbers',a.loadUnit==='lb' &&
    near(a.exercises[0].sets[0].w,w.convertWeight(60,'kg','lb')));
  check('assistance and string weights convert without rounding or changing other fields',
    near(+a.exercises[1].sets[0].a,w.convertWeight(12.5,'kg','lb')) &&
    near(+a.exercises[1].sets[0].w,w.convertWeight(2.5,'kg','lb')) &&
    typeof a.exercises[1].sets[0].a==='string' && a.exercises[1].sets[0].r===8 &&
    a.exercises[1].sets[0].t===30 && a.exercises[1].sets[0].d===100);
  check('a missing legacy marker remains missing rather than inventing provenance',
    !Object.hasOwn(legacy,'loadUnit') && near(legacy.exercises[0].sets[0].w,w.convertWeight(40,'kg','lb')));
  check('marked and unmarked bodyweights convert without inventing legacy markers',
    s.bodyweights[0].unit==='lb' && near(s.bodyweights[0].w,w.convertWeight(72.5,'kg','lb')) &&
    !Object.hasOwn(s.bodyweights[1],'unit') && near(s.bodyweights[1].w,w.convertWeight(70,'kg','lb')));
  check('a frozen decision snapshot is never converted or rewritten',JSON.stringify(a.decisionSnapshot)===frozen);
  w.convertStateUnits(s,'kg');
  check('kg to lb to kg round-trips the marked and legacy loads and updates the marker',
    a.loadUnit==='kg' && near(a.exercises[0].sets[0].w,60) && near(legacy.exercises[0].sets[0].w,40) &&
    near(+a.exercises[1].sets[0].a,12.5) && near(s.profile.bodyweight,original.profile.bodyweight));
  check('the immutable snapshot survives the round trip',JSON.stringify(a.decisionSnapshot)===frozen);
}
{
  const s=state();const older=record('older',8,'kg',50),latest=record('latest',2,'lb',200);
  latest.decisionSnapshot={version:1,loadUnit:'kg',exercises:[{id:'bb-bench',load:55}]};
  const snapshot=JSON.stringify(latest.decisionSnapshot);s.sessions=[older,latest];
  s.bodyweights=[{id:'bw',date:now-3*D,w:180,unit:'lb'}];
  const history=w.exerciseHistory('bb-bench',s,now),rec=w.recommend(s,'bb-bench',now,plan.exercises[0]);
  check('the latest conflicting source is kept in history but explicitly incompatible',
    history.length===2 && history[0].unitOK && !history[1].unitOK && history[1].sets[0].w===200);
  check('the latest ambiguous loaded workout holds the target without choosing an older safe load',
    rec.unitUnclear===true && rec.rule==='R4' && rec.kind==='hold' && rec.load===null && rec.prev===null &&
    rec.reasons.some(x=>x.text===w.t('intel.unitProgressHold')));
  check('the compact recommendation and explanation do not say first-time or present a weight',
    w.recommendationTextPlain(rec,w.eval("EX_BY_ID['bb-bench']"))===w.t('intel.unitNoSuggestion') &&
    JSON.stringify(w.explainProgression(s,'bb-bench',now,plan.exercises[0])).includes(w.t('intel.unitHistoryWithheld')));
  const frozenDecision=w.intelligenceDecisionSnapshot(s,plan,now), target=w.intelligenceSessionTarget(frozenDecision,'bb-bench','kg');
  check('a prospective snapshot preserves the ambiguous hold without inventing a weight',
    target && target.unitUnclear===true && target.load===null &&
    w.recommendationTextPlain(target,w.eval("EX_BY_ID['bb-bench']"))===w.t('intel.unitNoSuggestion'));
  const malformed=clone(frozenDecision);malformed.exercises[0].load=55;
  check('a snapshot cannot claim both an ambiguous hold and a numeric load',
    w.intelligenceSessionTarget(malformed,'bb-bench','kg')===null);
  malformed.exercises[0].load=null;malformed.exercises[0].unitUnclear='false';
  check('a malformed snapshot uncertainty flag cannot become a recommendation',
    w.intelligenceSessionTarget(malformed,'bb-bench','kg')===null);
  check('the previous-performance helper refuses to fall back past the latest ambiguity',w.previousPerformance(s,'bb-bench',now)===null);
  check('estimated trends and personal-record comparisons do not mix incompatible loads',
    w.exerciseTrend(s,'bb-bench',30,now)===null && w.recordKind(s,'bb-bench',latest.exercises[0].sets)==='none' &&
    w.recordKind(s,'bb-bench',latest.exercises[0].sets,{excludeRow:history[1]})==='none');
  const adapt=JSON.stringify(s.adaptation);w.updateAdaptation(s,'bb-bench',now);
  check('recovery learning cannot adapt from an incompatible pair',JSON.stringify(s.adaptation)===adapt);
  const model=w.trainingModel(s,now),group=model.muscles.chest;
  check('the central model retains unitless work while rejecting the ambiguous performance trend',
    group.direct28>=6 && model.exercises['bb-bench'].length===2 && model.trends['bb-bench'].comparable===false);
  const report=w.intelligencePeriodReport(s,30,now);
  check('the period report does not relabel the latest conflicting strength or weigh-in',
    !report.strength.some(x=>x.id==='bb-bench') && report.withheld>0 && !report.bodyweight.current);
  const mv=w.muscleVolume(s,now-30*D,now).chest;
  check('muscle analysis preserves set exposure and marks the ambiguous load volume unknown',
    mv.sets>0 && mv.counted>0 && mv.uncounted>0 && w.sessionTotalVolume(latest,s)===null);
  check('the weight chart omits the latest point but still keeps the earlier compatible point',
    w.sessionSeries(s,'bb-bench',now-30*D,now).length===1);
  check('the printed last result is explicitly withheld rather than falling back or relabelling',
    w.printLastDone(s,'bb-bench').text===w.t('intel.unitHistoryWithheld'));
  const paper=w.printSheet(s,now,{sessionId:'latest',sessionIndex:1});
  check('the printed workout withholds ambiguous load and the different-unit weigh-in',
    paper.includes(w.t('intel.unitHistoryWithheld')) && paper.includes(w.t('intel.weightUnitUnknown')) && !paper.includes('200 kg'));
  const science=w.personalBlock({personal:'overload'},s);
  check('the lesson uses the supplied history and discloses the withheld value',
    science.includes(w.t('intel.unitHistoryWithheld')) && !science.includes('200 kg'));
  const values=JSON.stringify(latest.exercises),weight=s.bodyweights[0].w;
  w.convertStateUnits(s,'lb');
  check('a conflicting workout is not converted merely because its marker equals the new unit',
    JSON.stringify(latest.exercises)===values && latest.loadUnit==='lb' && latest.unitUncertain===true &&
    !w.sessionLoadMatches(latest,'lb',true));
  check('a conflicting weigh-in is also quarantined when its marker matches the new unit',
    s.bodyweights[0].w===weight && s.bodyweights[0].unitUncertain===true &&
    !w.bodyweightUnitMatches(s.bodyweights[0],'lb',true));
  check('the frozen start snapshot remains byte-identical after quarantine',JSON.stringify(latest.decisionSnapshot)===snapshot);
  w.convertStateUnits(s,'kg');w.convertStateUnits(s,'lb');
  check('quarantine and original numbers persist across repeated switches',
    latest.unitUncertain===true && s.bodyweights[0].unitUncertain===true && JSON.stringify(latest.exercises)===values &&
    s.bodyweights[0].w===weight && w.recommend(s,'bb-bench',now,plan.exercises[0]).unitUnclear);
  const restored=w.prepareImport(JSON.stringify(s));
  check('export/import preserves quarantine and continues to hold the suggestion',
    restored.sessions[1].unitUncertain===true && restored.bodyweights[0].unitUncertain===true &&
    w.recommend(restored,'bb-bench',now,plan.exercises[0]).unitUnclear);
  check('strict bodyweight reports also withhold a quarantined matching marker',
    !w.intelligencePeriodReport(restored,30,now).bodyweight.current);
}
{
  const s=state();s.sessions=[record('legacy',2,undefined,55)];
  const h=w.exerciseHistory('bb-bench',s,now)[0],rec=w.recommend(s,'bb-bench',now,plan.exercises[0]);
  check('legacy unmarked history remains usable under an explicit profile-unit assumption',
    h.unitOK && h.unitAssumed && rec.unitAssumed && !rec.unitUnclear && rec.prev.load===55);
  const expl=w.explainProgression(s,'bb-bench',now,plan.exercises[0]);
  check('the progression explanation discloses the legacy assumption',JSON.stringify(expl).includes(w.t('intel.unitLegacyAssumed')));
  const snap=w.intelligenceDecisionSnapshot(s,plan,now),target=w.intelligenceSessionTarget(snap,'bb-bench','kg');
  check('a prospective snapshot records when its recommendation assumed a legacy unit',target && target.unitAssumed===true);
  const paper=w.printSheet(s,now,{sessionId:'legacy',sessionIndex:0});
  check('the printed unmarked workout explicitly discloses the assumed unit',
    paper.includes('55 kg') && paper.includes(w.t('intel.unitLegacyAssumed')) && !paper.includes(w.t('intel.unitHistoryWithheld')));
}
{
  const s=state(),bench=record('mixed',2,'kg',40);
  bench.unitUncertain=true;
  bench.exercises.push({id:'pushup',sets:[{w:0,r:12,rir:2,committed:true}]},
    {id:'plank',sets:[{w:0,t:60,committed:true}]});s.sessions=[bench];
  const push=w.recommend(s,'pushup',now,{sets:1,reps:[8,12],rir:2});
  const plank=w.recommend(s,'plank',now,{sets:1,reps:[30,60],rir:2});
  check('an uncertain load marker does not erase unloaded push-up or plank performance',
    !push.unitUnclear && push.prev.reps===12 && !plank.unitUnclear && plank.prev.time===60);
  check('unloaded chart points remain available when the same session has uncertain weights',
    w.sessionSeries(s,'pushup',now-30*D,now).length===1 && w.sessionSeries(s,'plank',now-30*D,now).length===1);
  check('a nonzero added load cannot be treated as unweighted',
    w.exerciseUsesRecordedLoad(w.eval("EX_BY_ID.pushup"),[{w:5,r:12}]) &&
    !w.exerciseUsesRecordedLoad(w.eval("EX_BY_ID.pushup"),[{w:0,r:12}]));
  bench.exercises[1].sets[0].w=5;
  check('the loaded variant is held until the source unit is reviewed',
    w.recommend(s,'pushup',now,{sets:1,reps:[8,12],rir:2}).unitUnclear);
}
{
  const s=state();s.sessions=[record('ok',2,'kg',50)];s.profile.unit='stone';
  const before=JSON.stringify(s);
  check('a malformed source profile unit cannot trigger a guessed kilograms conversion',
    w.convertStateUnits(s,'lb')===false && JSON.stringify(s)===before);
  let threw=false;try{w.prepareImport(JSON.stringify(s));}catch(e){threw=true;}
  check('an explicitly invalid profile unit is rejected on import rather than relabelled',threw);
  const broken=state();broken.sessions=[record('badflag',2,'kg',40)];broken.sessions[0].unitUncertain='false';
  threw=false;try{w.prepareImport(JSON.stringify(broken));}catch(e){threw=true;}
  check('a malformed uncertainty flag cannot be imported as a false confirmation',threw);
  broken.sessions[0].unitUncertain=true;broken.bodyweights=[{w:75,unit:'kg',unitUncertain:'false'}];
  threw=false;try{w.prepareImport(JSON.stringify(broken));}catch(e){threw=true;}
  check('a malformed bodyweight uncertainty flag is likewise rejected',threw);
  const missing=state();delete missing.profile.unit;
  check('a genuinely absent legacy profile unit still migrates to its existing default',
    w.prepareImport(JSON.stringify(missing)).profile.unit==='kg');
}
{
  const keys=['unitNoSuggestion','unitProgressHold','unitHistoryWithheld','unitLegacyAssumed','unitChartWithheld',
    'unitEditorUnclear','unitEditorLegacy','unitEditorHelp','unitConfirmChoice','unitConfirmDialog','unitEditorBlocked',
    'unitEditorStale','unitEditorUnsaved','unitInspectRow','unitInspectWeight','unitInspectAssist','unitNoValues',
    'unitInvalidValues','unitSwitchSummary','weightEarlier','weightResolveHelp','weightConfirmDialog','weightUnsaved','unitVolumeWithheld','unitProfileUnknown'];
  const langs=['en','fr','es','de','it','nl','ar'];
  for(const key of keys){
    const values=langs.map(lang=>w.eval('T['+JSON.stringify(lang)+']["intel."+'+JSON.stringify(key)+']'));
    const vars=x=>(x.match(/\{[^}]+\}/g)||[]).sort().join(',');
    check(key+' is present in seven languages with identical placeholders',
      values.every(x=>typeof x==='string' && x.trim() && vars(x)===vars(values[0])));
  }
}
check('no unexpected script errors during the unit-provenance model tests',errors.length===0,errors.join('; '));
console.log(`\nUnit provenance: ${passed} passed, ${failed} failed`);dom.window.close();if(failed)process.exitCode=1;
