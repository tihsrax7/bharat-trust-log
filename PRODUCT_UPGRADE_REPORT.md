# Bharat Trust Log product upgrade

31 December 2026 · INCURSION 2027 · GW-4 · Team -0degree · Branch `smit/v2-redesign`

## Judge walkthrough

Open the homepage and choose **Judge mode · 90-second walkthrough**, or open [Judge Mode locally](http://127.0.0.1:8031/judge/). Use **Reset walkthrough** if the shared sandbox already has a story. The 90 seconds are a design target. No human completion-time study has been conducted.

1. Issue the synthetic 7/12 for survey 45/2. The app requests the original QR bytes at issuance.
2. Enter an area such as 1.75 ha, invent a new owner, backdate the office copy by 120 days or delete its row. The clerk QR opens the same sandbox on a second device when the origin is reachable from that device.
3. Read the actual auditor finding. Expand the fingerprints or inspect the inclusion proof. Open **Audit report** and save the PDF or JSON before correcting the record.
4. Review the re-survey. Restore the original office row and sign a separate, linked correction. The default new area is 1.30 ha.
5. Verify the original copy against the signed latest-version proof. The result explains why a genuine first copy is outdated. Open Citizen Check for individual checks, or restart.

[Desktop walkthrough](docs/upgrade/judge-1280.jpg) · [Mobile walkthrough](docs/upgrade/judge-360.jpg) · [Finding](docs/upgrade/finding-360.jpg) · [Corrected history](docs/upgrade/outdated-360.jpg)

## What changed

| Area | Implementation and verification boundary |
| --- | --- |
| Guided demo | The homepage and `/judge/` use the same journey, synthetic sandbox, live polling and existing backend actions. Reset switches this browser to a new sandbox. If the original QR was lost on reload, the final step explicitly requests a QR for the original entry. That proof can carry a later checkpoint. |
| Audit report | Findings in the walkthrough and Auditor link to `/report/`. Browser printing supports A4 PDF. Each report includes a reference, inspection time, available record identifiers, comparison, fingerprints, checkpoint, witness and inclusion results, and a recommended action. The report checks the entry and original fields against the browser’s saved public keys. It does not use keys in the downloaded bundle to establish trust. Office observations and inspection times are attributed to the auditor. Missing data stays unavailable. |
| Verification details | English, Marathi and Hindi results list decoding, fingerprint match, Merkle inclusion, log signature, witness quorum and latest-version proof. Checks record their actual outcomes. A malformed path fails inclusion. A structurally valid path yields a reconstructed root, which needs a valid log signature to authenticate inclusion. An unauthenticated root leaves inclusion unavailable. Later checks that did not run show “Not performed”. |
| Online comparison | The QR has no second fingerprint to compare directly. After a successful offline check the browser separately compares the public entry’s fingerprint and leaf hash to the reconstructed QR values. It sends the public index and record identifier to the existing endpoints. QR fields and salt remain on device. A valid latest proof can establish that the paper is outdated. Retry reuses the scanned payload. |
| Offline readiness | Citizen Check checks the activated worker controlling the page, cached verifier HTML and scripts/styles, the ZXing WASM decoder and matching stored keys. The active worker compares cached bytes with build-time SHA-256 digests. Readiness is conservative because the script check covers all exported JS and CSS. Missing, changed or damaged keys and missing cache entries prevent a ready verdict. First use needs connectivity. |
| Area impact | Supported inputs use integer square metres, including Devanagari digits and up to four decimal places in hectares. The demo and Auditor show signed differences in both units. 1.25 to 1.75 ha is +0.50 ha or +5,000 m². No monetary loss is estimated. |
| Trust | [Trust and limitations](http://127.0.0.1:8031/#trust) explains the proof, paper comparison, signed but stale copies, witness outages, simulated roles, shared hosted infrastructure, Docker process isolation and requirements for independent operation. |
| Performance | The [laboratory](http://127.0.0.1:8031/tests/#benchmark) labels browser and server measurements separately from the dated Python results. Camera acquisition, QR image decoding and total user verification time are explicitly unmeasured. |

[Sample A4 report](docs/upgrade/audit.pdf) · [Matching synthetic JSON evidence](docs/upgrade/audit.json) · [Online breakdown](docs/upgrade/verified-360.jpg) · [Offline breakdown](docs/upgrade/offline-360.jpg)

The PDF is a human-readable summary. It carries no certification or legal admissibility claim. Its JSON snapshot preserves the evidence checked when the report opened. A resolved finding may no longer be available through the live API.

## Measurement scope

The [recorded dataset](results/benchmark.json) is dated 28 December 2026, from Python 3.13.18 on x86_64 with two CPU cores and 100,000 records. The [benchmark code](backend/btl/bench.py) measures different operations.

| Recorded operation | Result | Scope |
| --- | --- | --- |
| Inclusion | 0.019 ms | Median of 300 runs including leaf hashing, path creation and proof checking |
| Complete offline cryptographic verification | 0.327 ms | Median of 300 runs starting with payload bytes, including parsing, inclusion and three signatures |
| Tree construction | 0.328 s | Separate build over encoded entries |
| Latest-version map construction | 2.98 s | Separate index build |

The live benchmark uses random 64-byte entries. A local regression run measured 0.061 s for construction, 0.0047 ms for the median server check over 500 iterations and 0.0143 ms for the browser mean over 300 iterations. Both checks start with a prepared path and leaf hash. The browser also converts the resulting root to hex. The server can reuse results for five seconds. These local timings vary by run and exclude signatures and scanning.

## Test evidence

Local static export served by FastAPI on loopback, Python 3.12.16, Node 26.12.0, Playwright 1.66.1 and axe-core 4.14.1. Tests used the existing synthetic mechanisms.

| Check | Observed result |
| --- | --- |
| Backend pytest | 53 passed. Existing Starlette TestClient deprecation warning |
| Frontend Node tests | 12 passed, including the original seven interoperability tests. Five new cases cover exact arithmetic, check outcomes, key validation, original fields and invalid evidence |
| TypeScript and static build | Both passed. Generated worker listed 45 cached files. Next.js warned about the parent directory lockfile outside the repository |
| Repository checks | Requirements copies match and `git diff --check` passed |
| [Product automation](frontend/tests/product.cjs) | All four scenarios reached the original-copy verdict. All four reports opened with matching observations. The area test used १.७५०१ ha and found +5,001 m². Reset and restart worked |
| Evidence | Chromium produced a single A4 page for the sample. The existing Python checker passed all five checks on the matching download. That CLI uses the bundle’s public keys, so this is an interoperability check only |
| Citizen Check | Six passes for a valid superseded copy online. Offline reload preserved the four local checks. The separate fingerprint comparison and latest proof became unavailable. Reconnection and retry restored the online results without rescanning. Invalid bytes failed decoding and skipped the remaining checks |
| Readiness failure cases | Blocked service worker, deleted verifier HTML, deleted decoder, missing keys and malformed stored keys all prevented readiness. Restoring resources and explicit key replacement recovered the ready state |
| Accessibility | No axe violations for the tested WCAG 2.0 and 2.1 A/AA rules in ten captures at 360 and 1280 px. Keyboard checks covered result and trust disclosures, menu focus return and Escape in a confirmation dialog |
| Responsive regression | Nine existing route states at 360, 390, 430, 768, 1024, 1280, 1440 and 1920 px produced 72 captures without document-level horizontal overflow. The new product captures also passed the overflow check |
| Workspaces and print | Issued all four document types, checked Marathi registrar lookup, opened auditor evidence, tested witness loss and recovery, joined the clerk from another page and detected +10,001 m². A forged paper display showed 1.75 while the QR returned 1.25 |
| Scanner and offline comparison | Verified QR image upload and a virtual Chromium camera feed offline, the missing-key case, camera fallback, all three language controls and two conflicting signed histories |
| Laboratory | 18 scenarios ran. 13 detected with proof, 5 flagged for review, 0 missed. The same-database baseline missed all 8 applicable cases |

### Reproduction

From the repository root with the existing project dependencies installed, run the following commands.

```sh
cmp requirements.txt backend/requirements.txt
(cd backend && .venv/bin/python -m pytest -q)
(cd frontend && npm test && npm run typecheck && npm run build)
(cd backend && .venv/bin/python -m btl.check_evidence ../docs/upgrade/audit.json)
(cd backend && .venv/bin/python -m uvicorn btl.api:app --port 8031)
```

For the new browser suite, use a second terminal. Browser tooling is isolated from the application dependencies. The optional artifacts directory receives screenshots, JSON and a PDF.

```sh
tools_dir=$(mktemp -d)
npm install --prefix "$tools_dir" playwright@1.66.1 axe-core@4.14.1
"$tools_dir/node_modules/.bin/playwright" install chromium
NODE_PATH="$tools_dir/node_modules" BTL_ARTIFACTS="$tools_dir/output" node frontend/tests/product.cjs
```

## Limitations and remaining work

- Rehearse with a physical phone and a laptop on a mutually reachable origin. A loopback QR points to the scanning device itself. Chromium automation used a second page and a virtual camera. Test camera focus, print quality, mobile Safari, Android and assistive technologies on hardware.
- Check the walkthrough duration with first-time judges. Validate translations with native speakers and test the report on a physical printer. Browser print settings and long fields can change pagination.
- Readiness describes the last check. Browser storage can be evicted later. Camera permission and physical camera quality are outside that check. The current public keys are saved on first use. An offline checkpoint cannot establish freshness.
- Before any real deployment, separate witness operators and key custody, distribute trusted public keys, add staff authentication, and review privacy, monitoring and recovery. The hosted prototype shares infrastructure, and Docker separation alone does not establish independent control.

No backend, signing key, cryptographic protocol, production configuration or application dependency changes were made for this upgrade. No push, merge or deployment was performed.
