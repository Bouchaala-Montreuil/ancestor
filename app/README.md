# ANCESTOR — Performance Lab

**Train when you're ready. Progress when you've earned it. Recover when you need it.**

A free, offline-first training app for natural trainees, shift workers and
anyone whose life does not run on a Monday-to-Friday clock.

**Current intelligence scope: partial.** V65 protects tested finish and discard
flows from stale cross-tab drafts and retains a potentially different draft when
its start time matches a saved workout. When no higher-priority log warning is
present, such a draft can be downloaded for comparison, but it is not a normal
importable backup. V64 added an in-page review for
removing entered sets; V63 added historical-unit quarantine and other reviews.
These checks do not make cross-tab writes atomic. The earlier v62 build added an optional
one-workout focus trade: an eligible person can preview and choose one set moved
from a non-focus-mapped exercise to a focus exercise, while preserving the saved
plan. Its review separates original, chosen and actual work; compatible loads are
shown only when sources support them. Ambiguous history or safety concerns
withhold the option. Exercise maps can miss involvement, and equal set counts do
not imply equal effort, duration or growth. The earlier optional volume question
compares two chosen set totals with later eligible same-repetition load
observations and a user expectation. It does not change the plan or establish
muscle growth, diminishing returns, causation or predictive accuracy. The earlier
optional schedule reflection shows explicitly chosen availability and intention alongside
recorded shift overlaps and identifiable training days. Missing logs are not
treated as evidence of missed workouts, and this does not assign dates, learn adherence or change safety
advice. The app combines an as-of view of
completed training, optional context, prospective workout snapshots, explicitly
saved forecasts with later feedback, observational experiments, frequency and
volume explorations, and side-to-side observations. A read-only forecast review
separates selected feedback, possible workout-start decisions and later fatigue;
individual cards can show logged sets. Closely repeated, ambiguous and unusable
records are withheld, and absent feedback is unknown. The review is not an
accuracy measurement. A planned session can also preview a one-session reduced-set
option for an entered time budget without editing the saved programme. Comparable
recorded times and the eventual budget/elapsed/timer review are descriptive; the
arithmetic estimate is not validated and safety advice takes precedence. Planned
sessions show their
available context and mapped planned overlap; a voluntary post-workout order report
can support descriptive comparisons. Neither proves actual execution or measured
fatigue. From the session log, a read-only workout review shows the original
starting decision and target, recorded work, and—when sources are compatible—the
first later same-rep loaded result, its saved starting suggestion and an explicitly
reported fatigue level. Other exercise modes have no such follow-up comparison.
These are observations, not accuracy or causation. The default-off personal
response log can also derive an elapsed interval from the latest qualifying
primary-muscle workout and separately read an eligible soreness report from the
current log. These fields are not newly copied into the saved snapshot; editing
or deleting source records can change or remove them. Neither they nor the
optional lighter-week review establish causal effects or measured recovery, and
they do not change targets. A selected-subset volume shape is a mathematical
description, not an individual biological diminishing-returns detector. The read-only report
offers 30/90-day and local calendar month/quarter views, separating performance,
tape measurements and optional unit-aware bodyweight. Calendar periods can have
unequal elapsed lengths, and ambiguous or legacy units are withheld. Side counts
use separately entered values; prefilled or older pairs are unverified. They are
not total workload, strength, diagnosis or a plan change. Copies of optional data
are exportable and separately deletable locally; older downloads remain. The app
does not fully deliver or validate all 27 requested capabilities. See
[INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md) for the remaining gaps, uncertainty
and data-use limits. The rule-based model does not measure muscle growth, tissue
repair or biological fatigue. Forecast comparison is not evidence of accuracy.

---

## Identity

**Concept: Performance Lab.** Instrument panels, biomechanics, professional
measurement interfaces and high-end technical publishing. The default theme is
charcoal with warm ivory text; the original light paper theme remains available.
Burnt orange is reserved for primary action, selection and meaningful accent. Monospace carries every unit, id and annotation.

| Token | Value |
|---|---|
| Charcoal | `#20211F` |
| Ivory (page) | `#F1EBDD` |
| Burnt orange | `#D66A3A` |
| Technical grey | `#77796F` |
| Separator | `#C8C0B2` |

Typography: condensed display headings, large tabular performance numerals,
monospace metadata. No web fonts, no icon font, no emoji.

### Anatomy — a real mesh, and a flat figure projected from it

The brief asked for interactive 3D anatomy, and **this build ships it**: a real
muscle atlas (221 meshes, 218 named muscles, 904 KB meshopt-compressed GLB,
CC BY-SA 4.0) rendered by a tree-shaken three.js bundle, offline, in the
single file. `BODY_MODE` defaults to `model`.

The earlier revision of this README said a suitably licensed mesh was
unavailable and that the build shipped 2D instead. That was true when it was
written; the licence research in `ANATOMY_MODEL_RESEARCH.md` found Z-Anatomy /
BodyParts3D, and the mesh has shipped since. Corrected 2026-10-29.

The flat figure is **not drawn** — it is projected out of that same mesh.
`tools/figure-project.html` renders each of the 26 muscle groups to its own
depth buffer from front and back, traces the occlusion boundary with marching
squares, simplifies it with Douglas-Peucker, and writes
`tools/figure-projected.json`; `tools/build-figure.js` compiles that into the
`/* <figure-geometry> */` block in `js/ui/components.js`. `npm run figure`
regenerates it, and `--check` fails the build if the two drift apart. Both the
projection and the block are Adapted Material and carry the same CC BY-SA 4.0
terms — see `assets/ANATOMY-ATTRIBUTION.txt`.

What the figure mode gives you, all genuinely interactive:

- front and back views with an animated 2D flip (the separate atlas rotates in 3D)
- tap-to-select on 15 muscle regions
- zoom-to-selection (animated `viewBox`)
- reset to full view
- per-muscle record: last recorded work, contributing exercises, recent sets,
  trend, recovery estimate **with every factor and multiplier listed**, and an
  explicit statement of what is missing

The figure geometry is validated numerically by `tools/fig_check.py`: every
region sits inside the body silhouette, left/right pairs are mirror-symmetric,
and no two regions overlap beyond tolerance.

---

## Five sections

| Section | Contents |
|---|---|
| **Today** | Training decision with reasons, availability estimate and a path to the next session |
| **Train** | Workout plan and live logging, with a local draft and rest timer |
| **Progress** | Charts, records and session log, plus Body and Science |
| **Library** | Searchable exercise atlas and exercise details |
| **Me** | Goals, equipment, preferences, declared sleep, export / import / erase, About |

Only one workout draft can be active. The plan can be viewed without replacing
it; finish or explicitly discard it before starting another. Substitutions keep
entered work on the original exercise. Finishing asks before omitting unfinished
or skipped entries or notes without a saved set. If a draft or final log write
fails, the app warns and offers a retry; an export contains the log, **not** an
active workout. A failed draft write can leave the stored draft older than what
is on screen, so keep the tab open until it is saved.

### Backups and recovery

Me → Data exports the profile and history from the current tab as JSON, including
unsaved changes, **not** the active workout draft. The browser reports that a download was initiated, not that the
file was actually saved: check it, and keep a separate copy. Import validates
basic record structure and schema version, asks before replacement, and writes
the replacement before adopting it. It refuses imports while a workout, an
unreadable record or unresolved unsaved data needs attention. Supported older
records are migrated; unrecognized exercise IDs and exercise fields are retained.

The primary record is in localStorage; an IndexedDB mirror is **best effort**,
on the same browser origin, and can be unavailable, evicted or lost with the
primary data. It is not a substitute for a separately saved export. If the
primary is missing and the mirror cannot be checked, mirror writes pause; retry
archives any older copy locally and attempts a download before mirroring the
current log. Retry archives the older mirror; it does not merge the two logs.
Unreadable records and drafts are held without automatic overwrite; the warning
offers a copy. A pending-mirror warning can also download the active draft as a
separate JSON file; this is not restorable through the normal log import. Failed
writes and divergent drafts/logs across tabs are reported rather than knowingly
replaced. Keep an unsaved workout tab open
and finish it when possible; exports do not contain it. Cross-tab checks are best-effort, not an
atomic compare-and-swap, synchronization service or automatic merge. Close other
tabs before importing or erasing, and do not depend on simultaneous edits.

Erase asks twice, removes known local records and attempts to clear the mirror.
A marker prevents an old mirror or an unsuccessfully removed draft from being
restored after erase. If a removal fails, a warning (persisted when storage
allows) directs you to close other tabs and clear site data in browser settings.
Downloaded files and other devices are not erased. Browser storage itself can be
cleared, denied, corrupted or evicted; no offline-only storage can guarantee data
durability.

Automatic plans and substitutions use the same equipment, environment,
limitation, position and exercise-selection filters. The full library stays
browseable: adding an exercise outside those choices requires an explicit
confirmation that lists the recorded reasons for the mismatch. If a saved plan or live draft conflicts with later changes, the
app flags the exercises and does not silently replace them or erase entered work.
When nothing matches, it shows an empty state and a route to settings rather than
inserting an arbitrary exercise. A stop recommendation is displayed in the
planner and live session, and new starts require acknowledgement; it is advice,
not a medical assessment or a lock on existing records.

The rest timer is saved with that draft: a running rest catches up to its original
deadline after reopening, while a paused rest keeps its remaining time. Alerts
are optional, enabled from the timer's information button or Me. They can only
fire when the page is running; a suspended or closed tab cannot guarantee an
on-time notification.

