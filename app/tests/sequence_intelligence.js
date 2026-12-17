/* Planned-session context and voluntary sequence outcomes, using only
   synthetic records. These tests do not establish clinical or predictive validity. */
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
const row=(id,sets=2)=>({id,sets,reps:[6,10],rir:2});
const plan={id:'A',name:'Upper',focus:['chest'],exercises:[row('ohp',3),row('bb-bench',2),row('db-bench',4),row('lat-pulldown',3)]};
const base=(date,id='base',load=50)=>({id,date,startedAt:date-H,planId:'A',loadUnit:'kg',
  exercises:[{id:'bb-bench',sets:[{w:load,r:8,rir:2}]}]});
const values=id=>id==='ohp' ? [{w:30,r:8},{w:30,r:8}] : id==='bb-bench' ? [{w:55,r:8}] :
  id==='db-bench' ? [{w:20,r:8},{w:20,r:8}] : [{w:40,r:8}];
function outcome(s,p=plan,at=now){
  const snapshot=w.intelligenceDecisionSnapshot(s,p,at);
  const session={id:'out-'+at,date:at+H,startedAt:at,planId:p.id,loadUnit:'kg',decisionSnapshot:snapshot,
    exercises:p.exercises.map(x=>({id:x.id,sets:values(x.id)}))};
  s.sessions.push(session);return session;
}
function report(s,session,choice='planned',at=session.date+1){
  const evidence=w.intelligenceSequenceEvidence(s,session,at);
  if(!evidence) throw new Error('test could not create order evidence');
  session.sequenceReport={version:1,choice,recordedAt:at,checksum:evidence.checksum};return evidence;
}
{
  const s=state(),before=JSON.stringify(s),decision=JSON.stringify(w.decidePlan(s,plan,now)),a=w.intelligencePlan(s,plan,now);
  check('plan context is read-only and never changes the existing safety decision',JSON.stringify(s)===before && JSON.stringify(a.decision)===decision);
  check('no invented sleep, fatigue, nutrition or prior muscle history on a fresh record',
    a.context.sleep.source==='none' && a.context.sleep.hours===null && a.context.fatigue===null && a.context.nutritionDays14===0 &&
    a.muscles.every(x=>x.last===null) && a.missing.includes('muscleHistory'));
  check('duration is the existing plan estimate and the length is a setting, not an elapsed workout',
    a.context.minutes===w.estimatedMinutes(plan,undefined) && a.context.preferredMinutes===s.profile.sessionMinutes);
  check('no age, weight, sex or special circumstances are required for the context',
    a.context && !a.missing.some(x=>['age','weight','sex','family','medical'].includes(x)));
  check('planned sequence freezes real exercise IDs and planned sets in order',
    a.sequence.version===1 && a.sequence.items.map(x=>x.id).join(',')===plan.exercises.map(x=>x.id).join(',') &&
    a.sequence.items.map(x=>x.sets).join(',')==='3,2,4,3');
  check('planned overlap uses the later primary muscle and the earlier map, not a measured fatigue number',
    JSON.stringify(w.intelligenceSequenceOverlaps(a.sequence).map(x=>[x.id,x.muscle,x.sets]))===
      JSON.stringify([['bb-bench','chest',3],['db-bench','chest',5]]));
  check('balanced focus is no implicit personal priority',a.sequence.priority.length===0);
  s.profile.emphasis='custom';s.profile.priorities=['chest'];
  const focused=w.intelligencePlan(s,plan,now);
  check('an explicitly chosen focus identifies the first primary target without reordering',
    focused.sequence.priority.includes('chest') && focused.sequence.items.findIndex(x=>focused.sequence.priority.includes(x.primary))===1 &&
    plan.exercises[0].id==='ohp');
  const text=w.intelPlanDetails(focused,'A');
  check('the disclosure names missing sources, estimated overlaps and explicit focus without claiming measurement',
    text.includes(w.t('intel.planSleepMissing')) && text.includes(w.t('intel.planFatigueMissing')) &&
    text.includes(w.t('intel.planNutritionMissing')) && text.includes(w.t('intel.planSequenceIntro')) &&
    text.includes(w.t('ex.bb-bench')) && text.includes('primary muscle Chest: 3'));
  const other={id:'B',exercises:[row('bb-squat'),row('lat-pulldown')]};
  check('unrelated mapped primary muscles do not invent an overlap',w.intelligenceSequenceOverlaps(w.intelligenceSequencePlan(other,s.profile)).length===0);
  check('a malformed plan withholds order, time and a whole-plan confident assessment',
    w.intelligencePlan(s,{id:'A',exercises:[row('__proto__')]},now).sequence===null &&
    w.intelligencePlan(s,{id:'A',exercises:[row('__proto__')]},now).context.minutes===null &&
    w.intelligencePlan(s,{id:'A',exercises:[row('__proto__')]},now).status==='unknown');
  check('an empty plan is unknown and an unusually long plan refuses pairwise detail',
    !w.intelligenceSequencePlan({id:'A',exercises:[]},s.profile) &&
    !w.intelligenceSequencePlan({id:'A',exercises:Array.from({length:51},()=>row('bb-bench'))},s.profile));
}
{
  const s=state();s.sessions=[base(now-2*D)];
  s.sleep=[{id:'sleep',start:w.toLocalInput(now-13*H),end:w.toLocalInput(now-5*H)}];
  s.feelings=[{id:'feeling',date:now-H,fatigue:2,fatigueChosen:true}];
  s.intelligence.nutrition=[{id:'nutrition',day:w.dateKey(now-D),protein:70}];
  s.intelligence.soreness=[{id:'sore',date:now-H,muscle:'chest',level:2}];
  let a=w.intelligencePlan(s,plan,now),chest=a.muscles.find(x=>x.muscle==='chest');
  check('context uses actual completed sleep, explicit fatigue and distinct recorded nutrition days',
    a.context.sleep.source==='logged' && a.context.sleep.n===1 && a.context.sleep.hours===8 &&
    a.context.fatigue.level===2 && a.context.fatigue.date===now-H && a.context.nutritionDays14===1);
  check('local soreness and actual seven-day exercise exposure remain distinct from systemic context',
    chest.soreness===2 && chest.direct7===1 && chest.secondary7===0 && chest.status==='modify');
  const h=w.intelPlanDetails(a,'A');
  check('the session disclosure shows actual context and clearly marks nutrition context-only',
    h.includes('8 h') && h.includes(w.t('feel.moderate')) && h.includes('last 14 days: 1') &&
    h.includes('not used to change this decision'));
  s.sleep=[];s.profile.sleepBaselineEnabled=true;s.profile.sleepBaselineSince=now-H;s.profile.sleepHours=7;
  a=w.intelligencePlan(s,plan,now);
  check('opted-in usual sleep is identified as a setting, not a logged night',
    a.context.sleep.source==='usual' && w.intelPlanDetails(a,'A').includes(w.t('intel.planSleepUsual',{h:'7'})));
  s.feelings=[{id:'old-default',date:now-H,fatigue:0}];
  check('an ambiguous legacy zero is not relabelled as a recent fatigue report',w.intelligencePlan(s,plan,now).context.fatigue===null);
  s.feelings=[{date:now-H,illness:1,fatigue:3,fatigueChosen:true}];
  a=w.intelligencePlan(s,plan,now);
  check('illness STOP remains authoritative regardless of order suggestions',a.decision.state==='stop' && a.status==='postpone');
}
{
  const s=state();s.profile.emphasis='custom';s.profile.priorities=['chest'];s.sessions=[base(now-2*D)];
  s.intelligence.responseProfileEnabled=true;
  const session=outcome(s),snap=session.decisionSnapshot,after=session.date+H;
  check('start snapshot records the planned classifications, not an actual order or an answer',
    snap.sequence.items.length===4 && !Object.hasOwn(session,'sequenceReport') && !w.intelligenceSequencePrior(s,session,'bb-bench',after));
  check('the optional response snapshot is still consent-gated and independent of the planned sequence',
    !!snap.responseProfile && snap.responseProfile.items.some(x=>x.id==='bb-bench'));
  const frozen=JSON.stringify(snap.sequence);s.profile.priorities=['back'];
  check('later profile changes do not rewrite the starting order and the preference is not copied into the workout',
    JSON.stringify(snap.sequence)===frozen && !Object.hasOwn(snap.sequence,'priority'));
  const evidence=report(s,session);
  check('self-report is tied to the source rows and actual logged working set counts',
    evidence.counts.join(',')==='2,1,2,1' && w.intelligenceSequenceReport(s,session,after).choice==='planned');
  check('same-session prior work follows the reported order and the frozen primary muscle map',
    w.intelligenceSequencePrior(s,session,'bb-bench',after).value===2 &&
    w.intelligenceSequencePrior(s,session,'db-bench',after).value===3 &&
    w.intelligenceSequencePrior(s,session,'lat-pulldown',after).value===0);
  let study=w.intelligenceResponseStudy(s,'bb-bench',after);
  check('the voluntary report joins a prospective same-rep result without changing safety',
    study.observations.length===1 && study.observations[0].context.sequence.value===2 &&
    study.observations[0].before.w===50 && study.observations[0].after.w===55);
  for(const choice of ['different','unsure']){
    const c=clone(s),se=c.sessions[1];se.sequenceReport.choice=choice;
    check(choice+' never becomes a presumed sequence or contributes to a sequence group',
      w.intelligenceSequencePrior(c,se,'bb-bench',after)===null && w.intelligenceResponseStudy(c,'bb-bench',after).sequenceGroup.n===0);
  }
  const corrected=clone(s);corrected.sessions[1].exercises[1].sets[0].w=56;
  study=w.intelligenceResponseStudy(corrected,'bb-bench',after);
  check('correcting an outcome load recomputes the real result without falsifying the order report',
    !!w.intelligenceSequenceReport(corrected,corrected.sessions[1],after) && study.observations[0].after.w===56);
  const changed=clone(s);changed.sessions[1].exercises[0].sets.push({w:30,r:8});
  check('editing a prior set count invalidates the old report rather than silently changing its meaning',
    !!w.intelligenceSequenceEvidence(changed,changed.sessions[1],after) &&
    !w.intelligenceSequenceReport(changed,changed.sessions[1],after) &&
    !w.intelligenceSequencePrior(changed,changed.sessions[1],'bb-bench',after));
  const revision=report(changed,changed.sessions[1],'planned',after-1);
  check('a fresh explicit report can bind to the newly displayed count',revision.counts[0]===3 &&
    w.intelligenceSequencePrior(changed,changed.sessions[1],'bb-bench',after).value===3);
  const disabled=state();disabled.sessions=[base(now-2*D)];const noCapture=outcome(disabled);
  report(disabled,noCapture);
  check('recording a voluntary order does not retroactively opt into copied personal context',
    !Object.hasOwn(noCapture.decisionSnapshot,'responseProfile') && w.intelligenceResponseStudy(disabled,'bb-bench',after).observations.length===0);
  const valid=clone(s);
  const mutations=[
    x=>delete x.sessions[1].decisionSnapshot.sequence,
    x=>x.sessions[1].decisionSnapshot.sequence.version=2,
    x=>x.sessions[1].decisionSnapshot.sequence.items={},
    x=>x.sessions[1].decisionSnapshot.sequence.items.splice(0,1),
    x=>x.sessions[1].decisionSnapshot.sequence.items[0].sets=0,
    x=>x.sessions[1].decisionSnapshot.sequence.items[0].sets=101,
    x=>x.sessions[1].decisionSnapshot.sequence.items[0].primary='chest',
    x=>x.sessions[1].decisionSnapshot.sequence.items[0].muscles=['chest'],
    x=>x.sessions[1].decisionSnapshot.sequence.items[0].muscles=['shoulders','shoulders'],
    x=>x.sessions[1].decisionSnapshot.sequence.items[0].muscles=[{}],
    x=>x.sessions[1].decisionSnapshot.exercises[0].id='bb-bench',
    x=>x.sessions[1].decisionSnapshot.exercises[0].planned=8,
    x=>x.sessions[1].decisionSnapshot.planId='B',
    x=>{x.sessions[1].planId=null;x.sessions[1].decisionSnapshot.planId=null;},
    x=>{x.sessions[1].planId='  ';x.sessions[1].decisionSnapshot.planId='  ';},
    x=>x.sessions[1].startedAt+=1,
    x=>x.sessions[1].date=x.sessions[1].startedAt,
    x=>x.sessions[1].date=after+1,
    x=>delete x.sessions[1].id,
    x=>x.sessions.push(clone(x.sessions[1])),
    x=>x.sessions[1].exercises.reverse(),
    x=>x.sessions[1].exercises[0].id='db-ohp',
    x=>x.sessions[1].exercises.push({id:'bb-bench',sets:[{w:55,r:8}]}),
    x=>x.sessions[1].exercises[0].sets={},
    x=>x.sessions[1].exercises[0].sets[0].committed=false,
    x=>x.sessions[1].exercises[0].sets[0].warmup='false',
    x=>x.sessions[1].exercises[0].sets[0].skipped='false',
    x=>x.sessions[1].exercises[0].sets[0].w={},
    x=>x.sessions[1].exercises[0].sets[0].w='',
    x=>x.sessions[1].exercises.forEach(e=>e.sets=[])
  ];
  mutations.forEach((mutate,i)=>{const x=clone(valid);mutate(x);let result;try{result=w.intelligenceSequenceEvidence(x,x.sessions[1],after);}catch(e){result='THREW: '+e;}
    check('ambiguous or inconsistent source is withheld ('+i+')',result===null,String(result));});
  for(const [name,mutate] of [
    ['unknown choice',r=>r.choice='true'],['wrong version',r=>r.version=2],['missing checksum',r=>delete r.checksum],
    ['different checksum',r=>r.checksum='other'],['backdated answer',r=>r.recordedAt=now],['future answer',r=>r.recordedAt=after+1]
  ]){const x=clone(valid);mutate(x.sessions[1].sequenceReport);
    check(name+' cannot assert the actual order',!w.intelligenceSequenceReport(x,x.sessions[1],after) &&
      !w.intelligenceSequencePrior(x,x.sessions[1],'bb-bench',after));}
  const legacy=clone(valid);delete legacy.sessions[1].decisionSnapshot.sequence;
  check('old session snapshots are preserved but cannot be retroactively labelled as prospective sequence snapshots',
    !w.intelligenceSequenceEvidence(legacy,legacy.sessions[1],after));
  const restored=w.prepareImport(JSON.stringify(valid));
  check('valid order reports and snapshots survive regular export/import validation without rewriting',
    JSON.stringify(restored.sessions[1].sequenceReport)===JSON.stringify(valid.sessions[1].sequenceReport) &&
    JSON.stringify(restored.sessions[1].decisionSnapshot.sequence)===JSON.stringify(valid.sessions[1].decisionSnapshot.sequence));
  for(const bad of [[],{choice:{}},{checksum:[]},{recordedAt:{}},{version:'1'}]){
    const x=clone(valid);x.sessions[1].sequenceReport=bad;let rejected=false;
    try{w.prepareImport(JSON.stringify(x));}catch(e){rejected=e.code==='invalid';}
    check('unsafe nested order-report import is rejected: '+JSON.stringify(bad),rejected);
  }
}
{
  const s=state(),origin=now-70*D;s.intelligence.responseProfileEnabled=true;s.sessions=[base(origin-3*D,'series-base',50)];
  for(let i=0;i<20;i++){
    const at=origin+i*3*D,early=i<10;
    const p={id:'A',name:'Upper',exercises:early?[row('bb-bench',2),row('ohp',2)]:[row('ohp',2),row('bb-bench',2)]};
    const snap=w.intelligenceDecisionSnapshot(s,p,at);
    const sess={id:'series-'+i,startedAt:at,date:at+H,planId:'A',loadUnit:'kg',decisionSnapshot:snap,
      exercises:p.exercises.map(x=>({id:x.id,sets:x.id==='bb-bench'?[{w:51+i,r:8,rir:2}]:[{w:30,r:8},{w:30,r:8}]}))};
    s.sessions.push(sess);report(s,sess);
  }
  const study=w.intelligenceResponseStudy(s,'bb-bench',now),g=study.sequenceGroup;
  check('twenty prospective sessions show twenty actual same-rep comparisons',study.observations.length===20 && study.excluded===0);
  check('the order factor uses ten non-reused before/after pairs, five per observed count',
    g.n===10 && g.low.length===5 && g.high.length===5 && g.split===0 && g.enough,JSON.stringify({n:g.n,low:g.low.length,high:g.high.length,split:g.split}));
  check('both medians come from the displayed actual changes, not inferred muscle growth',
    g.lowMedian===w.intelligenceMedian(g.low.map(x=>x.change)) && g.highMedian===w.intelligenceMedian(g.high.map(x=>x.change)));
  const less=clone(s);less.sessions.slice(11).forEach(x=>{if(x.sequenceReport)x.sequenceReport.choice='unsure';});
  const small=w.intelligenceResponseStudy(less,'bb-bench',now).sequenceGroup;
  check('fewer than five usable pairs in either group withholds both medians',!small.enough && small.lowMedian===null && small.highMedian===null);
  const fixed=clone(s);fixed.sessions.slice(1).forEach(x=>{if(x.sequenceReport && x.startedAt>=origin+10*3*D)x.sequenceReport.choice='different';});
  check('one observed context cannot be split into artificial groups',
    w.intelligenceResponseStudy(fixed,'bb-bench',now).sequenceGroup.high.length===0);
  const before=JSON.stringify(w.decidePlan(s,plan,now));w.intelligenceResponseStudy(s,'bb-bench',now);
  check('even a thresholded association cannot change the existing safety decision',before===JSON.stringify(w.decidePlan(s,plan,now)));
}
{
  const keys=w.eval('Object.keys(INTEL_SEQUENCE_COPY)'),langs=['en','fr','es','de','it','nl','ar'];
  let complete=true,placeholders=true;
  const tokens=x=>[...(x.match(/\{[^{}]+\}/g)||[])].sort().join(',');
  for(const key of keys){const en=w.eval('T.en["intel."+'+JSON.stringify(key)+']');
    for(const lang of langs){const v=w.eval('T['+JSON.stringify(lang)+']["intel."+'+JSON.stringify(key)+']');
      if(typeof v!=='string' || !v.trim()) complete=false;
      if(typeof v!=='string' || tokens(v)!==tokens(en)) placeholders=false;}}
  check('every sequence and session-context string exists in all seven languages',complete);
  check('all sequence translations preserve the English interpolation placeholders',placeholders);
  check('sequence models and translations produce no uncaught JSDOM errors',errors.length===0,errors.join('; '));
}
dom.window.close();console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
