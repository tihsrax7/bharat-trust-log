# Bharat Trust Log UI redesign

31 December 2026 · INCURSION 2027, Glass Wall GW-4 · Team -0degree, NMIMS Shirpur
Local branch `smit/v2-redesign` · Student prototype · Synthetic data only

[Desktop overview](docs/redesign/after/hero-1440.jpg) · [Detection](docs/redesign/after/detect-1440.jpg) · [Offline Marathi](docs/redesign/after/offline-mr-390.jpg) · [Selected screenshots](docs/redesign/)

## 1. Initial audit

I read the README, inspected the route layouts, components, styles, TypeScript verifier, test workflow, export and service-worker scripts, and traced the API, issuing, witnessing, audit, evidence, and latest-version paths. No repository-specific AGENTS.md was present. I ran the original app locally and captured all eight pages plus the missing-page screen at 1440 and 390 CSS pixels.

The original app already had a substantial working verification system. The home page put a diagram ahead of the changed values, and the issue action moved between two locations depending on scroll. The change screen buried the phone handoff farther down the page. The timeline placed an unsigned edit after all signed versions. The old comparison underlined every character after the first difference and rounded the displayed difference to two decimals. The server accepts four.

The citizen result mixed QR authenticity and version status. A failed latest-version request could be described as a disconnected phone, and missing first-use keys could leave the loading indicator running. On mobile the auditor had long tables between the findings and key controls. The test screen needed a clearer distinction between a fresh browser measurement and recorded Python results.

**Pre-existing test results.** The original backend passed 53 tests with one Starlette TestClient deprecation warning about httpx. All seven original frontend tests passed, and the baseline static build passed. Next warned that it ignored a parent-directory package lock outside this repository. The first dependency installation hit sandbox DNS restrictions. Installation succeeded with network access. No baseline test failures were observed.

## 2. Design decisions

- An original folded record with connected verification points identifies the app. The header labels the student prototype and synthetic data. Public Sans, Newsreader and Noto Sans Devanagari are bundled locally. The interface uses dark green ink, white surfaces, warm paper, restrained amber warnings, foreground labels and consistent SVG strokes.
- The panoramic illustration places the sample in rural Maharashtra. The sample switch compares 1.25 ha with 1.75 ha locally. The separate four-step walkthrough calls the real sandbox API. The sample remains illustrative when a visitor changes their own sandbox.
- The demo keeps a document in view, shows the witness threshold and print availability, and links directly to phone editing. Differences use grapheme alignment and show signed square metres. The incident sits beside the affected version in the history. It comes from browser memory and has no signed version number.
- The village survey still depicts the tree. Its inspector fetches the requested public entry and inclusion path, checks the signed checkpoint with existing verifier functions and compares the reconstructed root. A pending entry outside the trusted checkpoint is identified explicitly.
- The verifier separates device connectivity, the QR verdict, latest-version availability, and the instruction to compare every printed value. An unavailable network request leaves a valid offline verdict intact. A new QR fragment on an open verifier starts a fresh check. Stale responses cannot replace a later scan.
- The issuing office has validation, a review dialog and signing feedback. The registrar displays the witnessed result alongside history on wide screens. The auditor has jump links, reviewable patterns, witness availability and evidence. The laboratory separates live measurements from the recorded benchmark and explains timing and caching.
- Native form labels, dialogs, focus indicators, skip navigation, reduced motion, status text, responsive table labels and wrapping hashes support keyboard and small-screen use.

## 3. Files changed

| Area | Paths under frontend |
| --- | --- |
| Layout, typography, responsive and print styles | `app/layout.tsx`, `app/globals.css`, `app/overview.css`, `app/workspaces.css` |
| Routes | `app/page.tsx`, `app/not-found.tsx`, and `app/{office,registrar,auditor,tests,print,verify,clerk}/page.tsx` |
| Shared elements | `components/{Top,Mark,Icon,Confirm,Scanner,PhoneCode}.tsx` |
| Walkthrough and survey | `components/{Overview,Journey,SurveySheet,LogIndex,Proof}.tsx` |
| Labels, display precision, history and response types | `lib/{words,story,api}.ts` |
| Offline assets and identity | `public/shivpur.jpg`, `public/icon.svg`, `public/icon-192.png`, `public/icon-512.png`, `public/manifest.webmanifest` |

