/* Personal recovery-context observations. Synthetic data only: these tests do
   not establish biological recovery, causation or prediction accuracy. */
const fs=require('fs'),path=require('path'),{JSDOM,VirtualConsole}=require('jsdom');
const root=path.resolve(__dirname,'..');let passed=0,failed=0;
function check(name,ok,detail){if(ok){passed++;console.log('  PASS  '+name);}else{failed++;console.error('  FAIL  '+name+(detail?' — '+detail:''));}}
let html=fs.readFileSync(path.join(root,'index.html'),'utf8');
html=html.replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,p)=>'<style>'+fs.readFileSync(path.join(root,p),'utf8')+'</style>');
html=html.replace(/<script src="([^"]+)"><\/script>/g,(_,p)=>'<script>'+fs.readFileSync(path.join(root,p),'utf8')+'</script>');
const vc=new VirtualConsole(),errors=[];vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/index.html',virtualConsole:vc});
const w=dom.window;w.scrollTo=()=>{};w.confirm=()=>true;w.boot();w.chooseLang('en');w.finishOnboarding();
const H=3600000,D=24*H,now=+new Date('2026-10-30T12:00:00'),clone=x=>JSON.parse(JSON.stringify(x));
const plan={id:'A',name:'Upper',focus:['chest'],exercises:[{id:'bb-bench',sets:1,reps:[6,10],rir:2}]};
const workout=(id,date,ex='bb-bench',weight=50)=>({id,date,startedAt:date-H,planId:'A',loadUnit:'kg',
  exercises:[{id:ex,plan:{sets:1},sets:[{w:weight,r:8,rir:2}]}]});
