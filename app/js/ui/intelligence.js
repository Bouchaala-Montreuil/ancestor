/* Personal intelligence is a disclosure inside Progress, not another tab.
   All forms are optional and their data stays in the existing local record. */

function intelSelect(id, label, options, value, attrs){
  return '<div class="field"><label for="' + esc(id) + '">' + esc(label) + '</label><select id="' + esc(id) + '"' + (attrs ? ' ' + attrs : '') + '>' +
    options.map(o => '<option value="' + esc(o[0]) + '"' + (String(value == null ? '' : value) === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') +
    '</select></div>';
}
function intelField(id, label, type, value, attrs){
  return '<div class="field"><label for="' + esc(id) + '">' + esc(label) + '</label><input id="' + esc(id) + '" type="' + esc(type) +
    '" value="' + esc(value == null ? '' : value) + '" ' + (attrs || '') + '></div>';
}
function intelValue(id){ const el = document.getElementById(id); return el ? String(el.value).trim() : ''; }
function intelChoice(id, allowed){ const v = intelValue(id); return allowed.indexOf(v) >= 0 ? v : ''; }
function intelNumber(id, min, max){
  const raw = intelValue(id); if(raw === '') return null;
  const n = Number(raw); return Number.isFinite(n) && n >= min && n <= max ? n : NaN;
}
function intelWhen(id){
  const value = intelValue(id), time = fromLocalInput(value + 'T12:00');
  return value && Number.isFinite(time) && dateKey(time) === value ? time : NaN;
}
function intelOptions(keys){ return [['',t('intel.unspecified')]].concat(keys.map(k=>[k,t('intel.'+k)])); }

/* Build a replacement instead of mutating the live array until the primary
   write succeeds. A failed write keeps the form and cannot duplicate a row. */
function intelCommit(change){
  const s = getState(), previous = s.intelligence, data = intelligenceData(s);
  const copy = Object.assign({}, previous || {}, {
    context:Object.assign({},data.context), soreness:data.soreness.slice(), nutrition:data.nutrition.slice(),
    measurements:data.measurements.slice(), experiments:data.experiments.slice(),
    forecasts:data.forecasts.slice(), responses:data.responses.slice(), lighterWeeks:data.lighterWeeks.slice(),
    scheduleReviews:data.scheduleReviews.slice(), volumeQuestions:data.volumeQuestions.slice()
  });
  change(copy);
  s.intelligence = copy;
  if(!saveState()){
    s.intelligence = previous;
    toast(t('intel.writeFailed'),'alert');
    return false;
  }
  closeSheet(); render(); savedToast('intel.saved');
  return true;
}
function intelInvalid(){ toast(t('intel.invalid'),'alert'); }

/* A preview is in memory only. Binding it to the complete in-memory state,
   selected plan, local calendar day and storage bytes prevents stale advice or
   an unnoticed other-tab edit from becoming a new workout. Storage is not an
   atomic compare-and-swap; the draft writer checks again at the actual write. */
let INTEL_TIME_PREVIEW = null;
function intelTimePlan(state,dayId){
  const days=state && state.plan && Array.isArray(state.plan.sessions) ? state.plan.sessions : [];
  const matches=days.filter(x=>x && x.id===dayId);
  return matches.length===1 ? matches[0] : null;
}
function intelTimeProtected(){
  if(ACTIVE || RAW_DRAFT!==null || DRAFT_CONFLICT || DRAFT_STORAGE_FAILED || DRAFT_MAIN_PENDING ||
     LOAD_FAILED || STORAGE_READ_FAILED || STORAGE_FAILED || STORE_CONFLICT || LAST_DRAFT_RAW!==null ||
     LAST_STORED_RAW===undefined) return true;
  try{
    return localStorage.getItem(DRAFT_KEY)!==LAST_DRAFT_RAW || localStorage.getItem(STORE_KEY)!==LAST_STORED_RAW;
  }catch(e){return true;}
}
function intelTimeHistoryHtml(state,plan,now,option,history){
  const hst=history || intelligenceTimeHistory(state,plan,now), n=hst.items.length;
  let h='<details class="dis mt-2" data-remember="plan-time-history-'+esc(plan.id)+(option?'-option':'')+'"><summary><span class="dis-t">'+
    esc(t(option?'intel.timeHistoryOption':'intel.timeHistory',{n:intelResponseFormat(n)}))+'</span></summary>';
  if(!n) h+='<p class="uncertain">'+esc(t('intel.timeHistoryEmpty'))+'</p>';
  else if(hst.median===null) h+='<p class="hint">'+esc(t('intel.timeHistorySmall',{n:intelResponseFormat(n)}))+'</p>';
  else h+='<p class="body-sm">'+esc(t('intel.timeHistorySummary',{n:intelResponseFormat(n),median:intelResponseFormat(hst.median),
    min:intelResponseFormat(hst.min),max:intelResponseFormat(hst.max)}))+'</p>';
  if(n>5) h+='<p class="hint">'+esc(t('intel.timeHistoryRecent',{n:intelResponseFormat(5)}))+'</p>';
  hst.items.slice(-5).reverse().forEach(row=>{
    h+='<p class="body-sm">'+esc(t('intel.timeHistoryLine',{date:intelOutcomeTime(row.end),
      elapsed:intelResponseFormat(row.elapsed),timer:intelResponseFormat(row.timer)}))+'</p>';
  });
  if(hst.excluded) h+='<p class="hint">'+esc(t('intel.timeHistoryExcluded',{n:intelResponseFormat(hst.excluded)}))+'</p>';
  return h+'<p class="body-sm">'+esc(t('intel.timeHistoryLimit'))+'</p></details>';
}
function intelTimeDetails(state,plan,now){
  if(!plan) return '';
  const usable=intelligenceTimePlanUsable(plan) && intelTimePlan(state,plan.id)===plan &&
    Number.isInteger(state.plan.restSec) && state.plan.restSec>=1 && state.plan.restSec<=3600;
  let h='<details class="dis mt-2" data-remember="plan-time-'+esc(plan.id)+'" data-intel-time><summary><span class="dis-t">'+
    esc(t('intel.timeOpen'))+'</span></summary><div class="mt-2">';
  if(!usable) return h+'<p class="uncertain">'+esc(t('intel.timeUnavailable'))+'</p></div></details>';
  const preview=INTEL_TIME_PREVIEW && INTEL_TIME_PREVIEW.dayId===plan.id ? INTEL_TIME_PREVIEW : null;
  const current=preview && preview.day===dateKey(now) && preview.state===JSON.stringify(state);
  let baseHistory=null;
  h+='<p class="body-sm">'+esc(t('intel.timeIntro'))+'</p>'+
    '<p class="hint">'+esc(t('intel.timeBase',{minutes:intelResponseFormat(estimatedMinutes(plan,state.plan.restSec))}))+'</p>';
  if(!ACTIVE){
    h+=intelField('intel_time_budget',t('intel.timeInput'),'number',preview ? preview.raw : '',
      'min="5" max="240" step="1" inputmode="numeric" data-in="changeIntelTimeInput"'+
      (current && preview.option.status==='invalid' ? ' aria-invalid="true"' : ''))+
      '<button type="button" class="btn quiet sm" data-act="previewIntelTime" data-a1="'+esc(plan.id)+'">'+
      esc(t('intel.timePreview'))+'</button>';
  }
  h+='<div id="intel-time-result" aria-live="polite">';
  if(preview && !current) h+='<p class="uncertain mt-2" tabindex="-1" data-time-status>'+esc(t('intel.timeStale'))+'</p>';
  else if(current){
    const result=preview.option;
    if(result.status==='invalid') h+='<p class="uncertain mt-2" tabindex="-1" data-time-status>'+esc(t('intel.timeInvalid'))+'</p>';
    else if(result.status==='safety') h+='<p class="uncertain mt-2" tabindex="-1" data-time-status>'+esc(t('intel.timeSafety'))+'</p>';
    else if(result.status==='already') h+='<p class="body-sm mt-2" tabindex="-1" data-time-status>'+esc(t('intel.timeAlready',{
      minutes:intelResponseFormat(result.originalMinutes)}))+'</p>';
    else if(result.status==='unfit') h+='<p class="uncertain mt-2" tabindex="-1" data-time-status>'+esc(t('intel.timeUnfit',{
      minutes:intelResponseFormat(result.minMinutes)}))+'</p>';
    else if(result.status==='shorter'){
      h+='<div class="panel inset mt-2"><h3 class="sub" tabindex="-1" data-time-status>'+esc(t('intel.timeOptionTitle'))+'</h3>'+
        '<p class="body-sm">'+esc(t('intel.timeOptionEstimate',{original:intelResponseFormat(result.originalMinutes),
          minutes:intelResponseFormat(result.minutes),budget:intelResponseFormat(result.budget)}))+'</p>';
      result.plan.exercises.forEach((entry,i)=>{
        const before=plan.exercises[i];
        if(before.sets!==entry.sets) h+='<p class="body-sm">'+esc(t('intel.timeChange',{exercise:t('ex.'+entry.id),
          before:intelResponseFormat(before.sets),after:intelResponseFormat(entry.sets)}))+'</p>';
      });
      const priorities=emphasisMuscles(state.profile || {});
      h+='<p class="hint">'+esc(t('intel.timeRule'))+'</p><p class="hint">'+esc(priorities.length ?
        t('intel.timePriorities',{muscles:priorities.map(id=>t('mg.'+id)).join(', ')}) : t('intel.timeNoPriorities'))+'</p>'+
        '<p class="body-sm">'+esc(t('intel.timeLimit'))+'</p><p class="body-sm">'+esc(t('intel.timePrivacy'))+'</p>';
      const optionHistory=intelligenceTimeHistory(state,result.plan,now);
      if(optionHistory.median!==null && optionHistory.median>result.budget) h+='<p class="uncertain">'+esc(t('intel.timeHistoryOver',{
        median:intelResponseFormat(optionHistory.median)}))+'</p>';
      h+=intelTimeHistoryHtml(state,result.plan,now,true,optionHistory);
      h+=intelTimeProtected() ? '<p class="uncertain">'+esc(t('intel.timeProtected'))+'</p>' :
        '<button type="button" class="btn sm mt-2" data-act="startIntelTime" data-a1="'+esc(plan.id)+'">'+esc(t('intel.timeStart'))+'</button>';
      h+='</div>';
    }
    if(result.status==='already'){
      baseHistory=intelligenceTimeHistory(state,plan,now);
      if(baseHistory.median!==null && baseHistory.median>preview.budget) h+='<p class="uncertain">'+esc(t('intel.timeHistoryOver',{
        median:intelResponseFormat(baseHistory.median)}))+'</p>';
    }
  }
  h+='</div>'+intelTimeHistoryHtml(state,plan,now,false,baseHistory);
  return h+'</div></details>';
}
function changeIntelTimeInput(){
  INTEL_TIME_PREVIEW=null;
  const input=document.getElementById('intel_time_budget'), out=document.getElementById('intel-time-result');
  if(input) input.removeAttribute('aria-invalid');
  if(out) out.innerHTML='<p class="uncertain mt-2">'+esc(t('intel.timeStale'))+'</p>';
}
function previewIntelTime(dayId){
  const state=getState(), now=Date.now(), plan=intelTimePlan(state,dayId), raw=intelValue('intel_time_budget');
  if(!plan || PLAN_DAY!==dayId){toast(t('intel.timeStale'),'alert');return;}
  const budget=raw==='' ? NaN : Number(raw);
  const option=intelligenceTimeOption(state,plan,budget,now);
  INTEL_TIME_PREVIEW={dayId:dayId,raw:raw,budget:budget,option:option,day:dateKey(now),state:JSON.stringify(state)};
  render();
  const out=document.querySelector('#intel-time-result [data-time-status]');
  if(out) out.focus();
}
function startIntelTime(dayId){
  const preview=INTEL_TIME_PREVIEW, state=getState();
  if(intelTimeProtected()){toast(t('intel.timeProtected'),'alert');return;}
  function fresh(now){
    const plan=intelTimePlan(state,dayId);
    if(state!==getState() || !preview || preview.dayId!==dayId || PLAN_DAY!==dayId || intelValue('intel_time_budget')!==preview.raw ||
       preview.day!==dateKey(now) || preview.state!==JSON.stringify(state) || !plan) return null;
    const result=intelligenceTimeOption(state,plan,preview.budget,now);
    if(result.status!=='shorter' || JSON.stringify(result)!==JSON.stringify(preview.option)) return null;
    return {plan:plan,result:result};
  }
  const now=Date.now(), checked=fresh(now);
  if(!checked){toast(t('intel.timeStale'),'alert');return;}
  const ids=checked.plan.exercises.map(e=>e.id), decision=decide(state,ids,now).state;
  const conflicts=filteredExercises(checked.plan.exercises,state.profile || {});
  const begin=()=>{
    const start=Date.now(), current=fresh(start);
    if(intelTimeProtected() || !draftCanStart()){toast(t('intel.timeProtected'),'alert');return;}
    if(!current || decide(state,ids,start).state!==decision){toast(t('intel.timeStale'),'alert');return;}
    const result=current.result;
    const metadata={version:1,budget:result.budget,originalMinutes:result.originalMinutes,minutes:result.minutes,
      original:current.plan.exercises.map(e=>({id:e.id,sets:e.sets}))};
    INTEL_TIME_PREVIEW=null;
    beginPlannedSession(state,result.plan,start,metadata,current.plan);
  };
  const reviewConflicts=()=>{
    if(!fresh(Date.now()) || intelTimeProtected()){toast(t('intel.timeStale'),'alert');return;}
    if(conflicts.length) requestScreenReview(t('workout.conflictStart',{list:filteredNames(conflicts)}),begin);
    else begin();
  };
  if(decision==='stop') requestScreenReview(t('workout.stopTitle')+'\n\n'+t('workout.stopConfirm'),reviewConflicts);
  else reviewConflicts();
}

/* A priority choice is only an in-memory preview until the person explicitly
   starts it. The same cross-tab, draft, state, day and confirmation checks as
   the time option protect the saved plan and any existing workout. */
let INTEL_PRIORITY_PREVIEW=null, INTEL_PRIORITY_INPUT=null;
function intelPriorityDetails(state,plan,now){
  if(!plan || ACTIVE) return '';
  const c=intelTimePlan(state,plan.id)===plan ? intelligencePriorityCandidates(state,plan,now) : {status:'invalid'};
  let h='<details class="dis mt-2" data-remember="plan-priority-'+esc(plan.id)+'" data-intel-priority><summary><span class="dis-t">'+
    esc(t('intel.priorityOpen'))+'</span></summary><div class="mt-2"><p class="body-sm">'+esc(t('intel.priorityIntro'))+'</p>';
  if(c.status!=='available'){
    h+='<p class="uncertain">'+esc(t('intel.priorityStatus.'+c.status,{cap:intelResponseFormat(c.cap || 0)}))+'</p>';
    if(c.status==='priorities') h+='<button type="button" class="link-btn" data-act="go" data-a1="profile">'+esc(t('intel.priorityProfile'))+'</button>';
    return h+'</div></details>';
  }
  const saved=INTEL_PRIORITY_INPUT && INTEL_PRIORITY_INPUT.dayId===plan.id ? INTEL_PRIORITY_INPUT : null;
  const target=saved && c.targets.includes(saved.target) ? saved.target : c.targets[0];
  const donor=saved && c.donors.includes(saved.donor) ? saved.donor : c.donors[0];
  /* Keep selected exercise names legible on narrow phones; the focus muscle
     is named in the preview rather than appended to every long option. */
  const label=id=>t('ex.'+id);
  h+='<p class="hint">'+esc(t('intel.priorityGuard',{cap:intelResponseFormat(c.cap)}))+'</p>'+
    intelSelect('intel_priority_target',t('intel.priorityTarget'),c.targets.map(id=>[id,label(id)]),target,'data-in="changeIntelPriorityInput"')+
    intelSelect('intel_priority_donor',t('intel.priorityDonor'),c.donors.map(id=>[id,label(id)]),donor,'data-in="changeIntelPriorityInput"')+
    '<button type="button" class="btn quiet sm" data-act="previewIntelPriority" data-a1="'+esc(plan.id)+'">'+esc(t('intel.priorityPreview'))+'</button>';
  const preview=INTEL_PRIORITY_PREVIEW && INTEL_PRIORITY_PREVIEW.dayId===plan.id ? INTEL_PRIORITY_PREVIEW : null;
  const current=preview && preview.day===dateKey(now) && preview.state===JSON.stringify(state) &&
    preview.target===target && preview.donor===donor;
  h+='<div id="intel-priority-result" aria-live="polite">';
  if(preview && !current) h+='<p class="uncertain mt-2" tabindex="-1" data-priority-status>'+esc(t('intel.priorityStale'))+'</p>';
  else if(current){
    const o=preview.option;
    if(o.status!=='option') h+='<p class="uncertain mt-2" tabindex="-1" data-priority-status>'+esc(t('intel.priorityStatus.'+o.status))+'</p>';
    else{
      const change=id=>{
        const before=plan.exercises.find(x=>x.id===id), after=o.plan.exercises.find(x=>x.id===id);
        return '<p class="body-sm">'+esc(t('intel.priorityChange',{exercise:t('ex.'+id),
          before:intelResponseFormat(before.sets),after:intelResponseFormat(after.sets)}))+'</p>';
      };
      h+='<div class="panel inset mt-2"><h3 class="sub" tabindex="-1" data-priority-status>'+esc(t('intel.priorityOptionTitle'))+'</h3>'+
        '<p class="body-sm">'+esc(t('intel.priorityChosen',{muscle:t('mg.'+o.muscle)}))+'</p>'+change(o.targetId)+change(o.donorId);
      for(const [id,key] of [[o.targetId,'target'],[o.donorId,'donor']]){
        const item=o.history[key], b=item.baseline;
        h+='<p class="hint">'+esc(t('intel.priorityHistory',{exercise:t('ex.'+id),sets:intelResponseFormat(item.work.sets),
          sessions:intelResponseFormat(item.work.sessions)}))+'</p>'+
          '<p class="hint">'+esc(t('intel.priorityBaseline',{load:intelResponseFormat(b.w),unit:o.unit,
            reps:intelResponseFormat(b.r),date:intelOutcomeTime(b.date)}))+'</p>';
      }
      h+='<p class="hint">'+esc(t('intel.priorityGate',{sleep:intelResponseFormat(o.gate.sleep.hours),
        date:intelOutcomeTime(o.gate.sleep.end),fatigue:t('feel.'+['none','mild','moderate','high'][o.gate.fatigue.level]),
        felt:intelOutcomeTime(o.gate.fatigue.date)}))+'</p>';
      if(o.questions.length) h+='<p class="hint">'+esc(t('intel.priorityQuestion'))+'</p>';
      h+='<p class="body-sm">'+esc(t('intel.priorityLimit'))+'</p><p class="hint">'+esc(t('intel.priorityPrivacy'))+'</p>';
      h+=intelTimeProtected() ? '<p class="uncertain">'+esc(t('intel.timeProtected'))+'</p>' :
        '<button type="button" class="btn sm mt-2" data-act="startIntelPriority" data-a1="'+esc(plan.id)+'">'+esc(t('intel.priorityStart'))+'</button>';
      h+='</div>';
    }
  }
  return h+'</div></div></details>';
}
function changeIntelPriorityInput(){
  INTEL_PRIORITY_INPUT={dayId:PLAN_DAY,target:intelValue('intel_priority_target'),donor:intelValue('intel_priority_donor')};
  INTEL_PRIORITY_PREVIEW=null;
  const out=document.getElementById('intel-priority-result');
  if(out) out.innerHTML='<p class="uncertain mt-2">'+esc(t('intel.priorityStale'))+'</p>';
}
function previewIntelPriority(dayId){
  const state=getState(), now=Date.now(), plan=intelTimePlan(state,dayId);
  if(!plan || PLAN_DAY!==dayId){toast(t('intel.priorityStale'),'alert');return;}
  const target=intelValue('intel_priority_target'), donor=intelValue('intel_priority_donor');
  const option=intelligencePriorityOption(state,plan,target,donor,now);
  INTEL_PRIORITY_INPUT={dayId:dayId,target:target,donor:donor};
  INTEL_PRIORITY_PREVIEW={dayId:dayId,target:target,donor:donor,day:dateKey(now),state:JSON.stringify(state),option:option};
  render();const result=document.querySelector('#intel-priority-result [data-priority-status]');
  if(result) result.focus();
}
function startIntelPriority(dayId){
  const preview=INTEL_PRIORITY_PREVIEW;
  if(intelTimeProtected()){toast(t('intel.timeProtected'),'alert');return;}
  function fresh(now){
    const state=getState(), plan=intelTimePlan(state,dayId);
    if(!preview || preview.dayId!==dayId || PLAN_DAY!==dayId || preview.day!==dateKey(now) ||
       preview.state!==JSON.stringify(state) || !plan || intelValue('intel_priority_target')!==preview.target ||
       intelValue('intel_priority_donor')!==preview.donor) return null;
    const result=intelligencePriorityOption(state,plan,preview.target,preview.donor,now);
    if(result.status!=='option' || JSON.stringify(result)!==JSON.stringify(preview.option)) return null;
    return {state:state,plan:plan,result:result};
  }
  const checked=fresh(Date.now());
  if(!checked){toast(t('intel.priorityStale'),'alert');return;}
  requestScreenReview(t('intel.priorityConfirm',{target:t('ex.'+checked.result.targetId),donor:t('ex.'+checked.result.donorId)}),()=>{
    const now=Date.now(), current=fresh(now);
    if(intelTimeProtected() || !draftCanStart()){toast(t('intel.timeProtected'),'alert');return;}
    if(!current){toast(t('intel.priorityStale'),'alert');return;}
    const result=current.result;
    const metadata={version:1,targetId:result.targetId,donorId:result.donorId,muscle:result.muscle,
      priorities:result.priorities.slice(),unit:result.unit,gate:result.gate,history:result.history,
      original:current.plan.exercises.map(e=>({id:e.id,sets:e.sets,reps:e.reps.slice(),rir:e.rir}))};
    INTEL_PRIORITY_PREVIEW=null;
    beginPlannedSession(current.state,result.plan,now,null,current.plan,metadata);
  });
}

function intelPriorityOutcomeHtml(state,session,now){
  const snap=session && session.decisionSnapshot;
  if(!snap || (!Object.prototype.hasOwnProperty.call(snap,'priorityOption') && snap.adaptationKind!=='priority-v1')) return '';
  const outcome=intelligencePriorityOutcome(state,session,now);
  let h='<div class="panel inset" data-intel-priority-outcome><h3 class="sub">'+esc(t('intel.priorityOutcomeTitle'))+'</h3>';
  if(!outcome) return h+'<p class="uncertain">'+esc(t('intel.priorityOutcomeUnavailable'))+'</p></div>';
  h+='<p class="body-sm">'+esc(t('intel.priorityOutcomeFocus',{muscle:t('mg.'+outcome.muscle)}))+'</p>';
  outcome.items.forEach(row=>{
    h+='<p class="body-sm">'+esc(t('intel.priorityOutcomeRow',{exercise:t('ex.'+row.id),
      before:intelResponseFormat(row.before),planned:intelResponseFormat(row.planned),
      recorded:row.recorded===null ? '—' : intelResponseFormat(row.recorded)}))+'</p>';
    if(!row.historyOK) h+='<p class="uncertain">'+esc(t('intel.prioritySourceChanged'))+'</p>';
    else if(!row.comparison) h+='<p class="hint">'+esc(t('intel.priorityNoMatch'))+'</p>';
    else{
      const r=row.comparison;
      h+='<p class="hint">'+esc(t('intel.priorityCompare',{old:intelResponseFormat(r.before.w),
        current:intelResponseFormat(r.after),unit:r.unit,reps:intelResponseFormat(r.before.r),
        date:intelOutcomeTime(r.before.date)}))+'</p>';
    }
  });
  h+='<p class="body-sm">'+esc(t(outcome.matches?'intel.priorityOutcomeMatch':'intel.priorityOutcomeDifferent'))+'</p>';
  if(!outcome.gateSources) h+='<p class="uncertain">'+esc(t('intel.priorityGateChanged'))+'</p>';
  return h+'<p class="hint">'+esc(t('intel.priorityOutcomeLimit'))+'</p></div>';
}

/* One disclosure combines the same safety assessment with relevant logged
   context. Sequence and nutrition are explanations, not prescriptions. */
function intelPlanDetails(assessment,dayId,plan){
  if(!assessment || !assessment.context) return '';
  const c=assessment.context, seq=assessment.sequence;
  let h='<details class="dis mt-2" data-remember="plan-intelligence-'+esc(dayId)+'"><summary><span class="dis-t">'+
    esc(t('intel.planDetails'))+'</span></summary><div class="mt-2">'+
    '<p class="hint">'+esc(t('intel.planDetailsIntro'))+'</p>';
  if(c.sleep.source==='logged') h+='<p class="body-sm">'+esc(t('intel.planSleepLogged',{
    n:intelResponseFormat(c.sleep.n),h:intelResponseFormat(c.sleep.hours)}))+'</p>';
  else if(c.sleep.source==='usual') h+='<p class="body-sm">'+esc(t('intel.planSleepUsual',{h:intelResponseFormat(c.sleep.hours)}))+'</p>';
  else h+='<p class="uncertain">'+esc(t('intel.planSleepMissing'))+'</p>';
  h+='<p class="body-sm">'+esc(c.fatigue ? t('intel.planFatigue',{
    level:t('feel.'+['none','mild','moderate','high'][c.fatigue.level]),date:intelResponseTime(c.fatigue.date)}) :
    t('intel.planFatigueMissing'))+'</p>'+
    '<p class="hint">'+esc(c.nutritionDays14 ? t('intel.planNutrition',{n:intelResponseFormat(c.nutritionDays14)}) :
      t('intel.planNutritionMissing'))+'</p>';
  if(c.minutes!==null) h+='<p class="hint">'+esc(c.preferredMinutes!==null ?
    t('intel.planTime',{minutes:intelResponseFormat(c.minutes),available:intelResponseFormat(c.preferredMinutes)}) :
    t('intel.planTimeOnly',{minutes:intelResponseFormat(c.minutes)}))+'</p>';
  if(c.schedule){
    h+='<p class="hint">'+esc(t('intel.schedulePlanContext',{available:intelResponseFormat(c.schedule.availableDays),
      intended:intelResponseFormat(c.schedule.intendedDays),recorded:intelResponseFormat(c.schedule.recorded)}))+'</p>';
    if(c.schedule.ambiguous || c.schedule.unplaced) h+='<p class="hint">'+esc(t('intel.scheduleSourcesUncertain'))+'</p>';
  }
  if(Array.isArray(c.volumeQuestions) && c.volumeQuestions.length){
    c.volumeQuestions.forEach(q=>{h+='<p class="hint">'+esc(t('intel.volumeQPlan',{exercise:t('ex.'+q.exerciseId)}))+'</p>';});
    h+='<button type="button" class="link-btn" data-act="openIntelVolumeQuestions" data-a1="'+
      esc(c.volumeQuestions[0].exerciseId)+'">'+esc(t('intel.volumeQOpen'))+'</button>';
  }
  if(assessment.muscles.length){
    h+='<h3 class="sub">'+esc(t('intel.planMusclesTitle'))+'</h3>';
    assessment.muscles.forEach(row=>{
      const vars={muscle:t('mg.'+row.muscle),status:t('intel.'+row.status),
        direct:intelResponseFormat(row.direct7),secondary:intelResponseFormat(row.secondary7)};
      h+='<p class="body-sm">'+esc(t(row.last===null ? 'intel.planMuscleMissing' : 'intel.planMuscle',vars))+
        (row.soreness===null ? '' : ' '+esc(t('intel.planMuscleSore',{
          level:t('feel.'+['none','mild','moderate','high'][row.soreness])})))+'</p>';
    });
    h+='<p class="hint">'+esc(t('intel.exposureNote'))+'</p>';
  }
  h+='<h3 class="sub">'+esc(t('intel.planSequenceTitle'))+'</h3>';
  if(!seq) h+='<p class="uncertain">'+esc(t('intel.planSequenceUnavailable'))+'</p>';
  else{
    h+='<p class="hint">'+esc(t('intel.planSequenceIntro'))+'</p>';
    const overlaps=intelligenceSequenceOverlaps(seq);
    if(!overlaps.length) h+='<p class="hint">'+esc(t('intel.planNoOverlap'))+'</p>';
    overlaps.slice(0,3).forEach(row=>{
      const names=row.earlier.slice(0,3).map(id=>t('ex.'+id));
      if(row.earlier.length>3) names.push(t('intel.planMoreExercises',{n:intelResponseFormat(row.earlier.length-3)}));
      h+='<p class="body-sm">'+esc(t('intel.planOverlap',{exercise:t('ex.'+row.id),sets:intelResponseFormat(row.sets),
        earlier:names.join(', '),muscle:t('mg.'+row.muscle)}))+'</p>';
    });
    if(overlaps.length>3) h+='<p class="hint">'+esc(t('intel.planMoreOverlaps',{n:intelResponseFormat(overlaps.length-3)}))+'</p>';
    const first=seq.items.findIndex(row=>seq.priority.includes(row.primary));
    if(first>0){
      const row=seq.items[first];
      h+='<p class="body-sm">'+esc(t('intel.planPriority',{n:intelResponseFormat(first+1),
        exercise:t('ex.'+row.id),muscle:t('mg.'+row.primary)}))+'</p>';
    }
  }
  h+=intelPriorityDetails(getState(),plan,Date.now());
  h+=intelTimeDetails(getState(),plan,Date.now());
  h+='<p class="mt-2"><button type="button" class="link-btn" data-act="openIntelSchedule">'+esc(t('intel.scheduleOpen'))+'</button></p>';
  if(assessment.responseExercise){
    h+='<p class="mt-2"><button type="button" class="link-btn" data-act="openIntelResponse" data-a1="'+
      esc(assessment.responseExercise)+'">'+esc(t('intel.planResponseLink',{
        exercise:t('ex.'+assessment.responseExercise)}))+'</button></p>';
  }
  return h+'</div></details>';
}

function intelSequenceChoice(choice){
  return t(choice==='planned' ? 'intel.sequencePlanned' : choice==='different' ? 'intel.sequenceDifferent' : 'intel.sequenceUnsure');
}
/* Recompute on every open and every click; never infer an order from array
   position. A checksum binds a voluntary report to the shown rows/counts. */
function openIntelSequence(id){
  const s=getState(), session=intelligenceResponseUnique(s.sessions,id);
  if(!session){toast(t('intel.sequenceStaleAction'),'alert');return;}
  const host=document.getElementById('sheetHost'), replacing=!!(host && host.contains(document.activeElement));
  const evidence=intelligenceSequenceEvidence(s,session,Date.now());
  const report=intelligenceSequenceReport(s,session,Date.now());
  let h='<p class="body-sm">'+esc(t('intel.sequenceIntro'))+'</p>'+
    '<p class="hint">'+esc(t('intel.sequencePrivacy'))+'</p>';
  if(!evidence) h+='<p class="uncertain">'+esc(t('intel.sequenceUnavailable'))+'</p>';
  else{
    h+='<div class="panel inset"><h3 class="sub">'+esc(t('intel.planSequenceTitle'))+'</h3>';
    evidence.sequence.items.forEach((item,i)=>{
      h+='<p class="body-sm">'+esc(t('intel.sequenceLine',{n:intelResponseFormat(i+1),
        exercise:t('ex.'+item.id),sets:intelResponseFormat(evidence.counts[i])}))+'</p>';
    });
    h+='</div><p class="body-sm">'+esc(t('intel.sequenceQuestion'))+'</p>'+
      '<p class="hint" data-sequence-current>'+esc(report ? t('intel.sequenceCurrent',{
        choice:intelSequenceChoice(report.choice),date:intelResponseTime(report.recordedAt)}) :
        session.sequenceReport ? t('intel.sequenceChanged') : t('intel.sequenceUnanswered'))+'</p>'+
      '<div class="row" role="group" aria-label="'+esc(t('intel.sequenceQuestion'))+'">';
    ['planned','different','unsure'].forEach(choice=>{
      h+='<button type="button" class="btn quiet sm" data-act="saveIntelSequence" data-a1="'+esc(id)+
        '" data-a2="'+choice+'" data-a3="'+esc(evidence.checksum)+'" aria-pressed="'+
        (report && report.choice===choice?'true':'false')+'">'+esc(intelSequenceChoice(choice))+'</button>';
    });
    h+='</div>';
  }
  if(session.sequenceReport){
    h+='<div class="row mt-2"><button type="button" class="btn danger sm" data-act="deleteIntelSequence" data-a1="'+esc(id)+
      '" data-a2="'+esc(intelligenceResponseChecksum(session.sequenceReport))+'">'+esc(t('intel.sequenceDelete'))+'</button></div>';
  }
  if(!session.decisionSnapshot || !session.decisionSnapshot.responseProfile){
    h+='<p class="hint mt-2">'+esc(t('intel.sequenceCaptureNote'))+'</p>'+
      '<button type="button" class="link-btn" data-act="openIntelResponse">'+esc(t('intel.responseProfile'))+'</button>';
  }
  h+='<p class="hint mt-2">'+esc(t('intel.responseSequenceMethod'))+'</p>';
  sheet(t('intel.sequenceReview'),h);
  if(replacing && host){
    const button=host.querySelector('[data-act="saveIntelSequence"][aria-pressed="true"]') ||
      host.querySelector('[data-act="saveIntelSequence"]') || host.querySelector('[data-act="closeSheet"]');
    if(button){button.focus();setTimeout(()=>{if(button.isConnected) button.focus();},0);}
  }
}
function saveIntelSequence(id,choice,expected){
  const s=getState(), session=intelligenceResponseUnique(s.sessions,id), now=Date.now();
  const evidence=session && intelligenceSequenceEvidence(s,session,now);
  if(!evidence || evidence.checksum!==expected || !['planned','different','unsure'].includes(choice)){
    toast(t('intel.sequenceStaleAction'),'alert');return;
  }
  const previous=session.sequenceReport;
  session.sequenceReport={version:1,choice:choice,recordedAt:now,checksum:evidence.checksum};
  if(!saveState()){
    if(previous===undefined) delete session.sequenceReport; else session.sequenceReport=previous;
    toast(t('intel.writeFailed'),'alert');return;
  }
  savedToast('intel.saved');openIntelSequence(id);
}
function deleteIntelSequence(id,expected,opener){
  const s=getState(), session=intelligenceResponseUnique(s.sessions,id);
  if(!session || !session.sequenceReport || intelligenceResponseChecksum(session.sequenceReport)!==expected){
    toast(t('intel.sequenceStaleAction'),'alert');return;
  }
  requestActionReview(t('intel.sequenceDeleteConfirm'),()=>{
    if(intelligenceResponseUnique(getState().sessions,id)!==session || !session.sequenceReport ||
       intelligenceResponseChecksum(session.sequenceReport)!==expected){toast(t('intel.sequenceStaleAction'),'alert');return;}
    const previous=session.sequenceReport;
    delete session.sequenceReport;
    if(!saveState()){
      session.sequenceReport=previous;toast(t('intel.writeFailed'),'alert');return;
    }
    savedToast('intel.saved');openIntelSequence(id);
  },opener);
}

/* Compare what was shown at start with the subsequently saved sets. No claim
   about prediction accuracy, tissue growth, technique or effort is inferred. */
function intelSessionReview(state, session){
  const snap = session && session.decisionSnapshot;
  const began=intelligenceSessionTime(session && session.startedAt), completed=intelligenceSessionTime(session && session.date);
  if(!snap || !intelligenceDate(snap.at) || !began || !completed ||
     snap.at > began || completed < began || !Array.isArray(snap.exercises)) return '';
  const currentUnit = state.profile && state.profile.unit;
  const comparableUnit = (snap.loadUnit === 'kg' || snap.loadUnit === 'lb') &&
    snap.loadUnit === currentUnit && sessionLoadMatches(session,currentUnit,false);
  let h = '<div class="panel"><h3 class="sub">' + esc(t('intel.sessionReview',{date:dateKey(completed)})) + '</h3>' +
    '<p class="hint">' + esc(t('intel.sessionReviewHint')) + '</p>';
  const seen = new Set();
  let duplicates = false;
  snap.exercises.forEach(item=>{
    const ex = item && typeof item.id==='string' && Object.prototype.hasOwnProperty.call(EX_BY_ID,item.id) ? EX_BY_ID[item.id] : null;
    if(!ex || seen.has(item.id)) return;
    seen.add(item.id);
    const repeated = snap.exercises.filter(x=>x && x.id===item.id).length > 1;
    if(repeated) duplicates = true;
    const rows = Array.isArray(session.exercises) ? session.exercises : [];
    const sets = rows.filter(row=>row && row.id===item.id)
      .flatMap(row=>workingSets(Array.isArray(row.sets) ? row.sets : []))
      .filter(st=>isSetComplete(st,ex));
    const safeTarget=!repeated && comparableUnit ? intelligenceSessionTarget(snap,item.id,currentUnit) : null;
    let target = safeTarget ? recommendationTextPlain(safeTarget,ex) : '';
    if(!target) target = t(repeated || comparableUnit ? 'intel.targetUnknown' : 'intel.unitUnknown');
    const lastSet=sets[sets.length-1];
    const needsUnit=lastSet && exerciseUsesRecordedLoad(ex,[lastSet]);
    const actual = !sets.length ? t('intel.notLogged') : needsUnit &&
      !sessionLoadMatches(session,currentUnit,false) ? t('intel.outcomeActualUnit') :
      formatSet(lastSet,ex,state.profile || {});
    h += '<p class="body-sm"><b>' + esc(t('ex.'+item.id)) + '</b> · ' +
      esc(t('intel.targetActual',{target:target,actual:actual,sets:sets.length})) + '</p>';
    if(safeTarget && safeTarget.unitAssumed) h += '<p class="hint">'+esc(t('intel.unitLegacyAssumed'))+'</p>';
  });
  if(duplicates) h += '<p class="hint">' + esc(t('intel.duplicateSession')) + '</p>';
  if(snap.sequence && intelligenceResponseId(session) && intelligenceResponseUnique(state.sessions,session.id))
    h += '<button type="button" class="link-btn" data-act="openIntelSequence" data-a1="'+esc(session.id)+'">'+
      esc(t('intel.sequenceReview'))+'</button>';
  const sessions=Array.isArray(state.sessions) ? state.sessions : [];
  let source=session, index=sessions.indexOf(session);
  if(index<0){
    /* trainingModel normalizes digit-string dates in a shallow clone. Find
       the original only through a unique ID and exact normalized content;
       duplicated or changed records must not be guessed. */
    const candidate=intelligenceResponseUnique(sessions,intelligenceResponseId(session));
    const date=candidate && typeof candidate.date==='string' ? intelligenceSessionTime(candidate.date) : null;
    if(date && JSON.stringify(Object.assign({},candidate,{date:date}))===JSON.stringify(session)){
      source=candidate; index=sessions.indexOf(candidate);
    }
  }
  if(index>=0) h+=intelWorkoutReviewButton(source,index);
  return h + '</div>';
}

/* The history control names the indexed record and a non-security checksum.
   It only opens a read-only view, but a stale row must not show another log. */
function intelWorkoutReviewButton(session,index){
  const date=intelligenceSessionTime(session && session.date);
  return '<button type="button" class="link-btn" data-act="openIntelWorkoutOutcome" data-a1="'+index+
    '" data-t1="n" data-a2="'+esc(intelligenceResponseChecksum(session))+'" aria-label="'+
    esc(t('intel.outcomeOpen')+' · '+(date ? dateLabel(date) : '—'))+'">'+
    esc(t('intel.outcomeOpen'))+'</button>';
}
/* Seconds and the local UTC offset distinguish separate sessions within a
   minute and the repeated clock hour at a daylight-saving transition. */
function intelOutcomeTime(ms){
  const d=new Date(ms), offset=-d.getTimezoneOffset(), absolute=Math.abs(offset);
  const zone=(offset>=0 ? '+' : '−')+pad(Math.floor(absolute/60))+':'+pad(absolute%60);
  return numExpr(dateKey(ms)+' '+hhmm(ms)+':'+pad(d.getSeconds())+' UTC'+zone);
}
function intelOutcomePair(row,unit){
  return t('intel.responsePair',{before:intelOutcomeTime(row.before.date),after:intelOutcomeTime(row.date),
    old:intelResponseFormat(row.before.w),current:intelResponseFormat(row.after.w),unit:unit,
    reps:intelResponseFormat(row.before.r),change:intelResponsePercent(row.change)});
}
function intelTimeOutcomeHtml(state,session,now){
  const snap=session && session.decisionSnapshot;
  if(!snap || !Object.prototype.hasOwnProperty.call(snap,'timeOption')) return '';
  const outcome=intelligenceTimeOutcome(state,session,now);
  let h='<div class="panel inset" data-intel-time-outcome><h3 class="sub">'+esc(t('intel.timeOutcomeTitle'))+'</h3>';
  if(!outcome) return h+'<p class="uncertain">'+esc(t('intel.timeOutcomeUnavailable'))+'</p></div>';
  h+='<p class="body-sm">'+esc(t('intel.timeOutcome',{budget:intelResponseFormat(outcome.budget),
    original:intelResponseFormat(outcome.originalMinutes),estimate:intelResponseFormat(outcome.minutes),
    elapsed:intelResponseFormat(outcome.elapsed),timer:intelResponseFormat(outcome.timer)}))+'</p>';
  outcome.changes.forEach(row=>{
    h+='<p class="body-sm">'+esc(t('intel.timeChange',{exercise:t('ex.'+row.id),
      before:intelResponseFormat(row.before),after:intelResponseFormat(row.after)}))+'</p>';
  });
  return h+'<p class="body-sm">'+esc(t(outcome.matches?'intel.timeOutcomeMatch':'intel.timeOutcomeDifferent'))+'</p>'+
    '<p class="hint">'+esc(t('intel.timeOutcomeLimit'))+'</p></div>';
}
function openIntelWorkoutOutcome(index,expected){
  const s=getState(), session=Number.isInteger(index) && index>=0 && Array.isArray(s.sessions) ? s.sessions[index] : null;
  if(!session || intelligenceResponseChecksum(session)!==expected){toast(t('intel.sequenceStaleAction'),'alert');return;}
  const now=Date.now(), report=intelligenceSessionOutcome(s,session,now);
  let h='<p class="body-sm">'+esc(t('intel.outcomeIntro'))+'</p>'+intelTimeOutcomeHtml(s,session,now)+
    intelPriorityOutcomeHtml(s,session,now);
  if(!report) h+='<p class="uncertain">'+esc(t('intel.outcomeUnavailable'))+'</p>';
  else{
    h+='<p class="body-sm"><b>'+esc(t('intel.outcomeStart',{status:t('intel.'+report.status)}))+'</b></p>';
    const groups={fresh:'muscle',rec:'muscle',localSoreness:'muscle',sleep:'sleep',sleepvar:'sleep',sleepwin:'sleep',
      shift:'schedule',shiftNext:'schedule',familyContext:'schedule',illness:'health',joint:'health',sore:'health',
      fat:'health',medicalContext:'health',ageContext:'context',stressContext:'context',perf:'performance'};
    const categories=[...new Set(report.reasons.map(k=>Object.prototype.hasOwnProperty.call(groups,k) ? groups[k] : null).filter(Boolean))];
    if(categories.length) h+='<p class="hint">'+esc(t('intel.outcomeReasons',{
      categories:categories.map(k=>t('intel.outcomeReason.'+k)).join(', ')}))+'</p>';
    if(!report.reasons.length || report.reasons.some(k=>!Object.prototype.hasOwnProperty.call(groups,k)))
      h+='<p class="hint">'+esc(t('intel.outcomeReasonsUnknown'))+'</p>';
    report.items.forEach(row=>{
      const ex=EX_BY_ID[row.id], target=row.target ? recommendationTextPlain(row.target,ex) : '';
      h+='<div class="panel inset"><h3 class="sub">'+esc(t('ex.'+row.id))+'</h3>'+
        '<p class="hint">'+esc(row.planned===null ? t('intel.outcomePlannedUnknown') :
          t('intel.outcomePlanned',{n:intelResponseFormat(row.planned)}))+'</p>';
      if(row.work==='ambiguous') h+='<p class="uncertain">'+esc(t('intel.outcomeAmbiguous'))+'</p>';
      else{
        const actual=row.work==='none' ? t('intel.notLogged') : row.unitOK ?
          formatSet(row.sets[row.sets.length-1],ex,s.profile || {}) : t('intel.outcomeActualUnit');
        h+='<p class="body-sm">'+esc(t('intel.targetActual',{target:target || t('intel.targetUnknown'),
          actual:actual,sets:intelResponseFormat(row.sets.length)}))+'</p>';
      }
      if(row.target && row.target.unitAssumed) h+='<p class="hint">'+esc(t('intel.unitLegacyAssumed'))+'</p>';
      if(row.followup){
        h+='<h4 class="sub">'+esc(t('intel.outcomeLater'))+'</h4>';
        if(row.followup.status==='available'){
          h+='<p class="body-sm">'+esc(intelOutcomePair(row.followup,report.unit))+'</p>';
          const next=row.nextTarget && recommendationTextPlain(row.nextTarget,ex);
          h+='<p class="hint">'+esc(next ? t('intel.outcomeNextTarget',{target:next}) : t('intel.outcomeNoNextTarget'))+'</p>';
        } else h+='<p class="hint">'+esc(t('intel.outcomeFollowup.'+row.followup.status))+'</p>';
      }
      h+='</div>';
    });
    report.extra.forEach(row=>{
      h+='<p class="body-sm">'+esc(t('intel.outcomeOther',{exercise:t('ex.'+row.id),sets:intelResponseFormat(row.sets.length)}))+'</p>';
    });
    if(report.unknown) h+='<p class="uncertain">'+esc(t('intel.outcomeOtherUnknown'))+'</p>';
    h+='<p class="hint">'+esc(report.feeling ? t('intel.outcomeFatigue',{
      level:t('feel.'+['none','mild','moderate','high'][report.feeling.level]),date:intelOutcomeTime(report.feeling.date)}) :
      t('intel.outcomeNoFatigue'))+'</p><p class="hint">'+esc(t('intel.sessionReviewHint'))+'</p>'+
      '<p class="hint">'+esc(t('intel.outcomeMethod'))+'</p><p class="hint">'+esc(t('intel.outcomeImported'))+'</p>'+
      '<p class="hint">'+esc(t('intel.outcomeLimit'))+'</p>';
  }
  sheet(t('intel.outcomeOpen'),h);
}

/* A small, optional seven-day intention. It changes neither the program nor
   the workout safety decision, and it records no assumed schedule for the past. */
let INTEL_SCHEDULE_PREVIEW = null;
function intelSchedulePeriod(start,end){
  return t('intel.schedulePeriod',{start:intelOutcomeTime(start),end:intelOutcomeTime(end)});
}
function intelScheduleReopen(){
  const opener=document.querySelector('[data-act="openIntelSchedule"]');
  if(opener && opener.focus) opener.focus();
  openIntelSchedule();
}
function openIntelSchedule(){
  const s=getState(),now=Date.now(),history=intelligenceScheduleHistory(s,now),recent=intelligenceScheduleRecent(s,now);
  const bounds=intelligenceScheduleNext(s,now), setting=intelligenceScheduleSetting(s);
  const rows=intelligenceData(s).scheduleReviews, conflict=bounds ? intelligenceScheduleConflict(s,bounds) : null;
  const probe=bounds && !conflict ? intelligenceScheduleCreate(s,0,0,now) : null;
  INTEL_SCHEDULE_PREVIEW=probe ? {state:JSON.stringify(s),boundaries:JSON.stringify(bounds),zone:probe.zone} : null;
  let h='<p class="body-sm">'+esc(t('intel.scheduleIntro'))+'</p>'+
    '<p class="hint">'+esc(t('intel.schedulePrivacy'))+'</p>'+
    '<p class="hint">'+esc(setting===null ? t('intel.scheduleNoSetting') :
      t('intel.scheduleSetting',{n:intelResponseFormat(setting)}))+'</p>'+
    '<p><button type="button" class="link-btn" data-act="openExerciseSettings">'+esc(t('intel.scheduleSettings'))+'</button></p>'+
    '<div class="panel inset" data-intel-schedule="history"><h3 class="sub">'+esc(t('intel.scheduleHistory'))+'</h3>';
  if(!history || !recent) h+='<p class="uncertain">'+esc(t('intel.scheduleUnavailable'))+'</p>';
  else{
    h+='<p class="body-sm" data-schedule-recent>'+esc(t('intel.scheduleRecent',{n:intelResponseFormat(recent.recorded)}))+'</p>'+
      '<p class="hint">'+esc(t('intel.scheduleNotMissed'))+'</p>'+
      '<details class="dis" data-intel-schedule="history-details"><summary><span class="dis-t">'+
      esc(t('intel.scheduleCompletedPeriods'))+'</span></summary>';
    history.weeks.slice().reverse().forEach(week=>{
      h+='<p class="body-sm">'+esc(t('intel.scheduleHistoryLine',{
        period:t('intel.schedulePeriod',{start:numExpr(dateKey(week.start)),end:numExpr(dateKey(week.end))}),
        n:intelResponseFormat(week.recorded)}))+'</p>';
    });
    h+='<p class="hint">'+esc(t('intel.scheduleHistoryLimit'))+'</p>'+
      '<p class="hint">'+esc(t('intel.scheduleAnchor',{time:numExpr(wakeTime(intelligenceScheduleAnchor(s)))}))+'</p></details>';
    if(history.unplaced || history.weeks.some(w=>w.ambiguous) || recent.unplaced || recent.ambiguous)
      h+='<p class="uncertain">'+esc(t('intel.scheduleSourcesUncertain'))+'</p>';
  }
  h+='</div>';
  if(bounds){
    const shifts=intelligenceScheduleShifts(s,bounds);
    h+='<div class="panel inset" data-intel-schedule="period"><h3 class="sub">'+esc(t('intel.scheduleNext'))+'</h3>'+
      '<p class="body-sm">'+esc(intelSchedulePeriod(bounds[0],bounds[7]))+'</p>'+
      '<p class="body-sm" data-intel-schedule="shifts">'+esc(t('intel.scheduleShifts',{n:intelResponseFormat(shifts.days)}))+'</p>';
    if(shifts.unplaced) h+='<p class="uncertain">'+esc(t('intel.scheduleShiftUnknown'))+'</p>';
    h+='<p class="hint">'+esc(t('intel.scheduleShiftLimit'))+'</p></div>';
  }else h+='<p class="uncertain">'+esc(t('intel.scheduleUnavailable'))+'</p>';
  if(conflict) h+='<p class="uncertain" data-intel-schedule="conflict">'+esc(t('intel.scheduleConflict.'+conflict))+'</p>';
  if(probe){
    h+='<div class="panel inset" data-intel-schedule="form"><h3 class="sub">'+esc(t('intel.scheduleChoose'))+'</h3>'+
      '<p class="hint">'+esc(t('intel.scheduleChooseHint'))+'</p>'+
      intelSelect('intel_schedule_available',t('intel.scheduleAvailable'),[['',t('intel.unspecified')]].concat(
        Array.from({length:8},(_,i)=>[String(i),numExpr(String(i))])),null)+
      intelSelect('intel_schedule_intended',t('intel.scheduleIntended'),[['',t('intel.unspecified')]].concat(
        Array.from({length:8},(_,i)=>[String(i),numExpr(String(i))])),null)+
      '<p class="hint">'+esc(t('intel.scheduleSafety'))+'</p>';
    if(intelTimeProtected()) h+='<p class="uncertain">'+esc(t('intel.scheduleProtected'))+'</p>';
    else h+='<button type="button" class="btn sm" data-act="saveIntelSchedule">'+esc(t('intel.scheduleSave'))+'</button>';
    h+='</div>';
  }
  h+='<div data-intel-schedule="records"><h3 class="sub mt-3">'+esc(t('intel.scheduleSaved'))+'</h3>';
  if(!rows.length) h+='<p class="hint">'+esc(t('intel.scheduleNone'))+'</p>';
  rows.map((r,index)=>({r:r,index:index})).reverse().forEach(({r,index})=>{
    const valid=intelligenceScheduleMetadata(r), result=intelligenceScheduleReport(s,r,now);
    const label=valid ? intelSchedulePeriod(r.boundaries[0],r.boundaries[7]) : t('intel.scheduleInvalid');
    h+='<div class="panel inset" data-schedule-review><b>'+esc(label)+'</b>';
    if(!result) h+='<p class="uncertain">'+esc(t('intel.scheduleInvalid'))+'</p>';
    else if(result.status==='ambiguous') h+='<p class="uncertain">'+esc(t('intel.scheduleAmbiguous'))+'</p>';
    else{
      h+='<p class="hint">'+esc(t('intel.scheduleSavedZone',{zone:r.zone || '—',time:numExpr(wakeTime(r.anchor))}))+'</p>'+
        '<p class="body-sm">'+esc(t('intel.scheduleChosen',{available:intelResponseFormat(r.availableDays),
          intended:intelResponseFormat(r.intendedDays)}))+'</p>';
      if(result.status==='pending') h+='<p class="hint">'+esc(t('intel.schedulePending'))+'</p>';
      else{
        h+='<p class="body-sm">'+esc(t(result.status==='finished' ? 'intel.scheduleFinished' : 'intel.scheduleOngoing',{
          n:intelResponseFormat(result.recorded)}))+'</p>';
        if(result.ambiguous || result.unplaced) h+='<p class="uncertain">'+esc(t('intel.scheduleSourcesUncertain'))+'</p>';
      }
    }
    h+='<button type="button" class="btn quiet sm" data-act="deleteIntelSchedule" data-a1="'+
      esc(r && typeof r.id==='string' ? r.id : '')+'" data-a2="'+index+'" data-t2="n" data-a3="'+
      esc(intelligenceResponseChecksum(r))+'" aria-label="'+esc(t('intel.deleteEntry',{entry:label}))+'">'+
      esc(t('intel.delete'))+'</button></div>';
  });
  h+='</div><p class="hint">'+esc(t('intel.scheduleReviewLimit'))+'</p>';
  sheet(t('intel.scheduleOpen'),h);
}
function saveIntelSchedule(){
  if(intelTimeProtected()){toast(t('intel.scheduleProtected'),'alert');return;}
  const s=getState(),now=Date.now(),preview=INTEL_SCHEDULE_PREVIEW;
  const available=intelChoice('intel_schedule_available',['0','1','2','3','4','5','6','7']);
  const intended=intelChoice('intel_schedule_intended',['0','1','2','3','4','5','6','7']);
  if(available==='' || intended==='' || Number(intended)>Number(available)){
    toast(t('intel.scheduleInvalidChoice'),'alert');return;
  }
  const review=intelligenceScheduleCreate(s,Number(available),Number(intended),now);
  if(!preview || !review || preview.state!==JSON.stringify(s) ||
     preview.boundaries!==JSON.stringify(review.boundaries) || preview.zone!==review.zone){
    toast(t('intel.scheduleChanged'),'alert');return;
  }
  /* Recheck the disk and draft just before the single local write. */
  if(intelTimeProtected()){toast(t('intel.scheduleProtected'),'alert');return;}
  const id=uid(), rows=intelligenceData(s).scheduleReviews;
  if(!id || rows.some(r=>intelligenceResponseId(r)===id)){toast(t('intel.scheduleChanged'),'alert');return;}
  if(intelCommit(data=>data.scheduleReviews.push(Object.assign({id:id},review)))){
    INTEL_SCHEDULE_PREVIEW=null;intelScheduleReopen();
  }
}
function deleteIntelSchedule(id,index,expected,opener){
  if(intelTimeProtected()){toast(t('intel.scheduleProtected'),'alert');return;}
  const rows=intelligenceData(getState()).scheduleReviews, at=intelEntryIndex(rows,id,index);
  if(at<0 || typeof expected!=='string' || intelligenceResponseChecksum(rows[at])!==expected) return intelInvalid();
  requestActionReview(t('intel.scheduleDeleteConfirm'),()=>{
    const current=intelligenceData(getState()).scheduleReviews;
    if(intelTimeProtected() || intelEntryIndex(current,id,index)!==at || intelligenceResponseChecksum(current[at])!==expected){
      toast(t('intel.scheduleChanged'),'alert');return;
    }
    if(intelCommit(data=>data.scheduleReviews.splice(at,1))){INTEL_SCHEDULE_PREVIEW=null;intelScheduleReopen();}
  },opener);
}

function intelligenceOverview(state, now){
  const f = intelligenceFindings(state,now), m = f.model;
  let h = '<p class="body-sm">' + esc(t('intel.privacy')) + '</p>';
  if(!m.sessions.length) h += '<p class="uncertain">' + esc(t('intel.empty')) + '</p>';
  const rows = MUSCLES.map(id=>intelligenceMuscle(state,id,now,m)).filter(x=>x.last !== null || x.soreness !== null);
  if(m.sessions.length || rows.length){
    h += '<div class="panel"><div class="panel-hd"><h3 class="sub">' + esc(t('intel.recentMuscles')) + '</h3>' +
      '<span class="hint">' + esc(t('intel.sevenDays')) + '</span></div>';
    if(!rows.length) h += '<p class="hint">' + esc(t('intel.noKnownExercises')) + '</p>';
    rows.forEach(row => {
      h += '<div class="factor"><span class="dot"></span><span class="txt"><b>' + esc(t('mg.'+row.muscle)) + '</b> — ' +
        esc(t('intel.'+row.status)) + ' · ' + esc(t('intel.muscleLine',{direct:row.direct7,secondary:row.secondary7,days:row.days7})) +
        (row.soreness === null ? '' : ' · ' + esc(t('intel.soreness')) + ': ' + esc(t('feel.'+['none','mild','moderate','high'][row.soreness]))) + '</span></div>';
    });
    h += '<p class="hint mt-2">' + esc(t('intel.exposureNote')) + '</p></div>';
    if(f.decline.length || f.plateau.length){
      h += '<div class="panel"><h3 class="sub">' + esc(t('intel.patterns')) + '</h3>';
      f.decline.slice(0,4).forEach(id=>{ h += '<p class="body-sm">' + esc(t('intel.decline',{exercise:t('ex.'+id)})) + '</p>'; });
      f.plateau.filter(id=>!f.decline.includes(id)).slice(0,4).forEach(id=>{ h += '<p class="body-sm">' + esc(t('intel.plateau',{exercise:t('ex.'+id)})) + '</p>'; });
      h += '<p class="hint">' + esc(t('intel.patternLimit')) + '</p></div>';
    }
    h += '<p class="hint">' + esc(t('intel.sessions28',{n:m.sessionsByTrailingWeek.reduce((a,b)=>a+b,0)})) + '</p>';
    const last = m.sessions.slice().reverse().find(x=>x.decisionSnapshot);
    if(last) h += intelSessionReview(state,last);
  }
  if(m.nutritionDays14) h += '<p class="hint">' + esc(t('intel.nutritionDays',{n:m.nutritionDays14})) + '</p>';
  const reviews = intelligenceForecastCohort(state,now).due.filter(x=>intelligenceForecastReported(x,now));
  if(reviews.length){
    const different = reviews.filter(x=>x.status !== x.outcome).length;
    h += '<p class="hint">' + esc(t('intel.reviews',{n:reviews.length,m:different})) + ' ' + esc(t('intel.reviewLimit')) + '</p>';
  }
  h += '<div class="row mt-3">' +
    '<button type="button" class="btn quiet sm" data-act="openIntelReport" data-a1="30" data-t1="n">' + esc(t('intel.report')) + '</button>' +
    '<button type="button" class="btn quiet sm" data-act="openIntelResponse">' + esc(t('intel.responseProfile')) + '</button>' +
    '<button type="button" class="btn quiet sm" data-act="openIntelLighter">' + esc(t('intel.lighterOpen')) + '</button>' +
    '<button type="button" class="btn quiet sm" data-act="openIntelFrequency">' + esc(t('intel.frequencyStudy')) + '</button>' +
    '<button type="button" class="btn quiet sm" data-act="openIntelVolume">' + esc(t('intel.volumeStudy')) + '</button>' +
    '<button type="button" class="btn quiet sm" data-act="openIntelSides">' + esc(t('intel.sideStudy')) + '</button>' +
    '<button type="button" class="btn quiet sm" data-act="openIntelContext">' + esc(t('intel.context')) + '</button>' +
    '<button type="button" class="btn quiet sm" data-act="openIntelSoreness">' + esc(t('intel.soreness')) + '</button>' +
    '<button type="button" class="btn quiet sm" data-act="openIntelNutrition">' + esc(t('intel.nutrition')) + '</button>' +
    '<button type="button" class="btn quiet sm" data-act="openIntelMeasurements">' + esc(t('intel.measurements')) + '</button>' +
    '<button type="button" class="btn quiet sm" data-act="openIntelExperiments">' + esc(t('intel.experiments')) + '</button>' +
    '<button type="button" class="btn quiet sm" data-act="openIntelForecasts">' + esc(t('intel.forecasts')) + '</button>' +
    '<button type="button" class="btn quiet sm" data-act="openIntelSchedule">' + esc(t('intel.scheduleOpen')) + '</button>' +
    (m.data.responses.length ? '<button type="button" class="btn quiet sm" data-act="openIntelResponses">' + esc(t('intel.choices')) + '</button>' : '') +
    '</div><p class="hint mt-2">' + esc(t('intel.modelLimit')) + '</p>' +
    '<button type="button" class="link-btn" data-act="openWhy" data-a1="volume">' + esc(t('intel.evidence')) + '</button>';
  return h;
}

/* A prospective, opt-in personal response log. This view only reads the
   snapshots; it never feeds an association back into a plan or readiness. */
function intelResponseFormat(n){
  return numExpr(formatNumber(n,CURRENT_LANG,{maximumFractionDigits:2}));
}
function intelResponsePercent(n){
  if(!Number.isFinite(n)) return '—';
  const sign=Math.abs(n)<0.05 ? '' : n>0 ? '+' : '−';
  return numExpr(sign+formatNumber(Math.abs(n),CURRENT_LANG,{maximumFractionDigits:1})+'%');
}
function intelResponseTime(ms){ return numExpr(dateKey(ms)+' '+hhmm(ms)); }
function intelResponseFactorValue(key,context){
  if(!context) return t('intel.responseMissing');
  if(key==='fatigue') return t('feel.'+['none','mild','moderate','high'][context.value]);
  if(key==='soreness') return t('intel.'+['none','low','moderate','high'][context.value]);
  if(key==='sleep' || key==='interval') return t('intel.responseHours',{n:intelResponseFormat(context.value)});
  if(key==='protein') return t('intel.responseGrams',{n:intelResponseFormat(context.value)});
  return t('intel.responseSets',{n:intelResponseFormat(context.value)});
}
/* Response pairs use the same seconds and UTC offsets as workout outcomes,
   including when two local-clock times repeat at a fall-back transition. */
function intelResponsePair(row,unit){ return intelOutcomePair(row,unit); }
function intelResponseContextLine(key,context,muscle){
  if(!context) return t('intel.responseMissing');
  const value=intelResponseFactorValue(key,context);
  if(key==='sleep') return t('intel.responseSleepValue',{value:value,date:intelResponseTime(context.end)});
  if(key==='fatigue') return t('intel.responseFatigueValue',{value:value,date:intelResponseTime(context.date)});
  if(key==='protein') return t('intel.responseProteinValue',{value:value,date:numExpr(context.day)});
  if(key==='sequence') return t('intel.responseSequenceValue',{value:intelResponseFormat(context.value),muscle:t('mg.'+muscle)});
  if(key==='interval') return t('intel.responseIntervalValue',{value:value,date:intelOutcomeTime(context.date),muscle:t('mg.'+muscle)});
  if(key==='soreness') return t('intel.responseSorenessValue',{value:value,date:intelOutcomeTime(context.date),muscle:t('mg.'+muscle)});
  return t('intel.responseWorkValue',{value:value,muscle:t('mg.'+muscle)});
}
function intelResponseIds(state){
  const ids=new Set();
  (Array.isArray(state.sessions) ? state.sessions : []).forEach(sess=>{
    const ctx=sess && sess.decisionSnapshot && sess.decisionSnapshot.responseProfile;
    if(ctx && Array.isArray(ctx.items)) ctx.items.forEach(x=>{if(x && intelligenceResponseExercise(x.id)) ids.add(x.id);});
  });
  return Array.from(ids).sort((a,b)=>t('ex.'+a).localeCompare(t('ex.'+b)));
}
function openIntelResponse(requested){
  const host=document.getElementById('sheetHost'), replacing=!!(host && host.contains(document.activeElement));
  const s=getState(), enabled=intelligenceData(s).responseProfileEnabled, ids=intelResponseIds(s);
  const id=ids.includes(requested) ? requested : ids[0];
  const hasCopies=(Array.isArray(s.sessions) && s.sessions.some(x=>x && x.decisionSnapshot &&
    Object.prototype.hasOwnProperty.call(x.decisionSnapshot,'responseProfile'))) ||
    !!(ACTIVE && ACTIVE.decisionSnapshot && ACTIVE.decisionSnapshot.responseProfile);
  let h='<p class="body-sm">'+esc(t('intel.responseIntro'))+'</p>'+
    '<div class="panel inset"><h3 class="sub">'+esc(t('intel.responseCapture'))+'</h3>'+
    '<p class="body-sm">'+esc(t(enabled?'intel.responseOn':'intel.responseOff'))+'</p>'+
    '<p class="hint">'+esc(t('intel.responsePrivacy'))+'</p><div class="row">'+
    '<button type="button" class="btn quiet sm" data-act="toggleIntelResponse">'+
      esc(t(enabled?'intel.responseStop':'intel.responseStart'))+'</button>'+
    (hasCopies ? '<button type="button" class="btn danger sm" data-act="clearIntelResponse" data-a1="'+
      esc(intelligenceResponseChecksum([s.sessions,enabled]))+'">'+esc(t('intel.responseClear'))+'</button>' : '')+
    '</div></div>';
  if(!id){
    h+='<p class="uncertain">'+esc(t('intel.responseEmpty'))+'</p>';
  }else{
    const study=intelligenceResponseStudy(s,id,Date.now());
    h+=intelSelect('intel_response_ex',t('intel.responseExercise'),ids.map(x=>[x,t('ex.'+x)]),id)+
      '<button type="button" class="btn quiet sm" data-act="refreshIntelResponse">'+esc(t('intel.responseRefresh'))+'</button>'+
      '<div class="panel inset"><h3 class="sub">'+esc(t('intel.responsePairs'))+'</h3>'+
      '<p class="body-sm">'+esc(t('intel.responseCount',{n:intelResponseFormat(study.observations.length),
        excluded:intelResponseFormat(study.excluded)}))+'</p>';
    if(!study.observations.length) h+='<p class="uncertain">'+esc(t('intel.responseNoPairs'))+'</p>';
    else{
      h+='<details class="dis mt-2" data-response="observations"><summary><span class="dis-t">'+
        esc(t('intel.responseDetails'))+'</span></summary>';
      study.observations.slice().reverse().forEach(row=>{
        h+='<div class="panel inset"><p class="body-sm">'+esc(intelResponsePair(row,study.unit))+'</p>';
        ['sleep','fatigue','work','protein','sequence','interval','soreness'].forEach(key=>{
          h+='<p class="hint"><b>'+esc(t('intel.responseFactor.'+key))+':</b> '+
            esc(intelResponseContextLine(key,row.context[key],study.muscle))+'</p>';
        });
        h+='</div>';
      });
      h+='</details>';
    }
    h+='</div><div class="panel inset"><h3 class="sub">'+esc(t('intel.responseCompare'))+'</h3>'+
      '<p class="hint">'+esc(t('intel.responseGrouping'))+'</p>';
    const groupHtml=(key,group)=>{
      let out='<section class="mt-3"><h4>'+esc(t('intel.responseFactor.'+key))+'</h4>'+
        (key==='fatigue' || key==='soreness' ? '<p class="hint">'+esc(t('intel.responseFatigueScale'))+'</p>' : '')+
        (key==='sequence' ? '<p class="hint">'+esc(t('intel.responseSequenceMethod'))+'</p>' : '')+
        '<p class="hint">'+esc(t('intel.responseFactorCount',{n:intelResponseFormat(group.n)}))+'</p>';
      if(!group.n) out+='<p class="hint">'+esc(t(key==='interval' || key==='soreness' ? 'intel.responseRecoveryNoContext' : 'intel.responseNoContext'))+'</p>';
      else{
        const split=key==='fatigue' || key==='soreness' ? t('intel.responseFatigueCut',{n:intelResponseFormat(group.split)}) :
          intelResponseFactorValue(key,{value:group.split});
        out+='<p class="body-sm">'+esc(t('intel.responseGroups',{split:split,low:intelResponseFormat(group.low.length),
          high:intelResponseFormat(group.high.length)}))+'</p>';
        if(!group.enough) out+='<p class="uncertain">'+esc(t('intel.responseThreshold',{n:intelResponseFormat(study.minGroup)}))+'</p>';
        else out+='<p class="body-sm">'+esc(t('intel.responseMedians',{low:intelResponsePercent(group.lowMedian),
          high:intelResponsePercent(group.highMedian)}))+'</p>';
        out+='<details class="dis mt-2" data-response="group-'+esc(key)+'"><summary><span class="dis-t">'+
          esc(t('intel.responseGroupDetails'))+'</span></summary>';
        group.low.concat(group.high).forEach(row=>{
          out+='<p class="body-sm">'+esc(intelResponsePair(row,study.unit))+'<br>'+esc(intelResponseContextLine(key,row.context[key],study.muscle))+'</p>';
        });
        out+='</details>';
      }
      return out+'</section>';
    };
    ['sleep','fatigue','work','protein','sequence'].forEach(key=>{
      h+=groupHtml(key,key==='sequence' ? study.sequenceGroup : study.groups[key]);
    });
    h+='</div><details class="dis mt-3" data-response="recovery"><summary><span class="dis-t">'+
      esc(t('intel.responseRecoveryTitle'))+'</span></summary><div class="panel inset">'+
      '<p class="hint">'+esc(t('intel.responseRecoveryIntervalMethod'))+'</p>'+
      groupHtml('interval',study.recoveryGroups.interval)+
      '<p class="hint mt-3">'+esc(t('intel.responseRecoverySoreMethod'))+'</p>'+
      groupHtml('soreness',study.recoveryGroups.soreness)+
      '<p class="hint mt-3">'+esc(t('intel.responseRecoveryGroupsNote'))+'</p></div></details>';
  }
  h+='<details class="dis mt-3" data-response="method"><summary><span class="dis-t">'+esc(t('intel.responseMethodTitle'))+
    '</span></summary><p class="hint">'+esc(t('intel.responseMethod'))+'</p><p class="hint">'+
    esc(t('intel.responseTimeNote'))+'</p></details>'+
    '<p class="hint mt-2">'+esc(t('intel.responseLimit'))+'</p>';
  sheet(t('intel.responseProfile'),h);
  if(replacing && host){
    const button=host.querySelector('[data-act="refreshIntelResponse"]') || host.querySelector('[data-act="toggleIntelResponse"]');
    if(button){button.focus();setTimeout(()=>{if(button.isConnected) button.focus();},0);}
  }
}
function toggleIntelResponse(){
  const current=intelligenceData(getState()).responseProfileEnabled, selected=intelValue('intel_response_ex');
  if(intelCommit(data=>{data.responseProfileEnabled=!current;})) openIntelResponse(selected);
}
function clearIntelResponse(expected,opener){
  const state=getState(), enabled=intelligenceData(state).responseProfileEnabled;
  if(typeof expected!=='string' || intelligenceResponseChecksum([state.sessions,enabled])!==expected){toast(t('data.actionChanged'),'alert');return;}
  /* A separate protected draft cannot be changed atomically with the log.
     Resolve it first instead of claiming its copied context was deleted. */
  let blocked=!!ACTIVE || RAW_DRAFT!==null || DRAFT_CONFLICT || DRAFT_MAIN_PENDING;
  try{ if(localStorage.getItem(DRAFT_KEY)!==null) blocked=true; }catch(e){blocked=true;}
  if(blocked){toast(t('intel.responseClearBlocked'),'alert');return;}
  requestActionReview(t('intel.responseClearConfirm'),()=>{
    const s=getState(), beforeSessions=s.sessions, beforeIntel=s.intelligence, selected=intelValue('intel_response_ex');
    s.sessions=(Array.isArray(s.sessions) ? s.sessions : []).map(sess=>{
      if(!sess || !sess.decisionSnapshot || !Object.prototype.hasOwnProperty.call(sess.decisionSnapshot,'responseProfile')) return sess;
      const snapshot=Object.assign({},sess.decisionSnapshot); delete snapshot.responseProfile;
      return Object.assign({},sess,{decisionSnapshot:snapshot});
    });
    s.intelligence=Object.assign({},s.intelligence || {},{responseProfileEnabled:false});
    if(!saveState()){
      s.sessions=beforeSessions; s.intelligence=beforeIntel;
      toast(t('intel.writeFailed'),'alert'); return;
    }
    closeSheet();render();savedToast('intel.saved');openIntelResponse(selected);
  },opener);
}

/* A review records a voluntary decision; it neither changes a prescription nor
   represents the visible pattern as proof that recovery or growth occurred. */
function intelLighterPlan(state,requested,now){
  const days=state.plan && Array.isArray(state.plan.sessions) ? state.plan.sessions : [];
  const matches=days.filter(x=>x && x.id===requested);
  if(matches.length===1) return matches[0];
  const next=nextSession(state,now);
  return next && next.session || null;
}
function intelLighterEvidence(samples,unit,fatigue){
  let h='';
  samples.forEach(x=>{
    h+='<p class="body-sm">'+esc(t('intel.lighterSample',{date:intelResponseTime(x.date),
      w:intelResponseFormat(x.w),unit:unit,reps:intelResponseFormat(x.r)}))+'</p>';
  });
  if(fatigue) h+='<p class="hint">'+esc(t('intel.lighterFatigue',{date:intelResponseTime(fatigue.date),
    level:t('feel.'+['none','mild','moderate','high'][fatigue.level])}))+'</p>';
  return h;
}
function intelLighterProtected(){
  if(ACTIVE || RAW_DRAFT!==null || DRAFT_CONFLICT || DRAFT_MAIN_PENDING || LOAD_FAILED || STORAGE_FAILED || STORE_CONFLICT) return true;
  try{return localStorage.getItem(DRAFT_KEY)!==null;}catch(e){return true;}
}
function openIntelLighter(requested){
  const host=document.getElementById('sheetHost'), replacing=!!(host && host.contains(document.activeElement));
  const s=getState(),now=Date.now(),plan=intelLighterPlan(s,requested,now), data=intelligenceData(s);
  const signal=plan ? intelligencePlan(s,plan,now).lighter : {candidates:[],fatigue:null,blocked:true};
  const active=intelligenceLighterActive(s,now);
  let h='<p class="body-sm">'+esc(t('intel.lighterIntro'))+'</p>'+
    '<p class="hint">'+esc(t('intel.lighterCriteria'))+'</p>';
  if(!plan) h+='<p class="uncertain">'+esc(t('intel.lighterNoPlan'))+'</p>';
  else if(!signal.candidates.length) h+='<p class="uncertain">'+esc(t('intel.lighterNoSignal'))+'</p>';
  if(plan && validPlanSession(plan) && signal.blocked) h+=banner('alert',t('intel.lighterSafetyTitle'),t('intel.lighterSafety'));
  if(active) h+='<p class="hint">'+esc(t('intel.lighterAlready',{date:intelResponseTime(active.endAt)}))+'</p>';
  signal.candidates.forEach(item=>{
    h+='<div class="panel inset"><h3 class="sub">'+esc(t('intel.lighterSignal',{exercise:t('ex.'+item.id)}))+'</h3>'+
      intelLighterEvidence(item.samples,item.unit,signal.fatigue);
    if(!signal.blocked && !active){
      if(intelLighterProtected()) h+='<p class="uncertain">'+esc(t('intel.lighterProtected'))+'</p>';
      else h+='<p class="hint">'+esc(t('intel.lighterPrivacy'))+'</p>'+
        '<button type="button" class="btn quiet sm" data-act="startIntelLighter" data-a1="'+esc(plan.id)+
        '" data-a2="'+esc(item.id)+'">'+esc(t('intel.lighterStart'))+'</button>';
    }
    h+='</div>';
  });
  h+='<h3 class="sub mt-3">'+esc(t('intel.lighterSaved'))+'</h3>';
  if(!data.lighterWeeks.length) h+='<p class="hint">'+esc(t('intel.lighterNone'))+'</p>';
  data.lighterWeeks.map((r,index)=>({r:r,index:index})).reverse().forEach(({r,index})=>{
    const result=intelligenceLighterReport(s,r,now), exercise=r && intelligenceResponseExercise(r.exerciseId) ? t('ex.'+r.exerciseId) : t('intel.unspecified');
    const label=r && intelligenceDate(r.startedAt) ? t('intel.lighterPeriod',{exercise:exercise,start:intelResponseTime(r.startedAt),
      end:intelligenceDate(r.endAt) ? intelResponseTime(r.endAt) : '—'}) : exercise;
    h+='<div class="panel inset"><b>'+esc(label)+'</b>';
    if(!result) h+='<p class="uncertain">'+esc(t('intel.lighterInvalid'))+'</p>';
    else{
      if(result.evidence) h+='<details class="dis mt-2"><summary><span class="dis-t">'+esc(t('intel.lighterTrigger'))+
        '</span></summary>'+intelLighterEvidence(r.samples,r.unit,r.fatigue)+'</details>';
      else h+='<p class="uncertain">'+esc(t('intel.lighterEvidenceMissing'))+'</p>';
      if(!result.finished) h+='<p class="hint">'+esc(t('intel.lighterOngoing'))+'</p>';
      else{
        h+='<p class="body-sm">'+esc(result.prior ? t('intel.lighterPrior',{sets:intelResponseFormat(result.prior.sets),
          sessions:intelResponseFormat(result.prior.sessions)}) : t('intel.lighterCountUnknown'))+'</p>';
        h+='<p class="body-sm">'+esc(result.during ? t('intel.lighterDuring',{sets:intelResponseFormat(result.during.sets),
          sessions:intelResponseFormat(result.during.sessions)}) : t('intel.lighterCountUnknown'))+'</p>';
        if(result.outcome && result.outcome.status==='available')
          h+='<p class="body-sm">'+esc(intelResponsePair(result.outcome,r.unit))+'</p>';
        else if(result.outcome) h+='<p class="hint">'+esc(t('intel.lighterOutcome.'+result.outcome.status))+'</p>';
        h+='<p class="hint">'+esc(result.feeling ? t('intel.lighterAfterFatigue',{level:t('feel.'+
          ['none','mild','moderate','high'][result.feeling.level]),date:intelResponseTime(result.feeling.date)}) :
          t('intel.lighterNoFatigue'))+'</p>';
      }
    }
    h+='<button type="button" class="btn quiet sm" data-act="deleteIntelLighter" data-a1="'+esc(r && typeof r.id==='string'?r.id:'')+
      '" data-a2="'+index+'" data-t2="n" data-a3="'+esc(plan && plan.id || '')+'" data-a4="'+
      esc(intelligenceResponseChecksum(r))+'" aria-label="'+esc(t('intel.deleteEntry',{entry:label}))+'">'+esc(t('intel.lighterDelete'))+'</button></div>';
  });
  h+='<p class="hint mt-3">'+esc(t('intel.lighterLimit'))+'</p><p class="hint">'+esc(t('intel.lighterTime'))+'</p>';
  sheet(t('intel.lighterOpen'),h);
  if(replacing && host){
    const button=host.querySelector('[data-act="startIntelLighter"]') || host.querySelector('[data-act="closeSheet"]');
    if(button){button.focus();setTimeout(()=>{if(button.isConnected) button.focus();},0);}
  }
}
function intelLighterRestoreOpener(dayId){
  const candidates=Array.from(document.querySelectorAll('[data-act="openIntelLighter"]'));
  const opener=candidates.find(x=>x.getAttribute('data-a1')===dayId) || candidates[0];
  if(opener && opener.focus) opener.focus();
}
function startIntelLighter(dayId,exerciseId){
  /* Do not start during a live or protected workout, or on top of an unresolved
     local write. A second tab's draft is checked immediately before saving. */
  if(intelLighterProtected()){toast(t('intel.lighterProtected'),'alert');return;}
  const s=getState(),now=Date.now(),days=s.plan && Array.isArray(s.plan.sessions) ? s.plan.sessions : [];
  const matches=days.filter(x=>x && x.id===dayId), plan=matches.length===1 ? matches[0] : null;
  const review=plan && intelligenceLighterCreate(s,plan,exerciseId,now);
  if(!review){toast(t('intel.lighterChanged'),'alert');return;}
  if(intelCommit(data=>data.lighterWeeks.push(Object.assign({id:uid()},review)))){
    intelLighterRestoreOpener(dayId);openIntelLighter(dayId);
  }
}
function deleteIntelLighter(id,index,dayId,expected,opener){
  const rows=intelligenceData(getState()).lighterWeeks, at=intelEntryIndex(rows,id,index);
  if(at<0 || typeof expected!=='string' || intelligenceResponseChecksum(rows[at])!==expected) return intelInvalid();
  requestActionReview(t('intel.lighterDeleteConfirm'),()=>{
    const current=intelligenceData(getState()).lighterWeeks;
    if(intelEntryIndex(current,id,index)!==at || intelligenceResponseChecksum(current[at])!==expected) return intelInvalid();
    if(intelCommit(data=>data.lighterWeeks.splice(at,1))){
      intelLighterRestoreOpener(dayId);openIntelLighter(dayId);
    }
  },opener);
}


function intelLoadedExercises(model){
  return Object.keys(model.exercises).filter(id=>{
    const ex=EX_BY_ID[id], spec=ex && exLogSpec(ex);
    return spec && spec.axis==='load' && spec.loadRole==='external' && intelligencePrimaryMuscle(ex);
  }).sort((a,b)=>t('ex.'+a).localeCompare(t('ex.'+b)));
}

/* Compare volume-matched observed weeks; never turn a small retrospective
   sample into a training prescription. The selected exercise fixes the muscle. */
function openIntelFrequency(requested){
  const host=document.getElementById('sheetHost'), replacing=!!(host && host.contains(document.activeElement));
  const s=getState(), now=Date.now(), model=trainingModel(s,now), ids=intelLoadedExercises(model);
  const id=ids.includes(requested) ? requested : ids[0];
  let h='<p class="body-sm">'+esc(t('intel.frequencyStudyIntro'))+'</p>';
  if(!id){
    h+='<p class="uncertain">'+esc(t('intel.frequencyStudyEmpty'))+'</p>';
  } else {
    h+=intelSelect('intel_freq_ex',t('intel.frequencyStudyExercise'),ids.map(x=>
      [x,t('ex.'+x)+' — '+t('mg.'+intelligencePrimaryMuscle(EX_BY_ID[x]))]),id);
    h+='<button type="button" class="btn quiet sm" data-act="refreshIntelFrequency">'+esc(t('intel.frequencyStudyRefresh'))+'</button>';
    const study=intelligenceFrequencyStudy(s,id,now,model), match=study.matched;
    h+='<div class="panel inset"><h3 class="sub">'+esc(t('intel.frequencyStudyObservations'))+'</h3>'+
      '<p class="hint">'+esc(t('intel.frequencyStudyEligible',{muscle:t('mg.'+study.muscle),weeks:study.weeksConsidered}))+'</p>'+
      '<details class="dis" data-intel-frequency="method"><summary><span class="dis-t">'+esc(t('intel.frequencyStudyMethod'))+'</span></summary>'+
      '<p class="hint">'+esc(t('intel.frequencyStudyMethodNote'))+'</p></details>';
    if(!study.counts.length) h+='<p class="uncertain">'+esc(t('intel.frequencyStudyNoWeeks'))+'</p>';
    study.counts.forEach(group=>{h+='<p class="body-sm">'+esc(t('intel.frequencyStudyGroup',{days:group.days,n:group.n}))+'</p>';});
    if(study.unknownWeeks || study.missingFollowup || study.ambiguousFollowup){
      h+='<p class="hint">'+esc(t('intel.frequencyStudyExcluded',{unknown:study.unknownWeeks,
        missing:study.missingFollowup,ambiguous:study.ambiguousFollowup}))+'</p>';
    }
    h+='</div><div class="panel inset"><h3 class="sub">'+esc(t('intel.frequencyStudyMatches'))+'</h3>';
    if(!match) h+='<p class="uncertain">'+esc(t('intel.frequencyStudyNoPairs'))+'</p>';
    else{
      h+='<p class="body-sm">'+esc(t('intel.frequencyStudyPairCount',{pairs:match.pairs.length,
        low:match.lowDays,high:match.highDays}))+'</p>';
      if(!match.enough) h+='<p class="uncertain">'+esc(t('intel.frequencyStudyInsufficient',{n:study.minPairs}))+'</p>';
      else h+='<p class="body-sm">'+esc(t('intel.frequencyStudyMedian',{low:match.lowDays,high:match.highDays,
        lowScore:Math.round(match.lowMedian*10)/10,highScore:Math.round(match.highMedian*10)/10,unit:study.unit}))+'</p>'+
        '<p class="hint">'+esc(t('intel.frequencyStudyThreshold'))+'</p>';
      h+='<details class="dis mt-2" data-intel-frequency="pairs"><summary><span class="dis-t">'+esc(t('intel.frequencyStudyDetails'))+'</span></summary>';
      match.pairs.forEach((pair,index)=>{
        h+='<p class="eyebrow mt-3">'+esc(t('intel.frequencyStudyPair',{n:index+1}))+'</p>';
        [pair.low,pair.high].forEach(row=>{
          const out=row.outcome;
          h+='<p class="body-sm">'+esc(t('intel.frequencyStudyWeek',{start:dateKey(row.start),end:dateKey(addDays(row.end,-1)),
            days:row.days,sets:row.sets,date:dateKey(out.date),actual:formatSet(out.set,EX_BY_ID[id],s.profile),
            score:Math.round(out.score*10)/10,unit:study.unit}))+'</p>';
        });
      });
      h+='</details>';
    }
    h+='</div>';
  }
  h+='<p class="hint mt-2">'+esc(t('intel.frequencyStudyLimit'))+'</p>';
  sheet(t('intel.frequencyStudy'),h);
  if(replacing && host){
    const button=host.querySelector('[data-act="refreshIntelFrequency"]');
    if(button){button.focus();setTimeout(()=>{if(button.isConnected) button.focus();},0);}
  }
}

/* Paired left/right records only; unverified fields are separate and no
   descriptive count is used to adjust the plan or diagnose a condition. */
function openIntelSides(requested){
  const host=document.getElementById('sheetHost'), replacing=!!(host && host.contains(document.activeElement));
  const s=getState(), now=Date.now(), model=trainingModel(s,now), study=intelligenceSideStudy(s,now,model);
  const groups=study.groups.slice().sort((a,b)=>t('ex.'+a.id).localeCompare(t('ex.'+b.id)));
  const group=groups.find(x=>x.id===requested) || groups[0];
  let h='<p class="body-sm">'+esc(t('intel.sideIntro'))+'</p>';
  if(!group) h+='<p class="uncertain">'+esc(t('intel.sideEmpty'))+'</p>';
  else{
    const unit=t(group.kind==='reps' ? 'log.repsShort' : 'log.unit.s');
    const line=row=>'<p class="body-sm">'+esc(t('intel.sidePair',{date:numExpr(dateKey(row.date)),
      left:numExpr(row.left),right:numExpr(row.right),unit:unit}))+'</p>';
    h+=intelSelect('intel_side_ex',t('intel.sideExercise'),groups.map(x=>[x.id,t('ex.'+x.id)]),group.id)+
      '<button type="button" class="btn quiet sm" data-act="refreshIntelSides">'+esc(t('intel.sideRefresh'))+'</button>'+
      '<div class="panel inset"><h3 class="sub">'+esc(t('intel.sideRecorded'))+'</h3>'+
      '<p class="body-sm">'+esc(t('intel.sideCount',{n:numExpr(group.pairs.length)}))+'</p>';
    if(!group.pairs.length) h+='<p class="uncertain">'+esc(t('intel.sideNone'))+'</p>';
    else{
      h+='<p class="body-sm">'+esc(t('intel.sideDirections',{left:numExpr(group.leftHigher),
        right:numExpr(group.rightHigher),equal:numExpr(group.equal)}))+'</p>'+
        '<details class="dis mt-2" data-intel-sides="pairs"><summary><span class="dis-t">'+
        esc(t('intel.sideDetails'))+'</span></summary>'+group.pairs.map(line).join('')+'</details>';
    }
    h+='<p class="hint">'+esc(t('intel.sideExcluded',{missing:numExpr(group.missing),
      ambiguous:numExpr(group.ambiguous)}))+'</p>';
    if(group.unverified.length) h+='<details class="dis mt-2" data-intel-sides="unverified"><summary><span class="dis-t">'+
      esc(t('intel.sideLegacy',{n:numExpr(group.unverified.length)}))+'</span></summary><p class="hint">'+
      esc(t('intel.sideLegacyNote'))+'</p>'+group.unverified.map(line).join('')+'</details>';
    h+='</div>';
  }
  h+='<p class="hint mt-2">'+esc(t('intel.sideLimit'))+'</p>';
  sheet(t('intel.sideStudy'),h);
  if(replacing && host){
    const button=host.querySelector('[data-act="refreshIntelSides"]');
    if(button){button.focus();setTimeout(()=>{if(button.isConnected) button.focus();},0);}
  }
}

/* Read-only candidate shape in estimated performance changes. This is kept
   behind a disclosure and never changes the current prescription. */
function intelVolumeShape(study,id,profile,rounded,signed){
  const shape=study.shape;
  let h='<details class="dis mt-3" data-intel-volume="shape"><summary><span class="dis-t">'+
    esc(t('intel.volumeShapeTitle'))+'</span></summary><p class="body-sm">'+esc(t('intel.volumeShapeIntro'))+'</p>'+
    '<p class="hint">'+esc(t('intel.volumeShapeMethod',{n:shape.min}))+'</p>';
  if(shape.status==='insufficient') h+='<p class="uncertain">'+esc(t('intel.volumeShapeInsufficient'))+'</p>';
  else{
    h+='<p class="body-sm">'+esc(t(shape.status==='flatter' ? 'intel.volumeShapeFlatter' : 'intel.volumeShapeOther'))+'</p>';
    shape.items.forEach(item=>{
      h+='<p class="body-sm">'+esc(t('intel.volumeShapeLine',{sets:item.sets,change:signed(item.median),n:item.weeks.length}))+'</p>';
    });
    h+='<details class="dis mt-2" data-intel-volume="shape-windows"><summary><span class="dis-t">'+
      esc(t('intel.volumeShapeWindows'))+'</span></summary>';
    shape.items.forEach(item=>{
      h+='<p class="eyebrow mt-3">'+esc(t('intel.volumeShapeLine',{sets:item.sets,change:signed(item.median),n:item.weeks.length}))+'</p>';
      item.weeks.forEach(row=>{
        h+='<p class="body-sm">'+esc(t('intel.volumeStudyWeek',{start:dateKey(row.start),end:dateKey(addDays(row.end,-1)),
          beforeDate:dateKey(row.baseline.date),before:formatSet(row.baseline.set,EX_BY_ID[id],profile),
          beforeScore:rounded(row.baseline.score),afterDate:dateKey(row.outcome.date),
          after:formatSet(row.outcome.set,EX_BY_ID[id],profile),afterScore:rounded(row.outcome.score),
          unit:study.unit,change:signed(row.change)}))+'</p>';
      });
    });
    h+='</details>';
  }
  return h+'<p class="hint">'+esc(t('intel.volumeShapeLimit'))+'</p></details>';
}

/* A descriptive volume/strength view, stratified by recorded training days.
   Exact set totals are not a dose of growth and do not drive the plan. */
function openIntelVolume(requested,requestedDays){
  const host=document.getElementById('sheetHost'), replacing=!!(host && host.contains(document.activeElement));
  const s=getState(), now=Date.now(), model=trainingModel(s,now), ids=intelLoadedExercises(model);
  const id=ids.includes(requested) ? requested : ids[0];
  const rounded=v=>Math.abs(v)<1e20 ? Math.round(v*10)/10 : v.toExponential(2);
  const signed=v=>{const n=rounded(v);return Number(n)>0 ? '+'+n : String(n);};
  let h='<p class="body-sm">'+esc(t('intel.volumeStudyIntro'))+'</p>';
  if(!id) h+='<p class="uncertain">'+esc(t('intel.frequencyStudyEmpty'))+'</p>';
  else{
    const study=intelligenceVolumeStudy(s,id,now,model,requestedDays);
    h+=intelSelect('intel_volume_ex',t('intel.frequencyStudyExercise'),ids.map(x=>
      [x,t('ex.'+x)+' — '+t('mg.'+intelligencePrimaryMuscle(EX_BY_ID[x]))]),id);
    if(study.dayCounts.length) h+=intelSelect('intel_volume_days',t('intel.volumeStudyDays'),study.dayCounts.map(x=>
      [String(x.days),t('intel.volumeStudyDayOption',{days:x.days,n:x.n})]),study.selectedDays);
    h+='<button type="button" class="btn quiet sm" data-act="refreshIntelVolume" data-a1="'+esc(id)+'">'+esc(t('intel.volumeStudyRefresh'))+'</button>'+
      '<div class="panel inset"><h3 class="sub">'+esc(t('intel.volumeStudyGroups'))+'</h3>'+
      '<p class="hint">'+esc(t('intel.volumeStudyEligible',{muscle:t('mg.'+study.muscle),weeks:study.weeksConsidered}))+'</p>'+
      '<details class="dis" data-intel-volume="method"><summary><span class="dis-t">'+esc(t('intel.frequencyStudyMethod'))+'</span></summary>'+
      '<p class="hint">'+esc(t('intel.volumeStudyMethod'))+'</p></details>';
    if(study.unknownWeeks || study.missingFollowup || study.ambiguousFollowup) h+='<p class="hint">'+
      esc(t('intel.frequencyStudyExcluded',{unknown:study.unknownWeeks,missing:study.missingFollowup,ambiguous:study.ambiguousFollowup}))+'</p>';
    if(study.missingBaseline || study.ambiguousBaseline) h+='<p class="hint">'+
      esc(t('intel.volumeStudyBaselineExcluded',{missing:study.missingBaseline,ambiguous:study.ambiguousBaseline}))+'</p>';
    if(!study.dayCounts.length) h+='<p class="uncertain">'+esc(t('intel.volumeStudyNoWeeks'))+'</p>';
    else{
      if(!study.showMedians) h+='<p class="uncertain">'+esc(t('intel.volumeStudyInsufficient',{n:study.minWeeks}))+'</p>';
      else h+='<p class="hint">'+esc(t('intel.volumeStudyThreshold',{n:study.minWeeks}))+'</p>';
      study.groups.forEach(group=>{
        h+='<p class="body-sm">'+esc(t('intel.volumeStudyGroup',{sets:group.sets,n:group.weeks.length}))+
          (group.median===null ? '' : ' · '+esc(t('intel.volumeStudyMedian',{change:signed(group.median)})))+'</p>';
      });
      h+='<details class="dis mt-2" data-intel-volume="weeks"><summary><span class="dis-t">'+
        esc(t('intel.volumeStudyDetails'))+'</span></summary>';
      study.groups.forEach(group=>{
        h+='<p class="eyebrow mt-3">'+esc(t('intel.volumeStudyGroup',{sets:group.sets,n:group.weeks.length}))+'</p>';
        group.weeks.forEach(row=>{
          h+='<p class="body-sm">'+esc(t('intel.volumeStudyWeek',{start:dateKey(row.start),end:dateKey(addDays(row.end,-1)),
            beforeDate:dateKey(row.baseline.date),before:formatSet(row.baseline.set,EX_BY_ID[id],s.profile),
            beforeScore:rounded(row.baseline.score),afterDate:dateKey(row.outcome.date),
            after:formatSet(row.outcome.set,EX_BY_ID[id],s.profile),afterScore:rounded(row.outcome.score),
            unit:study.unit,change:signed(row.change)}))+'</p>';
        });
      });
      h+='</details>';
    }
    h+=intelVolumeShape(study,id,s.profile || {},rounded,signed);
    h+='</div>';
  }
  // The prospective question is useful before an exercise has history, and
  // saved questions must remain reachable even if their source logs disappear.
  h+='<p><button type="button" class="btn quiet sm" data-act="openIntelVolumeQuestions" data-a1="'+
    esc(id || '')+'">'+esc(t('intel.volumeQOpen'))+'</button></p>';
  h+='<p class="hint mt-2">'+esc(t('intel.volumeStudyLimit'))+'</p>';
  sheet(t('intel.volumeStudy'),h);
  if(replacing && host){
    const button=host.querySelector('[data-act="refreshIntelVolume"]');
    if(button){button.focus();setTimeout(()=>{if(button.isConnected) button.focus();},0);}
  }
}

/* User-authored volume questions are opt-in, not set targets. Results are
   reconstructed from the source log, never fed back into recommendations. */
let INTEL_VOLUME_QUESTION_PREVIEW=null;
function intelVolumeQuestionSigned(n){
  if(!Number.isFinite(n)) return '—';
  const value=Math.abs(n)<1e20 ? Math.round(n*10)/10 : n;
  const text=Math.abs(value)>=1e20 ? Math.abs(value).toExponential(2) :
    formatNumber(Math.abs(value),CURRENT_LANG,{maximumFractionDigits:1});
  return numExpr((value>0 ? '+' : value<0 ? '−' : '')+text);
}
function intelVolumeQuestionReopen(id){
  const opener=document.querySelector('[data-act="openIntelVolumeQuestions"]') ||
    document.querySelector('[data-act="openIntelVolume"]');
  if(opener && opener.focus) opener.focus();
  openIntelVolumeQuestions(id,0);
}
function intelVolumeQuestionWeek(q,week){
  const before=numExpr(intelResponseFormat(week.before.weight)+' '+q.unit+' × '+intelResponseFormat(week.before.reps));
  const after=numExpr(intelResponseFormat(week.after.weight)+' '+q.unit+' × '+intelResponseFormat(week.after.reps));
  return '<p class="body-sm">'+esc(t('intel.volumeQWeek',{sets:intelResponseFormat(week.sets),
    start:numExpr(dateKey(week.start)),end:numExpr(dateKey(addDays(week.end,-1))),
    before:before,beforeDate:numExpr(dateKey(week.baseline.date)),after:after,
    afterDate:numExpr(dateKey(week.outcome.date)),change:intelResponsePercent(week.change),
    beforeRir:week.before.rir===null ? '—' : intelResponseFormat(week.before.rir),
    afterRir:week.after.rir===null ? '—' : intelResponseFormat(week.after.rir)}))+'</p>'+
    '<p class="hint">'+esc(week.fatigue ? t('intel.volumeQFatigue',{
      level:t('feel.'+['none','mild','moderate','high'][week.fatigue.level]),
      date:intelOutcomeTime(week.fatigue.date)}) : t('intel.volumeQNoFatigue'))+'</p>';
}
function intelVolumeQuestionExercises(state,model){
  const days=state && state.plan && Array.isArray(state.plan.sessions) ? state.plan.sessions : [];
  const planned=days.flatMap(day=>day && Array.isArray(day.exercises) ? day.exercises : [])
    .map(row=>row && row.id).filter(id=>intelligenceResponseExercise(id));
  return Array.from(new Set(intelLoadedExercises(model).concat(planned)))
    .sort((a,b)=>t('ex.'+a).localeCompare(t('ex.'+b)));
}
function openIntelVolumeQuestions(requested,page){
  const s=getState(),now=Date.now(),model=trainingModel(s,now),ids=intelVolumeQuestionExercises(s,model);
  const selected=ids.includes(requested) ? requested : '', rows=intelligenceData(s).volumeQuestions;
  const zone=intelligenceVolumeQuestionZone(), unit=s.profile && s.profile.unit;
  const pages=Math.max(1,Math.ceil(rows.length/INTEL_VOLUME_QUESTION_LIMIT));
  const current=Number.isInteger(page) ? Math.max(0,Math.min(page,pages-1)) : 0;
  INTEL_VOLUME_QUESTION_PREVIEW={state:JSON.stringify(s),zone:zone};
  let h='<p class="body-sm">'+esc(t('intel.volumeQIntro'))+'</p>'+
    '<p class="hint">'+esc(t('intel.volumeQPrivacy'))+'</p>'+
    '<details class="dis" data-volume-question="method"><summary><span class="dis-t">'+
      esc(t('intel.frequencyStudyMethod'))+'</span></summary><p class="hint">'+esc(t('intel.volumeQMethod'))+'</p>'+
      '<p class="hint">'+esc(t('intel.volumeQLimit'))+'</p></details>';
  if(rows.length>=INTEL_VOLUME_QUESTION_LIMIT) h+='<p class="uncertain">'+esc(t('intel.volumeQCapacity'))+'</p>';
  else if(!ids.length || !zone || !['kg','lb'].includes(unit)) h+='<p class="uncertain">'+esc(t('intel.volumeQUnavailable'))+'</p>';
  else{
    h+='<details class="dis mt-3" data-volume-question="form"><summary><span class="dis-t">'+
      esc(t('intel.volumeQNew'))+'</span></summary><p class="hint">'+esc(t('intel.volumeQSafety'))+'</p>'+
      intelSelect('intel_vq_ex',t('intel.frequencyStudyExercise'),[['',t('intel.unspecified')]].concat(ids.map(id=>
        [id,t('ex.'+id)+' — '+t('mg.'+intelligencePrimaryMuscle(EX_BY_ID[id]))])),selected)+
      intelSelect('intel_vq_days',t('intel.volumeQDays'),[['',t('intel.unspecified')]].concat(
        Array.from({length:7},(_,i)=>[String(i+1),numExpr(String(i+1))])),null)+
      intelField('intel_vq_low',t('intel.volumeQLow'),'number','','min="1" max="100" step="1" inputmode="numeric"')+
      intelField('intel_vq_high',t('intel.volumeQHigh'),'number','','min="1" max="100" step="1" inputmode="numeric"')+
      intelSelect('intel_vq_expectation',t('intel.volumeQExpectation'),[['',t('intel.unspecified')],
        ['higher',t('intel.volumeQHigher')],['notHigher',t('intel.volumeQNotHigher')],['unsure',t('intel.volumeQUnsure')]],null);
    if(intelTimeProtected()) h+='<p class="uncertain">'+esc(t('intel.scheduleProtected'))+'</p>';
    else h+='<button type="button" class="btn sm" data-act="saveIntelVolumeQuestion">'+esc(t('intel.volumeQSave'))+'</button>';
    h+='</details>';
  }
  h+='<div data-volume-question="records"><h3 class="sub mt-3">'+esc(t('intel.volumeQSaved'))+'</h3>';
  if(!rows.length) h+='<p class="hint">'+esc(t('intel.noEntries'))+'</p>';
  rows.map((q,index)=>({q:q,index:index})).reverse()
    .slice(current*INTEL_VOLUME_QUESTION_LIMIT,(current+1)*INTEL_VOLUME_QUESTION_LIMIT).forEach(({q,index})=>{
      const valid=intelligenceVolumeQuestionMetadata(q), result=valid ? intelligenceVolumeQuestionReport(s,q,now) : null;
      const label=valid ? t('intel.volumeQRecord',{exercise:t('ex.'+q.exerciseId),muscle:t('mg.'+q.muscle)}) : t('intel.volumeQInvalid');
      h+='<div class="panel inset" data-volume-question-record><h4 class="sub">'+esc(label)+'</h4>';
      if(!result) h+='<p class="uncertain">'+esc(t('intel.volumeQInvalid'))+'</p>';
      else if(['ambiguous','zone','unit'].includes(result.status))
        h+='<p class="uncertain">'+esc(t('intel.volumeQStatus.'+result.status))+'</p>';
      else{
        const expected=q.expectation==='higher' ? 'intel.volumeQHigher' : q.expectation==='notHigher' ? 'intel.volumeQNotHigher' : 'intel.volumeQUnsure';
        h+='<p class="hint">'+esc(t('intel.volumeQCreated',{date:intelOutcomeTime(q.madeAt),zone:q.zone,unit:q.unit,
          end:intelOutcomeTime(result.window.cutoff)}))+'</p>'+
          '<p class="body-sm">'+esc(t('intel.volumeQChosen',{days:intelResponseFormat(q.days),low:intelResponseFormat(q.low),
            high:intelResponseFormat(q.high),expectation:t(expected)}))+'</p>'+
          '<p class="body-sm">'+esc(t('intel.volumeQProgress',{low:intelResponseFormat(result.lowWeeks),
            high:intelResponseFormat(result.highWeeks),pairs:intelResponseFormat(result.pairs.length),
            needed:intelResponseFormat(INTEL_VOLUME_QUESTION_PAIRS)}))+'</p>';
        if(result.withheld) h+='<p class="hint">'+esc(t('intel.volumeQWithheld'))+'</p>';
        if(result.status==='pending' || result.status==='ended') h+='<p class="uncertain">'+
          esc(t(result.status==='ended'?'intel.volumeQEnded':'intel.volumeQPending'))+'</p>';
        else if(result.status==='observed'){
          h+='<p class="body-sm"><b>'+esc(t('intel.volumeQSummary',{median:intelVolumeQuestionSigned(result.median),
            min:intelVolumeQuestionSigned(result.range[0]),max:intelVolumeQuestionSigned(result.range[1])}))+'</b></p>';
          const note=result.direction===null ? 'intel.volumeQNoDirection' : q.expectation==='unsure' ? 'intel.volumeQNoExpectation' :
            result.matches ? 'intel.volumeQMatches' : 'intel.volumeQDiffers';
          h+='<p class="hint">'+esc(t(note))+'</p>';
        }
        if(result.pairs.length){
          h+='<details class="dis mt-2" data-volume-question="pairs"><summary><span class="dis-t">'+
            esc(t('intel.volumeQPairs'))+'</span></summary>';
          result.pairs.forEach((pair,i)=>{
            h+='<h5 class="sub mt-2">'+esc(t('intel.volumeQPair',{n:intelResponseFormat(i+1)}))+'</h5>'+
              intelVolumeQuestionWeek(q,pair.low)+intelVolumeQuestionWeek(q,pair.high);
          });
          h+='</details>';
        }
      }
      h+='<button type="button" class="btn quiet sm" data-act="deleteIntelVolumeQuestion" data-a1="'+
        esc(q && typeof q.id==='string' ? q.id : '')+'" data-a2="'+index+'" data-t2="n" data-a3="'+
        esc(intelligenceResponseChecksum(q))+'" aria-label="'+esc(t('intel.deleteEntry',{entry:label}))+'">'+
        esc(t('intel.delete'))+'</button></div>';
    });
  if(pages>1){
    h+='<p class="hint">'+esc(t('intel.volumeQPage',{page:intelResponseFormat(current+1),pages:intelResponseFormat(pages)}))+'</p><div class="row">';
    if(current>0) h+='<button type="button" class="btn quiet sm" data-act="volumeQuestionPage" data-a1="'+esc(selected)+
      '" data-a2="'+(current-1)+'" data-t2="n">'+esc(t('intel.volumeQNewer'))+'</button>';
    if(current+1<pages) h+='<button type="button" class="btn quiet sm" data-act="volumeQuestionPage" data-a1="'+esc(selected)+
      '" data-a2="'+(current+1)+'" data-t2="n">'+esc(t('intel.volumeQOlder'))+'</button>';
    h+='</div>';
  }
  h+='</div><p class="hint mt-2">'+esc(t('intel.volumeQLimit'))+'</p>';
  sheet(t('intel.volumeQOpen'),h);
}
function saveIntelVolumeQuestion(){
  if(intelTimeProtected()){toast(t('intel.scheduleProtected'),'alert');return;}
  const s=getState(),now=Date.now(),preview=INTEL_VOLUME_QUESTION_PREVIEW, model=trainingModel(s,now);
  const id=intelChoice('intel_vq_ex',intelVolumeQuestionExercises(s,model)), days=intelChoice('intel_vq_days',['1','2','3','4','5','6','7']);
  const low=intelValue('intel_vq_low'), high=intelValue('intel_vq_high');
  const expected=intelChoice('intel_vq_expectation',['higher','notHigher','unsure']);
  if(!id || !days || !/^\d+$/.test(low) || !/^\d+$/.test(high) || !expected){toast(t('intel.volumeQInvalidChoice'),'alert');return;}
  const q=intelligenceVolumeQuestionCreate(s,id,Number(days),Number(low),Number(high),expected,now);
  if(!q){toast(t('intel.volumeQInvalidChoice'),'alert');return;}
  if(!preview || preview.state!==JSON.stringify(s) || preview.zone!==q.zone){toast(t('intel.scheduleChanged'),'alert');return;}
  if(intelTimeProtected()){toast(t('intel.scheduleProtected'),'alert');return;}
  const recordId=uid(), rows=intelligenceData(s).volumeQuestions;
  if(!recordId || rows.some(r=>intelligenceResponseId(r)===recordId)){toast(t('intel.scheduleChanged'),'alert');return;}
  if(intelCommit(data=>data.volumeQuestions.push(Object.assign({id:recordId},q)))){
    INTEL_VOLUME_QUESTION_PREVIEW=null;intelVolumeQuestionReopen(id);
  }
}
function deleteIntelVolumeQuestion(id,index,expected,opener){
  if(intelTimeProtected()){toast(t('intel.scheduleProtected'),'alert');return;}
  const rows=intelligenceData(getState()).volumeQuestions, at=intelEntryIndex(rows,id,index);
  if(at<0 || typeof expected!=='string' || intelligenceResponseChecksum(rows[at])!==expected) return intelInvalid();
  const exercise=rows[at] && rows[at].exerciseId;
  requestActionReview(t('intel.volumeQDeleteConfirm'),()=>{
    const current=intelligenceData(getState()).volumeQuestions;
    if(intelTimeProtected() || intelEntryIndex(current,id,index)!==at || intelligenceResponseChecksum(current[at])!==expected){
      toast(t('intel.scheduleChanged'),'alert');return;
    }
    if(intelCommit(data=>data.volumeQuestions.splice(at,1))){INTEL_VOLUME_QUESTION_PREVIEW=null;intelVolumeQuestionReopen(exercise);}
  },opener);
}

/* A local, read-only report: each metric is labelled by what was actually
   recorded. It never presents absence of a log as a missed workout. */
function openIntelReport(days){
  const host=document.getElementById('sheetHost'), replacing=!!(host && host.contains(document.activeElement));
  const n=days==='month' || days==='quarter' ? days : Number(days)===90 ? 90 : 30;
  const s=getState(), report=intelligencePeriodReport(s,n,Date.now());
  const round=v=>Math.round(v*10)/10;
  let h='<p class="body-sm">'+esc(t(typeof n==='number' ? 'intel.reportIntro' : 'intel.reportCalendarIntro'))+'</p>'+
    '<div class="row" role="group" aria-label="'+esc(t('intel.reportPeriod'))+'">'+
    [30,90,'month','quarter'].map(d=>'<button type="button" class="chip '+(d===n?'on':'')+'" aria-pressed="'+String(d===n)+
      '" data-act="openIntelReport" data-a1="'+d+'"'+(typeof d==='number' ? ' data-t1="n"' : '')+'>'+esc(t('intel.report'+d))+'</button>').join('')+'</div>'+
    '<p class="hint mt-2">'+esc(t('intel.reportDates',{start:dateKey(report.start),end:dateKey(report.at),
      priorStart:dateKey(report.priorStart),priorEnd:dateKey(addDays(report.start,-1))}))+'</p>';
  h+='<div class="panel inset"><h3 class="sub">'+esc(t('intel.reportTraining'))+'</h3>'+
    '<p class="body-sm">'+esc(t('intel.reportCounts',{sessions:report.current.sessions,sets:report.current.sets,
      priorSessions:report.previous.sessions,priorSets:report.previous.sets}))+'</p>'+
    '<p class="hint">'+esc(t('intel.reportCountsNote'))+'</p>'+
    (report.unknownExercises?'<p class="uncertain">'+esc(t('intel.reportUnknownExercises'))+'</p>':'')+'</div>';
  h+='<div class="panel inset"><h3 class="sub">'+esc(t('intel.reportStrength'))+'</h3>'+
    '<p class="hint">'+esc(t('intel.reportStrengthNote'))+'</p>';
  if(!report.strength.length) h+='<p class="uncertain">'+esc(t('intel.reportStrengthEmpty'))+'</p>';
  report.strength.forEach(r=>{
    const ex=EX_BY_ID[r.id], cur=formatSet(r.current.set,ex,s.profile);
    const vars={exercise:t('ex.'+r.id),actual:cur,date:dateKey(r.current.date),score:round(r.current.score),unit:s.profile.unit};
    if(r.previous){
      vars.before=formatSet(r.previous.set,ex,s.profile); vars.beforeDate=dateKey(r.previous.date);
      vars.beforeScore=round(r.previous.score);
      h+='<p class="body-sm">'+esc(t('intel.reportStrengthPair',vars))+'</p>';
    }else h+='<p class="body-sm">'+esc(t('intel.reportStrengthSingle',vars))+'</p>';
  });
  if(report.withheld) h+='<p class="uncertain">'+esc(t('intel.reportWithheld',{n:report.withheld}))+'</p>';
  h+='</div><div class="panel inset"><h3 class="sub">'+esc(t('intel.reportOther'))+'</h3>'+
    '<p class="hint">'+esc(t('intel.reportOtherNote'))+'</p>';
  if(!report.other.length) h+='<p class="hint">'+esc(t('intel.reportOtherEmpty'))+'</p>';
  report.other.forEach(r=>{h+='<p class="body-sm">'+esc(t('intel.reportOtherLine',{exercise:t('ex.'+r.id),
    actual:formatSet(r.set,EX_BY_ID[r.id],s.profile),date:dateKey(r.date)}))+'</p>';});
  h+='</div><div class="panel inset"><h3 class="sub">'+esc(t('intel.measurements'))+'</h3>'+
    '<p class="hint">'+esc(t('intel.measureHint'))+'</p>';
  if(!report.measurements.length) h+='<p class="hint">'+esc(t('intel.reportMeasurementEmpty'))+'</p>';
  report.measurements.forEach(r=>{
    const vars={site:t('intel.'+r.site),side:t('intel.'+r.side),value:r.current.cm,date:dateKey(r.current.date)};
    if(r.previous){vars.before=r.previous.cm;vars.beforeDate=dateKey(r.previous.date);}
    h+='<p class="body-sm">'+esc(t(r.previous?'intel.reportMeasurementPair':'intel.reportMeasurementSingle',vars))+'</p>';
  });
  if(report.ambiguousMeasurements) h+='<p class="uncertain">'+esc(t('intel.reportMeasurementDuplicate'))+'</p>';
  h+='</div><details class="dis mt-2" data-intel-report="bodyweight"><summary><span class="dis-t">'+
    esc(t('profile.bodyweight'))+' · '+esc(t('c.optional'))+'</span></summary><p class="hint">'+esc(t('intel.reportWeightNote'))+'</p>';
  const body=report.bodyweight, current=body.current, previous=body.previous;
  if(current && previous) h+='<p class="body-sm">'+esc(t('intel.reportWeightPair',{value:weightNumber(current.w),unit:current.unit,
    date:dateKey(current.date),before:weightNumber(previous.w),beforeDate:dateKey(previous.date)}))+'</p>';
  else if(current) h+='<p class="body-sm">'+esc(t('intel.reportWeightCurrent',{value:weightNumber(current.w),unit:current.unit,date:dateKey(current.date)}))+'</p>';
  else if(previous) h+='<p class="body-sm">'+esc(t('intel.reportWeightPrevious',{before:weightNumber(previous.w),unit:previous.unit,beforeDate:dateKey(previous.date)}))+'</p>';
  else h+='<p class="hint">'+esc(t('intel.reportWeightEmpty'))+'</p>';
  if(body.withheld) h+='<p class="uncertain">'+esc(t('intel.reportWeightWithheld',{n:body.withheld}))+'</p>';
  if(body.undated) h+='<p class="uncertain">'+esc(t('intel.reportWeightUndated',{n:body.undated}))+'</p>';
  h+='</details><div class="panel inset"><h3 class="sub">'+esc(t('intel.reportContext'))+'</h3>'+
    '<p class="body-sm">'+esc(report.sleep.n?t('intel.reportSleep',{n:report.sleep.n,hours:round(report.sleep.average)}):t('intel.reportSleepEmpty'))+'</p>'+
    '<p class="body-sm">'+esc(report.fatigue.n?t('intel.reportFatigue',{n:report.fatigue.n,high:report.fatigue.high}):t('intel.reportFatigueEmpty'))+'</p>';
  if(report.fatigue.ambiguous) h+='<p class="hint">'+esc(t('intel.responseLegacyFatigue',{n:report.fatigue.ambiguous}))+'</p>';
  if(!report.nutrition.nutrients.length) h+='<p class="hint">'+esc(t('intel.reportNutritionEmpty'))+'</p>';
  report.nutrition.nutrients.forEach(row=>{
    const meta=INTEL_NUTRIENTS.find(x=>x[0]===row.key); if(!meta) return;
    h+='<p class="body-sm">'+esc(t('intel.reportNutrient',{name:t(meta[1]),value:round(row.average),unit:meta[2],n:row.n}))+'</p>';
  });
  if(report.nutrition.duplicateDays) h+='<p class="uncertain">'+esc(t('intel.reportNutritionDuplicate'))+'</p>';
  h+='<p class="hint">'+esc(t('intel.reportContextNote'))+'</p></div>'+
    '<p class="hint mt-2">'+esc(t('intel.reportLimit'))+'</p>';
  sheet(t('intel.report'),h);
  if(replacing && host){
    /* Replacing the dialog removes the focused button. Restore focus
       immediately so Escape/Tab work even before the generic sheet timer. */
    const selected=host.querySelector('[data-act="openIntelReport"][data-a1="'+n+'"]');
    if(selected){
      selected.focus();
      setTimeout(()=>{if(selected.isConnected) selected.focus();},0);
    }
  }
}

function openIntelContext(){
  const c = intelligenceData(getState()).context;
  const yesNo = intelOptions(['yes','no']);
  let h = '<p class="body-sm">' + esc(t('intel.privacy')) + '</p><p class="hint">' + esc(t('intel.contextHint')) + '</p>';
  h += intelField('intel_age',t('intel.age'),'number',c.age,'min="1" max="120" step="1" inputmode="numeric"');
  if(intelligenceDate(c.ageAt)) h += '<p class="hint">' + esc(t('intel.ageRecorded',{date:dateKey(c.ageAt)})) + '</p>';
  h += intelSelect('intel_sex',t('intel.sex'),intelOptions(['female','male','intersex','other']),c.sex);
  h += '<p class="hint">' + esc(t('intel.sexHint')) + '</p>';
  h += intelSelect('intel_medical',t('intel.medical'),yesNo,c.medical);
  h += '<p class="hint">' + esc(t('intel.medicalHint')) + '</p>';
  h += intelSelect('intel_family',t('intel.family'),yesNo,c.family);
  h += intelSelect('intel_stress',t('intel.stress'),intelOptions(['low','moderate','high']),c.stress);
  h += '<p class="hint">' + esc(t('intel.stressHint')) + '</p>';
  h += '<div class="row"><button class="btn" type="button" data-act="saveIntelContext">' + esc(t('btn.save')) + '</button>' +
    '<button class="btn quiet" type="button" data-act="intelBodyweight">' + esc(t('bw.log')) + '</button></div>';
  sheet(t('intel.context'),h);
}
function saveIntelContext(){
  const age = intelNumber('intel_age',1,120);
  if(Number.isNaN(age) || (age !== null && !Number.isInteger(age))) return intelInvalid();
  const sex = intelChoice('intel_sex',['female','male','intersex','other']);
  const medical = intelChoice('intel_medical',['yes','no']), family = intelChoice('intel_family',['yes','no']);
  const stress = intelChoice('intel_stress',['low','moderate','high']);
  const now = Date.now();
  intelCommit(data=>{
    const old = data.context;
    /* Saving the form confirms the value shown as the current age; a stale
       age is never silently advanced by the clock or inferred from sex. */
    data.context = Object.assign({},old,{age:age, ageAt:age === null ? null : now,
      sex:sex || null, medical:medical || null, family:family || null, stress:stress || null,
      stressAt:stress ? now : null, updatedAt:now});
  });
}
function intelBodyweight(){ closeSheet(); openSheet('bw'); }

function intelRecords(data, collection, description){
  const rows = data.map((r,index)=>({r:r,index:index})).reverse();
  if(!rows.length) return '<p class="hint">' + esc(t('intel.noEntries')) + '</p>';
  return '<div class="factors">' + rows.map(({r,index}) => '<div class="factor"><span class="txt">' +
    esc(description(r)) + '</span><button type="button" class="btn quiet sm" data-act="deleteIntelEntry" data-a1="' + esc(collection) +
    '" data-a2="' + esc(r.id) + '" data-a3="' + index + '" data-t3="n" data-a4="'+esc(intelligenceResponseChecksum(r))+'" aria-label="' +
    esc(t('intel.deleteEntry',{entry:description(r)})) + '">' + esc(t('intel.delete')) + '</button></div>').join('') + '</div>';
}
function openIntelSoreness(){
  const data=intelligenceData(getState()), options=[['',t('intel.unspecified')]].concat(MUSCLES.map(m=>[m,t('mg.'+m)]));
  let h='<p class="body-sm">' + esc(t('intel.sorenessHint')) + '</p>';
  h+=intelSelect('intel_muscle',t('intel.muscle'),options,'');
  h+=intelSelect('intel_sore',t('intel.level'),[['',t('intel.unspecified')],['0',t('intel.none')],['1',t('intel.low')],['2',t('intel.moderate')],['3',t('intel.high')]],'');
  h+='<button type="button" class="btn" data-act="saveIntelSoreness">'+esc(t('btn.save'))+'</button>';
  h+='<h3 class="sub mt-3">'+esc(t('intel.recentEntries'))+'</h3>' + intelRecords(data.soreness,'soreness',r=>
    (intelligenceDate(r.date)?dateKey(r.date):'—')+' · '+t('mg.'+r.muscle)+' · '+t('intel.'+(['none','low','moderate','high'][r.level]||'unspecified')));
  sheet(t('intel.soreness'),h);
}
function saveIntelSoreness(){
  const muscle=intelChoice('intel_muscle',MUSCLES), raw=intelChoice('intel_sore',['0','1','2','3']);
  if(!muscle || raw==='') return intelInvalid();
  intelCommit(data=>data.soreness.push({id:uid(),date:Date.now(),muscle:muscle,level:Number(raw)}));
}

const INTEL_NUTRIENTS = [
  ['protein','intel.protein','g',INTEL_NUTRIENT_LIMITS.protein], ['carbs','intel.carbs','g',INTEL_NUTRIENT_LIMITS.carbs],
  ['fat','intel.fat','g',INTEL_NUTRIENT_LIMITS.fat], ['energy','intel.energy','kcal',INTEL_NUTRIENT_LIMITS.energy],
  ['water','intel.water','L',INTEL_NUTRIENT_LIMITS.water]
];
function intelNutritionText(r){
  const bits=INTEL_NUTRIENTS.filter(x=>typeof r[x[0]]==='number' && Number.isFinite(r[x[0]])).map(x=>t(x[1])+': '+r[x[0]]+' '+x[2]);
  return (r.day || '—')+' · '+bits.join(' · ');
}
function openIntelNutrition(){
  const data=intelligenceData(getState());
  let h='<p class="body-sm">'+esc(t('intel.nutritionHint'))+'</p>' + intelField('intel_n_day',t('intel.date'),'date',dateKey(Date.now()),'max="'+dateKey(Date.now())+'"');
  INTEL_NUTRIENTS.forEach(x=>{h+=intelField('intel_n_'+x[0],t(x[1])+' ('+x[2]+')','number','','min="0" max="'+x[3]+'" step="any" inputmode="decimal"');});
  h+='<button type="button" class="btn" data-act="saveIntelNutrition" data-a1="'+
    esc(intelligenceResponseChecksum(data.nutrition))+'">'+esc(t('btn.save'))+'</button>';
  const now=Date.now(), recorded=data.nutrition.filter(r=>intelligenceNutritionDay(r,now))
    .slice().sort((a,b)=>b.day.localeCompare(a.day));
  const dayCounts=Object.create(null);
  recorded.forEach(r=>{ dayCounts[r.day]=(dayCounts[r.day] || 0)+1; });
  const unique=recorded.filter(r=>dayCounts[r.day]===1);
  if(unique.length !== recorded.length) h+='<p class="uncertain">'+esc(t('intel.duplicateNutrition'))+'</p>';
  INTEL_NUTRIENTS.forEach(x=>{
    const values=unique.filter(r=>typeof r[x[0]]==='number' && Number.isFinite(r[x[0]]) && r[x[0]]>=0 && r[x[0]]<=x[3]);
    const latest=values[0], previous=latest && values.find(r=>r.day!==latest.day);
    if(previous) h+='<p class="hint mt-2">'+esc(t('intel.nutrientPair',{name:t(x[1]),latest:latest[x[0]],lastDay:latest.day,
      previous:previous[x[0]],previousDay:previous.day,unit:x[2]}))+'</p>';
  });
  h+='<h3 class="sub mt-3">'+esc(t('intel.recentEntries'))+'</h3>'+intelRecords(data.nutrition,'nutrition',intelNutritionText);
  sheet(t('intel.nutrition'),h);
}
function saveIntelNutrition(expected,opener){
  if(typeof expected!=='string' || intelligenceResponseChecksum(intelligenceData(getState()).nutrition)!==expected){toast(t('data.actionChanged'),'alert');return;}
  const day=intelValue('intel_n_day'), when=intelWhen('intel_n_day'), now=Date.now(), values={};
  if(!Number.isFinite(when) || day > dateKey(now)) return intelInvalid();
  let any=false, bad=false;
  INTEL_NUTRIENTS.forEach(x=>{const n=intelNumber('intel_n_'+x[0],0,x[3]); if(Number.isNaN(n)) bad=true; else if(n!==null){values[x[0]]=n;any=true;}});
  if(bad || !any) return intelInvalid();
  const existing=intelligenceData(getState()).nutrition.find(r=>r.day===day);
  const save=()=>intelCommit(data=>{
    data.nutrition=data.nutrition.filter(r=>r.day!==day);
    data.nutrition.push(Object.assign({id:existing ? existing.id : uid(),day:day,date:startOfDay(when)},values));
    data.nutrition.sort((a,b)=>String(a.day).localeCompare(String(b.day)));
  });
  if(existing) requestActionReview(t('intel.replaceDay'),save,opener); else save();
}

const INTEL_MEASURE_SITES=['arm','thigh','waist','hip','chest'];
function intelMeasureText(r){
  const site=INTEL_MEASURE_SITES.includes(r.site)?t('intel.'+r.site):t('intel.unspecified');
  const side=['left','right'].includes(r.side)?' · '+t('intel.'+r.side):'';
  return (intelligenceDate(r.date)?dateKey(r.date):'—')+' · '+site+side+' · '+r.cm+' cm';
}
function openIntelMeasurements(){
  const data=intelligenceData(getState());
  let h='<p class="body-sm">'+esc(t('intel.measureHint'))+'</p>' + intelField('intel_m_day',t('intel.date'),'date',dateKey(Date.now()),'max="'+dateKey(Date.now())+'"');
  h+=intelSelect('intel_m_site',t('intel.site'),intelOptions(INTEL_MEASURE_SITES),'');
  h+=intelSelect('intel_m_side',t('intel.side'),intelOptions(['left','right','notApplicable']),'');
  h+=intelField('intel_m_cm',t('intel.circumference')+' (cm)','number','','min="1" max="500" step="any" inputmode="decimal"');
  h+='<button type="button" class="btn" data-act="saveIntelMeasurement">'+esc(t('btn.save'))+'</button>';
  const now=Date.now();
  const valid=data.measurements.filter(r=>r && intelligenceDate(r.date) && r.date<=now &&
    INTEL_MEASURE_SITES.includes(r.site) && ['left','right','notApplicable'].includes(r.side) &&
    typeof r.cm==='number' && Number.isFinite(r.cm) && r.cm>=1 && r.cm<=500);
  const latest=valid.slice().sort((a,b)=>b.date-a.date)[0], prev=latest && valid.filter(r=>r!==latest && r.site===latest.site && r.side===latest.side && r.date<latest.date).sort((a,b)=>b.date-a.date)[0];
  if(prev) h+='<p class="hint mt-3">'+esc(t('intel.measureChange',{n:Math.round((latest.cm-prev.cm)*10)/10}))+'</p>';
  h+='<h3 class="sub mt-3">'+esc(t('intel.recentEntries'))+'</h3>'+intelRecords(data.measurements,'measurements',intelMeasureText);
  sheet(t('intel.measurements'),h);
}
function saveIntelMeasurement(){
  const date=intelWhen('intel_m_day'), site=intelChoice('intel_m_site',INTEL_MEASURE_SITES);
  const side=intelChoice('intel_m_side',['left','right','notApplicable']), cm=intelNumber('intel_m_cm',1,500);
  if(!Number.isFinite(date) || intelValue('intel_m_day')>dateKey(Date.now()) || !site || !side || cm===null || Number.isNaN(cm)) return intelInvalid();
  intelCommit(data=>data.measurements.push({id:uid(),date:startOfDay(date),site:site,side:side,cm:cm}));
}

const INTEL_VARIABLES=['frequency','volume','repRange','sleepVariable','exerciseChoice'];
function intelExperimentText(r){
  return (r.hypothesis || '—')+' · '+(EX_BY_ID[r.exerciseId] ? t('ex.'+r.exerciseId) : t('intel.unspecified'));
}
function openIntelExperiments(){
  const s=getState(), now=Date.now(), data=intelligenceData(s), model=trainingModel(s,now), ids=Object.keys(model.exercises);
  let h='<p class="body-sm">'+esc(t('intel.experimentHint'))+'</p>';
  if(ids.length){
    h+=intelField('intel_e_hyp',t('intel.hypothesis'),'text','','maxlength="160"');
    h+=intelSelect('intel_e_ex',t('intel.exercise'),[['',t('intel.unspecified')]].concat(ids.map(id=>[id,t('ex.'+id)])),'');
    h+=intelSelect('intel_e_variable',t('intel.variable'),intelOptions(INTEL_VARIABLES),'');
    h+=intelField('intel_e_baseline',t('intel.baselineFrom'),'date','','');
    h+=intelField('intel_e_change',t('intel.changeFrom'),'date','','');
    h+=intelField('intel_e_end',t('intel.endOn'),'date','','');
    h+='<button type="button" class="btn" data-act="saveIntelExperiment">'+esc(t('btn.save'))+'</button>';
  } else h+='<p class="uncertain">'+esc(t('intel.experimentNeedsHistory'))+'</p>';
  h+='<h3 class="sub mt-3">'+esc(t('intel.recentEntries'))+'</h3>';
  const list=data.experiments.map((r,index)=>({r:r,index:index})).reverse();
  if(!list.length) h+='<p class="hint">'+esc(t('intel.noEntries'))+'</p>';
  list.forEach(({r,index})=>{
    const result=intelligenceExperiment(s,r,now,model);
    h+='<div class="panel inset"><b>'+esc(intelExperimentText(r))+'</b>';
    if(result){
      h+='<p class="hint">'+esc(t('intel.experimentCounts',{before:result.before,after:result.after}))+'</p>';
      h+='<p class="body-sm">'+esc(result.enough?t('intel.experiment.'+result.direction):t('intel.experimentInsufficient'))+'</p>';
      if(result.retrospective === true) h+='<p class="hint">'+esc(t('intel.retrospective'))+'</p>';
      else if(result.retrospective === null) h+='<p class="hint">'+esc(t('intel.experimentProvenanceUnknown'))+'</p>';
      if(!result.finished) h+='<p class="hint">'+esc(t('intel.experimentOngoing'))+'</p>';
      h+='<p class="hint">'+esc(t('intel.experimentLimit'))+'</p>';
    }
    h+='<button type="button" class="btn quiet sm" data-act="deleteIntelEntry" data-a1="experiments" data-a2="'+esc(r.id)+
      '" data-a3="'+index+'" data-t3="n" data-a4="'+esc(intelligenceResponseChecksum(r))+'" aria-label="'+
      esc(t('intel.deleteEntry',{entry:intelExperimentText(r)}))+'">'+esc(t('intel.delete'))+'</button></div>';
  });
  sheet(t('intel.experiments'),h);
}
function saveIntelExperiment(){
  const text=intelValue('intel_e_hyp').slice(0,160), id=intelChoice('intel_e_ex',Object.keys(trainingModel(getState(),Date.now()).exercises));
  const variable=intelChoice('intel_e_variable',INTEL_VARIABLES), a=intelWhen('intel_e_baseline'), b=intelWhen('intel_e_change'), end=intelWhen('intel_e_end');
  if(!text || !id || !variable || !Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(end) ||
     !(a<b && b<end) || intelValue('intel_e_baseline')>dateKey(Date.now())) return intelInvalid();
  const lastDay=addDays(startOfDay(end),1)-1;
  intelCommit(data=>data.experiments.push({id:uid(),createdAt:Date.now(),hypothesis:text,exerciseId:id,variable:variable,
    baselineAt:startOfDay(a),changeAt:startOfDay(b),endAt:lastDay}));
}

/* These counts use a selection made before looking at outcomes. Separate
   self-reports, saved start decisions and fatigue instead of presenting a
   match percentage or treating a missing report as an unfavourable result. */
function intelForecastEvaluation(state,now){
  const r=intelligenceForecastEvaluation(state,now), fmt=intelResponseFormat;
  let h='<details class="dis mt-3" data-forecast-review><summary><span class="dis-t">'+
    esc(t('intel.forecastReviewTitle'))+'</span></summary><div class="mt-2">'+
    '<p class="body-sm">'+esc(t('intel.forecastReviewCounts',{total:fmt(r.visible),selected:fmt(r.selected),
      due:fmt(r.due),pending:fmt(r.pending),withheld:fmt(r.withheld)}))+'</p>'+
    '<p class="hint">'+esc(t('intel.forecastReviewReports',{n:fmt(r.reported),due:fmt(r.due),missing:fmt(r.missing)}))+'</p>'+
    '<p class="hint">'+esc(t('intel.forecastReviewMatches',{sessions:fmt(r.sessions),feelings:fmt(r.feelings)}))+'</p>';
  const counts=(keys,values,prefix)=>keys.map((key,i)=>esc(t(prefix+key))+': '+esc(fmt(values[i]))).join('<br>');
  INTEL_FORECAST_STATES.forEach(status=>{
    const row=r.byStatus[status]; if(!row.due) return;
    h+='<div class="panel inset" data-forecast-status="'+esc(status)+'"><h3 class="sub">'+
      esc(t('intel.forecastReviewPrediction',{status:t('intel.'+status),n:fmt(row.due)}))+'</h3>'+
      '<p class="body-sm"><b>'+esc(t('intel.forecastReviewAssessment',{n:fmt(row.reported)}))+'</b><br>'+
        counts(INTEL_FORECAST_STATES,INTEL_FORECAST_STATES.map(k=>row.reports[k]),'intel.forecastAnswer.')+'</p>'+
      '<p class="body-sm"><b>'+esc(t('intel.forecastReviewStart',{n:fmt(row.sessions)}))+'</b><br>'+
        counts(INTEL_FORECAST_STATES.concat('unknown'),INTEL_FORECAST_STATES.concat('unknown').map(k=>row.starts[k]),'intel.')+'</p>'+
      '<p class="body-sm"><b>'+esc(t('intel.forecastReviewFatigue',{n:fmt(row.feelings)}))+'</b><br>'+
        counts(['none','mild','moderate','high'],row.fatigue,'feel.')+'</p></div>';
  });
  return h+'<p class="hint">'+esc(t('intel.forecastReviewMethod'))+'</p><p class="hint">'+
    esc(t('intel.forecastReviewSources'))+'</p></div></details>';
}

function openIntelForecasts(){
  const s=getState(), now=Date.now(), next=nextSession(s,now), plan=next && next.session, data=intelligenceData(s);
  let h='<p class="body-sm">'+esc(t('intel.forecastHint'))+'</p>';
  if(plan){
    [24,48].forEach(hours=>{
      const f=intelligenceForecast(s,plan,now,now+hours*3600000);
      h+='<div class="panel inset"><b>'+esc(t('intel.forecastIn',{n:hours}))+' — '+esc(plan.name)+'</b>'+
        '<p class="body-sm">'+esc(t('intel.'+(f ? f.status : 'unknown')))+'</p>';
      if(!f || f.status==='unknown') h+='<p class="hint">'+esc(t('intel.forecastInsufficient'))+'</p>';
      else h+='<button type="button" class="btn quiet sm" data-act="saveIntelForecast" data-a1="'+hours+'" data-t1="n">'+esc(t('intel.saveForecast'))+'</button>';
      if(f && f.cautiousFromFeedback) h+='<p class="hint">'+esc(t('intel.feedbackCaution',{n:f.priorReviews,m:f.priorReadyMismatches}))+'</p>';
      if(f && f.currentSafety) h+='<p class="hint">'+esc(t('intel.forecastSafety'))+'</p>';
      h+='</div>';
    });
  } else h+='<p class="uncertain">'+esc(t('intel.forecastNoPlan'))+'</p>';
  if(data.forecasts.length) h+=intelForecastEvaluation(s,now);
  h+='<h3 class="sub mt-3">'+esc(t('intel.recentEntries'))+'</h3>';
  const forecasts=data.forecasts.map((r,index)=>({r:r,index:index})).filter(x=>x.r && typeof x.r==='object' && !Array.isArray(x.r))
    .sort((a,b)=>(intelligenceForecastTime(b.r.madeAt)?b.r.madeAt:0)-(intelligenceForecastTime(a.r.madeAt)?a.r.madeAt:0));
  if(!forecasts.length) h+='<p class="hint">'+esc(t('intel.noEntries'))+'</p>';
  forecasts.forEach(({r,index})=>{
    const when=intelligenceForecastTime(r.forAt)?intelOutcomeTime(r.forAt):'—';
    const session=intelligenceForecastSession(s,r,now), feeling=intelligenceForecastFeeling(s,r,now);
    h+='<div class="panel inset"><b>'+esc(when)+' · '+esc(t('intel.'+(['ready','modify','postpone','unknown'].includes(r.status)?r.status:'unknown')) )+'</b>';
    h+='<p class="hint">'+esc(session?t('intel.matchSession',{date:dateKey(intelligenceSessionTime(session.date))}):t('intel.noMatchedSession'))+'</p>';
    if(session){
      const start=INTEL_FORECAST_STATES.includes(session.decisionSnapshot.status) ? session.decisionSnapshot.status : 'unknown';
      h+='<p class="body-sm">'+esc(t('intel.outcomeStart',{status:t('intel.'+start)}))+'</p>'+intelSessionReview(s,session);
    }
    if(feeling) h+='<p class="hint">'+esc(t('intel.forecastFatigue',{
      date:intelOutcomeTime(feeling.date),level:t('feel.'+['none','mild','moderate','high'][feeling.fatigue])}))+'</p>';
    if(['ready','modify','postpone'].includes(r.outcome) && intelligenceDate(r.reviewedAt) &&
       intelligenceDate(r.madeAt) && intelligenceDate(r.forAt) && r.madeAt<r.forAt &&
       r.reviewedAt>=r.forAt && r.reviewedAt<=now)
      h+='<p class="body-sm">'+esc(t('intel.yourOutcome'))+': '+esc(t('intel.forecastAnswer.'+r.outcome))+'</p>';
    else if(intelligenceDate(r.madeAt) && intelligenceDate(r.forAt) && r.madeAt<r.forAt &&
            r.forAt<=now && ['ready','modify','postpone'].includes(r.status) && !r.outcome){
      h+='<p class="hint">'+esc(t('intel.feedbackPrompt'))+'</p><div class="row">';
      ['ready','modify','postpone'].forEach(value=>{h+='<button type="button" class="btn quiet sm" data-act="reviewIntelForecast" data-a1="'+esc(r.id)+
        '" data-a2="'+value+'" data-a3="'+index+'" data-t3="n" data-a4="'+esc(intelligenceResponseChecksum(r))+'">'+esc(t('intel.forecastAnswer.'+value))+'</button>';});
      h+='</div>';
    }
    h+='<button type="button" class="btn quiet sm" data-act="deleteIntelEntry" data-a1="forecasts" data-a2="'+esc(r.id)+
      '" data-a3="'+index+'" data-t3="n" data-a4="'+esc(intelligenceResponseChecksum(r))+'" aria-label="'+
      esc(t('intel.deleteEntry',{entry:when}))+'">'+esc(t('intel.delete'))+'</button></div>';
  });
  h+='<p class="hint">'+esc(t('intel.reviewLimit'))+'</p>';
  sheet(t('intel.forecasts'),h);
}
function saveIntelForecast(hours){
  if(hours!==24 && hours!==48) return;
  const s=getState(), now=Date.now(), next=nextSession(s,now), plan=next && next.session;
  const forecast=plan && intelligenceForecast(s,plan,now,now+hours*3600000);
  if(!forecast || forecast.status==='unknown') return intelInvalid();
  intelCommit(data=>data.forecasts.push(Object.assign({id:uid(),outcome:null,reviewedAt:null},forecast)));
}
/* An index keeps actions on one displayed row even when imported records have
   duplicate or absent IDs. Forecast actions additionally check an unchanged
   non-security checksum so a stale control cannot silently target an edit. */
function intelEntryIndex(rows,id,index){
  const key = r => r && (typeof r.id === 'string' ? r.id : '');
  if(Number.isInteger(index)) return index >= 0 && index < rows.length && key(rows[index]) === id ? index : -1;
  const matches = rows.map((r,i)=>key(r)===id ? i : -1).filter(i=>i>=0);
  return matches.length === 1 ? matches[0] : -1;
}
function reviewIntelForecast(id,outcome,index,expected){
  if(!['ready','modify','postpone'].includes(outcome)) return;
  const rows=intelligenceData(getState()).forecasts, at=intelEntryIndex(rows,id,index), r=rows[at], now=Date.now();
  if(!r || typeof expected!=='string' || intelligenceResponseChecksum(r)!==expected ||
     !intelligenceDate(r.madeAt) || !intelligenceDate(r.forAt) || r.madeAt>=r.forAt ||
     r.forAt>now || !['ready','modify','postpone'].includes(r.status) || r.outcome) return intelInvalid();
  intelCommit(data=>{data.forecasts[at]=Object.assign({},r,{outcome:outcome,reviewedAt:now});});
}
function openIntelResponses(){
  const data=intelligenceData(getState());
  const label=r=>(intelligenceDate(r.recordedAt)?dateKey(r.recordedAt):'—')+' · '+
    (r.choice==='accept'?t('sci.accepted'):r.choice==='reject'?t('sci.rejected'):t('intel.unspecified'));
  sheet(t('intel.choices'),'<p class="body-sm">'+esc(t('intel.choiceHint'))+'</p>' + intelRecords(data.responses,'responses',label));
}
function deleteIntelEntry(collection,id,index,expected,opener){
  if(!['soreness','nutrition','measurements','experiments','forecasts','responses'].includes(collection)) return;
  const rows=intelligenceData(getState())[collection], at=intelEntryIndex(rows,id,index);
  if(at<0) return;
  if(typeof expected!=='string' || intelligenceResponseChecksum(rows[at])!==expected) return intelInvalid();
  requestActionReview(t('intel.deleteConfirm'),()=>{
    const current=intelligenceData(getState())[collection];
    if(intelEntryIndex(current,id,index)!==at || intelligenceResponseChecksum(current[at])!==expected) return intelInvalid();
    intelCommit(data=>{data[collection].splice(at,1);});
  },opener);
}
