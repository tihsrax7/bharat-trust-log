# Bharat Trust Log

**If an office changes a land record, an independent auditor can show what was first logged.**

A Certificate Transparency style log for government records: 7/12 land extracts, RTI applications and replies, and certificates.
Every record gets a fingerprint in a public, append-only log. Three outside witnesses co-sign the log, so the office that runs it cannot quietly rewrite history. A citizen can check a printed copy on a phone with no internet.

**Live demo: <https://bharat-trust-log.vercel.app>**

Team **-0degree**, SVKM's NMIMS MPSTME, Shirpur. Incursion 2027, Glass Wall track, problem statement **GW-4**.

> Synthetic data only. Every person, village, office and number is invented. This is a prototype, not a government service.

![A silent edit from 1.25 to 1.75 hectares is caught, and breaks every boundary up to the edge of the sheet](docs/tamper-detected.png)

The screen draws the log's Merkle tree as a village survey sheet. Each plot is one record and each boundary is a real split in the tree. Changing one record breaks every boundary that contains it, out to the edge of the sheet.

## Try it in three minutes

1. **Issue** the 7/12 for survey 45/2 (1.25 ha). Two officers sign and three witnesses co-sign.
2. **Print** the paper copy. Press *Forge the paper*, then check its code: the phone still shows the real 1.25.
3. **Change** the area to 1.75 in the department's database. The auditor catches it and offers an evidence file.
4. **Correct** it properly to 1.30. Version 2 links to version 1, and the **Registrar** page now says the old copy is out of date.
5. Switch off **two witnesses** and make any change: phones stop trusting new entries.
6. Open **Attack tests** and run all 18 attacks live.

Each visitor gets a private sandbox, so nobody's attack affects anyone else's demo.

## Run it

You need Python 3.11 or newer and Node.js 20.9 or newer.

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

Open <http://localhost:8000>. Signing keys are generated on first start in `backend/data`, which git ignores.

**With Docker:** `docker build -t trustlog . && docker run -p 8000:8000 trustlog`

**Full set-up**, with Postgres and three witnesses as separate processes, each with its own storage:

```bash
export BTL_KEY_SEED=$(openssl rand -hex 32)
docker compose up --build
```

**Phone camera:** browsers allow the camera only on `https://` or `localhost`. Use the deployed link for phone demos. "Use a photo" works everywhere.

### Deploy on Vercel

1. Import this repository at <https://vercel.com/new>. Set **Application Preset** to **Other** (Vercel may suggest *Services*) and keep the root directory as `./`. `vercel.json` holds the rest.
2. Under *Environment Variables*, add `BTL_KEY_SEED` with a long random value (at least 32 characters). Keep it secret and never change it, or printed codes stop verifying.
3. Deploy. The page loads, but says setup is not finished.
4. Open *Storage*, create a **Neon** Postgres database on the free plan in **Singapore**, and connect it to the project. This adds `DATABASE_URL`.
5. Open *Deployments* and redeploy the latest one.

Vercel may run several copies of the server at once. Each sandbox lives in Postgres, a lock lets one request through at a time, and every copy checks that its own view is current before answering.

## How it works

