/* ============================================================================
   ANCESTOR — Science Hub
   Sections: Lessons · Explorers · Evidence
   Integrated into the primary navigation; reachable from anatomy, session,
   progress and every recommendation via "Why this?".
   ========================================================================== */

let SCI_VIEW  = 'lessons';      // lessons | modules | explorers | evidence
let SCI_CAT   = 'all';
let SCI_QUERY = '';
let LESSON_ID = null;
let QUIZ_STATE = {};            // lessonId -> {answers:[], done:bool}
let EXPLORER  = null;           // muscle | metabolism | mechanics | timeline | sim
let SIM = { sets: 3, freq: 3, muscle: 'chest' };
let MECH_EX = null;

function sciProgress(){
  const s = getState();
  s.science = s.science || { read:[], achievements:[] };
  return s.science;
}
function sciSave(){ saveState(); }

function sciRead(){ return sciProgress().read || []; }
function isRead(id){ return sciRead().indexOf(id) >= 0; }

function sciAchievements(){
  const read = sciRead();
  const out = [];
  if(read.length >= 1) out.push('first-lesson');
  if(read.length >= 5) out.push('five-lessons');
  if(Object.keys(QUIZ_STATE).some(k => QUIZ_STATE[k].done && QUIZ_STATE[k].correct === QUIZ_STATE[k].total)) out.push('quiz-perfect');
  if((sciProgress().explorers || []).length >= 5) out.push('explorer');
  if((sciProgress().evidenceOpened || []).length >= 1) out.push('evidence-reader');
  return out;
}

/* ======================================================================== */
/*  HUB                                                                      */
/* ======================================================================== */
Screens.science = function(){
  const s = getState();
  const read = sciRead();
  const ach = sciAchievements();
  let h = '';

  h += '<div class="masthead"><div>' +
       '<p class="masthead-idx">' + LESSONS.length + ' ' + esc(t('sci.tabLessons').toLowerCase()) +
       ' · ' + LEARNING_MODULES.length + ' ' + esc(t('sci.tabModules').toLowerCase()) + '</p>' +
       '<h1 class="masthead-title">' + esc(t('sci.title')) + '</h1>' +
       '<p class="masthead-sub">' + esc(t('sci.sub')) + '</p></div>' +
       '<div class="row nowrap inline">' +
       progressRing(LESSONS.length ? read.length / LESSONS.length : 0,
                    { r: 16, stroke: 3.5, ringKey: 'sci.read', label: t('sci.progress') }) +
       '<span class="meta">' +
       numExpr(read.length + ' / ' + LESSONS.length) + ' ' + esc(t('sci.lessonsDone')) + '</span></div></div>';
  h += progressGroupNav('science');

  /* architectural sub-tabs (keep .chip in classList so automated tab queries match) */
  const TABS = ['lessons','modules','explorers','evidence'];
  h += '<div class="subnav" data-subnav="science" role="tablist"><i class="subnav-ind" hidden></i>' +
       TABS.map(v =>
        '<button type="button" role="tab" aria-selected="' + (SCI_VIEW===v?'true':'false') +
        '" class="subnav-btn chip seamless ' + (SCI_VIEW===v?'on':'') + '" ' +
        'data-act="setSciView" data-a1="' + v + '">' +
        esc(t(v==='lessons' ? 'sci.tabLessons'
             : v==='modules' ? 'sci.tabModules'
             : v==='explorers' ? 'sci.tabExplorers' : 'sci.tabEvidence')) + '</button>').join('') +
       '</div>';

  if(SCI_VIEW === 'lessons')   h += sciLessons();
  if(SCI_VIEW === 'modules')   h += sciModules();
  if(SCI_VIEW === 'explorers') h += sciExplorers();
  if(SCI_VIEW === 'evidence')  h += sciEvidence();

  /* achievements — rows with a mark that fills when earned, not pills. Every
     other section in the dossier is numbered; this one was not. */
  h += journeyFold('science-achievements', t('sci.achievements'), ach.length + ' / ' + ACHIEVEMENTS.length);
  h += '<div class="factors bare">' + ACHIEVEMENTS.map(a => {
      const got = ach.indexOf(a.id) >= 0;
      return '<div class="factor' + (got ? ' up' : ' locked') + '">' +
             '<span class="dot"></span><span class="txt">' + esc(t(a.label)) + '</span></div>';
    }).join('') + '</div></div></details>';

  return { html: h };
};

function setSciView(v){ SCI_VIEW = v; EXPLORER = null; render(); }

/* Entry points into the two guided, visual modules. */
function sciModules(){
  let h = '<div class="mod-grid" data-stagger>';
  LEARNING_MODULES.forEach(m => {
    /* The tab is already called Interactive; saying it again on every card is
       the third time on one screen. The card leads with the thing itself. */
    h += '<button class="panel mod-card" data-act="openModule" data-a1="' + m.id + '">';
    h += '<h3 class="mod-title">' + esc(t(m.titleKey)) + '</h3>';
    h += '<p class="body-sm mb-3">' + esc(t(m.summaryKey)) + '</p>';
    h += '<div class="chips">' +
         '<span class="flag plain">' + m.steps.length + ' ' + esc(t('mod.stepsLabel')) + '</span>' +
         '<span class="flag plain">' + (m.evidence || []).length + ' ' + esc(t('ev.count')) + '</span>' +
         (m.interactive ? '<span class="flag accent">' + esc(t('mod.interactive')) + '</span>' : '') +
         '</div></button>';
  });
  h += '</div>';
  return h;
}

