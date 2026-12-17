# Training intelligence — implementation status

This is a **partial implementation**, not a claim that the 27 requested
capabilities are complete, clinically appropriate or predictively validated.
The application is an offline rule-based training record, not a trained model
or medical device. Strength, training volume and tape measurements do not
establish hypertrophy; recovery and stimulus are estimates, not measurements.

## Subjective completion estimates — v65

Completion is shown first; remaining is its complement. These are subjective
engineering and validation estimates, **not measured model accuracy or a
delivery schedule**. Changes are against the v64 checkpoint. The small changes
reflect protection of recorded workout data, not newly validated intelligence.
All 27 capabilities remain partial.

| # | Capability | Complete | Remaining | Change |
|---|---|---:|---:|---:|
| 1 | Muscle-specific recovery | 40% | 60% | — |
| 2 | Progressive overload and records | 63% | 37% | +1 pp |
| 3 | Muscle development analytics | 63% | 37% | +1 pp |
| 4 | Stimulus, fatigue and overlap | 30% | 70% | — |
| 5 | Personal training DNA | 25% | 75% | — |
| 6 | Sleep and shifts | 50% | 50% | — |
| 7 | Evaluated deload | 30% | 70% | — |
| 8 | Substitutions | 40% | 60% | — |
| 9 | Nutrition and hydration | 41% | 59% | — |
| 10 | Hypothesis and experiment lab | 55% | 45% | — |
| 11 | Exercise library | 80% | 20% | — |
| 12 | Fatigue | 40% | 60% | — |
| 13 | Recovery forecasts | 51% | 49% | — |
| 14 | Frequency discovery | 31% | 69% | — |
| 15 | Exercise effectiveness | 31% | 69% | — |
| 16 | Session interference | 30% | 70% | — |
| 17 | Asymmetries | 40% | 60% | — |
| 18 | Plateau warning | 61% | 39% | — |
| 19 | Volume investigation | 48% | 52% | +1 pp |
| 20 | Performance decay | 62% | 38% | +1 pp |
| 21 | Priority sequencing | 40% | 60% | — |
| 22 | Recovery-response profiling | 41% | 59% | — |
| 23 | Adherence and schedule | 45% | 55% | — |
| 24 | Diminishing returns | 30% | 70% | — |
| 25 | Priority reallocation | 41% | 59% | — |
| 26 | Time-aware adaptation | 46% | 54% | — |
| 27 | Periodic reports | 73% | 27% | +1 pp |

## Recent data-safety work

V63 quarantines conflicting historical session/bodyweight unit markers rather
than silently relabelling them. Explicit reviews can resolve ambiguity; missing
legacy markers remain disclosed assumptions, and immutable decision snapshots
are not rewritten. Import, erase, historical-session deletion, intelligence
actions and applicable start warnings use in-page reviews with freshness checks.

V64 also reviews removal of a set containing entered, committed or optional
work in-page. If a different tab changes the draft while that review is open,
the tested action is refused rather than overwriting the newer draft. Removing
an untouched set stays immediate. A refused draft write is visibly pending and
can be retried; its previous saved draft remains on disk.

V65 reviews finishing with omitted work and discarding a workout in-page. It
also checks draft freshness before ordinary finishes. A detected draft conflict
blocks finishing; when no higher-priority main-log warning is present, it offers
a separate download of this tab's in-memory draft. This JSON is **not** a normal
importable backup. A simultaneous main-log conflict still prioritizes log export
and needs a separate draft-copy action. Real native-dialog reproductions
lost newer work during v64 finish and the previously unchanged discard path;
the tested v65 flows keep it. A draft whose start time matches an already saved workout is now kept
for comparison instead of being silently deleted; it cannot be saved twice and
can be downloaded or explicitly discarded. These protections cannot recover
already-deleted data. LocalStorage has no atomic compare-and-swap, so they do
not guarantee absence of races. Manual exercise-addition confirmation still
needs separate review. See `LAUNCH_REVIEW.md` for exact tests and outstanding
human/device validation.

The shared `trainingModel` derives observations from recognised, completed
records and excludes future activity from its as-of view. The existing readiness
calculation remains separate from local soreness. A planned workout receives an
assessment and an explanation; starting it records a prospective snapshot.
Subsequent saved work can be reviewed beside that snapshot. A read-only workout
timeline adds a cautiously matched later loaded result, the later saved suggestion
and a nearby explicit fatigue report when available; it does not make those
observations evidence of prediction accuracy or cause. The optional 24/48 h
forecasts must be explicitly saved; later feedback, a possible matched workout
with its logged sets and a later fatigue report can be viewed with the original
forecast. A read-only review groups selected forecasts by their original status
and keeps feedback, workout-start decisions and fatigue separate. Selected
feedback can make later forecasts more cautious, but this heuristic is **not
calibrated accuracy** and has not been prospectively validated.

## Requested capabilities

