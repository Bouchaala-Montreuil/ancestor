/* ============================================================================
   ANCESTOR — shared, local training intelligence

   This is an explicit rules-and-observations model, not a trained AI and not a
   measure of recovery or hypertrophy. One snapshot supplies the views below.
   It never fills missing records with zeros or uses future logs as history.
   ========================================================================== */

const INTEL_DAY = 86400000;
const INTEL_LOCAL_HOURS = 48;
const INTEL_NUTRIENT_LIMITS = Object.freeze({protein:2000, carbs:5000, fat:2000, energy:50000, water:50});

/* Day strings, not a timestamp interpreted in a different time zone, are the
   provenance of daily nutrition records. Invalid or empty imported entries do
   not count as days with data. */
function intelligenceNutritionDay(record, now){
  if(!record || typeof record.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(record.day)) return null;
  const noon = fromLocalInput(record.day + 'T12:00'), at = Number.isFinite(now) ? now : Date.now();
  if(!Number.isFinite(noon) || dateKey(noon) !== record.day || record.day > dateKey(at)) return null;
  const valid = Object.keys(INTEL_NUTRIENT_LIMITS).some(k => typeof record[k] === 'number' &&
    Number.isFinite(record[k]) && record[k] >= 0 && record[k] <= INTEL_NUTRIENT_LIMITS[k]);
  return valid ? record.day : null;
}

function intelligenceData(state){
  const i = state && state.intelligence && typeof state.intelligence === 'object' ? state.intelligence : {};
  const arr = k => Array.isArray(i[k]) ? i[k] : [];
  return { context:i.context && typeof i.context === 'object' ? i.context : {},
    soreness:arr('soreness'), nutrition:arr('nutrition'), measurements:arr('measurements'),
    experiments:arr('experiments'), forecasts:arr('forecasts'), responses:arr('responses'),
    lighterWeeks:arr('lighterWeeks'), scheduleReviews:arr('scheduleReviews'),
    volumeQuestions:arr('volumeQuestions'), responseProfileEnabled:i.responseProfileEnabled === true };
}
function intelligenceDate(value){ return typeof value === 'number' && Number.isFinite(value) && value > 0; }
/* A few imported session timestamps are digit strings. Resolve them without
   coercing objects, booleans, empty values or arbitrary date strings. */
function intelligenceSessionTime(value){
  if(intelligenceDate(value)) return value;
  if(typeof value==='string' && /^\d+$/.test(value) && intelligenceDate(Number(value))) return Number(value);
  return null;
}
/* Before v53 the feeling form preselected zero. A legacy nonzero value had
   to be selected in the app; a legacy zero may have been untouched. Keep
   that record, but do not present the ambiguous zero as a self-report. */
function intelligenceReportedFatigue(row){
  return !!(row && Number.isInteger(row.fatigue) && row.fatigue>=0 && row.fatigue<=3 &&
    row.fatigueChosen!==false && (row.fatigue>0 || row.fatigueChosen===true));
}
function intelligenceRecentContext(state, now){
  const raw = intelligenceData(state).context, at = Number.isFinite(now) ? now : Date.now();
  const c = intelligenceDate(raw.updatedAt) && raw.updatedAt <= at ? raw : {};
  const ageValid = Number.isInteger(c.age) && c.age >= 1 && c.age <= 120 &&
    intelligenceDate(c.ageAt) && c.ageAt <= at;
  const stressValid = ['low','moderate','high'].includes(c.stress) &&
    intelligenceDate(c.stressAt) && c.stressAt <= at && at - c.stressAt <= 3*INTEL_DAY;
  return {
    age:ageValid ? c.age : null, ageStale:ageValid && at - c.ageAt > 365*INTEL_DAY,
    sex:['female','male','intersex','other'].includes(c.sex) ? c.sex : null,
    medical:c.medical === 'yes' || c.medical === 'no' ? c.medical : null,
    family:c.family === 'yes' || c.family === 'no' ? c.family : null,
    stress:stressValid ? c.stress : null
  };
}
function latestLocalSoreness(state, muscle, now){
  const at = Number.isFinite(now) ? now : Date.now();
  return intelligenceData(state).soreness.filter(x => x && x.muscle === muscle &&
    Number.isInteger(x.level) && x.level >= 0 && x.level <= 3 && intelligenceDate(x.date) &&
    x.date <= at && at - x.date <= INTEL_LOCAL_HOURS*3600000)
    .sort((a,b)=>b.date-a.date)[0] || null;
}

/* A direct/secondary classification follows the largest recorded exercise-map
   contribution. The weights are descriptive metadata, not measured stimulus;
   a single working set can appear under more than one muscle. */
function trainingModel(state, now){
  const s = state || {}, at = Number.isFinite(now) ? now : Date.now();
  const profile = s.profile || {}, groups = Object.create(null), byExercise = Object.create(null), unknown = [];
  MUSCLES.forEach(m => { groups[m] = {direct7:0, secondary7:0, direct28:0, secondary28:0,
    last:null, days7:[], days28:[]}; });
  const sessions = (Array.isArray(s.sessions) ? s.sessions : [])
    .filter(x => x && (intelligenceDate(x.date) || (typeof x.date === 'string' && /^\d+$/.test(x.date) && intelligenceDate(Number(x.date)))) && Number(x.date) <= at)
    .map(x => typeof x.date === 'number' ? x : Object.assign({},x,{date:Number(x.date)}))
    .sort((a,b)=>a.date-b.date);
  const weeks = [0,0,0,0];
  sessions.forEach((session,index) => {
    const age = at-session.date, week = Math.floor(age/(7*INTEL_DAY));
    /* A dated shell, skipped-only row or incomplete import is not evidence
       that training occurred. Warm-ups count as recorded work here, but not as
       working-set exposure below. Unknown movements cannot be validated. */
    const recorded = intelligenceRecordedSession(session);
    if(recorded && week >= 0 && week < 4) weeks[week]++;
    const day = bioDayKey(session.date, profile.usualWake), touched = {};
    (Array.isArray(session.exercises) ? session.exercises : []).forEach(row => {
      const ex = row && typeof row.id==='string' && Object.prototype.hasOwnProperty.call(EX_BY_ID,row.id) ? EX_BY_ID[row.id] : null;
      if(!ex){ if(row && unknown.indexOf(row.id) < 0) unknown.push(row.id); return; }
      const sets = workingSets(Array.isArray(row.sets) ? row.sets : []).filter(set => isSetComplete(set,ex));
      if(!sets.length) return;
      const key = String(row.id), list = byExercise[key] || (byExercise[key] = []);
      /* Multiple rows of the same exercise in one workout are one exposure. */
      let existing = list.find(h => h.sessionIndex === index);
      if(existing) existing.sets.push(...sets);
      else {
        const n = row.plan && row.plan.sets;
        existing = {date:session.date, sessionId:session.id || null, sessionIndex:index,
          sets:sets.slice(), plannedSets:Number.isInteger(n) && n > 0 ? n : null,
          unitOK:sessionLoadMatches(session,profile.unit,true),unitAssumed:session.loadUnit==null};
        list.push(existing);
      }
      const weights = (ex.m || []).map(x => +x[1]).filter(Number.isFinite);
      const primary = weights.length ? Math.max.apply(null, weights) : null;
      (ex.m || []).forEach(pair => {
        const g = groups[pair[0]]; if(!g || !Number.isFinite(+pair[1]) || primary === null) return;
        const direct = +pair[1] === primary;
        if(age <= 7*INTEL_DAY){ g[direct ? 'direct7':'secondary7'] += sets.length; touched[pair[0]] = true; }
        if(age <= 28*INTEL_DAY){
          g[direct ? 'direct28':'secondary28'] += sets.length;
          if(g.days28.indexOf(day) < 0) g.days28.push(day);
        }
        if(g.last === null || session.date > g.last) g.last = session.date;
      });
    });
    Object.keys(touched).forEach(m => { if(groups[m].days7.indexOf(day) < 0) groups[m].days7.push(day); });
  });
  const sleep = sleepInput(s,at), recentFeeling = latestFeeling(s,at);
  /* Match the readiness engine's 36-hour general-feeling window. */
  const feelings = recentFeeling && at-recentFeeling.date < 36*3600000 ? recentFeeling : null;
  const trends = Object.create(null);
  Object.keys(byExercise).forEach(id => {
    const rows = byExercise[id], ex = EX_BY_ID[id], values = intelligenceComparable(rows,ex,profile);
    if(!values || values.length < 3){ trends[id] = {n:rows.length, comparable:false}; return; }
    const n = values.length, last3 = values.slice(-3);
    const last4 = values.slice(-4), mean = last4.reduce((a,b)=>a+b,0)/last4.length;
    trends[id] = {n:n, comparable:true, values:values,
      declining:last3[2] < last3[1] && last3[1] < last3[0],
      plateau:n >= 4 && mean > 0 && (Math.max.apply(null,last4)-Math.min.apply(null,last4))/mean <= 0.02,
      direction:values[n-1] > values[0] ? 'up' : values[n-1] < values[0] ? 'down' : 'flat'};
  });
  const data = intelligenceData(s);
  const firstNutritionDay = dateKey(addDays(startOfDay(at),-13));
  const nutrition14 = new Set(data.nutrition.map(r=>intelligenceNutritionDay(r,at))
    .filter(day=>day && day >= firstNutritionDay));
  return {at:at, sessions:sessions, profile:profile, context:intelligenceRecentContext(s,at),
    muscles:groups, exercises:byExercise, trends:trends, unknownExercises:unknown,
    sessionsByTrailingWeek:weeks, nutritionDays14:nutrition14.size, sleep:sleep, feeling:feelings, data:data};
}

/* Only compare a single exercise and a compatible metric. Current bodyweight
   is not a historic bodyweight ledger: bodyweight-loaded exercises therefore
   do not get a manufactured e1RM trend. Carries with unrecorded or changed
   load are also not compared. */
function intelligenceComparable(rows, ex, profile){
  if(!ex || !Array.isArray(rows) || !rows.length) return null;
  const spec = exLogSpec(ex);
  if(spec.loadRole === 'added') return null;
  const values = comparableScores(rows,ex,profile || {});
  if(!values || values.some(v => !Number.isFinite(v) || v <= 0)) return null;
  if(spec.axis === 'distance' && spec.hasLoad){
    const best = rows.map(r => bestSetScore(workingSets(r.sets),ex,profile || {}));
    const load = best[0] && best[0].metrics.load;
    if(load === null || load === undefined || best.some(b => !b || b.metrics.load !== load)) return null;
  }
  return values;
}

/* An exploratory, retrospective comparison, never a prescription. Weeks
   run Monday–Sunday in local time; the next full week must have elapsed
   before its first recorded result for the same loaded exercise is used. */
const INTEL_FREQUENCY_WEEKS = 26;
const INTEL_FREQUENCY_MIN_PAIRS = 3;
function intelligencePrimaryMuscle(ex){
  if(!ex || !Array.isArray(ex.m) || !ex.m.length) return null;
  const top=Math.max(...ex.m.map(pair=>Number(pair[1])).filter(Number.isFinite));
  const first=ex.m.find(pair=>Number(pair[1])===top && MUSCLES.includes(pair[0]));
  return first ? first[0] : null;
}
function intelligenceHasPrimaryMuscle(ex,muscle){
  if(!ex || !Array.isArray(ex.m) || !MUSCLES.includes(muscle)) return false;
  const top=Math.max(...ex.m.map(pair=>Number(pair[1])).filter(Number.isFinite));
  return ex.m.some(pair=>pair[0]===muscle && Number(pair[1])===top);
}

function intelligenceMedian(values){
  if(!Array.isArray(values) || !values.length || values.some(v=>!Number.isFinite(v))) return null;
  const v=values.slice().sort((a,b)=>a-b), n=v.length;
  return n%2 ? v[(n-1)/2] : v[n/2-1]/2+v[n/2]/2;
}
/* Keep undated rows for ambiguity checks, but a known future completion must
   not alter an earlier as-of result, even if it reuses a session ID. */
function intelligenceVolumeAsOf(state,at){
  const rows=Array.isArray(state && state.sessions) ? state.sessions : [];
  return Object.assign({},state || {},{sessions:rows.filter(row=>{
    const date=intelligenceSessionTime(row && row.date);
    return !date || date<=at;
  })});
}
/* Older records may have no start time. When a start is present it must be
   valid and not contradict the completion time or requested lower bound. */
function intelligenceSessionChronology(session, earliest){
  if(!session || !intelligenceDate(session.date)) return false;
  const raw=session.startedAt;
  if(raw===null || raw===undefined) return true;
  if(!(typeof raw==='number' || (typeof raw==='string' && /^\d+$/.test(raw)))) return false;
  const began=Number(raw);
  return intelligenceDate(began) && began<=session.date && (earliest===undefined || began>=earliest);
}

/* Side observations are descriptive, within the same set and same exercise.
   Earlier versions could save prefilled or hidden side fields. Unverified or
   newly prefilled pairs remain separate from the explicitly entered counts.
   Even two input events do not prove that the sides were independently measured. */
function intelligenceSideStudy(state, now, model){
  const at=Number.isFinite(now) ? now : Date.now(), m=model || trainingModel(state,at);
  const start=addDays(startOfDay(at),-89), groups=[];
  Object.keys(m.exercises).forEach(id=>{
    const ex=EX_BY_ID[id]; if(!isUnilateral(ex)) return;
    const rows=m.exercises[id].filter(row=>row.date>=start && row.date<=at && row.sets.some(set=>set.committed!==false));
    if(!rows.length) return;
    const timestamps=new Map();
    rows.forEach(row=>timestamps.set(row.date,(timestamps.get(row.date)||0)+1));
    const group={id:id, kind:exLogSpec(ex).hasReps ? 'reps' : 'time', pairs:[], unverified:[],
      missing:0, ambiguous:0, leftHigher:0, rightHigher:0, equal:0};
    rows.forEach(row=>{
      const session=m.sessions[row.sessionIndex];
      const ordered=intelligenceSessionChronology(session) && timestamps.get(row.date)===1;
      row.sets.filter(set=>set.committed!==false).forEach(set=>{
        const hasSide=['rL','rR','tL','tR'].some(k=>Object.prototype.hasOwnProperty.call(set,k)) || set.sideCapture != null;
        if(!hasSide){ group.missing++; return; }
        const pair=explicitSidePair(set,ex);
        if(!ordered || !pair || set.sideCapture==='edited-summary'){ group.ambiguous++; return; }
        const observation={date:row.date, left:pair.left, right:pair.right};
        if(set.sideCapture!=='split-entered-v52'){ group.unverified.push(observation); return; }
        group.pairs.push(observation);
        if(pair.left>pair.right) group.leftHigher++;
        else if(pair.right>pair.left) group.rightHigher++;
        else group.equal++;
      });
    });
    groups.push(group);
  });
  return {start:start, end:at, days:90, groups:groups};
}

/* Sorted interval matching yields the maximum number of non-reused pairs with
   set totals at most one apart. It never looks at the performance values. */
function intelligenceFrequencyPairs(left,right){
  const order=(a,b)=>a.sets-b.sets || a.start-b.start;
  const a=left.slice().sort(order), b=right.slice().sort(order), pairs=[];
  let i=0,j=0;
  while(i<a.length && j<b.length){
    if(b[j].sets < a[i].sets-1) j++;
    else if(b[j].sets > a[i].sets+1) i++;
    else { pairs.push({low:a[i],high:b[j]}); i++; j++; }
  }
  return pairs;
}

function intelligenceFrequencyStudy(state, exId, now, model){
  const at=Number.isFinite(now) ? now : Date.now(), s=state || {}, ex=EX_BY_ID[exId];
  if(!ex || !intelligencePrimaryMuscle(ex)) return null;
  const spec=exLogSpec(ex), muscle=intelligencePrimaryMuscle(ex);
  if(spec.axis!=='load' || spec.loadRole!=='external') return null;
  const m=model || trainingModel(s,at), unit=(s.profile || {}).unit, today=startOfDay(at);
  const monday=addDays(today,-((new Date(today).getDay()+6)%7));
  const related=Object.keys(m.exercises).filter(id=>intelligenceHasPrimaryMuscle(EX_BY_ID[id],muscle));
  const followRows=m.exercises[exId] || [], observations=[];
  let unknownWeeks=0, missingFollowup=0, ambiguousFollowup=0;
  for(let offset=1;offset<=INTEL_FREQUENCY_WEEKS;offset++){
    const end=addDays(monday,-7*offset), start=addDays(end,-7), followEnd=addDays(end,7);
    let sets=0; const days=new Set(), sources=new Map();
    related.forEach(id=>(m.exercises[id]||[]).forEach(row=>{
      if(row.date>=start && row.date<end){
        sets+=row.sets.length;days.add(dateKey(row.date));
        if(!sources.has(row.date)) sources.set(row.date,new Set());
        sources.get(row.date).add(row.sessionIndex);
      }
    }));
    if(!sets || !days.size) continue;
    /* Unrecognised/incomplete work, or separate primary-work sessions with
       identical timestamps, make the workload total uncertain. */
    const uncertainWork=m.sessions.some(sess=>sess.date>=start && sess.date<end &&
      (Array.isArray(sess.exercises) ? sess.exercises : []).some(row=>{
        if(!row) return false;
        const movement=typeof row.id==='string' && Object.prototype.hasOwnProperty.call(EX_BY_ID,row.id) ? EX_BY_ID[row.id] : null;
        if(movement && !intelligenceHasPrimaryMuscle(movement,muscle)) return false;
        if(!Array.isArray(row.sets)) return true;
        /* Excluding an uncommitted or malformed row must not silently turn an
           unknown workload into a smaller, apparently valid weekly total. */
        if(movement && intelligenceResponseSets(row,movement)===null) return true;
        const work=workingSets(row.sets);
        if(work.length && !intelligenceSessionChronology(sess)) return true;
        return movement ? work.some(set=>!isSetComplete(set,movement)) :
          row.sets.some(set=>!set || typeof set!=='object' || Array.isArray(set) ||
            ['skipped','warmup','committed'].some(k=>set[k]!=null && typeof set[k]!=='boolean') || (!set.skipped && !set.warmup));
      }));
    if(uncertainWork || Array.from(sources.values()).some(indices=>indices.size>1)){unknownWeeks++;continue;}
    const next=followRows.filter(row=>row.date>=end && row.date<followEnd);
    if(!next.length){missingFollowup++;continue;}
    const first=next[0], source=m.sessions[first.sessionIndex];
    const incompleteFirst=m.sessions.some(sess=>sess.date>=end && sess.date<=first.date &&
      (Array.isArray(sess.exercises) ? sess.exercises : []).some(row=>row && row.id===exId &&
        intelligenceResponseSets(row,ex)===null));
    if(incompleteFirst || next.filter(row=>row.date===first.date).length!==1 ||
       !intelligenceSessionChronology(source,end) || !['kg','lb'].includes(unit) ||
       !sessionLoadMatches(source,unit,false)){ambiguousFollowup++;continue;}
    const score=intelligenceComparable([first],ex,m.profile), best=score && bestSetScore(first.sets,ex,m.profile);
    if(!best || !score || !Number.isFinite(score[0]) || score[0]<=0){ambiguousFollowup++;continue;}
    observations.push({start:start,end:end,days:days.size,sets:sets,
      outcome:{date:first.date,set:best.set,score:score[0]}});
  }
  const counts=Array.from({length:7},(_,i)=>({days:i+1,n:observations.filter(x=>x.days===i+1).length}))
    .filter(x=>x.n>0);
  let chosen=null;
  for(let a=1;a<=6;a++) for(let b=a+1;b<=7;b++){
    const pairs=intelligenceFrequencyPairs(observations.filter(x=>x.days===a),observations.filter(x=>x.days===b));
    if(pairs.length && (!chosen || pairs.length>chosen.pairs.length)) chosen={lowDays:a,highDays:b,pairs:pairs};
  }
  if(chosen){
    chosen.pairs.sort((x,y)=>Math.max(x.low.start,x.high.start)-Math.max(y.low.start,y.high.start));
    chosen.enough=chosen.pairs.length>=INTEL_FREQUENCY_MIN_PAIRS;
    chosen.lowMedian=chosen.enough ? intelligenceMedian(chosen.pairs.map(p=>p.low.outcome.score)) : null;
    chosen.highMedian=chosen.enough ? intelligenceMedian(chosen.pairs.map(p=>p.high.outcome.score)) : null;
  }
  return {at:at,exerciseId:exId,muscle:muscle,unit:unit,observations:observations,counts:counts,
    matched:chosen,unknownWeeks:unknownWeeks,missingFollowup:missingFollowup,ambiguousFollowup:ambiguousFollowup,
    weeksConsidered:INTEL_FREQUENCY_WEEKS,minPairs:INTEL_FREQUENCY_MIN_PAIRS};
}