function sciLessons(){
  let h = '';
  /* The placeholder used to repeat the label verbatim — "RECHERCHER" set over
     "Rechercher" in the same box, which reads as a rendering fault. The label
     names the field; the placeholder says what to type. */
  h += '<div class="field"><label for="sciSearchInput">' + esc(t('sci.search')) + '</label>' +
       '<input id="sciSearchInput" type="text" value="' + esc(SCI_QUERY) + '" data-in="setSciQuery" data-t1="v" placeholder="' + esc(t('sci.searchHint')) + '"></div>';
  /* Categories are optional refinements. The current category is named on
     the closed row and the choice survives a screen re-render. */
  const cat = SCIENCE_CATEGORIES.filter(c => c.id === SCI_CAT)[0];
  h += '<details class="dis science-filters" data-remember="science-filters"><summary>' +
       '<span class="dis-t">' + esc(t('sci.catLabel')) + '</span>' +
       (cat ? '<span class="flag sm accent">' + esc(t(cat.label)) + '</span>' : '') + '</summary>';
  h += '<div class="chips rail mb-4" role="group" aria-label="' + esc(t('sci.catLabel')) + '">' +
       '<button class="chip sm ' + (SCI_CAT==='all'?'on':'') + '" data-act="setSciCat" data-a1="all">' + esc(t('sci.all')) + '</button>' +
       SCIENCE_CATEGORIES.map(c => '<button class="chip sm ' + (SCI_CAT===c.id?'on':'') + '" data-act="setSciCat" data-a1="' + c.id + '">' +
       esc(t(c.label)) + '</button>').join('') + '</div></details>';

  const q = SCI_QUERY.trim().toLowerCase();
  const list = LESSONS.filter(l =>
    (SCI_CAT === 'all' || l.cat === SCI_CAT) &&
    (!q || (t(l.titleKey) + ' ' + t(l.summaryKey)).toLowerCase().indexOf(q) >= 0));

  if(!list.length){
    h += emptyState('sci.noResults', 'sci.noResults.body', 'inbox',
      '<button class="btn quiet sm" data-act="setSciCatAll">' + esc(t('sci.all')) + '</button>', 2);
    return h;
  }

  h += '<div class="lesson-grid" data-stagger>';
  list.forEach(l => {
    const done = isRead(l.id);
    const numIdx = String(LESSONS.indexOf(l) + 1).padStart(2, '0');
    /* A register, not a card: number, title, one line of what it covers, and
       how long it takes. The category is not repeated — you filtered by it. */
    h += '<button type="button" class="lesson-card' + (done ? ' done' : '') + '" data-act="openLesson" data-a1="' + l.id + '">' +
      '<span class="lesson-idx">' + numIdx + '</span>' +
      '<span class="lesson-main">' +
        '<span class="lesson-title">' + esc(t(l.titleKey)) + '</span>' +
        '<span class="lesson-sum">' + esc(t(l.summaryKey)) + '</span>' +
      '</span>' +
      '<span class="lesson-meta">' + (done ? esc(t('sci.read')) : l.mins + ' ' + esc(t('sci.minutes'))) + '</span>' +
      '</button>';
  });
  h += '</div>';
  return h;
}
function setSciCat(c){ SCI_CAT = c; render(); }
function setSciQuery(v){
  SCI_QUERY = v || ''; render();
  const inp = document.getElementById('sciSearchInput');
  if(inp){ inp.focus(); inp.setSelectionRange(SCI_QUERY.length, SCI_QUERY.length); }
}

