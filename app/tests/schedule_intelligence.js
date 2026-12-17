/* Synthetic scheduling observations. This is not attendance, causation,
   readiness validation, proof of prospective entry, or medical advice. */
const fs=require('fs'),path=require('path'),{JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..');let passed=0,failed=0;
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
let html=fs.readFileSync(path.join(root,'index.html'),'utf8')
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,p)=>'<style>'+fs.readFileSync(path.join(root,p),'utf8')+'</style>')
  .replace(/<script src="([^"]+)"><\/script>/g,(_,p)=>'<script>'+fs.readFileSync(path.join(root,p),'utf8')+'</script>');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/index.html',virtualConsole:vc});
const w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;w.boot();w.chooseLang('en');w.finishOnboarding();
const H=3600000,M=60000,now=w.fromLocalInput('2026-10-30T12:00'),clone=x=>JSON.parse(JSON.stringify(x));
const state=()=>w.defaultState();
const workout=(id,end,start=end-30*M)=>({id,date:end,startedAt:start,exercises:[{id:'bb-bench',sets:[{w:40,r:8}]}]});
const make=(s,available=3,intended=2,at=now)=>w.intelligenceScheduleCreate(s,available,intended,at);
const report=(s,r,at=now)=>w.intelligenceScheduleReport(s,r,at);
const recent=(s,at=now)=>w.intelligenceScheduleRecent(s,at);
{
  const s=state(),before=JSON.stringify(s),ready=JSON.stringify(w.decide(s,['bb-bench'],now));
  check('default three-day program setting does not create an explicit intention or historical target',
    s.profile.daysPerWeek===3 && s.intelligence.scheduleReviews.length===0 && w.intelligenceScheduleSetting(s)===3);
  const h=w.intelligenceScheduleHistory(s,now),r=recent(s);
  check('empty history reports four completed windows with zero identifiable logged days, not missed sessions',
    h.weeks.length===4 && h.weeks.every(x=>x.recorded===0) && r.recorded===0 && !h.unplaced);
  check('historical windows are disjoint and stop before the current anchored day',
    h.weeks.every((x,i)=>i===0||h.weeks[i-1].end===x.start) && h.weeks[3].end===w.bioDayStart(now,7));
  const review=make(s);
  check('explicit availability and intention create only an in-memory prospective candidate',
    review && review.availableDays===3 && review.intendedDays===2 && review.madeAt===now &&
    review.boundaries.length===8 && review.boundaries[0]>now && s.intelligence.scheduleReviews.length===0);
  check('creating a candidate does not mutate the program, inputs or existing safety decision',
    JSON.stringify(s)===before && JSON.stringify(w.decide(s,['bb-bench'],now))===ready);
  check('zero available and zero intended days can be explicitly selected without prescribing exercise',
    !!make(s,0,0) && make(s,0,0).intendedDays===0);
  for(const bad of [null,undefined,-1,8,1.5,'3',true,{},NaN,Infinity]){
    check('invalid available-day value is rejected: '+String(bad),w.intelligenceScheduleCreate(s,bad,0,now)===null);
    check('invalid intended-day value is rejected: '+String(bad),w.intelligenceScheduleCreate(s,3,bad,now)===null);
  }
  check('an intended count greater than stated availability is rejected',make(s,2,3)===null);
  const unknown=state();unknown.profile.daysPerWeek=null;unknown.profile.usualWake=null;
  check('invalid current setting stays unknown while an invalid wake anchor uses the disclosed app fallback',
    w.intelligenceScheduleSetting(unknown)===null && w.intelligenceScheduleAnchor(unknown)===7);
  unknown.profile.daysPerWeek='3';unknown.profile.usualWake='7';
  check('stringified profile settings are not silently promoted to explicit numeric answers',
    w.intelligenceScheduleSetting(unknown)===null && w.intelligenceScheduleAnchor(unknown)===7);
  unknown.profile.usualWake=0;
  check('midnight is a valid wake anchor, not a falsy default',w.intelligenceScheduleAnchor(unknown)===0);
}
{
  const s=state(),start=w.bioDayStart(now,7);
  s.sessions=[workout('first',start+H),workout('second',start+3*H)];
  const r=recent(s),last=r.days[6];
  check('two separate workouts on the same training day count as one recorded day',
    r.recorded===1 && last.count===2);
  check('weekly milestone uses distinct wake-anchored days, not a session count',
    w.trainingMilestones(s,now).find(x=>x.id==='weekly-goal').cur===1 &&
    !w.trainingMilestones(s,now).find(x=>x.id==='weekly-goal').earned);
  const a=start-24*H+3*H,b=w.bioDayOffset(start,-2,7)+3*H;
  s.sessions.push(workout('previous',a),workout('earlier',b));
  check('three distinct recorded days can match the current program setting',
    recent(s).recorded===3 && w.trainingMilestones(s,now).find(x=>x.id==='weekly-goal').earned);
  s.profile.daysPerWeek=5;
  check('changing the current setting changes only the present comparison, not a historical commitment',
    !w.trainingMilestones(s,now).find(x=>x.id==='weekly-goal').earned && recent(s).recorded===3 &&
    s.intelligence.scheduleReviews.length===0);
  const adjacent=state(),end=start+H;
  adjacent.sessions=[workout('a',end),workout('b',end+H,end)];
  check('sessions touching at their endpoints are not overlapping',recent(adjacent).days[6].count===2);
  const grouped=state(),boundary=w.bioDayOffset(start,-1,7);
  grouped.sessions=[workout('before',boundary-1,boundary-H),workout('at',boundary,boundary-30*M)];
  /* They overlap; use two distinct cases to establish the half-open boundary. */
  grouped.sessions=[workout('before',boundary-1,boundary-H)];
  check('a completion immediately before the wake anchor belongs to the earlier day',recent(grouped).days[4].count===1);
  grouped.sessions=[workout('at',boundary,boundary-30*M)];
  check('a completion exactly on the wake anchor belongs to the following day',recent(grouped).days[5].count===1);
  const legacy=state();legacy.sessions=[workout('old',start+H,start+H)];
  check('legacy sessions whose start was defaulted to completion can still establish a recorded day',recent(legacy).recorded===1);
  const warm=state();warm.sessions=[workout('warm',start+H)];warm.sessions[0].exercises[0].sets[0].warmup=true;
  check('an identifiable completed warm-up is disclosed and counts as some recorded work',recent(warm).recorded===1);
}
{
  const start=w.bioDayStart(now,7),base=state();base.sessions=[workout('source',start+3*H)];
  const cases=[
    ['missing ID',s=>delete s.sessions[0].id],
    ['blank ID',s=>s.sessions[0].id=' '],
    ['duplicate ID',s=>s.sessions.push(workout('source',start-H))],
    ['invalid start',s=>s.sessions[0].startedAt={}],
    ['start after completion',s=>s.sessions[0].startedAt=s.sessions[0].date+1],
    ['same completion timestamp',s=>s.sessions.push(workout('other',s.sessions[0].date))],
    ['overlapping intervals',s=>s.sessions.push(workout('other',start+3*H+M,start+3*H-15*M))],
    ['unrecognised movement',s=>s.sessions[0].exercises[0].id='not-an-exercise'],
    ['uncommitted work',s=>s.sessions[0].exercises[0].sets[0].committed=false],
    ['skipped work',s=>s.sessions[0].exercises[0].sets[0].skipped=true],
    ['incomplete work',s=>s.sessions[0].exercises[0].sets[0].r=null],
    ['malformed set flags',s=>s.sessions[0].exercises[0].sets[0].warmup='false']
  ];
  cases.forEach(([name,mutate])=>{const s=clone(base);mutate(s);const r=recent(s);
    check(name+' cannot establish an identifiable recorded day',r.recorded===0 && r.ambiguous>0,JSON.stringify(r));});
  const shell=clone(base);shell.sessions.push({id:'shell',date:start+3*H,exercises:[]});
  check('an empty but colliding shell prevents a false source match',recent(shell).recorded===0);
  const empty=state();empty.sessions=[{id:'shell',date:start+H,exercises:[]}];
  check('an empty shell by itself is not a logged workout',recent(empty).recorded===0);
  const undated=clone(base);undated.sessions.push({id:'undated',exercises:[{id:'db-row',sets:[{w:20,r:8}]}]});
  check('an unplaceable workout is disclosed, not assigned to any day',recent(undated).recorded===1 && recent(undated).unplaced);
  const future=clone(base);future.sessions.push(workout('source',now+H));
  check('a future duplicate completion cannot alter an earlier as-of count',recent(future).recorded===1);
  const numeric=clone(base);numeric.sessions[0].date=String(numeric.sessions[0].date);numeric.sessions[0].startedAt=String(numeric.sessions[0].startedAt);
  check('legacy digit-string workout timestamps can be read without rewriting their source',
    recent(numeric).recorded===1 && typeof numeric.sessions[0].date==='string');
  const partial=clone(base);partial.sessions[0].exercises.push({id:'unrecognised',sets:[{r:4}]});
  check('one recognised completed entry establishes only some recorded work even if another movement is unknown',recent(partial).recorded===1);
}
{
  const s=state(),today=w.bioDayStart(now,7);
  s.sessions=[workout('week1',w.bioDayOffset(today,-27,7)+H),workout('week2',w.bioDayOffset(today,-20,7)+H),
    workout('week3a',w.bioDayOffset(today,-13,7)+H),workout('week3b',w.bioDayOffset(today,-13,7)+3*H),
    workout('week4',w.bioDayOffset(today,-1,7)+H),workout('today',today+H),workout('future',now+H)];
  const before=JSON.stringify(s),h=w.intelligenceScheduleHistory(s,now);
  check('four completed windows describe actual recorded days rather than the current partial day or future data',
    h.weeks.map(x=>x.recorded).join(',')==='1,1,1,1');
  check('reading history is deterministic and does not mutate sources',JSON.stringify(s)===before &&
    JSON.stringify(h)===JSON.stringify(w.intelligenceScheduleHistory(s,now)));
  const last=w.bioDayOffset(today,-1,7)+H;
  s.sessions=s.sessions.filter(x=>x.id!=='week4');
  check('removing a recorded workout revises the historical observation rather than retaining a synthetic streak',
    w.intelligenceScheduleHistory(s,now).weeks[3].recorded===0 && Number.isFinite(last));
}
{
  const s=state(),r=make(s,4,3);r.id='intention';s.intelligence.scheduleReviews.push(r);
  const b=r.boundaries;
  check('saved intention is pending before its first boundary and has no future outcome',report(s,r,now).status==='pending');
  check('created-after-as-of intentions are not exposed as earlier reviews',report(s,r,now-1)===null);
  check('the same future window cannot be saved twice',make(s,4,3)===null && w.intelligenceScheduleConflict(s,b)==='overlap');
  const context=clone(s),plan={id:'A',name:'Upper',exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]};
  context.plan={restSec:120,sessions:[plan]};context.sessions=[workout('context-work',b[0]+H,b[0]+H-30*M)];
  context.feelings=[{id:'ill',date:b[0]+2*H,illness:1}];
  const asOf=b[0]+3*H, withIntent=w.intelligencePlan(context,plan,asOf), without=clone(context);
  without.intelligence.scheduleReviews=[];
  const noIntent=w.intelligencePlan(without,plan,asOf);
  check('the planned-session assessment receives the explicit current intention and actual recorded-day count',
    withIntent.context.schedule && withIntent.context.schedule.availableDays===4 &&
    withIntent.context.schedule.intendedDays===3 && withIntent.context.schedule.recorded===1);
  check('the intention never overrides illness STOP or changes the underlying safety decision',
    withIntent.decision.state==='stop' && JSON.stringify(withIntent.decision)===JSON.stringify(noIntent.decision));
  check('an intention does not enter planned-session context before its future window',
    w.intelligencePlan(context,plan,now).context.schedule===null);
  s.sessions=[workout('before',b[0]-1),workout('first',b[0],b[0]-1),
    workout('last',b[7]-1,b[7]-H),workout('after',b[7],b[7]-1)];
  let result=report(s,r,b[0]);
  check('the first boundary is inclusive and later completions are excluded from an as-of review',
    result.status==='ongoing' && result.recorded===1 && result.days[0].count===1);
  result=report(s,r,b[7]);
  check('the last boundary is exclusive and a completed window counts separate recorded days',
    result.status==='finished' && result.recorded===2 && result.days[6].count===1);
  const original=JSON.stringify(s);s.profile.usualWake=2;s.profile.daysPerWeek=6;
  check('later setting changes do not rewrite frozen review boundaries or stated availability',
    report(s,r,b[7]).recorded===2 && r.availableDays===4 && r.intendedDays===3 &&
    JSON.parse(original).intelligence.scheduleReviews[0].boundaries.join(',')===r.boundaries.join(','));
  s.sessions[1].exercises[0].sets[0].skipped=true;
  check('later correction to a source recomputes the count without claiming a missed day',
    report(s,r,b[7]).recorded===1 && report(s,r,b[7]).ambiguous>0);
  s.sessions=[];
  check('no recorded workouts in a finished window remains zero recorded, not a missed-workout claim',
    report(s,r,b[7]).recorded===0 && report(s,r,b[7]).status==='finished');
  const chronology=clone(s), trial=chronology.intelligence.scheduleReviews[0];
  chronology.sessions=[workout('pre-intention',b[0]+H,r.madeAt-1)];
  check('a workout started before the intention cannot become a prospective recorded day',
    report(chronology,trial,b[7]).recorded===0 && report(chronology,trial,b[7]).ambiguous===1);
  chronology.sessions[0].startedAt=chronology.sessions[0].date;
  check('a migrated start equal to completion can describe history but cannot establish prospective chronology',
    report(chronology,trial,b[7]).recorded===0 && report(chronology,trial,b[7]).ambiguous===1 &&
    w.intelligenceScheduleDays(chronology,b,b[7]).recorded===1);
  delete chronology.sessions[0].startedAt;
  check('a missing workout start cannot establish prospective chronology',
    report(chronology,trial,b[7]).recorded===0 && report(chronology,trial,b[7]).ambiguous===1);
  chronology.sessions[0].startedAt=r.madeAt;
  check('a known workout start at the intention time can be counted when its completion is in the window',
    report(chronology,trial,b[7]).recorded===1);
  s.profile.usualWake=7;
  const nextNow=b[7]-1,next=make(s,1,1,nextNow);
  check('a new window touching the old end may be saved without double-counting any instant',next && next.boundaries[0]===b[7]);
  const duplicate=clone(s),other=clone(duplicate.intelligence.scheduleReviews[0]);
  other.id='other';duplicate.intelligence.scheduleReviews.push(other);
  check('overlapping saved intentions withhold both comparisons',
    duplicate.intelligence.scheduleReviews.every(x=>report(duplicate,x,b[7]).status==='ambiguous'));
  const duplicateId=clone(s),later=make(state(),2,1,b[7]+H);later.id='intention';duplicateId.intelligence.scheduleReviews.push(later);
  check('duplicate intention IDs withhold a review even when the windows do not overlap',
    report(duplicateId,duplicateId.intelligence.scheduleReviews[0],later.boundaries[7]).status==='ambiguous');
  check('a future-created duplicate cannot contaminate an earlier as-of review',
    report(duplicateId,duplicateId.intelligence.scheduleReviews[0],b[7]).status==='finished');
  const malformed=clone(s);malformed.intelligence.scheduleReviews.push({id:'unknown',version:1});
  check('an unplaceable intention withholds comparisons and blocks creation until resolved',
    report(malformed,malformed.intelligence.scheduleReviews[0],b[7]).status==='ambiguous' &&
    w.intelligenceScheduleConflict(malformed,b)==='invalid');
  const full=state();full.intelligence.scheduleReviews=Array.from({length:52},()=>clone(r));
  check('a bounded intention collection prevents unbounded rendering',w.intelligenceScheduleConflict(full,b)==='limit');
  const invalids=[['missing madeAt',x=>delete x.madeAt],['nonprospective start',x=>x.madeAt=x.boundaries[0]],
    ['late first boundary',x=>x.madeAt=x.boundaries[0]-29*H],['missing zone',x=>delete x.zone],
    ['invalid anchor',x=>x.anchor=24],['missing bounds',x=>delete x.boundaries],['repeated boundary',x=>x.boundaries[1]=x.boundaries[0]],
    ['wrong count',x=>x.boundaries.pop()],['unrealistic gap',x=>x.boundaries[1]+=6*H],
    ['intention exceeds availability',x=>x.intendedDays=5],['unknown version',x=>x.version=2]];
  invalids.forEach(([name,mutate])=>{const x=clone(r);mutate(x);
    check(name+' cannot produce a valid intention review',!w.intelligenceScheduleMetadata(x));});
}
{
  const s=state(),bounds=w.intelligenceScheduleNext(s,now),a=bounds[0],b=bounds[1];
  const shift=(id,start,end)=>({id,start:w.toLocalInput(start),end:w.toLocalInput(end)});
  s.shifts=[shift('cross',a+15*H,b+H),shift('ends-at-start',a-2*H,a),shift('starts-at-end',bounds[7],bounds[7]+H)];
  let r=w.intelligenceScheduleShifts(s,bounds);
  check('a recorded overnight shift crossing the wake boundary overlaps two days; touching endpoints do not',
    r.days===2 && !r.unplaced,JSON.stringify(r));
  s.shifts=[{id:'legacy',start:w.toLocalInput(a+15*H),end:w.toLocalInput(a+H)}];r=w.intelligenceScheduleShifts(s,bounds);
  check('legacy same-date overnight shifts use the following local day rather than a fixed 24-hour guess',r.days===2);
  s.shifts.push({id:'invalid',start:'bad',end:'bad'});r=w.intelligenceScheduleShifts(s,bounds);
  check('unplaceable shifts are disclosed and never interpreted as free time',r.days===2 && r.unplaced);
  s.shifts=[];r=w.intelligenceScheduleShifts(s,bounds);
  check('no recorded shifts gives zero overlaps but does not create declared availability',r.days===0 && make(s,0,0).availableDays===0);
}
{
  const deltas=[];
  for(const date of ['2026-03-06T12:00','2026-03-27T12:00','2026-10-23T12:00','2026-10-30T12:00']){
    const at=w.fromLocalInput(date),s=state(),r=make(s,3,2,at),bounds=r.boundaries;
    deltas.push(...bounds.slice(1).map((n,i)=>(n-bounds[i])/H));
    check('seven local anchored intervals remain valid around '+date,w.intelligenceScheduleBoundaries(bounds) && bounds.length===8);
    const source=workout('edge',bounds[2],bounds[2]-H);s.sessions=[source];r.id='dst';s.intelligence.scheduleReviews.push(r);
    const evaluated=report(s,r,bounds[7]);
    check('the exact boundary is counted once around '+date,evaluated.recorded===1 && evaluated.days[2].count===1);
  }
  if(['Europe/Paris','America/New_York'].includes(process.env.TZ))
    check('local DST windows include both a 23-hour and a 25-hour interval',deltas.includes(23) && deltas.includes(25),deltas.join(','));
  if(process.env.TZ==='UTC') check('UTC local day intervals stay 24 elapsed hours',deltas.every(x=>x===24));
  if(['Europe/Paris','America/New_York','Australia/Lord_Howe'].includes(process.env.TZ)){
    const paris=process.env.TZ==='Europe/Paris',halfHour=process.env.TZ==='Australia/Lord_Howe',
      day=halfHour?'2026-04-05':paris?'2026-10-25':'2026-11-01',
      prev=halfHour?'2026-04-04':paris?'2026-10-24':'2026-10-31',
      next=halfHour?'2026-04-06':paris?'2026-10-26':'2026-11-02',
      repeated=halfHour?'01:45':paris?'02:30':'01:30',s=state(),
      bounds=[w.fromLocalInput(day+'T00:00'),w.fromLocalInput(next+'T00:00')];
    s.shifts=[{id:'ambiguous',start:day+'T'+repeated,end:day+'T04:00'}];
    let r=w.intelligenceScheduleShifts(s,bounds);
    check('a shift starting in the repeated fall-back hour is unplaceable without an offset',r.days===0 && r.unplaced);
    s.shifts=[{id:'ambiguous-end',start:day+'T00:30',end:day+'T'+repeated}];
    r=w.intelligenceScheduleShifts(s,bounds);
    check('a shift ending in the repeated fall-back hour is also withheld',r.days===0 && r.unplaced);
    s.shifts=[{id:'legacy-end',start:prev+'T22:00',end:prev+'T'+repeated}];
    r=w.intelligenceScheduleShifts(s,bounds);
    check('a legacy overnight shift whose resolved next-day end is repeated is withheld',r.days===0 && r.unplaced);
    s.shifts=[{id:'clear',start:day+'T00:30',end:day+'T04:00'}];
    r=w.intelligenceScheduleShifts(s,bounds);
    check('a shift spanning the fall-back change with unambiguous endpoints can still be placed',r.days===1 && !r.unplaced);
  }
}
{
  const old=state();delete old.intelligence.scheduleReviews;
  const migrated=w.prepareImport(JSON.stringify(old));
  check('older exports migrate additively to an empty optional collection without inventing intentions',
    Array.isArray(migrated.intelligence.scheduleReviews) && migrated.intelligence.scheduleReviews.length===0);
  const s=state(),r=make(s);r.id='safe';s.intelligence.scheduleReviews=[r];
  const round=w.prepareImport(JSON.stringify(s));
  check('valid saved availability and frozen boundaries survive JSON export/import',
    JSON.stringify(round.intelligence.scheduleReviews)===JSON.stringify(s.intelligence.scheduleReviews));
  const partial=clone(s);partial.intelligence.scheduleReviews=[{id:'partial',version:1}];
  const preserved=w.prepareImport(JSON.stringify(partial));
  check('structurally safe but incomplete intentions remain visible for deletion, not silently erased',
    preserved.intelligence.scheduleReviews.length===1 && !w.intelligenceScheduleMetadata(preserved.intelligence.scheduleReviews[0]));
  let rejected=0;
  for(const bad of [{scheduleReviews:{}},{scheduleReviews:[null]},{scheduleReviews:[{boundaries:{}}]},
    {scheduleReviews:[{boundaries:[1,'2']}]},{scheduleReviews:[{availableDays:{n:2}}]},{scheduleReviews:[{zone:[]}]}]){
    const raw=state();raw.intelligence=bad;try{w.prepareImport(JSON.stringify(raw));}catch(e){if(e.code==='invalid')rejected++;}
  }
  check('unsafe nested schedule import shapes are rejected rather than erased',rejected===6);
}
{
  const keys=w.eval('Object.keys(INTEL_SCHEDULE_COPY)'),langs=['en','fr','es','de','it','nl','ar'];
  let translations=true,placeholders=true;
  for(const lang of langs) for(const key of keys){
    const value=w.eval('T['+JSON.stringify(lang)+']["intel."+'+JSON.stringify(key)+']');
    const en=w.eval('T.en["intel."+'+JSON.stringify(key)+']');
    if(typeof value!=='string'||!value.trim()) translations=false;
    if((String(en).match(/\{[^}]+\}/g)||[]).sort().join(',')!==
       (String(value).match(/\{[^}]+\}/g)||[]).sort().join(',')) placeholders=false;
  }
  check('every scheduling string has non-empty copy in all seven languages',translations);
  check('seven-language scheduling strings retain the same interpolation placeholders',placeholders);
}
check('no uncaught JSDOM errors',errors.length===0,errors.join('; '));
dom.window.close();console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
