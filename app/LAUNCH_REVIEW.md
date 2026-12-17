# Launch review handoff — 3 November 2026

**Status: not approved for public launch.** The checks below were run by the
development agent, not by a clinician, exercise professional, translator,
accessibility specialist, security assessor or lawyer. No physical devices,
real assistive technology, Firefox, Safari or WebKit were available for this
pass. Use disposable test data and avoid recording real health data in screenshots.

## v65 finish, discard and recorded-draft recovery — focused checkpoint

A real Chromium reproduction against v64 showed that a native unfinished-work
finish could save stale history after another tab logged a new set. A second
reproduction during v65 development showed its still-native discard could
delete the other tab's newer draft. A separate synthetic state exposed another
loss: boot deleted a differing draft merely because a saved workout had the
same start time. V65 replaces the finish/discard prompts
with snapshot-bound in-page reviews, checks draft bytes before every finish,
and preserves a matching-start draft for inspection instead of clearing it.
Finishing that draft again is blocked. When no higher-priority log warning is
present, the person can download the draft or explicitly discard it; the
separate JSON **cannot** be imported as a regular backup. If both main-log and
draft conflicts exist, the header prioritizes exporting the log and does not
yet offer the draft download. A pre-existing cross-tab conflict can be explicitly
discarded in this tab while retaining the other saved draft. These optimistic
checks are not an atomic compare-and-swap, cannot repair previously lost data and cannot guarantee
all concurrent races are prevented. Manual exercise-addition confirmation and
the legacy `delSession` routine remain native and need separate audit.

Focused checks run after these changes:

- Chromium finish review **44 / 44**, discard review **40 / 40**, and
  recorded-draft recovery **24 / 24**, each on modular and standalone builds.
  Coverage includes real second-tab saves, changed history and same-tab input,
  storage refusals and retry, existing conflicts, offline reload, Cancel/Escape,
  320 px translations and both themes. The new dialogs had no automated axe
  violations; incomplete results still require human review.
- Genuine delivered-v64 → v65 same-origin PWA upgrade **14 / 14**, including
  a partial saved log alongside a differing two-set draft with the same start,
  the unchanged snapshot and units, and offline preservation. The old
  standalone SHA was
  `2f67b28fbc7b37bc35ec3b6fadcc32f1c19bdc9228a2919db5ebb5eb5174e085`.
- Workout safety **68 / 68**, unit safety **57 / 57**, rest timer **75 / 75**,
  progression **43 / 43** on both targets; HTTP durability **96 / 96**;
  standalone sides **39 / 39**, intelligence **88 / 88**, generic action review
  **32 / 32**, set-removal review **25 / 25** and unit provenance **33 / 33**.
  The broad real-browser/WebGL suite passed **103 / 103**.
- Logic **163 / 163**, premium **219 / 219**, design **356 / 356**, UI
  **327 / 327**, personas **74 / 74**, release integrity **127 / 127**,
  smoke-gate **4 / 4**, key scan **2,660 keys / seven languages**, module
  boundaries and standalone smoke passed. Standalone Chromium also passed
  **28 / 28** release-integrity browser checks, including a changed-compressed-
  script CSP rejection.
- To keep the same 3 MiB gate with room for future work, `js/i18n/modes.js` is
  compressed losslessly in the standalone with the existing licensed inflater;
  integrity checks verify its exact bytes, position, CSP hash and rejection of
  a modified payload. After whitespace-only source cleanup and rebuild,
  `release/ancestor.html` is **2,990,121 bytes**, SHA-256
  `6a6d3ad7897ea9e9b1487e1cf1daf9bb9b5743d5b0e8650b281aa0e99bfa61f9`,
  **155,607 bytes** below the unchanged 3 MiB gate.
- The full `npm run verify` and the complete browser matrix have **not** been
  rerun on v65. The genuine v62 fixture is unavailable, so the updated v62
  upgrade test was not rerun. Firefox/WebKit, physical devices, real assistive
  technology and professional/native-speaker reviews remain outstanding.

## v64 entered-set removal — historical checkpoint

A real Chromium two-tab reproduction of the v63 native remove-set prompt
showed tab A overwriting a newer draft that tab B had successfully saved while
the prompt was open. V64 uses the in-page action review when the selected set
has entered/committed/optional work; it rechecks the source state, draft and
storage before removal. Untouched sets still remove immediately. A failed draft
write leaves the old saved draft intact, shows the unsaved-draft warning and
allows a retry. The checks do not make localStorage atomic, and manual exercise
addition, discard and finish-with-unstored-work native confirmations remain
outside this focused fix. A legacy `delSession` routine still uses a native
confirmation, though no registered action or visible caller was found.

Focused checks run on this source and built artifact:

- Set-removal Chromium journeys **25 / 25 modular and 25 / 25 standalone**,
  including a real two-tab draft edit and independent history save, changed
  same-tab input, Cancel/Escape/focus, write refusal and retry, offline reload,
  14 language/theme layouts and an automated axe check. Axe incompletes still
  need human review.
- A genuine delivered-v63 → v64 same-origin PWA upgrade **10 / 10** preserved
  the actual old app's active draft, historical log, unit markers and snapshot;
  it then exercised the new review offline. The verified old standalone SHA was
  `4bbd8a7f2e3c9c516529ad36899cf40beabd8028395ab661f48f5c753616f2ed`.
- Workout safety **67 / 67 modular and standalone**; start review **31 / 31
  standalone**; release-integrity browser **27 / 27 standalone**; information
  use **109 / 109** plus 33 timezone-child checks; logic **162 / 162**; release
  integrity **125 / 125**; key scan **2,657 keys / seven languages**; module
  boundaries and standalone smoke passed.
- `release/ancestor.html` is **3,138,429 bytes**, SHA-256
  `2f67b28fbc7b37bc35ec3b6fadcc32f1c19bdc9228a2919db5ebb5eb5174e085`,
  7,299 bytes below the unchanged 3 MiB gate. The full `npm run verify` and
  full browser suite have **not** been rerun on v64.

V63's prior full `npm run verify` passed 4,139 main checks plus 33 timezone
checks, and ten focused standalone browser suites passed 427 / 427; these are
historical results, not v64 full-suite results. V63 also added historical-unit
quarantine and in-page import, erase, history, intelligence and start reviews.
All 27 capabilities remain partial. Predictive calibration, Firefox/WebKit,
physical devices, real assistive technology and professional/native-speaker
reviews are still outstanding. See `INTELLIGENCE_STATUS.md`.

## v62 optional muscle-focus trade — historical scope and checks

An eligible person can preview and explicitly confirm a one-workout transfer of
exactly one planned working set from a selected externally loaded donor to a
selected externally loaded focus exercise. The donor must have at least two sets
and no focus muscle in the exercise map, including secondary roles. Actual muscle
involvement can differ from the map. The saved programme, total planned sets,
order, reps, RIR and rest are preserved; effort, duration and effects need not be
equal. The recipient's beginner/unknown two-set and intermediate/advanced five-set
caps are guardrails, not doses or safety clearance. The priority and shorter-time
options cannot be combined.

The offer requires a unique valid plan, no filtered exercises or active/unclear
lighter-week review, a `train` decision with zero severity and no warning, and
unambiguous recent logged sleep and explicit fatigue. Concerning recent or undated
illness, pain, soreness and fatigue remain relevant even after a newer partial
check-in. Each chosen exercise requires at least two identifiable, non-overlapping
workouts with known starts completed within 28 × 24 hours, and a latest compatible-
unit baseline. Missing starts, migrated starts equal to completion, duplicates,
ambiguous sets and known overlaps with the as-of instant withhold the option.
Earlier different-unit sessions may contribute unitless set counts but their loads
are not compared. Entry time cannot be authenticated for imports or edits.