/* ======================================================================== */
/*  LESSON                                                                   */
/* ======================================================================== */
Screens.lesson = function(){
  const l = lesson(LESSON_ID);
  if(!l) return { html: emptyState('sci.noLesson','sci.noLesson.body','inbox') };
  const s = getState();
  const evs = evidenceFor(l.evidence || []);
  const q = QUIZ_STATE[l.id] || { answers:[], done:false, correct:0, total:(l.quiz||[]).length };
  let h = '';

  h += '<div class="row mb-3">' +
       '<button class="btn quiet sm" data-act="backToScience">' + esc(t('sci.backToHub')) + '</button>' +
       '<span class="flag plain">' + l.mins + ' ' + esc(t('sci.minutes')) + '</span>' +
       '<span class="flag accent">' + esc(t('cat.' + l.cat.replace(/-(\w)/g,(m,c)=>c.toUpperCase()))) + '</span></div>';

  h += '<article class="read">';
  h += '<h1 class="read-title">' + esc(t(l.titleKey)) + '</h1>';
  h += '<p class="read-lede">' + esc(t(l.summaryKey)) + '</p>';
  if(l.langs && l.langs.indexOf(CURRENT_LANG) < 0){
    h += '<div class="uncertain mb-4"><b>' + esc(t('sci.notLocalised')) + '</b></div>';
  }

  /* sections */
  l.sections.forEach(sec => {
    // Section text is localised by key; English is the source of last resort.
    h += '<div class="sect"><h2 class="title">' + esc(t(sec.h)) + '</h2><span class="rule"></span></div>' +
         '<p class="read-p">' + esc(t(sec.b)) + '</p>';
  });

  /* personal data, when the lesson supports it and data exists */
  h += personalBlock(l, s);

  /* takeaways */
  h += '<div class="sect"><h2 class="title">' + esc(t('sci.takeaways')) + '</h2><span class="rule"></span></div>' +
       '<div class="factors bare">' +
       (l.takeaways||[]).map(k => '<div class="factor up"><span class="dot"></span><span class="txt">' + esc(t(k)) + '</span></div>').join('') +
       '</div>';

  /* myths */
  if((l.myths||[]).length){
    h += '<div class="sect"><h2 class="title">' + esc(t('sci.myths')) + '</h2><span class="rule"></span></div>';
    h += '<div class="factors bare">';
    l.myths.forEach(m => {
      h += '<div class="factor warn"><span class="dot"></span><span class="txt"><b>' + esc(t(m.claim)) + '</b> — ' +
           esc(t(m.verdict)) + '<br><span class="read-aside">' + esc(t(m.why)) + '</span></span></div>';
    });
    h += '</div>';
  }

  /* quiz */
  if((l.quiz||[]).length){
    h += '<div class="panel quiz"><div class="panel-hd"><h3 class="sub">' + esc(t('sci.quiz')) + '</h3>' +
         '<span class="hint">' + ((l.quiz||[]).length) + '</span></div>';
    l.quiz.forEach((qq, i) => {
      const picked = q.answers[i];
      h += '<div class="mb-4"><p class="mb-2" style="font-size:14px;font-weight:600">' +
           esc(t(qq.q)) + '</p><div class="chips">' +
           qq.options.map((o, oi) =>
             '<button class="chip sm ' + (picked === oi ? 'on' : '') + (q.done ? (oi === qq.answer ? ' on' : '') : '') + '" data-act="answerQuiz" data-a1="' + l.id + '" data-a2="' + i + '" data-t2="l" data-a3="' + oi + '" data-t3="l" ' +
             'aria-pressed="' + (picked === oi ? 'true' : 'false') + '">' + esc(t(o)) + '</button>').join('') +
           '</div>';
      if(q.done && picked !== undefined){
        const good = picked === qq.answer;
        h += '<div class="banner ' + (good ? 'ok' : 'warn') + ' mt-2">' +
             '<span class="ic">' + (good ? 'OK' : '!') + '</span><span><b>' +
             esc(t(good ? 'sci.correct' : 'sci.incorrect')) + '</b> ' + esc(t(qq.explain)) + '</span></div>';
      }
      h += '</div>';
    });
    if(!q.done){
      h += '<button class="btn" data-act="finishQuiz" data-a1="' + l.id + '" ' +
           (q.answers.filter(a => a !== undefined).length < (l.quiz||[]).length ? 'disabled' : '') + '>' +
           esc(t('sci.check')) + '</button>';
    } else {
      h += '<div class="banner ok"><span class="ic">OK</span><span>' + esc(t('sci.finished')) + ' — ' +
           numExpr(q.correct + ' / ' + q.total) + '</span></div>';
      if(q.correct < q.total) h += '<button class="btn quiet sm mt-2"  data-act="retryQuiz" data-a1="' + l.id + '">' +
           esc(t('sci.tryAgain')) + '</button>';
    }
    h += '</div>';
  }

  /* evidence */
  h += '<div class="sect"><h2 class="title">' + esc(t('sci.evidence')) + '</h2><span class="rule"></span></div>';
  if(!evs.length){
    h += '<p class="read-p">' + esc(t('ev.none')) + '</p>';
  } else {
    evs.forEach(e => { h += evidenceCard(e, true); });
  }

  /* links into the app */
  h += '<div class="sect"><h2 class="title">' + esc(t('sci.features')) + '</h2><span class="rule"></span></div>' +
       '<div class="chips">' + (l.features||[]).map(f =>
         '<button class="chip" data-act="go" data-a1="' + f.view + '">' + esc(t(f.label)) + '</button>').join('') +
       '</div></article>';

  if(!isRead(l.id)){
    h += '<button class="btn block" data-act="markRead" data-a1="' + l.id + '">' + esc(t('sci.markRead')) + '</button>';
  }
  return { html: h };
};

function openLesson(id){ LESSON_ID = id; go('lesson'); }
function backToScience(){ LESSON_ID = null; go('science'); }
function markRead(id){
  const p = sciProgress();
  p.read = p.read || [];
  if(p.read.indexOf(id) < 0) p.read.push(id);
  sciSave(); savedToast('sci.read'); render();
}
function answerQuiz(lessonId, qi, oi){
  const q = QUIZ_STATE[lessonId] || { answers:[], done:false, correct:0, total:(lesson(lessonId).quiz||[]).length };
  q.answers[qi] = oi;
  QUIZ_STATE[lessonId] = q;
  render();
}
function finishQuiz(lessonId){
  const l = lesson(lessonId);
  const q = QUIZ_STATE[lessonId] || { answers:[], total:0 };
  let correct = 0;
  (l.quiz||[]).forEach((qq,i) => { if(q.answers[i] === qq.answer) correct++; });
  q.done = true; q.correct = correct; q.total = (l.quiz||[]).length;
  QUIZ_STATE[lessonId] = q;
  if(correct === q.total && isRead(lessonId) === false){ markRead(lessonId); }
  render();
}
function retryQuiz(lessonId){ QUIZ_STATE[lessonId] = { answers:[], done:false, correct:0, total:(lesson(lessonId).quiz||[]).length }; render(); }