“Partial” means useful code exists, but the complete requested behaviour,
validation, interactions or evaluation are missing. “Not implemented” means
there is no dedicated end-to-end capability, even if related data can be logged.
In v65, all 27 areas have at least some related functionality, but **all remain
partial** against the requested end-to-end behaviour and validation. The response
log is a narrow, observational start on #5, not a complete personal training DNA
or validated recommendation engine. The optional lighter-week review is not a
whole-program intervention or a validated deload recommendation. The retrospective
volume shape is a selected-subset mathematical comparison, not an implemented
biological diminishing-returns detector. Side observations are descriptive, not
a diagnosis or a complete workload comparison. None is represented as complete
or independently validated.

| # | Capability | Status in this build |
|---|---|---|
| 1 | Muscle-specific adaptive recovery | Partial: per-muscle exposure, a bounded heuristic and recent local soreness, separate from systemic decision signals. Individual calibration and validation remain open. |
| 2 | Progressive overload, PRs and plateaus | Partial: exercise-specific rules, comparable results, incomplete-set safeguards, record and plateau flags. A read-only timeline can display a subsequent stored suggestion beside eligible recorded sets. It does not prove why that suggestion changed; no comprehensive personalised response model exists. |
| 3 | Muscle development analytics | Partial: muscle work, performance and optional tape measurements are shown separately. No direct hypertrophy measurement or causal growth model. |
| 4 | Stimulus, fatigue and overlap | Partial: exercise-map roles and weighted set exposures; overlap is descriptive, not a measured stimulus-to-fatigue model. |
| 5 | Personal training DNA | Partial: an opt-in response log displays same-repetition load changes alongside captured sleep, explicitly selected fatigue, recent primary work and prior-day protein when their sources remain comparable. It can also show a derived primary-work interval and a separate soreness report from current source logs. It is descriptive, has arbitrary minimum display counts and does not validate or personalize recommendations. |
| 6 | Sleep, circadian and shift work | Partial: self-reported dated sleep, local-clock variability, shifts and explicit usual-sleep fallback inform existing heuristics. No full individual circadian-response discovery. |
| 7 | Evidence-triggered, evaluated deload | Partial: a voluntary seven-day review for one externally loaded exercise can be offered after three declining, same-rep best sets plus explicit fatigue. It compares recorded work and later observations without changing the plan. The thresholds are not validated; it is not a whole-program deload or causal evaluation. |
| 8 | Context-aware substitutions | Partial: equipment, preferences and movement filters; entered work stays with its original exercise. Personal effectiveness comparisons are not complete. |
| 9 | Nutrition and hydration | Partial: optional self-reported daily totals and recent pairs; no food diary, individual nutrition targets, or validated nutrition–performance model. |
| 10 | Hypothesis and experiment lab | Partial: user-defined before/after periods and a new optional forward-looking volume question compare selected records with an explicitly saved expectation. Both remain observational; edited or imported records cannot establish prospective entry. No causal inference or controlled trial. |
| 11 | Exercise execution library | Partial: 88 translated schematic guides and optional motion where appropriate; no verified real execution or video library. |
| 12 | Local, systemic and sleep-related fatigue | Partial: local soreness, general fatigue reports and sleep context are separate inputs; no measured fatigue or complete attribution model. |
| 13 | Future recovery forecasts | Partial: opt-in 24/48 h forecasts, uncertainty, safety carry-forward and a read-only review of selected feedback, possible workouts and later fatigue. Selection and caution thresholds are heuristic; edited or imported records can be retrospective. No measured calibration or verified accuracy. |
| 14 | Individual frequency discovery | Partial: a read-only exploration pairs weeks with different primary-muscle training-day counts and similar completed-set totals, then shows the same exercise’s first following-week performance. It is observational, not a causal or optimal-frequency detector, and excludes ambiguous/missing results. |
| 15 | Individual exercise effectiveness | Partial: exercise-specific comparable performance, experiments and a cautious first-later-workout timeline; no demonstrated hypertrophy effectiveness ranking or causal comparison. |
| 16 | Session interference | Partial: the planner shows earlier planned work mapped to a later exercise's primary muscle; an optional order report can support descriptive later comparisons. The optional priority trade excludes donors mapped to any focus muscle. Maps can miss involvement: none of this is measured fatigue, proven interference or a validated interference model. |
| 17 | Workload/performance asymmetries | Partial: a read-only 90-local-day view compares explicitly entered left/right repetitions or seconds within the same completed unilateral set and exercise. Older and prefilled pairs are separate and unverified. Side-specific loads, total workload and clinical asymmetry are not measured; no plan changes or diagnosis are made. |
| 18 | Plateau warning | Partial: small comparable samples can flag a possible plateau, with limitations. |
| 19 | Individual volume investigation | Partial: a retrospective view groups exact primary-set totals at the same recorded training-day count; an optional saved question compares two user-chosen totals over later eligible weeks. Source checks, same-rep first-set-slot comparisons and fatigue context are descriptive, not a personal optimum or cause. |
| 20 | Repeated performance decay | Partial: three comparable declining observations can be flagged and can influence exercise progression. |
| 21 | Priority-based sequencing | Partial: priorities affect generated plans; a planned-order review shows priority and mapped overlaps and the user can reorder exercises. An optional self-report records whether the saved workout followed that sequence. Full dynamic, outcome-adaptive sequencing is not implemented. |
| 22 | Recovery-response profiling | Partial: the opt-in response log can compare recorded elapsed intervals and separate soreness reports with later same-repetition performance. These observations do not change the existing bounded adaptation heuristic and do not constitute an independently validated recovery profile. |
| 23 | Adherence and realistic schedule | Partial: a voluntary seven-day reflection combines explicitly stated availability and intention with recorded shift overlaps, recent identifiable training days and later recorded days. An active unambiguous intention is visible in the planned-session context without changing safety or the program. Missing logs are not missed workouts or adherence; there is no learned personal schedule, assigned dates or validated adherence prediction. |
| 24 | Diminishing returns | Partial exploratory views: a selected retrospective subset's estimated-strength changes can show a mathematically flatter segment; an optional prospective question compares two selected totals and a user expectation, not marginal returns. Neither is a biological diminishing-returns detector, dose-response curve or evidence of growth or causation. Population research remains a separate unreviewed candidate; no set-level growth is inferred. |
| 25 | Muscle-priority reallocation | Partial: explicit priorities affect plan construction; an eligible person can preview and choose a one-workout transfer of one planned set from a non-focus-mapped donor to a focus exercise. It preserves the saved plan, records source context and compares chosen with actual sets and eligible loads. It is not automatic, an optimal dose or a measured individual growth response. |
| 26 | Time-aware adaptation | Partial: a voluntary one-workout preview can reduce working sets against an entered budget, preserve the saved plan and compare recorded elapsed/timer outcomes. It shows comparable past timings and cautions but does not calibrate the duration estimate from them; there is no validated or comprehensive short-session optimizer. |
| 27 | Monthly/quarterly progress reports | Partial: trailing 30/90-day and current calendar-month/quarter views combine logged work, comparable loaded strength, other performance, tape measurements, optional bodyweight, sleep, fatigue and nutrition. A partial current period is not equal in length to the preceding completed period. Historical units can prevent comparisons; no comprehensive growth analysis or report export exists. |