The report and local screenshots are in `UI_REDESIGN_REPORT.md` and `docs/redesign/`. Playwright and browser automation scripts were kept in a temporary directory. No package dependencies or lockfiles changed.

## 4. Functionality preserved

The app continues to use the original FastAPI endpoints, synthetic worlds, two-officer issuance, append-only log, signed checkpoints, witness controls, offline QR verification, registrar proof, linked corrections, evidence downloads, public monitor, correction rules, officer key controls, split-view demonstration, simulated SMS, laboratory and 100,000-entry benchmark. English, Hindi, Marathi and device-dependent speech synthesis remain available. The bilingual sample paper retains its QR quiet zone, sample stamp and printed-area forgery control.

The backend, cryptographic algorithms, `frontend/lib/btl.ts`, record encoding, QR format, tests, signing configuration, environment, service-worker generator and production configuration were left unchanged. The ordinary local server startup initialized its own ignored development data. No push, merge or deployment was performed.

## 5. Validation

| Check | Result |
| --- | --- |
| Backend, `cd backend && .venv/bin/python -m pytest -q` | 53 passed. Same dependency warning as baseline |
| Frontend, `cd frontend && npm test` | 7 passed, including Python interoperability, rejected records, latest-version and split-view fixtures |
| `npm run typecheck` | Passed |
| `npm run build` | Passed. Static export completed, 42 files included by the generated service worker. Same parent-lock warning as baseline |
| `git diff --check` | Passed |
| Browser matrix | Chromium on the local FastAPI static export. Eight application routes plus missing page at 360, 390, 430, 768, 1024, 1280, 1440 and 1920 px. No document-level horizontal overflow found in the 72 final captures |
| Primary journey | Issued 45/2 at 1.25 ha, changed it to 1.75, detected +0.50 ha and +5,000 m², downloaded JSON, inspected inclusion, restored and corrected to 1.30, looked up version 2, selected version 1 and observed the outdated warning |
| Evidence | `python -m btl.check_evidence` passed all five checks against the downloaded file. The tool uses the public keys in the file. Independent key provenance was outside this check |
| Clerk and witnesses | Switched off two witnesses, saw pending status, switched one back on and recovered print availability. A second browser page joined the same sandbox, entered २.२५०१ ha, and the main screen reported +10,001 m² |
| Workspaces | Confirmed issuance of land, RTI application, RTI reply and certificate. Looked up ४५/२, expanded auditor evidence and activity, and opened and cancelled the key dialog. Verified Escape and menu focus return |
| Paper and offline | One A4 PDF page for the sample. Changing only the paper showed 1.75 while the QR returned 1.25. Verified the superseded QR online, then verified the captured QR image offline after a reload. Checked all three languages and missing-key and invalid-format messages |
| Camera | Full Chromium decoded a video feed made from the actual printed QR screenshot through its virtual camera offline. The headless shell lacked camera support and showed the fallback. No physical phone was used |
| Split view | Generated both conflicting checkpoints through the live demo and uploaded both QR images in offline comparison mode. The verifier reported two signed histories |
| Live laboratory | All 18 scenarios ran. 13 detected with proof, 5 for human review, 0 missed. The same-database comparison missed 8 of 8 applicable cases |
| Performance | One local 100,000-entry run took 0.061 s for tree construction. The browser showed 0.01 ms per proof averaged over 300 checks, with 17 hashes and 544 bytes. This excludes signatures, camera and decoding. The separate recorded full offline measurement is 0.327 ms in [benchmark.json](results/benchmark.json) |

## 6. Screenshots and visual observations

[Before](docs/redesign/before/) and [after](docs/redesign/after/) contain full-page views and selected states. Each filename ends with its CSS viewport width. The overview and registrar may show different points in a sandbox because issuance occurs during the walkthrough.