/* More conservative source checks for the optional shape exploration. A
   malformed, uncommitted or unknown relevant entry cannot become a lower
   weekly total, and baseline/follow-up sessions must be uniquely identifiable. */
function intelligenceVolumeShapeSource(state,id,muscle,unit,week){
  const sessions=state && state.sessions, ex=intelligenceResponseExercise(id);
  if(!Array.isArray(sessions) || !ex || !MUSCLES.includes(muscle) || !['kg','lb'].includes(unit) ||
     !week || !week.baseline || !week.outcome) return false;
  const movement=row=>row && typeof row.id==='string' && Object.prototype.hasOwnProperty.call(EX_BY_ID,row.id) ? EX_BY_ID[row.id] : null;
  const comparableDate=sess=>{
    if(!sess) return null;
    if(intelligenceDate(sess.date)) return sess.date;
    if(typeof sess.date==='string' && /^\d+$/.test(sess.date) && intelligenceDate(Number(sess.date))) return Number(sess.date);
    return null;
  };
  const possible=row=>!row || typeof row!=='object' || Array.isArray(row) || typeof row.id!=='string' ||
    !Array.isArray(row.sets) || row.sets.some(st=>!st || typeof st!=='object' || Array.isArray(st) ||
      ['skipped','warmup','committed'].some(k=>st[k]!=null && typeof st[k]!=='boolean') || (!st.skipped && !st.warmup));
  /* Undated relevant or unknown work could belong to any window. */
  if(sessions.some(sess=>sess && !intelligenceDate(sess.date) &&
    (!Array.isArray(sess.exercises) || sess.exercises.some(row=>{
      const known=movement(row);
      return (!known || row.id===id || intelligenceHasPrimaryMuscle(known,muscle)) && possible(row);
    })))) return false;
  const source=date=>{
    const matching=sessions.filter(x=>comparableDate(x)===date);
    if(matching.length!==1) return null;
    const sess=matching[0], sid=intelligenceResponseId(sess);
    if(!intelligenceDate(sess.date) || !intelligenceResponseUnique(sessions,sid) || !intelligenceDate(sess.startedAt) ||
       sess.startedAt>=sess.date || !sessionLoadMatches(sess,unit,false) || !Array.isArray(sess.exercises)) return null;
    const rows=sess.exercises.filter(r=>r && r.id===id);
    if(rows.length!==1) return null;
    const sets=intelligenceResponseSets(rows[0],ex);
    if(!sets || !sets.length || !intelligenceResponseSharedSets(sets,ex)) return null;
    const scores=intelligenceComparable([{sets:sets}],ex,state.profile || {});
    const best=bestSetScore(sets,ex,state.profile || {});
    return scores && scores.length===1 && best && best.score===scores[0] ?
      {session:sess,score:scores[0],set:best.set} : null;
  };
  const before=source(week.baseline.date), after=source(week.outcome.date);
  /* The displayed sets must be the same source objects the model scored, not
     a different set with an equal estimated score or a fabricated label. */
  if(!before || !after || before.set!==week.baseline.set || after.set!==week.outcome.set ||
     before.session.startedAt<addDays(week.start,-7) || after.session.startedAt<week.end ||
     before.score!==week.baseline.score || after.score!==week.outcome.score ||
     (after.score/before.score-1)*100!==week.change) return false;
  let count=0;const days=new Set(), events=[];
  for(const sess of sessions){
    if(!sess || !intelligenceDate(sess.date) || sess.date<week.start || sess.date>=week.end) continue;
    if(!Array.isArray(sess.exercises)) return false;
    let working=0;const seen=new Set();
    for(const row of sess.exercises){
      const known=movement(row);
      if(!known){ if(possible(row)) return false; continue; }
      if(!intelligenceHasPrimaryMuscle(known,muscle)) continue;
      if(seen.has(row.id)) return false;
      seen.add(row.id);
      const sets=intelligenceResponseSets(row,known);
      if(!sets) return false;
      working+=sets.length;
    }
    if(!working) continue;
    if(!intelligenceResponseUnique(sessions,intelligenceResponseId(sess)) || !intelligenceDate(sess.startedAt) ||
       sess.startedAt<week.start || sess.startedAt>=sess.date || sessions.filter(x=>comparableDate(x)===sess.date).length!==1) return false;
    count+=working;days.add(dateKey(sess.date));events.push(sess);
  }
  events.sort((a,b)=>a.date-b.date);
  if(events.some((x,i)=>i>0 && events[i-1].date>x.startedAt)) return false;
  return count===week.sets && days.size===week.days;
}

/* Exploratory shape in estimated strength-score changes, not a growth
   response. Select three weekly set totals solely by their ordered counts,
   then find the earliest compatible nine non-overlapping baseline-to-follow-up
   windows (three per total) without looking at their performance values. A
   heuristic display threshold is not a validation or a causal inference. */
const INTEL_VOLUME_SHAPE_MIN = 3;
function intelligenceVolumeShape(groups,days,eligible){
  const empty={status:'insufficient',min:INTEL_VOLUME_SHAPE_MIN,items:[]};
  if(!Number.isInteger(days) || days<1 || days>7 || !Array.isArray(groups) || typeof eligible!=='function') return empty;
  const sorted=groups.filter(g=>g && Number.isSafeInteger(g.sets) && g.sets>0 && Array.isArray(g.weeks) &&
    g.weeks.length>=INTEL_VOLUME_SHAPE_MIN).slice().sort((a,b)=>a.sets-b.sets);
  if(sorted.length<3 || new Set(sorted.map(x=>x.sets)).size!==sorted.length) return empty;
  /* Lowest, lower-middle, highest: this choice never uses outcome values. */
  const chosen=[sorted[0],sorted[Math.floor((sorted.length-1)/2)],sorted[sorted.length-1]];
  const candidates=[], starts=new Set();
  for(let group=0;group<chosen.length;group++){
    for(const w of chosen[group].weeks){
      if(!w || w.days!==days || w.sets!==chosen[group].sets || !intelligenceDate(w.start) ||
         !intelligenceDate(w.end) || startOfDay(w.start)!==w.start || new Date(w.start).getDay()!==1 ||
         w.end!==addDays(w.start,7) || !w.baseline || !w.outcome ||
         !intelligenceDate(w.baseline.date) || !intelligenceDate(w.outcome.date) ||
         w.baseline.date<addDays(w.start,-7) || w.baseline.date>=w.start ||
         w.outcome.date<w.end || w.outcome.date>=addDays(w.end,7) || !Number.isFinite(w.change) || !eligible(w)) continue;
      /* An exposure week cannot be represented twice, even by malformed data. */
      if(starts.has(w.start)) return empty;
      starts.add(w.start);candidates.push({group:group,week:w});
    }
  }
  if(candidates.length<9 || candidates.length>52) return empty;
  candidates.sort((a,b)=>a.week.baseline.date-b.week.baseline.date || a.week.outcome.date-b.week.outcome.date ||
    a.week.start-b.week.start || a.group-b.group);
  const memo=new Set();
  function select(i,last,counts){
    if(counts.every(n=>n===INTEL_VOLUME_SHAPE_MIN)) return [];
    if(i>=candidates.length || candidates.length-i<counts.reduce((n,x)=>n+INTEL_VOLUME_SHAPE_MIN-x,0)) return null;
    const key=[i,last,counts.join(',')].join(':');if(memo.has(key)) return null;
    const current=candidates[i], previous=last<0 ? 0 : candidates[last].week.outcome.date;
    if(current.week.baseline.date>previous && counts[current.group]<INTEL_VOLUME_SHAPE_MIN){
      const next=counts.slice();next[current.group]++;
      const rest=select(i+1,i,next);if(rest) return [current].concat(rest);
    }
    const rest=select(i+1,last,counts);if(rest) return rest;
    memo.add(key);return null;
  }
  const picked=select(0,-1,[0,0,0]);
  if(!picked) return empty;
  const items=chosen.map((g,i)=>{
    const weeks=picked.filter(x=>x.group===i).map(x=>x.week);
    return {sets:g.sets,weeks:weeks,median:intelligenceMedian(weeks.map(w=>w.change))};
  });
  const low=(items[1].median-items[0].median)/(items[1].sets-items[0].sets);
  const high=(items[2].median-items[1].median)/(items[2].sets-items[1].sets);
  if(!Number.isFinite(low) || !Number.isFinite(high)) return empty;
  return {status:low>0 && high>=0 && high<low ? 'flatter' : 'other',min:INTEL_VOLUME_SHAPE_MIN,items:items};
}

/* Investigate exact recorded set totals at a fixed training-day count. Baseline
   and follow-up are estimated best-set strength scores, not growth measurements.
   The separate exploratory shape cannot establish dose response, diminishing
   biological returns, causation or an optimal volume. */
const INTEL_VOLUME_MIN_WEEKS = 3;
function intelligenceVolumeStudy(state, exId, now, model, requestedDays, skipShape){
  const at=Number.isFinite(now) ? now : Date.now(), s=state || {};
  const m=model || trainingModel(s,at), frequency=intelligenceFrequencyStudy(s,exId,at,m);
  if(!frequency) return null;
  const ex=EX_BY_ID[exId], rows=m.exercises[exId] || [], observations=[];
  let missingBaseline=0, ambiguousBaseline=0;
  frequency.observations.forEach(week=>{
    const priorStart=addDays(week.start,-7);
    const previous=rows.filter(row=>row.date>=priorStart && row.date<week.start);
    if(!previous.length){missingBaseline++;return;}
    const last=previous[previous.length-1], source=m.sessions[last.sessionIndex];
    /* Do not fall back to an earlier result when a later same-exercise row was
       incomplete. Different sessions at the same timestamp have no ordering. */
    const incompleteLast=m.sessions.some(sess=>sess.date>=last.date && sess.date<week.start &&
      (Array.isArray(sess.exercises) ? sess.exercises : []).some(row=>row && row.id===exId &&
        intelligenceResponseSets(row,ex)===null));
    if(incompleteLast || previous.filter(row=>row.date===last.date).length!==1 ||
       !intelligenceSessionChronology(source) || !['kg','lb'].includes(frequency.unit) ||
       !sessionLoadMatches(source,frequency.unit,false)){ambiguousBaseline++;return;}
    const scores=intelligenceComparable([last],ex,m.profile), best=scores && bestSetScore(last.sets,ex,m.profile);
    if(!best || !scores || !Number.isFinite(scores[0]) || scores[0]<=0){ambiguousBaseline++;return;}
    const change=(week.outcome.score/scores[0]-1)*100;
    if(!Number.isFinite(change)){ambiguousBaseline++;return;}
    observations.push({start:week.start,end:week.end,days:week.days,sets:week.sets,
      baseline:{date:last.date,set:best.set,score:scores[0]},outcome:week.outcome,change:change});
  });
  const dayCounts=Array.from({length:7},(_,i)=>({days:i+1,n:observations.filter(x=>x.days===i+1).length}))
    .filter(x=>x.n>0);
  const requested=Number(requestedDays);
  const selectedDays=dayCounts.some(x=>x.days===requested) ? requested :
    (dayCounts.slice().sort((a,b)=>b.n-a.n || a.days-b.days)[0] || {}).days || null;
  const selected=observations.filter(x=>x.days===selectedDays), totals=Array.from(new Set(selected.map(x=>x.sets))).sort((a,b)=>a-b);
  const groups=totals.map(sets=>({sets:sets,weeks:selected.filter(x=>x.sets===sets).sort((a,b)=>a.start-b.start)}));
  /* Two distinct set totals need at least three observations each before any
     group medians appear. This display gate is not statistical validation. */
  const showMedians=groups.filter(g=>g.weeks.length>=INTEL_VOLUME_MIN_WEEKS).length>=2;
  groups.forEach(g=>{g.median=showMedians && g.weeks.length>=INTEL_VOLUME_MIN_WEEKS ?
    intelligenceMedian(g.weeks.map(x=>x.change)) : null;});
  // A prospective question needs the windows, not this separate retrospective
  // shape search. Avoid repeating that search for every question on a page.
  const asOf=skipShape===true ? null : intelligenceVolumeAsOf(s,at);
  return {at:at,exerciseId:exId,muscle:frequency.muscle,unit:frequency.unit,observations:observations,
    dayCounts:dayCounts,selectedDays:selectedDays,groups:groups,showMedians:showMedians,
    shape:skipShape===true ? null : intelligenceVolumeShape(groups,selectedDays,w=>intelligenceVolumeShapeSource(asOf,exId,frequency.muscle,frequency.unit,w)),
    minWeeks:INTEL_VOLUME_MIN_WEEKS,weeksConsidered:frequency.weeksConsidered,
    unknownWeeks:frequency.unknownWeeks,missingFollowup:frequency.missingFollowup,
    ambiguousFollowup:frequency.ambiguousFollowup,missingBaseline:missingBaseline,ambiguousBaseline:ambiguousBaseline};
}

/* A voluntary prospective question about two user-chosen recorded set totals.
   It is not a prescription, a growth forecast or evidence of causation. The
   first three chronological, disjoint pairs are selected by dates and repetition
   compatibility, never by load change. Edits and imported dates remain unverified. */
const INTEL_VOLUME_QUESTION_LIMIT=12, INTEL_VOLUME_QUESTION_PAIRS=3;
function intelligenceVolumeQuestionZone(){
  try{
    const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof zone==='string' && zone.trim() && zone.length<=100 ? zone : null;
  }catch(e){return null;}
}
function intelligenceVolumeQuestionMetadata(q){
  const ex=q && intelligenceResponseExercise(q.exerciseId);
  return !!(q && q.version===1 && intelligenceForecastTime(q.madeAt) && ex &&
    q.muscle===intelligencePrimaryMuscle(ex) && ['kg','lb'].includes(q.unit) &&
    typeof q.zone==='string' && !!q.zone.trim() && q.zone.length<=100 &&
    Number.isInteger(q.days) && q.days>=1 && q.days<=7 &&
    Number.isInteger(q.low) && q.low>=1 && q.low<q.high && Number.isInteger(q.high) && q.high<=100 &&
    ['higher','notHigher','unsure'].includes(q.expectation));
}
function intelligenceVolumeQuestionCreate(state,id,days,low,high,expectation,now){
  const at=Number.isFinite(now) ? now : Date.now(), ex=intelligenceResponseExercise(id),
    zone=intelligenceVolumeQuestionZone(), unit=state && state.profile && state.profile.unit;
  if(!ex || !zone || intelligenceData(state).volumeQuestions.length>=INTEL_VOLUME_QUESTION_LIMIT) return null;
  const q={version:1,madeAt:at,exerciseId:id,muscle:intelligencePrimaryMuscle(ex),
    unit:unit,zone:zone,days:days,low:low,high:high,expectation:expectation};
  return intelligenceVolumeQuestionMetadata(q) ? q : null;
}
/* Beginning with the next local Monday gives a baseline week after creation.
   The 26 exposure weeks and their following full week are frozen by creation
   date, so a rolling lookback cannot silently discard earlier observations. */
function intelligenceVolumeQuestionWindow(q){
  if(!intelligenceVolumeQuestionMetadata(q)) return null;
  const day=startOfDay(q.madeAt), offset=(new Date(day).getDay()+6)%7;
  const first=startOfDay(addDays(day,7-offset)), cutoff=startOfDay(addDays(first,(INTEL_FREQUENCY_WEEKS+1)*7));
  return intelligenceForecastTime(first) && intelligenceForecastTime(cutoff) &&
    first>q.madeAt && cutoff>first ? {first:first,cutoff:cutoff} : null;
}
/* Pick the first saved working-set slot, not the best performance. Array
   order may have been entered or edited out of order and is not a timestamp. */
function intelligenceVolumeQuestionFirst(session,id){
  const ex=intelligenceResponseExercise(id), rows=session && Array.isArray(session.exercises) ?
    session.exercises.filter(row=>row && row.id===id) : [];
  if(!ex || rows.length!==1) return null;
  const sets=intelligenceResponseSets(rows[0],ex);
  if(!sets || !sets.length || !intelligenceResponseSharedSets(sets,ex)) return null;
  const set=sets[0], weight=num(set.w), reps=num(set.r), rir=num(set.rir);
  if(!(weight>0) || !Number.isFinite(weight) || !Number.isSafeInteger(reps) || reps<=0 ||
     (rir!==null && (!Number.isFinite(rir) || rir<0))) return null;
  return {weight:weight,reps:reps,rir:rir};
}
/* Explicit fatigue reported after the exposure and before the follow-up is
   separate context, not a measure of fatigue caused by the weekly volume. */
function intelligenceVolumeQuestionFatigue(state,start,end){
  if(!intelligenceForecastTime(start) || !intelligenceForecastTime(end) || end<=start) return null;
  const all=Array.isArray(state && state.feelings) ? state.feelings : [];
  const visible=all.filter(f=>!f || !intelligenceForecastTime(f.date) || f.date<end);
  if(visible.some(f=>f && !intelligenceForecastTime(f.date) &&
    (f.fatigueChosen===true || intelligenceReportedFatigue(f)))) return null;
  const rows=visible.filter(f=>f && intelligenceForecastTime(f.date) && f.date>=start &&
    end-f.date<=36*3600000 && (f.fatigueChosen===true || f.fatigue!=null)).sort((a,b)=>b.date-a.date);
  const last=rows[0];
  if(!last || !intelligenceReportedFatigue(last) || (rows[1] && rows[1].date===last.date) ||
     intelligenceResponseUnique(visible,intelligenceResponseId(last))!==last) return null;
  return {id:last.id,date:last.date,level:last.fatigue};
}
/* Reject a known overlapping workout or an unplaceable completion inside a
   source interval. Unknown timing elsewhere cannot prove non-overlap and is
   still a limitation; never fabricate a missing start time. */
function intelligenceVolumeQuestionIntervals(state,week,muscle){
  const rows=state && Array.isArray(state.sessions) ? state.sessions : [];
  const involved=rows.filter(sess=>{
    if(!sess || !intelligenceDate(sess.date)) return false;
    if(sess.date===week.baseline.date || sess.date===week.outcome.date) return true;
    return sess.date>=week.start && sess.date<week.end && Array.isArray(sess.exercises) &&
      sess.exercises.some(row=>row && typeof row.id==='string' &&
        Object.prototype.hasOwnProperty.call(EX_BY_ID,row.id) && intelligenceHasPrimaryMuscle(EX_BY_ID[row.id],muscle) &&
        Array.isArray(row.sets) && workingSets(row.sets).length);
  });
  return involved.every(x=>{
    const start=intelligenceSessionTime(x.startedAt),end=intelligenceSessionTime(x.date);
    if(!start || !end || start>=end) return false;
    return !rows.some(y=>{
      if(!y || y===x) return false;
      const finish=intelligenceSessionTime(y.date), began=intelligenceSessionTime(y.startedAt);
      if(!finish) return false;
      if(!began || began>=finish) return finish>start && finish<=end;
      return began<end && finish>start;
    });
  });
}
/* Maximum number of disjoint pair-spans by earliest finishing time. Pairing
   uses the same saved-slot reps in all four sets; changes are not consulted. */