### Exercise movement guides

Each of the 88 exercises has its own equipment and position mapping, with
setup, movement, a specific form tip and controlled-return guidance in all seven
languages. Unilateral movements, assisted or weighted variants, seated options,
holds and continuous conditioning have their own treatments. The same guide is
used in exercise details and the Science mechanics explorer.

Original, faceless instructional mannequins show key positions; they are
schematic teaching aids, not recordings, and do not replace individualized
coaching. Repetition and continuous movements have an optional one-cycle
Play/Pause/Resume control. Holds show one position without a fake repetition.
With reduced motion, the static positions and all text remain available without
playback. The muscle illustration and its legend remain in a disclosure. The
training-texture hero photographs remain people-free. All guides work offline.

---

## Honest scope

**This is an installable Android PWA, not a published native Android app.**

There is no Android SDK or Gradle toolchain in this environment, so no signed
APK is produced here. What ships:

- `release/ancestor.html` — one 3.0 MB file, zero external references, works
  offline; rebuilt byte-identically from source by `python3 build.py` (`dist/` is the same file, git-ignored)
- A full PWA (manifest, service worker, icons) that installs from Chrome on
  Android → **Install app**
- `android/` — a ready TWA config plus the exact steps to a Play Store APK in
  about ten minutes via PWABuilder or Bubblewrap

See [`android/README.md`](android/README.md).

---

## Science Hub & transparency

ANCESTOR explains itself. **Science**, within Progress, teaches how the body adapts
and connects every explanation to the user's own records and to sourced evidence.

- **11 lessons** across 10 categories — muscle physiology, energy and fat
  metabolism, strength, biomechanics, cardiovascular health, sleep and recovery,
  nutrition, aging and accessibility, training principles, scientific literacy.
- All **42 lesson sections** have heading and body entries in each of the seven
  language dictionaries. Automated checks verify presence and sample rendering;
  they do not establish translation quality or scientific accuracy.
- **Weekly volume split into direct and indirect** muscle involvement, with
  out-of-range counts raised as *review prompts* — never as targets or diagnoses.
- **Five interactive explorers** — muscle growth, energy/fat metabolism, movement
  mechanics (from the real exercise library), adaptation timeline, and a labelled
  illustrative simulation.
- **"Why this?"** on every recommendation — the recommendation, your goal, your
  history, the data actually used, the reasoning, the sourced principle, assumptions,
  missing information, confidence, alternatives, and accept / reject.
- **Statement types** distinguish logged observations, computed estimates and
  sourced population principles; individual causation and accuracy remain unproven.
- **Structured evidence library** with an internal metadata gate for records
  marked reviewed and usable; those flags are not independent expert approval.
- **13 versioned rules** with a changelog and links to evidence; recent rule
  changes are marked as engineering work, not independently reviewed.

The historical identifier report describes PubMed and Crossref checks on
2026-10-26; those checks were not rerun in this pass and do not validate the
interpretation of the papers. Later spot-checks corrected a DOI link, a lesson
reference and an inaccurate growth figure; two records are internal notes, not
published sources. The app never estimates calories, body fat or muscle size.
Translations, evidence interpretation and recommendations still need independent
language and subject-matter review.

See [`PHASE_SCIENCE_REPORT.md`](PHASE_SCIENCE_REPORT.md) and
[`EVIDENCE_VERIFICATION.md`](EVIDENCE_VERIFICATION.md).

---

## Inclusive, adaptive, international

ANCESTOR adapts to the person rather than forcing one training model on everyone.

- **Multi-goal** — hypertrophy, strength, recomp, general fitness, endurance,
  mobility, balance, functional strength, consistency. Several at once.
- **Environment-aware** — gym, home, outdoors, minimal kit.
- **Optional training needs** — seated-only, wheelchair-compatible, low-impact,
  cannot stand / kneel / get on the floor, limited grip, limited overhead reach,
  limited balance. Self-reported, no diagnosis required, revisable at any time.
  An accessibility flag never means "safe for every disabled person" — the app
  states this explicitly in every language.
- **Accessibility built in** — adjustable text size, high contrast, reduced motion,
  simplified interface, keyboard-operable anatomy, focus-managed dialogs, skip
  link, landmarks, `aria-live` status, ≥40 px touch targets, charts with tables.
- **International** — seven language dictionaries including Arabic RTL,
  locale-aware numbers and dates, metric/imperial conversion of stored loads,
  and measured key coverage. Presence of translations is not a substitute for
  native-speaker review or real-device RTL testing.

See [`PHASE1_REPORT.md`](PHASE1_REPORT.md) for exactly what is implemented, what
is verified, and what is not.

---

## Run it

```bash
# the shipped single file: one 3.0 MB document, zero external requests
xdg-open release/ancestor.html

# or the modular source, with the preview server
PUPPETEER_SKIP_DOWNLOAD=1 npm ci
npm run preview            # → http://0.0.0.0:8000
```

Use Node **22.17+ in the 22.x line, or 24+**. `npm ci` installs the exact
versions and integrity hashes recorded in `package-lock.json`; Puppeteer is a
development tool, not an application runtime dependency. The command above
skips Puppeteer's separate Chrome download. For browser tests, get the pinned
Chromium helper and its own locked dependencies from the npm registry:

```bash
source tools/chromium.sh   # installs into a temporary directory, not the repo
npm run test:browser
```

The pinned helper contains a Linux x86-64 browser. On other platforms, set
`PUPPETEER_EXECUTABLE_PATH` to a compatible locally installed Chromium/Chrome
instead; that browser is outside the locked release gate.

Setting `CR_PKG` deliberately tests another Chromium package; that custom
selection is not covered by the checked-in browser lock or release results.

Everything else is regenerated, never hand-edited:

```bash
python3 build.py                              # rebuild the single file → dist/ and release/
npm run vendor                                # rebuild js/vendor/three-bundle.js (build-time only)
npm run vendor:inflater                       # rebuild the locked offline gzip inflater
python3 tools/notices.py                      # sync offline licence notices into index.html
node tools/compress_glb.mjs in.glb out.glb    # re-compress the anatomy model
```

One command is the whole gate — it builds, tests, audits and exits non-zero on
any failure:

```bash
npm run verify                             # ~3 minutes
```

Or a la carte, which is how the suites are named when one of them breaks:

```bash
npm test                           # headless suites, in order
npm run test:browser               # the one that needs a real Chrome (source tools/chromium.sh)

node tests/design.js               # 356 design system, states, targets, disclosures
node tests/premium.js              # 218 motion, dashboard, charts, states, boundaries
node tests/ui.js                   # 327 end-to-end DOM tests
node tests/run.js                  # engine / i18n tests
node tests/inclusive.js            #  70 migration / a11y / locale tests
node tests/personas.js             #  74 persona journey checks
node tests/science.js              # Science Hub / evidence / transparency tests
node tests/logic.js                # exercise-aware logging and workout-safety checks
node tests/anatomy.js              #  64 real 3D asset and selection tests
node tests/print.js                # 100 A4 form and honest historical outcomes
node tests/movement.js             # exercise mappings, guidance and localization checks
node tests/exercise_filters.js     # plan, substitution, empty-pool and preference regressions
node tests/information_use.js      # inputs, units, history, progression and timezone cases
node tests/intelligence.js         # synthetic model, history and forecast regressions
node tests/response_profile.js     # consent, frozen context, comparability and malformed records
node tests/recovery_response.js    # derived intervals, soreness and source chronology
node tests/lighter_week.js         # trigger, boundaries, prospective outcomes and source ambiguity
node tests/sequence_intelligence.js # planned order, voluntary review and source matching
node tests/volume_shape.js         # selected-subset strength shape and ambiguity safeguards
node tests/calendar_report.js      # local month/quarter reports and unit-aware weigh-ins
node tests/session_outcome.js      # frozen targets, later outcomes, sources and boundaries
node tests/forecast_evaluation.js  # outcome-independent cohort, feedback and possible sources
node tests/time_intelligence.js     # budget, personal timing, ambiguity and progression safeguards
node tests/priority_intelligence.js # optional focus trade, history, safety and outcome safeguards
node tests/research_monitor.js     # mocked PubMed monitor; no live-network assertion
node tests/smoke_gate.js           # negative controls for standalone smoke failures
node tests/release_integrity.js    # locks, offline notices, vendor payload and build budget
node tests/browser.js              # Chromium WebGL 2.0, viewport/RTL & SW offline tests
node tests/journey.js              #  39 navigation and disclosure checks in Chromium
node tests/workout_safety.js       #  67 workout, persistence and failure-path checks in Chromium
node tests/rest_timer.js           #  75 timer, alerts, interruption and layout checks in Chromium
node tests/movement_browser.js     # guide, playback, RTL, theme, layout and offline checks
node tests/exercise_filters_browser.js # preference, override, draft and warning journeys
node tests/release_integrity_browser.js # keyboard, localization and offline notices
node tests/keyboard_a11y_browser.js    # keyboard focus, modal, CSP and CSSOM regressions
node tests/data_durability_browser.js   # imports, failed writes, recovery, erase and cross-tab conflicts
node tests/unit_safety_browser.js      # unit changes, old drafts and mirror recovery
npm run test:progression           # saved targets, live adjustments and unit journeys
npm run test:intelligence          # optional inputs, predictions and data safeguards
npm run test:sides                 # split logging, provenance, read-only observations and offline use
npm run test:response              # consent, response pairs, failure rollback, units and offline use
npm run test:recovery-response     # interval/soreness review, edits and offline use
npm run test:lighter               # review consent, safety, real workouts, rollback and offline use
npm run test:sequence              # planned context and optional order review
npm run test:volume-shape          # selected-subset exploratory shape
npm run test:calendar              # calendar reports and bodyweight safeguards
npm run test:outcome               # actual workouts, matched follow-up and read-only review
npm run test:forecast-review       # saved forecasts, feedback, sources and offline review
npm run test:time                  # optional shorter workout, draft safety and recorded outcomes
npm run test:priority              # real focus-trade preview, workout and review in Chromium
npm run test:preview-refresh       # same-cache preview update retains the saved log
ANCESTOR_OLD_ROOT=/path/to/older/app npm run test:upgrade # real prior-source upgrade and offline reload
npm run test:hero                  # conservative image-header contrast bound
npm run test:axe                   # automated axe scan; incompletes need human review
ANCESTOR_BROWSER=chromium npm run test:cross-browser # PWA + standalone; engine smoke journey
npm run audit:deps                 # networked audit of both committed lockfiles
node tools/pwa_audit.js            #  30 manifest, icons, installability, shortcuts
node tools/ax_audit.js             #  75 Chrome's accessibility tree
node tools/qa_audit.js             # scripted user-journey audit
node tools/smoke_dist.js           # shipped-bundle smoke test
node tools/keyscan.js              # no i18n key ever reaches the screen verbatim
node tools/gallery.js ../design/current   # photograph every screen for a designer
```