| View | Original | Redesigned |
| --- | --- | --- |
| Overview | [Desktop](docs/redesign/before/overview-1440.jpg) | [Desktop](docs/redesign/after/hero-1440.jpg) · [Mobile](docs/redesign/after/overview-390.jpg) |
| Document and correction | [Starting point](docs/redesign/before/overview-390.jpg) | [Change](docs/redesign/after/change-1440.jpg) · [Detect](docs/redesign/after/detect-1440.jpg) · [Correction](docs/redesign/after/correct-1440.jpg) · [History](docs/redesign/after/history-1440.jpg) |
| Citizen | [Mobile](docs/redesign/before/verify-390.jpg) | [Scanner](docs/redesign/after/scanner-360.jpg) · [Hindi](docs/redesign/after/offline-hi-390.jpg) · [Outdated QR](docs/redesign/after/old-qr-390.jpg) · [Conflict](docs/redesign/after/conflict-390.jpg) |
| Office | [Desktop](docs/redesign/before/office-1440.jpg) | [Desktop](docs/redesign/after/office-1440.jpg) · [Confirmation](docs/redesign/after/review-land-360.jpg) |
| Registrar | [Desktop](docs/redesign/before/registrar-1440.jpg) | [Outdated](docs/redesign/after/outdated-1440.jpg) · [Marathi digits](docs/redesign/after/marathi-360.jpg) |
| Auditor | [Mobile](docs/redesign/before/auditor-390.jpg) | [Workspace](docs/redesign/after/auditor-1440.jpg) · [Evidence](docs/redesign/after/evidence-360.jpg) · [Proof details](docs/redesign/after/path-360.jpg) |
| Tests | [Desktop](docs/redesign/before/tests-1440.jpg) | [Results](docs/redesign/after/lab-1280.jpg) · [Mobile](docs/redesign/after/lab-360.jpg) |
| Paper | [Original](docs/redesign/before/print-1440.jpg) | [Redesigned](docs/redesign/after/print-1440.jpg) |

Review caught an abrupt background boundary, oversized scanner icons, and mobile record cells that ran labels together. The final captures show a continuous landscape, readable camera and image controls, and separated mobile table fields. A 360 px inspection also checked long proof hashes and the four-decimal area input.

## 7. Remaining issues

- These are browser viewport checks. Physical paper contrast, camera focus, real mobile browser storage policies, installed speech voices, spoken pronunciation and screen-reader navigation still need device testing.
- Desktop Chromium camera simulation used a clean digital sample. A localhost handoff QR points back to the scanning device. Cross-device demos need a reachable host and a secure context for camera access.
- Browser connectivity indicates device network status. The separate latest-version result reports actual lookup success. The first verifier visit still needs online access to acquire public keys.
- The incident timeline remembers the most recent observed change per sandbox in browser storage. Resetting or changing browsers can remove that context. Save evidence before restoring a row.
- The prototype retains the README trust and legal limitations, including co-hosted witnesses and the possibility of a stale signed checkpoint.

## 8. Recommended next steps

1. Rehearse with a physical A4 sample, a second phone and airplane mode after an online first visit. Confirm readable QR capture, speech and the before-and-after correction story.
2. Check Safari and Android accessibility services with Marathi and Hindi voices, large text and camera permissions denied.
3. Consider adding the browser journey to CI and addressing the existing Starlette warning in a separate dependency review.

## Illustration provenance

The built-in image generation tool created the original panorama. The local web asset is [frontend/public/shivpur.jpg](frontend/public/shivpur.jpg). The logo, controls, comparison, survey and document remain code or SVG. No image generation runs in the product.

<details>
<summary>Final illustration prompt</summary>

A beautiful very wide and shallow panoramic hand-engraved landscape illustration for a civil land records site. Flat artwork only, no text, no mockup. Indian rural farmland in Maharashtra, the basalt mesas of the Western Ghats in the background, a small village with white houses, little tiled roofs, banyan trees and a water tower to the far right, lush patchwork fields of finely etched crop rows sweeping towards the horizon, a winding irrigation canal. Refined banknote intaglio fine line illustration on warm ivory paper, monochrome muted jade green inks with mint green washes and very sparing warm ochre ink on a few fields, crisp intricate and elegant thin linework, detailed vintage cartography style. Extra wide landscape aspect ratio 3:1. The horizon is very low. Leave the entire upper 55 percent empty warm off-white sky. All landscape elements restricted to the bottom 45 percent. Hills much lower on the left than on the right. Full bleed to left, bottom and right edges. No lettering, no border, no people or official symbols.

</details>
