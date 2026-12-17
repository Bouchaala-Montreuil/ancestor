/* Synthetic tests for the opt-in prospective response log. No observations in
   this file are real people, and the display threshold is not validation. */
const fs=require('fs'),path=require('path');
const {JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..');let passed=0,failed=0;
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
html=html.replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,p)=>'<style>'+fs.readFileSync(path.join(root,p),'utf8')+'</style>');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(_,p)=>'<script>'+fs.readFileSync(path.join(root,p),'utf8')+'</script>');
const vc=new VirtualConsole(),errors=[];vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/index.html',virtualConsole:vc});
const w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;w.boot();w.chooseLang('en');w.finishOnboarding();
const H=3600000,D=86400000,now=+new Date(2026,9,30,12,0,0);
const plan={id:'A',name:'Upper',focus:['chest'],exercises:[{id:'bb-bench',sets:2,reps:[6,10],rir:2}]};
const state=()=>{const s=w.defaultState();s.profile.unit='kg';return s;};
const clone=x=>JSON.parse(JSON.stringify(x));
const workout=(date,sets=[{w:60,r:8,rir:2}],id='bb-bench')=>({id:'s'+date,date,startedAt:date-45*60000,
  planId:'A',loadUnit:'kg',exercises:[{id,plan:{sets:2},sets}]});
function fill(s,at=now){
  s.sessions=[workout(at-3*D,[{w:60,r:8,rir:2},{w:50,r:10,rir:3},{w:20,r:10,warmup:true},{w:40,r:8,skipped:true}])];
  s.sleep=[{id:'sleep1',start:w.toLocalInput(at-12*H),end:w.toLocalInput(at-4*H)}];
  s.feelings=[{id:'feel1',date:at-2*H,fatigue:2,fatigueChosen:true}];
  s.intelligence.nutrition=[{id:'food1',day:w.dateKey(w.addDays(w.startOfDay(at),-1)),protein:98}];
}
function capture(s,at=now,sets=[{w:63,r:8,rir:2}]){
  const decisionSnapshot=w.intelligenceDecisionSnapshot(s,plan,at);
  const row={id:'out'+at,date:at+H,startedAt:at,planId:'A',loadUnit:'kg',
    exercises:[{id:'bb-bench',plan:{sets:2},sets}],decisionSnapshot};
  s.sessions.push(row);return row;
}
const study=(s,at=now+2*H)=>w.intelligenceResponseStudy(s,'bb-bench',at);
function observation(s){const result=study(s);return result.observations[0]||null;}