## Data, evidence and safety limits

- Train → What informs this session → Focus trade is optional and only applies
  to the selected workout. The person chooses one externally loaded exercise
  whose primary map matches a stated focus and a different donor with at least
  two sets and **no mapped focus muscle**, even as a secondary muscle. The
  preview moves exactly one planned working set; total sets, exercise order,
  repetitions, RIR, rest and the saved programme do not change. The map can miss
  real muscle involvement; equal set count does not imply equal effort, stimulus
  or duration. No personal optimum, hypertrophy or safety clearance is inferred.
  The recipient cap is two sets for beginner/unknown experience and five for
  intermediate/advanced; these are conservative product guardrails, not doses.
- The offer requires one unambiguous valid plan, no active or unclear lighter-week
  review or filtered exercises in that plan, and an existing `train` decision
  with severity zero and no warning. Recent or undated concerning illness, pain,
  soreness or fatigue cannot be dismissed by a newer partial check-in. A unique
  valid sleep report ending in the previous 24 hours and a unique explicit fatigue
  report in the previous 36 hours are required. Both chosen movements need at
  least two distinct, chronologically identifiable completed workouts in the
  preceding **28 × 24 hours**, counted by workout completion, and a compatible
  latest baseline unit. Missing starts, legacy starts equal to completion,
  overlapping, duplicate or ambiguous sources and known workouts for a chosen
  movement spanning the as-of instant can withhold the option. Earlier different-unit workouts can
  contribute unitless set counts; their loads are not compared. Imported or
  backdated records cannot establish when they were actually entered.
- Previewing writes nothing; selections, state, local day, plan, safety and
  protected-draft/storage state are rechecked before and after confirmation.
  Another active draft or storage warning blocks starting; browser storage is
  not an atomic compare-and-swap. A started draft and the saved workout carry
  original/chosen counts, relevant historical summaries and sleep/fatigue
  context. Saved workouts are included in unencrypted normal exports, but active
  drafts are not. The shorter-session and focus-trade options cannot be combined.
  For progression the donor retains its original planned-set floor and the
  recipient retains its increased floor; missing or damaged provenance holds
  progression. These floors may make a suggested load more conservative.
  Removing both the marker and all adaptation provenance is indistinguishable
  from an ordinary imported workout. Review separates original, chosen and
  actual sets and rechecks sources and units before a matching-repetition load
  comparison. A later matching workout and fatigue report may appear separately
  in the existing review; these observations do not establish cause, training
  effect or prediction accuracy. Editing source records can change the review.
- Progress → Training intelligence → Explore volume → Volume question offers
  an optional observation, not a training target. A planned or previously
  logged externally loaded exercise determines its primary muscle; the person
  chooses one number of recorded training days, lower and higher primary-set
  totals and a directional or unsure expectation. It can be saved before the
  chosen movement has history. No dates, workouts, volume targets or safety
  decisions are changed. At most 12 can be created locally; a larger safe import
  remains accessible by pages. A matching active question may appear in planned
  session context, without changing the recommendation.
