# Final QA · Bharat Trust Log

**31 December 2026 · INCURSION 2027 GW-4 · smit/v2-redesign**

**Decision** — Ready for a local, synthetic-data laptop demonstration. No blocking defect remains in the exercised journeys. Before relying on a physical handoff, verify the actual devices, printed paper and a shared HTTPS origin. The local working tree was tested. No push, merge, deployment, production configuration, signing key or protocol change occurred.

I reviewed the [README](README.md), [UI redesign report](UI_REDESIGN_REPORT.md), [product upgrade report](PRODUCT_UPGRADE_REPORT.md), frontend, API, witness and monitor code, benchmark implementation and recorded output. Earlier reports describe earlier test runs. This assessment uses a rebuilt static export served by FastAPI.

## 1. Engineering results

| Check | Result and comparison |
| --- | --- |
| Backend pytest | **53 passed**, zero failures. Same 53 as the original report. Existing Starlette warning about TestClient using httpx |
| Frontend npm test | **12 passed**, zero failures. All seven original tests plus five from the product upgrade covering decimal arithmetic, partial verification results, trust validation and two evidence cases |
| TypeScript | Final `npm run typecheck` passed. An intermediate JSX edit during QA failed typecheck and was corrected before browser reruns |
| Production build | Passed. Static export includes Judge Mode and report. Worker manifest contains 45 files. Next.js ignored an unrelated parent lockfile outside the repository |
| Docker | Original and post-fix `docker build -t bharat-trust-log:local-qa .` passed on Docker Desktop, Linux arm64. Final local image manifest list starts with `d2e7401ca0cb`. No registry push |
| Startup | Uvicorn on `127.0.0.1:8031` returned HTTP 200 and `{"ok":true}` from `/api/health`. Browsers used this server and its existing synthetic API |
| Consistency | Root and backend requirements files agree. `git diff --check` passed. The backend, protocol implementation and production settings received no QA edits |

Browser acceptance runs are separate from the 65 unit and integration tests. The new [cross-engine journey](frontend/tests/journeys.cjs) and additional [product regression cases](frontend/tests/product.cjs) do not inflate the npm count.

## 2. Reproduced defects and corrections

| Finding | Correction and retest |
| --- | --- |
| **High** · With two witnesses down, the guided edit ran before an original was available. Once a witness returned, restore could not reconstruct the row and correction failed. | The interactive demo, Judge Mode and clerk now wait for the target entry to be covered by a trusted checkpoint. Re-enabled a witness, edited from a second page, restored, corrected and verified the old copy. This UI guard cannot reconstruct an original already lost before an audit. |
| **High** · An expired clerk link created a fresh unrelated sandbox, silently replacing the browser’s active sandbox. | Explicit missing sandbox IDs now produce an error. The clerk explains how to rejoin. A failed join preserved the prior sandbox ID. A normal first visit still creates a new sandbox. |
| **Medium** · A newly logged backdated sample was labelled “Does not match” in recent records despite being a timing flag. The entry list also conflated review flags with changed rows. | Office and index distinguish review, pending and mismatched records. Tested the new late-entry scenario separately from changing an existing date. |
| **Medium** · Paper forgery rounded a four-place area. A test starting at 0.8001 ha produced 1.30 ha. | The display now uses integer square metres and produces 1.3001 ha. The QR remains unchanged. All three engines passed. |
| **Accessibility** · Visible “Print copy” and “Reason” labels were missing from accessible names. | Both names now include their visible text and identify the entry or scenario. Rechecked with axe-core. English translations in the bilingual paper table also have an explicit language. |
| **Print** · The rotated SAMPLE stamp extended about 0.91 CSS pixels past the print boundary in Chromium and WebKit. | Rotation is removed in print media only. Four sample papers and the report produced no horizontal overflow and each fit one A4 page in Chromium. |
| **Accuracy** · Some screens implied unconditional freshness, private sandbox fields, independent hosted witnesses or authentication of the selected paper by registrar lookup. | Scoped freshness to the signed checkpoint, included the year, clarified which fields are server supplied, checked the registrar checkpoint’s sandbox origin, and disclosed the shared witness process and sandbox access. The missing-record action now leads to the sample demo without promising to issue the queried survey. |

Additional hardening handles unavailable clipboard access and disables an empty clerk owner submission. Clipboard restrictions on physical browsers were not separately exercised. No changes were made to the visual design system.

## 3. End-to-end observations

