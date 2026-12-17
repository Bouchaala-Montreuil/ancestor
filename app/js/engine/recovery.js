/* ============================================================================
   ANCESTOR — Muscle-specific recovery estimator

   HONEST BY DESIGN. This cannot measure muscle recovery. It produces a
   transparent estimate from: when you last trained a muscle, how much work
   you did, your logged sleep, your schedule, what you reported about soreness,
   and — once there is enough of it — how your own performance responded to
   previous gaps.

   There are no fixed universal durations. The defaults below are conservative
   starting points that adapt cautiously and stay inside hard bounds.
   ========================================================================== */

/* Conservative starting points, in days. NOT universal truths. */
const BASE_DAYS = {
  chest: 2.5, back: 2.5, shoulders: 2.0, biceps: 2.0, triceps: 2.0, forearms: 1.0,
  quads: 3.0, hamstrings: 3.0, glutes: 3.0, calves: 1.5, abs: 1.0, lowerback: 3.0
};

/* A "reference stimulus": three hard sets where the muscle is the prime mover. */
const REF_STIMULUS = 3.0;

const STYLE_FACTOR = { hit: 1.15, std: 1.0, min: 1.05, freq: 0.95 };
const EXP_FACTOR   = { b: 1.15, i: 1.0, a: 0.95 };

/* How much the app is allowed to learn. Never more. */
const ADAPT_MIN = 0.65, ADAPT_MAX = 1.50, ADAPT_STEP = 0.05, ADAPT_MIN_OBS = 3;

/* ----------------------------------------------------------------------------
   recoveryDays(state, muscle, now) -> { days, ratio, state, parts, learned }
   ---------------------------------------------------------------------------- */