function intelligenceVolumeQuestionPairs(weeks,low,high){
  if(!Array.isArray(weeks) || !Number.isInteger(low) || !Number.isInteger(high) || low>=high) return [];
  const a=weeks.filter(w=>w && w.sets===low), b=weeks.filter(w=>w && w.sets===high), candidates=[];
  for(const x of a) for(const y of b){
    if(!x.before || !x.after || !y.before || !y.after || !x.baseline || !x.outcome || !y.baseline || !y.outcome ||
       !Number.isSafeInteger(x.before.reps) || x.before.reps<=0 || x.before.reps!==x.after.reps ||
       x.before.reps!==y.before.reps || x.before.reps!==y.after.reps ||
       !intelligenceForecastTime(x.start) || !intelligenceForecastTime(y.start) ||
       !intelligenceForecastTime(x.baseline.date) || !intelligenceForecastTime(x.outcome.date) ||
       !intelligenceForecastTime(y.baseline.date) || !intelligenceForecastTime(y.outcome.date) ||
       x.baseline.date>=x.outcome.date || y.baseline.date>=y.outcome.date) continue;
    if(!(x.outcome.date<y.baseline.date || y.outcome.date<x.baseline.date)) continue;
    candidates.push({low:x,high:y,start:Math.min(x.baseline.date,y.baseline.date),
      end:Math.max(x.outcome.date,y.outcome.date)});
  }
  candidates.sort((x,y)=>x.end-y.end || x.start-y.start || x.low.start-y.low.start || x.high.start-y.high.start);
  const picked=[];let last=0;
  for(const pair of candidates){
    if(pair.start<=last) continue;
    picked.push(pair);last=pair.end;
    if(picked.length===INTEL_VOLUME_QUESTION_PAIRS) break;
  }
  return picked;
}
function intelligenceVolumeQuestionReport(state,q,now){
  const at=Number.isFinite(now) ? now : Date.now(), s=state || {}, records=intelligenceData(s).volumeQuestions;
  if(!intelligenceVolumeQuestionMetadata(q) || q.madeAt>at) return null;
  const visible=records.filter(x=>!x || !intelligenceForecastTime(x.madeAt) || x.madeAt<=at);
  if(intelligenceResponseUnique(visible,intelligenceResponseId(q))!==q) return {status:'ambiguous'};
  const window=intelligenceVolumeQuestionWindow(q);
  if(!window) return null;
  if(intelligenceVolumeQuestionZone()!==q.zone) return {status:'zone',window:window};
  if(!s.profile || s.profile.unit!==q.unit) return {status:'unit',window:window};
  const until=Math.min(at,window.cutoff), scoped=intelligenceVolumeAsOf(s,until);
  const model=trainingModel(scoped,until), study=intelligenceVolumeStudy(scoped,q.exerciseId,until,model,q.days,true);
  if(!study) return null;
  const weeks=[];let withheld=0;
  study.observations.forEach(w=>{
    if(w.start<window.first || w.end>window.cutoff || w.days!==q.days || ![q.low,q.high].includes(w.sets)) return;
    const before=scoped.sessions.find(x=>x && x.date===w.baseline.date),
      after=scoped.sessions.find(x=>x && x.date===w.outcome.date);
    if(!intelligenceVolumeShapeSource(scoped,q.exerciseId,q.muscle,q.unit,w) || !before || !after ||
       before.startedAt<q.madeAt || !intelligenceVolumeQuestionIntervals(scoped,w,q.muscle)) {withheld++;return;}
    const a=intelligenceVolumeQuestionFirst(before,q.exerciseId), b=intelligenceVolumeQuestionFirst(after,q.exerciseId);
    if(!a || !b || a.reps!==b.reps){withheld++;return;}
    const change=(b.weight/a.weight-1)*100;
    if(!Number.isFinite(change)){withheld++;return;}
    weeks.push(Object.assign({},w,{before:a,after:b,change:change,
      fatigue:intelligenceVolumeQuestionFatigue(s,w.end,after.startedAt)}));
  });
  const pairs=intelligenceVolumeQuestionPairs(weeks,q.low,q.high), enough=pairs.length>=INTEL_VOLUME_QUESTION_PAIRS;
  const diffs=enough ? pairs.map(p=>p.high.change-p.low.change) : [];
  if(enough && diffs.some(x=>!Number.isFinite(x))) return {status:'ambiguous',window:window};
  const median=enough ? intelligenceMedian(diffs) : null;
  const rounded=median===null ? null : Math.abs(median)<1e20 ? Math.round(median*10)/10 : median;
  const direction=rounded===null || rounded===0 ? null : rounded>0 ? 'higher' : 'notHigher';
  return {status:enough ? 'observed' : at>=window.cutoff ? 'ended' : 'pending',window:window,
    lowWeeks:weeks.filter(x=>x.sets===q.low).length,highWeeks:weeks.filter(x=>x.sets===q.high).length,
    withheld:withheld,pairs:pairs,median:median,range:enough ? [Math.min(...diffs),Math.max(...diffs)] : null,
    direction:direction,matches:direction && q.expectation!=='unsure' ? direction===q.expectation : null};
}
/* Descriptive plan context only. A question is not a target or safety input. */
function intelligenceVolumeQuestionCurrent(state,plan,at){
  if(!plan || !Array.isArray(plan.exercises)) return [];
  const records=intelligenceData(state).volumeQuestions, zone=intelligenceVolumeQuestionZone();
  const visible=records.filter(q=>!q || !intelligenceForecastTime(q.madeAt) || q.madeAt<=at);
  return visible.filter(q=>intelligenceVolumeQuestionMetadata(q) && q.madeAt<=at &&
    intelligenceResponseUnique(visible,intelligenceResponseId(q))===q && q.zone===zone &&
    state && state.profile && state.profile.unit===q.unit && plan.exercises.some(x=>x && x.id===q.exerciseId) &&
    intelligenceVolumeQuestionWindow(q) && at<intelligenceVolumeQuestionWindow(q).cutoff)
    .map(q=>({exerciseId:q.exerciseId,muscle:q.muscle})).slice(0,3);
}

/* Local rolling windows use equal numbers of calendar dates. Calendar month
   and quarter views compare the current period so far with the full preceding
   period; their lengths can differ. No date arithmetic assumes a 24-hour day. */
function intelligenceReportWindow(period,at){
  if(period===30 || period===90){
    const start=addDays(startOfDay(at),1-period);
    return {start:start,priorStart:addDays(start,-period)};
  }
  if(period!=='month' && period!=='quarter') return null;
  const d=new Date(at), months=period==='month' ? 1 : 3;
  if(!Number.isFinite(d.getTime())) return null;
  const month=period==='month' ? d.getMonth() : Math.floor(d.getMonth()/3)*3;
  return {start:new Date(d.getFullYear(),month,1).getTime(),
    priorStart:new Date(d.getFullYear(),month-months,1).getTime()};
}
/* Logged counts are not attendance rates. No inferred growth or causal
   relationship is calculated. */
function intelligencePeriodReport(state, days, now){
  const at = Number.isFinite(now) ? now : Date.now(), s = state || {};
  const window=intelligenceReportWindow(days,at);
  if(!window) return null;
  const start=window.start, priorStart=window.priorStart;
  const model = trainingModel(s,at), profile = s.profile || {};
  const currentEnd = at + 1;
  /* The +1 endpoint includes integer-millisecond records at `at`; imported
     fractional timestamps just after `at` are still future data. */
  const inside = (date, a, b) => date >= a && date < b && (b!==currentEnd || date<=at);
  const recorded = model.sessions.filter(intelligenceRecordedSession);
  const sessionsFor = (a,b) => recorded.filter(x=>inside(x.date,a,b));
  const setsFor = (a,b) => Object.values(model.exercises).reduce((n,rows)=>
    n + rows.filter(r=>inside(r.date,a,b)).reduce((count,r)=>count+r.sets.length,0),0);
  const current = {sessions:sessionsFor(start,currentEnd).length, sets:setsFor(start,currentEnd)};
  const previous = {sessions:sessionsFor(priorStart,start).length, sets:setsFor(priorStart,start)};
  const unit = profile.unit, unitOK = row => {
    const session = model.sessions[row.sessionIndex];
    return sessionLoadMatches(session,unit,false);
  };
  const uniqueLatest = rows => {
    if(!rows.length) return null;
    const latest = rows[rows.length-1];
    return rows.filter(r=>r.date===latest.date).length===1 ? latest : null;
  };
  const strength = [], other = [];
  let withheld = 0;
  Object.keys(model.exercises).forEach(id=>{
    const ex = EX_BY_ID[id], rows = model.exercises[id], spec = exLogSpec(ex);
    const currentRows = rows.filter(r=>inside(r.date,start,currentEnd));
    if(!currentRows.length) return;
    const latest = uniqueLatest(currentRows);
    if(!latest){ withheld++; return; }
    if(spec.axis === 'load' && spec.loadRole === 'external'){
      if(!unitOK(latest)){ withheld++; return; }
      const currentBest = bestSetScore(latest.sets,ex,profile);
      if(!currentBest || !Number.isFinite(currentBest.score) || currentBest.score<=0){ withheld++; return; }
      const priorRows = rows.filter(r=>inside(r.date,priorStart,start)), prior = uniqueLatest(priorRows);
      let before = null;
      if(prior && unitOK(prior)){
        const values = intelligenceComparable([prior,latest],ex,profile);
        const priorBest = values && bestSetScore(prior.sets,ex,profile);
        if(priorBest) before = {date:prior.date,set:priorBest.set,score:values[0]};
        else withheld++;
      } else if(priorRows.length) withheld++;
      strength.push({id:id, current:{date:latest.date,set:currentBest.set,score:currentBest.score}, previous:before});
    } else {
      const last = latest.sets[latest.sets.length-1];
      /* Rep/time/distance data without a load can be shown as recorded. A
         supplied added load or assistance requires trustworthy unit context. */
      const hasWeight = ['w','a'].some(k=>num(last[k]) !== null && num(last[k]) > 0);
      if(hasWeight && !unitOK(latest)){ withheld++; return; }
      other.push({id:id,date:latest.date,set:last});
    }
  });
  const sites = ['arm','thigh','waist','hip','chest'], sides = ['left','right','notApplicable'];
  const measurements = intelligenceData(s).measurements.filter(r=>r && intelligenceDate(r.date) && r.date<=at &&
    r.date>=priorStart && sites.includes(r.site) && sides.includes(r.side) &&
    typeof r.cm==='number' && Number.isFinite(r.cm) && r.cm>=1 && r.cm<=500);
  const groups = new Map();
  measurements.forEach(r=>{const k=r.site+'|'+r.side; if(!groups.has(k)) groups.set(k,[]); groups.get(k).push(r);});
  const measureRows = []; let ambiguousMeasurements = 0;
  groups.forEach(rows=>{
    rows.sort((a,b)=>a.date-b.date);
    const curRows=rows.filter(r=>inside(r.date,start,currentEnd)), cur=uniqueLatest(curRows);
    if(!cur){ if(curRows.length) ambiguousMeasurements++; return; }
    const oldRows=rows.filter(r=>inside(r.date,priorStart,start)), old=uniqueLatest(oldRows);
    if(oldRows.length && !old) ambiguousMeasurements++;
    measureRows.push({site:cur.site,side:cur.side,current:{date:cur.date,cm:cur.cm},
      previous:old ? {date:old.date,cm:old.cm} : null});
  });
  const sleepSeen = new Set(), sleep = [];
  (Array.isArray(s.sleep) ? s.sleep : []).forEach(row=>{
    const range=sleepRange(row);
    if(!range || !inside(range.end,start,currentEnd) || !(range.hours>0)) return;
    const key=range.start+'|'+range.end;
    if(!sleepSeen.has(key)){sleepSeen.add(key);sleep.push(range.hours);}
  });
  const fatigueEntries = (Array.isArray(s.feelings) ? s.feelings : []).filter(r=>r && intelligenceDate(r.date) &&
    inside(r.date,start,currentEnd));
  const fatigue = fatigueEntries.filter(intelligenceReportedFatigue);
  const ambiguousFatigue = fatigueEntries.filter(r=>r.fatigue===0 && r.fatigueChosen!==true).length;
  const nutrition = intelligenceData(s).nutrition.filter(r=>{
    const day=intelligenceNutritionDay(r,at);
    return day && day>=dateKey(start);
  });
  const byDay = new Map();
  nutrition.forEach(r=>{if(!byDay.has(r.day)) byDay.set(r.day,[]); byDay.get(r.day).push(r);});
  const uniqueDays = [...byDay.values()].filter(rows=>rows.length===1).map(rows=>rows[0]);
  const nutrients = Object.keys(INTEL_NUTRIENT_LIMITS).map(k=>{
    const values=uniqueDays.map(r=>r[k]).filter(x=>typeof x==='number' && Number.isFinite(x) && x>=0 && x<=INTEL_NUTRIENT_LIMITS[k]);
    return {key:k,n:values.length,average:values.length ? values.reduce((a,b)=>a+b,0)/values.length : null};
  }).filter(row=>row.n>0);
  const unknownExercises = model.sessions.filter(x=>inside(x.date,start,currentEnd)).some(sess=>
    (Array.isArray(sess.exercises) ? sess.exercises : []).some(row=>row &&
      (typeof row.id!=='string' || !Object.prototype.hasOwnProperty.call(EX_BY_ID,row.id))));
  /* Use the latest actual weigh-in in each period, but never fall back past a
     duplicate or unit-unknown latest record to manufacture a comparison. */
  const weights=Array.isArray(s.bodyweights) ? s.bodyweights : [];
  const weightAt=(a,b)=>{
    const inPeriod=weights.filter(r=>r && intelligenceDate(r.date) && inside(r.date,a,b)).sort((x,y)=>x.date-y.date);
    if(!inPeriod.length) return {value:null,withheld:0};
    const last=inPeriod[inPeriod.length-1];
    if(inPeriod.filter(r=>r.date===last.date).length!==1 || !bodyweightUnitMatches(last,unit,false) ||
       typeof last.w!=='number' || !Number.isFinite(last.w) || last.w<=0) return {value:null,withheld:1};
    return {value:{date:last.date,w:last.w,unit:last.unit},withheld:0};
  };
  const weightCurrent=weightAt(start,currentEnd),weightPrevious=weightAt(priorStart,start);
  const bodyweight={current:weightCurrent.value,previous:weightPrevious.value,
    withheld:weightCurrent.withheld+weightPrevious.withheld,
    undated:weights.filter(r=>!r || !intelligenceDate(r.date)).length};
  return {days:days,at:at,start:start,priorStart:priorStart,current:current,previous:previous,
    strength:strength,other:other,withheld:withheld,measurements:measureRows,ambiguousMeasurements:ambiguousMeasurements,bodyweight:bodyweight,
    sleep:{n:sleep.length,average:sleep.length?sleep.reduce((a,b)=>a+b,0)/sleep.length:null},
    fatigue:{n:fatigue.length,high:fatigue.filter(r=>r.fatigue===3).length,ambiguous:ambiguousFatigue},
    nutrition:{days:byDay.size,duplicateDays:[...byDay.values()].filter(rows=>rows.length>1).length, nutrients:nutrients},
    unknownExercises:unknownExercises};
}

function intelligenceMuscle(state, muscle, now, model){
  const at = Number.isFinite(now) ? now : Date.now(), m = model || trainingModel(state,at);
  const group = m.muscles[muscle], sore = latestLocalSoreness(state,muscle,at);
  if(!group) return null;
  let status = 'unknown';
  if(group.last !== null){
    const rec = recoveryDays(state,muscle,at);
    status = rec.state === 'ready' ? 'ready' : rec.state === 'caution' ? 'modify' :
      rec.state === 'rest' ? 'postpone' : 'unknown';
  }
  if(sore && sore.level >= 3) status = 'postpone';
  else if(sore && sore.level === 2 && status !== 'postpone') status = 'modify';
  return {muscle:muscle, status:status, last:group.last, soreness:sore ? sore.level : null,
    direct7:group.direct7, secondary7:group.secondary7, days7:group.days7.length,
    assumptions:['modelNotMeasurement','selfReported']};
}

/* A planned order is a description of a prescription, not a record of how the
   workout was performed. Freeze only exercise-library classifications and the
   existing prescription; do not copy sleep, fatigue or nutrition into it. */
const INTEL_SEQUENCE_MAX_ITEMS = 50;
function intelligenceSequenceClassification(id){
  const ex=typeof id==='string' && Object.prototype.hasOwnProperty.call(EX_BY_ID,id) ? EX_BY_ID[id] : null;
  const primary=intelligencePrimaryMuscle(ex);
  if(!ex || !primary || !Array.isArray(ex.m)) return null;
  const muscles=[];
  for(const pair of ex.m){
    if(!Array.isArray(pair) || !MUSCLES.includes(pair[0]) || typeof pair[1]!=='number' ||
       !Number.isFinite(pair[1]) || pair[1]<=0 || muscles.includes(pair[0])) return null;
    muscles.push(pair[0]);
  }
  return muscles.includes(primary) ? {primary:primary,muscles:muscles} : null;
}
function intelligenceSequencePlan(plan,profile){
  if(!validPlanSession(plan) || plan.exercises.length>INTEL_SEQUENCE_MAX_ITEMS) return null;
  const items=[];
  for(const row of plan.exercises){
    const classification=intelligenceSequenceClassification(row.id);
    if(!classification) return null;
    items.push({id:row.id,sets:row.sets,primary:classification.primary,muscles:classification.muscles});
  }
  const priority=emphasisMuscles(profile || {}).filter((m,i,a)=>MUSCLES.includes(m) && a.indexOf(m)===i);
  return {version:1,items:items,priority:priority};
}
/* Earlier sets are counted only as planned involvement in the later movement's
   primary muscle. Exercise-map membership is not a measured dose or fatigue. */
function intelligenceSequenceOverlaps(sequence){
  if(!sequence || !Array.isArray(sequence.items)) return [];
  const items=sequence.items, out=[];
  items.forEach((item,index)=>{
    if(!item || !MUSCLES.includes(item.primary)) return;
    const earlier=items.slice(0,index).filter(x=>x && Array.isArray(x.muscles) && x.muscles.includes(item.primary));
    if(earlier.length) out.push({index:index,id:item.id,muscle:item.primary,
      earlier:earlier.map(x=>x.id),sets:earlier.reduce((n,x)=>n+x.sets,0)});
  });
  return out;
}
/* A review is eligible only when the frozen start plan, current catalogue and
   saved exercise rows still agree. This does NOT establish performance order:
   the person must report that separately, and imports are not authenticated. */