Three documents worth reading before changing anything:
**[ARCHITECTURE.md](ARCHITECTURE.md)** — how the software is put together and every
risk that was found (S1–S24); **[LOGIC_AUDIT.md](LOGIC_AUDIT.md)** — what was
illogical in the earlier build and why; and **[../HANDOFF.md](../HANDOFF.md)** —
the design state, what is missing, and what the tests will defend.

The Anatomy Lab renders a **real anatomical model**: 218 named muscle meshes,
128,917 triangles, CC BY-SA 4.0. Candidates, licences and the reasons for the
selection are in **[ANATOMY_MODEL_RESEARCH.md](ANATOMY_MODEL_RESEARCH.md)**.

---

## The engine

### Progression — ten explicit, testable rules

| # | Rule |
|---|---|
| R1 | Establish a baseline on first exposure |
| R2 | Build repetitions within the target range |
| R3 | Advance only when the planned working sets reach the saved target at a consistent load and any recorded RIR meets the target |
| R4 | Hold the load when an increase has not been earned and build toward the target |
| R5 | Step back when the latest result is below the target range; technique is not assessed |
| R6 | A missed or delayed session never earns an increase; a long gap prompts re-entry |
| R7 | Flag three flat sessions when no higher-priority rule applies; hold the relevant load, duration or distance |
| R8 | Two consecutive performance declines trigger a conservative adjustment |
| R9 | Progress is judged across weeks, not session to session |
| R10 | Every change is explained in the interface |

**Time alone never earns an increase.** The tests compare identical histories
2, 9 and 18 days later; a gap over 21 days instead triggers a re-entry adjustment.

The load-axis heuristic uses ~2.5% upper body / ~5% lower body steps, rounded to
available increments. Consecutive declines use a 10% reduction before rounding;
assisted work instead increases assistance. Three flat sessions can raise a
plateau flag and hold the relevant load, duration or distance when no earlier
rule applies. A missing historical plan count, incomplete sets, mixed loads or
unknown assistance prevents an earned increase; omitted RIR remains optional.
Live added working sets count, warm-ups do not, and removing work does not lower
the original working-set target. These rules still need independent exercise and
clinical review.

### Recovery — an estimate that admits it is one

The app **cannot** measure muscle recovery. It does not pretend to.

It computes a per-muscle window from: work performed, effort level, training
style, experience, your logged sleep, what you reported about soreness and
joints, and recent performance trend. Conservative defaults (2.5–3 days, not
the folklore "7 days for chest") adapt cautiously to your own log, bounded to
0.65×–1.50× and requiring evidence before moving.

Recent completed sleep logs take precedence. If there are none, a person may
explicitly enable a dated usual-sleep amount as lower-confidence context for the
recovery estimate; otherwise sleep is missing, not zero. The fallback is not a
sleep log and is not projected before its effective date. The old variability
question is no longer asked; its legacy value is retained but not used. Recent
sleep-start variability comes from dated logs. An optional quality rating is
shown for reflection and does not affect the estimate. Usual wake time anchors
the training day. These heuristics need independent review.

Every estimate breaks down into named factors with their multipliers. Tap any
muscle on the body map to see exactly which inputs produced the number.

### The refusal engine

Severity ladder: `train → light → caution → rest → stop`

- **Illness or severe joint pain → stop recommendation.** The classification is
  never downgraded by other signals. The app advises against training and asks
  before a new session starts; it does not diagnose or lock existing records.
- A muscle under 0.70 readiness can never be reported as "train".
- **A shift is not an automatic ban.** Finishing a shift 3 hours ago downgrades
  the recommendation; it does not forbid training. Being mid-shift is surfaced
  as the most relevant fact, not hidden.
- Poor sleep prompts caution, never a claim that a muscle is unrecovered.
- Missing information is declared as uncertainty rather than guessed.

---

## Shift & sleep handling

- Dated overnight shifts use actual elapsed time, including 23- or 25-hour
  daylight-saving days; onboarding does not invent a shift for today.
- Local wall-clock parsing is used for input and display; nonexistent spring
  times are rejected. Repeated autumn times remain ambiguous without an offset.
- Biological days are anchored on the chosen wake time, not midnight.
- Sleep-start variability and the typical sleep window are derived from recent
  completed logs in local time, separately from sleep duration.

The app never claims to know cortisol, growth hormone or testosterone. There is
a test asserting those words do not appear in the engine source.

---

## Training modes

Four styles — **low volume / high intensity** (Heavy Duty inspired),
**standard**, **minimum effective**, and **higher frequency** — plus automatic
adjustment for experience and goal.

The low-volume mode is offered, never imposed. The onboarding says plainly that
no style is universally optimal, and the About screen states that users should
not compare their expected progress with physiques or volume claims that may
involve unknown genetics, circumstances or drug use.

Beginners are never taken near failure (RIR ≥ 2) and get fewer sets. Heavy
compounds keep 2 reps in reserve in every style. No anabolic steroids,
hormones or PEDs are recommended anywhere — also asserted by a test.

---

## Privacy

- Data stays in browser `localStorage`, with a best-effort local IndexedDB mirror. Nothing is uploaded.
- No account, no email, no analytics, no advertising, no third-party requests
  (there is a test asserting zero external references in the HTML).
- Export saved data to JSON or erase local app data from Me → Data; active workouts are not included in exports. Check downloaded files and remove them separately when needed.
- Onboarding states all of this before collecting anything.

---

## Tests

### Workout completion and draft recovery — 2026-11-03 (v65)

Focused modular and standalone tests and a genuine v64 PWA upgrade passed,
including cross-tab finish and discard, retained matching-start drafts and
offline recovery. The full v65 verify and browser matrix have not been rerun.
See [LAUNCH_REVIEW.md](LAUNCH_REVIEW.md) for exact checks and limitations.

### Entered-set removal — 2026-11-03 (v64, historical)

Focused modular and standalone Chromium checks and a genuine v63 PWA upgrade
passed; the complete v64 browser and verify suites have not been rerun. See
[LAUNCH_REVIEW.md](LAUNCH_REVIEW.md) for the exact checks and limitations.

### Optional muscle-focus trade — 2026-11-02 (v62)

Train → What informs this session → Focus trade lets an eligible person preview
and confirm a transfer of exactly one planned working set from a chosen donor to
an exercise whose primary muscle matches a stated focus. The donor must have at
least two planned sets and no mapped focus muscle, including secondary roles.
The exercise map can miss actual involvement. Total planned sets, exercise order,
reps, RIR, rest and the saved programme are preserved; equal set counts do not
imply equal effort, duration or effect. The recipient cap is a precaution, not a
recommended dose. A transferred workout cannot also be the shorter-session option.