- The next local Monday starts up to 26 exposure weeks, followed by a complete
  week for the last follow-up. Calendar boundaries are derived from the saved
  creation time and device time zone; a different current zone or load unit
  withholds the review instead of relabelling it. Browser time-zone rules can
  change. A baseline must start no earlier than the saved question; uniquely
  identified, chronologically consistent and non-overlapping sources are required.
  Unknown or malformed relevant work, invalid units and duplicate sources can
  withhold comparisons. Future-dated sources are excluded as of the review or
  its cutoff, whichever comes first; retrospective volume-shape source checks
  also respect their as-of time. These safeguards cannot prove that imported,
  edited or backdated entries were actually made prospectively.
- Completed working sets mapped primarily to the chosen muscle are counted by
  calendar week and distinct recorded training day. For each eligible week, the
  first **saved working-set slot** in the exercise's baseline and follow-up is
  compared only at matching whole-number repetitions and the same recorded load
  unit. Slot order is not a timestamp and may differ from actual execution. The
  earliest-finishing, non-overlapping pairs are chosen by dates and repetition
  compatibility, not by load changes. Once three pairs are eligible, the
  displayed median is the higher-total load-percentage change minus the lower,
  in percentage points, with its range; the user expectation is compared only
  descriptively. Three pairs are an arbitrary display threshold, not independent
  trials or validation. Different questions may reuse observations.
- A separately displayed explicit fatigue report, when unambiguous, lies after
  the exposure and within 36 hours before the follow-up; it is not attributed to
  the chosen set count. Workouts, effort, exercise mix, rest, sleep, nutrition,
  pain, unlogged activity and other factors are uncontrolled. These observations
  do not measure muscle growth, establish diminishing returns, prove causation,
  identify a personal optimum or validate a prediction. Existing safety advice
  remains in force. Editing/deleting source logs can alter the result. Saving and
  deleting questions use draft, stale-state and cross-tab guards; storage checks
  are not atomic. The question and expectation are stored locally and in normal
  exports, which are not encrypted. Deleting the question retains workout/fatigue
  logs and earlier exports.
- Today → This week → Schedule reflection (also in Progress → Training
  intelligence) describes the current partial training day plus six previous
  wake-anchored days and, behind a disclosure, four preceding completed
  seven-day periods. A day requires at least one recognised completed entry,
  including a warm-up, in a uniquely identified, non-overlapping workout; it is
  grouped by workout finish time. Two workouts in one day count once. Empty,
  invalid, duplicate, overlapping or unplaceable sources cannot establish a
  day, and ambiguity is disclosed. Old sessions whose start was migrated to
  their completion can still describe history. Missing records are unknown,
  not missed workouts. Home and the weekly milestone use the same current-plus-
  six-day count and current profile setting; a default or changed setting is not
  evidence of past commitment or available time.
- The optional reflection asks the person to explicitly choose 0–7 available
  days and 0–7 intended training days, with intention no greater than availability.
  It shows overlap with logged shifts, but a shift can cover two training-day
  windows and no logged shift does not mean a free day. Sleep, family obligations
  and other unlogged constraints are not inferred. Shift records are interpreted
  in the device's current zone; malformed times and repeated fall-back clock
  times without an offset are withheld and disclosed. The seven-day window starts
  at the next wake-time boundary, not necessarily Monday. The usual wake setting
  or disclosed app fallback is a grouping convention, not measured sleep. Clock
  gaps move a boundary forward and repeated times use the first occurrence.
- Saving is explicit and stores the selected counts, creation time, device zone,
  wake anchor and eight fixed boundary instants locally and in normal exports.
  Later zone or profile changes do not move a saved window. The view compares
  those counts with identifiable workouts completed within the window, counting
  only workouts with a known start strictly before completion and no earlier than
  intention creation. A missing start or a legacy start equal to completion is
  withheld for this prospective comparison; those records are not proof of
  prospective entry. Overlapping or invalid saved windows are withheld and block
  new ones until resolved, and there is a 52-intention limit. Up to one active,
  unambiguous intention can appear as descriptive planned-session context; it
  does not change the recommendation, program or safety decision. Logs can be
  incomplete, edited, imported or backdated, so this is not measured attendance,
  adherence, causation, a recommendation or evidence of benefit. No dates are
  assigned and no personal schedule is learned.
- Previewing writes nothing. Saving and deletion recheck in-memory state,
  localStorage and draft protection; stale changes or protected workouts block a
  write, and deletion requires confirmation and a matching record checksum.
  Browser storage is not an atomic compare-and-swap. Local storage and exported
  files are not encrypted; deleting locally does not delete older exports.