/* ------------------------------------------------- personal-data blocks */
function personalBlock(l, state){
  if(!l.personal) return '';
  /* No data is not a figure. An empty box with a heading is a promise the page
     cannot keep, so the lesson says the same thing in one quiet line. */
  if(!state.sessions.length){
    return '<p class="meta read-note">' + esc(t('sci.personal')) + ' — ' +
           esc(t('sci.personal.none')) + '</p>';
  }

  let h = '<div class="panel"><div class="panel-hd"><h3 class="sub">' + esc(t('sci.personal')) + '</h3>' +
          '<span class="hint">' + esc(t('sci.legendObs')) + '</span></div>';

  if(l.personal === 'overload'){
    const latest=state.sessions[state.sessions.length-1], first=latest && Array.isArray(latest.exercises) ? latest.exercises[0] : null;
    const exId = first && first.id;
    const hist = exerciseHistory(exId,state).slice(-3);
    h += '<p class="body-sm mb-3">' +
         esc(exId && EX_BY_ID[exId] ? t('ex.'+exId) : t('state.none')) + '</p>' + dataTable(
      [{label:t('progress.date')},{label:t('progress.best')},{label:t('progress.sets'),n:true}],
      hist.map(x => {
        const pex = EX_BY_ID[exId], usable=pex && historyLoadUsable(x,pex);
        const b = usable ? bestSetScore(workingSets(x.sets), pex, state.profile) : null;
        return [esc(dateLabel(x.date)),
                esc(b ? formatSet(b.set, pex, state.profile) : usable ? '—' : t('intel.unitHistoryWithheld')),
                workingSets(x.sets).length];
      }), t('sci.legendObs'));
    if(hist.some(x=>x.unitAssumed && exerciseUsesRecordedLoad(EX_BY_ID[exId],x.sets)))
      h += '<p class="hint">'+esc(t('intel.unitLegacyAssumed'))+'</p>';
  }
  else if(l.personal === 'volume'){
    const now=Date.now(), from=now-7*86400000, vol=muscleVolume(state,from,now);
    const unclear=intelligenceRecordedSessions(state,now).some(sess=>sess.date>=from && sessionHasUncertainLoads(sess,state));
    h += dataTable(
      [{label:t('body.exercises')},{label:t('progress.volume'),n:true}],
      MUSCLES.map(m => [esc(t('mg.'+m)), unclear || vol[m].uncounted>0 ? '—' : Math.round(vol[m].load)]), t('sci.legendObs'));
    if(unclear) h += '<p class="uncertain">'+esc(t('intel.unitVolumeWithheld'))+'</p>';
    else if(volumePartiallyUnknown(state,from,now)) h += '<p class="hint">'+esc(t('log.volumeNote'))+'</p>';
  }
  else if(l.personal === 'recovery'){
    const sleep = sleepInput(state, Date.now()), ss = sleep.stats;
    h += '<p class="body-sm">' + esc(sleep.source === 'logged'
      ? t('why.dec.sleep', { h: Math.round(ss.avg*10)/10, n: ss.n })
      : sleep.source === 'usual' ? t('sleep.usualWarning', {h:sleep.hours}) : t('why.missing.noSleep')) + '</p>';
  }
  else if(l.personal === 'mechanics'){
    const exId = MECH_EX || (state.sessions[state.sessions.length-1].exercises[0]||{}).id;
    const ex = EX_BY_ID[exId];
    if(ex){
      h += '<div class="chips mb-3">' +
        '<span class="flag accent">' + esc(t('lab.primary')) + ': ' + esc(t('mg.'+ex.m[0][0])) + '</span>' +
        ex.m.slice(1).map(([m,w]) => '<span class="flag plain">' + esc(t('mg.'+m)) + ' ' + Math.round(w*100) + '%</span>').join('') +
        '</div><p class="hint">' + esc(t('takeaway.mm.2')) + '</p>';
    }
  }
  h += '</div>';
  return h;
}

/* ======================================================================== */
/*  EXPLORERS                                                                */
/* ======================================================================== */
function sciExplorers(){
  const items = [
    { id:'muscle',     label:'lab.muscleGrowth' },
    { id:'metabolism', label:'lab.metabolism'   },
    { id:'mechanics',  label:'lab.mechanics'    },
    { id:'timeline',   label:'lab.timeline'     },
    { id:'sim',        label:'sim.title'        }
  ];
  let h = '<div class="chips mb-4">' +
    items.map(i => '<button class="chip ' + (EXPLORER===i.id?'on':'') + '" data-act="openExplorer" data-a1="' + i.id + '">' +
      esc(t(i.label)) + '</button>').join('') + '</div>';

  if(!EXPLORER){
    /* One sentence is not a card. It is what the screen is for. */
    h += '<p class="read-p">' + esc(t('sci.explorerIntro')) + '</p>';
    return h;
  }
  if(EXPLORER === 'muscle')     h += explorerMuscle();
  if(EXPLORER === 'metabolism') h += explorerMetabolism();
  if(EXPLORER === 'mechanics')  h += explorerMechanics();
  if(EXPLORER === 'timeline')   h += explorerTimeline();
  if(EXPLORER === 'sim')        h += explorerSim();
  return h;
}

