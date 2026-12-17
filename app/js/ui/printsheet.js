/* ============================================================================
   ANCESTOR — the printed sheet

   A real A4 page, generated from the same state the screens read: the selected
   day's programme, the recovery estimate per muscle, the sleep and shift log.
   It is the paper arm of the product — the place where the tally mark stops
   being a logo and becomes the mechanism you actually count with.

   Design rules it inherits from the app:
     · black on white only, so it photocopies and costs nothing
     · the verdict is the only inverted block
     · every block is numbered with a stamp, like a dossier
     · nothing is invented: where there is no data, the sheet stays blank and
       the field is there for a pen

   Everything here is a pure function of (state, now) so the same log always
   prints the same sheet.
   ========================================================================== */

/* ------------------------------------------------------------ THE MARK
   Same six numbers as design/build-marks.js. One drawing, two languages. */
const PRINT_MARK = { margin: 3.2, stroke: 2.4, y0: 4.2, y1: 19.8, angle: -16, len: 19.4 };

function printTallyPaths(){
  const g = PRINT_MARK;
  const span = 24 - g.margin * 2;
  const gap = (span - g.stroke * 4) / 3;
  let s = '';
  for (let i = 0; i < 4; i++) {
    const x = g.margin + i * (g.stroke + gap);
    s += '<rect x="' + x.toFixed(2) + '" y="' + g.y0 + '" width="' + g.stroke +
         '" height="' + (g.y1 - g.y0).toFixed(1) + '"/>';
  }
  s += '<rect x="' + (12 - g.len / 2).toFixed(2) + '" y="' + (12 - g.stroke / 2).toFixed(2) +
       '" width="' + g.len + '" height="' + g.stroke +
       '" transform="rotate(' + g.angle + ' 12 12)"/>';
  return s;
}

function printTally(size, cls){
  return '<svg class="' + (cls || 'sheet-mark') + '" viewBox="0 0 24 24" width="' + size +
         '" height="' + size + '" aria-hidden="true"><g fill="currentColor">' +
         printTallyPaths() + '</g></svg>';
}

/* An empty stroke group: the outline you count into with a pen. */
function printTallyEmpty(size){
  const g = PRINT_MARK;
  const span = 24 - g.margin * 2;
  const gap = (span - g.stroke * 4) / 3;
  let s = '';
  for (let i = 0; i < 4; i++) {
    const x = g.margin + i * (g.stroke + gap);
    s += '<rect x="' + x.toFixed(2) + '" y="' + g.y0 + '" width="' + g.stroke +
         '" height="' + (g.y1 - g.y0).toFixed(1) +
         '" fill="none" stroke="currentColor" stroke-width="0.55"/>';
  }
  return '<svg class="sheet-tally-empty" viewBox="0 0 24 24" width="' + size + '" height="' +
         size + '" aria-hidden="true"><g>' + s + '</g></svg>';
}

/* --------------------------------------------------------------- HELPERS */

/* The last time this exercise was performed, and what it looked like.
   Returns null when there is no history — the sheet then leaves the row alone
   rather than printing a guess. */
function printLastDone(state, exId){
  const sessions = (state.sessions || []).slice().sort((a, b) => (b.date || 0) - (a.date || 0));
  for (let i = 0; i < sessions.length; i++) {
    const ex = (sessions[i].exercises || []).filter(e => e.id === exId)[0];
    if (!ex) continue;
    const set = (ex.sets || []).filter(s => !s.skipped && !s.warmup)[0];
    if (!set) continue;
    const movement=EX_BY_ID[exId];
    if(exerciseUsesRecordedLoad(movement,[set]) && !sessionLoadMatches(sessions[i],state.profile.unit,true))
      return {date:sessions[i].date,text:t('intel.unitHistoryWithheld')};
    return { date: sessions[i].date, text: formatSet(set, movement, state.profile),
      unitAssumed:sessions[i].loadUnit==null && exerciseUsesRecordedLoad(movement,[set]) };
  }
  return null;
}

/* Sleep that ended on this bio-day, in hours. Null when nothing was logged. */
function printSleepFor(state, dayStart, dayEnd){
  let total = null;
  (state.sleep || []).forEach(r => {
    const rng = sleepRange(r);
    if (!rng) return;
    if (rng.end >= dayStart && rng.end < dayEnd) total = (total || 0) + rng.hours;
  });
  return total === null ? null : Math.round(total * 10) / 10;
}