{
  const s=state();fill(s);
  const disabled=w.intelligenceDecisionSnapshot(s,plan,now), readiness=w.decidePlan(s,plan,now);
  check('prospective response capture is off by default and leaves no response snapshot',
    s.intelligence.responseProfileEnabled===false && !('responseProfile' in disabled));
  const pre=JSON.stringify(s);s.intelligence.responseProfileEnabled=true;
  const snap=w.intelligenceDecisionSnapshot(s,plan,now), c=snap.responseProfile;
  check('opt-in snapshot is read-only and does not change readiness or the recommendation',
    JSON.stringify(w.decidePlan(s,plan,now))===JSON.stringify(readiness) &&
    JSON.stringify(s)===pre.replace('"responseProfileEnabled":false','"responseProfileEnabled":true') &&
    JSON.stringify(snap.exercises)===JSON.stringify(disabled.exercises));
  check('snapshot freezes the latest valid baseline, primary sets, sleep, fatigue and previous-day protein',
    c && c.at===now && c.unit==='kg' && c.items.length===1 && c.items[0].muscle==='chest' &&
    c.items[0].baseline.w===60 && c.items[0].baseline.r===8 && c.items[0].work.sets===2 &&
    c.sleep.hours===8 && c.fatigue.level===2 && c.protein.protein===98,JSON.stringify(c));
  const row=capture(s), o=observation(s);
  check('a later completed session yields the actual same-repetition load change',
    o && o.before.w===60 && o.after.w===63 && Math.abs(o.change-5)<1e-9 && o.context.sleep.value===8 &&
    o.context.fatigue.value===2 && o.context.work.value===2 && o.context.protein.value===98,JSON.stringify(o));
  check('only completed outcomes strictly after their snapshot can be reviewed',study(s,now).observations.length===0 &&
    study(s,now+H).observations.length===1);
  const frozen=JSON.stringify(row.decisionSnapshot.responseProfile);
  s.sleep.push({id:'late-sleep',start:w.toLocalInput(now-10*H),end:w.toLocalInput(now-H)});
  s.feelings.push({id:'late-feel',date:now-H,fatigue:0,fatigueChosen:true});
  s.intelligence.nutrition.push({id:'late-food',day:w.dateKey(w.addDays(w.startOfDay(now),-1)),protein:123});
  const after=observation(s);
  check('backdated entries added after start never replace the context frozen at start',
    JSON.stringify(row.decisionSnapshot.responseProfile)===frozen && after && after.context.sleep.value===8 &&
    after.context.fatigue.value===2 && after.context.protein.value===98);
  const changed=clone(s);changed.sleep[0].end=w.toLocalInput(now-3*H);changed.feelings[0].fatigue=1;
  changed.intelligence.nutrition[0].protein=99;
  const altered=observation(changed);
  check('corrected sleep, fatigue and protein sources make only those contexts unavailable',
    altered && !altered.context.sleep && !altered.context.fatigue && !altered.context.protein && altered.context.work.value===2);
  const removed=clone(s);removed.sleep=[];removed.feelings=[];removed.intelligence.nutrition=[];
  const missing=observation(removed);
  check('deleting original context sources hides their values without inventing replacements',
    missing && !missing.context.sleep && !missing.context.fatigue && !missing.context.protein && missing.context.work.value===2);
  const duplicates=clone(s);duplicates.sleep.push(clone(duplicates.sleep[0]));duplicates.feelings.push(clone(duplicates.feelings[0]));
  duplicates.intelligence.nutrition.push(clone(duplicates.intelligence.nutrition[0]));
  const ambiguous=observation(duplicates);
  check('duplicate source IDs suppress context rather than arbitrarily choosing one',
    ambiguous && !ambiguous.context.sleep && !ambiguous.context.fatigue && !ambiguous.context.protein);
  const backdated=clone(s);backdated.sessions.push(workout(now-2*D,[{w:35,r:8}]));
  check('later-added backdated work invalidates the frozen seven-day count',observation(backdated) && !observation(backdated).context.work);
  const editWork=clone(s);editWork.sessions[0].exercises[0].sets[1].w=51;
  check('correcting prior primary work invalidates its checksum without changing a still-identical baseline',
    observation(editWork) && !observation(editWork).context.work);
  const editBaseline=clone(s);editBaseline.sessions[0].exercises[0].sets[0].w=61;
  check('correcting the frozen best baseline excludes the pair instead of rewriting the past',study(editBaseline).observations.length===0 && study(editBaseline).excluded===1);
  const missingBaseline=clone(s);missingBaseline.sessions.shift();
  check('deleting the baseline source excludes the pair',!observation(missingBaseline) && study(missingBaseline).excluded===1);
  const invalid=[
    x=>x.sessions[1].date=now, x=>x.sessions[1].startedAt=now+1,
    x=>x.sessions[1].planId='B', x=>x.sessions[1].loadUnit='lb', x=>x.profile.unit='lb',
    x=>x.sessions[1].decisionSnapshot.at=now-1, x=>x.sessions[1].decisionSnapshot.responseProfile.at=now-1,
    x=>x.sessions[1].decisionSnapshot.responseProfile.unit='lb',
    x=>x.sessions[1].decisionSnapshot.responseProfile.items[0].muscle='back',
    x=>x.sessions[1].exercises[0].id='db-bench',
    x=>x.sessions[1].exercises.push({id:'db-bench',sets:[{w:10,r:8}]}),
    x=>x.sessions[1].exercises[0].sets=[{w:63,r:9}],
    x=>x.sessions[1].exercises[0].sets=[{w:0,r:8}],
    x=>x.sessions[1].exercises[0].sets=[{w:63,r:8,committed:false}],
    x=>x.sessions[1].exercises[0].sets=[{w:63,r:8},{w:'',r:8}],
    x=>x.sessions[1].exercises[0].sets=[{w:true,r:8}],
    x=>x.sessions[1].decisionSnapshot.responseProfile.items.push(clone(x.sessions[1].decisionSnapshot.responseProfile.items[0]))
  ];
  invalid.forEach((mutate,i)=>{const x=clone(s);mutate(x);check('invalid/ambiguous outcome is excluded ('+i+')',study(x).observations.length===0);});
  const duplicateOutcome=clone(s);duplicateOutcome.sessions.push(clone(duplicateOutcome.sessions[1]));
  check('duplicated start and completion timestamps cannot create repeated observations',study(duplicateOutcome).observations.length===0);
  const duplicatePrior=clone(s);duplicatePrior.sessions.push(clone(duplicatePrior.sessions[0]));
  check('duplicated baseline sessions cannot be selected arbitrarily',study(duplicatePrior).observations.length===0);
  const reusedId=clone(s);reusedId.sessions.push(workout(now-40*D));reusedId.sessions[2].id=reusedId.sessions[0].id;
  check('a duplicated baseline ID is ambiguous even when timestamps differ',study(reusedId).observations.length===0);
  const missingOutcomeId=clone(s);delete missingOutcomeId.sessions[1].id;
  check('a completed outcome without a unique stable ID is not paired',study(missingOutcomeId).observations.length===0);
  const changedSourceId=clone(s);changedSourceId.sessions[0].id='replacement';
  check('a replacement baseline with the same timestamp and values cannot take over a captured source',study(changedSourceId).observations.length===0);

  const alteredPlan=clone(s);alteredPlan.sessions[1].decisionSnapshot.responseProfile.exerciseIds=['bb-bench','bb-bench'];
  check('duplicate snapshot exercise IDs cannot create a comparison',study(alteredPlan).observations.length===0);
  const changedOutcome=clone(s);changedOutcome.sessions[1].exercises[0].sets[0].w=66;
  check('a corrected outcome is recomputed as the current saved observation, not a prediction',
    Math.abs(observation(changedOutcome).change-10)<1e-9);
}
{
  const s=state();fill(s);s.intelligence.responseProfileEnabled=true;
  s.profile.sleepBaselineEnabled=true;s.profile.sleepBaselineSince=now-10*D;s.profile.sleepHours=8;s.sleep=[];
  s.feelings=[{id:'legacy-default',date:now-H,fatigue:0}];s.intelligence.nutrition=[];
  const ctx=w.intelligenceResponseContext(s,plan,now);
  check('usual-sleep fallback and old default fatigue are not captured as observed values',!ctx.sleep && !ctx.fatigue && !ctx.protein);
  check('legacy default zero remains missing in the plan and is not counted as a self-report in the period report',
    w.intelligencePlan(s,plan,now).missing.includes('fatigue') && w.intelligencePeriodReport(s,30,now).fatigue.n===0 &&
    w.intelligencePeriodReport(s,30,now).fatigue.ambiguous===1);
  s.feelings=[{id:'explicit',date:now-H,fatigue:0,fatigueChosen:true},{id:'old-high',date:now-2*H,fatigue:2}];
  check('explicit zero and a legacy nonzero choice remain usable in existing reports',
    w.intelligencePeriodReport(s,30,now).fatigue.n===2 && !w.intelligencePlan(s,plan,now).missing.includes('fatigue'));
  const source=state();fill(source,now-2*H);
  const forecast=w.intelligenceForecast(source,plan,now-2*H,now-H)||{};
  forecast.id='fatigue-follow-up';s.intelligence.forecasts=[forecast];
  check('forecast follow-up fixture comes from real logged history and sleep',!!w.intelligenceForecastMetadata(forecast));
  s.feelings=[{id:'legacy-zero',date:now-H/2,fatigue:0}];
  check('forecast follow-up never describes an ambiguous old zero as a report',w.intelligenceForecastFeeling(s,forecast,now)===null);
  s.feelings=[{id:'explicit-zero',date:now-H/2,fatigue:0,fatigueChosen:true}];
  check('forecast follow-up can use an explicitly selected zero',w.intelligenceForecastFeeling(s,forecast,now)?.fatigue===0);

  s.sleep=[{id:'same',start:w.toLocalInput(now-12*H),end:w.toLocalInput(now-4*H)},
    {id:'other',start:w.toLocalInput(now-8*H),end:w.toLocalInput(now-3*H)}];
  check('overlapping sleep blocks are withheld instead of combining or guessing',!w.intelligenceResponseSleep(s,now));
  s.sleep=[{id:'same',start:w.toLocalInput(now-30*H),end:w.toLocalInput(now-25*H)}];
  check('a sleep block ending more than 24 hours before start is not captured',!w.intelligenceResponseSleep(s,now));
  s.sleep=[{id:'future',start:w.toLocalInput(now-H),end:w.toLocalInput(now+H)}];
  check('sleep ending after start cannot be retrospectively captured',!w.intelligenceResponseSleep(s,now));
  s.sleep=[{id:'same',start:w.toLocalInput(now-13*H),end:w.toLocalInput(now-5*H)},
    {id:'same',start:w.toLocalInput(now-40*H),end:w.toLocalInput(now-33*H)}];
  check('duplicate sleep IDs are ambiguous even when their intervals differ',!w.intelligenceResponseSleep(s,now));
  s.feelings=[{id:'one',date:now-H,fatigue:2,fatigueChosen:true},{id:'two',date:now-H,fatigue:1,fatigueChosen:true}];
  check('simultaneous conflicting fatigue reports are withheld',!w.intelligenceResponseFatigue(s,now));
  s.feelings=[{id:'one',date:now-37*H,fatigue:2,fatigueChosen:true}];
  check('fatigue older than 36 hours is not current context',!w.intelligenceResponseFatigue(s,now));
  s.feelings=[{id:'old-chosen',date:now-2*H,fatigue:3,fatigueChosen:true},
    {id:'new-unchosen',date:now-H,fatigue:null}];
  check('an unanswered newer feeling does not silently replace itself with older fatigue for the profile',
    !w.intelligenceResponseFatigue(s,now) && w.intelligencePlan(s,plan,now).missing.includes('fatigue'));

  s.feelings=[{id:'one',date:now+H,fatigue:3,fatigueChosen:true}];
  check('a later fatigue report is not available before the workout',!w.intelligenceResponseFatigue(s,now));
  const day=w.dateKey(w.addDays(w.startOfDay(now),-1));
  s.intelligence.nutrition=[{id:'one',day,protein:70},{id:'two',day,protein:80}];
  check('duplicate previous-day nutrition entries are withheld',!w.intelligenceResponseProtein(s,now));
  s.intelligence.nutrition=[{id:'one',day,protein:'70'}];
  check('a numeric-looking imported protein string is not silently interpreted as a report',!w.intelligenceResponseProtein(s,now));
  s.intelligence.nutrition=[{id:'one',day,protein:0}];
  check('an explicitly recorded zero protein is different from a missing entry',w.intelligenceResponseProtein(s,now).protein===0);
  const p=clone(plan);p.exercises.push(clone(p.exercises[0]));
  check('duplicate planned exercises are not eligible and do not cause needless context copies',!w.intelligenceResponseContext(s,p,now));
  check('bodyweight, assisted, timed and unknown exercises do not enter externally loaded comparisons',
    ['pushup','assisted-pullup','side-plank','__proto__','missing'].every(id=>!w.intelligenceResponseExercise(id)));
  const bad=state();fill(bad);bad.sessions[0].exercises[0].sets.push({w:'',r:8});
  check('an incomplete latest working set makes the baseline and primary-work count unknown',
    !w.intelligenceResponseBaseline(bad,'bb-bench',now,'kg') && !w.intelligenceResponseWork(bad,'chest',now));
  const invalidUnit=state();fill(invalidUnit);invalidUnit.sessions[0].loadUnit='lb';
  check('a baseline from another load unit is not compared',!w.intelligenceResponseBaseline(invalidUnit,'bb-bench',now,'kg'));
  const missingUnit=state();fill(missingUnit);delete missingUnit.sessions[0].loadUnit;
  check('a legacy baseline with unknown load provenance is withheld',!w.intelligenceResponseBaseline(missingUnit,'bb-bench',now,'kg'));
  const noId=state();fill(noId);delete noId.sessions[0].id;
  check('a legacy baseline without a unique ID cannot be frozen as a reliable source',!w.intelligenceResponseBaseline(noId,'bb-bench',now,'kg'));

  const old=state();old.sessions=[workout(now-91*D)];
  check('a baseline older than the stated 90-day window is withheld',!w.intelligenceResponseBaseline(old,'bb-bench',now,'kg'));
  old.intelligence.responseProfileEnabled=true;
  check('no personal context is copied when a planned exercise has no eligible baseline',!w.intelligenceResponseContext(old,plan,now));
  const later=state();later.sessions=[workout(now+H)];
  check('a workout ending after start cannot be selected as baseline',!w.intelligenceResponseBaseline(later,'bb-bench',now,'kg'));
  const same=state();same.sessions=[workout(now)];
  check('a workout with an indistinguishable completion/start timestamp is withheld',!w.intelligenceResponseBaseline(same,'bb-bench',now,'kg'));
  const badChron=state();badChron.sessions=[workout(now-2*D)];badChron.sessions[0].startedAt=now-D;
  check('a baseline whose recorded start is after its finish is withheld',!w.intelligenceResponseBaseline(badChron,'bb-bench',now,'kg'));
  const unknown=state();unknown.sessions=[workout(now-D)];unknown.sessions[0].exercises.push({id:'not-a-catalogue-exercise',sets:[{w:40,r:8}]});
  check('unknown work in the prior seven days makes the primary count unknown',!w.intelligenceResponseWork(unknown,'chest',now));
  check('truthy imported nonboolean skipped or warmup flags on unknown work cannot erase that uncertainty',
    ['skipped','warmup'].every(flag=>{const bad=clone(unknown);bad.sessions[0].exercises[1].sets[0][flag]='false';
      return !w.intelligenceResponseWork(bad,'chest',now);}));
  check('a malformed latest set cannot be skipped in favour of an older clean baseline',
    ['skipped','warmup','committed'].every(flag=>{const bad=state();bad.sessions=[workout(now-2*D),workout(now-D)];
      bad.sessions[1].exercises[0].sets[0][flag]='false';
      if(flag==='committed')bad.sessions[1].exercises[0].sets[0].skipped=true;
      return !w.intelligenceResponseBaseline(bad,'bb-bench',now,'kg');}));
  const split=state();split.sessions=[workout(now-D,[{w:20,r:8,rL:8,rR:10,sideCapture:'split-entered-v52'}],'lunge')];
  check('a split-side minimum cannot be treated as a shared-rep load baseline',!w.intelligenceResponseBaseline(split,'lunge',now,'kg'));
}
{
  const pairs=Array.from({length:10},(_,i)=>({before:{date:100+i*2},date:101+i*2,change:i,
    context:{sleep:{id:'s'+i,value:i<5?6:8},fatigue:{id:'f'+i,value:i<5?0:3},
      work:{value:i<5?2:4},protein:{id:'p'+i,value:i<5?60:100}}}));
  const groups=w.intelligenceResponseGroups(pairs);
  check('ten non-reused pairs with two distinct personal context levels yield five per group',
    Object.values(groups).every(g=>g.n===10 && g.low.length===5 && g.high.length===5 && g.enough && g.lowMedian===2 && g.highMedian===7));
  check('the split uses an observed fatigue value without dividing ties and displays its scale',
    groups.fatigue.split===0 && w.t('intel.responseFatigueCut',{n:0}).includes('0'));
  const uneven=clone(pairs);uneven.push({before:{date:200},date:201,change:10,context:{sleep:{id:'extra',value:8}}});
  const balanced=w.intelligenceResponseGroups(uneven).sleep;
  check('the context-only split preserves tied values and remains balanced with an odd sample',
    balanced.split===6 && balanced.low.length===5 && balanced.high.length===6 && balanced.enough);
  const nine=w.intelligenceResponseGroups(pairs.slice(0,9));
  check('fewer than five per side withholds all medians',Object.values(nine).every(g=>!g.enough && g.lowMedian===null && g.highMedian===null));
  const identical=clone(pairs);identical.forEach(x=>x.context.sleep.value=7);
  const one=w.intelligenceResponseGroups(identical).sleep;
  check('no variation is not transformed into two artificial groups',one.low.length===10 && one.high.length===0 && !one.enough);
  const reused=clone(pairs);reused[1].before.date=reused[0].date;
  check('baseline and outcome sessions are never reused in a factor group',w.intelligenceResponseGroups(reused).work.n===9);
  const sameSource=clone(pairs);sameSource[1].context.sleep.id=sameSource[0].context.sleep.id;
  check('the same sleep record is used at most once per factor group',w.intelligenceResponseGroups(sameSource).sleep.n===9 &&
    w.intelligenceResponseGroups(sameSource).work.n===10);
  const none=clone(pairs);none[0].context.fatigue=null;none[1].context.protein=null;
  check('missing contexts affect only their own factors',w.intelligenceResponseGroups(none).fatigue.n===9 &&
    w.intelligenceResponseGroups(none).protein.n===9 && w.intelligenceResponseGroups(none).sleep.n===10);
}
{
  const s=state(),origin=now-70*D;s.intelligence.responseProfileEnabled=true;
  s.sessions=[workout(origin-3*D,[{w:50,r:8,rir:2}])];
  for(let i=0;i<20;i++){
    const at=origin+i*3*D,hrs=i<10?6:8;
    s.sleep.push({id:'sleep-'+i,start:w.toLocalInput(at-(hrs+3)*H),end:w.toLocalInput(at-3*H)});
    s.feelings.push({id:'feel-'+i,date:at-H,fatigue:i<10?0:3,fatigueChosen:true});
    s.intelligence.nutrition.push({id:'food-'+i,day:w.dateKey(w.addDays(w.startOfDay(at),-1)),protein:i<10?60:120});
    capture(s,at,[{w:51+i,r:8,rir:2}]);
  }
  const r=study(s,now);
  check('twenty genuinely captured subsequent workouts produce twenty visible raw pairs',r.observations.length===20 && r.excluded===0,
    JSON.stringify({observations:r.observations.length,excluded:r.excluded}));
  check('overlapping adjacent pairs are reduced to ten non-reused sleep and fatigue pairs',
    r.groups.sleep.n===10 && r.groups.sleep.low.length===5 && r.groups.sleep.high.length===5 &&
    r.groups.sleep.enough && r.groups.fatigue.enough && r.groups.protein.enough,JSON.stringify(r.groups.sleep));
  check('group medians are calculated from the displayed real changes, not invented scores',
    r.groups.sleep.lowMedian===w.intelligenceMedian(r.groups.sleep.low.map(x=>x.change)) &&
    r.groups.sleep.highMedian===w.intelligenceMedian(r.groups.sleep.high.map(x=>x.change)));
  const oldPlan=JSON.stringify(w.intelligencePlan(s,plan,now));
  w.intelligenceResponseStudy(s,'bb-bench',now);
  check('reading the profile cannot alter the shared safety or recommendation decision',JSON.stringify(w.intelligencePlan(s,plan,now))===oldPlan);
}
{
  const at=+new Date(2026,2,29,12),start=+new Date(2026,2,29,0),end=+new Date(2026,2,29,8);
  const s=state();s.sleep=[{id:'dst',start:w.toLocalInput(start),end:w.toLocalInput(end)}];
  const sl=w.intelligenceResponseSleep(s,at);
  check('sleep elapsed hours use actual local-time instants across the spring DST boundary',sl && sl.hours===(end-start)/H);
  const low=state();low.sessions=[workout(at-7*D+1),workout(at-7*D-1)];
  const work=w.intelligenceResponseWork(low,'chest',at);
  check('the work window is a strict rolling 7 × 24 hours across DST',work && work.sets===1);
  check('same-day overnight legacy sleep is interpreted by the existing DST-aware range',
    !!w.intelligenceResponseSleep({sleep:[{id:'overnight',start:w.toLocalInput(at-16*H).slice(0,10)+'T22:00',
      end:w.toLocalInput(at-16*H).slice(0,10)+'T06:00'}]},at));
}
{
  const old=state();fill(old);old.sessions[0].decisionSnapshot={version:1,at:now-D,reasonKeys:['sleep'],exercises:[]};
  delete old.intelligence.responseProfileEnabled;
  const migrated=w.migrate(clone(old));
  check('old users are opted out without rewriting v52 snapshots or existing logs',migrated.intelligence.responseProfileEnabled===false &&
    JSON.stringify(migrated.sessions[0].decisionSnapshot)===JSON.stringify(old.sessions[0].decisionSnapshot) && migrated.sleep.length===1);
  check('legacy session snapshots do not become fabricated prospective observations',study(migrated).observations.length===0);
  const extra=clone(old);extra.sessions[0].decisionSnapshot.responseProfile={version:'bad',items:[{id:'bb-bench',baseline:[]}],exerciseIds:{}};
  const preserved=w.prepareImport(JSON.stringify(extra));
  check('malformed imported snapshots are preserved but ignored safely',
    preserved.sessions[0].decisionSnapshot.responseProfile.version==='bad' && study(preserved).observations.length===0);
  let rejected=false;extra.intelligence.responseProfileEnabled='true';try{w.prepareImport(JSON.stringify(extra));}catch(e){rejected=e.code==='invalid';}
  check('malformed imported capture consent cannot silently enable collection',rejected);
  const hostile=state();fill(hostile);hostile.intelligence.responseProfileEnabled=true;
  hostile.sessions.push({id:'bad-date',date:{toString:0,valueOf:0},exercises:[{id:'bb-bench',sets:[{w:10,r:8}]}]});
  hostile.sessions.push({id:'bad-set',date:now-2*D,startedAt:now-2*D-1000,loadUnit:'kg',exercises:[
    {id:'bb-bench',sets:[{w:{toString:0,valueOf:0},r:8}]}]});
  hostile.sleep.push({id:'bad-sleep',start:{toString:0,valueOf:0},end:'bad'});
  hostile.shifts.push({id:'bad-shift',start:{toString:0,valueOf:0},end:'bad'});
  hostile.feelings.push({id:'bad-feel-date',date:{toString:0,valueOf:0},fatigue:2},
    {id:'bad-feel-value',date:now-1000,fatigue:{toString:0,valueOf:0},soreness:{toString:0,valueOf:0}});
  let safe=false,preservedHostile;
  try{preservedHostile=w.prepareImport(JSON.stringify(hostile));
    const snap=w.intelligenceDecisionSnapshot(preservedHostile,plan,now);
    safe=!!snap && !snap.responseProfile && w.trainingModel(preservedHostile,now).sessions.length===2;
  }catch(e){errors.push('malformed import: '+e.message);}
  check('malformed nested dates, sleep, fatigue and set values stay preserved but cannot crash or invent context',safe &&
    preservedHostile.sessions[1].date.toString===0 && preservedHostile.sleep[1].start.toString===0);
  check('boolean and whitespace numeric fields are unknown rather than coerced to zero or one',
    w.num(true)===null && w.num('   ')===null && w.num({toString:0,valueOf:0})===null);

  const live=w.getState();live.feelings=[];w.openSheet('feel');w.saveFeel();
  check('an unanswered fatigue control is saved as unknown, not as an explicit zero',live.feelings[0].fatigue===null &&
    live.feelings[0].fatigueChosen!==true && w.intelligencePlan(live,plan,Date.now()).missing.includes('fatigue'));
  w.openSheet('feel');w.pickFeel('fatigue',0);w.saveFeel();
  check('choosing none explicitly records zero with new provenance',live.feelings[1].fatigue===0 && live.feelings[1].fatigueChosen===true);
  const keys=w.eval('Object.keys(INTEL_RESPONSE_COPY)'),langs=w.eval('LANGS.slice()');
  check('all response-profile interface strings exist in all seven languages',keys.every(k=>langs.every(l=>typeof w.eval(`T[${JSON.stringify(l)}][${JSON.stringify('intel.'+k)}]`)==='string' &&
    w.eval(`T[${JSON.stringify(l)}][${JSON.stringify('intel.'+k)}]`).trim())));
  const placeholders=text=>(text.match(/\{[a-zA-Z]+\}/g)||[]).sort().join(',');
  check('all translated response strings preserve English interpolation placeholders',keys.every(k=>{
    const values=langs.map(l=>w.eval(`T[${JSON.stringify(l)}][${JSON.stringify('intel.'+k)}]`));
    return values.every(v=>placeholders(v)===placeholders(values[0]));
  }));
  check('profile model and translations produce no uncaught JSDOM errors',errors.length===0,errors.join('; '));
}
dom.window.close();console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