Preview writes nothing. Start rechecks selected controls, state, local day, safety,
storage and draft protection before and after confirmation; browser storage is not
atomic. The started draft and completed workout retain original and chosen counts,
source summaries and sleep/fatigue context. Unencrypted normal exports include
saved workouts, **not active drafts**. The donor keeps its original progression
floor and the recipient its increased floor; damaged provenance holds progression
and suggested load may be more conservative. If all adaptation markers and source
provenance are stripped, an ordinary import cannot be distinguished. Review
compares original, chosen and actual sets and, only if sources and units still
support it, matching-rep loads. The existing later workout and fatigue review is
separate. These observations do not prove equal effort, growth, causal effects,
optimal dosing, safety or predictive accuracy. See
[INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md) for the full limits.

On the final v62 source and rebuilt artifact:

- `npm run verify` passed **4,068 parent checks plus 33 timezone-child checks**,
  **2,628** keys in seven languages, **122 / 122** static integrity and **68 / 68**
  site checks. The focus model passed **326 / 326** in each of UTC, Paris, New
  York and Lord Howe, including exact elapsed boundaries across offset changes,
  conservative source chronology, risk, provenance and outcome cases.
- The modular Chromium chain passed **1,470 / 1,470** and 25 applicable standalone
  suites **1,328 / 1,328**. The focus journey passed **55 / 55 each** against
  modular, standalone and live preview, including real preview/start/record/review,
  protected and stale writes, source edits, a legacy missing-start case, 320px,
  both themes, seven languages, keyboard disclosures, targeted axe and offline
  reload. Dark English and paper French mobile screenshots with synthetic data
  were inspected. Standalone CSP/integrity passed **26 / 26**.
- Axe 4.14.0 passed **163 / 163 automated checks across 144 states per target**,
  but marked **1,101 / 1,092 contrast-node occurrences** in **126 / 126 states**
  and **112 / 112 label-name occurrences** in **28 / 28 states** incomplete
  (modular / standalone; occurrences may repeat). Incomplete is neither a pass nor
  a confirmed violation; human review remains required.
- PWA installability **30 / 30**, Chromium accessibility-tree **75 / 75**,
  Chromium HTTP/standalone smoke **72 / 72** and same-cache preview refresh
  **6 / 6** passed. The genuine same-origin **v61 → v62** upgrade passed
  **39 / 39**, preserving a v61 question, saved plan and protected draft, plus a
  second offline priority workflow using the actual old app. The preview's
  focus journey passed **55 / 55** and a proxy-style Host request returned HTTP
  200. A v61 concurrent Chromium run earlier failed **2 / 72** without a known
  cause; repeated passing reruns, including v62, do not prove that issue fixed.
  Firefox, Safari and WebKit were not run.
- `release/ancestor.html` and `dist/ancestor.html` match at **3,117,564 bytes**,
  28,164 below the unchanged 3 MiB gate, SHA-256
  `a192dfd6c1893eb78907033d9ec6c99d55b443f9277adf0c8e5f6ac383c60821`.
  The tests used synthetic records and do not establish prospective entry,
  predictive accuracy, clinical suitability, professional review, physical-
  device behaviour or actual assistive-technology usability.

## v61 prospective volume question — historical scope and checks

The person may save an optional question about two chosen weekly primary-muscle
set totals at a fixed recorded training-day count for a planned or logged
externally loaded exercise. A directional or unsure expectation, creation time,
unit and zone are saved locally and in unencrypted exports. A matching active
question can appear as planned-session context; it does not change workouts,
targets or safety advice. Questions remain reachable when source history is
removed, and safe imported collections above the 12-question creation limit are
paged rather than discarded.

