/* ============================================================================
   ANCESTOR — exercise-aware logging model

   ONE definition of "what a set of this exercise actually is".

   Before this module every set was assumed to be {load, reps}. That is true
   for a barbell bench press and false for a plank, a set of push-ups, an
   assisted pull-up or a loaded carry. Forcing every movement through the same
   two fields produced nonsense: a bodyweight set could not be saved without
   inventing a load, a hold was counted in repetitions, and assistance was
   silently added to the load as if the user had lifted it.

   The rules that follow are the single source of truth. The session screen,
   the validation, the volume accounting, the progression engine, the personal
   records and the history editor all read from here. No screen decides for
   itself which fields an exercise has.

   ---------------------------------------------------------------------------
   MODES
   ---------------------------------------------------------------------------
   load        externally loaded resistance      required: load, reps
   weighted    bodyweight + ADDED external load  required: reps  optional: load
   bodyweight  bodyweight only                   required: reps  optional: load
   assisted    bodyweight MINUS assistance       required: reps  optional: assist
   timed       static hold / time-based work     required: time  optional: load
   distance    loaded carry / cardio             required: distance  optional: time

   ---------------------------------------------------------------------------
   LOADS — three different things, never conflated
   ---------------------------------------------------------------------------
   external    the weight on the bar. Volume = load x reps.
   added       weight ADDED to the user's own body. "40 kg" means +40 kg.
   assist      weight REMOVED from the user's own body. Never a lifted load.
               Assistance is stored in `a`, never in `w`, and it is never
               added to any volume, PR or load figure.

   Total system load (body + added) is only computed when the user has
   actually recorded a bodyweight. Otherwise the app reports repetitions and
   says why it is not reporting a load. It never guesses.
   ========================================================================== */

const SET_MODES = {
  load:       { axis:'load',     loadRole:'external', require:['load','reps'],     optional:['rir'] },
  weighted:   { axis:'load',     loadRole:'added',    require:['reps'],            optional:['load','rir'] },
  bodyweight: { axis:'reps',     loadRole:'added',    require:['reps'],            optional:['load','rir'] },
  assisted:   { axis:'assist',   loadRole:'assist',   require:['reps'],            optional:['assist','rir'] },
  timed:      { axis:'time',     loadRole:'added',    require:['time'],            optional:['load','rir'] },
  distance:   { axis:'distance', loadRole:'external', require:['distance'],        optional:['time','rir'] }
};

/* Default mode by equipment. Bars, machines, cables and bands are loaded.
   Anything done with the body alone is bodyweight until told otherwise. */
const MODE_BY_EQUIP = {
  barbell:'load', dumbbell:'load', machine:'load', cable:'load',
  band:'load', bodyweight:'bodyweight'
};

/* Explicit overrides. Only movements whose nature the equipment cannot express. */
const MODE_OVERRIDES = {
  'dead-hang':      'timed',       // a hang is held for seconds, not counted in reps
  'balance-stand':  'timed',       // a balance hold is held for seconds
  'plank':          'timed',
  'side-plank':     'timed',
  'hollow-hold':    'timed',
  'wall-sit':       'timed',
  'farmer-carry':   'distance',
  'sled-push':      'distance',
  'row-erg':        'distance',
  'bike-erg':       'distance',
  'run-interval':   'distance',
  'assisted-pullup':'assisted',
  'assisted-dip':   'assisted',
  'weighted-pullup':'weighted',
  'weighted-dip':   'weighted'
};

/* Movements performed one limb at a time. Logging stays per set, but the
   interface stops implying both sides share the number. */
const UNILATERAL = ['bulgarian-split','lunge','step-up','seated-leg-ext',
                    'side-plank','heel-slide'];