function fixture(){
  const s=w.defaultState();s.profile.unit='kg';s.intelligence.responseProfileEnabled=true;
  s.sessions=[workout('baseline',now-3*D),workout('recent',now-D,'db-bench',20)];
  s.intelligence.soreness=[{id:'sore',muscle:'chest',date:now-2*D,level:2}];
  const snap=w.intelligenceDecisionSnapshot(s,plan,now);
  s.sessions.push(Object.assign(workout('outcome',now+H,'bb-bench',55),{startedAt:now,decisionSnapshot:snap}));
  return s;
}
const study=s=>w.intelligenceResponseStudy(s,'bb-bench',now+2*H);
const observation=s=>study(s).observations[0];
const context=s=>observation(s)?.context;
{
  const s=fixture(),raw=JSON.stringify(s),decision=JSON.stringify(w.decidePlan(s,plan,now+2*H));
  const snap=s.sessions[2].decisionSnapshot.responseProfile,c=context(s),a=w.intelligencePlan(s,plan,now+2*H);
  check('the actual same-repetition pair and seven-day primary-work checksum are retained',
    observation(s).before.w===50 && observation(s).after.w===55 && Math.abs(observation(s).change-10)<1e-8 && c.work.value===2);
  check('elapsed hours use the latest recorded primary-muscle session, not necessarily the baseline exercise',
    c.interval && c.interval.id==='recent' && c.interval.date===now-D && c.interval.value===24);
  check('the first local soreness report after the earlier exercise workout is a separate observation',
    c.soreness && c.soreness.id==='sore' && c.soreness.value===2 && c.soreness.date===now-2*D);
  check('the interval and soreness are not copied into the saved response snapshot',
    !('interval' in snap.items[0]) && !('soreness' in snap.items[0]) && JSON.stringify(s)===raw);
  check('viewing context does not change the plan, the underlying logs or the existing safety decision',
    JSON.stringify(s)===raw && JSON.stringify(w.decidePlan(s,plan,now+2*H))===decision);
  const planHtml=w.intelPlanDetails(a,'A');
  check('the planned session links to the matching exercise response log without changing the decision',
    a.responseExercise==='bb-bench' && planHtml.includes('data-act="openIntelResponse" data-a1="bb-bench"') &&
    planHtml.includes(w.t('intel.planResponseLink',{exercise:w.t('ex.bb-bench')})));
  const unrelated={id:'B',exercises:[{id:'bb-squat',sets:1,reps:[6,10],rir:2}]};
  check('the plan does not suggest an unrelated exercise response log',!w.intelligencePlan(s,unrelated,now+2*H).responseExercise);
  const off=w.defaultState();off.profile.unit='kg';off.sessions=[workout('baseline',now-3*D)];
  check('fresh and opted-out users do not have context retroactively copied',
    !w.intelligenceDecisionSnapshot(off,plan,now).responseProfile && !w.intelligenceResponseStudy(off,'bb-bench',now).observations.length);
}
{
  const s=fixture();
  const mutations=[
    ['edited work',x=>{x.sessions[1].exercises[0].sets[0].w=21;}],
    ['added backdated primary work',x=>{x.sessions.push(workout('added',now-H,'db-bench',22));}],
    ['deleted source',x=>{x.sessions.splice(1,1);}],
    ['missing frozen work',x=>{delete x.sessions[2].decisionSnapshot.responseProfile.items[0].work;}],
    ['duplicate interval-source ID outside the window',x=>{x.sessions.push(workout('recent',now-40*D,'lat-pulldown'));}],
    ['tied primary work',x=>{x.sessions.push(workout('tied',now-D,'db-bench',22));}],
    ['an undated possible primary workout',x=>{x.sessions.push({id:'undated',exercises:[{id:'db-bench',sets:[{w:22,r:8}]}]});}],
    ['an unknown undated working exercise',x=>{x.sessions.push({id:'unknown',exercises:[{id:'custom-ex',sets:[{w:22,r:8}]}]});}],
    ['later workout overlapping the captured start',x=>{const q=workout('overlap',now+1.5*H,'db-bench',22);q.startedAt=now-H;x.sessions.push(q);}],
    ['later possible work with unorderable start',x=>{const q=workout('later',now+1.5*H,'db-bench',22);delete q.startedAt;x.sessions.push(q);}],
    ['overlapping previous primary workouts',x=>{x.sessions[1].startedAt=now-4*D;}],
    ['last primary workout has no proven start',x=>{delete x.sessions[1].startedAt;}],
    ['last primary workout has a zero-duration start',x=>{x.sessions[1].startedAt=x.sessions[1].date;}]
  ];
  mutations.forEach(([name,mutate])=>{const x=clone(s);mutate(x);let c;try{c=context(x);}catch(e){errors.push(name+': '+e.message);}
    check(name+' withholds the interval without inventing a shorter one',!!c && c.interval===null);});
  const x=clone(s);x.sessions.push({id:'warmup-only',exercises:[{id:'custom-ex',sets:[{warmup:true}]}]});
  check('unknown warm-up-only rows are not silently counted as primary working exposure',context(x).interval?.id==='recent');
  const malformed=clone(s);malformed.sessions.push({id:'malformed-unknown',date:now-6*H,startedAt:now-7*H,
    exercises:[{id:'custom-ex',sets:[{warmup:true,committed:'false'}]}]});
  check('a malformed unknown row cannot become a confirmed latest primary-muscle workout',
    context(malformed).work?.value===2 && context(malformed).interval===null);
  x.sessions.push(workout('unrelated',now-6*H,'lat-pulldown',20));
  check('an unrelated primary movement does not become a primary chest exposure',context(x).interval?.id==='recent');
  const future=clone(s);future.sessions.push(workout('normal-later',now+4*D,'db-bench',22));
  check('a later workout that clearly starts later does not rewrite the frozen start context',context(future).interval?.id==='recent');
  future.sessions[3].startedAt=now-H;
  check('a session not yet completed at the requested as-of time is not treated as history',context(future).interval?.id==='recent' &&
    w.intelligenceResponseStudy(future,'bb-bench',now+5*D).observations[0].context.interval===null);
  const numeric=clone(s);numeric.sessions[1].date=String(numeric.sessions[1].date);
  check('a digit-string completion date is handled without mutating the source',context(numeric).interval?.date===now-D &&
    typeof numeric.sessions[1].date==='string');
  const seven=clone(s);seven.sessions=[workout('baseline',now-7*D)];
  const snap=w.intelligenceDecisionSnapshot(seven,plan,now);
  seven.sessions.push(Object.assign(workout('out',now+H,'bb-bench',55),{startedAt:now,decisionSnapshot:snap}));
  check('the rolling seven-day boundary is inclusive and uses elapsed hours',context(seven).interval?.value===168);
  const old=clone(seven);old.sessions[1].decisionSnapshot.responseProfile.items[0].work=null;
  check('old captures without a verified seven-day work snapshot do not acquire an invented interval',context(old).interval===null);
}
{
  const s=fixture(),before=now-3*D;
  const cases=[
    ['missing report',[]],
    ['other muscle only',[{id:'other',muscle:'back',date:before+H,level:2}]],
    ['a report after 48 hours',[{id:'late',muscle:'chest',date:before+48*H+1,level:1}]],
    ['a report at the later workout start',[{id:'same-start',muscle:'chest',date:now,level:1}]],
    ['a report tied with baseline completion',[{id:'same-end',muscle:'chest',date:before,level:1},{id:'later',muscle:'chest',date:before+H,level:1}]],
    ['an undated same-muscle report',[{id:'unknown',muscle:'chest',level:2},{id:'later',muscle:'chest',date:before+H,level:1}]],
    ['simultaneous same-muscle reports',[{id:'a',muscle:'chest',date:before+H,level:1},{id:'b',muscle:'chest',date:before+H,level:2}]],
    ['a malformed first report',[{id:'a',muscle:'chest',date:before+H,level:9},{id:'b',muscle:'chest',date:before+2*H,level:1}]],
    ['a reused report ID',[{id:'a',muscle:'chest',date:before+H,level:1},{id:'a',muscle:'back',date:before+H,level:2}]],
    ['a report without a stable ID',[{muscle:'chest',date:before+H,level:1}]]
  ];
  cases.forEach(([name,records])=>{const x=clone(s);x.intelligence.soreness=records;
    check(name+' remains unknown instead of selecting another or assuming none',context(x).soreness===null);});
  const zero=clone(s);zero.intelligence.soreness=[{id:'zero',muscle:'chest',date:before+H,level:0}];
  check('an explicitly recorded zero soreness is distinguishable from missing data',context(zero).soreness?.value===0);
  const edge=clone(s);edge.intelligence.soreness=[{id:'edge',muscle:'chest',date:before+48*H,level:3}];
  check('the 48-hour soreness boundary is inclusive when still before the next start',context(edge).soreness?.value===3);
  const first=clone(s);first.intelligence.soreness=[{id:'later',muscle:'chest',date:before+2*H,level:3},
    {id:'earlier',muscle:'chest',date:before+H,level:1}];
  check('the first eligible reported timestamp wins regardless of level or insertion order',context(first).soreness?.id==='earlier');
  const edited=clone(s);edited.intelligence.soreness[0].level=1;
  check('current-log soreness corrections are shown as retrospective and never alter the captured snapshot',
    context(edited).soreness?.value===1 && !('soreness' in edited.sessions[2].decisionSnapshot.responseProfile.items[0]));
}
{
  const rows=Array.from({length:10},(_,i)=>({before:{date:1000+i*100},date:1020+i*100,change:i,
    context:{interval:{id:'src'+i,date:1000+i*100,value:i<5?24:72},
      soreness:{id:'sore'+i,date:1010+i*100,value:i<5?0:2}}}));
  const groups=w.intelligenceResponseGroups(rows,['interval','soreness']);
  check('ten non-reused pairs with two observed contexts expose five per group and real medians',
    Object.values(groups).every(g=>g.enough && g.low.length===5 && g.high.length===5 && g.lowMedian===2 && g.highMedian===7));
  const overlap=clone(rows);overlap[1].context.interval.date=overlap[0].date;
  check('a primary interval source cannot also be another selected outcome or baseline',w.intelligenceResponseGroups(overlap,['interval']).interval.n===9);
  const reused=clone(rows);reused[1].context.soreness.id=reused[0].context.soreness.id;
  check('the same soreness source is not reused in one group',w.intelligenceResponseGroups(reused,['soreness']).soreness.n===9);
  const fewer=w.intelligenceResponseGroups(rows.slice(0,9),['interval','soreness']);
  check('fewer than five observations per side withholds both medians',Object.values(fewer).every(g=>!g.enough && g.lowMedian===null && g.highMedian===null));
  const tie=clone(rows);tie.forEach(r=>r.context.interval.value=24);
  check('equal interval values are never split into invented groups',!w.intelligenceResponseGroups(tie,['interval']).interval.enough);
}
{
  const s=w.defaultState();s.profile.unit='kg';s.intelligence.responseProfileEnabled=true;
  const origin=now-75*D;s.sessions=[workout('series-baseline',origin, 'bb-bench',50)];let prior=origin;
  for(let i=0;i<20;i++){
    const at=prior+(i<10?2:4)*D;
    s.intelligence.soreness.push({id:'series-sore-'+i,muscle:'chest',date:prior+H,level:i<10?0:2});
    const snap=w.intelligenceDecisionSnapshot(s,plan,at);
    s.sessions.push(Object.assign(workout('series-'+i,at+H,'bb-bench',51+i),{startedAt:at,decisionSnapshot:snap}));
    prior=at+H;
  }
  s.feelings=[{id:'ill',date:now-H,illness:1}];
  const original=JSON.stringify(s),safety=JSON.stringify(w.decidePlan(s,plan,now)),r=w.intelligenceResponseStudy(s,'bb-bench',now);
  check('twenty prospectively captured synthetic workouts yield twenty real eligible interval and soreness observations',
    r.observations.length===20 && r.observations.every(o=>o.context.interval && o.context.soreness));
  check('the intervals and reports each retain ten non-reused observations with five in each group',
    ['interval','soreness'].every(k=>r.recoveryGroups[k].n===10 && r.recoveryGroups[k].enough &&
      r.recoveryGroups[k].low.length===5 && r.recoveryGroups[k].high.length===5),JSON.stringify(r.recoveryGroups));
  check('group medians are computed from the shown observed load changes',
    ['interval','soreness'].every(k=>r.recoveryGroups[k].lowMedian===w.intelligenceMedian(r.recoveryGroups[k].low.map(o=>o.change)) &&
      r.recoveryGroups[k].highMedian===w.intelligenceMedian(r.recoveryGroups[k].high.map(o=>o.change))));
  check('even a displayed pattern cannot override illness or modify state and decision',
    w.decidePlan(s,plan,now).state==='stop' && JSON.stringify(w.decidePlan(s,plan,now))===safety && JSON.stringify(s)===original);
}
{
  const s=fixture(),bad=clone(s);bad.sessions.push({id:'hostile',date:{toString:0,valueOf:0},
    exercises:[{id:{toString:0},sets:[{w:20,r:8}]}]});
  let safe=false;try{safe=context(bad).interval===null;}catch(e){errors.push('hostile interval: '+e.message);}
  check('hostile nested dates and exercise IDs are withheld without implicit coercion',safe);
  const langs=w.eval('LANGS.slice()'),keys=w.eval('Object.keys(INTEL_RECOVERY_RESPONSE_COPY)');
  const placeholders=x=>(x.match(/\{[a-zA-Z]+\}/g)||[]).sort().join(',');
  check('all recovery-context strings exist in all seven languages',keys.every(k=>langs.every(l=>{
    const v=w.eval(`T[${JSON.stringify(l)}][${JSON.stringify('intel.'+k)}]`);return typeof v==='string' && v.trim();})));
  check('all seven-language recovery strings preserve their English placeholders',keys.every(k=>{
    const values=langs.map(l=>w.eval(`T[${JSON.stringify(l)}][${JSON.stringify('intel.'+k)}]`));
    return values.every(v=>placeholders(v)===placeholders(values[0]));}));
  check('the interface explicitly distinguishes estimates, retrospective reports and safety',
    w.t('intel.responseRecoveryIntervalMethod').includes('not a rest period or a measure of recovery') &&
    w.t('intel.responseRecoverySoreMethod').includes('backdated') &&
    w.t('intel.responseRecoveryGroupsNote').includes('safety advice comes first'));
  const fallBefore=+new Date('2026-10-25T00:30:00Z'),fallAfter=+new Date('2026-10-25T01:30:00Z');
  const f=w.defaultState();f.profile.unit='kg';f.intelligence.responseProfileEnabled=true;
  f.sessions=[workout('dst',fallBefore)];const snap=w.intelligenceDecisionSnapshot(f,plan,fallAfter);
  f.sessions.push(Object.assign(workout('dst-out',fallAfter+H,'bb-bench',55),{startedAt:fallAfter,decisionSnapshot:snap}));
  const dst=w.intelligenceResponseStudy(f,'bb-bench',fallAfter+2*H);
  check('an interval across the repeated fall-back hour uses elapsed instants, not clock subtraction',
    dst.observations[0]?.context.interval?.value===1);
  const display=w.intelResponsePair(dst.observations[0],'kg');
  check('response pair dates show seconds and UTC offsets rather than only an ambiguous clock minute',
    (display.match(/UTC[+−]\d\d:\d\d/g)||[]).length===2 && display.includes(':00 UTC'),display);
  if(process.env.TZ==='Europe/Paris') check('the displayed response pair distinguishes the two fall-back offsets',
    display.includes('UTC+02:00') && display.includes('UTC+01:00'),display);
}
check('no uncaught JSDOM errors',errors.length===0,errors.join('; '));
dom.window.close();console.log('\n'+passed+' passed, '+failed+' failed');if(failed)process.exitCode=1;
