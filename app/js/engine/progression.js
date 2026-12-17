/* ============================================================================
   ANCESTOR — Progressive overload engine

   DETERMINISTIC. Same history, plan and evaluation time -> same recommendation.
   No randomness or generative model. Time alone never earns an increase; a
   long gap can trigger a conservative re-entry.

   Ten explicit rules (see RULES below). Every recommendation carries the
   reasons that produced it so the interface can explain itself.

   MODE-AWARE. A barbell press progresses by load, a plank by seconds held,
   an assisted pull-up by reducing assistance, a carry by distance. Applying
   one formula to all of them is how the app ended up telling people to add
   2.5 kg to a dead hang. The axis comes from exLogSpec(), never from the
   screen and never from a guess.
   ========================================================================== */

/* Estimated one-rep-max proxy (Epley). Used only as a TREND signal.
   It is an estimate, never presented as a measured maximum. */
function e1rm(w, r){ return (+w||0) * (1 + (+r||0)/30); }

/* Best comparable effort in a set list. `ex` is required for a truthful
   score: without it a 40-second plank scores zero and any trend built on it
   is fiction. When ex is omitted the sets are scored as load x reps, which
   is the only thing that can be assumed about an untyped record. */
function sessionScore(sets, ex, profile){
  if(ex) {
    const b = bestSetScore(workingSets(sets), ex, profile || (getState ? getState().profile : null));
    return b ? b.score : 0;
  }
  let best = 0;
  (sets||[]).forEach(s => { if(s && !s.skipped) best = Math.max(best, e1rm(s.w, s.r)); });
  return best;
}

const RULES = [
  'R1  Establish a baseline on the first exposure to an exercise.',
  'R2  Build repetitions within the target range at the current load.',
  'R3  Increase only when the planned working sets reach the target range at a consistent load and any recorded effort meets the target.',
  'R4  Hold the variable when the increase has not been earned.',
  'R5  Reduce the variable when the best recorded result falls below the target range; technique is not assessed.',
  'R6  A missed or delayed session never triggers an increase.',
  'R7  Repeated stagnation is flagged, not punished with more weight.',
  'R8  An easier target follows two consecutive declines in comparable results.',
  'R9  Progress is tracked across weeks and months, not session to session.',
  'R10 Every change is explained in the interface.'
];

/* Round a load to something that exists in a real gym. */
function roundLoad(w, ex, unit){
  if(w === null || w === undefined || !isFinite(w)) return null;
  const stepKg = (ex && ex.equip === 'dumbbell') ? 2 : 2.5;
  const stepLb = 5;
  const step = (unit === 'lb') ? stepLb : stepKg;
  const rounded = Math.round(w/step)*step;
  return Math.max(0, Math.round(rounded*100)/100);
}

/* Same, but always DOWN to the next load that actually exists. Rounding to
   nearest meant a reduction could land back on the load it was trying to
   reduce from: 2.5 kg minus 7.5% is 2.31 kg, which rounds straight back to
   2.5 kg, so the app told a struggling user to repeat the weight that was
   already too heavy. */
function roundLoadDown(w, ex, unit){
  if(w === null || w === undefined || !isFinite(w)) return null;
  const stepKg = (ex && ex.equip === 'dumbbell') ? 2 : 2.5;
  const step = (unit === 'lb') ? 5 : stepKg;
  const rounded = Math.floor(w/step)*step;
  return Math.max(0, Math.round(rounded*100)/100);
}

/* Smallest meaningful jump, by equipment and region. */
function stepFor(ex, unit){
  if(unit === 'lb') return 5;
  return (ex && ex.equip === 'dumbbell') ? 2 : 2.5;
}

/* One step of progress for an axis that is not measured in kg. */
const TIME_STEP_SEC   = 10;
const DIST_STEP_RATIO = 0.10;
function roundSeconds(v){ return Math.max(5, Math.round(v/5)*5); }
function roundDistance(m){ return Math.max(5, Math.round(m/5)*5); }
/* A rounded reduction may otherwise round back up, or turn a very short
   recorded effort into a larger target. Never increase on a step back. */
function reducedMeasured(value, fallback, ratio, rounder){
  if(value === null) return fallback;
  if(value <= 5) return value;
  const result = rounder(value * (1-ratio));
  return result < value ? result : Math.max(5, rounder(value-5));
}
function reducedReps(out, range){
  return out.prev && out.prev.reps !== null ? Math.min(range.lo, out.prev.reps) : range.lo;
}