function recoveryDays(state, muscle, now){
  const p = state.profile || {};
  const last = lastTrainedByMuscle(state, now)[muscle] || null;
  const base = BASE_DAYS[muscle] !== undefined ? BASE_DAYS[muscle] : 2.5;

  const parts = [];
  let factor = 1;

  /* --- how much work was done on this muscle last time ----------------- */
  /* lastTrainedByMuscle sums the contribution of every completed working
     set for this muscle in the latest session, not just its first exercise. */
  const stim = last ? Math.max(0.5, last.stimulus) : REF_STIMULUS;
  const stimF = 1 + clampNum((stim - REF_STIMULUS)/REF_STIMULUS * 0.30, -0.25, 0.60);
  factor *= stimF;
  /* Every factor carries a KEY, never a sentence: this file has no business
     knowing English. `labelKey` and `noteKey` are resolved by `t()` in the UI
     (js/ui/screens.js) and in the why-engine (js/engine/why.js). An English
     string here reached the screen untranslated in six of seven languages. */
  parts.push({ k:'volume', f:stimF, labelKey:'rec.volume' });

  /* --- intensity: how close to failure --------------------------------- */
  const avgRir = recentRir(state, 21, now);
  let intF = 1;
  if(avgRir !== null){
    if(avgRir <= 1) intF = 1.10;
    else if(avgRir >= 4) intF = 0.92;
  }
  factor *= intF;
  parts.push({ k:'intensity', f:intF, labelKey:'rec.intensity' });

  /* --- style ----------------------------------------------------------- */
  const styleF = STYLE_FACTOR[p.style] !== undefined ? STYLE_FACTOR[p.style] : 1;
  factor *= styleF;
  parts.push({ k:'style', f:styleF, labelKey:'rec.style' });

  /* --- experience ------------------------------------------------------ */
  const expF = EXP_FACTOR[p.experience] !== undefined ? EXP_FACTOR[p.experience] : 1;
  factor *= expF;
  parts.push({ k:'experience', f:expF, labelKey:'rec.experience' });

  /* --- sleep: recent logs, or an explicitly chosen usual amount -------- */
  const sleep = sleepInput(state, now), hours = sleep.hours;
  let sleepF = 1, sleepKey = 'rec.sleep.none', irregular = false;
  if(hours !== null){
    if(hours < 5)      { sleepF = 1.30; sleepKey = 'rec.sleep.under5'; }
    else if(hours < 6) { sleepF = 1.20; sleepKey = 'rec.sleep.under6'; }
    else if(hours < 7) { sleepF = 1.08; sleepKey = 'rec.sleep.under7'; }
    else if(hours > 9) { sleepF = 0.96; sleepKey = 'rec.sleep.over9'; }
    else               { sleepF = 1.00; sleepKey = 'rec.sleep.range'; }
    /* Do not shorten a window based on a possibly stale usual amount. */
    if(sleep.source === 'usual') sleepF = Math.max(1, sleepF);
    /* Timing variability needs actual recent start times, never the old
       unanswered profile field or the usual-duration estimate. */
    if(sleep.source === 'logged'){
      const varH = sleepStartVariability(state.sleep, now, 7);
      if(varH !== null && varH > 4){ sleepF *= 1.08; irregular = true; }
    }
  }
  factor *= sleepF;
  parts.push({ k:'sleep', f:sleepF, labelKey:sleep.source === 'usual' ? 'rec.sleep.usual' : 'rec.sleep',
               noteKey:sleepKey, noteHours:sleep.source === 'usual' ? hours : null, noteIrregular:irregular });

  /* --- reported soreness / joint discomfort ---------------------------- */
  const feel = latestFeeling(state, now);
  let feelF = 1;
  if(feel && (now - feel.date) < 36*3600000){
    const s = num(feel.soreness) || 0, j = num(feel.joint) || 0;
    if(s >= 3) feelF *= 1.30; else if(s === 2) feelF *= 1.15; else if(s === 1) feelF *= 1.05;
    if(j >= 2) feelF *= 1.20; else if(j === 1) feelF *= 1.08;
  }
  factor *= feelF;
  parts.push({ k:'reported', f:feelF, labelKey:'rec.reported' });

  /* --- performance trend as a fatigue proxy ---------------------------- */
  const tr = overallTrend(state, 21, now);
  let trendF = 1;
  if(tr === 'down') trendF = 1.15;
  else if(tr === 'up') trendF = 0.96;
  factor *= trendF;
  parts.push({ k:'trend', f:trendF, labelKey:'rec.trend' });

  /* --- learned adaptation, bounded ------------------------------------- */
  const ad = state.adaptation && state.adaptation[muscle];
  const obs = ad && Number.isFinite(ad.obs) && ad.obs >= 0 ? ad.obs : 0;
  /* Candidate adjustments are recorded, but do not affect estimates until
     the existing minimum observation count is met. This remains a heuristic,
     not evidence that a recovery prediction is accurate. */
  const learned = ad && obs >= ADAPT_MIN_OBS && Number.isFinite(ad.mult)
    ? clampNum(ad.mult, ADAPT_MIN, ADAPT_MAX) : 1;
  factor *= learned;
  parts.push({ k:'learned', f:learned, labelKey:'rec.learned', noteKey:'rec.learned.obs', noteN: obs });

  const days = clampNum(base * factor, 0.5, 14);

  let ratio = 1, since = null, st = 'fresh';
  if(last){
    since = (now - last.date)/86400000;
    ratio = since / days;
    st = ratio >= 1 ? 'ready' : (ratio >= 0.7 ? 'caution' : 'rest');
  }

  return {
    muscle, base, days: days, factor: factor, parts: parts,
    last: last ? last.date : null,
    since: since === null ? null : round1(since),
    ratio: ratio, state: st,
    hoursLeft: since === null ? 0 : Math.max(0, round1((days - since)*24)),
    daysLeft: since === null ? 0 : Math.max(0, round1(days - since)),
    learned: learned, observations: obs
  };
}

function allRecovery(state, now){
  const out = {};
  MUSCLES.forEach(m => out[m] = recoveryDays(state, m, now));
  return out;
}

/* ----------------------------------------------------------------------------
   Learning: did this gap turn out to be long enough?
   Called after each logged session. Cautious, bounded, evidence-gated.
   ---------------------------------------------------------------------------- */
function updateAdaptation(state, exId, now){
  const ex = EX_BY_ID[exId]; if(!ex) return;
  const hist = exerciseHistory(exId, state, now);
  if(hist.length < 2) return;                    // need a previous exposure to judge

  const cur = hist[hist.length-1], prev = hist[hist.length-2];
  const scores = comparableScores([prev,cur], ex, state.profile);
  if(!scores) return; // changed or unknown assistance/hold load is not comparable evidence
  const gap = (cur.date - prev.date)/86400000;
  const improved = scores[1] > scores[0] * 1.005;
  const declined = scores[1] < scores[0] * 0.985;

  if(!state.adaptation) state.adaptation = {};

  ex.m.forEach(([m]) => {
    const est = recoveryDays(state, m, prev.date).days;
    const rec = state.adaptation[m] || { mult: 1, obs: 0 };

    // Trained sooner than estimated and still improved -> we were too cautious.
    if(gap < est * 0.95 && improved)      rec.mult -= ADAPT_STEP;
    // Waited longer than estimated and still got worse -> we were too optimistic.
    else if(gap >= est && declined)       rec.mult += ADAPT_STEP;
    else                                  rec.obs += 0.5;   // neutral evidence accrues slowly

    if(gap < est * 0.95 && improved || (gap >= est && declined)) rec.obs += 1;

    rec.mult = clampNum(rec.mult, ADAPT_MIN, ADAPT_MAX);
    state.adaptation[m] = rec;
  });
  if(state === getState()) saveState();
}

