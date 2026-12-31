# Bharat Trust Log

**A clerk changes a 7/12 land extract from 1.25 to 1.75 hectares. Can the holder show what was originally recorded?**

Bharat Trust Log uses a witnessed, append-only log to check synthetic 7/12 extracts, RTI applications and replies, and certificates. In the example above the auditor can show the verified original alongside the reported office value, a difference of **5,000 m²**. A genuine paper QR can also become outdated after a linked correction.

Team **-0degree**, SVKM’s NMIMS MPSTME, Shirpur · INCURSION 2027 · Glass Wall · GW-4

> Student prototype. Use invented data only. The three hosted witness roles share a server and a key seed. Staff actions and SMS alerts are simulated. Anyone with a sandbox link can inspect and change its synthetic data.

[Four-minute demo](DEMO_SCRIPT.md) · [Judge FAQ](JUDGE_FAQ.md) · [Final QA](FINAL_QA_REPORT.md) · [Submission checklist](SUBMISSION_CHECKLIST.md)

[Existing hosted demo](https://bharat-trust-log.vercel.app) · The changes in this working tree were validated locally. The hosted version may differ.

![Judge Mode with a scenario selector and the second-device clerk QR](docs/upgrade/judge-1280.jpg)

## Try it

1. Open the homepage and choose **Judge mode · 90-second walkthrough**. This is a pacing target. Use **Reset walkthrough** and **Reset demo** if you need a fresh sandbox.
2. Choose **Issue sample 7/12** for survey 45/2. Leave **Change the area** selected and enter 1.75, or try a different owner, backdating or deletion. Choose **Simulate office edit**. The phone QR opens the clerk on the same sandbox.
3. Review the actual finding. Use **Inspect proof**, **Audit report** and **Download evidence** before restoring. [Example A4 PDF](docs/upgrade/audit.pdf) · [JSON evidence](docs/upgrade/audit.json).
4. Choose **Review correction**, then **Restore and record correction** to restore the office copy and add a 1.30 ha re-survey as version 2. Choose **Verify original copy**, then **See the citizen’s result**.
5. In **Workspaces → Registrar**, look up `४५/२` in वडगाव and select version 1. The signed index points to version 2. Use **Testing & benchmarks** for the 18 synthetic scenarios and the live inclusion benchmark.

The homepage sample switch is illustrative. **Interactive demo** uses the same backend sandbox as Judge Mode and adds paper printing, witness controls and the public tree. Each plot represents an entry and its enclosing boundaries follow the Merkle tree. **Workspaces** also contains the issuing office and auditor. On small screens open **Menu**.

## Check a paper offline

Open **Verify document** online and wait for **Offline ready**. Expand the indicator to check the controlling worker, cached application, QR decoder and saved public keys. On the same browser, disconnect, reload `/verify/`, then use **Scan with camera** or **Upload QR image** on a printed record QR. Compare every field yourself. Reconnect and choose **Retry latest version**.

The clerk QR is a web link. The paper QR contains record data, a salt, an inclusion path and checkpoint signatures. Treat the paper, QR, evidence JSON and report as sensitive even when only showing invented examples. The app’s direct QR link also carries those bytes in a URL fragment.

## Run it

Use Python 3.12 or 3.13 and a current Node.js 22 LTS patch or newer with TypeScript stripping support for the test command. The local QA run used Python 3.12.16 and Node 26.12.0.

```bash
git clone https://github.com/tihsrax7/bharat-trust-log.git
cd bharat-trust-log

# 1. Build the screens
cd frontend
npm ci
npm run build

# 2. Start the server
cd ../backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn btl.api:app --port 8000
```

Open <http://127.0.0.1:8000>. The ordinary local server saves a development seed in ignored `backend/data` on first use. Keep that seed stable. Rebuild the frontend and restart the API after changing the exported pages. Use port 8031 for the browser test scripts.

**With Docker:** `docker build -t trustlog . && docker run -p 8000:8000 trustlog`

**Full set-up**, with Postgres and three witnesses as separate processes, each with its own storage:

```bash
export BTL_KEY_SEED=$(openssl rand -hex 32)
docker compose up --build
```

**Phone rehearsal.** Camera and offline setup need a secure context. A laptop loopback URL resolves to the phone itself when scanned there. Use an already approved HTTPS origin reachable from both devices for the handoff. Confirm the build and keys before printing.

**Hosting assumptions.** The repository includes Vercel routing. The hosted setup expects a persistent Postgres database and a stable secret seed. The local Docker command builds a single-server prototype. Docker Compose runs separate witness processes with their own storage under common administration and a shared seed. This does not demonstrate operational independence.

## How it works

```mermaid
flowchart LR
  subgraph Office[Issuing office, synthetic]
    I[Issuer: 2 officers sign] --> D[(Department database)]
  end
  subgraph Log[Public log]
    L[Append-only Merkle tree] --> C[Signed checkpoint and latest-version map]
  end
  subgraph W[Simulated witness roles]
    W1[Information commission]
    W2[University]
    W3[Newspaper]
  end
  I -- salted fingerprint --> L
  C --> W
  W -- co-signatures, 2 of 3 --> C
  C -- proof inside the QR --> P[Citizen's phone, offline]
  D -. read only .-> A[Auditor]
  C --> A
  C --> R[Registrar: is this the newest version?]
```

| Part | What it does | Code |
|---|---|---|
| Merkle tree | RFC 6962 tree, RFC 9162 proof checks | `backend/btl/core/merkle.py` |
| Records | Same bytes on every device: Unicode NFC, Devanagari digits, `४५/२` = `45-2` = `45/2` | `backend/btl/core/encoding.py` |
| Checkpoints | C2SP signed notes and witness co-signatures | `backend/btl/core/notes.py` |
| Latest-version map | Sparse Merkle map of record IDs to latest entries at a signed checkpoint | `backend/btl/core/latest.py` |
| Offline QR | Record, salt, proof and co-signed checkpoint in one code | `backend/btl/core/qr.py` |
| Witness | Replays every new entry before signing, refuses rewrites, keeps evidence | `backend/btl/witness.py` |
| Auditor and public monitor | Compares rows with witnessed entries and checks recent publication | `backend/btl/monitor.py` |
| Radar | Unusual correction patterns, with the rule and limit shown | `backend/btl/radar.py` |
| Phone verifier | A second, separate implementation in TypeScript | `frontend/lib/btl.ts` |
| Evidence checker | Checks an evidence file without the server: `python -m btl.check_evidence file.json` | `backend/btl/check_evidence.py` |

**Stack:** Python, FastAPI, SQLAlchemy, SQLite or Postgres, Next.js, React, TypeScript, SHA-256, Ed25519.

## GW-4 evidence

| Capability | Demonstration |
|---|---|
| Issue and check inclusion | Interactive demo → Issue sample 7/12 → View inclusion proof |
| Detect office changes, deletions and backdating | Judge Mode → Choose a scenario → Simulate office edit → Audit report |
| Preserve a linked correction | Review correction → Restore and record correction → Verify original copy |
| Offline paper and multilingual access | Verify document, in English, Marathi or Hindi |
| Witness failure and split views | Interactive demo → Simulation controls, or Other scenarios → Show two different histories → Compare two phones |
| Officer key events | Auditor → Officer keys. The synthetic controls change key status. Production rotation and independent custody remain future work |
| Scale experiment | Testing & benchmarks → Build a 1,00,000 record tree now |

## Performance and test results

[Recorded measurements](results/benchmark.json) from 28 December 2026, Python 3.13.18, x86_64, two CPU cores, 100,000 synthetic entries. See [measurement code](backend/btl/bench.py).

| Operation | Recorded result |
|---|---|
| Tree construction over encoded entries | 0.328 s |
| Latest-version map construction | 2.98 s |
| Hash leaf, generate path and check inclusion | 0.019 ms median over 300 runs |
| Parse payload, reconstruct root, check log and two witness signatures | 0.327 ms median over 300 runs |
| Inclusion path | 17 hashes, 544 bytes |
| Binary QR payload including two officer signatures | 1,159 bytes |
| Recompute the comparison hash chain | 0.197 s |

The live run builds a tree of random 64-byte entries. It checks a precomputed inclusion path in the browser and server. The browser reports a mean over 300 checks, the server a median over 500. Results may be reused by the server for five seconds. No camera, QR image decoding, total user time or production throughput measurement is available.

The local scripted run produced 13 detections, five review flags and zero misses in 18 defined scenarios. The same-database hash chain missed eight of eight applicable cases under a rewrite-capable insider. These counts apply to the selected scenarios only.

### Reproduce tests from the repository root

```bash
(cd backend && .venv/bin/python -m pip install pytest && .venv/bin/python -m pytest -q)
(cd frontend && npm test && npm run typecheck && npm run build)
(cd backend && .venv/bin/python -m btl.check_evidence ../docs/upgrade/audit.json)
```

The backend has 53 tests. The frontend has seven original interoperability tests plus five tests for arithmetic, verification outcomes, saved keys and evidence. [Final QA](FINAL_QA_REPORT.md) covers browser test setup, results and device limitations. [Redesign report](UI_REDESIGN_REPORT.md) and [upgrade report](PRODUCT_UPGRADE_REPORT.md) describe earlier snapshots.

## What the checks establish

- The offline verifier reconstructs the entry and the root from the QR and checks the log signature and a two-of-three witness quorum against saved keys. The log checks officer authorization at issuance. The phone incorporates those signature bytes into the entry without independently verifying officer identities.
- A separate online comparison fetches the public entry. A signed map proof identifies the latest entry for a record ID at a checkpoint. A server can replay an older valid checkpoint. Check the timestamp. The registrar’s survey search and display fields are server supplied.
- A paper can disagree with its QR. A signed entry can contain false information. Neither signatures nor the PDF establish ownership, legal validity or government approval.
- The auditor retains an original after observing a matching witnessed row. If a row was changed before that happened, the original may require a citizen’s copy. Office observations and detection times remain auditor statements. The browser report uses pinned keys. The standalone checker relies on keys inside the file, whose provenance must be checked separately.
- An offline phone cannot see later corrections, cancellation or erasure. Comparing two equal-size, log-signed checkpoints for the same origin can reveal conflicting histories. Different sizes need a consistency proof.
- Two compromised officers can sign false data. Radar flags selected patterns for review. A colluding log and witness quorum can mislead a phone. The prototype pins public keys on first use, so it depends on that first connection.
- Each sandbox starts with generated history. In-process witness times for that history are simulated. There are no staff logins, real public agency integrations or SMS deliveries. Public metadata exposes office activity. Sandboxes have bounded retention. Preserve evidence before resetting.
- A real deployment would need independent operators and keys, trusted key distribution, access controls, data protection review, monitoring, recovery and a dispute process.

## Built on

- RFC 6962 and RFC 9162, Certificate Transparency. C2SP `tlog-checkpoint` and `tlog-cosignature`
- Crosby and Wallach, *Efficient Data Structures for Tamper-Evident Logging*, USENIX Security 2009
- Syta and others, *Keeping Authorities "Honest or Bust" with Decentralized Witness Cosigning*, IEEE S&P 2016
- Dahlberg, Pulls and Peeters, *Efficient Sparse Merkle Trees*, NordSec 2016
- Chalkias, Garillot and Nikolaenko, *Taming the many EdDSAs*, 2020

These ideas are established. Our work is applying them to Indian land and RTI records: Marathi-safe encoding, an offline paper check, the newest-version check at the registrar's desk, and a demo anyone can attack.

**Libraries:** FastAPI, Uvicorn, SQLAlchemy, cryptography, segno, httpx, psycopg, Next.js, React, noble-curves, noble-hashes, zxing-wasm, node-qrcode, Public Sans, Newsreader, Noto Sans Devanagari.

**AI disclosure:** the team used Claude (Anthropic) for research, design, code, tests and documentation. OpenAI Codex assisted with the interface, testing, fixes and documentation. The overview illustration was generated with an image model. No AI runs inside the product. Every verdict comes from cryptographic checks and fixed rules.