- Train → What informs this session → Plan for less time accepts a whole-number
  budget from 5 to 240 minutes. The preview uses the existing `estimatedMinutes`
  arithmetic, **not a validated personal duration prediction**. It reduces later
  movements outside the current profile's primary-muscle priorities first, evenly
  over passes, then prioritised movements if needed, while preserving at least
  one working set per movement, exercise order, rep ranges, RIR, rest and the
  saved programme. It does not recommend rushing or claim equal training effects.
  If the original estimate already fits, or even one set per movement exceeds the
  budget, it does not fabricate a shorter option. Current rest/stop safety advice
  takes priority, and exercise-conflict confirmation remains in force.
- Only distinct, valid exercise slots and one unambiguous plan ID qualify. A
  preview is in memory and writes nothing. Starting rechecks the budget, full
  in-memory state, selected plan, local day, safety and localStorage/draft bytes,
  including after confirmation. An active/protected draft or unresolved storage
  warning blocks the action. The ordinary draft writer checks again at its write;
  browser storage is not an atomic compare-and-swap. A refused draft write keeps
  the new workout in memory with the existing warning rather than pretending it
  was saved or overwriting another draft. The original set count remains the floor
  for progression suggestions in the start snapshot, initial set fields, exercise
  details and added sets, so reducing the count alone cannot earn an increase.
  If that floor is damaged or unknown, progression holds rather than inventing it.
- The 90-local-day timing history is descriptive and shown separately for the
  original plan and the chosen option. A comparable row requires the same plan
  ID, ordered exercise slots, saved rep/RIR/set targets, logged working-set
  counts, valid start snapshot and timer, unique identity, non-overlapping
  chronology and no future completion. Ambiguous, changed and partial records
  are withheld. A median and range appear only with at least three matches; this
  is an arbitrary display threshold, not statistical validation. A matching
  median above the entered budget produces a warning, but past durations are not
  used to calibrate the arithmetic estimate or guarantee a result. Rest,
  warm-ups, effort, technique, other activity and unlogged work are unknown.
- Explicitly starting the option records the budget, original and option
  estimates and original set counts in the existing start snapshot, which is
  saved with the workout and included in normal exports; previews do not persist.
  The existing read-only workout review compares the recorded budget and
  estimates with start-to-finish elapsed time, the workout timer and whether
  logged working-set counts match the choice. Elapsed includes pauses and
  interruptions; the timer excludes only explicitly paused time and can still
  include interruptions. Entries may be edited or imported, cannot authenticate
  prospective entry and do not prove unlogged work, accuracy, causation or
  equivalent hypertrophy. Normal exports exclude an unfinished active draft.

- The Recovery forecasts view includes a read-only summary of explicitly saved
  forecasts. Selection uses metadata before outcomes: among usable records it
  takes the earliest target, then earliest creation for that target, and requires
  at least 24 elapsed hours between selected target times across all plans. Exact
  target/creation ties, duplicate or missing IDs, invalid records and nearby
  repeats are withheld. Records need a recognised planned exercise sequence,
  a non-unknown status, recorded relevant history and logged sleep at creation;
  these saved fields and timestamps are not proof of when data was entered.
  Pending targets are not assessed early, and an absent assessment stays unknown.
- For each reached forecast, the summary separately counts the person's later
  assessment, any possible matched workout's saved start decision and any later
  explicitly reported fatigue. A possible workout requires a unique completed
  session, a versioned start snapshot for the same plan and planned exercise
  sequence, and a start within 12 hours either side of the target and after the
  forecast was made. The individual card can show its recorded sets and saved
  targets, not proof that the planned sequence was performed. Fatigue is the
  first unambiguous explicit report within 36 hours after the target, not
  attributed to the workout. Each source is counted once in the summary;
  missing or ambiguous sources are not failures. Current records are re-read,
  so edits and deletion can change the display. The review copies no data.
- The same selected cohort feeds the existing caution heuristic: at least five
  reached, usable forecasts originally marked ready and at least three later
  assessments of modify or postpone can make a later ready estimate more
  cautious. The counts and thresholds are arbitrary, not a statistical test,
  ground truth, causal analysis, measurement of biological recovery or proof of
  predictive accuracy. Another app decision is not independent validation.
  Checksums for review/delete controls detect some stale edits but are not
  security or provenance guarantees; saved, imported or edited records and
  feedback may be retrospective. Individual safety decisions always take
  priority over the heuristic.
- Progress → Session log → Review workout opens a read-only timeline for an
  eligible planned workout. It shows the saved starting status, broad reason
  categories (not their original direction or details), frozen per-exercise
  target and planned set count, and logged working sets. A different recorded
  exercise stays separate; it is not automatically called a substitution.
  Repeated slots, incomplete work, duplicate session IDs, invalid chronology,
  incompatible unit labels and other ambiguous matches are withheld. A control
  checks its source again before opening; the view copies and saves no new data.
  For digit-string session completion and start timestamps, it resolves a
  unique unchanged original rather than modifying it or guessing between
  duplicates; invalid, stale or ambiguous sources remain withheld.