/* The shift that started on this bio-day, as a short label, or null. */
function printShiftFor(state, dayStart, dayEnd){
  let found = null;
  (state.shifts || []).forEach(r => {
    const rng = shiftRange(r);
    if (!rng) return;
    if (rng.start >= dayStart && rng.start < dayEnd) {
      const h = (rng.end - rng.start) / 3600000;
      found = { hours: Math.round(h * 10) / 10 };
    }
  });
  return found;
}

/* ---------------------------------------------------------------- THE SHEET
   Two documents, one page each:

     printSheet(state, now, { planId })     the form you carry to the rack —
                                            today's prescription, empty boxes,
                                            and a pen
     printSheet(state, now, { sessionId })  the record of a session already in
                                            the log — what was prescribed next
                                            to what was actually lifted

   Same skeleton, same four numbered blocks, same footer, same paper. A record
   is not a second design: it is the same sheet with the ink already on it.
   ------------------------------------------------------------------------ */
function printSheet(state, now, opts){
  const o = opts || {};
  now = now || Date.now();
  const p = state.profile || {};
  const plan = state.plan;

  /* A logged session does not need a programme to still exist: someone who
     rebuilt or deleted their plan keeps their history, and their paper. */
  const wantsSession = o.sessionId !== undefined || Number.isInteger(o.sessionIndex);
  const done = wantsSession ? sessionRecord(state,o.sessionId,o.sessionIndex) : null;
  if (wantsSession && !done) {
    return '<div class="sheet sheet-empty"><p class="sheet-cap">' + esc(t('pa.noSession')) + '</p></div>';
  }
  if (!done && (!plan || !plan.sessions || !plan.sessions.length)) {
    return '<div class="sheet sheet-empty"><p class="sheet-cap">' + esc(t('pa.noPlan')) + '</p></div>';
  }

  const prescribed = (plan && plan.sessions) || [];
  const sessions = prescribed;
  let day, dayIndex = -1, rec = null;
  if (done) {
    /* The plan day this session came from, if it is still in the plan. It is
       only used for the rest interval: the prescription itself is read from
       each logged exercise, because that is what it was on the day. */
    day = prescribed.filter(x => x.id === done.planId)[0] ||
          prescribed.filter(x => x.name === done.name)[0] || null;
    dayIndex = prescribed.indexOf(day);
    /* Recovery as it stood when the session was logged, not as it stands now:
       the point of a record is what was true then. Deterministic from the log,
       so reprinting the same session prints the same sheet. */
    rec = allRecovery(state, done.date || now);
  } else {
    rec = allRecovery(state, now);
  }

  let exIds, d, shown, pct, minutes, recommended = null;
  if (done) {
    exIds = (done.exercises || []).map(e => e.id);
  } else {
    recommended = nextSession(state, now);
    day = sessions.filter(x => x.id === o.planId)[0] || (recommended && recommended.session) || sessions[0];
    dayIndex = sessions.indexOf(day);
    exIds = (day.exercises || []).map(e => e.id);
    d = decidePlan(state, day, now);
    shown = displayState(d.state);
    pct = d.ratio === null ? null : Math.max(0, Math.min(100, Math.round(d.ratio * 100 / 5) * 5));
    minutes = estimatedMinutes(day, plan.restSec);
  }

  const rtl = (typeof RTL_LANGS !== 'undefined') && RTL_LANGS.indexOf(CURRENT_LANG) >= 0;
  const wakeAnchor = (p.usualWake != null) ? p.usualWake : 4;
  const todayStart = bioDayStart(done ? (done.date || now) : now, wakeAnchor);

  /* A session can hold eight exercises: seven patterns for a 70-minute day
     plus the emphasis top-up. At the roomy rhythm that runs 16 mm past the
     bottom of the A4 page — a second sheet with only the footer on it. The
     longest days print at a tighter rhythm instead of spilling. A record is
     the same problem with more ink on it: every working set is a printed
     line, so it goes tight sooner. */
  const lines = done
    ? (done.exercises || []).reduce((a, e) => a + workingSets(e.sets).length, 0)
    : 0;
  const tight = done
    ? ((done.exercises || []).length >= 5 || lines >= 12)
    : (day.exercises || []).length >= 7;

  let h = '';
  h += '<div class="sheet' + (tight ? ' sheet-tight' : '') +
       '" dir="' + (rtl ? 'rtl' : 'ltr') + '">';

  /* ------------------------------------------------------------- header */
  h += '<div class="sheet-rule"></div>';
  h += '<div class="sheet-head">' +
       '<div class="sheet-brand">' + printTally(26) +
         '<div><b class="sheet-word">' + esc(t('app.name')) + '</b>' +
         '<span class="sheet-cap">' + esc(done ? t('pa.recordOf') : t('pa.record')) + '</span></div>' +
       '</div>' +
       '<div class="sheet-meta">' + esc(t('pa.printed')) + '<br>' +
         esc(dateLabel(now)) + '<br>' + esc(t('pa.unit')) + ' ' + esc(p.unit || 'kg') +
       '</div></div>';
  h += '<div class="sheet-rule thin"></div>';

  /* ------------------------------------------------------------ fill in */
  if (!done) {
    h += '<div class="sheet-fill">' +
         ['pa.date', 'pa.start', 'pa.end', 'pa.bw', 'pa.feel'].map(k =>
           '<div><span>' + esc(t(k)) + '</span><i></i></div>').join('') +
         '</div>';
  } else {
    /* The same five fields, already answered by the log. What the log does not
       hold — how it felt — is left as a rule for a pen, exactly as on the form:
       the sheet never invents the part a person would have written. */
    const startedAt = done.startedAt || done.date || now;
    const endedAt = (done.durationMs && done.startedAt) ? done.startedAt + done.durationMs : null;
    const bwEntries = (state.bodyweights || [])
      .filter(b => b && Number.isFinite(b.date) && b.date>0 && b.date <= (done.date || now))
      .sort((a, b) => b.date - a.date);
    const bwEntry=bwEntries[0];
    const bwUsable=bwEntry && bwEntries.filter(b=>b.date===bwEntry.date).length===1 && bodyweightUnitMatches(bwEntry,p.unit,true) &&
      typeof bwEntry.w==='number' && Number.isFinite(bwEntry.w) && bwEntry.w>0;
    const known = {
      'pa.date': dateLabel(done.date || now),
      'pa.start': hhmm(startedAt),
      'pa.end': endedAt ? hhmm(endedAt) : '',
      'pa.bw': bwUsable ? Math.round(bwEntry.w * 10) / 10 + ' ' + p.unit +
        (bwEntry.unit==null ? ' ('+t('intel.weightTrendAssumed')+')' : '') : bwEntry ? t('intel.weightUnitUnknown') : '',
      'pa.feel': ''
    };
    h += '<div class="sheet-fill">' +
         Object.keys(known).map(k =>
           '<div><span>' + esc(t(k)) + '</span><i>' + esc(known[k]) + '</i></div>').join('') +
         '</div>';
  }

  /* -------------------------------------------------------------- title */
  const titleName = done ? (done.name || t('pa.session')) : day.name;
  h += '<div class="sheet-title">' +
       '<h1>' + esc(titleName) + '</h1>' +
       '<div class="sheet-meta">';
  if (!done) {
    h += esc(t('pa.session')) + ' ' + (dayIndex + 1) + ' ' + esc(t('pa.of')) + ' ' + sessions.length + '<br>' +
         esc(t('onb.style.' + (p.style || 'std'))) + ' · ' + esc(t('pa.rest')) + ' ' +
         (plan.restSec || 120) + 's<br>' +
         (recommended && recommended.session && recommended.session.id === day.id
            ? esc(t('plan.recommended')) : esc(t('session.planned')));
  } else {
    /* The duration belongs to the verdict block, where it is one of three
       figures. Printing it here too said the same number twice on one page. */
    h += esc(dateLabel(done.date || now)) + '<br>' +
         (dayIndex >= 0 ? esc(t('pa.session')) + ' ' + (dayIndex + 1) + ' ' +
            esc(t('pa.of')) + ' ' + sessions.length + '<br>' : '') +
         esc(t('pa.recorded'));
  }
  h += '</div></div>';

  /* ------------------------------------------------------------ verdict */
  /* On the form this block is the recommendation. On a record it is the
     outcome, and the two things it may never do are claim a recommendation
     after the fact or dress a partial session as a complete one. */
  h += '<div class="sheet-verdict ' + (done ? 's-' + (recordOutcome(done).complete === true ? 'train' : 'modify') : 's-' + shown) + '">';
  if (!done) {
    let why = '';
    if (d.reasons && d.reasons.length) {
      why = '<div class="sheet-why">' + d.reasons.slice(0, 2).map(r =>
        '<span>' + esc(r.text) + '</span>').join('') + '</div>';
    }
    h += '<div><span class="sheet-lab">' + esc(t('decision.label')) + '</span>' +
         '<div class="sheet-state">' + esc(t('decision.' + shown)) + '</div>' +
         why + '</div>' +
         '<div class="sheet-vright"><b>' + (pct === null ? '—' : pct + '%') + '</b>' +
         esc(t('readiness.label')) + '<br>~' + (minutes === null ? '—' : minutes) + ' min<br>RIR ' +
         esc(String(validPlanExercise(day.exercises[0]) ? day.exercises[0].rir : '—')) +
         '</div>';
  } else {
    const out = recordOutcome(done);
    const vol = sessionTotalVolume(done, state);
    const mins = done.durationMs ? Math.max(1, Math.round(done.durationMs / 60000)) : null;
    h += '<div><span class="sheet-lab">' + esc(t('pa.recordedOutcome')) + '</span>' +
         '<div class="sheet-state">' + esc(t(out.complete === null ? 'pa.recorded' : out.complete ? 'pa.done' : 'pa.partial')) + '</div>' +
         '<div class="sheet-why"><span>' +
           esc(out.complete === null ? t(out.unknownPlan ? 'pa.planUnknown' : 'pa.exerciseUnknown', {n:out.setsDone})
             : t('pa.plannedCredit', { d:out.setsCredited, p:out.setsPlanned })) + '</span>' +
         '</div></div>' +
         '<div class="sheet-vright"><b>' + (out.pct === null ? '—' : out.pct + '%') + '</b>' +
         esc(t('progress.sets')) + '<br>' +
         (mins ? esc(t('done.duration')) + ' ' + mins + ' ' + esc(t('log.unit.min')) : '—') + '<br>' +
         (vol !== null && vol > 0 ? Math.round(vol).toLocaleString() + ' ' + esc(p.unit || 'kg') : '—') +
         '</div>';
  }
  h += '</div>';

  /* ---------------------------------------------------------- 01 the work */
  h += '<div class="sheet-block">';
  h += '<div class="sheet-bh"><span class="stamp">01</span><h2>' + esc(t('pa.work')) + '</h2>' +
       '<span class="rule"></span><span class="sheet-cap">' +
       esc(done ? t('pa.workNotePast') : t('pa.workNote')) + '</span></div>';

  if (!done) {
    h += '<table class="sheet-table"><thead><tr>' +
         '<th class="c-idx">#</th><th>' + esc(t('pa.exercise')) + '</th>' +
         '<th>' + esc(t('pa.target')) + '</th><th>' + esc(t('pa.tempo')) + '</th>' +
         '<th>' + esc(t('pa.load')) + '</th><th>' + esc(t('pa.reps')) + '</th>' +
         '<th class="c-rir">' + esc(t('pa.rir')) + '</th><th>' + esc(t('pa.notes')) + '</th>' +
         '</tr></thead><tbody>';
    (day.exercises || []).forEach((e, i) => {
      const ex = e && EX_BY_ID[e.id];
      if(!validPlanExercise(e)){
        const name = ex ? t('ex.'+e.id) : (e && typeof e.id === 'string' ? e.id : '—');
        h += '<tr><td class="c-idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</td>' +
          '<td colspan="7">' + esc(t('intel.planInvalidEntry',{exercise:name})) + '</td></tr>';
        return;
      }
      const last = printLastDone(state, e.id);
      const range = ex ? targetRangeText(ex, e, p.unit || 'kg') : numExpr(e.reps ? e.reps[0] + '–' + e.reps[1] : '');
      const unit = ex ? exTargetRange(ex).unit : 'reps';
      /* No tempo is stored in the plan. Leave a writable box for rep work;
         a hold or a distance effort has no lifting cadence to fill in. */
      const tempo = (unit === 'time' || unit === 'distance') ? '—' : '<span class="box"></span>';
      h += '<tr>' +
           '<td class="c-idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</td>' +
           '<td class="c-name">' + esc(t('ex.' + e.id)) +
             '<small>' + (last
                ? esc(t('pa.last')) + ' ' + esc(dateLabel(last.date)) + ' · ' + esc(last.text) +
                  (last.unitAssumed ? ' · ' + esc(t('intel.unitLegacyAssumed')) : '')
                : esc(t('pa.rest')) + ' ' + (plan.restSec || 120) + 's') + '</small></td>' +
           '<td class="c-mono">' + esc(numExpr(e.sets + ' × ' + range)) + '</td>' +
           '<td class="c-mono">' + tempo + '</td>' +
           '<td><span class="box"></span></td>' +
           '<td><span class="box"></span></td>' +
           '<td class="c-rir"><span class="box rir"></span></td>' +
           '<td><span class="box"></span></td>' +
           '</tr>';
    });
    if (!(day.exercises || []).length) {
      h += '<tr><td colspan="8" class="c-mono">' + esc(t('pa.noPlan')) + '</td></tr>';
    }
    h += '</tbody></table>';
    h += '<div class="sheet-legend"><span>' + esc(t('pa.legendLoad')) + '</span>' +
         '<span>' + esc(t('pa.legendRir')) + '</span>' +
         '<span>' + esc(t('pa.legendTempo')) + '</span></div>';
  } else {
    /* The record side of the same table. No boxes: the boxes were the empty
       promise of a form, and there is nothing left to promise. Each line is a
       set that happened, in the app's own shorthand, and a set that was
       skipped says so rather than vanishing. */
    h += '<table class="sheet-table sheet-record-table"><thead><tr>' +
         '<th class="c-idx">#</th><th>' + esc(t('pa.exercise')) + '</th>' +
         '<th>' + esc(t('pa.target')) + '</th>' +
         '<th>' + esc(t('pa.lifted')) + '</th>' +
         '<th class="c-vol">' + esc(t('pa.vol')) + '</th>' +
         '</tr></thead><tbody>';
    (done.exercises || []).forEach((e, i) => {
      const ex = EX_BY_ID[e.id];
      const all = e.sets || [];
      const work = workingSets(all);
      const savedSkips = Number.isInteger(e.skippedCount) && e.skippedCount > 0 ? e.skippedCount : 0;
      const skipped = Math.max(savedSkips, all.filter(x => x && x.skipped).length);
      const target = printTargetFor(e, ex, p.unit || 'kg');
      const usable=ex && (!exerciseUsesRecordedLoad(ex,work) || sessionLoadMatches(done,p.unit,true));
      const vol = usable ? setsVolume(all, ex, p) : null;
      let cell = '';
      if (!work.length) {
        cell = '<span class="sheet-none">' + esc(t('pa.nothingLogged')) + '</span>';
      } else if(ex && !usable){
        cell = '<span class="sheet-none">' + esc(t('intel.unitHistoryWithheld')) + '</span>';
      } else if(ex){
        cell = work.map(s => '<span class="ln">' + esc(formatSet(s, ex, p)) + '</span>').join('');
      } else {
        cell = '<span class="sheet-none">' + esc(t('pa.exerciseUnknown', {n:work.length})) + '</span>';
      }
      if (skipped) {
        cell += '<span class="ln sheet-none">' + esc(t('pa.skippedSets', { n: skipped })) + '</span>';
      }
      h += '<tr>' +
           '<td class="c-idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</td>' +
           '<td class="c-name">' + esc(ex ? t('ex.' + e.id) : e.id) +
             (e.note ? '<small>' + esc(e.note) + '</small>' : '') + '</td>' +
           '<td class="c-mono">' + esc(target) + '</td>' +
           '<td class="c-sets">' + cell + '</td>' +
           '<td class="c-mono c-vol">' + (vol !== null && vol > 0
              ? esc(Math.round(vol).toLocaleString() + ' ' + (p.unit || 'kg'))
              : '—') + '</td>' +
           '</tr>';
    });
    if (!(done.exercises || []).length) {
      h += '<tr><td colspan="5" class="c-mono">' + esc(t('pa.nothingLogged')) + '</td></tr>';
    }
    h += '</tbody></table>';
    if(done.loadUnit==null && sessionLoadMatches(done,p.unit,true) && (done.exercises || []).some(e=>{
      const ex=e && EX_BY_ID[e.id]; return ex && exerciseUsesRecordedLoad(ex,workingSets(e.sets));
    })) h += '<p class="sheet-cap">'+esc(t('intel.unitLegacyAssumed'))+'</p>';
  }
  h += '</div>';

  /* ------------------------------------------------------ 02 recovery ledger */
  h += '<div class="sheet-block">';
  h += '<div class="sheet-bh"><span class="stamp">02</span><h2>' + esc(t('pa.recovery')) + '</h2>' +
       '<span class="rule"></span><span class="sheet-cap">' +
       esc(done ? t('pa.recNotePast') : t('pa.recNote')) + '</span></div>';
  h += '<div class="sheet-rec">';
  MUSCLES.forEach(m => {
    const r = rec[m];
    const left = (r && r.since !== null) ? r.daysLeft : 0;
    const ready = !(left >= 1);
    const frac = r && r.since !== null ? Math.max(0, Math.min(1, 1 - (r.daysLeft / (r.days || 1)))) : 1;
    h += '<div class="sheet-rec-row' + (ready ? '' : ' rest') + '">' +
         '<span class="n">' + esc(t('mg.' + m)) + '</span>' +
         '<span class="scale"><i style="width:' + Math.round(frac * 100) + '%"></i></span>' +
         '<span class="d">' + (ready ? esc(t('pa.ready'))
                                     : esc(t('pa.daysLeft', { n: Math.round(left) }))) +
         '</span></div>';
  });
  h += '</div></div>';

  /* ------------------------------------------------------------ 03 week */
  h += '<div class="sheet-block">';
  h += '<div class="sheet-bh"><span class="stamp">03</span><h2>' + esc(t('pa.week')) + '</h2>' +
       '<span class="rule"></span><span class="sheet-cap">' + esc(t('pa.hrs')) + ' · ' +
       esc(t('pa.shift')) + '</span></div>';
  h += '<div class="sheet-week">';
  for (let i = 6; i >= 0; i--) {
    const dStart = todayStart - i * 86400000;
    const dEnd = dStart + 86400000;
    const hours = printSleepFor(state, dStart, dEnd);
    const shift = printShiftFor(state, dStart, dEnd);
    h += '<div class="d"><b>' + esc(dayLabel(dStart)) + '</b>' +
         '<span class="k">' + esc(t('pa.hrs')) + '</span>' +
         '<span class="v">' + (hours === null ? '&nbsp;' : hours + 'h') + '</span>' +
         '<span class="k">' + esc(t('pa.shift')) + '</span>' +
         '<span class="v">' + (shift ? shift.hours + 'h' : '—') + '</span></div>';
  }
  h += '</div></div>';

  /* ----------------------------------------------------------- 04 notes */
  h += '<div class="sheet-block">';
  h += '<div class="sheet-bh"><span class="stamp">04</span><h2>' + esc(t('pa.notesT')) + '</h2>' +
       '<span class="rule"></span><span class="sheet-cap">' + esc(t('pa.notesNote')) + '</span></div>';
  /* A note written during the session is printed against its exercise, in
     block 01 — printing it here as well said the same sentence twice on one
     page. These lines are for what a person writes after reading it. */
  h += '<div class="sheet-notes"><i></i><i></i><i></i></div>';
  h += '</div>';

  /* ------------------------------------------------------------ footer */
  /* On the form the tally is a thing to count into. On a record it is the
     count: one filled group per five working sets, and the fifth stroke only
     appears when a fifth set exists. It is the same drawing doing the job it
     was drawn for. */
  const tallyGroups = done ? Math.min(5, Math.floor(lines / 5)) : 2;
  let tallies = '';
  for (let i = 0; i < 5; i++) {
    tallies += i < tallyGroups ? printTally(22) : printTallyEmpty(22);
  }
  h += '<div class="sheet-foot">';
  h += '<div class="sheet-foot-top">' +
       '<div class="sheet-tally-wrap"><span class="sheet-cap">' + esc(t('pa.tally')) +
         (done ? ' · ' + lines : '') + '</span>' +
       '<div class="sheet-tallies">' + tallies + '</div>' +
       '<span class="sheet-note">' + esc(done ? t('pa.tallyNotePast') : t('pa.tallyNote')) + '</span></div>' +
       '<div class="sheet-sign"><div><i></i><span>' + esc(t('pa.bw')) + '</span></div>' +
       '<div><i></i><span>' + esc(t('pa.sign')) + '</span></div></div>' +
       '</div>';
  h += '<div class="sheet-fine">' + esc(t('app.name')) + ' · ' + esc(t('pa.estimate')) + '</div>';
  h += '</div>';

  h += '</div>';
  return h;
}