function openExplorer(id){
  EXPLORER = id;
  const p = sciProgress();
  p.explorers = p.explorers || [];
  if(p.explorers.indexOf(id) < 0){ p.explorers.push(id); sciSave(); }
  render();
}

function explorerMuscle(){
  let h = '<div class="panel"><div class="panel-hd"><h3 class="sub">' + esc(t('lab.muscleGrowth')) + '</h3></div>';
  h += '<div class="tiles">';
  ['mge.stimulus','mge.synthesis','mge.recovery','mge.accretion'].forEach((k,i) => {
    h += '<div class="panel inset mt-0 mb-2">' +
      '<p class="eyebrow mb-1">' + esc(t('lab.step')) + ' ' + (i+1) + '</p>' +
      '<p class="body-sm m-0">' + esc(t(k)) + '</p></div>';
  });
  h += '</div>';
  h += '<div class="uncertain mt-3"><b>' + esc(t('sci.legendPrin')) + '</b>' +
       esc(t('mge.modelWarning')) + '</div>';
  h += '<div class="mt-3"><button class="btn quiet sm" data-act="go" data-a1="body">' +
       esc(t('feature.body')) + '</button></div>';
  h += '</div>';
  return h;
}

function explorerMetabolism(){
  let h = '<div class="panel"><div class="panel-hd"><h3 class="sub">' + esc(t('lab.metabolism')) + '</h3></div>';
  h += dataTable(
    [{label:t('ev.question')},{label:t('ev.findings')}],
    [
      [esc(t('met.q1')), esc(t('met.a1'))],
      [esc(t('met.q2')), esc(t('met.a2'))],
      [esc(t('met.q3')), esc(t('met.a3'))]
    ], t('sci.legendPrin'));
  h += '<div class="uncertain mt-3"><b>' + esc(t('sim.limits')) + '</b>' +
       esc(t('met.limits')) + '</div>';
  // The claim is common enough to refuse explicitly, not just omit.
  h += '<div class="banner alert mt-2"><span class="ic">!</span><span>' +
       '<b>' + esc(t('myth.ef.spot')) + '</b> ' + esc(t('myth.ef.spot.v')) + ' — ' +
       esc(t('myth.ef.spot.why')) + '</span></div>';
  h += evidenceCard(evidence('spot-reduction-statement'), true);
  h += '</div>';
  return h;
}

function explorerMechanics(){
  const s = getState();
  const ids = [];
  s.sessions.forEach(x => (x.exercises||[]).forEach(e => { if(EX_BY_ID[e.id] && ids.indexOf(e.id)<0) ids.push(e.id); }));
  if(!ids.length) EX_BY_ID && Object.keys(EX_BY_ID).slice(0,40).forEach(id => ids.push(id));
  const exId = MECH_EX || ids[0];
  const ex = EX_BY_ID[exId];
  let h = '<div class="panel"><div class="panel-hd"><h3 class="sub">' + esc(t('lab.mechanics')) + '</h3></div>';
  h += '<div class="field"><label>' + esc(t('lab.chooseEx')) + '</label><div class="chips scroll">' +
       ids.slice(0,24).map(id => '<button class="chip sm ' + (exId===id?'on':'') + '" data-act="setMechEx" data-a1="' + id + '">' + esc(t('ex.'+id)) + '</button>').join('') + '</div></div>';
  if(ex){
    if(typeof exerciseVisualSvg === 'function') h += exerciseVisualSvg(ex);
    h += '<div class="chips mb-3">' +
      '<span class="flag accent">' + esc(t('lab.primary')) + ': ' + esc(t('mg.'+ex.m[0][0])) + '</span>' +
      ex.m.slice(1).map(([m,w]) => '<span class="flag plain">' + esc(t('mg.'+m)) + ' ' + Math.round(w*100) + '%</span>').join('') +
      '</div>';
    h += '<p class="hint mt-2">' + esc(t('takeaway.mm.2')) + '</p>';
    h += '<div class="mt-3"><button class="btn quiet sm" data-act="openMuscle" data-a1="' + ex.m[0][0] + '">' +
         esc(t('home.mapCta')) + '</button></div>';
  }
  h += '</div>';
  return h;
}
function setMechEx(id){ MECH_EX = id; render(); }

function explorerTimeline(){
  let h = '<div class="panel"><div class="panel-hd"><h3 class="sub">' + esc(t('lab.timeline')) + '</h3></div>';
  const stages = [
    { w:'1–4',  k:'lab.tl.neural' },
    { w:'4–12', k:'lab.tl.morphological' },
    { w:'12+',  k:'lab.tl.plateau' },
    { w:'52+',  k:'lab.tl.longTerm' }
  ];
  stages.forEach(st => {
    h += '<div class="factor"><span class="dot"></span><span class="txt">' +
      '<b>' + esc(t('lab.tl.week') + ' ' + numExpr(st.w)) + '</b> — ' + esc(t(st.k)) + '</span></div>';
  });
  h += '<div class="uncertain mt-3"><b>' + esc(t('sim.limits')) + '</b>' +
       esc(t('lab.tl.note')) + '</div>';
  h += '</div>';
  return h;
}