const LOWER_PATTERNS = ['squat','hinge','calf'];

/* ----------------------------------------------------------------------------
   recommend() — the single decision point for "what should I do today?"
   ---------------------------------------------------------------------------- */
function recommend(state, exId, now, plan){
  const ex = EX_BY_ID[exId];
  if(!ex) return null;
  const unit = (state.profile && state.profile.unit) || 'kg';
  const profile = state.profile || {};
  const spec = exLogSpec(ex);
  const range = exTargetRange(ex, plan);
  const targetRir = plan && Number.isFinite(plan.rir) && plan.rir >= 0 ? plan.rir : ex.rir;
  const hist = exerciseHistory(exId, state, now).filter(h => workingSets(h.sets).length);
  const out = {
    exId, unit, mode: spec.mode, axis: spec.axis, rangeUnit: range.unit,
    lo: range.lo, hi: range.hi, rir: targetRir,
    reasons: [], rule: null, kind: null,
    load: null, assist: null,
    targetReps: null, targetTime: null, targetDistance: null,
    prev: null, trend: 'unknown'
  };

  /* ---- R1: baseline ---------------------------------------------------- */
  if(!hist.length){
    out.kind = 'baseline';
    out.rule = 'R1';
    applyTarget(out, spec, range, null, null, range.lo);
    out.reasons.push({ k:'r1', tone:'up', text: t('train.firsttime') });
    return out;
  }

  const last = hist[hist.length-1];
  if(!historyLoadUsable(last,ex)){
    /* Never reinterpret a conflicting historical number in the current unit,
       nor fall back to an older workout and present it as the latest one. */
    out.kind='hold'; out.rule='R4'; out.unitUnclear=true;
    applyTarget(out,spec,range,null,null,range.lo);
    out.reasons.push({k:'unitUnknown',tone:'warn',text:t('intel.unitProgressHold')});
    return out;
  }
  const lastSets = workingSets(last.sets);
  out.unitAssumed=!!(last.unitAssumed && exerciseUsesRecordedLoad(ex,lastSets));
  const best = bestSetScore(lastSets, ex, profile);

  /* What the user actually did, on this exercise's own axis. */
  const curLoad   = spec.hasAssist ? (best ? best.metrics.assistance : null)
                                   : (best ? best.metrics.load : null);
  const curReps   = best ? best.metrics.reps : null;
  const curTime   = best ? best.metrics.seconds : null;
  const curDist   = best ? best.metrics.distance : null;
  const curScore  = best ? best.score : 0;
  /* A best set at a higher load (or less help) does not mean every set was
     performed there. Use the easier recorded level when levels differ, and
     never guess an omitted assistance amount. */
  const contexts = lastSets.map(s => {
    const m = setMetrics(s, ex, profile);
    return spec.hasAssist ? m.assistance : (m.load || 0);
  });
  const sameContext = contexts.length > 0 && contexts.every(x => x === contexts[0]);
  const referenceLoad = sameContext ? curLoad : spec.hasAssist
    ? (contexts.some(x => x === null) ? null : Math.max.apply(null, contexts))
    : Math.min.apply(null, contexts);

  /* How far the reference set got, on the axis that judges this exercise.
     Load, repetition and assistance work are all judged on repetitions: how
     many reps were completed at the load (or assistance) that was used. */
  const primaryValue = spec.axis === 'time'     ? curTime
                     : spec.axis === 'distance' ? curDist
                     : curReps;
  const bottomOfRange = range.lo;

  const rirReported = lastSets.map(s => num(s.rir)).filter(x => x !== null && x >= 0);
  const worstRir = rirReported.length ? Math.max.apply(null, rirReported) : null;

  out.prev = { load: curLoad, reps: curReps, time: curTime, distance: curDist,
               date: last.date, score: curScore };

  /* trend over the last three exposures */
  if(hist.length >= 2){
    const scores = comparableScores(hist.slice(-3), ex, profile);
    if(scores){
      const cur = scores[scores.length-1];
      const base = scores.slice(0,-1).reduce((a,b)=>a+b,0) / Math.max(1, scores.length-1);
      const pct = base > 0 ? (cur-base)/base : 0;
      out.trend = pct > 0.02 ? 'up' : (pct < -0.02 ? 'down' : 'flat');
    }
  }

  const daysSince = (now - last.date) / 86400000;
  const step = stepFor(ex, unit);

  /* ---- R6: a long gap never earns an increase ------------------------- */
  if(daysSince > 21){
    out.kind = 'reentry';
    out.rule = 'R6';
    if(spec.axis === 'load' || spec.axis === 'reps'){
      out.load = referenceLoad === null ? null : roundLoadDown(referenceLoad * 0.95, ex, unit);
      out.targetReps = reducedReps(out, range);
    } else if(spec.axis === 'assist'){
      /* range.hi is repetitions, not a limit on machine assistance. A long
         gap must never turn 20 kg of help into an unintended 12 kg. */
      out.assist = referenceLoad === null ? null : referenceLoad + step;
      out.targetReps = reducedReps(out, range);
    } else if(spec.axis === 'time'){
      out.targetTime = reducedMeasured(curTime, range.lo, 0.10, roundSeconds);
      out.load = referenceLoad;
    } else {
      out.targetDistance = reducedMeasured(curDist, range.lo, 0.10, roundDistance);
      out.load = referenceLoad;
    }
    out.reasons.push({ k:'r6', tone:'warn', text:t('progress.reasonGap', {n:Math.round(daysSince)}) });
    return out;
  }

  /* ---- R5/R8: deterioration ------------------------------------------- */
  const recentScores = hist.length >= 3 ? comparableScores(hist.slice(-3), ex, profile) : null;
  const declinedTwice = !!recentScores && recentScores[2] < recentScores[1] && recentScores[1] < recentScores[0];

  if(declinedTwice){
    out.kind = 'deload';
    out.rule = 'R8';
    reduceBy(out, spec, range, referenceLoad, curTime, curDist, ex, unit, 0.10, step);
    out.reasons.push({ k:'r8', tone:'down', text:t('progress.reasonDecline') });
    return out;
  }

  /* Below the bottom of the range: the work was too hard, not too easy. */
  const fellShort = primaryValue !== null && primaryValue < bottomOfRange;
  if(fellShort){
    out.kind = 'reduce';
    out.rule = 'R5';
    reduceBy(out, spec, range, referenceLoad, curTime, curDist, ex, unit, 0.075, step);
    out.reasons.push({ k:'r5', tone:'down', text:t('progress.reasonShort') });
    return out;
  }

  /* ---- R7: stagnation -------------------------------------------------- */
  const stagnant = !!recentScores && (function(){
    const mx = Math.max.apply(null, recentScores), mn = Math.min.apply(null, recentScores);
    return mx > 0 && (mx-mn)/mx < 0.02;
  })();

  const allSetsAtTop = lastSets.length >= 1 && lastSets.every(s => {
    const m = setMetrics(s, ex, profile);
    if(spec.axis === 'time')     return m.seconds  !== null && m.seconds  >= range.hi;
    if(spec.axis === 'distance') return m.distance !== null && m.distance >= range.hi;
    return m.reps !== null && m.reps >= range.hi;
  });
  const effortMet = (worstRir === null) ? allSetsAtTop : (worstRir <= targetRir);

  /* With unknown assistance there is no amount to reduce; with zero there
     is no lower assistance. Neither situation is an earned increase. */
  if(allSetsAtTop && effortMet && spec.axis === 'assist' &&
     (referenceLoad === null || (sameContext && referenceLoad <= 0))){
    out.kind = 'hold'; out.rule = 'R4'; out.assist = referenceLoad; out.targetReps = range.hi;
    out.reasons.push({k:'r4', tone:'warn', text:t(referenceLoad === null ? 'progress.assistUnknown' : 'progress.assistZero')});
    return out;
  }

  /* Skipped or deleted sets are not stored as completed sets. A legacy log
     without its original set count cannot prove the full plan was completed.
     If the current plan asks for more, require that count too. */
  const currentCount = plan && (Number.isInteger(plan.sets) ? plan.sets
    : plan.plan && Number.isInteger(plan.plan.sets) ? plan.plan.sets : plan.prescribed);
  const plannedCount = last.plannedSets === null ? null : Math.max(last.plannedSets,
    Number.isInteger(currentCount) && currentCount > 0 ? currentCount : 0);
  if(allSetsAtTop && effortMet &&
     (plannedCount === null || lastSets.length < plannedCount || !sameContext)){
    out.kind = 'hold'; out.rule = 'R4';
    holdAndBuild(out, spec, range, referenceLoad, curTime, curDist, curReps, step);
    if(spec.axis === 'time') out.targetTime = Math.min(range.hi, curTime === null ? range.lo : curTime);
    if(spec.axis === 'distance') out.targetDistance = Math.min(range.hi, curDist === null ? range.lo : curDist);
    const reason = plannedCount === null ? t('progress.noSetPlan')
      : lastSets.length < plannedCount ? t('progress.incompleteSets', {n:lastSets.length,m:plannedCount})
      : t('progress.mixedSets');
    out.reasons.push({k:'r4', tone:'warn', text:reason});
    return out;
  }

  /* A damaged temporary-option draft may no longer contain its original set
     floor. Do not infer that a reduced count earned progression, or invent it. */
  if(allSetsAtTop && effortMet && plan && (plan.timeFloorUnknown===true || plan.priorityFloorUnknown===true)){
    out.kind = 'hold'; out.rule = 'R4';
    holdAndBuild(out, spec, range, referenceLoad, curTime, curDist, curReps, step);
    if(spec.axis === 'time') out.targetTime = Math.min(range.hi, curTime === null ? range.lo : curTime);
    if(spec.axis === 'distance') out.targetDistance = Math.min(range.hi, curDist === null ? range.lo : curDist);
    out.reasons.push({k:'r4',tone:'warn',text:t(plan.priorityFloorUnknown ? 'intel.priorityFloorUnknown' : 'intel.timeFloorUnknown')});
    return out;
  }

  /* ---- R3: earned increase -------------------------------------------- */
  if(allSetsAtTop && effortMet){
    out.kind = 'increase';
    out.rule = 'R3';
    advance(out, spec, range, referenceLoad, curTime, curDist, ex, unit, step, profile);
    out.reasons.push({ k:'r3', tone:'up', text: r3Reason(spec, out, range, unit) });
    return out;
  }

  /* ---- R2/R4: hold and chase one more unit ------------------------------ */
  out.kind = stagnant ? 'plateau' : 'hold';
  out.rule = stagnant ? 'R7' : 'R4';
  holdAndBuild(out, spec, range, referenceLoad, curTime, curDist, curReps, step);
  if(stagnant){
    // Time and distance are the primary training variable for these modes:
    // a plateau holds that variable rather than quietly increasing it.
    if(spec.axis === 'time') out.targetTime = curTime === null ? range.lo : curTime;
    if(spec.axis === 'distance') out.targetDistance = curDist === null ? range.lo : curDist;
    out.reasons.push({ k:'r7', tone:'warn', text:t('progress.reasonPlateau') });
  } else {
    out.reasons.push({ k:'r4', tone:'warn', text:t(sameContext ? 'progress.reasonHold' : 'progress.mixedSets') });
  }
  return out;
}