/* ------------------------------------------------------------- THE OUTCOME
   How a logged session compares to what it was asked to do. Only measured
   against the prescription stored on the session itself (`e.plan`), never
   today's potentially rebuilt plan. New logs include unperformed planned
   rows; old logs can only cover the rows they actually retained. */
function printTargetFor(entry, ex, displayUnit){
  const p = entry && entry.plan;
  if(!ex || !p || !Number.isInteger(p.sets) || p.sets <= 0) return '—';
  const r = p.reps;
  let range = '—';
  if(Array.isArray(r) && r.length >= 2 && Number.isFinite(r[0]) && Number.isFinite(r[1]) && r[0] > 0 && r[1] >= r[0]){
    range = formatTargetRange({lo:r[0], hi:r[1], unit:exTargetRange(ex).unit}, displayUnit || unit());
  }
  return numExpr(p.sets + ' × ' + range);
}

function recordOutcome(done){
  let setsDone = 0, setsPlanned = 0, credited = 0, complete = true;
  let unknownPlan = !(done.exercises || []).length, unknownExercise = false;
  (done.exercises || []).forEach(e => {
    const work = workingSets(e.sets), ex = EX_BY_ID[e.id];
    if(!ex) unknownExercise = true;
    const performed = ex ? work.filter(st => isSetComplete(st, ex)).length : 0;
    setsDone += performed;
    const n = e.plan && e.plan.sets;
    if(Number.isInteger(n) && n >= 0 && (n > 0 || performed === 0)){
      setsPlanned += n;
      credited += Math.min(performed, n);
      if(performed < n) complete = false;
    } else unknownPlan = true;
  });
  if(unknownPlan || unknownExercise || setsPlanned === 0)
    return {setsDone:setsDone, setsPlanned:null, setsCredited:null, pct:null, complete:null, unknownPlan:unknownPlan || setsPlanned === 0};
  const pct = Math.min(complete ? 100 : 99, Math.round(credited / setsPlanned * 100));
  return {setsDone:setsDone, setsPlanned:setsPlanned, setsCredited:credited, pct:pct, complete:complete};
}