```mermaid
flowchart LR
  subgraph Office[Issuing office, private]
    I[Issuer: 2 officers sign] --> D[(Department database)]
  end
  subgraph Log[Public log]
    L[Append-only Merkle tree] --> C[Signed checkpoint and latest-version map]
  end
  subgraph W[Independent witnesses]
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
| Latest-version map | Sparse Merkle map that proves which version is newest | `backend/btl/core/latest.py` |
| Offline QR | Record, salt, proof and co-signed checkpoint in one code | `backend/btl/core/qr.py` |
| Witness | Replays every new entry before signing, refuses rewrites, keeps evidence | `backend/btl/witness.py` |
| Auditor and public monitor | Compares every row with the log; checks the log keeps publishing | `backend/btl/monitor.py` |
| Radar | Unusual correction patterns, with the rule and limit shown | `backend/btl/radar.py` |
| Phone verifier | A second, separate implementation in TypeScript | `frontend/lib/btl.ts` |
| Evidence checker | Checks an evidence file without the server: `python -m btl.check_evidence file.json` | `backend/btl/check_evidence.py` |

**Stack:** Python, FastAPI, SQLAlchemy, SQLite or Postgres, Next.js, React, TypeScript, SHA-256, Ed25519.

## Problem statement checklist

| GW-4 asks for | Where to see it |
|---|---|
| Issue synthetic records and verify one with its inclusion proof | Live demo step 1, then Citizen check |
| Tamper, delete or backdate, and the monitor detects it with cryptographic evidence | Live demo steps 2 and 3, evidence download |
| A correction as a linked new entry | Live demo step 4, Registrar |
| Explain what offline verification does and does not guarantee | On every result in Citizen check, and [below](#what-it-proves-and-what-it-does-not) |
| Bonus: 1,00,000 records, proof check under 2 s | Attack tests page, `python -m btl.bench` |
| Bonus: split-view detection and consistency proofs | *Show two different histories*, then *Compare two phones* |
| Bonus: issuer key rotation and revocation | Auditor, Officer keys |
| Bonus: offline printed QR, Hindi and Marathi | Citizen check |

![Citizen check: an out-of-date copy, an offline check in Marathi, and two phones catching a log that signed two histories](docs/phone.png)

## Results

`python -m btl.bench`, measured on 28 December 2026 on a 2-core cloud machine, Python 3.13. Raw numbers: [`results/benchmark.json`](results/benchmark.json).

| At 1,00,000 records | Result |
|---|---|
| Complete offline check: inclusion proof and three signatures | 0.33 ms |
| Inclusion proof | 17 hashes, 544 bytes |
| Build the tree | 0.33 s |
| Offline QR, including both officers' signatures | 1,159 bytes |
| Insider recomputes a hash chain kept in the same database | 0.20 s |

Camera and QR reading time is not included. Our idea deck quoted a 993-byte QR. That sample left out the two officers' signatures, which a phone needs to rebuild the log entry.

**18 scripted attacks:** 13 caught with proof, 5 flagged for a person to review, 0 missed. A hash chain in the same database, which we wrote as a stand-in for the common design, missed all 8 attacks that apply to it, because the insider can recompute it.

![Attack test results](docs/attack-tests.png)

### Tests

```bash
cd backend  && pip install pytest && python -m pytest -q     # 53 tests
cd frontend && npm test                                      # 7 cross-language tests
```

They cover the 8 official RFC 6962 roots, every proof in trees up to 65 leaves, forged proofs in random trees up to 5,000 leaves, a change to every single byte of a QR, 3,000 malformed inputs, all 18 attacks, restarts, and 300 forged codes on which Python and TypeScript must give the same verdict.

## What it proves, and what it does not

**An offline check proves** that this record was logged, that two of three witnesses signed a log containing it, and that it was unchanged up to that checkpoint.

**It does not prove**

- that the record was true, or legally valid, when it was issued
- anything after the checkpoint. The phone says so, and asks the person to go online
- that the paper matches. The person compares the phone with the paper

**Limits we know about**

- If the log and two witnesses lie together, a phone can be fooled. Witnesses must be independent bodies.
- Two real officers, or two stolen keys, can log a bad change. It is flagged by Radar and the owner's alert, not blocked.
- A server cannot fake which version is newest, but it can show an old checkpoint. The time is always displayed.
- The auditor shows an original value from its own copy, proven by the logged fingerprint. A record altered before the auditor first read it can be proven altered, but its original value has to come from the citizen's QR.
- Public metadata still shows volumes, such as how many corrections an office made.
- Two phones can compare checkpoints offline only when both are the same size.

**Simplified for the prototype**

- The hosted demo runs the three witnesses inside the same server as the log. `docker compose` runs them as separate processes.
- The first 30 days of history in each sandbox are generated, including their times.
- A phone saves the public keys on first use. A real app would ship with them built in.
- There are no staff logins. A sandbox's random address is its only protection, so use synthetic data only.
- SMS alerts are shown on screen, not sent.

## Built on

- RFC 6962 and RFC 9162, Certificate Transparency. C2SP `tlog-checkpoint` and `tlog-cosignature`
- Crosby and Wallach, *Efficient Data Structures for Tamper-Evident Logging*, USENIX Security 2009
- Syta and others, *Keeping Authorities "Honest or Bust" with Decentralized Witness Cosigning*, IEEE S&P 2016
- Dahlberg, Pulls and Peeters, *Efficient Sparse Merkle Trees*, NordSec 2016
- Chalkias, Garillot and Nikolaenko, *Taming the many EdDSAs*, 2020

These ideas are established. Our work is applying them to Indian land and RTI records: Marathi-safe encoding, an offline paper check, the newest-version check at the registrar's desk, and a demo anyone can attack.

**Libraries:** FastAPI, Uvicorn, SQLAlchemy, cryptography, segno, httpx, psycopg, Next.js, React, noble-curves, noble-hashes, zxing-wasm, node-qrcode, Anek Devanagari (Ek Type).

**AI disclosure:** we used Claude (Anthropic) for research, design, code, tests and documentation. No AI runs inside the product. Every verdict comes from cryptographic checks and fixed rules.