/* ------------------------------------------------------------ target writers */
function applyTarget(out, spec, range, load, assist, primary){
  if(spec.axis === 'time')        out.targetTime = primary;
  else if(spec.axis === 'distance') out.targetDistance = primary;
  else if(spec.axis === 'assist') { out.assist = assist; out.targetReps = primary; }
  else { out.load = load; out.targetReps = primary; }
}

/* One step forward on whatever axis this exercise uses. */
function advance(out, spec, range, curLoad, curTime, curDist, ex, unit, step, profile){
  if(spec.axis === 'time'){
    const base = (curTime === null ? range.hi : curTime);
    /* Progress the duration only; preserve any added load rather than
       silently increasing both variables while explaining just one. */
    out.targetTime = roundSeconds(base + TIME_STEP_SEC);
    out.load = curLoad;
    return;
  }
  if(spec.axis === 'distance'){
    const base = (curDist === null ? range.hi : curDist);
    out.targetDistance = roundDistance(base * (1 + DIST_STEP_RATIO));
    out.load = curLoad;
    return;
  }
  if(spec.axis === 'assist'){
    // LESS assistance is progress. Never below zero: that would be added weight.
    const next = curLoad === null ? null : Math.max(0, curLoad - step);
    out.assist = next;
    out.targetReps = range.lo;
    return;
  }
  if(spec.axis === 'reps'){
    // Bodyweight progression: once every set reaches the top of the rep range
    // the next step is a small amount of ADDED load and back to the bottom of
    // the range. It is never a percentage of bodyweight, and never a guess at
    // total system load.
    out.load = roundLoad((curLoad || 0) + step, ex, unit);
    out.targetReps = range.lo;
    return;
  }
  // load axis
  const isLower = LOWER_PATTERNS.indexOf(ex.pat) >= 0;
  const pct = isLower ? 0.05 : 0.025;
  let next = (curLoad || 0) * (1 + pct);
  if(!curLoad) next = step;                                  // bodyweight -> first plate
  else if(next - curLoad < step) next = curLoad + step;      // never sub-increment
  out.load = roundLoad(next, ex, unit);
  out.targetReps = range.lo;
}