/* Field catalogue: label key, unit, input type, step. Order drives layout. */
const SET_FIELDS = {
  load:     { key:'load',  labelKey:'log.load',   input:'number', step:'any',    attr:'w' },
  added:    { key:'added', labelKey:'log.added',  input:'number', step:'any',    attr:'w' },
  assist:   { key:'assist',labelKey:'log.assist', input:'number', step:'any',    attr:'a' },
  reps:     { key:'reps',  labelKey:'session.reps', input:'number', step:'1',    attr:'r' },
  time:     { key:'time',  labelKey:'log.time',   input:'number', step:'1',      attr:'t' },
  distance: { key:'distance',labelKey:'log.dist', input:'number', step:'any',    attr:'d' },
  rir:      { key:'rir',   labelKey:'session.rir', input:'number', step:'1',    attr:'rir' }
};

/* ------------------------------------------------------------------ spec */
function exMode(ex){
  if(!ex) return 'load';
  if(MODE_OVERRIDES[ex.id]) return MODE_OVERRIDES[ex.id];
  if(ex.mode && SET_MODES[ex.mode]) return ex.mode;
  return MODE_BY_EQUIP[ex.equip] || 'load';
}

/* The resolved logging contract for one exercise. Pure, no side effects. */
function exLogSpec(ex){
  const mode = exMode(ex);
  const def  = SET_MODES[mode];
  const role = def.loadRole;
  const fields = def.require.map(k => {
    const f = SET_FIELDS[role === 'added' && k === 'load' ? 'added'
            : role === 'assist' && k === 'load' ? 'assist' : k];
    return f;
  });
  const optional = def.optional.map(k => {
    const f = SET_FIELDS[role === 'added' && k === 'load' ? 'added'
            : role === 'assist' && k === 'load' ? 'assist' : k];
    return f;
  }).filter(Boolean);
  return {
    mode: mode,
    axis: def.axis,
    loadRole: role,
    fields: fields,
    optional: optional,
    hasLoad:   role !== 'assist' && (fields.concat(optional)
                 .some(f => f && (f.key === 'load' || f.key === 'added'))),
    hasAssist: role === 'assist',
    hasReps:   fields.concat(optional).some(f => f && f.key === 'reps'),
    hasTime:   fields.concat(optional).some(f => f && f.key === 'time'),
    hasDistance: fields.concat(optional).some(f => f && f.key === 'distance'),
    unilateral: UNILATERAL.indexOf(ex.id) >= 0,
    increments: (INCREMENT && INCREMENT[ex.equip]) || null
  };
}

function isUnilateral(ex){ return UNILATERAL.indexOf(ex && ex.id) >= 0; }

/* A pair is usable only when both stored values and the conservative summary
   agree. This validates values, not how they were obtained: older records may
   contain prefilled or hidden values even when split logging was turned off. */