function explorerSim(){
  let h = '<div class="panel"><div class="panel-hd"><h3 class="sub">' + esc(t('sim.title')) + '</h3></div>';
  h += '<p class="body-sm mb-3">' + esc(t('sim.note')) + '</p>';
  h += '<div class="field"><label for="simSets">' + esc(t('sim.sets')) + ' — ' + SIM.sets + '</label>' +
       '<input id="simSets" type="range" min="1" max="10" value="' + SIM.sets + '" data-in="setSim" data-a1="sets" data-t2="N"></div>';
  h += '<div class="field"><label for="simFreq">' + esc(t('sim.freq')) + ' — ' + SIM.freq + '</label>' +
       '<input id="simFreq" type="range" min="1" max="6" value="' + SIM.freq + '" data-in="setSim" data-a1="freq" data-t2="N"></div>';
  const weekly = SIM.sets * SIM.freq;
  const band = volumeBandFor(weekly);
  const pct = Math.min(100, Math.round(weekly / 30 * 100));
  h += '<div class="em-bar mb-0 mt-2"><i class="in" style="width:' + pct + '%"></i></div>';
  h += '<div class="metrics mb-0 mt-3">' +
       metric(t('sim.weeklySets'), weekly, '', t('vol.band.' + band.id)) +
       metric(t('sci.confidence'), t('sim.illustrative')) + '</div>';
  h += '<div class="uncertain"><b>' + esc(t('sim.assumptions')) + '</b>' + esc(t('sim.assume')) + '</div>';
  h += '<div class="uncertain mt-2"><b>' + esc(t('sim.limits')) + '</b>' + esc(t('sim.limitBody')) + '</div>';
  h += '<div class="mt-3"><button class="btn quiet sm" data-act="go" data-a1="progress">' +
       esc(t('feature.progress')) + '</button></div>';
  h += '</div>';
  return h;
}
function setSim(k,v){ SIM[k] = v; render(); }

/* ======================================================================== */
/*  EVIDENCE                                                                 */
/* ======================================================================== */
function sciEvidence(){
  const stats = libraryStats();
  let h = '';
  h += '<div class="metrics mb-4">' +
       metric(t('ev.count'), stats.total) +
       metric(t('ev.affecting'), stats.affecting) +
       metric(t('ev.reviewed'), esc(stats.lastReviewed)) + '</div>';
  h += '<div class="uncertain mb-4"><b>' + esc(t('ev.libraryNote')) + '</b>' +
       esc(t('intel.evidenceCaveat')) + ' ' + esc(EVIDENCE_LIBRARY_NOTE) + '</div>';
  if(typeof RESEARCH_CANDIDATES !== 'undefined' && RESEARCH_CANDIDATES.length){
    h += '<details class="dis mb-3"><summary><span class="dis-t">' + esc(t('intel.researchQueue')) + '</span></summary>' +
      '<p class="hint">' + esc(t('intel.researchQueueHint')) + '</p>';
    RESEARCH_CANDIDATES.forEach(e=>{
      h += '<div class="panel inset"><p class="ev-title">' + esc(e.title) + '</p>' +
        '<p class="hint">' + esc(e.authors) + ' · ' + esc(e.journal) + ' ' + e.year + '</p>' +
        '<p class="body-sm">' + esc(t('intel.researchMethod',{studies:e.studies,participants:e.participants,male:e.malePercent,age:e.meanAge})) + '</p>' +
        '<p class="body-sm">' + esc(t('intel.researchResult')) + '</p><p class="hint">' + esc(t('intel.researchLimit')) + '</p>' +
        '<p class="hint">PMID ' + esc(e.pmid) + ' · DOI ' + esc(e.doi) + ' · ' + esc(t('intel.researchChecked',{date:e.checked})) + '</p>' +
        '<a class="btn quiet sm" href="' + esc(e.url) + '" target="_blank" rel="noopener">' + esc(t('ev.openSource')) + '</a></div>';
    });
    h += '</details>';
  }
  EVIDENCE.forEach(e => { h += evidenceCard(e, false); });
  return h;
}

