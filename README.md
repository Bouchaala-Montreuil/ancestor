# ANCESTOR

**A clinical dossier for one body.** A free, offline-first training app: it
decides what to do today from what you actually lifted, then shows you the
working. No account, no cloud, no tracking.

```
app/       the product — five destinations, 88 exercises, 11 lessons, 7 languages
design/    the direction, the system, the artefacts, the roadmap, the case study
site/      the landing page (one file; figures copied from the app)
```

## Open something

| | |
|---|---|
| the app | `app/index.html`, or the built single file `app/release/ancestor.html` (about 3.0 MB, works from `file://`) |
| the landing page | `site/index.html` |
| the direction | `design/CLINIC.md` |
| the case study | `design/CASE_STUDY.md` |
| what is still missing | `design/ROADMAP.md` |
| how the software is put together | `app/ARCHITECTURE.md` |
| requested intelligence capabilities and gaps | `app/INTELLIGENCE_STATUS.md` |
| the states, audited | `design/STATES.md` |
| this pass, end to end | `design/REPORT.md` |

```bash
cd app && npm run preview                   # the app
python3 -m http.server 8080                # the repo (app, site and design/ documents)
```

## Verify something

```bash
cd app
PUPPETEER_SKIP_DOWNLOAD=1 npm ci            # Node ^22.17.0 or >=24.0.0
npm run verify                              # headless, packaging and site gate
source tools/chromium.sh                    # install the separately locked browser helper
npm run test:browser                        # Chromium journeys, WebGL, layouts and offline
npm run pwa && npm run ax                   # install and accessibility-tree audits
ANCESTOR_BROWSER=chromium npm run test:cross-browser # PWA and standalone engine smoke test
ANCESTOR_OLD_ROOT=/path/to/older/app npm run test:upgrade # real prior-source upgrade and offline recovery
npm run audit:deps                          # networked npm audit of both lockfiles
```

The browser and networked dependency audits are separate from `npm run verify`.
The Chromium keyboard suite covers focus, dialogs, selected states and offline
reloads; it is not a substitute for real screen-reader or physical-device testing.
Firefox and WebKit were not run. See `app/README.md` for individual suites and
[app/LAUNCH_REVIEW.md](app/LAUNCH_REVIEW.md) for results, known limitations and
remaining independent reviews.

The current tab’s log can be exported from Me → Data, but an export **does not
include an active workout**. Some recovery warnings offer a separate draft JSON;
that file is not restorable through the normal log import. Check that any download
was saved and keep a separate copy: the local IndexedDB mirror is best effort,
not an independent backup. Close other app tabs before importing or erasing; see
the recovery guidance in `app/README.md`.

## How information is used

Recent logged sleep takes precedence; an explicitly enabled, dated usual-sleep
amount can be used as a lower-confidence fallback. No sleep log is invented.
Training targets follow the saved plan; missing prescriptions, skipped sets,
unequal loads and unknown assistance are not presented as earned progress.
Printed outcomes cover recorded exercises only, not an entire session when its
missing work cannot be reconstructed. These are training heuristics, not medical
measurements or independently reviewed advice.

The v65 training-intelligence work is **partial**. Historical unit ambiguity is
quarantined and several data and workout actions have in-page reviews to reduce
tested cross-tab hazards. Differing drafts with a saved workout's start time are
retained for review; localStorage cannot make these writes atomic. An eligible
person can preview and confirm a one-workout transfer of one planned set from a non-focus-mapped
exercise to a chosen focus exercise. It preserves the saved plan and reviews
chosen versus actual work, but does not establish equal effort, muscle growth or
an optimal dose. Missing or ambiguous history and safety concerns withhold the
option; the exercise map can miss actual muscle involvement. An optional volume
question compares two user-chosen weekly set totals with later eligible same-repetition
load observations and a saved expectation; it does not change the plan or prove
muscle growth, causation, diminishing returns or prediction accuracy. An optional schedule
reflection compares explicitly chosen availability and intention with identifiable
logged training days and recorded shift overlaps. Missing logs are not treated as
missed workouts; it neither assigns dates nor learns a personal schedule. An
active intention can appear in planned-session context without changing safety
advice. A planned session can preview
an explicit one-workout reduced-set option for an entered time budget, without
editing the saved programme. It displays comparable recorded times and later
compares the saved budget with elapsed time, the separately paused workout timer
and logged work. The arithmetic estimate is not validated, and safety advice
comes first. Saved forecasts have a
read-only review that separates later self-assessments, possible matched workouts
and fatigue reports. It withholds ambiguous and closely repeated forecasts, but
these observations do not establish accuracy or measured recovery. Planned
sessions expose more of their actual context and mapped exercise overlap; an optional post-workout
report records whether the planned order was followed. A read-only workout review
compares the saved starting decision with logged work and, when compatible, a
later same-rep result, the next saved suggestion and an explicit fatigue report.
It is not proof of accuracy or cause. The default-off personal response log can
also show a derived interval since recorded primary-muscle work and a separate
soreness report, when the underlying sources are eligible. These are not measured
recovery or an optimal rest period, and the optional lighter-week review likewise
shows observations without changing targets. The read-only frequency and volume views
include an exploratory mathematical shape, not proof of diminishing biological
returns or an optimum. Reports include rolling 30/90-day and calendar
month/quarter views, with optional unit-aware bodyweight alongside—but separate
from—performance and tape measurements. Side observations are not a diagnosis.
Exports can retain copies of optional reports after they are cleared locally.
The app does not fully implement or validate all requested capabilities; forecast
feedback is heuristic, not demonstrated accuracy. See the
[27-item status and limitations](app/INTELLIGENCE_STATUS.md).

## Look at it

```bash
cd app && npm run preview        # http://0.0.0.0:8000, HTTP/1.1 with keep-alive
```

`tools/preview.js` exists instead of `python3 -m http.server` for two reasons
that both showed up as real bugs: Python answers HTTP/1.0 and closes the
connection after every response, which through an HTTPS proxy can leave the
browser waiting on a page it never finishes; and it logs a line per request but
no Host or User-Agent, so when a preview was inert the only evidence was that
`GET /` had arrived once and no sub-resource ever had. The Node server answers
HTTP/1.1 with an exact `Content-Length`, `Cache-Control: no-store`, the right
type for `.webmanifest` and `.glb`, and one log line per request carrying the
host and user agent. If the panel is ever inert again, read that log first: a
document with no sub-resources is a delivery problem, not an app bug.

## The rules it is held to

- **Dark by default, ivory paper on request, one burnt accent.** Burnt is a signal,
  not decoration: primary action, selection, one data series. The palette is
  roles, not hex values; see `app/DESIGN.md` §0.
- **Offline by construction.** No CDN, no remote font, no analytics; the app is
  one file and asks for nothing at runtime.
- **People-free heroes.** Cinematic training textures are paired with original,
  faceless instructional diagrams; the guides are illustrations, not recordings.
- **Free.** No account, no ads, no tiers.

The display face is Barlow Condensed (SIL OFL 1.1), bundled and inlined; the
licence is in `app/fonts/OFL.txt`.