Eligibility requires a unique valid plan, no active or unclear lighter-week
review, no filtered exercises in that plan, a `train` decision with no warning
or severity, and unambiguous recent sleep and explicitly reported fatigue. Concerning recent
or undated symptoms remain relevant despite a newer partial check-in. Each chosen
movement needs two identifiable, non-overlapping workouts with known starts,
completed in the preceding 28 × 24 hours, and a compatible latest load baseline.
Missing or ambiguous sources withhold the option; the full details and limits are
in [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

Preview writes nothing. State, selections, local day, safety and draft/storage
protection are rechecked before and after confirmation. The started draft and
saved workout retain original and chosen sets, recent source summaries and sleep/
fatigue context. Normal unencrypted exports include saved workouts, **not active
drafts**. The donor keeps its original progression floor and the recipient its
increased floor; damaged provenance holds progression, and suggested loads may be
more conservative. The outcome review distinguishes original, chosen and logged
sets, rechecks sources and units and compares matching-rep loads only when
supported. The ordinary later-workout/fatigue review remains separate. None of
this measures hypertrophy, proves causation, identifies an optimum or validates a
prediction; imports or edits can be retrospective.

`npm run verify` passed **4,068 parent checks plus 33 timezone-child checks**,
**2,628 keys in seven languages**, **122 / 122** static integrity checks and
**68 / 68** site checks. The focus model passed **326 / 326** in each of UTC,
Paris, New York and Lord Howe, including elapsed-window DST boundaries and
ambiguous chronology. The modular Chromium chain passed **1,470 / 1,470** and
25 applicable standalone suites passed **1,328 / 1,328**. The focus browser
journey passed **55 / 55 each** against modular, standalone and live preview;
it exercised confirmation, protected and stale writes, source edits, seven
languages, themes, keyboard, 320px, targeted axe and offline reload. A genuine
**v61 → v62** upgrade passed **39 / 39**, preserving the old question, plan and
protected draft while testing the new offline option in a second fixture.

PWA and Chromium accessibility-tree checks passed **30 / 30** and **75 / 75**;
Chromium HTTP/standalone smoke passed **72 / 72**, and same-cache preview refresh
**6 / 6**. Axe automated checks passed **163 / 163 across 144 states** on each
target, but marked **1,101 / 1,092 contrast-node occurrences** in **126 / 126
states** and **112 / 112 label-name occurrences** in **28 / 28 states**
incomplete (modular / standalone; occurrences may repeat). These require human
review. A prior v61 concurrent Chromium run failed two checks for an unknown
reason; later reruns passed but do not prove it fixed. Firefox, Safari, WebKit,
physical devices, real assistive technology and independent professional reviews
remain untested. All test data were synthetic.

Deterministic `release/ancestor.html` and `dist/ancestor.html` match at
**3,117,564 bytes**, 28,164 below the unchanged 3 MiB gate, SHA-256
`a192dfd6c1893eb78907033d9ec6c99d55b443f9277adf0c8e5f6ac383c60821`.

### Prospective volume question — 2026-11-02 (v61; historical)

Progress → Training intelligence → Explore volume → Volume question offers an
optional, user-authored comparison of two weekly primary-muscle set totals at a
chosen number of recorded training days. The movement can be planned or already
logged. The question stores a creation time, current unit and zone and an
optional directional expectation; it does not prescribe a schedule, alter the
program or override safety. Matching active questions can be shown as context in
the planned session. Local records are included in ordinary exports, which are
not encrypted; deleting a question leaves its source logs and older exports.

From the next local Monday, up to 26 exposure weeks plus a following week are
considered. When three date-selected, non-overlapping pairs are available, the
view compares the first saved working-set slot at matching repetitions and units,
showing the median paired percentage-point difference and any unambiguous nearby
fatigue report as separate context. Source overlap, duplicate IDs, missing starts,
changed zone/unit and incomplete work can withhold observations. An edited,
imported or backdated record cannot prove when it was entered. Multiple questions
can reuse sources; three pairs are an arbitrary display threshold, not independent
trials or validation. This comparison is not a growth measurement, diminishing-
returns detector, causal result, personal volume target or app prediction. The
full method and limitations are in [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

`npm run verify` passed **3,742 parent checks plus 33 timezone-child checks**,
**2,589 keys in seven languages**, **122 / 122** static integrity checks and
**68 / 68** site checks. The prospective-volume model passed **268 / 268** in
UTC, Paris, New York and Lord Howe, including full-week spring/fall and half-hour
DST boundaries, 100 exhaustive date-selection comparisons and invariance to
load changes. The retrospective shape passed **209 / 209** in each zone. The
modular Chromium chain passed **1,414 / 1,414**, and the 24 applicable standalone
suites passed **1,272 / 1,272**; those full chains included an earlier 55-check
version of the new browser journey. The final expanded journey passed **56 / 56
per modular, standalone and live-preview target**, covering actual save/workout,
protected and stale writes, source edits, imports and pagination, all languages,
both themes, 320px, keyboard disclosures, targeted axe and offline reload.
A genuine **v60 → v61** upgrade passed **34 / 34**, preserving a v60 intention
and live workout draft, then saving the new question offline. Test records are
synthetic and do not establish prospective real-world entry or model accuracy.

PWA installation and Chromium accessibility-tree checks passed **30 / 30** and
**75 / 75**. The first concurrently run Playwright Chromium HTTP/standalone
journey had **70 / 72** checks pass: the HTTP log click did not commit a set or
start rest; the cause was not established. Four sequential reruns and one later
concurrent rerun each passed **72 / 72**. Do not treat those reruns as proof that
the initial failure cannot recur. Same-cache preview refresh passed **6 / 6**.
Axe marked **1,100 / 1,090 contrast-node occurrences** in **126 / 126 states**
and **112 / 112 label-name occurrences** in 28 states incomplete (modular /
standalone; occurrences may repeat). These require human review, not a pass.
Firefox, Safari, WebKit, physical devices, real assistive technology and
independent professional reviews remain untested.

Deterministic `release/ancestor.html` and `dist/ancestor.html` match at
**3,092,688 bytes**, 53,040 bytes below the unchanged 3 MiB gate, SHA-256
`835d4cd89c04bd1eb8ea3048c738775fb124cc8b16c36bf5b40b099b2c8460c9`.

### Schedule reflection — 2026-11-02 (v60; historical)

Today → This week and Progress → Training intelligence open an optional
schedule reflection. It describes the current partial training day plus six
previous days, with four completed seven-day periods behind a disclosure. A
recognised completed entry, including a warm-up, establishes a recorded day
only when the workout is uniquely identifiable and non-overlapping. Home and
weekly milestones use the same distinct-day count and the current profile
setting, not a historical commitment. A missing log is not evidence of a missed
workout.

The person can explicitly choose availability and intended training days for
the next seven wake-anchored days. Logged shift overlaps are context, not proof
of free time; ambiguous repeated clock times and unplaceable shifts are
withheld. Saving freezes the selected counts, creation time, zone, wake anchor
and day boundaries. Later identifiable workouts with known starts can be
compared with that intention; edits, imports, backdating and incomplete records
limit the comparison. One active unambiguous intention can appear in a planned
session's context without changing the program or safety decision. It is not an
attendance or adherence measurement, recommendation or schedule-learning system.
Saved intentions are local and included in exports; storage is not encrypted.
See [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md) for the full method.

`npm run verify` passed **3,472 parent checks plus 33 timezone-child checks**,
**2,544 keys in seven languages**, **122 / 122** static integrity checks and
**68 / 68** site checks. The scheduling model passed **112 / 116 / 116 / 115**
in UTC / Paris / New York / Lord Howe, including repeated and half-hour DST
transitions. The modular Chromium chain passed **1,359 / 1,359** and 23
standalone suites **1,217 / 1,217**. The schedule journey passed **53 / 53 per
target**, including seven languages, both themes, 320px, a keyboard disclosure,
shift ambiguity, storage safeguards, a real logged workout and offline use. The
time-option journey passed **58 / 58 per target**, including a damaged snapshot
floor and a truly added exercise. A genuine **v59 → v60** upgrade passed
**37 / 37**, including restoration and offline continuation of a real v59
reduced-set draft. All test data were disposable and synthetic. PWA install,
Chromium AX-tree and Playwright Chromium HTTP/standalone passed **30 / 30**, **75 / 75** and **72 / 72**; synthetic
preview refresh passed **6 / 6**. The running preview also loaded all five tabs
and the schedule dialog after an offline reload in a disposable Chromium context.

The deterministic `release/ancestor.html` and `dist/ancestor.html` match at
**3,067,891 bytes**, 77,837 below the unchanged 3 MiB gate, SHA-256
`4f125b4afc3b2e478b0e5b38b975659b330a03c8c3da88e069a333f672db0ea8`.
Axe marked **1,110 / 1,043 contrast-node occurrences** in **126 / 124 states**
and **112 / 112 label-name occurrences** in 28 states incomplete (modular /
standalone; occurrences may repeat). These need human review; automated checks
are not proof of accessibility, predictive validity or safety. Firefox, Safari,
WebKit, physical devices, actual assistive technology and professional appraisal
remain untested.

### Time-aware training — 2026-11-02 (v59; historical)

Train → What informs this session → Plan for less time previews a voluntary
one-workout option that reduces working sets while retaining at least one per
exercise, the existing order, rest, repetitions and RIR. The current profile's
priority muscles are considered first. The original saved programme is not
changed. The existing arithmetic estimate is **not a validated personal time
prediction**. Separately displayed matching 90-local-day timings and any median
warning do not calibrate it. The option is unavailable when current safety advice
calls for rest or stopping, and the ordinary exercise-conflict confirmation is
retained. A shorter count does not by itself earn a progression increase.

Starting records the chosen budget, estimates and original set counts with the
workout; previews are not saved. The existing workout review compares those
values with elapsed and workout-timer observations and whether logged working
sets match. Elapsed includes pauses; the timer excludes explicit pauses but can
include other interruptions. Edited or imported records, unknown unlogged work
and a single observation cannot prove timing accuracy, cause or equal results.
See [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md) for full method and limits.

`npm run verify` passed **3,361 parent checks plus 33 timezone-child checks**,
**2,497 keys in seven languages**, **122 / 122** static integrity checks and
**68 / 68** site checks. The time model passed **103 / 103 / 103** in UTC /
Paris / New York. The modular Chromium chain passed **1,304 / 1,304** and 22
standalone suites **1,162 / 1,162**. The time-option journey passed **56 / 56**
per target, including real workout controls, stale and safety checks, protected
and refused drafts, cross-tab storage, progression positive controls, seven
languages, both themes, focus, 320px and offline. The actual **v58 → v59**
protected-draft upgrade passed **30 / 30**. PWA install, Chromium AX-tree and
Playwright Chromium HTTP/standalone passed **30 / 30**, **75 / 75** and
**72 / 72**; synthetic preview refresh passed **6 / 6**.

The deterministic `release/ancestor.html` and `dist/ancestor.html` match at
**3,042,742 bytes**, 102,986 below the unchanged 3 MiB gate, SHA-256
`a323f91c6a6b1ce6819eeeff989a545bde1d87c551f3168d87ee8a0127ee8fff`.
Axe marked **1,108 / 1,064 contrast-node occurrences** in 126 states and
**112 / 112 label-name occurrences** in 28 states incomplete (modular /
standalone; occurrences may repeat). These require human review; automated
checks are not proof of accessibility or predictive validity. Firefox, Safari,
WebKit, physical devices, actual assistive technology and professional appraisal
remain untested.

### Forecast review — 2026-11-02 (v58; historical)

The read-only review selects saved forecasts by target time and creation time,
without using outcomes, and keeps targets at least 24 elapsed hours apart across
plans. Invalid records, ties, duplicate IDs and repeats are withheld. For reached
forecasts it separates the person's assessment, a possible same-plan/same-start-
sequence workout with its logged sets, and a later fatigue report; a source is
counted only once in the summary. Missing information stays unknown. Eligible
feedback also feeds the existing conservative five/three caution heuristic.
Neither the heuristic nor these self-reports or another app decision measure
forecast accuracy or biological recovery. Records can be edited or retrospective.
The detailed method, source limits and safety precedence are in
[INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

`npm run verify` passed **3,258 parent checks plus 33 timezone-child checks**,
**2,459 keys in seven languages**, **122 / 122** static release-integrity
checks and **68 / 68** site checks. The new forecast model passed **96 / 97 /
96** in UTC / Paris / New York. The modular Chromium chain passed **1,248 /
1,248**, and 21 standalone suites passed **1,105 / 1,105**, including **25 /
25** release-integrity/CSP checks. The forecast journey passed **35 / 35** per
target, covering real forecast, feedback, workout and fatigue controls, safety,
stale actions, failed saves, keyboard, seven languages, both themes, responsive
layout and offline reload. Genuine same-origin **v55 / v56 / v57 → v58**
upgrades passed **26 / 27 / 29** respectively; the v57 forecast fixture was
created with the old engine and a synthetic assessment, not a real user review.
PWA install, Chromium AX-tree and Playwright Chromium HTTP/standalone passed
**30 / 30**, **75 / 75** and **72 / 72**; synthetic preview refresh was **6 / 6**.

The deterministic `release/ancestor.html` and `dist/ancestor.html` match at
**3,138,910 bytes**, 6,818 below the unchanged 3 MiB gate, SHA-256
`b91defbbd8fc4d6dfa1640eac7634d828c44477ed7bd1803df796b683c210dbd`.
Axe marked **1,097 / 1,089 contrast-node occurrences** in 126 states and
**112 / 112 label-name occurrences** in 28 states incomplete (modular /
standalone; occurrences may repeat). They need human review; automated checks
are not proof of accessibility or predictive validity. Firefox, Safari, WebKit,
physical devices, real assistive technology and professional appraisal remain
untested.

### Recovery-response observations — 2026-11-02 (v57; historical)

The default-off personal response log can show a derived interval between the
last qualifying recorded primary-muscle workout's completion and a later planned
workout's start, plus the first eligible soreness report after the previous
same-exercise workout. They are read from current sources rather than newly
copied into the start snapshot. The interval depends on the existing seven-day
work checksum, unique sources and unambiguous chronology; soreness is separate
and can be edited, removed or retrospective. Neither is a measure of recovery
or evidence of causation, an optimal interval or predictive accuracy. The
planned-session disclosure can link to the relevant existing response log
without changing the decision. Workout reviews also safely resolve eligible
numeric-string timestamps without guessing among duplicate or stale sources.
See [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md) for the full scope.

`npm run verify` passed **3,157 parent checks plus 33 timezone-child checks**,
scanned **2,446 keys in seven languages**, and passed **68 site checks** and
**120 / 120** static release-integrity checks. The recovery model passed
**59 / 60 / 59** and the workout-outcome model **81 / 82 / 81** in UTC / Paris /
New York respectively. The sequential modular Chromium chain passed **1,213 /
1,213**, and twenty applicable standalone suites **1,069 / 1,069**, including
**24 / 24** standalone release-integrity/CSP checks. Recovery and outcome
journeys passed **33 / 33** and **34 / 34** on each target. These exercised real
opt-in, workout and soreness controls, a safety stop, source deletion and edits,
keyboard focus, mobile/desktop layouts, both themes, seven languages and offline
reload. Genuine same-origin **v55 → v57** and **v56 → v57** upgrades passed
**26 / 26** and **27 / 27**, including offline completion of the older protected
draft. PWA install, Chromium AX-tree and Playwright Chromium HTTP/standalone
checks passed **30 / 30**, **75 / 75** and **72 / 72**; the synthetic
same-cache preview refresh passed **6 / 6**.

`release/ancestor.html` and `dist/ancestor.html` were identical at **3,139,323
bytes**, 6,405 below the unchanged 3 MiB gate, SHA-256
`673be814b3590ae97d4521eb66d02b2484934ade82b6a8d1f7f4fea686c49d73`.
Axe reported **1,100 / 1,085 contrast-node occurrences** in 126 states and
**112 / 112 label-name occurrences** in 28 states incomplete (modular /
standalone; occurrences may repeat). These require human review, and automated
checks do not establish accessibility or real-world predictive validity. No
Firefox, WebKit, real screen-reader, physical-device or professional appraisal
was performed.

### Planned-workout outcomes — 2026-11-02 (v56; historical)

Progress → Session log → Review workout shows the saved starting decision,
planned target and logged work, plus the first relevant later workout's same-rep
result and saved suggestion for an externally loaded exercise when compatible. The first explicit
fatigue report within 48 hours is separate, not attributed to that workout. The
review is read-only; unrecorded, changed, overlapping, incompatible or ambiguous
sources remain unknown. It does not establish cause, growth, recovery or
prediction accuracy. See [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

`npm run verify` passed **3,081 parent checks plus 33 timezone-child checks**,
scanned **2,436 keys in seven languages**, and passed **68 site checks**. The
new synthetic model passed **64 / 64** in UTC and New York, and **65 / 65** in
Paris, including the repeated fall-back hour. Real Chromium journeys passed
**29 / 29 per target**. The complete modular browser chain passed **1,175 /
1,175** and nineteen standalone suites **1,031 / 1,031**. These checks included
real workout and fatigue controls, a safety override, duplicate IDs, mismatched
units, stale actions, keyboard focus, 320px layouts in seven languages and both
themes, and offline reload. PWA install, Chromium AX-tree and Playwright
Chromium HTTP/standalone audits passed **30 / 30**, **75 / 75** and **72 / 72**.
A genuine same-origin **v55 → v56 upgrade passed 26 / 26**, preserving and
finishing the older protected draft offline. Synthetic automated checks do not
establish real-world performance, accessibility or predictive validity.

`release/ancestor.html` and `dist/ancestor.html` were identical at **3,131,337
bytes**, 14,391 below the unchanged 3 MiB gate, SHA-256
`9c5e158b5256134fdc8eb7f051d6ee05be40b165dc2797d1a140221f03e1ed98`. Additional
translation sources are compressed losslessly, restored in their original order
and protected by CSP hashes; integrity and altered-payload browser controls passed.
Axe flagged **1,092 / 1,088 contrast-node occurrences** in 126 states and **112 /
112 label-name occurrences** in 28 states incomplete (modular / standalone;
occurrences may repeat). These need human review. No Firefox, WebKit, real
screen-reader, physical-device or professional appraisal was performed.

### Lighter-week review — 2026-11-01 (v54; historical)

After an explicit start, the app records a seven-day review for one qualifying
loaded exercise. It compares logged sets before and during the window and shows
the first relevant later workout if comparable, and the first later explicit fatigue report.
Eligibility, safety, missing-data, chronology, source-edit and privacy limits
are described in [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md). This is not
proof of benefit, recovery, adherence, hypertrophy or a need to deload, and it
does not change the training plan.

`npm run verify` passed **2,585 parent checks plus 33 timezone child checks**,
scanned **2,340 keys in seven languages**, and passed **67 site checks**. The
synthetic lighter-week model passed **106 / 106** in each of UTC, Paris and New
York, as did the **94 / 94** response and **184 / 184** intelligence suites.
The sequential Chromium browser chain passed **1,057 / 1,057**, and fifteen
standalone suites **911 / 911**. Lighter-week journeys passed **43 / 43 per
target**: explicit start, safety, real workout and feeling controls, protected
drafts, source edits, actual unit change, failed-write rollback and retry,
320px seven-language layouts, both themes, keyboard focus and offline reload.
A separate same-cache preview refresh passed **6 / 6**, preserving a synthetic
saved workout and the refreshed assets offline. The candidate and outcome views
were visually inspected using synthetic data.

PWA install and Chromium AX-tree audits passed **30 / 30** and **75 / 75**;
Playwright Chromium HTTP/standalone passed **72 / 72**. Real same-origin
v50/v51/v52/v53 → v54 upgrades passed **17 / 17**, **20 / 20**, **21 / 21** and
**22 / 22**. The v53 fixture retained real opt-in response context and its
protected draft without backfilling reviews. Older upgrades were not rerun.
No clinical, physical-device, Firefox, Safari, WebKit, native-speaker or actual
assistive-technology review was performed.

Axe HTTP / standalone runs left **1,100 / 1,093 contrast-node occurrences**
across **126 / 126 states** and **112 / 112 label-name occurrences** across
**28 / 28 states** incomplete. Occurrences may repeat and are neither passes
nor confirmed violations. The dark-to-paper color transient needs manual review.

The release and `dist` match: **3,142,146 bytes**, 3,582 bytes below the
unchanged 3 MiB gate, SHA-256
`d3eac83df368201dc6c67b335124b2293cbf56e5586fe6a49367f0b6cdc988ab`.
Both dependency audits reported zero known advisories; this does not assess the
browser, all runtime assets or licensing and is not a security or legal review.

### Earlier personal-response pass — 2026-11-01 (v53; historical)

The default-off response log captures eligible pre-workout sleep, explicitly
selected fatigue, recent primary work and previous-day logged protein when a
planned loaded exercise has a comparable baseline. It compares the same reps
with the later completed workout, shows individual pairs and uncertainty, and
withholds group medians without five pairs per side. It is not a causal study,
personalized recommendation or proof of growth. Pair selection, privacy,
retrospective-entry and unit-provenance limits are documented in
[INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

`npm run verify` passed **2,479 parent checks plus 33 timezone child checks**,
scanned **2,304 keys in seven languages**, and passed **67 site checks**.
Response-model tests passed **94 / 94** and intelligence-model tests **184 / 184**
in each of UTC, Paris and New York. The sequential Chromium browser chain passed
**1,008 / 1,008**, and fourteen standalone suites **868 / 868**. Response journeys
passed **39 / 39 per target**, covering opt-in, real start/finish, failure
rollback and retry, 320px seven-language layouts, both themes, keyboard focus,
unit-change exclusion and offline reload. Side journeys passed **39 / 39 per
target**, including a regression for editing an imported split set as shared.

PWA install and Chromium AX-tree audits passed **30 / 30** and **75 / 75**;
Playwright Chromium HTTP/standalone passed **72 / 72**. Real same-origin
v50 → v53, v51 → v53 and v52 → v53 upgrades passed **15 / 15**, **18 / 18**
and **19 / 19**. The v52 test retained old history and draft without backfilling
response context, then opened the new view offline. Older upgrades were not
rerun. No clinical, physical-device, Firefox, Safari, WebKit, native-speaker or
actual assistive-technology review was performed.

Axe HTTP / standalone runs left **1,102 / 1,090 contrast-node occurrences**
across **126 / 126 states** and **112 / 112 label-name occurrences** across
**28 / 28 states** incomplete. Occurrences may repeat and are neither passes
nor confirmed violations. The dark-to-paper color transient needs manual review.

The release and `dist` match: **3,122,256 bytes**, 23,472 bytes below the
unchanged 3 MiB gate, SHA-256
`4cfe87fab4ede47e3b16eeee087d9095e1e1b11867fb07ced077d15ce2d021c7`.
Both dependency audits reported zero known advisories; this does not assess the
browser, all runtime assets or licensing and is not a security or legal review.

### Earlier side-observation pass — 2026-11-01 (v52; historical)

The new read-only view compares separately entered left/right reps or seconds
within each completed unilateral working set over 90 local-calendar days.
Older, provenance-unknown or prefilled side fields remain separate and unverified; the
view does not infer side-specific workload, strength, injury or an optimal plan.
A split-mode marker distinguishes newly entered values from untouched prefills,
but cannot establish that either side was independently measured. Correcting a
combined value in the history editor preserves the raw fields and invalidates
their comparison provenance. [INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md)
documents exclusions, legacy limitations and remaining gaps.

`npm run verify` passed **2,385 parent checks plus 33 timezone child checks**,
scanned **2,257 keys in seven languages**, and passed **67 site checks**.
Synthetic intelligence tests passed **184 / 184** in UTC, Paris and New York.
The sequential Chromium browser chain passed **968 / 968**, and thirteen
standalone suites **828 / 828**. Side journeys passed **38 / 38 per target**,
including actual logging, unverified prefills, history correction, seven-language
320px layouts, both themes, RTL, keyboard focus and offline reload. Automated
axe checks are not a substitute for assistive-technology or human review.

PWA install and Chromium AX-tree audits passed **30 / 30** and **75 / 75**;
Playwright Chromium HTTP/standalone passed **72 / 72**. Real same-origin
v50 → v52 and v51 → v52 upgrades passed **14 / 14** and **17 / 17**. The v51
fixture exercised the old normaliser with split mode both on and off, then
confirmed the retained fields remain unverified offline. Older v46–v49 upgrades
were not rerun. No clinical, physical-device, Firefox, Safari, WebKit, native-
speaker or actual assistive-technology review was performed.

Axe HTTP / standalone runs left **1,102 / 1,092 contrast-node occurrences**
across **126 / 126 states** and **112 / 112 label-name occurrences** across
**28 / 28 states** incomplete. Occurrences may repeat and are neither passes
nor confirmed violations. The dark-to-paper color transient needs manual review.

The v52 release and `dist` matched at **3,093,950 bytes**, 51,778 bytes below the
unchanged 3 MiB gate, SHA-256
`42a9703eda47f752a10737fc04f39a6ed9a237ad303d31f89ad1dbb0a086f46c`.
The standalone losslessly packed both intelligence scripts using the locked
MIT-licensed inflater; source-order, byte identity, CSP and corrupted-script
checks passed, including Chromium blocking changed payloads. Both dependency
audits reported zero known advisories; this is not a security or legal review.

### Earlier volume-exploration pass — 2026-11-01 (v51; historical)

`npm run verify` passed **2,352 parent checks plus 33 timezone child checks**,
scanned **2,239 keys in seven languages**, and passed **67 site checks**. The
sequential Chromium browser chain passed **930 / 930** checks, and twelve
standalone suites passed **788 / 788**. Intelligence browser checks **88 / 88**
per target include volume with empty, sparse and unit-ambiguous records,
seven-language 320px layouts, English/Arabic axe checks, keyboard focus and an
offline reload. Synthetic intelligence checks **158 / 158** passed in UTC,
Paris and New York, including timing, DST and missing-provenance boundaries.

PWA install and Chromium AX-tree audits passed **30 / 30** and **75 / 75**;
Playwright Chromium HTTP/standalone passed **72 / 72**. A real same-origin
v50 → v51 upgrade passed **14 / 14**, including optional intelligence records,
a unit-marked active workout snapshot and offline recovery. Older v46–v49
fixtures were not rerun for v51. No clinical, physical-device, Firefox, Safari,
WebKit or actual assistive-technology review was performed.

The axe HTTP / standalone runs still left **1,097 / 1,091 contrast-node
occurrences** across **126 / 126 states** and **112 / 112 label-name occurrences**
across **28 / 28 states** incomplete. Occurrences may repeat and are neither
passes nor confirmed violations; the dark-to-paper color transient also needs
manual review.

The release and `dist` match: **3,130,785 bytes**, 14,943 bytes below the
unchanged 3 MiB gate, SHA-256
`1a9acc6511faf495ff8469419669ba8f3f2528ab27f8b2d724a1593e13d15930`.
Both dependency audits reported zero known advisories; this is not a security
or legal review. See [LAUNCH_REVIEW.md](LAUNCH_REVIEW.md) and
[INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

### Earlier frequency-exploration pass — 2026-11-01 (v50; historical)

`npm run verify` passed **2,324 parent checks plus 33 timezone child checks**,
scanned **2,222 keys in seven languages**, and passed **67 site checks**. The
sequential Chromium browser chain passed **914 / 914** checks, and twelve
standalone suites passed **772 / 772**. Intelligence browser checks **72 / 72**
per target include frequency with empty, sparse and unit-ambiguous records,
seven-language 320px layouts, English/Arabic axe checks, keyboard focus and an
offline reload. Synthetic intelligence checks **130 / 130** passed in UTC,
Paris and New York, including spring and autumn local-calendar boundaries.

PWA install and Chromium AX-tree audits passed **30 / 30** and **75 / 75**;
Playwright Chromium HTTP/standalone passed **72 / 72**. A real same-origin
v49 → v50 upgrade passed **13 / 13**, including optional intelligence records,
a unit-marked active workout snapshot and offline recovery. The older v46–v48
fixtures were unavailable in this restored workspace and were not rerun for
v50. No clinical, physical-device, Firefox, Safari, WebKit or actual
assistive-technology review was performed.

The axe HTTP / standalone runs still left **1,100 / 1,092 contrast-node
occurrences** across **126 / 126 states** and **112 / 112 label-name occurrences**
across **28 / 28 states** incomplete. Occurrences may repeat and are neither
passes nor confirmed violations; the dark-to-paper color transient also needs
manual review.

The release and `dist` match: **3,114,586 bytes**, 31,142 bytes below the
unchanged 3 MiB gate, SHA-256
`f7f015e3eacbd260a90b302a1943447251ea72f2ce92334c1cd265a014c9c1fa`.
Both dependency audits reported zero known advisories; this is not a security
or legal review. See [LAUNCH_REVIEW.md](LAUNCH_REVIEW.md) and
[INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

### Earlier period-report pass — 2026-11-01 (v49; historical)

`npm run verify` passed **2,298 parent checks plus 33 timezone child checks**,
scanned **2,200 keys in seven languages**, and passed **67 site checks**. The
sequential Chromium browser chain passed **898 / 898** checks, and twelve
standalone suites passed **756 / 756**. Intelligence browser checks **56 / 56**
per target include an offline report reload, seven 320px language layouts,
English and Arabic axe checks, and Escape/focus restoration. Synthetic model
checks **104 / 104** passed in UTC, Paris and New York timezones.

PWA install and Chromium AX-tree audits passed **30 / 30** and **75 / 75**;
Playwright Chromium HTTP/standalone passed **72 / 72**. Real same-origin
v46 → v49, v47 → v49 and v48 → v49 upgrades passed **11 / 11**, **11 / 11**
and **12 / 12**, respectively. The v48 fixture included optional context,
nutrition, soreness, forecast, measurement and an active workout snapshot; it
was a real prior-source snapshot. These are not clinical, physical-device,
Firefox, Safari, WebKit or actual assistive-technology reviews.

The axe HTTP / standalone runs still left **1,093 / 1,092 contrast-node
occurrences** across **126 / 126 states** and **112 / 112 label-name occurrences**
across **28 / 28 states** incomplete. Occurrences may repeat and are neither
passes nor confirmed violations; the earlier dark-to-paper color transient also
needs manual review.

The release and `dist` match: **3,095,240 bytes**, 50,488 bytes below the
unchanged 3 MiB gate, SHA-256
`3b5db7e560a2e7a9ac3588714329f26d241855e0bce368652a7149a992ae0c8e`.
Both dependency audits reported zero known advisories; this is not a security
or legal review. See [LAUNCH_REVIEW.md](LAUNCH_REVIEW.md) and
[INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

### Earlier partial intelligence pass — 2026-11-01 (v48; historical)

At that time `npm run verify` passed **2,286 parent checks plus 33 timezone child checks**,
scanned **2,166 keys in seven languages**, and passed **67 site checks**.
The complete sequential Chromium browser chain passed **884 checks**. Twelve
standalone suites passed **742 checks**, including the 42-check intelligence
journey and 163 automated axe checks. PWA install and Chromium AX-tree audits
passed **30** and **75**, the Playwright Chromium HTTP/standalone journey **72**,
and real same-origin v46 → v48 and v47 → v48 upgrade probes **11 each**.
Synthetic intelligence tests passed **92** each under Paris and New York TZs.
These are not clinical, physical-device, Firefox, Safari, WebKit or actual
assistive-technology reviews.

The v48 axe HTTP / standalone runs left **1,093 / 1,088 contrast-node
occurrences** across **126 / 126 states**, and **112 / 112 label-name
occurrences** across **28 / 28 states**, incomplete. Occurrences can repeat and
are neither passes nor violations. The previously observed dark-to-paper color
transient also requires manual investigation.

The v48 release and `dist` matched: **3,075,179 bytes**, 70,549 bytes below
the unchanged 3 MiB gate, SHA-256
`65470c92b2964a165331d11ad99d85f1a615b7170eb6d974f8fa1335c58cecbc`.
Both dependency audits reported zero known advisories; this does not constitute
security or legal review. See [LAUNCH_REVIEW.md](LAUNCH_REVIEW.md) and
[INTELLIGENCE_STATUS.md](INTELLIGENCE_STATUS.md).

### Earlier information-use and progression pass — 2026-11-01 (v47; historical)

At that time `npm run verify` passed **2,146 parent checks plus 33 timezone
child checks**, scanned **2,006 translation keys** in seven languages, and
passed **67 site checks**. `npm run test:browser` passed **834 Chromium checks**,
including the 42-check progression journey and 176 layout combinations.
The targeted HTTP and standalone suites passed **694 / 693** checks respectively;
installability and Chromium AX-tree checks passed **30**
and **75**. A separate Chromium engine journey passed **72** checks on HTTP and
standalone, and a real v46 → v47 PWA upgrade/offline journey passed **9**.
Firefox, WebKit, physical devices and real assistive technology were not tested.

Earlier standalone and modular axe runs intermittently reported two
landmark/heading violations in a sleep-dialog state. The same violations were
reproduced **30/30** times by scanning immediately after opening: under reduced
motion, a 1 ms slide initially put the dialog off-screen while its background
was inert. The slide is now disabled for reduced motion, and the final HTTP and
standalone matrices passed **163/163** each, including an immediate-state check.
This does not prove every intermittent instance had that cause. Final runs still
marked **1,117 / 1,111 contrast-node occurrences** and **112 / 112 label-name
occurrences** incomplete; these are not passes and may repeat nodes across
states. Manual accessibility review is required, including the previously observed
dark-to-paper color transient.

That v47 `release/ancestor.html` was **3,141,979 bytes**, 3,749 bytes under the
3 MiB gate, SHA-256 `72cff5f86a7306d604fbdf21a85a17b2f9dfa9e507c32c6837727760eee87b6b`.
The separately generated v47 `dist` file matched it. The npm dependency audits for
both locks reported zero known advisories on this date; this is not a security,
privacy or legal review. See [LAUNCH_REVIEW.md](LAUNCH_REVIEW.md) for the full
handoff and outstanding reviews.

### Earlier results — historical, not the current release

The 2026-10-30 release gate passed **1,915 headless checks**, a scan of
1,916 translation keys in seven languages and 67 site checks. The complete
Chromium suite passed **359 checks**, including a 176-layout audit. The exercise
selection (54), workout safety (60), rest timer (73) and movement guide (38)
journeys each also passed against both the HTTP PWA and standalone file; the
selection and guide journeys include offline reloads. Separate Chromium
accessibility-tree and install audits passed
75 and 30 checks, respectively. One HTTP timer assertion missed its wall-clock
threshold by 8 ms while four browser suites ran concurrently; it passed 73/73
when rerun in isolation, without changing the test.

These checks cover design, UI, progression, recovery, preferences, drafts,
anatomy, print and offline packaging. They are not substitutes for physical
hardware, Safari, Firefox, assistive-technology or professional exercise review.
Run the commands above for current results.

### Dependency and distribution pass — 2026-10-31

Puppeteer was upgraded to 25.16.0 and the application tooling and Chromium
helper each received an npm lockfile. A fresh `npm ci` and a fresh helper
installation succeeded on Node 22.22.3/Linux x86-64. Both lockfiles returned
zero known npm advisories on that date. This is not a claim about future
advisories, the bundled runtime, the Chromium binary or legal compliance.

The offline app now carries the complete Three.js and meshoptimizer MIT
notices, the complete Barlow OFL and the anatomy attribution. They are readable
under Me → Data → Third-party licences in both distributions. The deterministic
gate checks those notices against their canonical files and regenerates the 3D
bundle to check its licensed source and banner.

For this pass the headless gate ran **1,942 checks**, translation keyscan
covered **1,917 keys in seven languages**, and the site gate passed **67 checks**.
Chromium ran **379 checks**, including 176 layouts and standalone 3D offline;
install and accessibility-tree audits passed **30** and **75** checks. The
notice, exercise-filter, safety, movement and timer journeys also passed against
both an HTTP PWA and the standalone file. These automated results do not replace
the independent reviews below.

### Keyboard and accessibility pass — 2026-10-31

Keyboard focus now follows the relevant control through screen rerenders and
moves to the next heading on keyboard page or onboarding changes. Choice
buttons expose their selected state; the skip target is focusable and the main
landmark is named in each of the seven languages. Sheets and the workout
completion dialog isolate the background, contain Tab and Shift+Tab, and close
with Escape. Opening a fresh sleep or symptom sheet resets its unsaved choices,
so a cancelled value cannot be saved behind a different visible selection.
If a sheet rerenders the background or replaces itself, its original opener is
rebound before focus is returned. Chart focus and hover, and exercise-group
disclosures, now use delegated events compatible with the existing content
security policy.

At that pass, the `npm run verify` gate passed **1,947 headless checks**, **1,918**
translation keys in seven languages and **67** site checks. The complete Chromium
suite passed **451 checks**, including 176 layouts. The **70-check** keyboard
suite also passed separately against the modular file, HTTP PWA and standalone
release; it exercises a saved workout, cancelled and saved choices, modal focus,
Chrome's accessibility tree, both themes, RTL, reduced motion, offline reload
and CSP violations across reloads. A modular run with normal motion also passed.
The separate install and accessibility-tree audits passed **30** and **75**
checks. Workout safety, movement, filtering, notices and the isolated rest timer
also passed against both HTTP and the standalone build. The timer suite checks
that an entering toast never covers its controls, including with normal motion.

The standalone build keeps legal CSS comments but compacts other isolated
comments to stay under its 3 MiB limit. The keyboard suite compares the original
and packaged stylesheets using Chromium's CSS parser. These automated checks do
**not** establish WCAG conformance or replace testing with actual screen readers,
other browsers, physical devices or independent accessibility specialists.

Run the keyboard suite on another local distribution or with normal motion using:

```bash
ANCESTOR_TEST_TARGET=http://127.0.0.1:8000/ node tests/keyboard_a11y_browser.js
ANCESTOR_TEST_TARGET=release/ancestor.html node tests/keyboard_a11y_browser.js
ANCESTOR_TEST_MOTION=normal node tests/keyboard_a11y_browser.js
```

### Data durability and recovery pass — 2026-10-31

The audit reproduced destructive invalid and future-version imports, an archive
failure that overwrote unreadable bytes, a valid-JSON `null` record treated as
empty, and an IndexedDB recovery race over unsaved work. It also reproduced
cross-tab draft replacement, an empty legacy vault that could not mirror later
writes, a false “Saved” message, and an unchecked older mirror being replaced.
The guarded flows and their failure messages are exercised by a real-Chromium
suite, including the actual file picker and replacement/erase confirmations.

The release gate passed **1,947 headless checks**, **1,946 translation keys** in
seven languages and **67 site checks**. The complete Chromium suite passed
**546 checks**, including 176 layouts. The new durability suite passed **95**
checks on the modular and standalone builds and **96** over HTTP, including an
offline recovery check. Workout safety, movement, filtering, licence notices,
keyboard and rest-timer suites also passed on HTTP and standalone; install and
accessibility-tree audits passed **30** and **75** checks. A simulated v44 → v45
service-worker update retained a saved record and its healthy v1 mirror, waited
for the user's reload, and worked offline (**8/8** checks).

The deterministic standalone release is **3,145,123 bytes** (605 bytes below
3 MiB). These are automated Chromium results, not a guarantee against eviction,
concurrent writes or device failure; keep separate backups and see the remaining
independent reviews below.

```bash
npm run test:durability
ANCESTOR_TEST_TARGET=http://127.0.0.1:8000/ npm run test:durability
ANCESTOR_TEST_TARGET=release/ancestor.html npm run test:durability
```

### Automated launch-review pass — 2026-10-31

This pass repaired the 3D toolbar, several contrast and accessible-name defects,
metric-help disclosure, a contradictory symptom warning, the held plateau target
for timed/distance exercises, an inaccurate source summary and two evidence
links. At that point the usual-sleep answers were unused; the later v47 pass
replaced them with the explicit, dated fallback described above.

That build passed **1,981 headless checks**, a scan of **1,946
dictionary keys** across seven languages and **67 site checks**. `npm run test:browser`
passed **733 Chromium checks**, including 176 layouts and an axe scan. A separate
Playwright Chromium journey passed **72 checks** on the HTTP PWA and actual
standalone file; a v45 → v46 update/offline probe passed **8/8**. Chromium was
headless Linux, not a physical device. Firefox and WebKit were not available;
`tools/ci/browser-engines.yml` is an **inactive** GitHub Actions template because
the connected GitHub app lacked Workflows permission to install it.

Axe reported zero violations across **144 states** each on HTTP and standalone,
but marked **1,108 / 1,064 contrast-node occurrences** and **112 / 112
label-name occurrences** incomplete in the latest HTTP / standalone runs. They require human review; incomplete is
not a pass. The six header scrims passed a separate conservative mathematical
contrast bound, which does not settle the other incomplete findings. npm audits
returned zero known advisories for both locks on this date; that is not a
security or legal sign-off.

See [LAUNCH_REVIEW.md](LAUNCH_REVIEW.md) for exact coverage, known limitations,
review checklists and the empty sign-off record. No independent professional,
real-device, real screen-reader, Firefox or Safari review has been completed;
**do not treat this as public-launch approval**.

### Launch-readiness audit — remaining work

The October 2026 audit reproduced and fixed preference bypasses in substitute
pickers, manual additions and empty pools, corrected several metadata/instruction
contradictions, and added failed-lift setup guidance for barbell presses and
squats. The filters express recorded preferences; their tags are incomplete and
cannot determine whether any exercise is safe for an individual.

Before a public launch, still arrange:

- A qualified strength coach's review of every guide, prescription, equipment
  setup, alternative and accessibility adaptation; clinical input for the
  limitation and symptom language. This audit is **not** that review.
- Real-device testing on Android and iOS, Safari and Firefox, actual screen
  readers and keyboard/touch workflows, including offline updates and recovery.
- Native-speaker review of all seven languages and RTL, and independent review
  of the science explanations and linked evidence.
- Independent release, security and legal review, including the CC BY-SA
  implications and distribution rights of every asset. On 2026-10-30 a
  temporary npm resolution reported 10 high-severity advisories in Puppeteer's
  development chain. On 2026-10-31 Puppeteer was upgraded and separate locks for
  the application tooling and the Chromium helper were committed; `npm run
  audit:deps` reported **zero known npm advisories** for both locks at that time.
  This is a time-specific registry result, not a security guarantee, and does
  not audit the browser binary, vendored runtime, assets or licensing terms.

### Bugs the tests caught in this redesign

1. **"Validate set" validated the next empty set**, so pressing it after typing did nothing. Sets are now explicitly committed.
2. **`--tech-ink` and `--nodata` failed WCAG AA** on ivory (4.46:1 and 2.94:1). Both darkened; now 5.0:1 and 3.5:1.
3. **The `Screens` registry was missing**, so the app threw `Screens is not defined` on boot.
4. **The progress screen showed a labelled example without first stating that there was no data.** The empty state now comes first.

### Bugs caught in the earlier build

5. The lower-back limitation silently did nothing (key mismatch).
6. Bodyweight-only users could not train 8 of 12 muscle groups (11 exercises added).
7. Sleep-window detection missed the "already asleep" case.
8. Being mid-shift was invisible to the decision engine.
9. The beginner RIR guard ran before the goal adjustment.
10. The decision screen showed zero evidence on a fresh install.

---

## Design system

`css/app.css` is a token-first system: colours, type, spacing, radii, motion,
then components. Every component declares the states the brief asked for —
normal, hover, active, selected, disabled, loading, error — where relevant.

Prohibited patterns are tested against, not merely avoided: no
`backdrop-filter`, no radial gradients, gradients only for the technical grid
and the loading shimmer, no emoji illustration, no decorative gauges, sharp
radii (2/3/4/6 px), `prefers-reduced-motion` honoured, `:focus-visible`
defined, touch targets ≥ 44 px.

Contrast is verified programmatically for every text pair:

| Pair | Ratio |
|---|---|
| Charcoal on ivory | 14.6:1 |
| Technical metadata on ivory | 5.0:1 |
| Burnt-orange text on ivory | 4.9:1 |
| Charcoal label on burnt orange button | 4.6:1 |
| Ivory on charcoal | 13.6:1 |

**Colour is never the only signal.** Every status flag carries a translated
label, every muscle row shows its state as text, the legend pairs swatches with
words, and figure regions carry `<title>` for assistive technology.

---

## Architecture

```
index.html
css/app.css                 design system (tokens → components)
js/i18n/                    seven-language interface, exercise cues and movement guides
js/data/exercises.js        exercise data: muscle weights, equipment, RIR and contraindications
js/data/ex_meta.js          adaptive, timed and conditioning exercise extensions (88 total)
js/core/time.js             local-time shifts, sleep, biological day
js/core/store.js            versioned persistence, export/import/erase
js/engine/progression.js    double progression          ← no AI
js/engine/recovery.js       per-muscle estimate          ← no AI
js/engine/readiness.js      the refusal engine           ← no AI
js/engine/program.js        plan generation, substitutions
js/ui/components.js         anatomy, charts, tables, states, timeline
js/ui/movement.js           exercise-specific instructional positions and playback
js/ui/screens.js            today · session · body · progress · profile · onboarding
js/app.js                   router, boot, debug surface (window.ANC)
tools/fig_check.py          numeric validation of the anatomy geometry
tests/                      run.js · design.js · ui.js
android/                    TWA config + packaging guide
build.py                    → dist/ancestor.html
```

**Rule: no generative model ever performs arithmetic.** Every number in the
interface comes from deterministic, tested code.

---

## Recovery, shifts and honesty

- Dated shifts and sleep use local wall-clock input and elapsed time across DST
- Biological days use the chosen wake-time anchor rather than midnight
- Sleep-start variability and the typical sleep window use recent completed logs
- Daytime sleep for night workers is supported in the automated cases

The app never claims to know cortisol, growth hormone or testosterone — there
is a test asserting those words do not appear in the engine source. Recovery
windows are labelled estimates throughout; when data is missing the screen says
"Insufficient data" rather than inventing a number.

---

## Known limitations

- **The 3D atlas needs WebGL.** Where it cannot mount, the app says so in a
  strip that stays until a model loads and offers a retry, and falls back to the
  flat figure projected from the same mesh — the same data, without the model.
- **Not tested on a physical phone or tablet.** The browser suite is headless
  Chromium at seven widths; expect small fixes on real hardware, and nothing at
  all has been checked on iOS Safari.
- **Movement figures are schematic, not video or individualized form advice.**
  Equipment setup and comfortable range vary between people and machines.
- **The flat figure is derived from a CC BY-SA 4.0 mesh**, so it carries that
  licence. See [LICENSE](../LICENSE).
- No sync between devices; one browser profile only.
- Recovery defaults converge only after several weeks of logged sessions.
- The flat figure's front/back transition is a scale-based 2D flip; only the
  separate 3D atlas rotates a mesh.
- Sleep and recovery estimates are heuristics, not measurements. The optional
  dated usual-sleep fallback is lower-confidence and cannot reconstruct past
  profile settings; repeated local times at a fall DST transition are ambiguous.
- Pre-existing unit relabelling and missing historical prescriptions cannot be
  reconstructed. Printed outcomes cover only recorded exercises.

---

## Licence

Proprietary, all rights reserved — see **[../LICENSE](../LICENSE)**: read it and
run it, do not copy, modify, redistribute or reuse it outside this repository
without written permission. Third-party material retains its own terms:
Barlow Condensed (SIL OFL 1.1), the anatomy model and its derived figure
(CC BY-SA 4.0), and Three.js and meshoptimizer (MIT). Their notices are
embedded in the app under **Me → Data → Third-party licences**, including in
the offline standalone file. Source copies and attribution are in `fonts/`
and `assets/`. These notices do not replace legal review.

## Free to use, and it stays that way

Program generation, logging, progression, recovery estimates, scheduling,
history, analytics and the training decision are all free and always will be.
No ads, no paywall, no account. That is a promise about the product, not about
the source code, which is proprietary.