function evidenceCard(e, compactMode){
  if(typeof e === 'string'){
    e = (typeof evidence === 'function') ? evidence(e) : (EVIDENCE || []).filter(x => x.id === e)[0];
  }
  if(!e) return '';
  const driving = canAffectRecommendations(e);
  let h = '<div class="panel inset mt-0 mb-3">';
  h += '<p class="ev-title">' + esc(e.title) + '</p>';
  h += '<div class="chips mb-2">' +
    '<span class="flag plain">' + esc(t('ev.type.' + e.type)) + '</span>' +
    '<span class="flag ' + (e.quality === 'high' ? 'ok' : e.quality === 'moderate' ? 'accent' : 'nodata') + '">' +
      esc(t('ev.quality.' + e.quality)) + '</span>' +
    '<span class="flag ' + (e.reviewStatus === 'reviewed' ? 'ok' : 'warn') + '">' + esc(t('ev.status.' + e.reviewStatus)) + '</span>' +
    (driving ? '<span class="flag ok">' + esc(t('sci.affecting')) + '</span>'
             : '<span class="flag nodata">' + esc(t('sci.notDriving')) + '</span>') +
    '</div>';
  h += '<p class="hint">' + esc(e.authors) + (e.year ? ' · ' + e.year : '') + (e.journal ? ' · ' + esc(e.journal) : '') + '</p>';
  /* A library is scanned, not read. The question stays on the line; the
     findings, the limitations and the relevance open on demand. Uncollapsed,
     twelve entries made twelve screen-heights of dense text. */
  if(!compactMode){
    h += '<details class="ev-more"><summary>' +
      '<span class="ev-q"><b>' + esc(t('ev.question')) + '</b>' + esc(e.question) + '</span>' +
      '</summary><div class="ev-abstract">' +
      '<p><b>' + esc(t('ev.population')) + '</b> ' + esc(e.population || t('intel.unspecified')) + '</p>' +
      '<p><b>' + esc(t('intel.evidenceMethod')) + ':</b> ' + esc(e.methods || t('intel.evidenceMissing')) + '</p>' +
      '<p><b>' + esc(t('intel.evidenceSample')) + ':</b> ' + esc(e.sample || t('intel.evidenceMissing')) + '</p>' +
      '<p><b>' + esc(t('ev.findings')) + '</b> ' + esc(e.findings) + '</p>' +
      '<p><b>' + esc(t('ev.limitations')) + '</b> ' + esc(e.limitations) + '</p>' +
      '<p><b>' + esc(t('ev.relevance')) + '</b> ' + esc(e.relevance) + '</p>' +
      '</div></details>';
  }
  h += '<div class="chips mt-2">' +
    (e.doi ? '<span class="flag plain">' + esc(t('ev.doi')) + ': ' + esc(e.doi) + '</span>' : '') +
    '<span class="flag ' + (e.identifierVerified ? 'ok' : 'warn') + '">' +
      esc(t('ev.verification')) + ': ' + (e.identifierVerified ? esc(t('sci.verified')) : esc(t('sci.unverified'))) + '</span>' +
    '<span class="flag plain">' + esc(t('ev.reviewed')) + ': ' + esc(e.lastReviewed) + '</span>' +
    '</div>';
  if(!e.identifierVerified){
    h += '<p class="hint mt-2">' + esc(t('ev.needsVerification')) + '</p>';
  }
  if(e.url){
    h += '<div class="mt-2"><a class="btn quiet sm" href="' + esc(e.url) +
         '" target="_blank" rel="noopener">' + esc(t('ev.openSource')) + '</a></div>';
  }
  h += '</div>';
  return h;
}

function openEvidence(id){
  const p = sciProgress();
  p.evidenceOpened = p.evidenceOpened || [];
  if(p.evidenceOpened.indexOf(id) < 0) p.evidenceOpened.push(id);
  sciSave();
}

/* ======================================================================== */
/*  WHY ANCESTOR RECOMMENDS THIS                                             */
/* ======================================================================== */
let WHY_PRESENTED = null;
function openWhy(kind, id, dayId, index){
  const s = getState(), presentedAt = Date.now();
  let ex = null, snapshot = null;
  if(kind === 'progression'){
    const plan = recommendationPlan(s, id, dayId, index);
    ex = explainProgression(s, id, presentedAt, plan);
    const rec = EX_BY_ID[id] ? recommend(s,id,presentedAt,plan) : null;
    if(rec) snapshot = {rule:rec.rule,axis:rec.axis,load:rec.load,assistance:rec.assist,
      reps:rec.targetReps,seconds:rec.targetTime,distance:rec.targetDistance,loadUnit:(s.profile || {}).unit || null,
      ...(rec.unitUnclear ? {unitUnclear:true} : {}), ...(rec.unitAssumed ? {unitAssumed:true} : {})};
  }
  if(kind === 'decision'){
    const now = Date.now(), next = s.plan ? nextSession(s, now) : null;
    const selected = dayId && s.plan && Array.isArray(s.plan.sessions) ? s.plan.sessions.find(day=>day.id === dayId) : null;
    const plan = selected || (next && next.session);
    ex = explainDecision(s, plan ? (plan.exercises || []).map(e=>e.id) : [], now, plan);
    if(plan) snapshot = intelligenceDecisionSnapshot(s,plan,presentedAt);
  }
  if(kind === 'recovery')    ex = explainRecovery(s, id, presentedAt);
  if(kind === 'volume')      ex = explainVolume(s, presentedAt);
  if(!ex){ WHY_PRESENTED = null; toast(t('err.generic'),'alert'); return; }
  WHY_PRESENTED = {kind:kind, exerciseId:kind === 'progression' ? id : null,
    planId:dayId || (snapshot && snapshot.planId) || null, presentedAt:presentedAt, snapshot:snapshot};
  sheet(t('sci.whyTitle'), whyPanel(ex, kind, id));
}

