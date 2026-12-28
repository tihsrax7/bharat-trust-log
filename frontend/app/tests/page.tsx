"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { hex, rootFromInclusion, unhex } from "@/lib/btl";

type Test = { id: number; name: string; verdict: string; how: string; chain: string };
type Bench = { records: number; build_s: number; check_proof_ms: number; hashes: number; proof_bytes: number; sample: { index: number; leaf: string; root: string; path: string[] } };
type Full = Record<string, number | string>;
const TAG: Record<string, [string, string]> = { caught: ["good", "Caught with proof"], flagged: ["look", "Flagged for review"], missed: ["bad", "Missed"], "n/a": ["", "No such check"] };

export default function Tests() {
  const [tests, setTests] = useState<{ tests: Test[]; seconds: number } | null>(null);
  const [bench, setBench] = useState<(Bench & { here_ms: number }) | null>(null);
  const [full, setFull] = useState<Full | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { api<Full>("/results").then((r) => r.records && setFull(r), () => {}); }, []);
  const run = async (what: string, fn: () => Promise<void>) => { setBusy(what); setError(""); try { await fn(); } catch (e) { setError((e as Error).message); } setBusy(""); };
  const attack = () => run("tests", async () => setTests(await api("/attack-tests", true)));
  const speed = () => run("bench", async () => {
    const b = await api<Bench>("/benchmark", true);
    const leaf = unhex(b.sample.leaf), path = b.sample.path.map(unhex), n = 300;
    const t = performance.now();
    let ok = true;
    for (let k = 0; k < n; k++) ok = hex(rootFromInclusion(b.sample.index, b.records, leaf, path)!) === b.sample.root && ok;
    const here_ms = (performance.now() - t) / n;
    if (!ok) throw new Error("The proof did not hold in this browser");
    setBench({ ...b, here_ms });
  });
  const count = (v: string) => tests?.tests.filter((t) => t.verdict === v).length ?? 0;
  const chain = tests?.tests.filter((t) => t.chain !== "n/a") ?? [];
  return (
    <>
      <h1>18 attacks, run live against the real code</h1>
      <p className="lede">Each attack gets its own clean log, really changes the data, and then asks the monitors what they see. Beside it is the usual design: a hash chain kept in the same database.</p>
      <div className="row section"><button className="btn main" disabled={!!busy} onClick={attack}>{busy === "tests" ? "Running the attacks…" : tests ? "Run all 18 again" : "Run all 18 attacks"}</button></div>
      {error && <p className="note bad section" role="alert">{error}</p>}
      {tests && <>
        <div className="figures section" aria-live="polite">
          <p><b className="good">{count("caught")}</b>caught with proof</p><p><b>{count("flagged")}</b>flagged for a person to review</p><p><b className={count("missed") ? "bad" : ""}>{count("missed")}</b>missed</p>
          <p><b>{chain.filter((t) => t.chain === "missed").length} of {chain.length}</b>missed by the hash chain</p><p><b>{tests.seconds} s</b>to run everything</p>
        </div>
        <div className="scroll sheet section"><table>
          <thead><tr><th></th><th>Attack</th><th>Bharat Trust Log</th><th>How</th><th>Hash chain</th></tr></thead>
          <tbody>{tests.tests.map((t) => <tr key={t.id}><td>{t.id}</td><td><b>{t.name}</b></td><td><span className={`tag ${TAG[t.verdict][0]}`}>{TAG[t.verdict][1]}</span></td><td>{t.how}.</td><td><span className={t.chain === "missed" ? "bad" : "soft"}>{TAG[t.chain][1]}</span></td></tr>)}</tbody>
        </table></div>
        <p className="small soft section">We wrote the hash chain ourselves as a stand-in for the common design. In each test the insider also recomputes the chain, because they control that database.</p>
      </>}
      <div className="section stack">
        <h2>What this cannot catch</h2>
        <p className="lede">If the log and enough witnesses lie together, the check can be fooled. A record that was false when two officers signed it stays false. An offline phone cannot see changes made after its checkpoint. Forgeries made with stolen keys before they are revoked are flagged, not blocked.</p>
      </div>
      <div className="section stack">
        <h2>Speed at 1 lakh records</h2>
        <p className="lede">The problem statement asks for proof checks in under 2 seconds at 1,00,000 records.</p>
        <button className="btn main" disabled={!!busy} onClick={speed}>{busy === "bench" ? "Building the tree…" : "Build a 1 lakh tree now"}</button>
        {bench && <div className="figures"><p><b>{bench.build_s} s</b>to build the tree on the server</p><p><b>{bench.here_ms.toFixed(2)} ms</b>to check one proof in this browser</p><p><b>{bench.hashes}</b>hashes in the proof, {bench.proof_bytes} bytes</p></div>}
        {full && <div className="scroll sheet"><table>
          <thead><tr><th>Full benchmark, {full.measured_on}</th><th>Result</th></tr></thead>
          <tbody>
            {[["Complete offline check: inclusion proof and three signatures", `${full.full_offline_check_ms} ms`], ["Building the tree", `${full.build_tree_s} s`], ["Building the latest-version map", `${full.build_latest_map_s} s`],
              ["Offline QR, with both officers' signatures", `${full.qr_bytes} bytes`], ["Inclusion proof", `${full.inclusion_hashes} hashes, ${full.inclusion_bytes} bytes`], ["Latest-version proof", `${full.latest_proof_bytes} bytes`],
              ["Time for an insider to rewrite a 1 lakh hash chain", `${full.hash_chain_insider_rewrite_s} s`]].map(([a, b]) => <tr key={a}><td>{a}</td><td><b>{b}</b></td></tr>)}
          </tbody></table></div>}
        {full && <p className="small soft">Python {full.python} on {full.machine}. Camera and QR reading time not included.</p>}
      </div>
    </>
  );
}
