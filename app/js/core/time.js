/* ============================================================================
   ANCESTOR — Time, shifts and sleep
   Everything is local time. Shifts that cross midnight are first-class, not
   an edge case. The calendar date is never assumed to be the biological day.
   ========================================================================== */

const HOUR = 3600000, DAY = 86400000;

/* ---------- local-time helpers (never use toISOString for local wall clock) ---------- */
function pad(n){ return (n<10?'0':'')+n; }

/* ms -> 'YYYY-MM-DDTHH:mm' in LOCAL time (what <input type=datetime-local> wants) */
function toLocalInput(ms){
  const d = new Date(ms);
  return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())+'T'+pad(d.getHours())+':'+pad(d.getMinutes());
}
/* 'YYYY-MM-DDTHH:mm' -> ms interpreted as LOCAL time */
function fromLocalInput(s){
  /* Dated records from imports may contain nested objects. Only the local
     datetime string is a time; never coerce an object or call its methods. */
  if(typeof s !== 'string' || !s) return NaN;
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/.exec(s);
  if(!m) return NaN;
  const y=+m[1], mo=+m[2], day=+m[3], h=+m[4], min=+m[5], sec=+(m[6]||0);
  const ms = +(m[7] || '').padEnd(3,'0') || 0;
  const d = new Date(y, mo-1, day, h, min, sec, ms);
  if(y < 100) d.setFullYear(y);
  /* Reject normalised invalid dates and nonexistent DST clock times. */
  if(d.getFullYear()!==y || d.getMonth()!==mo-1 || d.getDate()!==day ||
     d.getHours()!==h || d.getMinutes()!==min || d.getSeconds()!==sec) return NaN;
  return d.getTime();
}
/* ms -> 'YYYY-MM-DD' local */
function dateKey(ms){
  const d = new Date(ms);
  return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
}
function startOfDay(ms){ const d=new Date(ms); d.setHours(0,0,0,0); return d.getTime(); }
function addDays(ms,n){ const d=new Date(ms); d.setDate(d.getDate()+n); return d.getTime(); }

function hourOf(ms){ return new Date(ms).getHours(); }
function hhmm(ms){ const d=new Date(ms); return pad(d.getHours())+':'+pad(d.getMinutes()); }
/* A wake anchor is stored as fractional hours; keep the selected minutes. */
function wakeTime(hour){
  const h = typeof hour === 'number' && Number.isFinite(hour) && hour >= 0 && hour < 24 ? hour : 7;
  const minutes = Math.min(1439, Math.round(h * 60));
  return pad(Math.floor(minutes / 60)) + ':' + pad(minutes % 60);
}

/* The locale table lives in js/i18n/locale.js. This used to be a second copy
   of it, and the copy never learned about Arabic: every Arabic date fell
   through to en-GB and read "28 Oct" in the middle of an Arabic sentence.
   Latin digits are deliberate — the interface counts in 6–10 and 120 s
   everywhere else, so a lone ٢٨ would be the one number in another alphabet. */
function dateLocale(){
  const tag = (typeof localeTag === 'function') ? localeTag(CURRENT_LANG) : 'en-GB';
  return tag === 'ar' ? 'ar-u-nu-latn' : tag;
}
function dayLabel(ms, form){
  /* Three letters is how a Latin weekday fits a chart axis. Arabic has no
     three-letter weekday — cutting "الأربعاء" leaves a non-word — so it uses
     the single-letter form, which stays unambiguous (ح ن ث ر خ ج س). That is
     only right where the column is fifty pixels wide: a printed sheet has room
     for the whole word, and "ر" alone is a puzzle. */
  if (CURRENT_LANG === 'ar')
    return new Date(ms).toLocaleDateString(dateLocale(),
      {weekday: form === 'narrow' ? 'narrow' : 'short'});
  return new Date(ms).toLocaleDateString(dateLocale(),{weekday:'short'}).replace('.','').slice(0,3);
}
function dateLabel(ms){
  return new Date(ms).toLocaleDateString(dateLocale(),{day:'2-digit',month:'short'});
}

/* ---------- the biological day ----------
   A person who wakes at 16:00 and trains at 22:00 is living the same
   "day" as someone who wakes at 07:00 and trains at 13:00. Anchoring on
   wall-clock midnight would split their day in half.
   anchorHour should be the hour at which the user's day typically begins. */
function bioDayKey(ms, anchorHour){
  return dateKey(bioDayStart(ms, anchorHour));
}
/* Construct each day's anchor separately, including minutes and DST. In a
   skipped clock hour JavaScript moves the anchor forward to the next valid
   local time; that adjustment must not spill into adjacent calendar days. */
