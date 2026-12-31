# Four-minute demo · Bharat Trust Log

**Presenter goal** — Let judges see the difference between a changed database row, a signed correction and an old paper copy.

## Before the clock

- Start the tested build using the [README](README.md). Use a desktop browser at 100% zoom. Open the homepage in a fresh profile and choose English. Allow new tabs and downloads for this site. Keep the browser on one origin throughout.
- If a story already exists, enter **Judge mode · 90-second walkthrough → Reset walkthrough → Reset demo**. Wait for **Issue sample 7/12** and click **Overview**. Leave all three simulated witnesses available.
- For a second-device handoff, use an approved, reachable HTTPS origin that serves this build. Test it in advance. A loopback QR cannot connect the phone to the laptop. The main script works on a single laptop.
- Keep the [sample report](docs/upgrade/audit.pdf) and [offline result](docs/upgrade/offline-360.jpg) available as clearly labelled fallback examples. Set a four-minute timer. The timing below is a rehearsal plan.

## Live sequence

### 0:00–0:20 · The question

**Screen** — On Overview, point to the 1.25 ha and 1.75 ha comparison. Click **Judge mode · 90-second walkthrough**.

**Say** — “Suppose your family has a land extract for 1.25 hectares. Tomorrow the office register says 1.75. If the office controls the database, how could you show what was there before? Let’s try it with a synthetic record.”

### 0:20–0:45 · Create a record

**Screen** — Point to survey **45/2**, then click **Issue sample 7/12**. Let the scenario form and clerk QR appear.

**Say** — “Two simulated officers sign this extract. The log publishes a salted fingerprint and metadata. Witnesses check that history still extends what they saw before. We require two out of three. Our hosted prototype runs those roles on shared infrastructure.”

### 0:45–1:10 · Change the office row

**Screen** — Choose **Change the area**. Enter **1.75** in **New area in hectares**. Click **Simulate office edit**. Alternatively, use the clerk QR and enter **1.75** on the second device, then tap **Change the area**. Use one method.

**Say** — “This edit bypasses the signing workflow. The auditor compares the office copy with the witnessed record. Here’s the original, the new value and the difference. Half a hectare is 5,000 square metres. We can quantify the discrepancy without guessing a land price.”

### 1:10–1:40 · Inspect the evidence

**Screen** — Open **Inspect fingerprints**. Click **Inspect proof**, wait for **Inclusion verified in this browser**, then **Return to demo**. Click **Download evidence**. Open **Audit report** in its new tab.

**Say** — “The browser combines this entry with its neighbouring hashes to reproduce the signed root. Check the report’s two sections. The original is tied to the checkpoint. What the office showed is the auditor’s observation. The JSON carries the proof so it can be checked separately.”

### 1:40–2:05 · Correct without overwriting

**Screen** — Point to **Print or save PDF** and the recommended action. Close the report tab. Click **Review correction**. Leave **1.30** as the corrected area. Click **Restore and record correction**.

**Say** — “We preserve evidence before restoration. Suppose a legitimate re-survey later establishes 1.30 hectares. We restore the damaged row and sign a linked version. The timeline keeps version 1. The unauthorized edit never became a signed version.”

### 2:05–2:40 · Test the old copy

**Screen** — Click **Verify original copy**. Wait for **Genuine but outdated**. Click **See the citizen’s result**. Wait for the version 2 warning. Expand **How was this verified?**. Point to **Latest version proof** and the warning together.

**Say** — “The original QR still passes. A valid proof of the latest version tells us this paper is old. The two results answer different questions. The citizen still compares the printed text with the QR fields. A signature cannot establish that the original claim was true.”

### 2:40–3:05 · Demonstrate the offline boundary

**Screen** — Confirm **Offline ready**. In a rehearsed Chromium session, open DevTools → **Network**, select **Offline** in throttling, and reload the same citizen URL including its QR fragment. Show **Latest version unavailable**. Restore **No throttling**, click **Retry latest version**, wait for the version 2 warning and close DevTools.

**Say** — “I’m simulating disconnection in this browser and reusing the original QR data. We can still check the signed checkpoint. We can’t ask about newer changes. Reconnect, retry and version 2 comes back.”

**Fallback** — If the environment has no offline controls, show the saved offline screenshot and identify it as an earlier browser test. Never disconnect the presentation computer from a live call.

### 3:05–3:30 · Put it on the registrar’s desk

**Screen** — **Workspaces → Registrar**. Keep village **वडगाव**. Click **४५/२**, then **Look up**. Select **Version 1** under record history.

**Say** — “The registrar can search in Marathi digits. Choosing the first version prompts a request for version 2. The signed index covers this record ID at the displayed checkpoint. The registrar should check the time and verify the paper’s QR too.”

### 3:30–4:00 · Close with measurable evidence

**Screen** — **Testing & benchmarks → Run all 18 attacks**. Point to the counts. Scroll to **Live benchmark**, click **Build a 1,00,000 record tree now**, then point to the browser time and **Recorded measurements**.

**Say** — “In this suite, thirteen scenarios were detected with proof and five needed human review. This live number times one inclusion check on a 100,000-entry tree. The separate recorded Python check starts with payload bytes. Camera time is unmeasured. Our contribution is giving a citizen and an auditor a way to question an office edit, even when the original paper is all they have.”

Read the actual counts if they differ. If time runs short, skip the second-device handoff and the hash details. Preserve the correction, old-copy warning and trust limitations.