| Journey | Observed behavior |
| --- | --- |
| First visit | A clean browser received its own sample log. The local illustrative switch changed the comparison. Judge Mode and the interactive demo reached the live issue action. The skip link focused main content. |
| Issue and inspect | The sample began at 1.25 ha, survey 45/2. The browser reported inclusion using six sibling hashes and three witness signatures on this seeded tree. The paper and QR showed version 1. |
| Paper comparison | The simulated display edit showed 1.75 while the original QR still returned 1.25. The four-place case passed separately. |
| Office edit | 1.25 → 1.75 showed +0.50 ha and +5,000 m². Input 1.25001 was blocked. The guided Marathi input १.७५०१ produced +5,001 m². Clerk input २.२५०१ produced +10,001 m². |
| Evidence and report | JSON was downloaded before restoration. Chromium and WebKit downloads and the report snapshot passed all five Python checker steps. This establishes compatibility with the bundled keys. Independent provenance of those keys was outside the test. |
| Restore and correct | **Only restore the original** returned the sample to 1.25. A separate correction recorded 1.30 as version 2. Judge Mode also completed combined restore and correction for area, owner, backdating and deletion. Reports opened for all four. |
| Old paper and registrar | The initial QR remained valid and the signed map pointed to version 2. Lookup with ४५/२ returned 1.30. Selecting version 1 showed the old-copy warning. An unknown survey cleared previous facts and showed an error. |
| Issuing office | Issued a separate land extract, RTI application, RTI reply and certificate. Opened paper views for all four. The office review dialog responded to Escape. |
| Witnesses and sandbox | Two unavailable witnesses produced a pending entry. One returning witness restored the threshold. Reset and restart created fresh walkthroughs. Two pages shared a clerk edit. Invalid explicit links produced the new error. |
| Language and invalid input | Hindi, Marathi and English updated the page language, labels and message text. An invalid QR payload failed decoding and showed five checks as not performed. Camera fallback and a missing-key first visit were exercised. |
| Consistency | The synthetic split-view scenario supplied two QR images. Offline comparison identified two conflicting signed histories. |
| Presentation | A Chromium rehearsal followed the [script](DEMO_SCRIPT.md) from the homepage through the proof, evidence, correction, old QR, offline reload, retry, registrar and benchmark. Automation established control availability and order. Speaker timing remains unmeasured. |

**Artifacts from this QA run** · [Original land paper](docs/qa/land.pdf) · [Audit PDF](docs/qa/audit.pdf) · [Evidence JSON](docs/qa/evidence.json) · [Hindi](docs/qa/hi.jpg) · [Marathi](docs/qa/mr.jpg) · [Offline upload](docs/qa/offline.jpg). The sample sandbox may expire. Use fresh output for a live latest-version demonstration.

## 4. Browser, offline and accessibility coverage

| Engine | Environment | Result |
| --- | --- | --- |
| Chromium 161.0.8219.4 | macOS arm64, Playwright 1.66.1 | Passed cross-engine and product suites, PDFs, simulated camera and additional responsive checks |
| WebKit 27.2 | macOS arm64, Playwright 1.66.1 | Passed cross-engine journey, print-media layout and offline recovery |
| Firefox 146.0.1 | Linux arm64 Docker, Playwright 1.58.2 | Passed cross-engine journey, print-media layout and offline recovery through a loopback relay to the same FastAPI service |

The installed macOS Firefox 162 build failed to locate a profile. A second macOS build stalled before page launch. Those native attempts yielded no app verdict. The isolated Linux runner completed the Firefox coverage. Early automation iterations also needed a visible desktop navigation selector, a wait for reset completion and Option-Tab for WebKit links. Those were test-runner issues.

### Offline protocol followed on each engine

1. Opened Citizen Check online and confirmed an activated controller at `/sw.js`. The cache contained 45 resources including the verification page, 24 JavaScript files and the ZXing WASM reader. Local storage contained the trust object including three witness keys. The app reported **Offline ready**.
2. Disabled the entire browser context’s network, reloaded `/verify/`, then uploaded a PNG captured from the original sample’s actual QR. The details showed 1.25 ha. The offline notice distinguished the signed checkpoint from later changes. Latest retrieval was unavailable.
3. Restored networking and clicked **Retry latest version**. The original copy was marked out of date and version 2 was requested without another scan.
4. In Chromium, checked the six individual online passes, four offline passes and two unavailable network checks. Blocking the worker, evicting the verifier HTML or decoder, deleting keys or corrupting saved trust all prevented a ready result. Restoring the resources and explicit key recovery worked.

These checks use browser simulation. The virtual camera used a digital QR feed. No physical Android or iOS handset was tested.

### Layout and accessibility

- The cross-engine run covered 1440 px desktop, 768 px tablet, 390 px citizen and 360 px auditor and lab views. A separate Chromium sweep covered nine route states at 360, 390, 430, 768, 1024, 1280, 1440 and 1920 px. None of the 72 final captures showed document-level horizontal overflow.
- Axe-core 4.14.1 checked the selected WCAG 2.0/2.1 A and AA rules across ten product captures, additional office, auditor, lab and language states, and the registrar in each engine. No violations were reported in the final tested states. This is partial automated coverage.
- Verified the 3 px visible skip-link focus ring, movement to main content, keyboard disclosures, Escape, menu focus return and reduced-motion button transitions. Reviewed Devanagari rendering on mobile. Hindi and Marathi results fit without observed clipping. Native linguistic review and assistive technology testing remain open.
- Chromium produced single-page A4 PDFs for the sample land paper, two RTI forms, certificate and report. Firefox and WebKit used print CSS emulation only. Long custom content, physical printers and native print dialogs remain untested.

