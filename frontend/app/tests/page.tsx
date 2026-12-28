"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { hex, rootFromInclusion, unhex } from "@/lib/btl";

type Test = { id: number; name: string; verdict: string; how: string; chain: string };
type Bench = { records: number; build_s: number; check_proof_ms: number; hashes: number; proof_bytes: number; sample: { index: number; leaf: string; root: string; path: string[] } };
type Full = Record<string, number | string>;
const TAG: Record<string, [string, string]> = { caught: ["ok", "Detected with proof"], flagged: ["review", "Warning for a person"], missed: ["bad", "Not detected"], "n/a": ["info", "No such check"] };
const Verdict = ({ v }: { v: string }) => { const [c, t] = TAG[v] ?? ["bad", `Error: ${v}`]; return <span className={`state ${c}`}>{t}</span>; };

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
      <div className="pagehead">
        <h1>18 attacks against the real code</h1>
        <p className="lede">Each scenario gets its own clean log, really changes the data, then asks the monitors what they see. The baseline is the usual design: a hash chain kept in the same database, which the insider can recompute.</p>
        <div><button type="button" className="btn primary" disabled={!!busy} onClick={attack}>{busy === "tests" ? "Running…" : tests ? "Run all 18 again" : "Run all 18 attacks"}</button></div>
        {busy === "tests" && <><p role="status" className="soft">Running all scenarios. Results arrive together.</p><div className="busybar" /></>}
      </div>
      {error && <div className="alert-box stack" role="alert"><p><span className="state bad">The run failed</span></p><p>{error}.</p></div>}
      {!tests && !busy && !error && <p className="soft">Nothing has been run in this browser yet.</p>}
      {tests && <div className="stack-l appear">
        <div className="figures" aria-live="polite">
          <p><b>{count("caught")}</b>detected with proof</p><p><b>{count("flagged")}</b>warnings for a person</p><p><b>{count("missed")}</b>not detected</p>
          <p><b>{chain.filter((t) => t.chain === "missed").length} of {chain.length}</b>not detected by the baseline</p><p><b>{tests.seconds} s</b>for this run</p>
        </div>
        <div className="scroll"><table className="cards">
          <thead><tr><th>Scenario</th><th>Bharat Trust Log</th><th>Same-database baseline</th><th>Explanation</th></tr></thead>
          <tbody>{tests.tests.map((t) => <tr key={t.id}><td data-label="Scenario"><b>{t.id}. {t.name}</b></td><td data-label="BTL"><Verdict v={t.verdict} /></td><td data-label="Baseline"><Verdict v={t.chain} /></td>
            <td data-label="Why"><details><summary aria-label={`How scenario ${t.id} was judged`}>How</summary><p>{t.how}.</p></details></td></tr>)}</tbody>
        </table></div>
      </div>}
      <section className="section">
        <div className="section-head"><h2>What this cannot catch</h2></div>
        <p className="lede">If the log and enough witnesses lie together, the check can be fooled. A record that was false when two officers signed it stays false. An offline phone cannot see changes made after its checkpoint. Forgeries made with stolen keys before they are revoked are flagged, not blocked.</p>
      </section>
      <section className="section stack">
        <div className="section-head"><h2>Speed at 1,00,000 records</h2><p className="soft">Target: a proof check in under 2 seconds</p></div>
        <div><button type="button" className="btn" disabled={!!busy} onClick={speed}>{busy === "bench" ? "Building the tree…" : "Build a 1,00,000 record tree now"}</button></div>
        {busy === "bench" && <div className="busybar" />}
        {bench && <div className="figures appear"><p><b>{bench.build_s} s</b>tree construction on the server</p><p><b>{bench.here_ms.toFixed(2)} ms</b>measured proof check in this browser</p><p><b>{bench.hashes}</b>hashes in the proof, {bench.proof_bytes} bytes</p></div>}
        {full && <div className="scroll"><table>
          <thead><tr><th>Recorded benchmark, {full.measured_on}</th><th>Result</th></tr></thead>
          <tbody>
            {[["Complete offline check: inclusion proof and three signatures", `${full.full_offline_check_ms} ms`], ["Building the tree", `${full.build_tree_s} s`], ["Building the latest-version map", `${full.build_latest_map_s} s`],
              ["Offline QR, with both officers' signatures", `${full.qr_bytes} bytes`], ["Inclusion proof", `${full.inclusion_hashes} hashes, ${full.inclusion_bytes} bytes`], ["Latest-version proof", `${full.latest_proof_bytes} bytes`],
              ["Time for an insider to rewrite a 1,00,000 entry hash chain", `${full.hash_chain_insider_rewrite_s} s`]].map(([a, b]) => <tr key={a}><td>{a}</td><td><b>{b}</b></td></tr>)}
          </tbody></table></div>}
        {full && <p className="small soft">Python {full.python} on {full.machine}. Camera and QR reading time not included.</p>}
      </section>
    </>
  );
}
