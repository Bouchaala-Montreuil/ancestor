/* Regression tests for information actually used by recovery, scheduling and
   unit handling. The timezone children use the platform's real TZ rules. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {spawnSync} = require('child_process');
const {JSDOM, VirtualConsole} = require('jsdom');
const ROOT = path.resolve(__dirname,'..');
let passed=0, failed=0;
function check(name,ok,detail){
  if(ok){ passed++; console.log('  PASS  '+name); }
  else { failed++; console.error('  FAIL  '+name+(detail ? ' — '+detail : '')); }
}
const near=(a,b,e=1e-8)=>Number.isFinite(a)&&Math.abs(a-b)<e;
function finish(){ console.log(`\n${passed} passed, ${failed} failed`); if(failed) process.exitCode=1; }

if(process.argv[2] === '--timezone'){
  const tz=process.env.TZ, box={Date,Math,Number,String,Array,Object,JSON,Intl,console,
    CURRENT_LANG:'en',localeTag:()=> 'en-GB',t:k=>k,esc:s=>String(s)};
  vm.createContext(box);
  for(const file of ['js/core/time.js','js/ui/components.js'])
    vm.runInContext(fs.readFileSync(path.join(ROOT,file),'utf8'),box,{filename:file});
  const at=s=>box.fromLocalInput(s), now=at('2026-11-01T12:00');
  const log=[{start:'2026-10-29T23:30',end:'2026-10-30T07:30'},
             {start:'2026-10-31T00:30',end:'2026-10-31T08:30'}];
  const window=box.typicalSleepWindow(log,{},now);
  check(`${tz}: midnight spread uses the shortest local-clock arc`,near(box.sleepStartVariability(log,now,7),1));
  check(`${tz}: circular mean is midnight rather than noon or UTC`,
    window && (near(window.startHour,0) || near(window.startHour,24)),JSON.stringify(window));
  check(`${tz}: intrusion sees the local window before and during sleep`,
    box.intrudesOnSleep(window,at('2026-11-01T00:15'),45,1.5) &&
    !box.intrudesOnSleep(window,at('2026-11-01T14:00'),45,1.5));
  const opposite=[{start:'2026-10-29T00:00',end:'2026-10-29T08:00'},
                  {start:'2026-10-30T12:00',end:'2026-10-30T20:00'}];
  check(`${tz}: exactly opposing sleep starts do not invent a typical clock time`,box.typicalSleepWindow(opposite,{},now)===null);
  check(`${tz}: malformed dates, times and trailing text are rejected`,
    ['2026-02-31T08:00','2026-10-01T25:00','2026-10-01T08:70','2026-10-01T08:00junk']
      .every(x=>Number.isNaN(at(x))));
  check(`${tz}: nonexistent or backwards dated intervals cannot become reported sleep`,
    box.sleepRange({start:'2026-10-31T23:00',end:'2026-10-30T08:00'})===null &&
    box.shiftRange({start:'2026-10-31T09:00',end:'2026-10-31T09:00'})===null);
  check(`${tz}: night shifts detect partial overlaps, not hourly sampling`,
    box.isNightShift({start:'2026-10-30T21:59',end:'2026-10-30T22:01'}) &&
    box.isNightShift({start:'2026-10-31T05:59',end:'2026-10-31T06:01'}) &&
    !box.isNightShift({start:'2026-10-30T06:00',end:'2026-10-30T22:00'}));
  check(`${tz}: biological days honor minute anchors`,
    box.bioDayKey(at('2026-10-30T07:14'),7.25)==='2026-10-29' &&
    box.bioDayKey(at('2026-10-30T07:15'),7.25)==='2026-10-30' && box.wakeTime(7.25)==='07:15');
  if(tz==='Europe/Paris'){
    check('Paris: the nonexistent spring-forward 02:30 is rejected',Number.isNaN(at('2026-03-29T02:30')));
    const legacy={start:'2026-03-28T19:00',end:'2026-03-28T07:00'};
    const dated={start:'2026-03-28T19:00',end:'2026-03-29T07:00'};
    check('Paris: legacy and dated overnight shifts use the 23-hour local day',
      near(box.shiftHours(legacy),11) && near(box.shiftHours(dated),11));
    const start=box.bioDayStart(at('2026-03-29T03:00'),2.5);
    check('Paris: a skipped wake time does not move the previous or next day’s anchor',
      box.toLocalInput(start)==='2026-03-28T02:30' &&
      box.toLocalInput(box.bioDayOffset(start,1,2.5))==='2026-03-29T03:30' &&
      box.toLocalInput(box.bioDayOffset(start,2,2.5))==='2026-03-30T02:30');
    const day=box.bioDayStart(at('2026-03-28T12:00'),7);
    check('Paris: day boundaries are 23 hours at spring change and 24 afterward',
      near((box.bioDayOffset(day,1,7)-day)/3600000,23) &&
      near((box.bioDayOffset(day,2,7)-box.bioDayOffset(day,1,7))/3600000,24));
    const fall=box.bioDayStart(at('2026-10-24T12:00'),7);
    check('Paris: fall biological day has 25 actual hours',near((box.bioDayOffset(fall,1,7)-fall)/3600000,25));
    const html=box.timelineStrip({profile:{usualWake:7},shifts:[],sleep:[{
      start:'2026-03-28T23:00',end:'2026-03-29T08:00'}]},at('2026-03-28T12:00'));
    const doc=new JSDOM(html).window.document, blocks=[...doc.querySelectorAll('.tlcol .sleep')];
    check('Paris: timeline splits sleep across 23-hour and 24-hour biological days',
      blocks.length===2 && blocks[0].style.height==='30.4%' && blocks[1].style.height==='4.2%',
      blocks.map(b=>b.style.height).join(','));
  }
  if(tz==='America/New_York'){
    check('New York: nonexistent spring-forward 02:30 is rejected',Number.isNaN(at('2026-03-08T02:30')));
    check('New York: a dated overnight shift accounts for the spring transition',
      near(box.shiftHours({start:'2026-03-07T19:00',end:'2026-03-08T07:00'}),11));
    const fall=box.bioDayStart(at('2026-10-31T12:00'),7);
    check('New York: fall biological day has 25 actual hours',near((box.bioDayOffset(fall,1,7)-fall)/3600000,25));
  }
  finish();
} else {
  let html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
  html=html.replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,f)=>'<style>'+fs.readFileSync(path.join(ROOT,f),'utf8')+'</style>');
  html=html.replace(/<script src="([^"]+)"><\/script>/g,(_,f)=>'<script>'+fs.readFileSync(path.join(ROOT,f),'utf8')+'</script>');
  const vc=new VirtualConsole(); vc.on('jsdomError',()=>{});
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://localhost/index.html',virtualConsole:vc});
  const w=dom.window, d=w.document;
  w.scrollTo=()=>{}; w.confirm=()=>true; w.URL.createObjectURL=()=> 'blob:test';
  w.URL.revokeObjectURL=()=>{}; w.HTMLAnchorElement.prototype.click=function(){};
  w.boot(); w.chooseLang('en'); w.finishOnboarding();
  const s=w.getState(), now=Date.now(), p=s.profile;
  {
    const st=w.defaultState(); st.profile.unit='kg'; st.profile.bodyweight=73.25;
    st.bodyweights=[{w:72.33,date:1}];
    st.sessions=[{exercises:[{sets:[{w:100,a:12.5,r:8,t:33,d:123},{w:'3.14159',a:'0.25',r:7,d:50}]}]}];
    const plan=JSON.stringify(st.plan), originals=JSON.stringify(st.sessions);
    w.convertStateUnits(st,'lb');
    const rows=st.sessions[0].exercises[0].sets;
    check('unit conversion preserves precise historical loads, assistance and bodyweights',
      near(rows[0].w,w.convertWeight(100,'kg','lb')) && near(rows[0].a,w.convertWeight(12.5,'kg','lb')) &&
      near(st.profile.bodyweight,w.convertWeight(73.25,'kg','lb')) && near(st.bodyweights[0].w,w.convertWeight(72.33,'kg','lb')));
    check('unit conversion preserves string types, repetitions, seconds, metres and the plan',
      typeof rows[1].w==='string' && typeof rows[1].a==='string' && rows[0].r===8 && rows[0].t===33 && rows[0].d===123 &&
      rows[1].d===50 && JSON.stringify(st.plan)===plan);
    w.convertStateUnits(st,'kg');
    const initial=JSON.parse(originals)[0].exercises[0].sets;
    check('changing units back retains original recorded values without gym-increment rounding',
      near(rows[0].w,initial[0].w) && near(rows[0].a,initial[0].a) && near(+rows[1].w,+initial[1].w) &&
      near(+rows[1].a,+initial[1].a) && near(st.profile.bodyweight,73.25) && near(st.bodyweights[0].w,72.33));
    const draft={loadUnit:'lb',exercises:[{sets:[{w:'220.46226218487757',a:'44.09245243697551',r:'8',t:'30',d:100},
      {w:'',a:null,r:'',d:0}]}]};
    check('marked workout drafts convert weights and assistance only, retaining blanks',w.convertDraftUnits(draft,'kg') &&
      near(+draft.exercises[0].sets[0].w,100) && near(+draft.exercises[0].sets[0].a,20) &&
      draft.exercises[0].sets[0].r==='8' && draft.exercises[0].sets[0].t==='30' && draft.exercises[0].sets[0].d===100 &&
      draft.exercises[0].sets[1].w==='' && draft.exercises[0].sets[1].a===null && draft.loadUnit==='kg');
    const unknown={exercises:[{sets:[{w:'100',a:'20'}]}]};
    check('a draft with no provenance is never silently converted',!w.convertDraftUnits(unknown,'lb') && unknown.exercises[0].sets[0].w==='100');
  }
  {
    const hold=w.eval("EX_BY_ID['plank']"), assist=w.eval("EX_BY_ID['assisted-pullup']");
    const holdSets=[{t:60,w:5},{t:55,w:8}], tied=[{t:60,w:5},{t:60,w:8}];
    const best=w.bestSetScore(holdSets,hold,p), bestTie=w.bestSetScore(tied,hold,p);
    check('holds rank seconds first and use added load only to break ties',
      best.set===holdSets[0] && best.score===60 && bestTie.set===tied[1]);
    const assisted=[{a:20,r:5},{a:30,r:10}], ab=w.bestSetScore(assisted,assist,p);
    check('assisted work ranks less recorded assistance first, then repetitions',ab.set===assisted[0] && ab.score===5);
    check('missing assistance is not treated as zero or compared to a recorded amount',
      w.bestSetScore([{a:null,r:12},{a:20,r:8}],assist,p)===null &&
      w.comparableScores([{sets:[{a:null,r:8}]},{sets:[{a:null,r:9}]}],assist,p)===null);
    check('assistance and hold load changes do not create fabricated percentage trends',
      w.comparableScores([{sets:[{a:20,r:8}]},{sets:[{a:15,r:8}]}],assist,p)===null &&
      w.comparableScores([{sets:[{t:60,w:5}]},{sets:[{t:60,w:8}]}],hold,p)===null &&
      JSON.stringify(w.comparableScores([{sets:[{a:20,r:8}]},{sets:[{a:20,r:9}]}],assist,p))==='[8,9]');
    w.convertExerciseWeights([{sets:holdSets},{sets:assisted}],'kg','lb');
    p.unit='lb';
    check('switching units cannot change the best hold or assisted set',
      w.bestSetScore(holdSets,hold,p).set===holdSets[0] && w.bestSetScore(assisted,assist,p).set===assisted[0]);
    p.unit='kg';
    s.sessions=[{id:'hold1',date:now-4*86400000,exercises:[{id:'plank',sets:[{t:60,w:5}]}]},
      {id:'hold2',date:now-2*86400000,exercises:[{id:'plank',sets:[{t:55,w:8}]}]}];
    const beforeUnit=w.recordKind(s,'plank',s.sessions[1].exercises[0].sets);
    w.convertStateUnits(s,'lb');
    check('changing kg to lb cannot invent a timed-hold personal record',
      beforeUnit==='none' && w.recordKind(s,'plank',s.sessions[1].exercises[0].sets)==='none' &&
      w.personalBest('plank').set.t===60);
    w.convertStateUnits(s,'kg');
    s.sessions=[{id:'before',date:now-4*86400000,exercises:[{id:'assisted-pullup',sets:[{a:20,r:8}]}]},
      {id:'after',date:now-2*86400000,exercises:[{id:'assisted-pullup',sets:[{a:15,r:5}]}]}];
    check('a real assistance reduction is a record even with fewer reps',
      w.recordKind(s,'assisted-pullup',s.sessions[1].exercises[0].sets)==='pr' &&
      w.personalBest('assisted-pullup').set.a===15);
    let series=w.sessionSeries(s,'assisted-pullup',0);
    check('the assistance chart highlights less help, not the largest assistance',
      series.length===2 && series.find(x=>x.best).v===15 && !series.find(x=>x.v===20).best);
    check('a change in assistance is not misreported as a comparable rep trend',
      w.recommend(s,'assisted-pullup',now).trend==='unknown' && w.exerciseTrend(s,'assisted-pullup',21,now)===null);
    s.sessions[1].exercises[0].sets[0].a=null;
    check('an unrecorded assistance amount cannot be presented as a personal record',
      w.recordKind(s,'assisted-pullup',s.sessions[1].exercises[0].sets)==='none' && w.personalBest('assisted-pullup')===null);
    s.sessions[0].exercises[0].sets[0].a=null;
    check('two unrecorded assistance amounts do not imply a comparable record',
      w.recordKind(s,'assisted-pullup',s.sessions[1].exercises[0].sets)==='none' && w.personalBest('assisted-pullup')===null);
    check('negative assistance and added load cannot be saved as valid sets',
      !w.isSetComplete({a:-1,r:10},assist) && !w.isSetComplete({t:60,w:-2},hold) &&
      w.missingFields({a:-1,r:10},assist).includes('invalidNonnegative'));
    s.sessions=[{id:'gap',date:now-30*86400000,exercises:[{id:'assisted-pullup',sets:[{a:20,r:8}]}]}];
    let recommendation=w.recommend(s,'assisted-pullup',now);
    check('after a long gap the assisted recommendation increases help rather than capping it at the rep target',
      recommendation.rule==='R6' && recommendation.assist>20,JSON.stringify(recommendation));
    s.sessions[0].date=now-86400000;s.sessions[0].exercises[0].sets=[{a:null,r:12}];
    recommendation=w.recommend(s,'assisted-pullup',now);
    check('a missing assistance amount stays unknown in both the recommendation and its explanation',
      recommendation.rule==='R4' && recommendation.assist===null && recommendation.reasons.some(r=>r.text===w.t('progress.assistUnknown')) &&
      w.recommendationText(recommendation,assist).includes(w.t('log.assistUnknown')));
    s.sessions[0].exercises[0].sets[0].a=0;
    recommendation=w.recommend(s,'assisted-pullup',now);
    check('zero assistance cannot be reduced or falsely labelled an increase',
      recommendation.rule==='R4' && recommendation.assist===0 && recommendation.reasons[0].text===w.t('progress.assistZero') &&
      !w.recommendationText(recommendation,assist).includes('−0'));
    s.sessions=[{id:'hold',date:now-86400000,exercises:[{id:'plank',plan:{sets:1},sets:[{t:60,w:5,rir:2}]}]}];
    recommendation=w.recommend(s,'plank',now);
    check('a timed-hold increase changes only duration and preserves recorded added load',
      recommendation.rule==='R3' && recommendation.targetTime===70 && recommendation.load===5 && /10 seconds/.test(recommendation.reasons[0].text));
    s.sessions[0].exercises[0].sets=[{t:30,w:5,rir:2}];
    recommendation=w.recommend(s,'plank',now);
    check('building a weighted hold keeps its recorded load instead of silently dropping it',
      recommendation.rule==='R4' && recommendation.targetTime===40 && recommendation.load===5);
    s.sessions[0].exercises[0].sets=[{t:19,w:5,rir:2}];
    recommendation=w.recommend(s,'plank',now);
    check('a rounded step back for a hold really decreases duration and keeps its load',
      recommendation.rule==='R5' && recommendation.targetTime===15 && recommendation.load===5);
    s.sessions=[{id:'short',date:now-86400000,exercises:[{id:'pushup',sets:[{r:3}]}]}];
    recommendation=w.recommend(s,'pushup',now);
    check('an easier bodyweight target cannot ask for more reps than were just achieved',
      recommendation.rule==='R5' && recommendation.targetReps===3);
    s.sessions[0].date=now-30*86400000;
    recommendation=w.recommend(s,'pushup',now);
    check('a long break cannot turn a low rep result into an increased rep target',
      recommendation.rule==='R6' && recommendation.targetReps===3);
    s.sessions=[{id:'short-distance',date:now-86400000,exercises:[{id:'farmer-carry',sets:[{d:3}]}]}];
    recommendation=w.recommend(s,'farmer-carry',now);
    check('rounding an easier short distance cannot increase it',
      recommendation.rule==='R5' && recommendation.targetDistance===3);
    s.sessions=[];
  }
  {
    const other=w.defaultState();
    other.sessions=[{id:'past',date:now-86400000,exercises:[
      {id:'bb-bench',sets:[{w:40,r:8,rir:2},{w:40,r:8,rir:2},{w:40,r:1,rir:0,warmup:true}]},
      {id:'pushup',sets:[{r:10},{r:10}]}]},
      {id:'future',date:now+86400000,exercises:[{id:'bb-bench',sets:[{w:100,r:10,rir:0}]}]}];
    other.feelings=[{date:now-3600000,fatigue:2},{date:now+3600000,illness:1}];
    const recovered=w.recoveryDays(other,'chest',now), volume=recovered.parts.find(x=>x.k==='volume');
    check('recovery uses the supplied state, ignores future workouts and counts all exercises in the last session',
      recovered.last===now-86400000 && Math.abs(volume.f-0.97)<1e-9,JSON.stringify({last:recovered.last,volume}));
    check('recovery effort excludes warm-ups, invalid values and future workouts',w.recentRir(other,21,now)===2);
    const advice=w.recommend(other,'bb-bench',now);
    check('progression uses the supplied history and cannot see a future workout',advice.prev.load===40 && advice.rule==='R4');
    const decision=w.decide(other,[],now);
    check('a future symptom report cannot hide a recent report or trigger a false stop',
      decision.reasons.some(x=>x.k==='fat') && !decision.reasons.some(x=>x.k==='illness') && decision.state!=='stop');
    other.feelings=[{date:now-40*3600000,fatigue:2}];
    const why=w.explainDecision(other,[],now);
    check('decision details identify a stale self-report as not recently available',
      why.missing.includes(w.t('why.missing.noRecentFeel')) && !why.dataUsed.includes(w.t('why.data.reportedFeel')));
    other.sessions=[{id:'mixed',date:now-3600000,exercises:[{id:'assisted-pullup',sets:[{a:null,r:12},{a:20,r:12}]}]}];
    const details=w.explainProgression(other,'assisted-pullup',now);
    check('incompatible assisted sets do not turn into a fabricated zero-weight top set',
      details.history.some(x=>x.text.includes(w.t('log.noComparable'))) && !details.history.some(x=>/0 kg/.test(x.text)) &&
      !details.alternatives.some(x=>x.label===w.t('why.alt.holdLoad')));
    check('all seven decision explanation tables align and preserve interpolation placeholders',w.eval(`
      DECISION_TEXT_KEYS.length === DECISION_TEXT.en.length && Object.keys(DECISION_TEXT).length === 7 &&
      Object.values(DECISION_TEXT).every(row => row.length === DECISION_TEXT_KEYS.length &&
        row.every((v,i) => typeof v === 'string' && v.trim() &&
          (DECISION_TEXT.en[i].match(/\\{[^}]+\\}/g)||[]).every(p => v.includes(p)))) &&
      Object.keys(MODE_RULE_TEXT).length === 7 && Object.values(MODE_RULE_TEXT).every(row =>
        row.length === MODE_RULE_KEYS.length && row.every(v=>typeof v==='string' && v.trim()))`));
    check('the changed progression and recovery rules record their new versions without claiming independent review',
      w.rule('prog.increase').version===2 && w.rule('recovery.estimate').version===2 &&
      w.changelogFor('prog.increase')[0].reviewer.includes('not independently reviewed'));
    const panel=w.whyPanel(details,'progression','assisted-pullup');
    check('change history is disclosed without a duplicate version prefix',
      panel.includes('<details') && panel.includes('v2:') && !panel.includes('vv2:'));
  }
  {
    const st=w.defaultState(), exercise='bb-bench';
    const plan={id:exercise,sets:3,reps:[4,7],rir:3};
    st.profile.unit='kg';st.plan={sessions:[{id:'A',name:'A',focus:['chest'],exercises:[plan]}]};
    st.sessions=[{id:'prior',date:now-86400000,exercises:[{id:exercise,plan:{sets:3,reps:[4,7],rir:3},sets:[{w:100,r:7,rir:3}]}]}];
    let r=w.recommend(st,exercise,now,plan);
    check('progression uses the actual planned rep range and effort rather than generic exercise defaults',
      r.lo===4 && r.hi===7 && r.rir===3,JSON.stringify(r));
    check('one completed set cannot earn an increase when three were planned',
      r.rule==='R4' && r.load===100 && r.reasons[0].text===w.t('progress.incompleteSets',{n:1,m:3}),JSON.stringify(r));
    st.sessions[0].exercises[0].sets=[{w:100,r:7,rir:3},{w:100,r:7,rir:3},{w:100,r:7,rir:3}];
    r=w.recommend(st,exercise,now,plan);
    const why=w.explainProgression(st,exercise,now,plan);
    check('a completed planned range and planned effort can earn the exercise-specific increase',
      r.rule==='R3' && r.lo===4 && r.hi===7 && r.rir===3 && r.load>100,JSON.stringify(r));
    check('the decision explanation reports the same planned range and effort it actually used',
      why.dataUsed.includes(w.t('why.data.repRange',{lo:4,hi:7})) &&
      why.dataUsed.includes(w.t('why.data.effortTarget',{rir:3})),JSON.stringify(why.dataUsed));
    const largerPlan=Object.assign({},plan,{sets:4});r=w.recommend(st,exercise,now,largerPlan);
    check('raising the current planned set count cannot immediately earn a load increase',
      r.rule==='R4' && r.load===100 && r.reasons[0].text===w.t('progress.incompleteSets',{n:3,m:4}),JSON.stringify(r));
    const livePlan={id:exercise,prescribed:3,sets:[{},{},{},{}],reps:[4,7],rir:3,plan:{sets:4,reps:[4,7],rir:3}};
    r=w.recommend(st,exercise,now,livePlan);
    check('live recommendations use the adjusted saved count instead of the original count',
      r.rule==='R4' && r.load===100 && r.reasons[0].text===w.t('progress.incompleteSets',{n:3,m:4}),JSON.stringify(r));
    st.sessions[0].exercises[0].sets[1].w=80;
    r=w.recommend(st,exercise,now,plan);
    check('mixed working loads do not earn an increase based on the heaviest set',
      r.rule==='R4' && r.load===80 && r.reasons[0].text===w.t('progress.mixedSets'),JSON.stringify(r));
    st.sessions[0].exercises[0].sets=[{w:100,r:7,rir:3},{w:100,r:7,rir:3},{w:100,r:7,rir:3}];
    delete st.sessions[0].exercises[0].plan;
    r=w.recommend(st,exercise,now,plan);
    check('a legacy log with no planned-set count cannot silently claim that all planned work was done',
      r.rule==='R4' && r.load===100 && r.reasons[0].text===w.t('progress.noSetPlan'),JSON.stringify(r));
    st.sessions[0].exercises[0].plan={sets:3};
    st.sessions[0].exercises[0].sets.forEach(x=>delete x.rir);
    r=w.recommend(st,exercise,now,plan);
    const missingEffort=w.explainProgression(st,exercise,now,plan);
    check('when RIR is omitted an earned increase uses recorded results and discloses the missing effort',
      r.rule==='R3' && missingEffort.missing.includes(w.t('why.missing.lastRir')),JSON.stringify(r));
    st.sessions=[{id:'warmup',date:now-86400000,exercises:[{id:exercise,plan:{sets:1},sets:[{w:100,r:7,rir:3,warmup:true}]}]}];
    check('warm-up-only work does not become a progression baseline',w.recommend(st,exercise,now,plan).rule==='R1');
    st.sessions[0].exercises[0].sets.push({w:100,r:7,rir:3});
    const warmWhy=w.explainProgression(st,exercise,now,plan);
    check('Why describes working sets without counting warm-ups as performed work',
      warmWhy.history[0].text===w.t('why.prog.lastSession',{date:w.dateLabel(st.sessions[0].date),sets:1,
        load:w.formatSet(st.sessions[0].exercises[0].sets[1],w.eval("EX_BY_ID['bb-bench']"),st.profile)}),JSON.stringify(warmWhy.history));
    st.sessions=[{id:'mixed-assist',date:now-86400000,exercises:[{id:'assisted-pullup',plan:{sets:2},
      sets:[{a:10,r:12,rir:1},{a:30,r:12,rir:1}]}]}];
    r=w.recommend(st,'assisted-pullup',now);
    check('mixed assistance holds the easier recorded amount instead of reducing the least assistance',
      r.rule==='R4' && r.assist===30 && r.reasons[0].text===w.t('progress.mixedSets'),JSON.stringify(r));
    st.sessions=[{id:'mixed-hold',date:now-86400000,exercises:[{id:'plank',plan:{sets:2},
      sets:[{w:5,t:60,rir:1},{w:10,t:60,rir:1}]}]}];
    r=w.recommend(st,'plank',now);
    check('a weighted hold with mixed loads holds duration and the lighter load',
      r.rule==='R4' && r.load===5 && r.targetTime===60 && r.reasons[0].text===w.t('progress.mixedSets'),JSON.stringify(r));
    st.sessions=[{id:'short-carry',date:now-86400000,exercises:[{id:'farmer-carry',plan:{sets:3},
      sets:[{d:60,rir:1}]}]}];
    r=w.recommend(st,'farmer-carry',now);
    check('an incomplete distance prescription cannot increase beyond the range',
      r.rule==='R4' && r.targetDistance===60 && r.reasons[0].text===w.t('progress.incompleteSets',{n:1,m:3}),JSON.stringify(r));
    const plank=w.eval("EX_BY_ID['plank']"), carry=w.eval("EX_BY_ID['farmer-carry']");
    check('another exercise’s repetition goal cannot change a timed or distance range',
      JSON.stringify(w.exTargetRange(plank,plan))===JSON.stringify(w.exTargetRange(plank)) &&
      JSON.stringify(w.exTargetRange(carry,plan))===JSON.stringify(w.exTargetRange(carry)));
    check('matching saved timed and distance prescriptions keep their units and bounds',
      JSON.stringify(w.exTargetRange(plank,{id:'plank',reps:[25,35]}))===JSON.stringify({lo:25,hi:35,unit:'time'}) &&
      JSON.stringify(w.exTargetRange(carry,{id:'farmer-carry',reps:[25,45]}))===JSON.stringify({lo:25,hi:45,unit:'distance'}));
    check('duration estimates use the saved target rather than a generic range',
      w.setSecondsEstimate({id:exercise,reps:[4,7]})===56 &&
      w.setSecondsEstimate({id:exercise,reps:[8,12]})===96 &&
      w.setSecondsEstimate({id:'plank',reps:[25,35]})===35 &&
      w.setSecondsEstimate({id:'farmer-carry',reps:[20,48]})===40);
    st.sessions=[{id:'prior',date:now-86400000,exercises:[{id:exercise,plan:{sets:3},sets:[{w:100,r:7,rir:3}]}]}];
    const oldPlan=s.plan,oldSessions=s.sessions;
    s.plan=st.plan;s.sessions=st.sessions;w.go('session');w.render();
    const text=d.querySelector('#screenBody').textContent;
    check('the visible plan displays its own rep and effort targets, not generic defaults',
      /4\s*[–-]\s*7/.test(text) && /RIR\s*3/i.test(text),text.slice(0,500));
    s.plan=oldPlan;s.sessions=oldSessions;
  }
  {
    const previousActive=w.eval('ACTIVE'), previousSub=w.eval('SESSION_SUB');
    w.eval(`ACTIVE={planId:'test',name:'Test',startedAt:Date.now(),loadUnit:'kg',restSec:90,
      exercises:[newActiveExercise({id:'bb-bench',sets:3,reps:[4,7],rir:3})]}; SESSION_SUB='live';`);
    const active=()=>w.eval('ACTIVE.exercises[0]');
    w.addSet(0);
    check('an added working set increases the saved live target',active().plan.sets===4 && active().sets.length===4);
    w.toggleWarmup(0,3);
    check('an added warm-up is not counted as a working-set target',active().sets[3].warmup && active().plan.sets===3);
    w.addSet(0);
    check('another working set counts while a warm-up stays excluded',active().plan.sets===4);
    w.skipSet(0);w.removeSet(0,0);
    check('removing a skipped working slot cannot erase its unfinished target',
      active().planTracking.removedSkipped===1 && active().plan.sets===4);
    w.addSet(0);
    check('adding another set after a skipped removal still leaves that skipped work incomplete',active().plan.sets===5);
    w.removeSet(0,active().sets.length-1);
    check('removing an unstarted extra reduces only the extra target, not the skipped or original work',active().plan.sets===4);
    w.eval(`ACTIVE.exercises[0]=newActiveExercise({id:'bb-bench',sets:3,reps:[4,7],rir:3});
      ACTIVE.exercises[0].plan=null; delete ACTIVE.exercises[0].planTracking;`);
    w.addSet(0);w.toggleWarmup(0,3);w.removeSet(0,3);w.confirmActionReview();
    check('adding, warming up and removing sets cannot invent a legacy draft prescription',active().plan===null && !active().planTracking);
    w.eval(`ACTIVE.exercises=[newActiveExercise({id:'bb-bench',sets:3,reps:[4,7],rir:3})]`);
    w.skipSet(0);w.applySub(0,'db-bench');
    const sub=w.eval('ACTIVE.exercises');
    check('substitution retains a skipped original slot and transfers the other targets exactly once',
      sub.length===2 && sub[0].id==='bb-bench' && sub[0].sets.length===1 && sub[0].sets[0].skipped && sub[0].plan.sets===1 &&
      sub[1].id==='db-bench' && sub[1].plan.sets===2,JSON.stringify(sub.map(e=>({id:e.id,plan:e.plan}))));
    w.unskipSet(0,0); w.skipSet(0); w.addSet(0); w.removeSet(0,0);
    check('retrying and removing a skipped retained slot cannot erase its target or affect the replacement',
      sub[0].planTracking.removedSkipped===1 && sub[0].plan.sets===2 && sub[1].plan.sets===2);
    w.eval(`ACTIVE.exercises=[newActiveExercise({id:'bb-bench',sets:3,reps:[4,7],rir:3})]`);
    w.setExNote(0,'Seat setting'); w.applySub(0,'db-bench');
    const noteOnly=w.eval('ACTIVE.exercises');
    check('a note-only original retains its note with zero targets when every slot transfers',
      noteOnly[0].note==='Seat setting' && noteOnly[0].sets.length===0 && noteOnly[0].plan.sets===0 &&
      noteOnly[1].plan.sets===3);
    const out=w.recordOutcome({exercises:[{id:'bb-bench',sets:[],plan:{sets:0}},
      {id:'db-bench',sets:[{w:25,r:10},{w:25,r:10},{w:25,r:10}],plan:{sets:3}}]});
    check('a preserved zero-target note does not invent missing work or invalidate a complete replacement',
      out.setsPlanned===3 && out.setsCredited===3 && out.complete===true && out.pct===100,JSON.stringify(out));
    w.addSet(0);
    check('adding work back to a zero-target note row creates one new target',
      noteOnly[0].sets.length===1 && noteOnly[0].plan.sets===1 && noteOnly[1].plan.sets===3);
    w.clearDraft();w.__priorActive=previousActive;
    w.eval('ACTIVE = window.__priorActive; delete window.__priorActive');
    w.eval(`SESSION_SUB = ${JSON.stringify(previousSub)}`);
  }
  {
    const oldSessions=s.sessions, oldPlan=s.plan;
    s.sessions=[
      {id:'duplicate',date:now-2000,exercises:[{id:'bb-bench',plan:{sets:3},sets:[{w:40,r:8},{skipped:true}]}]},
      {id:'duplicate',date:now-1000,exercises:[{id:'bb-bench',plan:{sets:2},sets:[{w:60,r:8}]}]},
      {id:'unrelated-empty',date:now-3000,exercises:[]}
    ];
    w.saveState();w.go('progress');
    const edit=d.querySelector('[data-act="openSessionEditor"][data-a1="duplicate"][data-a3="1"]');
    check('duplicate session IDs retain distinct indexed edit and print controls',
      !!edit && !!d.querySelector('[data-act="openPrintRecord"][data-a1="duplicate"][data-a2="1"]') &&
      w.findSession('duplicate')===null && w.deleteSession('duplicate')===false);
    edit.click();w.editField(0,'w','75');w.saveEditedSet(0);
    check('editing a duplicated ID changes only the selected historical row',
      s.sessions[0].exercises[0].sets[0].w===40 && s.sessions[1].exercises[0].sets[0].w===75);
    const firstPrint=w.printSheet(s,now,{sessionId:'duplicate',sessionIndex:0});
    const secondPrint=w.printSheet(s,now,{sessionId:'duplicate',sessionIndex:1});
    check('printing a duplicated ID uses the selected row rather than the first match',
      firstPrint!==secondPrint && firstPrint.includes('40') && secondPrint.includes('75'));
    w.deleteWholeSession();w.confirmHistoryDelete();
    check('deleting one duplicated ID preserves the other and unrelated empty imported records',
      s.sessions.length===2 && s.sessions[0].exercises[0].sets[0].w===40 && s.sessions[1].id==='unrelated-empty');
    w.openSessionEditor('duplicate',0,0);
    check('a skipped set is labelled and cannot be saved as if performed',
      d.querySelector('#sheetHost').textContent.includes(w.t('session.skipped')) &&
      !d.querySelector('[data-act="saveEditedSet"][data-a1="1"]'));
    w.deleteEditedSet(1);w.deleteEditedSet(0);
    check('deleting skipped and completed sets retains the historical target and other sessions',
      s.sessions.length===2 && s.sessions[0].exercises[0].plan.sets===3 &&
      s.sessions[0].exercises[0].sets.length===0 && w.recordOutcome(s.sessions[0]).pct===0);
    s.sessions=[{id:'one',date:now,exercises:[{id:'bb-bench',sets:[{w:40,r:8}]},
      {id:'bb-squat',sets:[{w:80,r:6}]}]},{id:'unrelated-empty',date:now,exercises:[]}];
    w.saveState();w.openSessionEditor('one',0,0);w.deleteEditedSet(0);
    check('deleting a last set closes the editor instead of moving it to the next exercise',
      s.sessions[0].exercises.length===1 && s.sessions[0].exercises[0].id==='bb-squat' &&
      !d.querySelector('#sheetHost [data-act="deleteWholeSession"]') && s.sessions[1].id==='unrelated-empty');
    w.openSessionEditor('one',0,0);s.sessions.unshift({id:'one',date:now,exercises:[{id:'bb-bench',sets:[{w:1,r:1}]}]});
    const before=JSON.stringify(s.sessions);w.deleteWholeSession();
    check('a stale editor cannot mutate another row after records are reordered',JSON.stringify(s.sessions)===before);
    w.closeSessionEditor();
    const out=w.recordOutcome({exercises:[{id:'bb-bench',plan:{sets:3},sets:[{w:10,r:8},{w:'',r:8}]}]});
    check('an incomplete imported set does not count as a performed set in a historical record',
      out.setsDone===1 && out.setsCredited===1 && out.setsPlanned===3);
    s.sessions=[{id:'reused',date:now-2*86400000,exercises:[{id:'bb-bench',sets:[{w:40,r:8}]}]},
      {id:'reused',date:now-86400000,exercises:[{id:'bb-bench',sets:[{w:50,r:8}]},{id:'bb-bench',sets:[{w:50,r:7}]}]},
      {id:'future',date:now+86400000,exercises:[{id:'bb-bench',sets:[{w:500,r:8}]}]},
      {id:'shell',date:now,exercises:[]}];
    w.saveState();
    check('records group duplicate exercise rows and ignore duplicate IDs and future results',
      w.countPRs(s,0)===1 && w.personalBest('bb-bench').set.w===50 && w.exerciseHistory('bb-bench').length===3);
    const evil='day" data-forged="yes';
    s.sessions=[];s.plan={restSec:120,sessions:[{id:evil,name:'Day',focus:['chest" data-forged="yes'],
      exercises:[{id:'bb-bench',sets:2,reps:[6,10],rir:2}]}]};
    w.saveState();w.go('session');
    check('imported day identifiers and focus strings are escaped in planner controls',
      !d.querySelector('#screenBody [data-forged]') && d.querySelector('.plan-days button').getAttribute('data-a1')===evil);
    s.sessions=oldSessions;s.plan=oldPlan;w.saveState();w.go('home');
  }
  function factor(){ return w.recoveryDays(s,'chest',now).parts.find(x=>x.k==='sleep'); }
  check('a fresh profile does not turn the slider default into sleep data',p.sleepBaselineEnabled===false && w.sleepInput(s,now).source==='none' && factor().f===1);
  Object.assign(p,{sleepBaselineEnabled:true,sleepBaselineSince:now-1000,sleepHours:5.5});
  let input=w.sleepInput(s,now), dec=w.decide(s,[],now), why=w.explainRecovery(s,'chest',now);
  check('an explicitly enabled short usual amount can lengthen the existing recovery window',
    input.source==='usual' && input.hours===5.5 && near(factor().f,1.2) && factor().labelKey==='rec.sleep.usual');
  check('the decision and recovery explanation identify the estimate and its uncertainty',
    dec.uncertainties.includes(w.t('sleep.usualWarning',{h:5.5})) &&
    !dec.reasons.some(r=>r.k==='sleep') && why.missing.includes(w.t('sleep.usualWarning',{h:5.5})) &&
    why.dataUsed.some(x=>x.includes(w.t('rec.sleep.usual'))));
  p.sleepHours=10;
  check('a long usual amount cannot shorten recovery',factor().f===1);
  s.sleep=[{start:w.toLocalInput(now-11*3600000),end:w.toLocalInput(now-3600000),quality:3,qualityChosen:true}];
  check('a recent completed log takes precedence over usual hours',
    w.sleepInput(s,now).source==='logged' && near(factor().f,.96) && factor().labelKey==='rec.sleep');
  const logged=w.decide(s,[],now);
  check('logged sleep is described as a log, not the fallback',logged.reasons.some(r=>r.k==='sleep') &&
    !logged.uncertainties.some(x=>x.includes(w.t('sleep.usualShort'))));
  s.sleep=[{start:w.toLocalInput(now-9*86400000),end:w.toLocalInput(now-8*86400000)},
    {start:w.toLocalInput(now-3600000),end:w.toLocalInput(now+3600000)},
    {start:'2026-02-31T01:00',end:'2026-03-01T08:00'}];
  p.sleepHours=5.5;
  check('stale, future and invalid logs cannot override a valid fallback',w.sleepInput(s,now).source==='usual');
  check('the setting is not projected back before its effective timestamp',w.sleepInput(s,p.sleepBaselineSince-1).source==='none');
  for(const [name,patch] of [
    ['not explicitly enabled',{sleepBaselineEnabled:'true'}],['invalid hours',{sleepHours:12}],
    ['missing timestamp',{sleepBaselineSince:null}],['future timestamp',{sleepBaselineSince:now+10000}]
  ]){
    const profile=Object.assign({},p,patch);
    check(name+' cannot activate the usual-hours fallback',w.sleepInput({profile,sleep:[]},now).source==='none');
  }
  const legacy=w.migrate({version:2,profile:{sleepHours:6,sleepVariability:4},sessions:[]});
  check('legacy sleep values survive migration without becoming an opt-in',
    legacy.profile.sleepHours===6 && legacy.profile.sleepVariability===4 && legacy.profile.sleepBaselineEnabled===false);
  const malformed=w.migrate({version:3,profile:{sleepHours:4,sleepBaselineEnabled:true,sleepBaselineSince:now+86400000},sessions:[]});
  check('migration disables a malformed future opt-in without destroying its hours',
    malformed.profile.sleepBaselineEnabled===false && malformed.profile.sleepHours===4);
  s.sleep=[{start:w.toLocalInput(now-20*3600000),end:w.toLocalInput(now-13*3600000),quality:4,qualityChosen:true},
    {start:w.toLocalInput(now-9*3600000),end:w.toLocalInput(now-3600000)},
    {start:w.toLocalInput(now-30*3600000),end:w.toLocalInput(now-24*3600000),quality:99}];
  let stats=w.sleepStats(s.sleep,now,7);
  check('latest valid optional quality remains visible after an unrated log; invalid ratings are excluded',
    stats.lastRated?.raw.quality===4 && stats.qualityAvg===4);
  w.openAnalysis();
  check('the analysis shows the intentional quality rating with its non-estimate purpose',
    d.querySelector('#sheetHost').textContent.includes(w.t('sleep.qualitySaved')) &&
    d.querySelector('#sheetHost').textContent.includes(w.t('sleep.qualityUse')));
  w.closeSheet(); s.sleep=[]; p.sleepBaselineEnabled=false; p.sleepHours=7; s.shifts=[];
  w.saveState(); w.go('profile');
  let details=d.querySelector('[data-remember="profile-body"]');
  if(details) details.open=true;
  let slider=d.getElementById('pf_slp'), wake=d.getElementById('pf_wake');
  const plan=JSON.stringify(s.plan);
  check('settings show a disabled slider until the person opts in',!!slider && slider.disabled);
  d.querySelector('[data-act="toggleSleepBaseline"]').click();
  slider=d.getElementById('pf_slp'); slider.value='5.5'; slider.dispatchEvent(new w.Event('input',{bubbles:true}));
  check('real opt-in and slider events update the value, timestamp and recovery input',
    p.sleepBaselineEnabled===true && p.sleepHours===5.5 && p.sleepBaselineSince<=Date.now() &&
    w.sleepInput(s,Date.now()).source==='usual' && d.querySelector('#pf_slp_value .num').textContent==='5.5');
  const saved=JSON.parse(w.localStorage.getItem('ancestor.state.v1'));
  const restored=w.migrate(JSON.parse(JSON.stringify(saved)));
  check('the opt-in and its effective timestamp survive persistence and backup-style migration',
    restored.profile.sleepBaselineEnabled===true && restored.profile.sleepHours===5.5 &&
    restored.profile.sleepBaselineSince===p.sleepBaselineSince && w.sleepInput(restored,Date.now()).source==='usual');
  wake=d.getElementById('pf_wake'); wake.value='07:35'; wake.dispatchEvent(new w.Event('input',{bubbles:true}));
  w.render();
  check('real wake control preserves minutes across rerenders without rebuilding the active plan',
    near(p.usualWake,7+35/60) && d.getElementById('pf_wake').value==='07:35' && JSON.stringify(s.plan)===plan);
  d.querySelector('[data-act="toggleSleepBaseline"]').click();
  check('disabling the fallback stops using it and leaves the active plan untouched',
    p.sleepBaselineEnabled===false && w.sleepInput(s,Date.now()).source==='none' && JSON.stringify(s.plan)===plan);
  w.openSheet('sleep');
  const set=(id,val)=>{d.getElementById(id).value=val;};
  check('sleep entry starts empty with no preselected rating',!d.getElementById('sl_s').value && !d.getElementById('sl_e').value &&
    [...d.querySelectorAll('#sl_q button')].every(x=>x.getAttribute('aria-pressed')==='false'));
  d.querySelector('#sheetHost [data-act="saveSleep"]').click();
  check('empty sleep dates are not recorded',s.sleep.length===0);
  set('sl_s',w.toLocalInput(now-8*3600000)); set('sl_e',w.toLocalInput(now-3600000));
  d.querySelector('#sheetHost [data-act="saveSleep"]').click();
  check('a valid sleep log can be saved without a quality answer',s.sleep.length===1 && !('quality' in s.sleep[0]));
  w.openSheet('sleep'); set('sl_s',w.toLocalInput(now-8*3600000)); set('sl_e',w.toLocalInput(now-3600000));
  d.querySelector('#sl_q [data-a1="4"]').click(); d.querySelector('#sl_q [data-a1="4"]').click();
  d.querySelector('#sheetHost [data-act="saveSleep"]').click();
  check('choosing a quality twice clears it rather than fabricating a rating',s.sleep.length===2 && !('quality' in s.sleep[1]));
  w.openSheet('sleep'); set('sl_s',w.toLocalInput(now-8*3600000)); set('sl_e',w.toLocalInput(now+86400000));
  d.querySelector('#sheetHost [data-act="saveSleep"]').click();
  check('a future sleep end is rejected',s.sleep.length===2); w.closeSheet();
  w.go('onb'); w.onbGo(6); w.setP('shiftType','night');
  check('shift onboarding has no fabricated current-day event',!d.getElementById('sh_s').value && !d.getElementById('sh_e').value && s.shifts.length===0);
  set('sh_s','2026-10-21T19:00'); set('sh_e','2026-10-21T07:00');
  w.addShiftFromOnb(); check('an explicitly backwards dated shift is rejected',s.shifts.length===0);
  set('sh_e','2026-10-22T07:00'); w.addShiftFromOnb();
  check('a real dated overnight shift is saved in chronological order',s.shifts.length===1 && near(w.shiftHours(s.shifts[0]),12));
  check('all seven unit safety tables have aligned, meaningful copy',
    w.eval('Object.keys(UNIT_TEXT).length===7 && Object.values(UNIT_TEXT).every(a=>a.length===UNIT_KEYS.length && a.every(x=>typeof x==="string" && x.trim()))'));
  dom.window.close();
  for(const tz of ['UTC','Europe/Paris','America/New_York']){
    const child=spawnSync(process.execPath,[__filename,'--timezone'],{env:{...process.env,TZ:tz},encoding:'utf8'});
    process.stdout.write(child.stdout); process.stderr.write(child.stderr);
    check(tz+' timezone regression child passed',child.status===0,child.stderr);
  }
  finish();
}