From the next local Monday, up to 26 exposure weeks and a full following week
are examined. Known overlapping, malformed, duplicate, non-prospective-start,
unit-mismatched or zone-mismatched sources are withheld. Three date-selected,
non-overlapping pairs at matching repetitions are needed to show a median
percentage-point difference in first saved working-set-slot load changes; explicit
nearby fatigue is separate context. Future sources are filtered as of the
observation time and cutoff. Source edits can alter the review, and imports,
backdating and unknown entry time limit chronology. Different questions may reuse
observations. Slot order is not proven execution order; effort, exercise mix,
rest, sleep, nutrition and other factors are uncontrolled. The threshold is
arbitrary; this is not a measured growth response, a causal effect, a diminishing-
returns detector, a volume target or validation of a prediction. The population
research candidate remains unreviewed. See [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

On the v61 source and rebuilt artifact:

- `npm run verify`: **3,742 parent checks plus 33 timezone-child checks**,
  **2,589** keys in seven languages, **122 / 122** static integrity and **68 / 68**
  site checks. The prospective-volume model passed **268 / 268 in each of UTC,
  Paris, New York and Lord Howe**, including full local weeks across both DST
  directions, 100 exhaustive small interval comparisons and load-invariant pair
  selection. The retrospective shape passed **209 / 209 in each zone**.
- The modular Chromium chain passed **1,414 / 1,414** and 24 applicable
  standalone suites passed **1,272 / 1,272**; these full runs included the
  55-check version of the new journey. The subsequently expanded journey passed
  **56 / 56** against modular, standalone and live preview. It covers no-history
  creation, an actual in-app workout, future-source scoping, protected and stale
  actions including confirmation races, source edits, import/pagination, 320px,
  seven languages, both themes, keyboard disclosures, targeted axe and offline
  reload. The dark English and paper French mobile views were visually inspected
  using disposable synthetic records. Standalone CSP/integrity passed **26 / 26**.
- Axe 4.14.0 marked **1,100 / 1,090 contrast-node occurrences** in **126 / 126
  states** and **112 / 112 label-name occurrences** in **28 / 28 states**
  incomplete (modular / standalone; occurrences may repeat). Incomplete is
  neither a pass nor a confirmed violation; human review remains required.
- PWA installability **30 / 30**, Chromium accessibility-tree **75 / 75**, and
  same-cache preview refresh **6 / 6** passed. One initially concurrent Playwright
  Chromium HTTP/standalone run had **70 / 72** pass: the HTTP log click did not
  commit a set or start rest. Its cause is unconfirmed. Four sequential reruns and
  one subsequent concurrent rerun each passed **72 / 72**; the original failure
  remains an investigation item. The genuine same-origin **v60 → v61** upgrade
  passed **34 / 34**, including an intention made in the actual old interface,
  a protected workout draft and a new offline question after completion. The
  live preview's volume journey passed **56 / 56**, including offline reload;
  a proxy-style Host request returned HTTP 200. Firefox, Safari and WebKit were
  not run.
- Deterministic `release/ancestor.html` and `dist/ancestor.html` match at
  **3,092,688 bytes**, 53,040 below the unchanged 3 MiB gate, SHA-256
  `835d4cd89c04bd1eb8ea3048c738775fb124cc8b16c36bf5b40b099b2c8460c9`.
  All data in these tests were synthetic; no predictive, clinical, professional,
  physical-device or actual assistive-technology validation is implied.

## v60 optional schedule reflection — historical scope and checks

The reflection compares identifiable recorded training days with explicitly
chosen availability and intended days for the next seven wake-anchored days.
It shows recorded shift overlaps without inferring free time, sleep or other
obligations. The current partial day and six preceding days are visible; four
completed seven-day periods and their counting method are behind a keyboard-
accessible disclosure. Home and the weekly milestone now use the same distinct
recorded-day count and current profile setting. That setting may be a default;
it is not a past commitment. The seven-language interface explains that a
missing record is not evidence of a missed workout.

Saving freezes the chosen counts, creation time, device zone, wake anchor and
boundary instants, without assigning dates or modifying the program. To be
counted against a saved intention, a unique non-overlapping workout must have
a recognised completed entry, including a warm-up, and a known start strictly
before completion and no earlier than the intention's creation. Ambiguous,
invalid or overlapping sources are withheld. Repeated fall-back clock times in
shift entries have no offset and are withheld, including the resolved next-day
end of a legacy overnight shift. Clock gaps move a day boundary forward; a
repeated boundary uses the first occurrence. Saved boundaries do not move after
zone or profile changes. One active, unambiguous intention may be displayed as
planned-session context but never changes safety decisions. Logs can be missing,
edited, imported or backdated, and timestamps do not prove prospective entry;
the resulting count is neither attendance/adherence nor evidence of benefit.
There is no automatic schedule learning or validated adherence prediction.
The optional record is stored locally and included in exports, which are not
encrypted. All test data were disposable and synthetic. Full details are in
[INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

On the v60 source and rebuilt artifact:

- `npm run verify`: **3,472 parent checks plus 33 timezone-child checks**,
  **2,544** keys in seven languages, **122 / 122** static integrity and **68 / 68**
  site checks. Synthetic schedule-model tests passed **112 / 116 / 116 / 115**
  in UTC / Paris / New York / Lord Howe, including 23-, 25- and half-hour DST
  cases, ambiguous repeated shifts and frozen boundaries.
- The modular Chromium chain passed **1,359 / 1,359**; 23 applicable standalone
  suites passed **1,217 / 1,217**. The schedule journey passed **53 / 53 per
  target**, including explicit zero choices, real in-app workout completion,
  stale and protected writes, cross-tab data, deletion, 320px, seven languages,
  both themes, keyboard disclosure, four targeted axe checks and offline reload.
  The time-option journey passed **58 / 58 per target**, including the missing-
  chosen-row progression-floor regression and a genuine added exercise. The dark
  English and paper French mobile views were inspected with disposable data.
  Standalone release integrity/CSP passed **26 / 26**.
- Axe 4.14.0 marked **1,110 / 1,043 contrast-node occurrences** in **126 / 124
  states** and **112 / 112 label-name occurrences** in **28 / 28 states**
  incomplete (modular / standalone; occurrences may repeat). Incomplete is
  neither a pass nor a confirmed violation and requires human review; automated
  checks do not establish accessibility or screen-reader usability.
- PWA installability **30 / 30**, Chromium accessibility-tree **75 / 75**,
  Playwright Chromium HTTP/standalone **72 / 72**, and synthetic same-cache
  preview refresh **6 / 6** passed. The genuine same-origin **v59 → v60** upgrade
  passed **37 / 37**, including a v59 protected time-option draft, original
  progression floor and offline reload. The running v60 preview reloaded offline
  with all five tabs and the schedule dialog in a disposable Chromium context.
  Firefox, Safari and WebKit were not run.
- Deterministic `release/ancestor.html` and `dist/ancestor.html` match at
  **3,067,891 bytes**, 77,837 below the unchanged 3 MiB gate, SHA-256
  `4f125b4afc3b2e478b0e5b38b975659b330a03c8c3da88e069a333f672db0ea8`.
  Synthetic tests do not establish predictive validity, clinical safety or
  real-world accessibility. Professional, native-speaker, security, legal,
  physical-device and actual assistive-technology reviews remain outstanding.

## v59 one-session time option — historical checks

A person may enter a 5–240 minute budget and preview a reduced-working-set
option inside the planned session's existing explanation. The saved programme,
exercise order, reps, RIR and rest are preserved; the current profile's priority
muscles are considered before reducing their primary movements. At least one set
per movement remains. The existing arithmetic estimate is unvalidated. Recorded
90-local-day timings are shown separately for matching original and shorter
plans; a historical median over the budget is a caution, not a recalibration or
prediction. Rest/stop advice and exercise-conflict confirmation take precedence.
The existing progression rules use the original set-count floor, so a reduction
alone cannot qualify a higher load; damaged floor provenance holds progression.
The user can opt into a one-session start and later see the saved budget,
estimates, logged-work match, elapsed time and separately paused workout timer
in the read-only workout review. Pauses, unlogged work, edits and imports limit
interpretation; neither one session nor the history proves accuracy or equivalent
training effects. More detail is in [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

On the then-current v59 source and rebuilt artifact:

- `npm run verify`: **3,361 parent checks plus 33 timezone-child checks**,
  **2,497** keys in seven languages, **122 / 122** static release-integrity and
  **68 / 68** site checks. Synthetic time-option model tests passed **103 / 103
  / 103** in UTC / Paris / New York, including source ambiguity and boundaries.
- The modular Chromium chain passed **1,304 / 1,304**; 22 applicable standalone
  suites passed **1,162 / 1,162**. The time-option journey passed **56 / 56 per
  target**: actual preview/start/log/pause/finish/review controls, priority and
  progression positive controls, stale plan/input/day/safety, duplicate IDs,
  exercise-conflict confirmation, other-tab data and draft protection, failed
  draft/retry/reload, seven languages, both themes, 320px, reduced motion,
  focused Chromium accessibility-tree names, axe and offline reload. The dark
  English and paper French mobile views were inspected with disposable data.
  The standalone release-integrity/CSP journey passed **26 / 26**. To retain
  the unchanged 3 MiB gate, the existing deterministic lossless gzip packaging
  now also packs `science.js`, with exact-byte/order/CSP and tamper checks.
- Axe 4.14.0 marked **1,108 / 1,064 contrast-node occurrences** in **126 / 126
  states** and **112 / 112 label-name occurrences** in **28 / 28 states**
  incomplete (modular / standalone; occurrences may repeat). Incomplete is
  neither a pass nor a confirmed violation. Metric `?` controls, contrast and
  the dark-to-paper transient require human review; automated checks do not
  establish conformance, voice-control or actual screen-reader usability.
- PWA installability **30 / 30**, Chromium accessibility-tree **75 / 75**,
  Playwright Chromium HTTP/standalone **72 / 72** and synthetic same-cache
  preview refresh **6 / 6** passed. A genuine same-origin **v58 → v59** upgrade
  passed **30 / 30**, including a protected old draft and offline completion;
  the old forecast fixture uses synthetic data. Older fixtures were unavailable
  to rerun directly against v59. The running v59 preview reloaded offline with
  all five tabs and the time disclosure in a disposable context. Firefox, Safari
  and WebKit were not run.
- Deterministic `release/ancestor.html` and `dist/ancestor.html` match at
  **3,042,742 bytes**, 102,986 below the unchanged 3 MiB gate, SHA-256
  `a323f91c6a6b1ce6819eeeff989a545bde1d87c551f3168d87ee8a0127ee8fff`.
  Synthetic tests do not establish predictive validity, clinical safety or
  real-world accessibility. Professional, native-speaker, security, legal,
  physical-device and actual assistive-technology reviews remain outstanding.

## Earlier v58 forecast review — historical checks

The Recovery forecasts view now includes a read-only review of explicitly saved
forecasts. It selects by earliest target, then earliest creation for that target,
with at least 24 elapsed hours between selected targets across plans; ties,
ambiguous IDs, invalid records and nearby repeats are withheld without consulting
outcomes. Reached forecasts keep self-assessments, possible workout-start
suggestions and later reported fatigue separate. A possible workout needs one
matching saved start snapshot, completed recorded work and unambiguous identity
and chronology; the individual card can show its actual sets. Neither a planned
sequence nor a timestamp proves execution or prospective entry. The summary does
not reuse a workout or fatigue source, and missing logs are not failures. The
same selected cohort feeds the existing five/three conservative feedback rule.
Those thresholds, self-assessments and another app decision are not ground truth
or calibrated accuracy. Safety advice takes priority. See
[INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md) for details and limits.

On the then-current v58 source and rebuilt artifact:

- `npm run verify`: **3,258 parent checks plus 33 timezone-child checks**,
  **2,459** keys in seven languages, **122 / 122** static release integrity and
  **68 / 68** site checks. Synthetic forecast model tests passed **96 / 97 / 96**
  in UTC / Paris / New York, including DST and ambiguity boundaries.
- The sequential modular Chromium browser chain passed **1,248 / 1,248**; 21
  standalone suites passed **1,105 / 1,105**. Forecast journeys passed **35 /
  35** per target, using actual forecast, feedback, workout and fatigue controls,
  safety, stale-action and failed-storage guards, keyboard focus, 320px and
  desktop layouts, seven languages, both themes and offline reload. The mobile
  review was inspected with disposable synthetic data. The standalone release
  integrity/CSP journey passed **25 / 25**, including changed packed-payload
  rejection; the source order and exact bytes remain statically checked.
- Axe 4.14.0 marked **1,097 / 1,089 contrast-node occurrences** in **126 / 126
  states** and **112 / 112 label-name occurrences** in **28 / 28 states**
  incomplete (modular / standalone; occurrences may repeat). Incomplete is
  neither a pass nor a confirmed violation. Metric `?` controls, contrast and
  the dark-to-paper transient require human investigation; automated results do
  not establish conformance, voice-control or screen-reader usability.
- PWA installability **30 / 30**, Chromium AX-tree **75 / 75**, Playwright
  Chromium HTTP/standalone **72 / 72** and synthetic same-cache preview refresh
  **6 / 6** passed. Genuine same-origin **v55 / v56 / v57 → v58** upgrades
  passed **26 / 27 / 29**, including protected draft preservation and offline
  completion. The v57 fixture used the actual old forecast engine with a
  synthetic assessment; it is not a real user review. Older fixtures were not
  available to rerun directly against v58. The running HTTP preview served v58
  and reloaded offline with all five tabs in a fresh disposable context.
- Identical deterministic `release/ancestor.html` and `dist/ancestor.html`:
  **3,138,910 bytes**, 6,818 below the unchanged 3 MiB gate, SHA-256
  `b91defbbd8fc4d6dfa1640eac7634d828c44477ed7bd1803df796b683c210dbd`.
  Tests use synthetic data and do not demonstrate predictive validity, clinical
  safety or real-world accessibility. Professional, native-speaker, legal,
  security, physical-device and actual assistive-technology review remain
  outstanding; Firefox, Safari and WebKit were not run.

## Earlier v57 recovery-response observations — historical checks

The default-off personal response log can show elapsed hours between the last
qualifying recorded primary-muscle workout's completion and a later planned
workout's start. It rechecks the existing seven-day work checksum and withholds
changed, ambiguous or overlapping sources. It also separately looks up the first
eligible same-muscle soreness report within 48 hours after the previous
same-exercise workout and before the later start. That report may be edited,
deleted or retrospective; no new soreness or interval fields are copied into
saved snapshots. Older eligible opt-in captures can be displayed using current
sources. Secondary and unlogged work, set times and entry-time provenance are
unknown. The interval is not a rest period or measured recovery, and neither
observation proves causation, an optimal interval, growth or prediction accuracy.
Grouping avoids reuse within each context and requires an arbitrary five pairs
per side for medians; it is not statistical validation. The planned-session link
and both observations are read-only and do not override safety advice. The
workout review additionally resolves eligible numeric-string timestamps only
against a unique unchanged original. See [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

On the then-current v57 source and rebuilt artifact:

- `npm run verify`: **3,157 parent checks plus 33 timezone-child checks**,
  **2,446** translation keys in seven languages, **120 / 120** static release
  integrity and **68 / 68** site checks. Synthetic recovery-response model tests
  passed **59 / 60 / 59** and outcome model tests **81 / 82 / 81** in UTC /
  Paris / New York respectively, including DST and repeated fall-back offsets.
- The sequential modular Chromium browser chain passed **1,213 / 1,213**; twenty
  applicable standalone suites passed **1,069 / 1,069**. Recovery and outcome
  journeys passed **33 / 33** and **34 / 34** per target, including real opt-in,
  workout and soreness controls, deletion and edits, safe STOP advice, numeric
  timestamps, keyboard focus, 320px and desktop layouts, seven languages, both
  themes and offline reload. The recovery view was inspected with synthetic data.
  The standalone release-integrity browser suite passed **24 / 24**, including
  rejection of four altered compressed scripts under CSP.
- Axe 4.14.0 reported **1,100 / 1,085 contrast-node occurrences** in **126 / 126
  states** and **112 / 112 label-name occurrences** in **28 / 28 states**
  incomplete (modular / standalone; occurrences may repeat). Incomplete means
  neither pass nor confirmed violation. The label-name examples include visible
  `?` metric buttons with translated descriptive accessible names, requiring
  human label-in-name and voice-control review. Contrast incompletes and the
  dark-to-paper transient also need human investigation; automated results do
  not establish accessibility conformance or actual screen-reader usability.
- PWA installability **30 / 30**, Chromium AX-tree **75 / 75**, and Playwright
  Chromium HTTP/standalone **72 / 72** passed. The synthetic same-cache preview
  refresh passed **6 / 6**. Genuine same-origin **v55 → v57** and **v56 → v57**
  upgrades passed **26 / 26** and **27 / 27**, including preservation and offline
  completion of the older protected draft; v56's old capture also supplied
  eligible recovery observations without copying new fields. Earlier v50–v54
  fixtures were not available to rerun directly against v57.
- Identical `release/ancestor.html` and `dist/ancestor.html`: **3,139,323 bytes**,
  6,405 bytes below the unchanged 3 MiB gate, SHA-256
  `673be814b3590ae97d4521eb66d02b2484934ade82b6a8d1f7f4fea686c49d73`.
  Automated checks use synthetic data and do not demonstrate clinical safety,
  real-world performance, accessibility or predictive validity. Professional,
  native-speaker, legal, security, physical-device and real assistive-technology
  review remain outstanding; Firefox, Safari and WebKit were not run.

## Earlier v56 planned-workout outcome timeline — historical checks

The session log offers a read-only review of the saved start decision and reason
categories, planned targets, logged work, a first later same-rep loaded result,
its saved start suggestion and the first usable explicit fatigue report within
48 hours. Comparisons require compatible units and unambiguous source identity,
chronology and sets; the first incompatible later result is not skipped. Other
exercise modes do not receive a follow-up comparison. The view writes no data,
never claims a causal link or measured recovery and does not establish predictive
accuracy. Saved/imported snapshots and feelings may be edited or retrospective;
matching unit labels cannot prove historical conversions. Safety advice takes
priority. The full 27-capability request is still partial; see
[INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

On the then-current v56 source and rebuilt artifact:

- `npm run verify`: **3,081 parent checks plus 33 timezone child checks**,
  **2,436** translation keys in seven languages, packaging/smoke gates and **68**
  site checks. The new model passed **64 / 64** in UTC and New York and **65 /
  65** in Paris, including the repeated fall-back clock hour.
- The sequential Chromium browser chain passed **1,175 / 1,175**; nineteen
  standalone suites passed **1,031 / 1,031**. The new journey passed **29 / 29
  per target**, using real workout and fatigue controls, a safety override,
  duplicate IDs, mismatched units, stale actions, keyboard focus, 320px layouts
  in seven languages and both themes, and offline reload. The dark and French
  paper outcome views were inspected using synthetic records.
- Axe 4.14.0 marked **1,092 / 1,088 contrast-node occurrences** in **126 / 126
  states** and **112 / 112 label-name occurrences** in **28 / 28 states**
  incomplete (modular / standalone; occurrences may repeat). The label-name
  samples are the visible `?` metric buttons whose accessible names contain the
  translated metric and explanation, not the glyph. That observation does not
  resolve voice-control or label-in-name review. Contrast incompletes and the
  dark-to-paper transient still need human investigation; automated checks do
  not establish screen-reader usability or accessibility conformance.
- PWA installability **30 / 30**, Chromium AX-tree **75 / 75**, and Playwright
  Chromium HTTP/standalone **72 / 72** passed. A genuine same-origin v55 → v56
  upgrade passed **26 / 26**, including preservation and offline completion of
  the protected old draft, the captured sequence, unit-marked weight, optional
  context, side provenance and lighter-week review. Earlier v50–v54 fixtures
  were not available to rerun directly against v56.
- Identical `release/ancestor.html` and `dist/ancestor.html`: **3,131,337 bytes**,
  14,391 bytes below the unchanged 3 MiB gate, SHA-256
  `9c5e158b5256134fdc8eb7f051d6ee05be40b165dc2797d1a140221f03e1ed98`.
  The release integrity suite passed **120 / 120**; standalone Chromium checks
  **24 / 24**, including CSP rejection of four altered compressed scripts.
  The translations are compressed byte-for-byte and executed in source order.
  Dependency installation reported zero known npm advisories; that is not a
  browser, runtime-asset, security or legal assessment.

## Earlier v54 lighter-week review — historical checks

A planned exercise with three strictly declining same-rep best sets and an
explicit moderate/high fatigue report can offer a voluntary seven-day review.
The thresholds are unvalidated and only one externally loaded exercise is
tracked. The review changes no targets; existing rest/stop advice takes priority.
It compares logged sets before and during the window, the first relevant later
workout when comparable, and a separately reported later fatigue level. Data may be missing,
retrospective or incomparable; none of this proves adherence, benefit, recovery,
causation or growth. The explicit start copies trigger details and a prior-work
count; exports and older backups can retain copies. A confirmed deletion removes
only the current review. See [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

On the then-current v54 source and rebuilt artifact:

- `npm run verify`: **2,585 parent checks plus 33 timezone child checks**,
  **2,340** translation keys in seven languages, packaging and smoke gates, and
  **67** site checks. Synthetic lighter-week tests passed **106 / 106**, response
  **94 / 94**, and intelligence **184 / 184**, in UTC, Paris and New York.
- The sequential Chromium browser chain passed **1,057 / 1,057**, and fifteen
  standalone suites **911 / 911**. Lighter-week journeys passed **43 / 43 per
  target**, covering consent, existing safety decisions, real workout and
  feeling controls, protected drafts, source edits, kg/lb switch, refused-write
  rollback/retry, 320px layouts in seven languages and both themes, keyboard
  focus and offline reload. A same-cache preview refresh passed **6 / 6**,
  preserving a synthetic log and refreshed assets offline. Candidate and outcome
  views were visually inspected with synthetic records.
- Axe 4.14.0 marked **1,100 / 1,093 contrast-node occurrences** in **126 / 126
  states**, and **112 / 112 label-name occurrences** in **28 / 28 states**,
  incomplete (modular / standalone); occurrences may repeat. Incomplete is
  neither pass nor confirmed violation. The dark-to-paper color transient also
  requires human investigation. Automated checks do not establish accessibility.
- PWA installability **30 / 30**, Chromium AX-tree **75 / 75**, and Playwright
  Chromium HTTP/standalone **72 / 72** passed. Real same-origin v50/v51/v52/v53
  → v54 upgrades passed **17 / 17**, **20 / 20**, **21 / 21** and **22 / 22**.
  The v53 journey preserved its opted-in response capture, history and protected
  draft; the new review opened offline without backfilling. Older fixtures were
  not rerun.
- Identical `release/ancestor.html` and `dist/ancestor.html`: **3,142,146 bytes**,
  3,582 bytes below the unchanged 3 MiB gate, SHA-256
  `d3eac83df368201dc6c67b335124b2293cbf56e5586fe6a49367f0b6cdc988ab`.
  Both npm dependency audits reported zero known advisories. This does not
  assess the browser binary, all runtime assets or licensing, and is not a
  security or legal assessment.

## Earlier v53 personal-response pass — historical checks

Progress → Training intelligence has a default-off personal response log. With
consent it captures available sleep, explicitly selected fatigue, recent primary
work and previous-day logged protein at the start of eligible planned workouts,
then compares a same-exercise baseline to a later completed set at the same
repetitions. It exposes the pairs and missingness, selects balanced context
splits without using outcomes, and requires five non-reused pairs per side for
medians. The threshold is not validation; seven-day work windows can overlap.
The feature does not modify recommendations or claim growth, causation, recovery
measurement or predictive accuracy. Sleep and feelings can be retrospective,
imported snapshots cannot prove entry time, and old load provenance remains
uncertain. Copies persist in exports/backups; clearing the current log cannot
erase downloaded files. See [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

On the v53 source and rebuilt artifact at the time:

- `npm run verify`: **2,479 parent checks plus 33 timezone child checks**,
  **2,304** translation keys in seven languages, packaging and smoke gates, and
  **67** site checks. Synthetic response checks passed **94 / 94** and
  intelligence checks **184 / 184** in each of UTC, Paris and New York.
- The sequential Chromium browser chain passed **1,008 / 1,008**, and fourteen
  standalone suites **868 / 868**. Response journeys passed **39 / 39 per
  target**, including consent, real planned workout start/finish, persisted
  pairs, denied-write rollback and retry, unit-change exclusion, 320px layouts
  in seven languages and both themes, keyboard focus and offline reload.
  Side journeys passed **39 / 39 per target** including the imported split-edit
  regression. The response view was visually inspected using synthetic records.
- Axe 4.14.0 marked **1,102 / 1,090 contrast-node occurrences** in **126 / 126
  states**, and **112 / 112 label-name occurrences** in **28 / 28 states**,
  incomplete (modular / standalone); occurrences may repeat. Incomplete is
  neither pass nor confirmed violation. The dark-to-paper color transient also
  requires human investigation. Automated checks do not establish accessibility.
- PWA installability **30 / 30**, Chromium AX-tree **75 / 75**, and Playwright
  Chromium HTTP/standalone **72 / 72** passed. Real same-origin v50 → v53,
  v51 → v53 and v52 → v53 upgrades passed **15 / 15**, **18 / 18** and
  **19 / 19**; the v52 journey preserved its log, saved draft and side provenance
  and opened the new response view offline without backfilling. Older fixtures
  were not rerun.
- Identical `release/ancestor.html` and `dist/ancestor.html`: **3,122,256 bytes**,
  23,472 bytes below the unchanged 3 MiB gate, SHA-256
  `4cfe87fab4ede47e3b16eeee087d9095e1e1b11867fb07ced077d15ce2d021c7`.
  Both npm dependency audits reported zero known advisories. This does not
  assess the browser binary, all runtime assets or licensing, and is not a
  security or legal assessment.

## Earlier v52 side-observation pass — historical checks

Progress → Training intelligence gained a read-only side-to-side view. It
compares separately entered left/right repetitions or seconds within the same
completed unilateral working set and exercise during the last 90 local-calendar
days. Values with older, prefilled or otherwise unknown provenance are kept
separately; incomplete, conflicting, duplicate-time, edited-summary and
chronologically impossible pairs are withheld. Logging-mode and input markers do
not prove independent measurement. Side-specific load, effort, technique,
range and protocol are uncontrolled. These counts do not diagnose imbalance or
injury, measure total workload or strength, or change the plan. The overall
intelligence system remains [partial](INTELLIGENCE_STATUS.md).

On the v52 source and rebuilt artifact at the time:

- `npm run verify`: **2,385 parent checks plus 33 timezone child checks**,
  **2,257** translation keys in seven languages, packaging and smoke gates, and
  **67** site checks. Synthetic intelligence tests passed **184 / 184** in each
  of UTC, Paris and New York, including local-calendar DST boundaries.
- The sequential Chromium browser chain passed **968 / 968**, and thirteen
  standalone suites **828 / 828**. Side journeys passed **38 / 38 per target**,
  including live logging, prefill and old-record provenance, editing, both
  themes, seven-language 320px layouts, English/Arabic axe checks, keyboard
  focus and offline reload. A visual review used synthetic records only.
- Axe 4.14.0 marked **1,102 / 1,092 contrast-node occurrences** in **126 / 126
  states**, and **112 / 112 label-name occurrences** in **28 / 28 states**,
  incomplete (modular / standalone); occurrences may repeat. Incomplete is
  neither pass nor confirmed violation. The dark-to-paper color transient also
  requires human investigation. Automated checks do not establish accessibility.
- PWA installability **30 / 30**, Chromium AX-tree **75 / 75**, and Playwright
  Chromium HTTP/standalone **72 / 72** passed. Real same-origin v50 → v52 and
  v51 → v52 upgrades passed **14 / 14** and **17 / 17**. The latter used the
  v51 normaliser to produce side fields both with split on and off, verified
  preservation without inferred provenance, and opened the view offline. Older
  v46–v49 fixtures were not rerun.
- Identical `release/ancestor.html` and `dist/ancestor.html`: **3,093,950 bytes**,
  51,778 bytes below 3 MiB, SHA-256
  `42a9703eda47f752a10737fc04f39a6ed9a237ad303d31f89ad1dbb0a086f46c`.
  Intelligence sources are now losslessly packed with the locked, licensed
  inflater; exact source, order, CSP hashes, truncation and Chromium blocking of
  changed payloads were checked. Both npm dependency audits reported zero known
  advisories. This is not a security, runtime-asset or legal assessment.

## Earlier v51 volume-exploration pass — historical checks

Progress → Training intelligence has an opt-in, read-only volume explorer.
It groups recorded primary-muscle set totals at a fixed training-day count and
shows the change between selected-exercise strength estimates in the preceding
and following weeks. At least three eligible observations in each of two set
counts are required before medians are shown; this is an arbitrary display
threshold, not validation. It excludes missing or ambiguous baselines and
follow-ups, inconsistent units and contradictory workout chronology. The
observations can share sessions, lack controls and do not establish a dose
response, diminishing returns, an optimum, causation or hypertrophy. The full
intelligence system remains [partial](INTELLIGENCE_STATUS.md).

On the v51 source and rebuilt artifact at the time:

- `npm run verify`: **2,352 parent checks plus 33 timezone child checks**,
  **2,239** translation keys in seven languages, packaging and smoke gates, and
  **67** site checks. Synthetic intelligence checks passed **158 / 158** in
  each of UTC, Paris and New York timezones, including DST-boundary fixtures.
- The sequential Chromium browser chain passed **930 / 930** checks and twelve
  standalone suites **788 / 788**. Intelligence journeys passed **88 / 88** per
  target, including sparse and ambiguous data, 320px seven-language layouts,
  English/Arabic automated axe checks, Escape/focus restoration and offline use.
- Axe 4.14.0 marked **1,097 / 1,091 contrast-node occurrences** in **126 / 126
  states**, and **112 / 112 label-name occurrences** in **28 / 28 states**,
  incomplete (modular / standalone); occurrences may repeat. Incomplete is
  neither pass nor confirmed violation. The dark-to-paper color transient also
  requires human investigation. Automated checks do not establish accessibility.
- PWA installability **30 / 30**, Chromium AX-tree **75 / 75**, and Playwright
  Chromium HTTP/standalone **72 / 72** passed. A real same-origin v50 → v51
  upgrade passed **14 / 14**, including optional intelligence records, an active
  workout snapshot and offline reload. Older v46–v49 fixtures were not rerun.
- Identical `release/ancestor.html` and `dist/ancestor.html`: **3,130,785 bytes**,
  14,943 bytes below 3 MiB, SHA-256
  `1a9acc6511faf495ff8469419669ba8f3f2528ab27f8b2d724a1593e13d15930`.
  Both npm dependency audits reported zero known advisories. This is not a
  security, runtime-asset or legal assessment.

## Earlier v50 frequency-exploration pass — historical checks

Progress → Training intelligence includes an opt-in, read-only retrospective
frequency explorer. It compares up to 26 completed Monday–Sunday exposure
weeks, matching different primary-muscle training-day counts to within one
recorded working set and showing the first subsequent week's loaded-exercise
performance. Missing or ambiguous data is withheld; three pairs is only a display
threshold. The observations can overlap and do not establish an optimal
frequency, causation, hypertrophy or biological recovery. The full intelligence
system remained **partial**, with 25 partial and two unimplemented capabilities
at that time; see the [current status](INTELLIGENCE_STATUS.md).

On that source and rebuilt artifact:

- `npm run verify`: **2,324 parent checks plus 33 timezone child checks**,
  **2,222** translation keys in seven languages, packaging and smoke gates, and
  **67** site checks. Synthetic intelligence checks passed **130 / 130** in
  each of UTC, Paris and New York timezones, including DST-boundary fixtures.
- The sequential Chromium browser chain passed **914 / 914** checks and twelve
  standalone suites **772 / 772**. Intelligence journeys passed **72 / 72** per
  target, including sparse and ambiguous data, 320px seven-language layouts,
  English/Arabic automated axe checks, Escape/focus restoration and offline use.
- Axe 4.14.0 marked **1,100 / 1,092 contrast-node occurrences** in **126 / 126
  states**, and **112 / 112 label-name occurrences** in **28 / 28 states**,
  incomplete (modular / standalone); occurrences may repeat. Incomplete is
  neither pass nor confirmed violation. The dark-to-paper color transient also
  requires human investigation. Automated checks do not establish accessibility.
- PWA installability **30 / 30**, Chromium AX-tree **75 / 75**, and Playwright
  Chromium HTTP/standalone **72 / 72** passed. A real same-origin v49 → v50
  upgrade passed **13 / 13**, including optional intelligence records, an active
  workout snapshot and offline reload. Older v46–v48 source fixtures were not
  available in this restored workspace and were not rerun for v50.
- Identical `release/ancestor.html` and `dist/ancestor.html`: **3,114,586 bytes**,
  31,142 bytes below 3 MiB, SHA-256
  `f7f015e3eacbd260a90b302a1943447251ea72f2ce92334c1cd265a014c9c1fa`.
  Both npm dependency audits reported zero known advisories. This is not a
  security, runtime-asset or legal assessment.

## Earlier v49 period-report pass — historical checks

A read-only report is available in Progress → Training intelligence, with
trailing 30- or 90-local-calendar-day windows. It combines logged working sets,
strength estimates, other performance, tape measurements and reported sleep,
fatigue and nutrition without presenting them as proof of growth or causality.
It withholds ambiguous timing and load-unit comparisons and duplicate same-time
measurements. It is not a calendar-month/quarter report and does not include
bodyweight trend or report export. The entire intelligence system remained
**partial**, with the detailed [27-capability matrix](INTELLIGENCE_STATUS.md).

On that source and rebuilt artifact:

- `npm run verify`: **2,298 parent checks plus 33 timezone child checks**,
  **2,200** translation keys in seven languages, packaging and smoke gates, and
  **67** site checks. Synthetic intelligence checks passed **104 / 104** in
  each of UTC, Paris and New York timezones.
- The sequential Chromium browser chain passed **898 / 898** checks and twelve
  standalone suites **756 / 756**. Intelligence journeys passed **56 / 56** per
  target, including an offline report reload, 320px seven-language layouts,
  English/Arabic automated axe checks, and Escape/focus restoration.
- Axe 4.14.0 marked **1,093 / 1,092 contrast-node occurrences** in **126 / 126
  states**, and **112 / 112 label-name occurrences** in **28 / 28 states**,
  incomplete (modular / standalone); occurrences may repeat. Incomplete is
  neither pass nor confirmed violation. The dark-to-paper color transient also
  requires human investigation. Automated checks do not establish accessibility.
- PWA installability **30 / 30**, Chromium AX-tree **75 / 75**, and Playwright
  Chromium HTTP/standalone **72 / 72** passed. Real same-origin v46 → v49,
  v47 → v49 and v48 → v49 upgrades passed **11 / 11**, **11 / 11** and
  **12 / 12**, respectively; the v48 snapshot contained real-format optional
  intelligence records and an active prospective workout snapshot.
- Identical `release/ancestor.html` and `dist/ancestor.html`: **3,095,240 bytes**,
  50,488 bytes below 3 MiB, SHA-256
  `3b5db7e560a2e7a9ac3588714329f26d241855e0bce368652a7149a992ae0c8e`.
  Both npm dependency audits reported zero known advisories. This is not a
  security, runtime-asset or legal assessment.

## Earlier v48 intelligence pass — historical checks

The intelligence work is **partial**, not completion of all 27 requested
capabilities. [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md) lists each one,
its status and gaps. The shared as-of training model, optional contexts,
prospective workout snapshots, opt-in forecasts, later feedback and observational
experiments are rule-based and need further validation. In particular, forecast
feedback is a heuristic, **not measured accuracy**, and no biological recovery or
hypertrophy is directly measured. Sex is saved as context but does not influence
the model; several other requested relationships are not implemented.

On the earlier v48 source and artifact:

- `npm run verify`: **2,286 parent checks plus 33 timezone child checks**;
  **2,166** scanned translation keys in seven languages; deterministic packaging,
  smoke negative controls, and **67** site checks. Synthetic intelligence tests
  additionally passed **92 / 92** under each of Paris and New York timezones.
- The sequential Chromium browser chain passed **884 / 884** checks. Twelve
  suites against the actual standalone release passed **742 / 742**. Each axe
  scan passed **163 automated checks** across 144 states, with incompletes below.
- Axe 4.14.0 marked **1,093 / 1,088 contrast-node occurrences** in **126 / 126
  states** and **112 / 112 label-name occurrences** in **28 / 28 states** as
  incomplete (modular / standalone). A node can recur in multiple states;
  incomplete is not a pass or a confirmed violation. The dark-to-paper color
  transient remains. Human visual and assistive-technology review is required.
- PWA installability **30 / 30**, Chromium AX-tree **75 / 75**, Playwright
  Chromium HTTP/standalone **72 / 72**, and same-origin v46 → v48 and v47 → v48
  upgrades **11 / 11 each** passed. The v47 test used a real pre-intelligence
  modular snapshot; Firefox, WebKit, Safari, physical devices and real assistive
  technology were not tested.
- Identical `release/ancestor.html` and `dist/ancestor.html`: **3,075,179 bytes**,
  70,549 bytes below 3 MiB, SHA-256
  `65470c92b2964a165331d11ad99d85f1a615b7170eb6d974f8fa1335c58cecbc`.
  Both npm dependency audits reported zero known advisories. The gzip inflater
  is pinned to `fflate@0.8.3`, with its MIT notice; npm audits are not a security,
  runtime-asset or legal assessment.
- Evidence metadata has explicit missing-detail and independent-review notices.
  The Pelland 2026 item is a watchlist candidate, not an adopted rule. The
  optional research monitor was tested with mock responses only, not live PubMed.

## Earlier v47 information-use audit: what changed

- Recent completed sleep logs take priority. If none are available, an explicitly
  enabled, dated usual-sleep amount may supply lower-confidence context for the
  recovery estimate; it is not turned into a sleep log or projected before its
  effective date. The old unused variability question is no longer asked; legacy
  values are retained but not used. Optional sleep quality is shown for reflection,
  not included in the estimate. Recent sleep-start variability and the typical
  sleep window use local times from completed logs.
- Dated shifts no longer create an unreported current-day event. Overnight
  intervals and biological days account for DST in the named timezone cases;
  nonexistent local times are rejected. A repeated fall-back local time remains
  ambiguous without an offset. Historical profile settings are not a full ledger.
- Plan-specific ranges, working-set counts and RIR are used in recommendations,
  live workouts, detail/Why views and print. Earned increases require the saved
  and current planned counts, consistent working-set context and any recorded
  effort to meet the target; RIR is optional. Missing historical plans, mixed
  assistance or loads, and skipped work do not become proof of completion.
  Added working sets count; warm-ups do not; removing work does not lower the
  original target. Substitutions preserve entered work and skipped slots.
- Distance is stored in metres and converted before feet are displayed. Unit
  changes preserve recorded precision; unknown assistance remains unknown.
  An old unmarked draft asks for its actual load unit rather than guessing.
  Past unit relabelling or missing prescriptions cannot be reconstructed.
- Blank print forms show saved plan ranges without inventing a tempo. Historical
  targets come only from saved prescriptions. Completion is explicitly scoped to
  recorded exercises, cannot use extra work on one movement to hide another's
  shortfall, and is unknown when plan counts or exercise details are unavailable.
- Read failures, cross-tab conflicts, unknown draft units and a pending older
  mirror are surfaced instead of silently replacing the affected data. A separate
  draft JSON can be offered in recovery, but the ordinary log import cannot
  restore it. Downloads are initiated, not verified saved.
- Changed decision explanations are translated in all seven shipped languages;
  the rule changelog identifies engineering changes as not independently reviewed.
  All 88 exercise guides remain, including setup, execution and return/hold/stride
  guidance, equipment variants and adaptations. Neither translation coverage nor
  automated exercise tests is a native-speaker or professional review.

## Earlier v47 checks — historical, not the current artifact

- `npm run verify`: **2,146 parent checks plus 33 timezone child checks**,
  **2,006** scanned translation keys in seven languages, packaging, notices,
  vendor and deterministic-build checks, and **67** site checks. The original
  suites remain; the information-use and packaging assertions add coverage.
- `npm run test:browser`: **834** Chromium checks, including 176 layout
  combinations, keyboard flows, durability, the 42-check progression journey,
  hero contrast and the axe matrix. Browser: headless Linux Chromium
  **153.0.8010.0**; emulated viewports are not physical devices.
- Targeted HTTP / standalone suites passed respectively: workout safety **60 / 60**,
  rest timer **75 / 75**, movement **38 / 38**, filters **54 / 54**, release
  integrity **20 / 20**, keyboard **76 / 76**, durability **96 / 95**, unit safety
  **56 / 56**, progression **42 / 42**, hero **14 / 14**, and axe **163 / 163**.
  Earlier standalone and modular matrices had intermittent dark sleep-dialog
  `landmark-one-main` and `page-has-heading-one` failures. The same two failures
  were reproduced in **30 / 30** immediate-opening probes: a 1 ms reduced-motion
  slide initially placed the modal off-screen while its background was inert.
  Reduced-motion sheets now skip that animation; the final suites include an
  immediate-state axe check. This does not establish that every intermittent
  instance had the same cause, and human review is still required.
- Axe 4.14.0 scanned 144 states per target with negative controls. The passing
  HTTP / standalone runs still reported **1,117 / 1,111 contrast-node occurrences**
  in **125 / 124 states**, and **112 / 112 label-name occurrences** in **28 / 28
  states**, as incomplete. Occurrences can repeat the same node across states;
  incomplete means neither pass nor violation. The dark-to-paper heading/body
  color transient observed earlier also remains unresolved. The six hero scrims
  passed a separate conservative bound: minimum 5.82:1 dark, 5.97:1 paper.
  This does not resolve the other contrast, voice-control or screen-reader work.
- PWA installability and Chromium AX-tree audits passed **30 / 30** and **75 / 75**.
  The separate Playwright Chromium journey passed **72 / 72** across HTTP and
  the actual standalone file. A real same-origin v46 → v47 service-worker upgrade
  and offline reload passed **9 / 9**, retaining a test log, mirror and explicitly
  resolved legacy draft. AX-tree inspection is not a real screen reader.
- `release/ancestor.html` and separately generated `dist/ancestor.html` matched:
  **3,141,979 bytes**, 3,749 bytes below the 3 MiB limit, SHA-256
  `72cff5f86a7306d604fbdf21a85a17b2f9dfa9e507c32c6837727760eee87b6b`.
  Packing is guarded and regression-tested; the limit was not weakened.
- Both locked npm dependency audits reported zero known advisories on this date.
  This does not assess the browser binary, all runtime code/assets, or licensing,
  and is not a penetration test or security certification.
- Selective source spot-checks corrected a Wackerhage DOI link, an inaccurate
  Schoenfeld per-week claim and a missing Damas reference; synthetic volume curves
  are labelled illustrative. See [Schoenfeld et al.](https://pubmed.ncbi.nlm.nih.gov/27433992/)
  and the [Wackerhage publisher record](https://journals.physiology.org/doi/full/10.1152/japplphysiol.00685.2018).
  These are not a comprehensive scientific review.

## Known product and review questions

- None of the 27 intelligence requirements should be represented as fully
  validated; several are absent or lack requested interactions and evaluation.
  Outcome matching and feedback remain small-sample heuristics, not evidence of
  individual training response. Sex is optional stored context only. See the
  capability matrix for the other missing pieces.
- Cross-tab checks are best-effort, not atomic compare-and-swap or a merge
  service. IndexedDB and localStorage share an origin and may both be evicted or
  cleared. A retry archives an older mirror rather than merging logs. Normal
  export excludes active drafts; initiated downloads are not proof of saved files.
  Erase can fail and does not delete downloads or copies on other devices.
- Recovery, readiness and progression are heuristics, not measurements or
  medical assessments. Exercise filters express preferences and limitations,
  not comprehensive contraindication screening. Stop recommendations can be
  acknowledged and overridden. Suitability remains to be reviewed.
- Static dictionary coverage does not guarantee accurate generated language or
  exercise/clinical terminology. Review all seven languages and RTL with native
  speakers. Review the usual-sleep fallback and its uncertainty professionally.
- The earlier intermittent modal result and the fix, incomplete contrast and
  label-name findings, and the dark-to-paper transition need manual investigation.
  Automated zero-violation results do not establish WCAG conformance.

## Required independent reviews before launch

### Devices, browsers and accessibility

- [ ] Test current Android Chrome with TalkBack and current iOS Safari with
  VoiceOver on physical phones; record device, OS, browser and AT versions.
- [ ] Test macOS Safari/VoiceOver and Windows Firefox and Chromium with NVDA or
  another supported screen reader. Headless WebKit on Linux would not be Safari.
- [ ] Walk the complete first-use, five-tab navigation, 3D and flat anatomy,
  all dialogs, metric help, workout, timer, settings, export, import, erase,
  recovery and error states with keyboard, touch and screen-reader gestures.
  Check focus, reading order, names, selected/expanded state, modal isolation,
  live announcements and voice-control label matching.
- [ ] Review the incomplete axe results, graphical contrast and all six heroes
  visually in both themes. Test 200% and 400% zoom, text scaling, high contrast,
  reduced motion, Arabic RTL, screen rotation and small touch targets. Exercise
  the volume diagram and its illustrative label in each language.
- [ ] Install, update and reload offline, then test storage denial/eviction,
  private browsing, network interruption and multiple tabs on real devices.
  Confirm whether exports really save and imports work on each platform.

A pinned **inactive template** is at `tools/ci/browser-engines.yml`. To run the
Playwright Chromium/Firefox/WebKit matrix on GitHub Actions, an authorized
maintainer must grant the Arena GitHub connection Workflows permission, place the
template under `.github/workflows/`, and run the workflow. The app's current
GitHub connection could not create or update workflow files. Passing that
headless matrix would still not replace physical Safari or screen-reader tests.

### Exercise and clinical review

- [ ] A qualified strength and conditioning professional reviews all 88
  guides, including exercise-specific setup, range, return/hold/stride cues,
  equipment and assisted/weighted variants, failure/spotter guidance,
  substitutions, bodyweight/timed/distance progression and accessible options.
- [ ] A qualified clinician reviews symptom and pain language, stop/override
  paths, limitations, contraindications, escalation guidance and the intended
  audience. Check that users are not encouraged to train through symptoms.
- [ ] Together review the usual-sleep question, recovery multipliers, available
  sleep evidence, uncertainty, freshness and the effects of missing information.
  Do not treat heuristic estimates as validated individual physiology.

### Translation and science

- [ ] Native speakers and exercise/clinical terminology reviewers check all
  user-facing content in English, French, Spanish, German, Italian, Dutch and
  Arabic, including instructions, warnings, on-screen numbers, generated
  explanations, right-to-left layout and screen-reader pronunciation.
- [ ] An independent domain expert checks every evidence record against the
  primary source, its metadata, sample, limitations and dates, and checks every
  lesson, diagram, recommendation, model assumption and claimed citation link.
  Internal `reviewStatus`/identifier flags are not expert sign-off.
- [ ] Evaluate newer research and applicability rather than treating a single
  pooled study or illustrative curve as an individual prediction.

### Security, privacy and legal

- [ ] Independently assess input/import handling, CSP, origin boundaries,
  storage/backup/erase failures, service-worker upgrades, dependencies and the
  build/distribution process. Exercise malicious records in a real browser.
- [ ] Counsel reviews privacy disclosures, health-related claims, applicable
  consumer/accessibility law, licence compatibility, copyright/provenance of
  every asset, and distribution obligations (including the CC BY-SA anatomy
  mesh, derived figure and the proprietary app licence).
- [ ] A release owner collects review records, fixes and retests findings on the
  exact release artifact before approving distribution.

## Review record (to be completed by actual reviewers)

| Area | Reviewer and qualification | Device/version or scope | Findings / evidence | Date / decision |
|---|---|---|---|---|
| Exercise | | | | |
| Clinical | | | | |
| Translation, each locale | | | | |
| Science | | | | |
| Accessibility / AT | | | | |
| Real devices and browsers | | | | |
| Security and privacy | | | | |
| Legal / licensing | | | | |
| Release owner | | | | |