function bioDayOffset(ms, offset, anchorHour){
  const value = (anchorHour===undefined||anchorHour===null) ? 4 : +anchorHour;
  const a = Number.isFinite(value) && value >= 0 && value < 24 ? value : 4;
  const minutes = Math.min(1439, Math.round(a*60));
  const start = new Date(ms);
  start.setHours(12,0,0,0);
  start.setDate(start.getDate()+offset);
  start.setHours(Math.floor(minutes/60), minutes%60, 0, 0);
  return start.getTime();
}
function bioDayStart(ms, anchorHour){
  const today = bioDayOffset(ms, 0, anchorHour);
  return today > ms ? bioDayOffset(ms, -1, anchorHour) : today;
}

function hoursBetween(a,b){ return (b-a)/HOUR; }
function daysBetween(a,b){ return (b-a)/DAY; }

/* ---------- shifts ---------- */
/* Dated intervals must be chronological. Earlier app versions also stored
   same-date, earlier end times for overnight intervals; retain those by moving
   the end one LOCAL calendar day, rather than adding a fixed 24 hours. */
function localRange(record){
  if(!record || typeof record !== 'object') return null;
  const a = fromLocalInput(record.start), initialEnd = fromLocalInput(record.end);
  if(!Number.isFinite(a) || !Number.isFinite(initialEnd) || initialEnd === a) return null;
  let b = initialEnd, legacyOvernight = false;
  if(b < a){
    if(String(record.start).slice(0,10) !== String(record.end).slice(0,10)) return null;
    const next = new Date(b), h = next.getHours(), m = next.getMinutes();
    next.setDate(next.getDate()+1);
    if(next.getHours() !== h || next.getMinutes() !== m) return null;
    b = next.getTime(); legacyOvernight = true;
  }
  if(b <= a) return null;
  return {start:a, end:b, hours:(b-a)/HOUR, crosses:legacyOvernight};
}
function shiftRange(s){ return localRange(s); }
function shiftHours(s){ const r = shiftRange(s); return r ? r.hours : 0; }
function isNightShift(s){
  const r = shiftRange(s); if(!r) return false;
  /* Exact overlap, including a shift that only clips a minute of night. */
  if(r.end-r.start >= 25*HOUR) return true;
  const day = new Date(r.start); day.setHours(12,0,0,0);
  for(let k=-1;k<=1;k++){
    const night = new Date(day), morning = new Date(day);
    night.setDate(night.getDate()+k); night.setHours(22,0,0,0);
    morning.setDate(morning.getDate()+k+1); morning.setHours(6,0,0,0);
    if(r.start < morning.getTime() && r.end > night.getTime()) return true;
  }
  return false;
}
function shiftsOverlapping(shifts, fromMs, toMs){
  const out = [];
  (shifts||[]).forEach(s => {
    const r = shiftRange(s); if(!r) return;
    if(r.start < toMs && r.end > fromMs) out.push(Object.assign({range:r}, s));
  });
  return out.sort((a,b)=>a.range.start-b.range.start);
}
/* Did the user work within the last N hours? */
function workedWithin(shifts, hours, now){
  const from = now - hours*HOUR;
  return shiftsOverlapping(shifts, from, now+1);
}
/* Next shift starting within N hours */
function nextShift(shifts, now, hours){
  let best = null;
  (shifts||[]).forEach(s => {
    const r = shiftRange(s); if(!r) return;
    if(r.start >= now && r.start <= now + hours*HOUR){
      if(!best || r.start < best.range.start) best = Object.assign({range:r}, s);
    }
  });
  return best;
}

/* ---------- sleep ---------- */
/* {start:'...', end:'...', quality:1-5}. Also handles crossing midnight. */
function sleepRange(r){ return localRange(r); }
function sleepHours(r){ const s = sleepRange(r); return s ? s.hours : 0; }

/* Sleep statistics over the last `days` calendar days */
function sleepStats(sleep, now, days){
  const from = now - (days||7)*DAY;
  const recs = (sleep||[]).map(r => ({raw:r, rng:sleepRange(r)}))
                          .filter(x => x.rng && x.rng.hours > 0 && x.rng.end > from && x.rng.end <= now)
                          .sort((a,b)=>a.rng.end-b.rng.end);
  if(!recs.length) return {n:0, avg:null, sd:null, last:null, lastRated:null, qualityAvg:null};
  const hs = recs.map(x=>x.rng.hours);
  const avg = hs.reduce((a,b)=>a+b,0)/hs.length;
  let v = 0; hs.forEach(h => v += (h-avg)*(h-avg));
  const sd = Math.sqrt(v/hs.length);
  const rated = recs.filter(x => Number.isInteger(x.raw.quality) && x.raw.quality >= 1 && x.raw.quality <= 5);
  const qualityAvg = rated.length ? rated.reduce((a,x)=>a+x.raw.quality,0)/rated.length : null;
  return {
    n: recs.length,
    avg: avg,
    sd: sd,
    last: recs[recs.length-1],
    lastRated: rated.length ? rated[rated.length-1] : null,
    lastHours: recs[recs.length-1].rng.hours,
    qualityAvg: qualityAvg,
    times: recs.map(x=>x.rng.start)
  };
}