function explicitSidePair(set, ex){
  if(!set || !isUnilateral(ex)) return null;
  const spec = exLogSpec(ex), key = spec.hasReps ? 'r' : spec.axis === 'time' ? 't' : null;
  if(!key) return null;
  const read = value => {
    if(typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
    const n = Number(value);
    return Number.isFinite(n) && n > 0 && (key !== 'r' || Number.isSafeInteger(n)) ? n : null;
  };
  if(!Object.prototype.hasOwnProperty.call(set,key+'L') || !Object.prototype.hasOwnProperty.call(set,key+'R')) return null;
  const left = read(set[key+'L']), right = read(set[key+'R']), summary = read(set[key]);
  return left !== null && right !== null && summary === Math.min(left,right)
    ? {key:key, left:left, right:right} : null;
}

/* ------------------------------------------------------------ target range
   The saved plan uses the legacy `reps` field for all three kinds of target.
   The exercise mode determines whether those numbers are reps, seconds or
   metres; never apply another exercise's repetition goal to a hold or carry.
   Returns { lo, hi, unit } where unit is 'reps' | 'time' | 'distance'. */
function exTargetRange(ex, plan){
  if(!ex) return { lo:8, hi:12, unit:'reps' };
  const mode = exMode(ex);
  const kind = mode === 'timed' ? 'time' : mode === 'distance' ? 'distance' : 'reps';
  const r = plan && plan.reps;
  if(plan && (plan.id === ex.id || (kind === 'reps' && !plan.id)) && Array.isArray(r) && r.length >= 2 &&
     Number.isFinite(r[0]) && Number.isFinite(r[1]) && r[0] > 0 && r[1] >= r[0])
    return {lo:r[0], hi:r[1], unit:kind};
  const fallback = kind === 'time' ? (ex.hold || ex.reps) : kind === 'distance' ? (ex.dist || ex.reps) : ex.reps;
  return {lo:fallback[0], hi:fallback[1], unit:kind};
}

/* A blank record for this exercise, with every field the mode requires. */
function blankSet(){
  return { w:'', r:'', t:'', d:'', a:'', rir:'', skipped:false, committed:false, warmup:false };
}

/* -------------------------------------------------------------- reading */
function num(v){
  if(v === null || v === undefined || v === '' ||
     (typeof v !== 'number' && typeof v !== 'string') ||
     (typeof v === 'string' && !v.trim())) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/* A saved legacy set may omit the commit marker; an explicit false or a
   malformed flag is not evidence of performed work. Keep isSetComplete
   independent of this check so an editable live draft can still be logged. */
function recordedSetFlags(set){
  return !!(set && typeof set==='object' && !Array.isArray(set) &&
    ['skipped','warmup','committed'].every(k=>set[k]==null || typeof set[k]==='boolean') &&
    !set.skipped && set.committed!==false);
}
/* Sets that were actually performed. Warm-ups are logged but never counted. */
function loggedSets(sets){ return (sets||[]).filter(recordedSetFlags); }
function workingSets(sets){ return loggedSets(sets).filter(s=>!s.warmup); }
/* A conflicting saved unit can mean either a genuine mixed-unit import or an
   obsolete marker left by an earlier release's unit switch. Do not guess. A
   missing legacy marker remains a disclosed current-profile-unit assumption in
   older progression views; stricter prospective studies pass allowLegacy=false. */
function sessionLoadMatches(session,unit,allowLegacy){
  if(!session || !['kg','lb'].includes(unit) ||
     (session.unitUncertain!=null && session.unitUncertain!==false)) return false;
  return session.loadUnit===unit || (allowLegacy===true && session.loadUnit==null);
}
function bodyweightUnitMatches(record,unit,allowLegacy){
  if(!record || !['kg','lb'].includes(unit) ||
     (record.unitUncertain!=null && record.unitUncertain!==false)) return false;
  return record.unit===unit || (allowLegacy===true && record.unit==null);
}
function exerciseUsesRecordedLoad(ex,sets){
  if(!ex) return false;
  const spec=exLogSpec(ex);
  if(spec.hasAssist || (spec.hasLoad && spec.loadRole==='external')) return true;
  return spec.hasLoad && Array.isArray(sets) && sets.some(s=>{
    const w=s && num(s.w); return w!==null && w!==0;
  });
}
function historyLoadUsable(row,ex){
  return !!row && (!exerciseUsesRecordedLoad(ex,row.sets) || row.unitOK!==false);
}
function countedSets(sets, ex){
  // timed and distance work has no meaningful "set" concept for volume review:
  // one logged entry is one effort. Everything else counts working sets only.
  if(ex && exLogSpec(ex).mode === 'timed') return loggedSets(sets);
  if(ex && exLogSpec(ex).mode === 'distance') return loggedSets(sets);
  return workingSets(sets);
}

/* Optional numeric inputs must be either blank or valid non-negative values. */
function invalidSetNumbers(set, spec){
  const bad = k => set[k] !== '' && set[k] !== null && set[k] !== undefined &&
    (num(set[k]) === null || num(set[k]) < 0);
  return (spec.hasAssist && bad('a')) || (spec.hasLoad && bad('w')) || bad('rir');
}

/* Is this set ready to be logged? Mode decides, not the screen. */
function isSetComplete(set, ex){
  if(!set || set.skipped) return false;
  const spec = exLogSpec(ex);
  if(invalidSetNumbers(set, spec)) return false;
  /* In the live split editor, both visible sides must agree with the summary.
     Saved legacy sets have no lrSplit flag and keep their prior interpretation. */
  if(set.lrSplit === true && spec.unilateral && !explicitSidePair(set,ex)) return false;
  if(spec.hasReps   && !(num(set.r) > 0)) return false;
  if(spec.hasTime   && spec.fields.some(f => f.key === 'time')     && !(num(set.t) > 0)) return false;
  if(spec.hasDistance && spec.fields.some(f => f.key === 'distance') && !(num(set.d) > 0)) return false;
  const needsLoad = spec.fields.some(f => f.key === 'load');
  if(needsLoad && num(set.w) === null) return false;
  if(needsLoad && num(set.w) < 0) return false;
  return true;
}

/* A recognised completed entry, including a warm-up, is a recorded workout;
   an empty shell or an unrecognised movement alone cannot establish one. */
function intelligenceRecordedSession(session){
  return (session && Array.isArray(session.exercises) ? session.exercises : []).some(row => {
    const ex = row && typeof row.id==='string' && Object.prototype.hasOwnProperty.call(EX_BY_ID,row.id) ? EX_BY_ID[row.id] : null;
    return ex && Array.isArray(row.sets) && row.sets.some(st=>recordedSetFlags(st) && isSetComplete(st,ex));
  });
}
function intelligenceRecordedSessions(state, now){
  const at=Number.isFinite(now) ? now : Date.now();
  return (state.sessions || []).filter(x=>x && Number.isFinite(+x.date) && +x.date>0 && +x.date<=at && intelligenceRecordedSession(x));
}

/* Which field is missing — used to explain a refusal instead of just failing. */
function missingFields(set, ex){
  const out = [];
  const spec = exLogSpec(ex);
  if(invalidSetNumbers(set, spec)) out.push('invalidNonnegative');
  if(spec.hasReps && spec.fields.some(f => f.key === 'reps') && !(num(set.r) > 0)) out.push('reps');
  if(spec.fields.some(f => f.key === 'time') && !(num(set.t) > 0)) out.push('time');
  if(spec.fields.some(f => f.key === 'distance') && !(num(set.d) > 0)) out.push('distance');
  if(spec.fields.some(f => f.key === 'load') && num(set.w) === null) out.push(spec.loadRole);
  if(set.lrSplit === true && spec.unilateral && !explicitSidePair(set,ex)){
    const key = spec.hasReps ? 'reps' : 'time';
    if(!out.includes(key)) out.push(key);
  }
  return out;
}

/* ------------------------------------------------------------- measuring */
function bodyweightOf(profile){
  const bw = profile ? num(profile.bodyweight) : null;
  return (bw !== null && bw > 0) ? bw : null;
}

/* Everything one set means, in comparable numbers.
   `null` means "not applicable / not known" and is never rendered as zero. */
function setMetrics(set, ex, profile){
  const spec = exLogSpec(ex);
  const w = num(set && set.w), r = num(set && set.r);
  const t = num(set && set.t), d = num(set && set.d), a = num(set && set.a);
  const bw = bodyweightOf(profile);
  const m = {
    reps: spec.hasReps ? (r !== null && r > 0 ? r : null) : null,
    seconds: t !== null && t > 0 ? t : null,
    distance: d !== null && d > 0 ? d : null,
    load: null,        // external or added load exactly as entered
    assistance: spec.hasAssist ? (a !== null && a >= 0 ? a : null) : null,
    systemLoad: null,  // bodyweight + added, only when bodyweight is known
    volume: null,      // load x reps, only when a real lifted load exists
    score: null,       // one monotone number, comparable for THIS exercise
    basis: null
  };

  if(spec.loadRole === 'external'){
    m.load = (w !== null && w >= 0) ? w : null;
    if(m.load !== null && m.reps !== null && m.reps > 0){
      m.volume = m.load * m.reps;
      m.score  = e1rm(m.load, m.reps);
      m.basis  = 'e1rm';
    }
  } else if(spec.loadRole === 'added'){
    m.load = (w !== null && w >= 0) ? w : null;
    if(bw !== null && m.reps !== null && m.reps > 0){
      m.systemLoad = bw + (m.load || 0);
      m.volume = m.systemLoad * m.reps;
      m.score  = e1rm(m.systemLoad, m.reps);
      m.basis  = 'e1rm';
    } else if(m.reps !== null && m.reps > 0){
      // No bodyweight recorded: report repetitions and say so. Never invent a load.
      m.score = m.reps;
      m.basis = 'reps';
    } else if(m.seconds !== null && spec.axis === 'time'){
      m.score = m.seconds;
      m.basis = 'time';
    }
  } else if(spec.loadRole === 'assist'){
    /* Repetitions are the numeric trend axis; exact ranking also considers
       assistance below. Never mix pounds or kilograms into a rep count. */
    if(m.reps !== null && m.reps > 0){ m.score = m.reps; m.basis = 'assist'; }
  }

  if(spec.axis === 'time' && m.seconds !== null && (m.basis === null || m.basis === 'time')){
    m.score = m.seconds;
    m.basis = m.load !== null && m.load > 0 ? 'timeLoad' : 'time';
  }
  if(spec.axis === 'distance' && m.distance !== null){
    /* A distance multiplied by load is not load × repetitions. Keep it out of
       set-volume totals and leave the distance itself on its own chart axis. */
    m.volume = null;
    m.score = m.distance;
    m.basis = 'distance';
  }
  return m;
}

/* Compare actual axes rather than adding kilograms to seconds or reps.
   An unrecorded assistance amount is not zero and cannot be compared with a
   recorded amount. Both absent can still be compared by repetitions. */
function compareSetMetrics(a, b, ex){
  if(!a || !b || a.score === null || b.score === null) return null;
  const axis = exLogSpec(ex).axis;
  if(axis === 'time') return Math.sign(a.seconds-b.seconds) || Math.sign((a.load||0)-(b.load||0));
  if(axis === 'assist'){
    if((a.assistance === null) !== (b.assistance === null)) return null;
    return (a.assistance === null ? 0 : Math.sign(b.assistance-a.assistance)) || Math.sign(a.reps-b.reps);
  }
  return Math.sign(a.score-b.score);
}
/* Best comparable effort in a list of sets, or null if contexts are mixed. */
function bestSetScore(sets, ex, profile){
  let best = null, incompatible = false;
  (sets||[]).forEach(s => {
    if(!recordedSetFlags(s) || s.warmup || !isSetComplete(s, ex)) return;
    const m = setMetrics(s, ex, profile);
    if(m.score === null) return;
    if(!best){ best = {set:s, score:m.score, metrics:m}; return; }
    const order = compareSetMetrics(m, best.metrics, ex);
    if(order === null) incompatible = true;
    else if(order > 0) best = {set:s, score:m.score, metrics:m};
  });
  return incompatible ? null : best;
}
/* Percentages of reps or seconds are useful only with a comparable amount of
   assistance or added hold load. An unknown assistance is not a fixed amount. */
function comparableScores(rows, ex, profile){
  if((rows||[]).some(h=>!historyLoadUsable(h,ex))) return null;
  const best = (rows||[]).map(h => bestSetScore(workingSets(h.sets), ex, profile));
  if(!best.length || best.some(b => !b)) return null;
  const axis = exLogSpec(ex).axis;
  if(axis === 'assist'){
    const help = best[0].metrics.assistance;
    if(help === null || best.some(b => b.metrics.assistance !== help)) return null;
  }
  if(axis === 'time'){
    const load = best[0].metrics.load || 0;
    if(best.some(b => (b.metrics.load||0) !== load)) return null;
  }
  return best.map(b => b.score);
}

/* Load-volume for a whole set list. Returns null when the exercise has no
   meaningful load volume at all (holds, carries, unweighted bodyweight
   without a recorded bodyweight) so callers can say "not applicable". */
function setsVolume(sets, ex, profile){
  if(!ex) return null;
  let total = 0, any = false, unknown = false;
  workingSets(sets).filter(s=>isSetComplete(s,ex)).forEach(s => {
    const m = setMetrics(s, ex, profile);
    if(m.volume === null) unknown = true;
    else { any = true; total += m.volume; }
  });
  /* A total is not known if even one completed working set lacks load volume. */
  return any && !unknown ? total : null;
}

/* ---------------------------------------------------------- presentation */
function fmtLoad(v, unit){ return (v === null || v === undefined) ? '—' : (Math.round(v*100)/100) + ' ' + unit; }

/* Human-readable one-line summary of a set, in the exercise's own terms. */
function formatSet(set, ex, profile){
  if(!set) return '—';
  if(set.skipped) return t('log.skippedShort');
  const spec = exLogSpec(ex);
  const unit = (profile && profile.unit) || 'kg';
  const m = setMetrics(set, ex, profile);
  const bits = [];
  if(spec.hasAssist && m.assistance !== null) bits.push((m.assistance > 0 ? '−' : '') + fmtLoad(m.assistance, unit) + ' ' + t('log.assistShort'));
  else if(m.load !== null && m.load > 0 && spec.loadRole === 'added') bits.push('+' + fmtLoad(m.load, unit));
  else if(m.load !== null && spec.loadRole !== 'added') bits.push(fmtLoad(m.load, unit));
  const pair = set.sideCapture === 'edited-summary' ? null : explicitSidePair(set,ex);
  if(pair && pair.key === 'r' && pair.left !== pair.right){
    bits.push('L ' + pair.left + ' / R ' + pair.right + ' ' + t('log.repsShort'));
  } else if(m.reps !== null){
    bits.push(m.reps + ' ' + t('log.repsShort'));
  }
  if(pair && pair.key === 't' && pair.left !== pair.right){
    bits.push('L ' + formatDuration(pair.left) + ' / R ' + formatDuration(pair.right));
  } else if(m.seconds !== null){
    bits.push(formatDuration(m.seconds));
  }
  if(m.distance !== null) bits.push(formatDistance(m.distance, unit));
  if(set.warmup) bits.push('(' + t('log.warmupShort') + ')');
  return bits.join(' · ') || '—';
}

function formatDuration(sec){
  if(sec === null || sec === undefined) return '—';
  const s = Math.round(sec);
  if(s < 60) return s + ' ' + t('log.unit.s');
  const m = Math.floor(s/60), r = s % 60;
  return r ? m + ' ' + t('log.unit.min') + ' ' + r + ' ' + t('log.unit.s')
           : m + ' ' + t('log.unit.min');
}
/* Distance is ALWAYS stored in metres; only the display unit follows the
   user's preference. A loaded carry is 20-60 m, which is 0.02 km — readable
   in metres, useless in kilometres. */
const FT_PER_M = 3.28084;
function formatDistance(metres, unit){
  if(metres === null || metres === undefined) return '—';
  return (Math.round(toDisplayDistance(metres, unit)*10)/10) + ' ' + distanceUnit(unit);
}
function distanceUnit(unit){ return unit === 'lb' ? t('log.unit.ft') : t('log.unit.m'); }
function toDisplayDistance(m, unit){ return unit === 'lb' ? m * FT_PER_M : m; }
function fromDisplayDistance(v, unit){ return unit === 'lb' ? v / FT_PER_M : v; }

/* ------------------------------------------------------------- history */
/* The last time this exercise was performed, strictly before `before`.
   Returns null when there is none — never a fabricated placeholder. */
function previousPerformance(state, exId, before){
  const s = getState ? (state || getState()) : state;
  const ex = EX_BY_ID[exId];
  const rows = exerciseHistory(exId, s).filter(h => (before === undefined || h.date < before));
  if(!rows.length || !ex) return null;
  const row = rows[rows.length-1];
  if(!historyLoadUsable(row,ex)) return null;
  const best = bestSetScore(row.sets, ex, s.profile);
  return {
    date: row.date,
    sets: workingSets(row.sets).length,
    best: best,
    text: best ? formatSet(best.set, ex, s.profile) : null
  };
}

/* --------------------------------------------------------------- records */
/* A first exposure is a BASELINE, not a record. A record needs something to
   beat. Returning 'pr' on the first session made the app congratulate users
   for simply turning up.

   Two ways to ask, and they are not the same question:

     recordKind(state, id, sets)                    "is this brand-new work a
                                                     record?" — history is the
                                                     past, the last row in it is
                                                     the row before this one.

     recordKind(state, id, sets, {excludeRow: row})  "is that row in the log a
                                                     record?" — the row is already
                                                     inside the history, so it is
                                                     taken out first and compared
                                                     with every row that remains.

   Getting the second case wrong in either direction is silent: leave the row in
   and it ties with itself (no record is ever found); drop a row as well and the
   record is compared with the wrong month. */
function recordKind(state, exId, sets, opts){
  const ex = EX_BY_ID[exId];
  if(!ex) return 'none';
  const o = opts || {};
  let hist = exerciseHistory(exId, state);
  /* Neither an uncertain current row nor uncertain earlier work can prove an
     all-time record. Do not silently relabel or skip that work. */
  const current=o.excludeRow ? hist.filter(h=>h.date===o.excludeRow.date) :
    o.excludeSessionId ? hist.filter(h=>h.sessionId===o.excludeSessionId) : hist.slice(-1);
  if(current.some(h=>!historyLoadUsable(h,ex))) return 'none';
  if(o.excludeSessionId) hist = hist.filter(h => h.sessionId !== o.excludeSessionId);
  if(o.excludeRow){
    /* "Was that row a record when it was logged?" means: strictly earlier rows
       only. Comparing it with every other row would judge last month against
       today. exerciseHistory() rebuilds its rows on every call, so the session
       id is the only stable key. */
    const row = o.excludeRow;
    hist = hist.filter(h => h.date < row.date);
  }
  const cur = bestSetScore(workingSets(sets), ex, (state && state.profile) || null);
  if(!cur || (exLogSpec(ex).axis === 'assist' && cur.metrics.assistance === null)) return 'none';
  /* When the row was taken out, everything left is "before". When it was not,
     the newest entry in the history is the row itself and is dropped. */
  const before = o.excludeRow ? hist : hist.slice(0, -1);
  if(before.some(h=>!historyLoadUsable(h,ex))) return 'none';
  if(!before.length) return 'baseline';
  for(const h of before){
    const b = bestSetScore(workingSets(h.sets), ex, (state && state.profile) || null);
    const order = b ? compareSetMetrics(cur.metrics, b.metrics, ex) : null;
    /* An unknown amount of help is not evidence of a record. */
    if(order === null || order <= 0) return 'none';
  }
  return 'pr';
}

/* ---------------------------------------------------------------- export */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SET_MODES, MODE_BY_EQUIP, MODE_OVERRIDES, UNILATERAL, SET_FIELDS,
    exMode, exLogSpec, isUnilateral, blankSet, num,
    loggedSets, workingSets, countedSets, isSetComplete, missingFields,
    sessionLoadMatches, bodyweightUnitMatches, exerciseUsesRecordedLoad, historyLoadUsable,
    bodyweightOf, setMetrics, compareSetMetrics, bestSetScore, comparableScores, setsVolume,
    formatSet, formatDuration, formatDistance, distanceUnit,
    toDisplayDistance, fromDisplayDistance,
    previousPerformance, recordKind, exTargetRange
  };
}