/* ----------------------------------------------------------------------------
   Helpers
   ---------------------------------------------------------------------------- */
function recentRir(state, days, now){
  const from = now - days*86400000;
  const vals = [];
  (Array.isArray(state.sessions) ? state.sessions : []).forEach(s => {
    const date = s && num(s.date);
    if(date === null || date <= 0 || date < from || date > now) return;
    (Array.isArray(s.exercises) ? s.exercises : []).forEach(e => {
      const ex = e && typeof e.id==='string' && Object.prototype.hasOwnProperty.call(EX_BY_ID,e.id) ? EX_BY_ID[e.id] : null;
      if(!ex) return;
      workingSets(Array.isArray(e.sets) ? e.sets : []).forEach(x => {
        const rir = num(x.rir);
        if(isSetComplete(x, ex) && rir !== null && rir >= 0) vals.push(rir);
      });
    });
  });
  if(!vals.length) return null;
  return vals.reduce((a,b)=>a+b,0)/vals.length;
}

/* ----------------------------------------------------------------------------
   Overall performance trend across the last N days.

   It used to take each session's single best e1RM across every exercise in
   it. With a push/pull/legs split that compares a bench press against a
   squat, so the "trend" simply oscillated with the rotation and reported
   progress or decline that never happened.

   A trend is now computed PER EXERCISE, where the numbers are genuinely
   comparable, and the per-exercise results are then combined. Exercises
   without at least two data points in the window contribute nothing rather
   than contributing noise.
   -------------------------------------------------------------------------- */
function exerciseTrend(state, exId, days, now){
  const from = now - days*86400000;
  const ex = typeof exId==='string' && Object.prototype.hasOwnProperty.call(EX_BY_ID,exId) ? EX_BY_ID[exId] : null;
  if(!ex) return null;
  const profile = state.profile || {};
  const rows = exerciseHistory(exId, state, now).filter(h => h.date >= from);
  const scores = comparableScores(rows, ex, profile);
  if(!scores || scores.length < 2) return null;
  const pts = rows.map((h,i) => ({d:h.date, v:scores[i]}));
  const mid = Math.floor(pts.length/2);
  const early = pts.slice(0, mid).reduce((x,p)=>x+p.v,0) / Math.max(1, mid);
  const late  = pts.slice(mid).reduce((x,p)=>x+p.v,0) / Math.max(1, pts.length-mid);
  if(early <= 0) return null;
  const pct = (late - early) / early;
  return { pct: pct, dir: pct > 0.02 ? 'up' : (pct < -0.02 ? 'down' : 'flat'), points: pts.length };
}

function overallTrend(state, days, now){
  const measured = [];
  (Array.isArray(state.sessions) ? state.sessions : []).forEach(sess =>
    (sess && Array.isArray(sess.exercises) ? sess.exercises : []).forEach(e => {
      if(!e || typeof e.id!=='string' || !Object.prototype.hasOwnProperty.call(EX_BY_ID,e.id) || measured.indexOf(e.id) >= 0) return;
      const tr = exerciseTrend(state, e.id, days, now);
      if(!tr) return;
      measured.push(e.id);
      measured.push(tr);
    }));
  const trends = measured.filter(x => typeof x === 'object');
  if(!trends.length) return 'unknown';
  const mean = trends.reduce((a,t) => a + t.pct, 0) / trends.length;
  return mean > 0.02 ? 'up' : (mean < -0.02 ? 'down' : 'flat');
}

function clampNum(v,a,b){ return Math.max(a, Math.min(b, v)); }
function round1(v){ return Math.round(v*10)/10; }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { BASE_DAYS, recoveryDays, allRecovery, updateAdaptation, overallTrend, exerciseTrend, recentRir };
}