function intelligenceSequenceEvidence(state,session,now){
  const at=Number.isFinite(now) ? now : Date.now(), snap=session && session.decisionSnapshot;
  const seq=snap && snap.sequence, items=seq && seq.items, rows=session && session.exercises;
  if(!session || !snap || !seq || seq.version!==1 || !Array.isArray(items) ||
     items.length<2 || items.length>INTEL_SEQUENCE_MAX_ITEMS ||
     !Array.isArray(snap.exercises) || snap.exercises.length!==items.length ||
     !Array.isArray(rows) || rows.length!==items.length ||
     !intelligenceDate(snap.at) || snap.at!==session.startedAt || !intelligenceDate(session.date) ||
     session.date<=snap.at || session.date>at || typeof snap.planId!=='string' || !snap.planId.trim() || snap.planId!==session.planId ||
     !intelligenceResponseUnique(state && state.sessions,intelligenceResponseId(session)) ||
     intelligenceResponseUnique(state.sessions,session.id)!==session) return null;
  const ids=new Set(), counts=[];
  for(let i=0;i<items.length;i++){
    const item=items[i], target=snap.exercises[i], row=rows[i], classification=item && intelligenceSequenceClassification(item.id);
    if(!item || !target || !row || !classification || ids.has(item.id) || item.id!==target.id || item.id!==row.id ||
       !Number.isInteger(item.sets) || item.sets<1 || item.sets>100 || item.sets!==target.planned ||
       item.primary!==classification.primary || !Array.isArray(item.muscles) ||
       JSON.stringify(item.muscles)!==JSON.stringify(classification.muscles)) return null;
    ids.add(item.id);
    const sets=intelligenceResponseSets(row,EX_BY_ID[item.id]);
    if(!sets) return null;
    counts.push(sets.length);
  }
  if(!counts.some(n=>n>0)) return null;
  const checksum=intelligenceResponseChecksum([session.id,session.startedAt,session.date,session.planId,
    items.map(x=>[x.id,x.sets,x.primary,x.muscles]),counts]);
  return {sequence:seq,counts:counts,checksum:checksum};
}
function intelligenceSequenceReport(state,session,now){
  const at=Number.isFinite(now) ? now : Date.now(), evidence=intelligenceSequenceEvidence(state,session,at);
  const report=session && session.sequenceReport;
  if(!evidence || !report || report.version!==1 || !['planned','different','unsure'].includes(report.choice) ||
     !intelligenceDate(report.recordedAt) || report.recordedAt<session.date || report.recordedAt>at ||
     typeof report.checksum!=='string' || report.checksum!==evidence.checksum) return null;
  return report;
}
/* This is a count of logged prior sets mapped to the muscle, conditional on a
   person's order report. It is not a fatigue estimate or proof of execution. */
function intelligenceSequencePrior(state,session,id,now){
  const report=intelligenceSequenceReport(state,session,now);
  if(!report || report.choice!=='planned') return null;
  const evidence=intelligenceSequenceEvidence(state,session,now), items=evidence.sequence.items;
  const index=items.findIndex(x=>x.id===id);
  if(index<0 || !evidence.counts[index]) return null;
  const muscle=items[index].primary;
  let count=0;
  for(let i=0;i<index;i++) if(items[i].muscles.includes(muscle)) count+=evidence.counts[i];
  return {value:count};
}

/* Display the source of the current decision without inventing missing data.
   Nutrition is contextual only; this information does not modify safety. */
function intelligencePlanContext(state,plan,model){
  const s=state || {}, m=model, sleep=m.sleep || {source:'none',hours:null,stats:{}};
  const feeling=intelligenceReportedFatigue(m.feeling) ? {level:m.feeling.fatigue,date:m.feeling.date} : null;
  const preference=s.profile && s.profile.sessionMinutes;
  return {sleep:{source:sleep.source,hours:sleep.hours,n:sleep.stats && sleep.stats.n || 0},fatigue:feeling,
    nutritionDays14:m.nutritionDays14, schedule:intelligenceScheduleCurrent(s,m.at),
    volumeQuestions:intelligenceVolumeQuestionCurrent(s,plan,m.at),
    minutes:validPlanSession(plan) ? estimatedMinutes(plan,s.plan && s.plan.restSec) : null,
    preferredMinutes:typeof preference==='number' && Number.isFinite(preference) && preference>0 && preference<=1440 ? preference : null};
}

function intelligencePlan(state, plan, now, model){
  const at = Number.isFinite(now) ? now : Date.now(), m = model || trainingModel(state,at);
  if(!plan) return {status:'unknown', decision:null, muscles:[], missing:['plan'],
    sequence:null, context:null, lighter:{candidates:[],fatigue:null,blocked:true}};
  const decision = decidePlan(state,plan,at);
  const muscles = decision.muscles.map(id => intelligenceMuscle(state,id,at,m)).filter(Boolean);
  const invalidPlan = !validPlanSession(plan);
  const status = decision.state === 'unknown' || (invalidPlan && decision.severity === 0) ? 'unknown' :
    decision.severity >= 3 ? 'postpone' : decision.severity >= 1 ? 'modify' : 'ready';
  const missing = [];
  if(invalidPlan) missing.push('plan');
  if(!muscles.length || muscles.some(x => x.last === null)) missing.push('muscleHistory');
  if(m.sleep.source === 'none') missing.push('sleep');
  if(!intelligenceReportedFatigue(m.feeling)) missing.push('fatigue');
  const lighter=intelligenceLighterSignal(state,plan,at,decision);
  const sequence=intelligenceSequencePlan(plan,m.profile), captured=new Set();
  m.sessions.forEach(sess=>{
    const ctx=sess && sess.decisionSnapshot && sess.decisionSnapshot.responseProfile;
    if(ctx && Array.isArray(ctx.items)) ctx.items.forEach(item=>{
      if(item && intelligenceResponseExercise(item.id)) captured.add(item.id);
    });
  });
  const responseExercise=sequence && sequence.items.find(item=>captured.has(item.id));
  return {status:status, decision:decision, muscles:muscles, missing:missing, lighter:lighter,
    sequence:sequence, responseExercise:responseExercise ? responseExercise.id : null,
    context:intelligencePlanContext(state,plan,m)};
}

/* Optional time planning: an explicit one-workout variant can reduce working
   sets but never removes a movement, raises effort, shortens rest or edits the
   saved plan. The duration model is only the existing arithmetic estimate. */
const INTEL_TIME_MIN=5, INTEL_TIME_MAX=240, INTEL_TIME_DAYS=90;
function intelligenceTimePlanUsable(plan){
  if(!plan || typeof plan.id!=='string' || !plan.id.trim() || !validPlanSession(plan) ||
     plan.exercises.length>INTEL_SEQUENCE_MAX_ITEMS) return false;
  const ids=plan.exercises.map(x=>x.id);
  return new Set(ids).size===ids.length && ids.every(id=>!!intelligenceSequenceClassification(id));
}
function intelligenceTimeOption(state,plan,budget,now){
  const rest=state && state.plan && state.plan.restSec, at=Number.isFinite(now) ? now : Date.now();
  if(!intelligenceTimePlanUsable(plan) || !Number.isInteger(budget) || budget<INTEL_TIME_MIN || budget>INTEL_TIME_MAX ||
     !Number.isInteger(rest) || rest<1 || rest>3600) return {status:'invalid'};
  const decision=decidePlan(state,plan,at);
  if(decision.state==='stop' || decision.severity>=3) return {status:'safety'};
  const originalMinutes=estimatedMinutes(plan,rest);
  if(!Number.isFinite(originalMinutes) || originalMinutes<1) return {status:'invalid'};
  if(originalMinutes<=budget) return {status:'already',originalMinutes:originalMinutes};
  const choice=Object.assign({},plan,{exercises:plan.exercises.map(x=>Object.assign({},x,{reps:x.reps.slice()}))});
  const priority=emphasisMuscles(state.profile || {}), indexed=choice.exercises.map((x,i)=>({i:i,
    priority:priority.includes(intelligencePrimaryMuscle(EX_BY_ID[x.id]))}));
  let minutes=originalMinutes;
  /* First reduce later non-priority movements, evenly across a pass; only
     when needed do the same to priority movements. Always leave one set. */
  for(const group of [false,true]){
    const order=indexed.filter(x=>x.priority===group).map(x=>x.i).reverse();
    let changed=true;
    while(changed && minutes>budget){
      changed=false;
      for(const i of order){
        if(choice.exercises[i].sets<=1) continue;
        choice.exercises[i].sets--; changed=true;
        minutes=estimatedMinutes(choice,rest);
        if(minutes<=budget) break;
      }
    }
  }
  if(minutes>budget) return {status:'unfit',originalMinutes:originalMinutes,minMinutes:minutes};
  return {status:'shorter',plan:choice,originalMinutes:originalMinutes,minutes:minutes,budget:budget};
}

/* Session timestamps and the saved timer are observations, not proof of
   active training or prospective entry. Exclude duplicated/overlapping sources
   and future completions; tolerate only the small clock gap between recording
   completion and reading the live timer. */
function intelligenceTimeRecord(state,session,now){
  const at=Number.isFinite(now) ? now : Date.now(), rows=state && Array.isArray(state.sessions) ? state.sessions : [];
  const began=intelligenceSessionTime(session && session.startedAt), end=intelligenceSessionTime(session && session.date);
  const snap=session && session.decisionSnapshot, timer=session && session.durationMs;
  if(!intelligenceForecastTime(began) || !intelligenceForecastTime(end) || end<=began || end>at ||
     !snap || snap.version!==1 || snap.at!==began || snap.planId!==session.planId ||
     typeof session.planId!=='string' || !session.planId.trim() ||
     typeof timer!=='number' || !Number.isFinite(timer) || timer<=0 || timer>end-began+2000 ||
     !intelligenceRecordedSession(session)) return null;
  const known=rows.filter(x=>{const t=intelligenceSessionTime(x && x.date);return !intelligenceForecastTime(t) || t<=at;});
  if(intelligenceResponseUnique(known,intelligenceResponseId(session))!==session) return null;
  if(known.some(x=>{
    if(!x || x===session) return false;
    const start=intelligenceSessionTime(x.startedAt), finish=intelligenceSessionTime(x.date);
    const a=intelligenceForecastTime(start), b=intelligenceForecastTime(finish);
    return (a && start===began) || (b && finish===end) ||
      (a && b && finish>=start && start<end && finish>began) ||
      (!a && b && finish>began && finish<end) || (!b && a && start>began && start<end);
  })) return null;
  return {began:began,end:end,elapsed:(end-began)/60000,timer:timer/60000};
}
function intelligenceTimePlanMatch(session,plan){
  const snap=session && session.decisionSnapshot, items=snap && snap.exercises, rows=session && session.exercises;
  if(!intelligenceTimePlanUsable(plan) || !session || session.planId!==plan.id || !Array.isArray(items) ||
     !Array.isArray(rows) || items.length!==plan.exercises.length || rows.length!==items.length) return false;
  return plan.exercises.every((planned,i)=>{
    const item=items[i], row=rows[i], p=row && row.plan, ex=EX_BY_ID[planned.id];
    if(!item || !row || item.id!==planned.id || item.planned!==planned.sets || row.id!==planned.id ||
       !p || p.sets!==planned.sets || p.rir!==planned.rir || !Array.isArray(p.reps) ||
       JSON.stringify(p.reps)!==JSON.stringify(planned.reps) ||
       (row.skippedCount!=null && row.skippedCount!==0)) return false;
    const sets=intelligenceResponseSets(row,ex);
    return !!sets && sets.length===planned.sets;
  });
}
/* Exact saved plan shape and working-set counts only; the array is a planned
   sequence, not evidence of performance order. Rest, warm-ups and technique can
   vary. Missing, changed and partial sessions never become a faster example. */
function intelligenceTimeHistory(state,plan,now){
  const at=Number.isFinite(now) ? now : Date.now(), start=addDays(startOfDay(at),-(INTEL_TIME_DAYS-1));
  const result={days:INTEL_TIME_DAYS,items:[],excluded:0,median:null,min:null,max:null};
  if(!intelligenceTimePlanUsable(plan)) return result;
  const rows=state && Array.isArray(state.sessions) ? state.sessions : [];
  rows.forEach(session=>{
    const end=intelligenceSessionTime(session && session.date);
    if(!session || session.planId!==plan.id || !intelligenceForecastTime(end) || end<start || end>at) return;
    const timing=intelligenceTimeRecord(state,session,at);
    if(!timing || !intelligenceTimePlanMatch(session,plan)){result.excluded++;return;}
    result.items.push({id:session.id,began:timing.began,end:timing.end,elapsed:timing.elapsed,timer:timing.timer});
  });
  result.items.sort((a,b)=>a.end-b.end);
  const elapsed=result.items.map(x=>x.elapsed);
  if(elapsed.length){result.min=elapsed.reduce((a,b)=>Math.min(a,b));result.max=elapsed.reduce((a,b)=>Math.max(a,b));}
  if(elapsed.length>=3) result.median=intelligenceMedian(elapsed);
  return result;
}
/* A chosen shorter option is compared with its own saved timing and actual
   logged work. It remains descriptive: the app cannot authenticate old
   snapshots or infer that unlogged work, pauses or interruptions did not occur. */
function intelligenceTimeOutcome(state,session,now){
  const timing=intelligenceTimeRecord(state,session,now), snap=session && session.decisionSnapshot;
  const option=snap && snap.timeOption, items=snap && snap.exercises, rows=session && session.exercises;
  if(!timing || !option || option.version!==1 || !Number.isInteger(option.budget) ||
     option.budget<INTEL_TIME_MIN || option.budget>INTEL_TIME_MAX ||
     !Number.isInteger(option.originalMinutes) || !Number.isInteger(option.minutes) ||
     option.originalMinutes<=option.budget || option.minutes<1 || option.minutes>option.budget ||
     !Array.isArray(option.original) || !Array.isArray(items) || !items.length || items.length>INTEL_SEQUENCE_MAX_ITEMS ||
     option.original.length!==items.length || !Array.isArray(rows)) return null;
  const ids=new Set();let reduced=false;
  for(let i=0;i<items.length;i++){
    const item=items[i], original=option.original[i];
    if(!item || !original || typeof item.id!=='string' || !Object.prototype.hasOwnProperty.call(EX_BY_ID,item.id) ||
       ids.has(item.id) || original.id!==item.id || !Number.isInteger(item.planned) || item.planned<1 || item.planned>100 ||
       !Number.isInteger(original.sets) || original.sets<item.planned || original.sets>100) return null;
    ids.add(item.id);if(original.sets>item.planned) reduced=true;
  }
  if(!reduced) return null;
  const matches=rows.length===items.length && items.every((item,i)=>{
    const row=rows[i], sets=row && row.id===item.id && intelligenceResponseSets(row,EX_BY_ID[item.id]);
    return !!(sets && row.plan && row.plan.sets===item.planned && sets.length===item.planned &&
      (row.skippedCount==null || row.skippedCount===0));
  });
  return {budget:option.budget,originalMinutes:option.originalMinutes,minutes:option.minutes,
    elapsed:timing.elapsed,timer:timing.timer,matches:matches,
    changes:items.map((item,i)=>({id:item.id,before:option.original[i].sets,after:item.planned}))
      .filter(item=>item.before!==item.after)};
}

/* A voluntary, one-workout priority trade, not a learned growth prescription.
   One planned working set moves from a non-priority movement to a movement
   whose primary muscle is explicitly prioritised. This is an app guardrail,
   not evidence that the chosen dose is optimal or that the two sets are
   equivalent in effort. Exercise order, rest, targets and the saved plan stay
   unchanged. Unknown inputs never become a green safety signal. */
const INTEL_PRIORITY_WINDOW = 28*INTEL_DAY;
/* A newer fatigue-only check-in must not silently clear an earlier recent
   illness, pain or soreness report. Undated concerning reports and malformed
   relevant values are uncertainty, never evidence of no current risk. */
function intelligencePriorityRecentRisk(state,muscles,at){
  const raw=state.intelligence && state.intelligence.soreness;
  if(raw!=null && !Array.isArray(raw)) return true;
  const threshold={illness:1,joint:2,soreness:2,fatigue:2};
  const recent=(date,window)=>{const d=intelligenceSessionTime(date);return !d || (d<=at && at-d<=window);};
  const badValue=(v,minimum)=>{
    if(v===null || v===undefined || v==='') return false;
    if((typeof v!=='number' && typeof v!=='string') || (typeof v==='string' && !v.trim())) return true;
    const n=Number(v);return !Number.isInteger(n) || n<0 || n>3 || n>=minimum;
  };
  if(state.feelings.some(row=>row && recent(row.date,36*3600000) &&
    Object.keys(threshold).some(k=>badValue(row[k],threshold[k])))) return true;
  return intelligenceData(state).soreness.some(row=>row &&
    (muscles.includes(row.muscle) || !MUSCLES.includes(row.muscle)) &&
    recent(row.date,INTEL_LOCAL_HOURS*3600000) && badValue(row.level,2));
}
function intelligencePriorityLighterUnclear(state,at){
  const raw=state && state.intelligence && state.intelligence.lighterWeeks;
  if(raw==null) return false;
  if(!Array.isArray(raw)) return true;
  return raw.some(row=>{
    const start=intelligenceSessionTime(row && row.startedAt), end=intelligenceSessionTime(row && row.endAt);
    if(!row || !start || !end || end<=start) return true;
    if(start>at || end<=at) return false;
    return true; /* Active, even when other imported metadata is damaged. */
  });
}
function intelligencePriorityCandidates(state,plan,now){
  const at=Number.isFinite(now) ? now : Date.now(), p=state && state.profile;
  const rest=state && state.plan && state.plan.restSec;
  if(!state || !p || !Array.isArray(state.sessions) || !Array.isArray(state.sleep) ||
     !Array.isArray(state.feelings) || !Array.isArray(state.shifts) || !intelligenceForecastTime(at) ||
     !intelligenceTimePlanUsable(plan) || !Number.isInteger(rest) || rest<1 || rest>3600 ||
     !['kg','lb'].includes(p.unit)) return {status:'invalid'};
  const priorities=emphasisMuscles(p).filter((m,i,a)=>MUSCLES.includes(m) && a.indexOf(m)===i);
  if(!priorities.length) return {status:'priorities'};
  /* Unknown experience gets the same deliberately conservative cap as a
     beginner. These caps are safeguards for this option, not volume targets. */
  const cap=['i','a'].includes(p.experience) ? 5 : 2;
  const targets=plan.exercises.filter(x=>{
    const c=intelligenceSequenceClassification(x.id);
    return intelligenceResponseExercise(x.id) && c && priorities.includes(c.primary) && x.sets<cap;
  }).map(x=>x.id);
  /* Check ALL mapped muscles, not just a non-priority primary muscle. */
  const donors=plan.exercises.filter(x=>{
    const c=intelligenceSequenceClassification(x.id);
    return intelligenceResponseExercise(x.id) && c && x.sets>=2 && !c.muscles.some(m=>priorities.includes(m));
  }).map(x=>x.id);
  if(!targets.length || !donors.length) return {status:'pair',cap:cap};
  if(intelligencePriorityLighterUnclear(state,at)) return {status:'lighter'};
  const decision=decidePlan(state,plan,at);
  if(decision.state==='unknown') return {status:'unknown'};
  /* A zero severity alone can still carry a warning. This option never asks
     someone to override an existing caution or an exercise exclusion. */
  if(decision.state!=='train' || decision.severity!==0 ||
     decision.reasons.some(r=>r && r.tone==='warn') || intelligencePriorityRecentRisk(state,decision.muscles,at) ||
     plan.exercises.some(x=>exerciseFilterReasons(EX_BY_ID[x.id],p).length)) return {status:'safety'};
  const sleep=intelligenceResponseSleep(state,at), fatigue=intelligenceResponseFatigue(state,at);
  if(!sleep || !fatigue || intelligenceLighterUndatedFeeling(state)) return {status:'context'};
  return {status:'available',priorities:priorities,targets:targets,donors:donors,cap:cap,
    gate:{sleep:sleep,fatigue:fatigue}};
}
/* These are same-exercise completed working-set observations in an elapsed
   28-day window, not weekly muscle dose or proof of unrecorded activity.
   LighterWork checks duplicate IDs, duplicate timestamps, overlapping events,
   malformed rows and undated possible exposures. Scope out future completions
   before checking identity, so they cannot become an earlier observation. */