/* A usual amount is optional context, not a fabricated night or a recent
   average. Recent completed logs always win. The timestamp prevents a current
   setting from being projected backwards into historical calculations. */
function sleepInput(state, now){
  const at = Number.isFinite(now) ? now : Date.now();
  const ss = sleepStats((state || {}).sleep, at, 7);
  if(ss.avg !== null) return {source:'logged', hours:ss.avg, stats:ss};
  const p = (state && state.profile) || {};
  if(p.sleepBaselineEnabled === true && typeof p.sleepHours === 'number' &&
     Number.isFinite(p.sleepHours) && p.sleepHours >= 3 && p.sleepHours <= 11 &&
     Number.isFinite(p.sleepBaselineSince) && p.sleepBaselineSince > 0 && p.sleepBaselineSince <= at){
    return {source:'usual', hours:p.sleepHours, stats:ss};
  }
  return {source:'none', hours:null, stats:ss};
}

/* Variability of sleep START times, in hours (circadian strain proxy).
   Deliberately framed as schedule variability, not a biological measurement. */
function sleepStartVariability(sleep, now, days){
  const from = now - (days||7)*DAY;
  const starts = (sleep||[]).map(r=>sleepRange(r)).filter(r=>r && r.hours > 0 && r.end > from && r.end <= now)
                            .map(r => { const d = new Date(r.start); return d.getHours() + d.getMinutes()/60; })
                            .sort((a,b)=>a-b);
  if(starts.length < 2) return null;
  /* Smallest arc containing every start, including the gap over midnight. */
  let largestGap = starts[0] + 24 - starts[starts.length-1];
  for(let i=1;i<starts.length;i++) largestGap = Math.max(largestGap, starts[i]-starts[i-1]);
  return 24-largestGap;
}

/* Most recent wake moment (end of the last sleep block that has finished) */
function lastWake(sleep, now){
  let best = null;
  (sleep||[]).forEach(r => {
    const s = sleepRange(r); if(!s) return;
    if(s.end <= now && (!best || s.end > best)) best = s.end;
  });
  return best;
}

/* Typical start from completed logs in the last seven days, used as a rough
   scheduling window. Old/future records and usual hours are not clock times.
   Returns {startHour, endHour} or null. */
function typicalSleepWindow(sleep, profile, now){
  const at = Number.isFinite(now) ? now : Date.now();
  const recs = (sleep||[]).map(r=>sleepRange(r)).filter(r => r && r.end > at-7*DAY && r.end <= at)
                          .sort((a,b) => a.end-b.end).slice(-10);
  if(!recs.length){
    if(profile && profile.usualWake != null) return null;
    return null;
  }
  // Circular mean of local wall-clock start times, not UTC epoch hours.
  let x=0, y=0;
  recs.forEach(r => { const d = new Date(r.start), h = d.getHours() + d.getMinutes()/60;
    const a = h * (2*Math.PI/24); x+=Math.cos(a); y+=Math.sin(a); });
  if(Math.hypot(x,y) < 1e-8) return null; // exactly opposing starts have no mean direction
  let ang = Math.atan2(y/nrecsSafe(recs), x/nrecsSafe(recs));
  if(ang < 0) ang += 2*Math.PI;
  const startHour = ang * 24/(2*Math.PI);
  const avgDur = recs.reduce((a,r)=>a+r.hours,0)/recs.length;
  return { startHour: startHour, hours: avgDur, endHour: (startHour+avgDur)%24 };
}
function nrecsSafe(r){ return Math.max(1, r.length); }

/* Would a session of `mins` minutes starting now run into the predicted
   sleep window (within `bufferHours` before sleep start)? */
function intrudesOnSleep(window, now, mins, bufferHours){
  if(!window) return false;
  const buf = (bufferHours===undefined?1.5:bufferHours);
  const end = now + mins*60000;
  const dur = (window.hours || 8)*HOUR;
  // Check the occurrence before, during and after `now`: you can be
  // approaching the window, already inside it, or racing the next one.
  for(let k=-1;k<=1;k++){
    const day = new Date(now);
    day.setHours(0,0,0,0); day.setDate(day.getDate()+k);
    const minutes = Math.round(window.startHour * 60);
    day.setHours(Math.floor(minutes/60), minutes%60, 0, 0);
    const t = day.getTime(), tEnd = t + dur;
    if(end > (t - buf*HOUR) && now < tEnd) return true;
  }
  return false;
}

/* ---------- misc ---------- */
function clamp(v,a,b){ return Math.max(a, Math.min(b, v)); }
function round(v,d){ const p = Math.pow(10, d===undefined?0:d); return Math.round(v*p)/p; }