/* One step back, always to a value that exists. */
function reduceBy(out, spec, range, curLoad, curTime, curDist, ex, unit, ratio, step){
  if(spec.axis === 'time'){
    out.targetTime = reducedMeasured(curTime, range.lo, ratio, roundSeconds);
    out.load = curLoad;
    return;
  }
  if(spec.axis === 'distance'){
    out.targetDistance = reducedMeasured(curDist, range.lo, ratio, roundDistance);
    out.load = curLoad;
    return;
  }
  if(spec.axis === 'assist'){
    out.assist = curLoad === null ? null : curLoad + step;  // more help, never invent a missing amount
    out.targetReps = reducedReps(out, range);
    return;
  }
  // load / reps axis
  if(curLoad === null || curLoad === 0){
    out.load = 0;
    out.targetReps = reducedReps(out, range);
    return;
  }
  let next = roundLoadDown(curLoad * (1 - ratio), ex, unit);
  if(next >= curLoad) next = Math.max(0, curLoad - step);     // guarantee movement
  out.load = next;
  out.targetReps = reducedReps(out, range);
}

/* Hold the variable, chase one more repetition / second / metre. */
function holdAndBuild(out, spec, range, curLoad, curTime, curDist, curReps, step){
  if(spec.axis === 'time'){
    out.targetTime = curTime === null ? range.lo : Math.min(range.hi, roundSeconds(curTime + TIME_STEP_SEC));
    out.load = curLoad;
    return;
  }
  if(spec.axis === 'distance'){
    out.targetDistance = curDist === null ? range.lo : Math.min(range.hi, roundDistance(curDist * 1.05));
    out.load = curLoad;
    return;
  }
  if(spec.axis === 'assist'){
    out.assist = curLoad;
    out.targetReps = Math.min(range.hi, (curReps || range.lo) + 1);
    return;
  }
  out.load = curLoad;
  out.targetReps = Math.min(range.hi, (curReps || range.lo) + 1);
}