function intelligencePriorityHistory(state,id,at,unit){
  if(!intelligenceForecastTime(at) || !intelligenceForecastTime(at-INTEL_PRIORITY_WINDOW)) return null;
  const scoped=intelligenceVolumeAsOf(state,at), ex=intelligenceResponseExercise(id);
  const work=intelligenceLighterWork(scoped,id,at-INTEL_PRIORITY_WINDOW,at,at);
  const baseline=intelligenceResponseBaseline(scoped,id,at,unit);
  if(!work || work.sessions<2 || !baseline || baseline.date<at-INTEL_PRIORITY_WINDOW) return null;
  /* A missing or migrated start equal to completion cannot establish distinct
     workouts. Sets are counted by workout completion, not by a set timestamp.
     A known future completion already in progress before the as-of instant can
     overlap it; a workout starting exactly then may be the chosen session. */
  if((state.sessions || []).some(sess=>{
    const end=intelligenceSessionTime(sess && sess.date), start=intelligenceSessionTime(sess && sess.startedAt);
    return end && end>at && start && start<at && Array.isArray(sess.exercises) &&
      sess.exercises.some(row=>row && row.id===id);
  })) return null;
  const unsafe=scoped.sessions.some(sess=>{
    const date=intelligenceSessionTime(sess && sess.date);
    if(!date || date<at-INTEL_PRIORITY_WINDOW || date>=at || !Array.isArray(sess.exercises)) return false;
    const rows=sess.exercises.filter(row=>row && row.id===id);
    if(!rows.length) return false;
    const done=rows.length===1 ? intelligenceResponseSets(rows[0],ex) : null;
    if(!done) return true;
    if(!done.length) return false;
    const start=intelligenceSessionTime(sess.startedAt);
    /* Split-side or malformed split flags are not shared-repetition evidence,
       even when imported on a movement not classified as unilateral. */
    return !start || start>=date || done.some(st=>!intelligencePrioritySharedSet(st));
  });
  return unsafe ? null : {work:work,baseline:baseline};
}
function intelligencePrioritySharedSet(st){
  return !!(st && (st.lrSplit==null || st.lrSplit===false) &&
    ['rL','rR','tL','tR'].every(k=>st[k]==null));
}
function intelligencePriorityOption(state,plan,targetId,donorId,now){
  const at=Number.isFinite(now) ? now : Date.now();
  const candidates=intelligencePriorityCandidates(state,plan,at);
  if(candidates.status!=='available') return {status:candidates.status};
  if(typeof targetId!=='string' || typeof donorId!=='string' || targetId===donorId ||
     !candidates.targets.includes(targetId) || !candidates.donors.includes(donorId)) return {status:'invalid'};
  const unit=state.profile.unit, target=intelligencePriorityHistory(state,targetId,at,unit);
  const donor=intelligencePriorityHistory(state,donorId,at,unit);
  if(!target || !donor) return {status:'history'};
  const choice=Object.assign({},plan,{exercises:plan.exercises.map(row=>Object.assign({},row,{reps:row.reps.slice()}))});
  choice.exercises.find(row=>row.id===targetId).sets++;
  choice.exercises.find(row=>row.id===donorId).sets--;
  const classification=intelligenceSequenceClassification(targetId);
  return {status:'option',plan:choice,targetId:targetId,donorId:donorId,muscle:classification.primary,
    priorities:candidates.priorities.slice(),unit:unit,gate:candidates.gate,
    history:{target:target,donor:donor},questions:intelligenceVolumeQuestionCurrent(state,plan,at)};
}
/* Validate the frozen difference independently of current preferences or
   plan edits. A checksum is not a signature: imported snapshots are not proof
   of prospective creation. The marker detects a missing option in a damaged
   draft; stripping both marker and metadata cannot be distinguished from an
   ordinary imported workout. */
function intelligencePrioritySnapshot(snap){
  const o=snap && snap.priorityOption, items=snap && snap.exercises;
  if(!snap || snap.adaptationKind!=='priority-v1' || Object.prototype.hasOwnProperty.call(snap,'timeOption') ||
     !o || o.version!==1 || !intelligenceForecastTime(snap.at) || !['kg','lb'].includes(o.unit) ||
     snap.loadUnit!==o.unit || !Array.isArray(o.priorities) || !o.priorities.length ||
     o.priorities.length>MUSCLES.length || new Set(o.priorities).size!==o.priorities.length ||
     !o.priorities.every(m=>MUSCLES.includes(m)) || !MUSCLES.includes(o.muscle) ||
     !o.priorities.includes(o.muscle) || typeof o.targetId!=='string' || typeof o.donorId!=='string' ||
     o.targetId===o.donorId || !intelligenceResponseExercise(o.targetId) || !intelligenceResponseExercise(o.donorId) ||
     !Array.isArray(o.original) || !Array.isArray(items) || !items.length || items.length>INTEL_SEQUENCE_MAX_ITEMS ||
     o.original.length!==items.length) return null;
  const tc=intelligenceSequenceClassification(o.targetId), dc=intelligenceSequenceClassification(o.donorId);
  if(!tc || !dc || tc.primary!==o.muscle || dc.muscles.some(m=>o.priorities.includes(m))) return null;
  const sl=o.gate && o.gate.sleep, ft=o.gate && o.gate.fatigue;
  if(!sl || !intelligenceResponseId(sl) || !intelligenceForecastTime(sl.start) || !intelligenceForecastTime(sl.end) ||
     sl.start>=sl.end || sl.end>=snap.at || snap.at-sl.end>24*3600000 ||
     typeof sl.hours!=='number' || !Number.isFinite(sl.hours) || sl.hours<=0 || sl.hours>24 ||
     sl.hours!==(sl.end-sl.start)/3600000 || !ft || !intelligenceResponseId(ft) ||
     !intelligenceForecastTime(ft.date) || ft.date>=snap.at || snap.at-ft.date>36*3600000 ||
     !Number.isInteger(ft.level) || ft.level<0 || ft.level>3) return null;
  const seen=new Set(); let target=null,donor=null;
  for(let i=0;i<items.length;i++){
    const item=items[i], before=o.original[i];
    if(!item || !validPlanExercise(before) || item.id!==before.id || seen.has(item.id) ||
       !Number.isInteger(item.planned) || item.planned<1 || item.planned>100) return null;
    seen.add(item.id);
    const change=item.planned-before.sets;
    if(item.id===o.targetId){if(change!==1 || item.planned>5) return null;target={before:before,chosen:item};}
    else if(item.id===o.donorId){if(change!==-1 || item.planned<1) return null;donor={before:before,chosen:item};}
    else if(change!==0) return null;
  }
  if(!target || !donor || !o.history || !o.history.target || !o.history.donor) return null;
  return {option:o,target:target,donor:donor};
}
/* Separately report what was planned and what was actually recorded. Baseline
   and matching-rep comparisons are shown only while the original source data,
   units and compatible sets still agree. Neither comparison establishes cause. */
function intelligencePriorityOutcome(state,session,now){
  const timing=intelligenceTimeRecord(state,session,now), snap=session && session.decisionSnapshot;
  const shape=intelligencePrioritySnapshot(snap), rows=session && session.exercises;
  if(!timing || !shape || !Array.isArray(rows)) return null;
  const o=shape.option, items=snap.exercises;
  const matches=rows.length===items.length && items.every((item,i)=>{
    const row=rows[i], before=o.original[i], sets=row && row.id===item.id && intelligenceResponseSets(row,EX_BY_ID[item.id]);
    return !!(sets && row.plan && row.plan.sets===item.planned && row.plan.rir===before.rir &&
      Array.isArray(row.plan.reps) && JSON.stringify(row.plan.reps)===JSON.stringify(before.reps) &&
      sets.length===item.planned && (row.skippedCount==null || row.skippedCount===0));
  });
  const currentUnit=state && state.profile && state.profile.unit;
  const context=intelligenceResponseContextValues(state,{sleep:o.gate.sleep,fatigue:o.gate.fatigue,items:[]},o.muscle,snap.at);
  const same=(a,b)=>!!a && !!b && JSON.stringify(a)===JSON.stringify(b);
  const gateSources=!!(context.sleep && context.fatigue && !intelligenceLighterUndatedFeeling(state) &&
    same(o.gate.sleep,intelligenceResponseSleep(state,snap.at)) &&
    same(o.gate.fatigue,intelligenceResponseFatigue(state,snap.at)));
  const output={muscle:o.muscle,matches:matches,gateSources:gateSources,items:[]};
  for(const key of ['target','donor']){
    const ref=shape[key], id=ref.before.id, historical=o.history[key];
    const current=currentUnit===o.unit && sessionLoadMatches(session,o.unit,false) ? intelligencePriorityHistory(state,id,snap.at,o.unit) : null;
    const historyOK=!!(current && JSON.stringify(current)===JSON.stringify(historical));
    const found=rows.filter(row=>row && row.id===id), ex=EX_BY_ID[id];
    const sets=found.length===1 ? intelligenceResponseSets(found[0],ex) : null;
    let comparison=null;
    if(historyOK && sets && intelligenceResponseSharedSets(sets,ex) && sets.every(intelligencePrioritySharedSet)){
      const base=current.baseline, same=sets.filter(st=>num(st.r)===base.r && num(st.w)>0 && Number.isFinite(num(st.w)));
      if(same.length) comparison={before:base,after:Math.max.apply(null,same.map(st=>num(st.w))),unit:o.unit};
    }
    output.items.push({id:id,before:ref.before.sets,planned:ref.chosen.planned,
      recorded:sets ? sets.length : null,historyOK:historyOK,comparison:comparison});
  }
  return output;
}

/* Opt-in prospective response observations. These are deliberately separate
   from readiness and recommendations: no association can override a safety
   signal. The context is what was in the log at the start, not a later
   reconstruction. Imported snapshots are data, not authenticated proof. */
const INTEL_RESPONSE_MIN_GROUP = 5;
const INTEL_RESPONSE_BASELINE_DAYS = 90;

function intelligenceResponseExercise(id){
  if(typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(EX_BY_ID,id)) return null;
  const ex=EX_BY_ID[id], spec=exLogSpec(ex);
  return spec.axis==='load' && spec.loadRole==='external' && intelligencePrimaryMuscle(ex) ? ex : null;
}
function intelligenceResponseId(record){
  return record && typeof record.id==='string' && record.id.trim() ? record.id : null;
}
function intelligenceResponseUnique(rows,id){
  if(!id || !Array.isArray(rows)) return null;
  const found=rows.filter(x=>intelligenceResponseId(x)===id);
  return found.length===1 ? found[0] : null;
}
/* Incomplete or uncommitted work makes the corresponding exposure unknown,
   rather than letting a partial imported row masquerade as a complete one. */
function intelligenceResponseSets(row,ex){
  if(!row || !Array.isArray(row.sets) || row.sets.some(st=>!st || typeof st!=='object' || Array.isArray(st))) return null;
  const out=[];
  for(const st of row.sets){
    if(['skipped','warmup','committed'].some(k=>st[k]!=null && typeof st[k]!=='boolean')) return null;
    if(st.skipped || st.warmup) continue;
    const malformed=['w','r','t','d','a','rir','rL','rR','tL','tR'].some(k=>{
      const v=st[k]; if(v==null || v==='') return false;
      return (typeof v!=='number' && typeof v!=='string') || (typeof v==='string' && !v.trim()) || !Number.isFinite(Number(v));
    });
    if(malformed || st.committed===false || !isSetComplete(st,ex)) return null;
    out.push(st);
  }
  return out;
}
/* A split-side summary can be the minimum of two different rep counts. Do not
   compare it as if it were an ordinary shared-rep external-load set. */
function intelligenceResponseSharedSets(sets,ex){
  return !!(sets && (!isUnilateral(ex) || !sets.some(st=>st.lrSplit===true ||
    ['rL','rR','tL','tR'].some(k=>st[k]!=null))));
}
function intelligenceResponseBest(sets,ex){
  if(!Array.isArray(sets) || !sets.length || !intelligenceResponseSharedSets(sets,ex)) return null;
  const best=bestSetScore(sets,ex,{}), st=best && best.set;
  const w=st && num(st.w), r=st && num(st.r), rir=st && num(st.rir);
  return w>0 && Number.isFinite(w) && Number.isSafeInteger(r) && r>0 &&
    (rir===null || (Number.isFinite(rir) && rir>=0)) ? {w:w,r:r,rir:rir} : null;
}
function intelligenceResponseSessions(state,at){
  return (Array.isArray(state && state.sessions) ? state.sessions : []).filter(x=>x &&
    (intelligenceDate(x.date) || (typeof x.date==='string' && /^\d+$/.test(x.date) && intelligenceDate(Number(x.date)))) &&
    Number(x.date)<=at).map(x=>typeof x.date==='number' ? x : Object.assign({},x,{date:Number(x.date)}));
}
function intelligenceResponseBaseline(state,id,at,unit){
  const ex=intelligenceResponseExercise(id);
  if(!ex || !['kg','lb'].includes(unit)) return null;
  const candidates=intelligenceResponseSessions(state,at).filter(sess=>
    Array.isArray(sess.exercises) && sess.exercises.some(row=>row && row.id===id &&
      (!Array.isArray(row.sets) || row.sets.some(st=>!st ||
        ['skipped','warmup','committed'].some(k=>st[k]!=null && typeof st[k]!=='boolean') ||
        (!st.skipped && !st.warmup)))));
  if(!candidates.length) return null;
  const latest=candidates.reduce((value,x)=>Math.max(value,x.date),0);
  const matches=candidates.filter(x=>x.date===latest), sess=matches[0], sourceId=intelligenceResponseId(sess);
  if(matches.length!==1 || !intelligenceResponseUnique(state.sessions,sourceId) ||
     latest>=at || at-latest>INTEL_RESPONSE_BASELINE_DAYS*INTEL_DAY ||
     !intelligenceSessionChronology(sess) || !sessionLoadMatches(sess,unit,false)) return null;
  const rows=sess.exercises.filter(row=>row && row.id===id);
  if(rows.length!==1) return null;
  const sets=intelligenceResponseSets(rows[0],ex), best=intelligenceResponseBest(sets,ex);
  return best ? {id:sourceId,date:latest,w:best.w,r:best.r,rir:best.rir} : null;
}
/* A compact non-security checksum detects later edits to the recorded
   seven-day inputs. It is not a signature or proof against crafted imports. */