- For a recognised externally loaded planned exercise with a usable starting
  result, the timeline checks the first relevant later completed workout within
  28 elapsed days. The starting set is selected by estimated one-rep maximum;
  the later set is the heaviest with the same recorded reps. Missing, overlapping,
  tied, undated, incomplete, unit-incompatible or rep-incompatible sources do
  not get replaced with a more favourable later result. Other exercise modes
  have no follow-up comparison. When the later workout has a compatible frozen
  start snapshot, its saved suggestion can be displayed; it can reflect other
  intervening information and is not proven to result from the earlier workout.
  The first usable explicitly chosen fatigue report within 48 hours is shown
  separately, not attributed to training. Timestamps include local UTC offsets
  and seconds. Self-reports, edits and imports may be retrospective, matching
  units cannot verify earlier conversions, and logged work is not the whole
  person's training. No observation validates prediction accuracy, demonstrates
  cause or hypertrophy, measures recovery or overrides safety advice.
- A planned session's intelligence disclosure shows the existing safety decision,
  relevant muscle history, sleep source, explicitly reported fatigue, available
  nutrition days, time estimate, priorities and mapped earlier planned work.
  Nutrition and sequence are context, not new readiness scores. An eligible
  workout start freezes the plan and its order in the decision snapshot; a saved
  plan array alone does not establish the order actually performed. A person can
  optionally report that the planned order was followed, differed or is unknown.
  The response profile uses an earlier mapped-set count only for a matching,
  unchanged source and a 'followed' report. Set times and unlogged work remain
  unknown; a self-report, copied checksum or import is not proof of execution.
  A changed source invalidates the report, and it can be changed or deleted.
  Copies may remain in previously downloaded exports; the feature never changes
  a plan or overrides safety warnings.
- A planned session can expose a **lighter-week review** for one eligible,
  externally loaded exercise. Progress → Training intelligence also opens the
  view. The signal requires the three most recent eligible exercise sessions on
  distinct local dates, each session's best working set (by the existing
  estimated-one-repetition-max rule) at the same reps, strictly declining loads
  and at least a 5% total decline. The oldest must be within 28 elapsed days and
  the latest within 14; a moderate or high fatigue level must have been explicitly
  selected within 36 hours. These are **unvalidated app thresholds**, not a
  population consensus, diagnosis, measured fatigue or proof a deload is needed.
  Missing/ambiguous dates, IDs, sets, rep counts or units withhold the signal;
  undated relevant workouts or explicit fatigue and overlapping source workouts
  also prevent ordering it safely. Only planned exercises can trigger it; pain,
  illness and the existing rest/stop
  decision take priority. Starting is explicit, blocked by protected drafts or
  unresolved storage, and does not change targets or start a workout.
- A review fixes a 168-hour window and copies the three best-set details, their
  source references, the chosen fatigue level and the preceding seven-day
  exercise-work count plus a non-security checksum. Once the window ends, it
  displays completed working-set and session counts for that exercise before
  and during it. It checks only the first relevant completed exercise session in
  the next 28 elapsed days; if that session started before the window ended, has
  no comparable same-rep loaded set, or has ambiguous chronology/units, it is
  withheld rather than replaced by a more favourable later workout. The first
  explicit fatigue report in the seven days after the window is shown separately.
  Missing or ambiguous reports stay unavailable; a malformed first report is
  not skipped for a later one. These are observations, not proof of reduced
  training, adherence, recovery, benefit, hypertrophy or causation; no prediction
  or clinical effectiveness is validated.
- Trigger sources are rechecked against the frozen best-set details and fatigue;
  corrections, deletion, duplicate IDs or unit mismatch can withhold performance
  comparison. Editing relevant prior work also invalidates its frozen count;
  the compact checksum is not a cryptographic signature or proof against crafted
  imports. Counts use workout completion times because individual set times are
  not recorded. Local dates can change with time zones or daylight-saving
  transitions, a unit label cannot prove old conversions, and backdated/imported
  records cannot prove entry time. Effort, exercise order and technique can differ.
  Reviewing copies neither erases nor changes source logs. Deleting a review
  removes its current copies, not exported files, old downloads or backups. It
  is included in ordinary exports and is not encrypted by the app. Refused
  writes roll back the review edit and use the existing warning/retry path.
- Progress → Training intelligence → Personal response log is **off by
  default**, including after upgrading. With explicit opt-in, a new planned
  workout copies context at its start only if at least one eligible externally
  loaded exercise has a comparable baseline. It does not backfill old workouts.
  Copies include the latest qualifying sleep block, an explicitly selected recent
  fatigue report, the prior local calendar day's logged protein, and prior
  seven-day primary-muscle work when available. Original logs remain separate;
  missing or later-corrected sources are not reconstructed. The previous fatigue
  form defaulted to zero, so older unmarked zeros are not treated as explicit
  reports in intelligence views; new selections carry `fatigueChosen` provenance.
