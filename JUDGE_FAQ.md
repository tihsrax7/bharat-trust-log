# Bharat Trust Log · 20 questions judges may ask

## Evidence and trust

### 1. What can a citizen prove if the office controls the database?

A valid paper QR binds its encoded fields to an entry in a specific signed, witnessed checkpoint. The holder can show what was recorded then. A later office observation is a separate statement. People still need to compare the printed fields with the phone. See the [phone verifier](frontend/lib/btl.ts).

### 2. How can you recover an original value from a fingerprint?

You cannot reverse it. The [auditor](backend/btl/monitor.py) retains a copy and salt the first time a witnessed row matches. A subsequent comparison checks the retained fields against the logged fingerprint. If the auditor missed the original, a citizen’s earlier QR may be needed. The public fingerprint alone cannot restore a lost row.

### 3. Can an official log a false record in the first place?

Yes. Two authorized officers could sign false information or their credentials could be compromised. The system records the history of what they signed. Establishing truth still requires field verification, oversight and appeals. [Radar](backend/btl/radar.py) draws attention to some patterns.

### 4. Are the commission, university and newspaper real participants?

No. They are simulated roles. The hosted arrangement uses one server and a common seed. [Docker Compose](docker-compose.yml) runs separate processes with their own storage, still under common control. A real rollout would require separate operators, infrastructure, key custody and accountability.

### 5. Why require two witnesses out of three? What if they collude?

Two permits one unavailable witness. A single witness cannot satisfy the threshold alone. A dishonest log with two cooperating witnesses can mislead a verifier. Even two quorums can intersect in a dishonest signer, so the threshold alone does not rule out split views. Independent operation and checkpoint comparison matter.

### 6. What exactly does a witness check?

The [witness](backend/btl/witness.py) verifies the log signature, checks that the proposed history extends its previously stored tree and replays new entries. It compares the resulting log root and latest-version map root with the checkpoint before co-signing. It does not determine the truth of a land claim.

### 7. Does the phone check both officer signatures itself?

The [log](backend/btl/log.py) enforces officer authorization and signatures on submission. The QR includes the officer signature bytes to reconstruct the entry. The phone authenticates that entry through inclusion, the log signature and witness quorum. It does not independently establish the officers’ identities or verify their signing authority.

### 8. Could an attacker replace the verification keys on first use?

First-use trust is a limitation. The prototype pins the keys obtained during initial setup and warns about later changes. It cannot independently authenticate an already compromised first connection. A deployed verifier would need an independently trusted distribution and update path. See [saved trust handling](frontend/lib/api.ts).

## Citizen and office workflows

### 9. Why does an old paper show green and amber at the same time?

The two answers cover different questions. The first QR can still match a witnessed entry. A separate valid map proof can point to version 2. A correction links to the preceding entry, preserving version 1. The [result screen](frontend/app/verify/page.tsx) shows both the QR verdict and the newer-version warning.

### 10. Can the server conceal a correction by replaying an old answer?

Yes, within the bounds of a previously signed checkpoint. The verifier checks the log origin, signatures and proof, and rejects an answer older in tree size than the scanned copy. A valid answer can still be stale. Check the displayed time. Independent monitoring and freshness requirements would be needed for a live service.

### 11. Does the registrar prove that survey 45/2 has only one owner?

No. The [registrar](frontend/app/registrar/page.tsx) checks an authenticated map for the record ID returned by the server. The search itself and displayed history are server supplied. The auditor flags duplicate plot histories for human review. A record-ID proof cannot establish exclusive ownership or completeness of survey search results.

### 12. Why is fingerprint matching unavailable offline even when the QR passes?

The offline verifier reconstructs the fingerprint from the QR fields and salt and authenticates the resulting entry through its signed root. The additional comparison fetches the public entry by index and checks its stored fingerprint and leaf hash. That independent fetch needs networking. Latest-version retrieval also needs networking.

### 13. What happens if two witnesses go offline?

A new entry can be logged but remains outside the last trusted checkpoint. The guided edit waits so the auditor can retain a valid original. Older paper remains checkable at its checkpoint. Switching a witness back on lets the server try publication again. See [publication logic](backend/btl/world.py).

### 14. Can two phones prove that the log showed different histories?

For the same log and tree size, conflicting log-signed checkpoints expose inconsistent histories. **Compare two phones** can check these offline. Different tree sizes alone are normal. They need an extension proof. See the [checkpoint comparison](frontend/lib/btl.ts) and [consistency checks](backend/btl/core/merkle.py).

### 15. How do you distinguish backdating from legitimate late entry?

Changing the office date after signing conflicts with signed entry metadata even if the field fingerprint stays the same. A newly signed record with an old claimed date is different. The [monitor](backend/btl/monitor.py) flags it for review if the preceding checkpoint time exceeds the end of the claimed day in IST by more than 72 hours. A delay alone does not establish misconduct.

### 16. Could someone edit the downloaded evidence or PDF?

Yes. The PDF is a readable summary. The [browser report](frontend/lib/evidence.ts) checks the original entry, inclusion path, checkpoint signatures and available original fields using saved keys. The [standalone checker](backend/btl/check_evidence.py) uses keys bundled in the JSON, so verify their provenance independently. The office observation and inspection time are auditor statements. Neither artifact guarantees legal admissibility.

## Scale, impact and feasibility

### 17. Why use a tree instead of a conventional database audit trail?

A short path allows a holder to verify one entry against a signed checkpoint without downloading all records. The tested comparison chain lives in the same database and assumes an insider can recompute it. Its results do not generalize to separately anchored audit logs. The added trust comes from independently checkable checkpoints and witness state.

### 18. Does the 0.327 ms result mean a user can scan a paper that fast?

No. The [recorded benchmark](results/benchmark.json) on 28 December 2026 was a median over 300 Python checks starting with payload bytes on x86_64 with two CPU cores. It includes inclusion and three signatures. The camera, image decoding, network and human comparison were excluded. The live browser number measures a prepared inclusion proof only.

### 19. Can this serve a state registry today?

The 100,000-entry experiment establishes a narrow proof and construction result. The demo [auditor](backend/btl/monitor.py) scans rows, the API returns whole entry lists and requests are serialized per sandbox. The server bounds retained worlds. Production work includes incremental monitoring, pagination, durable storage, independent witnesses, load and recovery testing, access controls and privacy review.

### 20. What is novel here and how would you measure public benefit?

The building blocks are established. The contribution is connecting paper verification, Devanagari survey lookup, witnessed version history and office auditing in one demonstrable workflow. A change from 1.25 to 1.75 ha represents 5,000 m². It measures area only. No monetary loss has been established. A pilot should track scan success, correct recognition of outdated copies, time to resolve disputes and false-review rates across languages and devices.