function whyPanel(ex, kind, id){
  let h = '';
  h += '<div class="panel inset mt-0 mb-3">' +
       '<p class="eyebrow mb-1">' + esc(t('sci.what')) + '</p>' +
       '<p style="font-size:15px;font-weight:600">' + esc(ex.what) + '</p></div>';

  if(ex.rule){
    h += '<div class="panel inset mt-0 mb-3"><p class="eyebrow mb-1">' +
      esc(t('sci.ruleInfo')) + ' — ' + esc(ex.rule.title) + '</p>' +
      '<p class="hint">' + esc(t('sci.ruleVersion')) + ' ' + ex.rule.version + ' · ' +
      esc(t('sci.ruleUpdated')) + ' ' + esc(ex.rule.updated) + ' · ' +
      esc(t('sci.confidence')) + ': ' + esc(t('ev.quality.' + ex.rule.confidence)) + '</p>' +
      '<p class="body-sm mt-2">' + esc(ex.rule.how) + '</p></div>';
  }

  const block = (titleKey, items) => {
    if(!items || !items.length){
      if(titleKey === 'sci.dataUsed')
        return '<div class="mb-3"><p class="eyebrow mb-1">' +
               esc(t(titleKey)) + '</p><p class="hint">' + esc(t('why.noDataUsed')) + '</p></div>';
      return '';
    }
    return '<div class="mb-3"><p class="eyebrow mb-1">' + esc(t(titleKey)) + '</p>' +
      items.map(i => '<div class="factor ' + (i.kind === 'observation' ? 'up' : i.kind === 'principle' ? 'warn' : '') + '">' +
        '<span class="dot"></span><span class="txt">' + esc(i.text || i) + '</span></div>').join('') + '</div>';
  };
  h += block('sci.goal', [ex.goal]);
  h += block('sci.history', ex.history);
  h += block('sci.prefs', ex.preferences);
  h += block('sci.dataUsed', ex.dataUsed.map(d => ({kind:'observation', text:d})));
  h += block('sci.reasoning', ex.reasoning);
  h += block('sci.assumptions', ex.assumptions.map(a => ({kind:'algorithm', text:a})));
  h += block('sci.missing', ex.missing.map(m => ({kind:'algorithm', text:m})));

  /* evidence driving the rule */
  const evs = ex.rule ? drivingEvidence(ex.rule.ruleId) : [];
  if(evs.length){
    h += '<div class="mb-3"><p class="eyebrow mb-1">' + esc(t('sci.affecting')) + '</p>';
    evs.forEach(e => { h += evidenceCard(e, true); openEvidence(e.id); });
    h += '</div>';
  }

  if(ex.alternatives && ex.alternatives.length){
    /* Framed as the practical next step, because that is what these are:
       things you can actually do with the recommendation in front of you. */
    h += '<div class="mb-3"><p class="eyebrow mb-1">' +
         esc(t('sci.nextStep')) + ' · ' + esc(t('sci.alternatives')) + '</p>' +
         '<p class="hint mb-2">' + esc(t('sci.nextStepHint')) + '</p>' +
      '<div class="tiles">' + ex.alternatives.map(a =>
        '<button class="tile" data-act="closeSheet"><span class="box"></span><span><span class="t">' + esc(a.label) +
        '</span><span class="d">' + esc(a.note) + '</span></span></button>').join('') + '</div></div>';
  }

  if(ex.rule && ex.rule.changelog && ex.rule.changelog.length){
    h += '<details class="dis mb-3"><summary><span class="dis-t">' + esc(t('sci.changelog')) + '</span></summary>' +
      (CURRENT_LANG === 'en' ? '' : '<p class="hint">' + esc(t('sci.changelogEnglish')) + '</p>') +
      ex.rule.changelog.map(c => '<p class="hint">' + esc(c.date) + ' — ' + esc(c.to) + ': ' + esc(c.rationale) + '</p>').join('') + '</details>';
  }

  h += '<div class="uncertain"><b>' + esc(t('sci.legendTitle')) + '</b>' +
    (ex.distinguish||[]).map(d => '<div>' + esc(d.text) + '</div>').join('') + '</div>';

  h += '<p class="hint mt-3">' + esc(t('intel.choiceHint')) + '</p>';
  h += '<div class="row mt-4">' +
    '<button class="btn" data-act="acceptWhy">' + esc(t('sci.accept')) + '</button>' +
    '<button class="btn quiet" data-act="rejectWhy">' + esc(t('sci.reject')) + '</button></div>';

  if(ex.lessons && ex.lessons.length){
    h += '<div class="chips mt-3">' + ex.lessons.map(lid =>
      '<button class="chip sm" data-act="openLessonFromSheet" data-a1="' + lid + '">' + esc(t((lesson(lid)||{titleKey:'sci.title'}).titleKey)) + '</button>').join('') + '</div>';
  }
  return h;
}

function recordWhyChoice(choice){
  if(!WHY_PRESENTED || !['accept','reject'].includes(choice)) return;
  const snapshot = WHY_PRESENTED;
  if(intelCommit(data=>data.responses.push(Object.assign({id:uid(),choice:choice,recordedAt:Date.now()},snapshot)))) WHY_PRESENTED = null;
}
function acceptWhy(){ recordWhyChoice('accept'); }
function rejectWhy(){ recordWhyChoice('reject'); }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { openWhy, whyPanel, evidenceCard, sciAchievements, openExplorer };
}