- Each pair compares the best working set by estimated one-repetition maximum
  in the latest eligible same-exercise session within 90 days with the heaviest
  completed later set at exactly the same reps. Matching units, unique source
  IDs, valid chronology and the captured exercise sequence are required; changed,
  incomplete, split-side and ambiguous rows are withheld. Imported malformed
  skip/warm-up flags cannot silently bypass a more recent baseline. Set times,
  historical unit conversions, effort, equipment, technique and order may be
  unknown. A matching unit label cannot prove the provenance of an old load.
- The recovery disclosure derives elapsed hours from the completion of the last
  recorded primary-muscle workout within seven days to the later workout's start.
  It first rechecks the existing captured seven-day work count and checksum, and
  requires unique sources and usable chronology; changes, overlaps or unknown
  possible work withhold the interval. It excludes secondary and unlogged work;
  workout completion is not a set time, and the interval is neither a rest
  period nor a measurement of recovery. The checksum is not proof that all work
  was recorded or that imported data is authentic.
- Separately, the first eligible same-muscle soreness report within 48 hours
  after the previous **same-exercise** workout and strictly before the later
  start is looked up in the current log. It is not necessarily after the last
  primary-muscle workout used for the interval. An explicit zero differs from a
  missing report. Edited or deleted source entries change or remove the
  observation; entry time is unknown, so the report may be retrospective and
  cannot be attributed to the workout. Neither derived field is newly copied to
  a snapshot, and eligible older opt-in captures can use the current sources.
- The log shows individual pairs and missing values. For each context it selects
  pairs oldest first without reusing a baseline/outcome session or that context's
  source entry, then splits at the most balanced observed context value without
  consulting outcomes. Interval grouping also avoids reusing its source workout.
  Equal values stay together; lower cutoffs win ties. Medians are shown only with
  at least five pairs on each side, an arbitrary display threshold, **not**
  statistical validation. The seven-day work windows can still overlap, and
  context groups are observational, not controlled experiments or independent
  proof of causation. They do not measure muscle growth, repair or readiness and
  do not change recommendations or override safety advice. The planned session
  can link to the relevant existing response log without changing its decision.
- Sleep/feeling entries may have been entered retrospectively or corrected, and
  imported snapshots cannot prove when information was actually available.
  Response-pair dates show seconds and UTC offsets, but local time-zone changes
  and older records can still leave context ambiguous. A sleep block can be a
  nap and logged daily protein can be incomplete. Unlogged training is unknown,
  not proof of zero work.
- Stopping capture leaves earlier copies in place; a separate confirmed action
  clears copies and disables future capture without deleting source logs or
  other recommendation fields. It is blocked while an active/protected draft or
  unresolved storage conflict could retain copies. Copies are included in normal
  exports and can survive in backups and previously downloaded files; clearing
  the current log cannot erase those. Local storage and exports are not encrypted
  by the app. A failed save rolls back these changes and the existing storage
  warning/retry remains in effect.
- Progress → Training intelligence → Side-to-side observations is read-only.
  It uses the shared model and the last 90 local-calendar days including today,
  grouping by recognised unilateral exercise and comparing only the two values
  of the same completed working set. It reports left-higher, right-higher and
  equal counts and exposes the dated pairs, separately for reps and seconds.
  Skipped, warm-up, incomplete, explicitly uncommitted, future and unrecognised
  work is not counted. Missing side fields are not equality; partial, invalid,
  contradictory, edited-summary, duplicate-time or impossible-chronology
  pairs are withheld. This is descriptive and does not alter a plan.
- New live split entries are tagged `split-entered-v52` only after both side
  fields have received input while split mode is active. Copied or untouched
  prefills are retained as `split-prefilled-v52` and shown separately, not
  counted as independently entered or equal. Toggling split mode or copying a
  prior set clears input provenance; merely toggling the control does not mark
  suggested work as performed. Turning split mode off no longer saves hidden
  side fields in a new set. The history editor preserves old raw side fields but
  marks them `edited-summary` if its combined reps/time is changed; reverting
  that edit does not invent restored provenance. Older or imported side pairs
  without the new marker are shown separately as unverified: older versions
  prefilled fields and could save them after split mode was switched off.
  Neither input events nor the marker prove independent measurement. Side load,
  effort, range, technique and protocol are not individually controlled; reps
  or time are not total workload, strength, injury or a clinical diagnosis.
  Pain or new/unexplained weakness calls for qualified advice, not inference
  from counts. Exact set times and legacy split-state provenance are unknown.
  The current unilateral list covers Bulgarian split squat, lunge, step-up,
  seated leg extension, side plank and heel slide only. The history editor
  cannot separately correct or re-confirm left/right values, so it cannot
  promote legacy pairs into the entered-count group.
- Progress → Training intelligence → Explore volume is read-only and uses the
  same eligible exposure/follow-up weeks as Explore frequency. It additionally
  requires a comparable last selected-exercise session in the preceding local
  week, with matching recorded units. The comparison holds the primary-muscle
  training-day count constant and groups by exact recorded primary-set totals.
  Each row shows both raw sets and the percentage change between their estimated
  one-repetition maxima (`load × (1 + reps / 30)`). The initially selected day
  count has the most eligible weeks, with ties resolved toward fewer days;
  choosing groups never uses performance values. Medians are withheld unless
  two different set totals each have at least three eligible observations;
  this is an arbitrary display threshold, not a statistical test. Individual
  weeks are still available. No value changes the training plan.