function intelligenceResponseChecksum(value){
  const text=JSON.stringify(value); let a=2166136261, b=2246822519;
  for(let i=0;i<text.length;i++){
    const c=text.charCodeAt(i); a=Math.imul(a^c,16777619); b=Math.imul(b^c,3266489917);
  }
  return (a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');
}
function intelligenceResponseWork(state,muscle,at){
  if(!MUSCLES.includes(muscle) || !intelligenceDate(at)) return null;
  const sessions=intelligenceResponseSessions(state,at).filter(sess=>sess.date>=at-7*INTEL_DAY)
    .sort((a,b)=>a.date-b.date);
  const events=[], seen=new Set(); let count=0;
  for(const sess of sessions){
    if(!Array.isArray(sess.exercises)) return null;
    const before=events.length;
    for(const row of sess.exercises){
      if(!row || typeof row!=='object' || Array.isArray(row) || typeof row.id!=='string') return null;
      const known=Object.prototype.hasOwnProperty.call(EX_BY_ID,row.id), ex=known ? EX_BY_ID[row.id] : null;
      if(!ex){
        if(!Array.isArray(row.sets) || row.sets.some(st=>!st || typeof st!=='object' || Array.isArray(st) ||
          ['skipped','warmup'].some(k=>st[k]!=null && typeof st[k]!=='boolean') || (!st.skipped && !st.warmup))) return null;
        continue;
      }
      if(!intelligenceHasPrimaryMuscle(ex,muscle)) continue;
      const sets=intelligenceResponseSets(row,ex);
      if(!sets) return null;
      if(!sets.length) continue;
      if(sess.date>=at || !intelligenceSessionChronology(sess)) return null;
      count+=sets.length;
      events.push([sess.date,intelligenceResponseId(sess),row.id,sets.map(st=>
        [num(st.w),num(st.r),num(st.t),num(st.d),num(st.a),num(st.rir),st.lrSplit===true,
         num(st.rL),num(st.rR),num(st.tL),num(st.tR)])]);
    }
    if(events.length>before){
      if(seen.has(sess.date)) return null;
      seen.add(sess.date);
    }
  }
  return {sets:count,checksum:intelligenceResponseChecksum(events)};
}
function intelligenceResponseSleep(state,at){
  const list=Array.isArray(state && state.sleep) ? state.sleep : [];
  const blocks=list.map(row=>({row:row,range:sleepRange(row)})).filter(x=>x.range && x.range.end<at)
    .sort((a,b)=>b.range.end-a.range.end);
  if(!blocks.length) return null;
  const best=blocks[0], id=intelligenceResponseId(best.row);
  if(!intelligenceResponseUnique(list,id) || at-best.range.end>24*3600000 ||
     !(best.range.hours>0 && best.range.hours<=24)) return null;
  /* Overlapping blocks, including duplicates, cannot identify one episode. */
  if(blocks.slice(1).some(x=>x.range.start<best.range.end && x.range.end>best.range.start)) return null;
  return {id:id,start:best.range.start,end:best.range.end,hours:best.range.hours};
}
function intelligenceResponseFatigue(state,at){
  const list=Array.isArray(state && state.feelings) ? state.feelings : [];
  const rows=list.filter(f=>f && intelligenceDate(f.date) && f.date<at && at-f.date<=36*3600000)
    .sort((a,b)=>b.date-a.date);
  if(!rows.length || (rows[1] && rows[1].date===rows[0].date) || rows[0].fatigueChosen!==true ||
     !Number.isInteger(rows[0].fatigue) || rows[0].fatigue<0 || rows[0].fatigue>3) return null;
  const id=intelligenceResponseId(rows[0]);
  return intelligenceResponseUnique(list,id) ? {id:id,date:rows[0].date,level:rows[0].fatigue} : null;
}
function intelligenceResponseProtein(state,at){
  /* This is the preceding LOCAL CALENDAR day, not a biological day or a
     verified complete intake. Shift work and partial logs can matter. */
  const day=dateKey(addDays(startOfDay(at),-1)), list=intelligenceData(state).nutrition;
  const rows=list.filter(r=>r && r.day===day), row=rows[0], id=intelligenceResponseId(row);
  if(rows.length!==1 || !intelligenceResponseUnique(list,id) || intelligenceNutritionDay(row,at)!==day ||
     typeof row.protein!=='number' || !Number.isFinite(row.protein) || row.protein<0 || row.protein>INTEL_NUTRIENT_LIMITS.protein) return null;
  return {id:id,day:day,protein:row.protein};
}
function intelligenceResponseContext(state,plan,at){
  if(!intelligenceData(state).responseProfileEnabled || !intelligenceDate(at) || !validPlanSession(plan)) return null;
  const unit=state.profile && state.profile.unit;
  const ids=plan.exercises.map(item=>item.id), items=[];
  ids.forEach(id=>{
    const ex=intelligenceResponseExercise(id);
    if(!ex || ids.filter(x=>x===id).length!==1) return;
    const muscle=intelligencePrimaryMuscle(ex), baseline=intelligenceResponseBaseline(state,id,at,unit);
    if(!baseline) return;
    items.push({id:id,muscle:muscle,baseline:baseline,work:intelligenceResponseWork(state,muscle,at)});
  });
  /* Do not duplicate personal context if no planned exercise can possibly
     have a comparable subsequent outcome. */
  if(!items.length) return null;
  return {version:1,at:at,unit:['kg','lb'].includes(unit) ? unit : null,exerciseIds:ids,
    sleep:intelligenceResponseSleep(state,at),fatigue:intelligenceResponseFatigue(state,at),
    protein:intelligenceResponseProtein(state,at),items:items};
}
/* Resolve frozen optional values only while their original, uniquely
   identifiable sources still agree. Deleting or correcting an input does not
   silently replace what was available at the start. */
function intelligenceResponseContextValues(state,ctx,muscle,at){
  let sleep=null,fatigue=null,protein=null,work=null;
  const sl=ctx && ctx.sleep, sr=sl && intelligenceResponseUnique(state.sleep,sl.id);
  const range=sr && sleepRange(sr);
  if(range && Number.isFinite(sl.start) && Number.isFinite(sl.end) && Number.isFinite(sl.hours) &&
     range.start===sl.start && range.end===sl.end && range.hours===sl.hours &&
     sl.end<at && at-sl.end<=24*3600000 && sl.hours>0 && sl.hours<=24)
    sleep={id:sl.id,value:sl.hours,end:sl.end};
  const ft=ctx && ctx.fatigue, fr=ft && intelligenceResponseUnique(state.feelings,ft.id);
  if(fr && fr.fatigueChosen===true && intelligenceDate(ft.date) && ft.date<at && at-ft.date<=36*3600000 &&
     Number.isInteger(ft.level) && ft.level>=0 && ft.level<=3 && fr.date===ft.date && fr.fatigue===ft.level)
    fatigue={id:ft.id,value:ft.level,date:ft.date};
  const pr=ctx && ctx.protein, pn=pr && intelligenceResponseUnique(intelligenceData(state).nutrition,pr.id);
  if(pn && typeof pr.day==='string' && pr.day===dateKey(addDays(startOfDay(at),-1)) && pn.day===pr.day && typeof pr.protein==='number' &&
     Number.isFinite(pr.protein) && pr.protein>=0 && pr.protein<=INTEL_NUTRIENT_LIMITS.protein && pn.protein===pr.protein)
    protein={id:pr.id,value:pr.protein,day:pr.day};
  const wi=ctx && Array.isArray(ctx.items) ? ctx.items.filter(x=>x && x.muscle===muscle) : [];
  /* More than one planned movement may share this primary muscle. Each stores
     the same work snapshot; an inconsistent import must remain unknown. */
  const recorded=wi[0] && wi[0].work, actual=intelligenceResponseWork(state,muscle,at);
  if(recorded && actual && Number.isSafeInteger(recorded.sets) && recorded.sets>=0 &&
     typeof recorded.checksum==='string' && recorded.sets===actual.sets && recorded.checksum===actual.checksum &&
     wi.every(x=>x.work && x.work.sets===recorded.sets && x.work.checksum===recorded.checksum))
    work={value:recorded.sets};
  return {sleep:sleep,fatigue:fatigue,protein:protein,work:work};
}

/* Classify primary-muscle work as recorded, absent or unknown. A possible
   unknown row is never promoted to a confirmed exposure; an explicitly
   skipped/warm-up-only row is not working exposure. Secondary involvement is
   outside this particular seven-day primary-work observation. */
function intelligenceResponsePrimaryState(session,muscle){
  if(!session || !Array.isArray(session.exercises)) return 'unknown';
  let recorded=false;
  for(const row of session.exercises){
    if(!row || typeof row!=='object' || Array.isArray(row) || typeof row.id!=='string') return 'unknown';
    const ex=Object.prototype.hasOwnProperty.call(EX_BY_ID,row.id) ? EX_BY_ID[row.id] : null;
    if(ex && !intelligenceHasPrimaryMuscle(ex,muscle)) continue;
    if(ex){
      const sets=intelligenceResponseSets(row,ex);
      if(!sets) return 'unknown';
      if(sets.length) recorded=true;
    }else if(!Array.isArray(row.sets) || row.sets.some(st=>!st || typeof st!=='object' || Array.isArray(st) ||
      ['skipped','warmup','committed'].some(k=>st[k]!=null && typeof st[k]!=='boolean') || (!st.skipped && !st.warmup))) return 'unknown';
  }
  return recorded ? 'recorded' : 'none';
}

/* The already-captured seven-day work checksum is rechecked before deriving
   this interval. It is elapsed time from a workout's completion to the next
   workout's start, NOT a rest period, a set time or measured recovery. No new
   context is copied into old or new snapshots. Ambiguous chronology, an
   undated possible exposure, a changed source or an overlapping session
   withholds the interval. Secondary and unlogged work remain unknown. */
function intelligenceResponseInterval(state,session,muscle,at,work,observedAt){
  const list=state && state.sessions;
  if(!Array.isArray(list) || !session || !MUSCLES.includes(muscle) || !intelligenceDate(at) ||
     !intelligenceDate(observedAt) || observedAt<at || !work || !Number.isSafeInteger(work.value) || work.value<1) return null;
  const outcomeId=intelligenceResponseId(session), candidates=[];
  for(const row of list){
    const primary=intelligenceResponsePrimaryState(row,muscle);
    if(primary==='none') continue;
    const end=intelligenceSessionTime(row && row.date);
    if(!end) return null;
    /* A workout not yet completed at the requested as-of time is not a
       historical observation and cannot change the earlier analysis. */
    if(end>observedAt) continue;
    if(end>at){
      /* The outcome itself begins at the captured start. Other overlapping or
         unorderable later workouts might include work before that start. */
      if(intelligenceResponseId(row)===outcomeId && row.startedAt===at) continue;
      const began=intelligenceSessionTime(row.startedAt);
      if(!began || began>end || began<=at) return null;
      continue;
    }
    if(end===at) return null;
    if(end>=at-7*INTEL_DAY){
      if(primary!=='recorded') return null;
      candidates.push({row:row,date:end});
    }
  }
  candidates.sort((a,b)=>a.date-b.date);
  const latest=candidates[candidates.length-1];
  if(!latest) return null;
  const id=intelligenceResponseId(latest.row), began=intelligenceSessionTime(latest.row.startedAt);
  if(!id || intelligenceResponseUnique(list,id)!==latest.row || !began || began>=latest.date ||
     candidates.filter(x=>x.date===latest.date).length!==1 ||
     candidates.slice(0,-1).some(x=>x.date>began)) return null;
  return {id:id,date:latest.date,value:(at-latest.date)/3600000};
}

/* Read a local soreness report from the current source log, separately from
   the captured start context. It is the first eligible report strictly after
   the previous exercise workout, within 48 elapsed hours and strictly before
   the later workout starts. Entry time is not recorded: imports or edits can
   be retrospective and the report cannot be attributed to the workout. */
function intelligenceResponseSoreness(state,muscle,before,at){
  if(!MUSCLES.includes(muscle) || !intelligenceDate(before) || !intelligenceDate(at) || before>=at) return null;
  const list=intelligenceData(state).soreness;
  if(list.some(r=>r && r.muscle===muscle && (!intelligenceDate(r.date) || r.date===before))) return null;
  const rows=list.filter(r=>r && r.muscle===muscle && intelligenceDate(r.date) &&
    r.date>before && r.date<=before+2*INTEL_DAY && r.date<at).sort((a,b)=>a.date-b.date);
  const first=rows[0], id=intelligenceResponseId(first);
  if(!first || !intelligenceResponseUnique(list,id) || (rows[1] && rows[1].date===first.date) ||
     !Number.isInteger(first.level) || first.level<0 || first.level>3) return null;
  return {id:id,date:first.date,value:first.level};
}

function intelligenceResponseGroups(observations, factors){
  const names=Array.isArray(factors) ? factors : ['sleep','fatigue','work','protein'], result={};
  names.forEach(key=>{
    const usedSessions=new Set(), usedSources=new Set(), selected=[];
    observations.forEach(row=>{
      const context=row.context[key]; if(!context || !Number.isFinite(context.value)) return;
      /* The interval's source can be a third workout, not the baseline. Do
         not reuse it as another pair's baseline, outcome or interval source. */
      const dates=[row.before.date,row.date];
      if(key==='interval') dates.push(context.date);
      if(dates.some(date=>!intelligenceDate(date) || usedSessions.has(date)) ||
         (context.id && usedSources.has(context.id))) return;
      dates.forEach(date=>usedSessions.add(date));
      if(context.id) usedSources.add(context.id);
      selected.push(row);
    });
    /* Pick the most balanced observed cut without splitting equal values.
       The cut depends only on context, never on the outcome. Lower cuts win
       ties; one distinct value remains one group. */
    const values=selected.map(row=>row.context[key].value).sort((a,b)=>a-b);
    let split=values.length ? values[0] : null, imbalance=Infinity;
    for(let i=0;i<values.length-1;i++){
      if(values[i]===values[i+1]) continue;
      const difference=Math.abs((i+1)-(values.length-i-1));
      if(difference<imbalance){imbalance=difference;split=values[i];}
    }
    const low=split===null ? [] : selected.filter(row=>row.context[key].value<=split);
    const high=split===null ? [] : selected.filter(row=>row.context[key].value>split);
    const enough=low.length>=INTEL_RESPONSE_MIN_GROUP && high.length>=INTEL_RESPONSE_MIN_GROUP;
    result[key]={n:selected.length,split:split,low:low,high:high,enough:enough,
      lowMedian:enough ? intelligenceMedian(low.map(row=>row.change)) : null,
      highMedian:enough ? intelligenceMedian(high.map(row=>row.change)) : null};
  });
  return result;
}
function intelligenceResponseStudy(state,id,now){
  const s=state || {}, at=Number.isFinite(now) ? now : Date.now(), ex=intelligenceResponseExercise(id);
  if(!ex) return null;
  const unit=s.profile && s.profile.unit, all=intelligenceResponseSessions(s,at), observations=[];
  let excluded=0;
  all.forEach(sess=>{
    const snap=sess.decisionSnapshot, ctx=snap && snap.responseProfile;
    if(!ctx || !Array.isArray(ctx.items) || !ctx.items.some(x=>x && x.id===id)) return;
    const items=ctx.items.filter(x=>x && x.id===id), item=items[0];
    const ids=Array.isArray(ctx.exerciseIds) ? ctx.exerciseIds : [], current=Array.isArray(sess.exercises) ? sess.exercises : [];
    const before=item && item.baseline;
    const source=before && all.filter(x=>x.date===before.date && Array.isArray(x.exercises) && x.exercises.some(r=>r && r.id===id));
    const sourceRows=source && source.length===1 ? source[0].exercises.filter(r=>r && r.id===id) : [];
    const prior=sourceRows.length===1 && intelligenceResponseBest(intelligenceResponseSets(sourceRows[0],ex),ex);
    const rows=current.filter(r=>r && r.id===id), sets=rows.length===1 ? intelligenceResponseSets(rows[0],ex) : null;
    const valid=ctx.version===1 && intelligenceDate(ctx.at) && snap.at===ctx.at && sess.startedAt===ctx.at &&
      intelligenceDate(sess.date) && sess.date>ctx.at && ctx.at<=at && sess.date<=at &&
      intelligenceResponseUnique(s.sessions,intelligenceResponseId(sess)) &&
      snap.planId!=null && snap.planId===sess.planId && ['kg','lb'].includes(unit) &&
      ctx.unit===unit && snap.loadUnit===unit && sessionLoadMatches(sess,unit,false) &&
      all.filter(x=>x.startedAt===sess.startedAt).length===1 && all.filter(x=>x.date===sess.date).length===1 &&
      ids.length===current.length && ids.every((x,i)=>typeof x==='string' && current[i] && current[i].id===x) &&
      ids.filter(x=>x===id).length===1 && items.length===1 && item.muscle===intelligencePrimaryMuscle(ex) &&
      before && intelligenceDate(before.date) && before.date<ctx.at && ctx.at-before.date<=INTEL_RESPONSE_BASELINE_DAYS*INTEL_DAY &&
      intelligenceResponseUnique(s.sessions,before.id) && source && source.length===1 &&
      intelligenceResponseId(source[0])===before.id && sessionLoadMatches(source[0],unit,false) && intelligenceSessionChronology(source[0]) && prior &&
      prior.w===before.w && prior.r===before.r && prior.rir===before.rir && sets && sets.length &&
      intelligenceResponseSharedSets(sets,ex);
    if(!valid){excluded++;return;}
    const matched=sets.filter(st=>num(st.r)===before.r && num(st.w)>0 && Number.isFinite(num(st.w)));
    if(!matched.length){excluded++;return;}
    const w=matched.reduce((value,st)=>Math.max(value,num(st.w)),0), change=(w/before.w-1)*100;
    if(!Number.isFinite(change)){excluded++;return;}
    const context=intelligenceResponseContextValues(s,ctx,item.muscle,ctx.at);
    context.sequence=intelligenceSequencePrior(s,sess,id,at);
    context.interval=intelligenceResponseInterval(s,sess,item.muscle,ctx.at,context.work,at);
    context.soreness=intelligenceResponseSoreness(s,item.muscle,before.date,ctx.at);
    observations.push({date:sess.date,startedAt:ctx.at,before:before,after:{w:w,r:before.r},
      change:change,context:context});
  });
  observations.sort((a,b)=>a.date-b.date || a.startedAt-b.startedAt);
  return {id:id,muscle:intelligencePrimaryMuscle(ex),unit:unit,observations:observations,
    excluded:excluded,groups:intelligenceResponseGroups(observations),
    sequenceGroup:intelligenceResponseGroups(observations,['sequence']).sequence,
    recoveryGroups:intelligenceResponseGroups(observations,['interval','soreness']),minGroup:INTEL_RESPONSE_MIN_GROUP};
}

/* A prospective, optional review of an easier week for ONE loaded exercise.
   A signal is not a diagnosis, a biological fatigue measurement, or proof that
   a deload is needed. Existing stop/rest decisions always take precedence. */
const INTEL_LIGHTER_WEEK = 7*INTEL_DAY;
const INTEL_LIGHTER_FOLLOWUP = 28*INTEL_DAY;

function intelligenceLighterUnclear(session){
  return !Array.isArray(session.exercises) || session.exercises.some(e=>!e || typeof e!=='object' ||
    Array.isArray(e) || typeof e.id!=='string');
}
/* An undated relevant or unrecognisable row could be newer than any dated
   candidate; silently ignoring it would invent an ordering for the review. */
function intelligenceLighterUndated(state,id){
  const sessions=Array.isArray(state && state.sessions) ? state.sessions : [];
  return sessions.some(s=>s && (intelligenceLighterUnclear(s) || s.exercises.some(e=>e.id===id)) &&
    !(intelligenceDate(s.date) || (typeof s.date==='string' && /^\d+$/.test(s.date) && intelligenceDate(Number(s.date)))));
}
function intelligenceLighterHistory(state,id,at,unit){
  if(!intelligenceResponseExercise(id) || !intelligenceDate(at) || !['kg','lb'].includes(unit) ||
     intelligenceLighterUndated(state,id) || intelligenceResponseSessions(state,at).some(s=>
       s.date>=at-28*INTEL_DAY && s.date<at && intelligenceLighterUnclear(s))) return null;
  const samples=[]; let cursor=at, nextStart=null;
  for(let i=0;i<3;i++){
    const item=intelligenceResponseBaseline(state,id,cursor,unit);
    const source=item && intelligenceResponseUnique(state.sessions,item.id);
    /* A missing start time cannot prove that the exposure preceded the next
       window. Overlapping workouts and repeated local dates are ambiguous. */
    if(!item || !source || !intelligenceDate(source.startedAt) || source.startedAt>=item.date ||
       (nextStart!==null && item.date>nextStart)) return null;
    samples.unshift(item); cursor=item.date-1; nextStart=source.startedAt;
  }
  if(at-samples[0].date>28*INTEL_DAY || at-samples[2].date>14*INTEL_DAY ||
     new Set(samples.map(x=>dateKey(x.date))).size!==3 ||
     !samples.every(x=>x.r===samples[0].r) ||
     !(samples[0].w>samples[1].w && samples[1].w>samples[2].w) ||
     (samples[0].w-samples[2].w)/samples[0].w<0.05) return null;
  return samples;
}
function intelligenceLighterUndatedFeeling(state){
  return Array.isArray(state && state.feelings) && state.feelings.some(f=>f && f.fatigueChosen===true && !intelligenceDate(f.date));
}
function intelligenceLighterSignal(state,plan,now,knownDecision){
  const at=Number.isFinite(now) ? now : Date.now();
  if(!state || !validPlanSession(plan)) return {candidates:[],fatigue:null,blocked:true};
  const decision=knownDecision || decidePlan(state,plan,at);
  const blocked=!decision || decision.severity>=3;
  const fatigue=intelligenceLighterUndatedFeeling(state) ? null : intelligenceResponseFatigue(state,at);
  const result={candidates:[],fatigue:fatigue,blocked:blocked};
  if(!fatigue || fatigue.level<2) return result;
  const unit=state.profile && state.profile.unit, ids=plan.exercises.map(x=>x.id);
  ids.forEach(id=>{
    if(ids.filter(x=>x===id).length!==1) return;
    const samples=intelligenceLighterHistory(state,id,at,unit);
    if(samples) result.candidates.push({id:id,unit:unit,samples:samples});
  });
  return result;
}
/* Count only completed working sets of the chosen exercise, by workout finish
   time. A recorded zero is not proof that no other work was done. Unknown or
   ambiguous relevant rows make the count unavailable, not lower. */
function intelligenceLighterWork(state,id,from,to,now){
  const ex=intelligenceResponseExercise(id);
  if(!ex || !intelligenceDate(from) || !intelligenceDate(to) || !(from<to) || !Number.isFinite(now) ||
     intelligenceLighterUndated(state,id)) return null;
  const all=intelligenceResponseSessions(state,now), events=[]; let sets=0;
  for(const sess of all){
    if(sess.date<from || sess.date>=to) continue;
    if(intelligenceLighterUnclear(sess)) return null;
    const rows=sess.exercises.filter(row=>row.id===id);
    if(!rows.length) continue;
    if(rows.length!==1 || !intelligenceSessionChronology(sess)) return null;
    const done=intelligenceResponseSets(rows[0],ex);
    if(!done) return null;
    if(!done.length) continue;
    const sid=intelligenceResponseId(sess);
    if(!intelligenceResponseUnique(state.sessions,sid) || all.filter(x=>x.date===sess.date).length!==1) return null;
    sets+=done.length;
    events.push([sid,sess.date,sess.startedAt==null ? null : sess.startedAt,rows[0].sets]);
  }
  events.sort((a,b)=>a[1]-b[1]);
  /* Do not double-count two known-overlapping recordings as distinct work. */
  for(let i=1;i<events.length;i++) if(events[i][2]!=null && events[i-1][1]>Number(events[i][2])) return null;
  return {sets:sets,sessions:events.length,checksum:intelligenceResponseChecksum(events)};
}
function intelligenceLighterActive(state,now){
  const at=Number.isFinite(now) ? now : Date.now();
  return intelligenceData(state).lighterWeeks.find(r=>r && r.version===1 && intelligenceDate(r.startedAt) &&
    r.endAt===r.startedAt+INTEL_LIGHTER_WEEK && r.startedAt<=at && at<r.endAt) || null;
}
function intelligenceLighterCreate(state,plan,id,now){
  const at=Number.isFinite(now) ? now : Date.now();
  if(!intelligenceDate(at) || intelligenceLighterActive(state,at)) return null;
  const signal=intelligenceLighterSignal(state,plan,at), item=signal.candidates.find(x=>x.id===id);
  if(signal.blocked || !item || !signal.fatigue) return null;
  return {version:1,planId:plan.id,exerciseId:id,unit:item.unit,startedAt:at,endAt:at+INTEL_LIGHTER_WEEK,
    samples:item.samples.map(x=>Object.assign({},x)),fatigue:Object.assign({},signal.fatigue),
    priorWork:intelligenceLighterWork(state,id,at-INTEL_LIGHTER_WEEK,at,at)};
}
function intelligenceLighterOutcome(state,review,baseline,now){
  const ex=intelligenceResponseExercise(review.exerciseId), end=review.endAt;
  const all=intelligenceResponseSessions(state,now), limit=Math.min(now,end+INTEL_LIGHTER_FOLLOWUP);
  /* The first relevant workout is considered, even when it is incomplete or
     incompatible. Never skip it to pick a later, more favourable result. */
  const candidates=all.filter(sess=>sess.date>=end && sess.date<=limit && Array.isArray(sess.exercises) &&
    sess.exercises.some(row=>row && row.id===review.exerciseId &&
      (!Array.isArray(row.sets) || row.sets.some(st=>!st ||
        ['skipped','warmup','committed'].some(k=>st[k]!=null && typeof st[k]!=='boolean') ||
        (!st.skipped && !st.warmup))))).sort((a,b)=>a.date-b.date);
  /* An unrecognisable earlier session might contain this exercise; it must
     not be skipped to pick a later, potentially more favourable workout. */
  if(all.some(s=>s.date>=end && s.date<=limit && (!candidates.length || s.date<=candidates[0].date) &&
     intelligenceLighterUnclear(s))) return {status:'incompatible'};
  if(!candidates.length) return {status:now>end+INTEL_LIGHTER_FOLLOWUP ? 'none' : 'waiting'};
  const sess=candidates[0], rows=sess.exercises.filter(row=>row && row.id===review.exerciseId);
  if(!intelligenceResponseUnique(state.sessions,intelligenceResponseId(sess)) ||
     all.filter(x=>x.date===sess.date).length!==1 || !intelligenceDate(sess.startedAt) ||
     sess.startedAt<end || sess.startedAt>=sess.date || !sessionLoadMatches(sess,review.unit,false) || rows.length!==1)
    return {status:'incompatible'};
  const sets=intelligenceResponseSets(rows[0],ex);
  if(!sets || !sets.length || !intelligenceResponseSharedSets(sets,ex)) return {status:'incompatible'};
  const matches=sets.filter(st=>num(st.r)===baseline.r && num(st.w)>0 && Number.isFinite(num(st.w)));
  if(!matches.length) return {status:'incompatible'};
  const weight=matches.reduce((best,st)=>Math.max(best,num(st.w)),0), change=(weight/baseline.w-1)*100;
  if(!Number.isFinite(change)) return {status:'incompatible'};
  return {status:'available',date:sess.date,before:baseline,after:{w:weight,r:baseline.r},change:change};
}
function intelligenceLighterFeeling(state,review,now){
  const list=Array.isArray(state && state.feelings) ? state.feelings : [];
  if(intelligenceLighterUndatedFeeling(state)) return null;
  const rows=list.filter(x=>x && intelligenceDate(x.date) && x.date>=review.endAt &&
    x.date<=Math.min(now,review.endAt+INTEL_LIGHTER_WEEK) && x.fatigueChosen===true).sort((a,b)=>a.date-b.date);
  const first=rows[0], id=intelligenceResponseId(first);
  if(!first || !Number.isInteger(first.fatigue) || first.fatigue<0 || first.fatigue>3 ||
     !intelligenceResponseUnique(list,id) || list.filter(x=>x && x.date===first.date).length!==1) return null;
  return {id:id,date:first.date,level:first.fatigue};
}
function intelligenceLighterReport(state,review,now){
  const at=Number.isFinite(now) ? now : Date.now();
  if(!state || !Array.isArray(state.sessions) || !review || review.version!==1 || !intelligenceResponseExercise(review.exerciseId) ||
     !['kg','lb'].includes(review.unit) || !intelligenceDate(review.startedAt) ||
     review.startedAt>at || review.endAt!==review.startedAt+INTEL_LIGHTER_WEEK ||
     !Array.isArray(review.samples) || review.samples.length!==3 || !review.fatigue ||
     typeof review.fatigue!=='object' || Array.isArray(review.fatigue)) return null;
  const history=intelligenceLighterHistory(state,review.exerciseId,review.startedAt,review.unit);
  const feeling=intelligenceLighterUndatedFeeling(state) ? null : intelligenceResponseFatigue(state,review.startedAt);
  const sameSample=(a,b)=>!!a && !!b && a.id===b.id && a.date===b.date && a.w===b.w && a.r===b.r && a.rir===b.rir;
  const evidence=!!(state && state.profile && state.profile.unit===review.unit && history &&
    history.every((x,i)=>sameSample(x,review.samples[i])) && feeling && feeling.level>=2 &&
    feeling.id===review.fatigue.id && feeling.date===review.fatigue.date && feeling.level===review.fatigue.level);
  const currentPrior=intelligenceLighterWork(state,review.exerciseId,review.startedAt-INTEL_LIGHTER_WEEK,review.startedAt,at);
  const frozen=review.priorWork, prior=!!(frozen && currentPrior && frozen.sets===currentPrior.sets &&
    frozen.sessions===currentPrior.sessions && frozen.checksum===currentPrior.checksum) ? currentPrior : null;
  const finished=at>=review.endAt;
  return {evidence:evidence,finished:finished,prior:prior,
    during:finished ? intelligenceLighterWork(state,review.exerciseId,review.startedAt,review.endAt,at) : null,
    outcome:finished && evidence ? intelligenceLighterOutcome(state,review,history[2],at) : null,
    feeling:finished ? intelligenceLighterFeeling(state,review,at) : null};
}


/* A saved suggestion is data, not executable markup. Only use a unique,
   recognised exercise and finite values compatible with its logging mode.
   Missing old fields remain unknown rather than becoming a zero target. */
function intelligenceSessionTarget(snapshot,id,unit){
  const ex=typeof id==='string' && Object.prototype.hasOwnProperty.call(EX_BY_ID,id) ? EX_BY_ID[id] : null;
  if(!ex || !snapshot || snapshot.version!==1 || !['kg','lb'].includes(unit) ||
     snapshot.loadUnit!==unit || !Array.isArray(snapshot.exercises)) return null;
  const rows=snapshot.exercises.filter(x=>x && x.id===id), raw=rows[0], spec=exLogSpec(ex);
  const range=spec.axis==='time' ? 'time' : spec.axis==='distance' ? 'distance' : 'reps';
  if(rows.length!==1 || raw.unit!==unit || raw.mode!==spec.mode || raw.axis!==spec.axis || raw.rangeUnit!==range) return null;
  const fields=['load','assist','targetReps','targetTime','targetDistance'];
  if(fields.some(k=>raw[k]!=null && (typeof raw[k]!=='number' || !Number.isFinite(raw[k]) || raw[k]<0)) ||
     ['unitUnclear','unitAssumed'].some(k=>raw[k]!=null && typeof raw[k]!=='boolean') ||
     (raw.unitUnclear===true && (raw.load!=null || raw.assist!=null))) return null;
  const target=Object.assign({load:null,assist:null,targetReps:null,targetTime:null,targetDistance:null},raw);
  const key=target.rangeUnit==='time' ? 'targetTime' : target.rangeUnit==='distance' ? 'targetDistance' : 'targetReps';
  if(!(target[key]>0)) return null;
  return target;
}

/* A read-only timeline for one saved planned workout. The earlier snapshot
   does not prove prospective entry of an imported record. Later same-rep
   results are observations, never calibration, a recovery measure or proof
   that the recommendation caused them. */
function intelligenceSessionOutcome(state,session,now){
  const at=Number.isFinite(now) ? now : Date.now(), snap=session && session.decisionSnapshot;
  const id=intelligenceResponseId(session), unit=state && state.profile && state.profile.unit;
  const completed=intelligenceSessionTime(session && session.date), began=intelligenceSessionTime(session && session.startedAt);
  if(!state || !Array.isArray(state.sessions) || intelligenceResponseUnique(state.sessions,id)!==session ||
     !snap || snap.version!==1 || !intelligenceDate(snap.at) || snap.at!==began ||
     !completed || completed<=snap.at || completed>at ||
     typeof snap.planId!=='string' || !snap.planId.trim() || snap.planId!==session.planId ||
     !Array.isArray(snap.exercises) || !snap.exercises.length || snap.exercises.length>120 ||
     !Array.isArray(session.exercises) || !intelligenceRecordedSession(session)) return null;
  const result={status:['ready','modify','postpone','unknown'].includes(snap.status) ? snap.status : 'unknown',
    reasons:Array.isArray(snap.reasonKeys) ? snap.reasonKeys.filter(k=>typeof k==='string').slice(0,120) : [],
    unit:unit, items:[], extra:[], unknown:false, feeling:null};
  const seen=new Set(), plannedIds=new Set(snap.exercises.map(x=>x && x.id).filter(x=>typeof x==='string'));
  snap.exercises.forEach(item=>{
    const ex=item && typeof item.id==='string' && Object.prototype.hasOwnProperty.call(EX_BY_ID,item.id) ? EX_BY_ID[item.id] : null;
    if(!ex){result.unknown=true;return;}
    if(seen.has(item.id)) return;
    seen.add(item.id);
    const repeated=snap.exercises.filter(x=>x && x.id===item.id).length!==1;
    const rows=session.exercises.filter(x=>x && x.id===item.id);
    const sets=rows.length===1 ? intelligenceResponseSets(rows[0],ex) : null;
    const stateOfWork=repeated || rows.length>1 || (rows.length===1 && !sets) ? 'ambiguous' :
      !rows.length || !sets.length ? 'none' : 'recorded';
    const usesUnit=!!(sets && exerciseUsesRecordedLoad(ex,sets));
    const safeUnit=['kg','lb'].includes(unit) && (!usesUnit || sessionLoadMatches(session,unit,false));
    const row={id:item.id,planned:!repeated && Number.isSafeInteger(item.planned) && item.planned>0 && item.planned<=100 ? item.planned : null,
      target:!repeated && sessionLoadMatches(session,unit,false) ? intelligenceSessionTarget(snap,item.id,unit) : null,
      work:stateOfWork,sets:stateOfWork==='recorded' ? sets : [],unitOK:safeUnit,followup:null,nextTarget:null};
    const loaded=intelligenceResponseExercise(item.id);
    if(loaded && stateOfWork==='recorded'){
      const best=intelligenceResponseBest(sets,loaded);
      /* An overlapping or tied relevant workout has no reliable order. Do not
         silently skip it and select a later, potentially favourable result. */
      const overlap=intelligenceResponseSessions(state,at).some(other=>other.id!==id &&
        other.date>=began && other.date<=completed && (intelligenceLighterUnclear(other) ||
          other.exercises.some(x=>x && x.id===item.id && (!Array.isArray(x.sets) ||
            x.sets.some(st=>!st || ['skipped','warmup','committed'].some(k=>st[k]!=null && typeof st[k]!=='boolean') ||
              (!st.skipped && !st.warmup))))));
      if(!best || !safeUnit || !sessionLoadMatches(session,unit,false) || overlap || intelligenceLighterUndated(state,item.id))
        row.followup={status:'incompatible'};
      else{
        const baseline=Object.assign({date:completed},best);
        const window={exerciseId:item.id,unit:unit,endAt:completed+1};
        row.followup=intelligenceLighterOutcome(state,window,baseline,at);
        if(row.followup.status==='available'){
          const next=state.sessions.find(x=>x && (x.date===row.followup.date ||
            (typeof x.date==='string' && /^\d+$/.test(x.date) && Number(x.date)===row.followup.date)));
          const nextSnap=next && next.decisionSnapshot;
          if(nextSnap && nextSnap.at===next.startedAt && typeof next.planId==='string' && next.planId.trim() &&
             nextSnap.planId===next.planId) row.nextTarget=intelligenceSessionTarget(nextSnap,item.id,unit);
        }
      }
    }
    result.items.push(row);
  });
  session.exercises.forEach(row=>{
    if(!row || typeof row.id!=='string'){result.unknown=true;return;}
    if(plannedIds.has(row.id)) return;
    const ex=Object.prototype.hasOwnProperty.call(EX_BY_ID,row.id) ? EX_BY_ID[row.id] : null;
    if(!ex){result.unknown=true;return;}
    const count=session.exercises.filter(x=>x && x.id===row.id).length;
    const sets=count===1 ? intelligenceResponseSets(row,ex) : null;
    if(!sets || !sets.length){result.unknown=true;return;}
    const usesUnit=exerciseUsesRecordedLoad(ex,sets);
    result.extra.push({id:row.id,sets:sets,unitOK:['kg','lb'].includes(unit) && (!usesUnit || sessionLoadMatches(session,unit,false))});
  });
  const feeling=intelligenceLighterFeeling(state,{endAt:completed+1},at);
  if(feeling && feeling.date<=completed+2*INTEL_DAY) result.feeling=feeling;
  return result;
}

/* Record exactly what was suggested at the time the user started, not a
   hindsight recalculation from the workout they are about to complete. */
function intelligenceDecisionSnapshot(state, plan, now, recommendationSource){
  const at = Number.isFinite(now) ? now : Date.now();
  const model = trainingModel(state,at);
  const assessment = intelligencePlan(state,plan,at,model);
  const items = plan && Array.isArray(plan.exercises) ? plan.exercises : [];
  const responseProfile = intelligenceResponseContext(state,plan,at);
  return {version:1, at:at, planId:plan && plan.id || null, status:assessment.status,
    loadUnit:(state.profile && state.profile.unit) || null, nutritionDays14:model.nutritionDays14,
    ...(assessment.sequence ? {sequence:{version:1,items:assessment.sequence.items}} : {}),
    ...(responseProfile ? {responseProfile:responseProfile} : {}),
    reasonKeys:assessment.decision ? assessment.decision.reasons.map(r=>r.k) : [],
    missing:assessment.missing.slice(), exercises:items.map((item,i) => {
      /* Fewer time-option sets must not qualify an otherwise incomplete prior
         session for a heavier progression. Preserve the original set floor
         when computing targets, while recording the chosen count separately. */
      const source=recommendationSource && Array.isArray(recommendationSource.exercises) && recommendationSource.exercises[i];
      const reference=validPlanExercise(source) && item && source.id===item.id && source.sets>=item.sets &&
        source.rir===item.rir && JSON.stringify(source.reps)===JSON.stringify(item.reps) ? source : item;
      const r = item && typeof item.id==='string' && Object.prototype.hasOwnProperty.call(EX_BY_ID,item.id) ? recommend(state,item.id,at,reference) : null;
      if(!r) return null;
      return {id:item.id, rule:r.rule, axis:r.axis, kind:r.kind, mode:r.mode, rangeUnit:r.rangeUnit, unit:r.unit,
        load:r.load, assist:r.assist, targetReps:r.targetReps, targetTime:r.targetTime,
        targetDistance:r.targetDistance, planned:Number.isInteger(item.sets) && item.sets>0 ? item.sets : null,
        ...(r.unitUnclear ? {unitUnclear:true} : {}), ...(r.unitAssumed ? {unitAssumed:true} : {})};
    }).filter(Boolean)};
}

/* Saved forecasts are observations, not authenticated prospective records.
   Select the sample without consulting feedback or later workouts: earliest
   target first, then earliest creation, at least 24 elapsed hours apart. This
   prevents repeated forecasts near one target from becoming repeated evidence.
   Exact creation/target ties, duplicate IDs and malformed sources are withheld. */
const INTEL_FORECAST_STATES = ['ready','modify','postpone'];
function intelligenceForecastTime(value){
  return intelligenceDate(value) && Number.isFinite(new Date(value).getTime());
}
function intelligenceForecastMetadata(f){
  return !!(f && f.version===1 && intelligenceForecastTime(f.madeAt) && intelligenceForecastTime(f.forAt) &&
    f.madeAt<f.forAt && f.forAt-f.madeAt<=7*INTEL_DAY && INTEL_FORECAST_STATES.includes(f.status) &&
    f.relevantHistory===true && f.loggedSleep===true && typeof f.planId==='string' && !!f.planId.trim() &&
    Array.isArray(f.exerciseIds) && f.exerciseIds.length>0 && f.exerciseIds.length<=120 &&
    f.exerciseIds.every(id=>typeof id==='string' && Object.prototype.hasOwnProperty.call(EX_BY_ID,id)));
}
function intelligenceForecastReported(f,at){
  return intelligenceForecastMetadata(f) && INTEL_FORECAST_STATES.includes(f.outcome) &&
    intelligenceForecastTime(f.reviewedAt) && f.forAt<=f.reviewedAt && f.reviewedAt<=at ? f.outcome : null;
}
function intelligenceForecastCohort(state,now){
  const at=Number.isFinite(now) ? now : Date.now(), all=intelligenceData(state).forecasts;
  /* A future-created import cannot change an earlier as-of sample. */
  const visible=all.filter(f=>!f || !intelligenceForecastTime(f.madeAt) || f.madeAt<=at);
  const ids=new Map();
  visible.forEach(f=>{const id=intelligenceResponseId(f);if(id) ids.set(id,(ids.get(id)||0)+1);});
  const candidates=visible.filter(f=>intelligenceForecastMetadata(f) && f.madeAt<=at &&
    ids.get(intelligenceResponseId(f))===1).slice().sort((a,b)=>a.forAt-b.forAt || a.madeAt-b.madeAt);
  const selected=[]; let withheld=visible.length-candidates.length, last=null;
  for(let i=0;i<candidates.length;i++){
    const f=candidates[i];
    if(last!==null && f.forAt-last<INTEL_DAY){withheld++;continue;}
    let end=i+1;
    while(end<candidates.length && candidates[end].forAt===f.forAt && candidates[end].madeAt===f.madeAt) end++;
    last=f.forAt;
    if(end-i>1){withheld+=end-i;i=end-1;continue;}
    selected.push(f);
  }
  const due=selected.filter(f=>f.forAt<=at);
  return {selected:selected,due:due,pending:selected.length-due.length,withheld:withheld,visible:visible.length};
}

/* A forecast is a transparent extrapolation of the current heuristic, never an
   observed recovery. Do not call it ready when neither relevant history nor
   recent logged sleep exists. Reviewed user feedback can only make a future
   forecast more cautious, not override a safety warning. */
function intelligenceForecast(state, plan, now, target){
  const at = Number.isFinite(now) ? now : Date.now();
  if(!Number.isFinite(target) || target <= at || target > at+7*INTEL_DAY || !validPlanSession(plan)) return null;
  const current = trainingModel(state,at), actualPlan = intelligencePlan(state,plan,at,current);
  if(!actualPlan.decision) return null;
  const hasHistory = !actualPlan.missing.includes('plan') && actualPlan.muscles.length > 0 &&
    actualPlan.muscles.every(x => x.last !== null);
  const hasSleep = current.sleep.source === 'logged';
  let status = 'unknown', reasonKeys = [];
  if(hasHistory && hasSleep){
    /* Keep explicitly planned future shifts, but never use future sessions,
       sleep or feelings as if they had happened when the forecast was made. */
    const data = intelligenceData(state), context = Object.assign({},data.context);
    if(intelligenceDate(context.updatedAt) && context.updatedAt > at) Object.keys(context).forEach(k=>delete context[k]);
    if(intelligenceDate(context.ageAt) && context.ageAt > at) delete context.age;
    if(intelligenceDate(context.stressAt) && context.stressAt > at) delete context.stress;
    const frozen = Object.assign({},state,{
      sessions:current.sessions,
      sleep:(Array.isArray(state.sleep) ? state.sleep : []).filter(x => { const r=sleepRange(x); return r && r.end <= at; }),
      feelings:(Array.isArray(state.feelings) ? state.feelings : []).filter(x=>x && intelligenceDate(x.date) && x.date<=at),
      intelligence:Object.assign({},state.intelligence || {},{context:context,
        soreness:data.soreness.filter(x=>x && intelligenceDate(x.date) && x.date<=at),
        nutrition:data.nutrition.filter(x=>intelligenceNutritionDay(x,at))})
    });
    const extrapolated = intelligencePlan(frozen,plan,target);
    status = extrapolated.status;
    reasonKeys = extrapolated.decision ? extrapolated.decision.reasons.map(r=>r.k) : [];
  }
  /* Never assume that a current hard-stop symptom or severe local soreness
     will resolve just because its reporting window expires in the future. */
  const currentSafety = actualPlan.decision.state === 'stop' || actualPlan.muscles.some(x=>x.soreness === 3);
  if(currentSafety && status !== 'unknown'){
    status = 'postpone';
    if(reasonKeys.indexOf('currentSafety') < 0) reasonKeys.push('currentSafety');
  }
  const feedback = intelligenceForecastCohort(state,at).due.filter(f=>f.status==='ready' && intelligenceForecastReported(f,at));
  const mismatches = feedback.filter(f => f.outcome !== 'ready').length;
  const cautious = feedback.length >= 5 && mismatches >= 3;
  if(cautious && status === 'ready') status = 'modify';
  return {version:1, madeAt:at, forAt:target, planId:plan.id || null,
    exerciseIds:(plan.exercises || []).map(x=>x && x.id).filter(id=>id && EX_BY_ID[id]),
    status:status, reasonKeys:reasonKeys, relevantHistory:hasHistory, loggedSleep:hasSleep,
    priorReviews:feedback.length, priorReadyMismatches:mismatches, cautiousFromFeedback:cautious, currentSafety:currentSafety,
    limitations:['modelNotMeasurement','noFutureInputs','notValidated']};
}
/* A nearby workout is only a possible match, not proof it was the forecasted
   session. Do not choose the nearest from several, guess between duplicated
   identities or expose a future-target outcome. Imported snapshots are not
   authenticated; digit-string workout dates are read without rewriting them. */
function intelligenceForecastSession(state, forecast, now){
  const at=Number.isFinite(now) ? now : Date.now(), saved=intelligenceData(state).forecasts;
  const visible=saved.filter(f=>!f || !intelligenceForecastTime(f.madeAt) || f.madeAt<=at);
  if(!intelligenceForecastMetadata(forecast) || forecast.forAt>at ||
     (saved.includes(forecast) && intelligenceResponseUnique(visible,intelligenceResponseId(forecast))!==forecast)) return null;
  const rows=Array.isArray(state && state.sessions) ? state.sessions : [];
  const known=rows.filter(s=>{const end=intelligenceSessionTime(s && s.date);return !end || !intelligenceForecastTime(end) || end<=at;});
  const low=forecast.forAt-12*3600000, high=forecast.forAt+12*3600000;
  const matches=known.filter(s=>{
    const began=intelligenceSessionTime(s && s.startedAt), end=intelligenceSessionTime(s && s.date);
    if(!s || s.planId!==forecast.planId || !intelligenceForecastTime(began) || !intelligenceForecastTime(end) ||
       began<forecast.madeAt || began<low || began>high || end<=began || end>at) return false;
    const snap=s.decisionSnapshot, items=snap && snap.exercises;
    return !!(snap && snap.version===1 && snap.planId===forecast.planId && snap.at===began &&
      Array.isArray(items) && items.length===forecast.exerciseIds.length &&
      items.every((item,i)=>item && item.id===forecast.exerciseIds[i]) && intelligenceRecordedSession(s));
  });
  if(matches.length!==1) return null;
  const one=matches[0], id=intelligenceResponseId(one), began=intelligenceSessionTime(one.startedAt), end=intelligenceSessionTime(one.date);
  if(intelligenceResponseUnique(known,id)!==one || known.some(s=>s && s!==one &&
     (intelligenceSessionTime(s.startedAt)===began || intelligenceSessionTime(s.date)===end))) return null;
  return one;
}

/* The first explicit, uniquely identifiable post-target fatigue report is
   separate context. Missing/ambiguous reports remain unknown; the timestamp
   can have been edited or backdated and does not establish cause or recovery. */
function intelligenceForecastFeeling(state, forecast, now){
  const at=Number.isFinite(now) ? now : Date.now(), saved=intelligenceData(state).forecasts;
  const visible=saved.filter(f=>!f || !intelligenceForecastTime(f.madeAt) || f.madeAt<=at);
  if(!intelligenceForecastMetadata(forecast) || forecast.forAt>at ||
     (saved.includes(forecast) && intelligenceResponseUnique(visible,intelligenceResponseId(forecast))!==forecast)) return null;
  const all=Array.isArray(state && state.feelings) ? state.feelings : [];
  const known=all.filter(f=>!f || !intelligenceForecastTime(f.date) || f.date<=at);
  if(known.some(f=>f && !intelligenceForecastTime(f.date) &&
    (f.fatigueChosen===true || intelligenceReportedFatigue(f)))) return null;
  const rows=known.filter(f=>f && intelligenceForecastTime(f.date) && f.date>=forecast.forAt &&
    f.date<=forecast.forAt+36*3600000 && (f.fatigueChosen===true || intelligenceReportedFatigue(f)))
    .slice().sort((a,b)=>a.date-b.date);
  const first=rows[0], id=intelligenceResponseId(first);
  return first && intelligenceReportedFatigue(first) && intelligenceResponseUnique(known,id)===first &&
    (!rows[1] || rows[1].date!==first.date) ? first : null;
}

/* Counts are descriptive, never accuracy. Each selected forecast keeps its
   original status; start decisions, self-reports and fatigue remain distinct.
   One workout or fatigue source cannot inflate the summary by being reused. */
function intelligenceForecastEvaluation(state,now){
  const at=Number.isFinite(now) ? now : Date.now(), cohort=intelligenceForecastCohort(state,at);
  const byStatus={}, usedSessions=new Set(), usedFeelings=new Set();
  INTEL_FORECAST_STATES.forEach(status=>{byStatus[status]={due:0,reported:0,
    reports:{ready:0,modify:0,postpone:0},sessions:0,starts:{ready:0,modify:0,postpone:0,unknown:0},
    feelings:0,fatigue:[0,0,0,0]};});
  let reported=0,sessions=0,feelings=0;
  cohort.due.forEach(f=>{
    const row=byStatus[f.status], outcome=intelligenceForecastReported(f,at);
    row.due++;
    if(outcome){row.reported++;row.reports[outcome]++;reported++;}
    const session=intelligenceForecastSession(state,f,at), sid=intelligenceResponseId(session);
    if(session && !usedSessions.has(sid)){
      usedSessions.add(sid);row.sessions++;sessions++;
      const status=session.decisionSnapshot.status;
      row.starts[INTEL_FORECAST_STATES.includes(status) ? status : 'unknown']++;
    }
    const feeling=intelligenceForecastFeeling(state,f,at), fid=intelligenceResponseId(feeling);
    if(feeling && !usedFeelings.has(fid)){
      usedFeelings.add(fid);row.feelings++;feelings++;row.fatigue[feeling.fatigue]++;
    }
  });
  return {visible:cohort.visible,selected:cohort.selected.length,due:cohort.due.length,pending:cohort.pending,
    withheld:cohort.withheld,reported:reported,missing:cohort.due.length-reported,
    sessions:sessions,feelings:feelings,byStatus:byStatus};
}

/* Personal experiments are observational comparisons, not trials. A report
   needs three separate comparable exercise exposures in each period. */
function intelligenceExperiment(state, experiment, now, model){
  const at = Number.isFinite(now) ? now : Date.now();
  if(!experiment || !EX_BY_ID[experiment.exerciseId] || !intelligenceDate(experiment.baselineAt) ||
     !intelligenceDate(experiment.changeAt) || !intelligenceDate(experiment.endAt) ||
     !(experiment.baselineAt < experiment.changeAt && experiment.changeAt < experiment.endAt)) return null;
  const m = model || trainingModel(state,at), rows = m.exercises[experiment.exerciseId] || [];
  const before = rows.filter(r=>r.date >= experiment.baselineAt && r.date < experiment.changeAt);
  const after = rows.filter(r=>r.date >= experiment.changeAt && r.date <= Math.min(at,experiment.endAt));
  const combined = before.concat(after), vals = intelligenceComparable(combined,EX_BY_ID[experiment.exerciseId],m.profile);
  const enough = before.length >= 3 && after.length >= 3 && !!vals;
  let direction = null;
  if(enough){
    const a = vals.slice(0,before.length).sort((x,y)=>x-y);
    const b = vals.slice(before.length).sort((x,y)=>x-y);
    const median = v => v.length%2 ? v[(v.length-1)/2] : (v[v.length/2-1]+v[v.length/2])/2;
    const first = median(a), second = median(b);
    direction = second > first ? 'up' : second < first ? 'down' : 'flat';
  }
  return {before:before.length, after:after.length, direction:direction, enough:enough,
    finished:at >= experiment.endAt,
    retrospective:intelligenceDate(experiment.createdAt) && experiment.createdAt <= at
      ? experiment.createdAt > experiment.changeAt : null,
    limitations:['observational','otherVariables','performanceNotGrowth']};
}

/* Optional schedule reflection. A training day is a frozen, wake-anchored
   interval; it is not a claim about sleep, biological recovery or attendance.
   Completed entries are grouped by their recorded completion time, not by an
   inferred date of entry. Ambiguous sources are withheld rather than counted. */
function intelligenceScheduleAnchor(state){
  const h=state && state.profile && state.profile.usualWake;
  return typeof h==='number' && Number.isFinite(h) && h>=0 && h<24 ? h : 7;
}
function intelligenceScheduleSetting(state){
  const n=state && state.profile && state.profile.daysPerWeek;
  return Number.isInteger(n) && n>=1 && n<=7 ? n : null;
}
function intelligenceScheduleBoundaries(bounds){
  return Array.isArray(bounds) && bounds.length>=2 && bounds.length<=29 &&
    bounds.every(x=>intelligenceForecastTime(x)) && bounds.slice(1).every((x,i)=>
      x-bounds[i]>=20*3600000 && x-bounds[i]<=28*3600000);
}
function intelligenceScheduleOverlap(a,b){
  if(a.end===b.end) return true;
  if(a.start && b.start) return a.start<b.end && b.start<a.end;
  if(a.start) return b.end>a.start && b.end<a.end;
  if(b.start) return a.end>b.start && a.end<b.end;
  return false;
}
function intelligenceScheduleDays(state,bounds,now,prospectiveAfter){
  const at=Number.isFinite(now) ? now : Date.now();
  if(!intelligenceScheduleBoundaries(bounds)) return null;
  const sessions=state && Array.isArray(state.sessions) ? state.sessions : [];
  /* Future completions cannot create an as-of duplicate or overlap. An
     undated source is retained as possible ambiguity, never placed in a day. */
  const visible=sessions.filter(r=>{const end=intelligenceSessionTime(r && r.date);return !end || end<=at;});
  const idCounts=new Map();
  visible.forEach(r=>{const id=intelligenceResponseId(r);if(id) idCounts.set(id,(idCounts.get(id)||0)+1);});
  const entries=visible.map(r=>{
    const end=intelligenceSessionTime(r && r.date), rawStart=r && r.startedAt;
    const began=intelligenceSessionTime(rawStart);
    return {row:r,end:end,start:began && end && began<end ? began : null,
      badStart:rawStart!=null && (!began || (end && began>end))};
  });
  const days=bounds.slice(0,-1).map((start,i)=>({start:start,end:bounds[i+1],count:0,ambiguous:0}));
  entries.forEach(entry=>{
    if(!entry.end || entry.end<bounds[0] || entry.end>=bounds[bounds.length-1]) return;
    const day=days.find(d=>entry.end>=d.start && entry.end<d.end);
    if(!day) return;
    const row=entry.row, recorded=intelligenceRecordedSession(row);
    if(!recorded){
      /* An empty shell is not a workout. Unknown or incomplete rows may hide
         work, but they cannot establish a recorded training day either. */
      if(row && (!Array.isArray(row.exercises) || row.exercises.length)) day.ambiguous++;
      return;
    }
    const id=intelligenceResponseId(row);
    /* For a saved intention, a completion alone cannot establish that the
       workout started after the intention. Legacy start=end migration is
       useful for descriptive history but cannot establish this chronology. */
    const prospectiveUnknown=intelligenceDate(prospectiveAfter) && (!entry.start || entry.start<prospectiveAfter);
    const ambiguous=!id || idCounts.get(id)!==1 || entry.badStart || prospectiveUnknown || entries.some(other=>
      other!==entry && other.end && intelligenceScheduleOverlap(entry,other));
    if(ambiguous) day.ambiguous++;
    else day.count++;
  });
  const unplaced=entries.some(e=>!e.end && e.row &&
    (!Array.isArray(e.row.exercises) || e.row.exercises.length>0));
  return {days:days, recorded:days.filter(d=>d.count>0).length,
    ambiguous:days.filter(d=>d.ambiguous>0).length,unplaced:unplaced};
}
function intelligenceScheduleRecent(state,now){
  const at=Number.isFinite(now) ? now : Date.now(), anchor=intelligenceScheduleAnchor(state);
  const today=bioDayStart(at,anchor), bounds=[];
  for(let i=-6;i<=1;i++) bounds.push(bioDayOffset(today,i,anchor));
  return intelligenceScheduleDays(state,bounds,at);
}
function intelligenceScheduleHistory(state,now){
  const at=Number.isFinite(now) ? now : Date.now(), anchor=intelligenceScheduleAnchor(state);
  const today=bioDayStart(at,anchor), bounds=[];
  for(let i=-28;i<=0;i++) bounds.push(bioDayOffset(today,i,anchor));
  const data=intelligenceScheduleDays(state,bounds,at);
  if(!data) return null;
  const weeks=[];
  for(let i=0;i<4;i++){
    const slots=data.days.slice(i*7,i*7+7);
    weeks.push({start:bounds[i*7],end:bounds[i*7+7],recorded:slots.filter(d=>d.count>0).length,
      ambiguous:slots.filter(d=>d.ambiguous>0).length});
  }
  return {anchor:anchor,weeks:weeks,unplaced:data.unplaced};
}
function intelligenceScheduleNext(state,now){
  const at=Number.isFinite(now) ? now : Date.now(), anchor=intelligenceScheduleAnchor(state);
  const today=bioDayStart(at,anchor), bounds=[];
  for(let i=1;i<=8;i++) bounds.push(bioDayOffset(today,i,anchor));
  return intelligenceScheduleBoundaries(bounds) && bounds[0]>at ? bounds : null;
}
/* datetime-local shifts contain no offset. During a fall-back hour the same
   wall-clock time can denote two instants, so do not silently pick one for an
   availability summary. Check the actual resolved end too: legacy overnight
   records may move it onto the next local calendar day. */
function intelligenceScheduleRepeatedTime(ms){
  const d=new Date(ms), offset=d.getTimezoneOffset();
  if(!Number.isFinite(d.getTime()) || !Number.isFinite(offset)) return true;
  const same=x=>x.getFullYear()===d.getFullYear() && x.getMonth()===d.getMonth() && x.getDate()===d.getDate() &&
    x.getHours()===d.getHours() && x.getMinutes()===d.getMinutes() && x.getSeconds()===d.getSeconds() &&
    x.getMilliseconds()===d.getMilliseconds();
  const offsets=[-2,-1,1,2].map(n=>new Date(ms+n*INTEL_DAY).getTimezoneOffset());
  return offsets.some(o=>Number.isFinite(o) && o!==offset && same(new Date(ms+(o-offset)*60000)));
}
function intelligenceScheduleShifts(state,bounds){
  if(!intelligenceScheduleBoundaries(bounds)) return null;
  const rows=state && Array.isArray(state.shifts) ? state.shifts : [];
  const ranges=rows.map(row=>{const r=shiftRange(row);
    return r && !intelligenceScheduleRepeatedTime(r.start) && !intelligenceScheduleRepeatedTime(r.end) ? r : null;});
  const usable=ranges.filter(Boolean);
  const days=bounds.slice(0,-1).map((start,i)=>usable.some(r=>r.start<bounds[i+1] && r.end>start));
  return {days:days.filter(Boolean).length,unplaced:ranges.some(r=>!r)};
}
function intelligenceScheduleMetadata(r){
  return !!(r && r.version===1 && intelligenceForecastTime(r.madeAt) &&
    typeof r.zone==='string' && r.zone.length<=100 && typeof r.anchor==='number' &&
    Number.isFinite(r.anchor) && r.anchor>=0 && r.anchor<24 &&
    Number.isInteger(r.availableDays) && r.availableDays>=0 && r.availableDays<=7 &&
    Number.isInteger(r.intendedDays) && r.intendedDays>=0 && r.intendedDays<=r.availableDays &&
    Array.isArray(r.boundaries) && r.boundaries.length===8 && intelligenceScheduleBoundaries(r.boundaries) &&
    r.madeAt<r.boundaries[0] && r.boundaries[0]-r.madeAt<=28*3600000);
}
function intelligenceScheduleConflict(state,bounds){
  const rows=intelligenceData(state).scheduleReviews;
  if(rows.length>=52) return 'limit';
  if(rows.some(r=>!intelligenceScheduleMetadata(r))) return 'invalid';
  return rows.some(r=>r.boundaries[0]<bounds[7] && r.boundaries[7]>bounds[0]) ? 'overlap' : null;
}
function intelligenceScheduleCreate(state,available,intended,now){
  const at=Number.isFinite(now) ? now : Date.now(), bounds=intelligenceScheduleNext(state,at);
  if(!bounds || !Number.isInteger(available) || available<0 || available>7 ||
     !Number.isInteger(intended) || intended<0 || intended>available || intelligenceScheduleConflict(state,bounds)) return null;
  let zone='';
  try{zone=Intl.DateTimeFormat().resolvedOptions().timeZone || '';}catch(e){}
  if(typeof zone!=='string' || zone.length>100) zone='';
  return {version:1,madeAt:at,anchor:intelligenceScheduleAnchor(state),zone:zone,
    availableDays:available,intendedDays:intended,boundaries:bounds};
}
function intelligenceScheduleReport(state,review,now){
  const at=Number.isFinite(now) ? now : Date.now(), all=intelligenceData(state).scheduleReviews;
  if(!intelligenceScheduleMetadata(review) || review.madeAt>at) return null;
  const visible=all.filter(r=>!r || !intelligenceForecastTime(r.madeAt) || r.madeAt<=at);
  const id=intelligenceResponseId(review), unique=intelligenceResponseUnique(visible,id)===review;
  /* An unplaceable imported intention may overlap any review; preserve it and
     withhold comparisons until the ambiguity is resolved by the user. */
  if(!unique || visible.some(r=>!intelligenceScheduleMetadata(r)) || visible.some(r=>r!==review &&
    r.boundaries[0]<review.boundaries[7] && r.boundaries[7]>review.boundaries[0])) return {status:'ambiguous'};
  if(at<review.boundaries[0]) return {status:'pending'};
  const observed=intelligenceScheduleDays(state,review.boundaries,at,review.madeAt);
  return observed ? {status:at>=review.boundaries[7] ? 'finished' : 'ongoing',
    recorded:observed.recorded,ambiguous:observed.ambiguous,unplaced:observed.unplaced,days:observed.days} : null;
}
/* Optional context for the planned-session disclosure, never an input to the
   safety decision or an instruction to train. Do not choose between overlaps. */
function intelligenceScheduleCurrent(state,now){
  const at=Number.isFinite(now) ? now : Date.now(), rows=intelligenceData(state).scheduleReviews;
  const active=rows.filter(r=>intelligenceScheduleMetadata(r) && r.madeAt<=at &&
    r.boundaries[0]<=at && at<r.boundaries[7]);
  if(active.length!==1) return null;
  const r=active[0], out=intelligenceScheduleReport(state,r,at);
  return out && out.status==='ongoing' ? {availableDays:r.availableDays,intendedDays:r.intendedDays,
    recorded:out.recorded,ambiguous:out.ambiguous,unplaced:out.unplaced,end:r.boundaries[7]} : null;
}

/* This registry is an implementation map, not a claim of clinical or
   predictive validity. Findings remain observations or hypotheses. */
function intelligenceFindings(state, now, plan){
  const m = trainingModel(state,now), planned = plan ? intelligencePlan(state,plan,m.at,m) : null;
  const trends = Object.entries(m.trends).filter(([,x])=>x.comparable);
  const decline = trends.filter(([,x])=>x.declining).map(([id])=>id);
  const plateau = trends.filter(([,x])=>x.plateau).map(([id])=>id);
  const trained = Object.keys(m.muscles).filter(id=>m.muscles[id].last !== null);
  return {model:m, plan:planned, decline:decline, plateau:plateau, trainedMuscles:trained,
    evidence:{volume:['schoenfeld-2016-volume'], progression:['acsm-2009-progression'],
      sleep:['watson-2015-sleep']}};
}