/* ------------------------------------------------------------- THE ACTION
   Fill #printRoot, print, then empty it again. Printing is synchronous in most
   browsers but not all, so the cleanup is deferred to afterprint with a timer
   as a fallback. If the sheet fails for any reason the app must not be left
   with a hidden print root holding stale markup. */
function openPrintCard(planId){
  return printDocument({ planId: planId }, 'pa.noPlan');
}

/* The other half of the action: a session that is already in the log. The
   document is built from the session, so it prints the same sheet a year
   later — the log does not change under it. */
function openPrintRecord(sessionId, sessionIndex){
  return printDocument({ sessionId: sessionId, sessionIndex:sessionIndex }, 'pa.noSession');
}

function printDocument(opts, emptyKey){
  const root = document.getElementById('printRoot');
  if (!root) return false;
  let html = '';
  try {
    html = printSheet(getState(), Date.now(), opts);
  } catch (e) {
    html = '<div class="sheet sheet-empty"><p class="sheet-cap">' +
           esc(t(emptyKey)) + '</p></div>';
  }
  root.innerHTML = html;

  let cleared = false;
  const clear = () => {
    if (cleared) return;
    cleared = true;
    root.innerHTML = '';
    root.classList.remove('printing');
    window.removeEventListener('afterprint', clear);
  };
  root.classList.add('printing');
  window.addEventListener('afterprint', clear);
  setTimeout(() => {
    try {
      if (typeof window.print === 'function') window.print();
    } catch (e) {}
    // Give the print dialog the document before clearing the fallback.
    setTimeout(clear, 30000);
  }, 60);
  return true;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { printSheet, openPrintCard, openPrintRecord, printDocument,
                     printTally, printTallyEmpty, printTargetFor, recordOutcome,
                     printLastDone, printSleepFor, printShiftFor };
}