## 5. Performance and claims audit

The [benchmark source](backend/btl/bench.py) and [recorded JSON](results/benchmark.json) agree with the dated results displayed by the app. The README now names the exact workload, machine and exclusions. The 28 December 2026 Python 3.13.18 run used x86_64 and two CPU cores. It recorded 0.328 s to build the tree, 2.98 s for the latest map, 0.019 ms for hashing a leaf, constructing its path and checking inclusion, and 0.327 ms for offline payload verification. Both checks are medians over 300 runs. The payload was 1,159 bytes.

| Local 100,000-entry run | Server tree | Server proof median | Browser proof mean |
| --- | --- | --- | --- |
| Chromium | 0.061 s | 0.0048 ms | 0.0147 ms |
| WebKit | 0.061 s | 0.0048 ms | 0.0133 ms |
| Firefox | 0.060 s | 0.0049 ms | 0.0433 ms |

These are observations from individual runs, unsuitable for browser rankings. The live server may reuse results for five seconds. It builds over random 64-byte inputs. The proof comprises 17 hashes and 544 bytes. Checking starts with a prepared hash and path, repeated 500 times on the server and 300 times in the browser. The recorded offline check starts with binary payload bytes. **Camera acquisition, QR image decoding, full user time, concurrent throughput and nationwide capacity are unmeasured.** The historical dataset was inspected and left intact.

All three runs of the scripted laboratory displayed 13 detections with proof, five review flags, zero misses and eight of eight applicable baseline misses. These counts describe a defined suite and a same-database comparison chain. They do not imply a detection rate for unseen attacks.

## 6. Hackathon evaluation

| Criterion | Assessment | Most important missing evidence |
| --- | --- | --- |
| Functionality | Strong core walkthrough with a preserved original, linked correction and separate freshness result | Real paper-to-camera round trip |
| Innovation | Distinctive combination of existing transparency methods, local-script search and citizen paper checks | Comparative field study against actual registry workflows |
| Technical implementation | Separate Python and TypeScript implementations, interoperability fixtures and inspectable evidence | Independent key distribution, operational review and external audit |
| Scalability | Strong narrow proof timing. The demo scans rows, sends full lists and serializes each sandbox | Concurrent ingestion, storage growth, restart and tail latency under load |
| Feasibility | Reproducible local app and Docker build. Shared infrastructure simplifies demonstration | Separate operators, protected keys, staff authentication and agency integration |
| Social impact | Exact square metres and multilingual results make a discrepancy understandable | Citizen comprehension, dispute outcomes and false-review rates |
| User experience | Clear correction path and retry without rescanning | Native-language, screen-reader, low-end device and poor-connectivity trials |
| Demonstration quality | Repeatable controls, exportable evidence, documented failure modes and a tested sequence | Timed delivery by a first-time presenter on the actual venue equipment |

## 7. Reproduce and finish

Follow the [README](README.md) for dependencies. Run from the repository root. The local run used Python 3.12.16 and Node 26.12.0.

```sh
cmp requirements.txt backend/requirements.txt
(cd backend && .venv/bin/python -m pytest -q)
(cd frontend && npm test && npm run typecheck && npm run build)
docker build -t bharat-trust-log:local-qa .
(cd backend && .venv/bin/python -m btl.check_evidence ../docs/qa/evidence.json)
(cd backend && .venv/bin/python -m uvicorn btl.api:app --port 8031)
```

In a second terminal run the browser scripts with isolated dependencies. The generic commands below assume the engines launch on the test host. The Firefox fallback used a Linux container with Playwright 1.58.2 and a container-local relay from 127.0.0.1:8031 to host.docker.internal:8031.

```sh
tools_dir=$(mktemp -d)
npm install --prefix "$tools_dir" playwright@1.66.1 axe-core@4.14.1
"$tools_dir/node_modules/.bin/playwright" install chromium webkit firefox
export NODE_PATH="$tools_dir/node_modules"
export BTL_ARTIFACTS="$tools_dir/results"
node frontend/tests/product.cjs
for engine in chromium webkit firefox; do
  node frontend/tests/journeys.cjs "$engine" || exit 1
done
```

The wider viewport sweep, camera feed, split-view UI and timed-script navigation were additional local checks outside these two repository scripts. Remaining work is tracked in [SUBMISSION_CHECKLIST.md](SUBMISSION_CHECKLIST.md). No physical phone, staff identity integration, live SMS, independent witness infrastructure, production database, multi-service Compose rollout, public deployment, event portal or formal certification was tested. The application Docker image was built. The application under browser test ran directly under Uvicorn.