function r3Reason(spec, out, range, unit){
  if(spec.axis === 'time')        return t('progress.reasonTime', {n:TIME_STEP_SEC});
  if(spec.axis === 'distance')    return t('progress.reasonDistance');
  if(spec.axis === 'assist')      return out.assist === null ? t('progress.assistUnknown') : t('progress.reasonAssist');
  if(spec.axis === 'reps')        return t('progress.reasonReps');
  return t('progress.reasonLoad');
}

/* ------------------------------------------------------------------ records */
/* 'none' | 'baseline' | 'pr'. A first-ever exposure is a baseline, not a
   record: there is nothing to beat yet. */
function recordKindFor(state, exId, sets){
  return recordKind(state || (typeof getState === 'function' ? getState() : null), exId, sets);
}

/* Did this session beat the previous best for this exercise?
   Kept as a boolean for callers that only need yes/no. */
function isPersonalBest(exId, sets){
  return recordKindFor(null, exId, sets) === 'pr';
}

function personalBest(exId){
  const hist = exerciseHistory(exId);
  const ex = EX_BY_ID[exId];
  if(!hist.length || !ex) return null;
  const profile = (typeof getState === 'function' ? getState().profile : null) || {};
  let best = null, incompatible = false;
  hist.forEach(h => {
    if(!historyLoadUsable(h,ex)){ incompatible=true; return; }
    const b = bestSetScore(workingSets(h.sets), ex, profile);
    if(!b || (exLogSpec(ex).axis === 'assist' && b.metrics.assistance === null)){ incompatible = true; return; }
    const order = best ? compareSetMetrics(b.metrics, best.metrics, ex) : 1;
    if(order === null) incompatible = true;
    else if(order > 0) best = { score: b.score, date: h.date, sets: h.sets, set: b.set, metrics: b.metrics };
  });
  return incompatible ? null : best;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { e1rm, sessionScore, recommend, roundLoad, roundLoadDown, stepFor,
                     isPersonalBest, personalBest, recordKindFor, RULES,
                     TIME_STEP_SEC, DIST_STEP_RATIO };
}