- The optional shape disclosure selects the lowest, lower-middle and highest
  eligible exact-set groups without using outcome values, then chooses three
  chronologically non-overlapping baseline-to-follow-up windows in each. If
  these nine qualifying windows cannot be selected, the shape is withheld.
  It calls the selected medians' second segment flatter only when both slopes
  are nonnegative and the first is positive and steeper. This is a description of
  a chosen subset's mathematical shape, not a test or a biological conclusion.
  The three observations per group are an arbitrary display threshold. It does
  not change recommendations or take priority over safety.
- These volume observations are not an individual dose-response curve and do
  not establish diminishing returns, an optimum, hypertrophy or causation.
  Weeks can share sessions and therefore need not be independent. Training
  effort, exercise mix, technique, repetitions, progression, timing, sleep and
  nutrition are uncontrolled; missing logs are unknown, and set-level times
  are not recorded. Matching unit labels cannot verify historical conversions.
  Missing or ambiguous baselines, outcomes, recorded units or impossible workout
  chronology are excluded. Safety warnings take precedence.
- Progress → Training intelligence → Explore frequency is a read-only,
  retrospective comparison. For a chosen externally loaded exercise it uses
  the first listed primary muscle and up to 26 completed local Monday–Sunday
  exposure weeks whose following full week has elapsed. Primary roles include
  tied highest exercise-map weights; secondary work is excluded. Training days
  use workout completion dates, not biological days. The two day-count groups
  with the most non-reused pairs within one completed set are selected without
  consulting outcomes; ties use the lower day counts. A pair displays both
  weeks' counts, dates and the best working set in the first recorded session
  of the next week. Performance uses the app's estimated one-repetition maximum
  (`load × (1 + reps / 30)`), not an actual maximum attempt. Three pairs is only
  an arbitrary display threshold for medians, not statistical validation.
  Unknown or incomplete primary work, ambiguous duplicate timestamps,
  contradictory workout chronology, a known follow-up start before the
  exposure week ends, missing follow-ups and mismatching recorded load units
  are excluded. Older missing start times remain uncertain, and set times are
  not recorded. Matching unit labels cannot verify old conversions
  or missing provenance. Weeks can share follow-up work and are not independent;
  intensity, exercise mix, effort, sleep, nutrition, progression and timing are
  uncontrolled. A set count is not a measure of stimulus or hypertrophy. There
  is no recommendation, optimal-frequency discovery or causal claim, and it
  must not override safety warnings.
- Reports in Progress → Training intelligence offer trailing 30/90 local days,
  current calendar month, and current calendar quarter. Rolling windows compare
  equally long local-calendar windows (the current day is counted only through
  now); calendar views compare the current period through now with the preceding
  complete period, so elapsed lengths can differ and counts are not attendance.
  Strength estimates, other performance, tape and optional bodyweight are kept
  separate. Weight comparisons require the latest entries to have matching,
  recorded units; invalid, future, ambiguous or unit-unmarked old weigh-ins are
  withheld rather than silently relabelled. The separate history trend may use
  legacy entries under a disclosed current-unit assumption. Matching units cannot
  verify historical conversions. The report does not infer cause, hypertrophy,
  biological recovery or an optimal routine. Ambiguous timestamps and duplicate
  same-time measurements are withheld; unknown exercises and partial nutrition
  are flagged. Nothing is saved or transmitted; the view is rebuilt from current
  records.
- Age, bodyweight, sex, health circumstances, stress and family context are
  optional. Age and a reported health condition can add caution; recent stress
  can add caution. Sex is stored for context only, and family circumstances
  produce a scheduling reminder, not a readiness score. Personal correlations
  must not override safety signals. Local storage and exported files are not
  encrypted by the app.
- Unknown or incomplete plans are preserved but cannot be launched until the
  affected entry is removed or the plan rebuilt. Unsafe nested import shapes and
  duplicate/missing plan-day IDs are refused without replacing the current log.
  Historical sessions with duplicate or missing IDs remain separate and their
  indexed edit/delete actions address one selected row. Old target or unit
  provenance cannot be recreated when it was never recorded.
- Evidence cards link to sources and disclose population, limitations and
  missing method/sample metadata. Their quality/review labels are internal, not
  independent professional appraisal. The Pelland 2026 watchlist entry is a
  candidate awaiting independent assessment, not an automatically adopted rule.
  The optional command-line research monitor is not live in the offline app;
  its tests use mocked responses and no live PubMed check was performed here.
- Further work includes prospective outcome collection across more users and
  contexts; evaluation of calibration and contradictory outputs; the missing
  capabilities in the table; research appraisal; and trainer, clinical,
  native-speaker, accessibility and physical-device review.

See `LAUNCH_REVIEW.md` for the tests that were actually run and known remaining
risks. No public-launch approval is implied.
