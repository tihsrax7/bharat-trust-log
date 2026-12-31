"use client";
import { Icon } from "@/components/Icon";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, ApiError, brief, clock, day, loadTrust, useWorld, type LatestAnswer, type Version } from "@/lib/api";
import { checkLatest, type Latest } from "@/lib/btl";

const VILLAGES = ["वडगाव", "पिंपळे", "आंबेगाव", "निमगाव"];
type Found = { survey: string; village: string; record: string; history: Version[]; latest: LatestAnswer };
type Problem = { kind: "none" | "offline" | "invalid" | "other"; text: string };
const PROBLEM: Record<Problem["kind"], string> = { none: "No record found", offline: "No connection", invalid: "The evidence did not check out", other: "The lookup did not finish" };

export default function Registrar() {
  const { view, error } = useWorld();
  const [survey, setSurvey] = useState("45/2");
  const [village, setVillage] = useState(VILLAGES[0]);
  const [found, setFound] = useState<Found | null>(null);
  const [proof, setProof] = useState<Latest | null>(null);
  const [shown, setShown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  useEffect(() => { setFound(null); setProof(null); setProblem(null); }, [survey, village]);

  const search = async () => {
    setProblem(null); setFound(null); setProof(null); setBusy(true);
    let f: Found | null = null;
    try {
      f = await api<Found>(`/w/${view!.id}/registrar?survey=${encodeURIComponent(survey)}&village=${encodeURIComponent(village)}`);
      const { trust } = await loadTrust();
      const checked = checkLatest(f.latest, f.record, f.history[0].i, trust);
      if (checked.checkpoint.origin !== trust.origin_prefix + view!.id) throw new Error("Different sandbox");
      if (checked.status === "absent") {
        setProblem({kind: "other", text: "This record is absent from the witnessed checkpoint. Check witness availability"});
        return;
      }
      if (!f.history.some(v => v.i === checked.index && v.version === checked.version)) throw new Error("No matching version");
      setProof(checked);
      setFound(f);
      setShown(f.history.at(-1)!.version);
    } catch (e) {
      const status = e instanceof ApiError ? e.status : -1;
      setProblem(status === 404 ? { kind: "none", text: (e as Error).message } : status === 0 ? { kind: "offline", text: (e as Error).message }
        : f ? { kind: "invalid", text: "Do not rely on this answer. The proof sent with it failed in this browser." } : { kind: "other", text: (e as Error).message });
    } finally { setBusy(false); }
  };
  const newest = found && proof && found.history.find((v) => v.i === proof.index);
  const notIssued = view && !view.story;
  return (
    <>
      <div className="pagehead">
        <p className="eyebrow">Workspace · Registrar</p>
        <h1>Is this the latest 7/12?</h1>
        <p className="lede">Search by village and survey number. This browser checks the latest version against a signed checkpoint.</p>
      </div>
      <div className="doc lookup"><form className="row" style={{ alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); search(); }}>
        <label className="field">Village<select disabled={busy} value={village} onChange={(e) => setVillage(e.target.value)}>{VILLAGES.map((v) => <option key={v}>{v}</option>)}</select></label>
        <label className="field">Survey number<input disabled={busy} required value={survey} maxLength={30} onChange={(e) => setSurvey(e.target.value)} /></label>
        <button className="btn primary" disabled={!view || busy || !survey.trim()}><Icon name="search"/>{busy ? "Checking…" : "Look up"}</button>
      </form>
      <p className="small soft row" style={{ marginTop: 8, gap: 7 }}>Try either script
        {["45/2", "४५/२"].map((x) => <button key={x} disabled={busy} type="button" className="btn small-btn" onClick={() => setSurvey(x)}>{x}</button>)}</p></div>
      <div className="section stack-l">
        {busy && <><p role="status">Waiting for the proof and checking it…</p><div className="busybar" /></>}
        {error && !problem && <p className="note bad" role="alert">{error}.</p>}
        {!found && !busy && !problem && notIssued && <div className="doc stack"><h2>Survey 45/2 is not issued yet</h2><p>Issue the sample record first, then look it up here.</p><div><Link className="btn" href="/#steps">Go to the demo&apos;s issue step</Link></div></div>}
        {problem && <div className="alert-box stack" role="alert"><p><span className={`state ${problem.kind === "none" ? "info" : "bad"}`}>{PROBLEM[problem.kind]}</span></p><p>{problem.text}.</p>
          {problem.kind === "none" ? <div><Link className="btn small-btn" href="/#steps">Return to the sample demo</Link></div> : <div><button type="button" className="btn small-btn" onClick={search}>Try again</button></div>}</div>}
        {found && proof && newest && <>
          <div className={`verdict appear ${newest.action === "revoked" ? "bad" : shown !== newest.version ? "old" : ""}`} role="alert">
            <strong>{newest.action === "revoked" ? "Do not register the sale" : shown > newest.version ? "This copy is newer than the checkpoint" : shown !== newest.version ? `Ask for version ${newest.version} before registering` : "Latest version at the witnessed checkpoint"}</strong>
            <p>{newest.action === "revoked" ? `This record was cancelled on ${day(newest.date)}.` : shown > newest.version ? "Wait for a witnessed update." : shown !== newest.version ? "The selected version is out of date. Scan the paper QR to check its authenticity." : "Still compare the paper's details with the values below."}</p>
          </div>
          {found.history.at(-1)!.i >= proof.checkpoint.size && <p className="note review">A later entry is awaiting witnesses. This result covers the signed checkpoint only.</p>}
          <div className="cols"><dl className="facts">
            <dt>Current version</dt><dd className="big">Version {newest.version}</dd>
            <dt>Area</dt><dd className="big">{newest.fields?.area ? `${newest.fields.area} ha` : "Removed"}</dd>
            <dt>Owner</dt><dd>{newest.fields?.owner ?? "Not available"}</dd>
            <dt>Issued</dt><dd>{day(newest.date)}</dd>
            <dt>Survey</dt><dd>{found.survey}, {found.village}</dd>
            <dt>Version proof</dt><dd>Checked in this browser at the checkpoint of {clock(proof.time)}</dd>
          </dl>

          <fieldset className="doc"><legend>Record history · Select your paper version</legend>
            <ol className="timeline">{[...found.history].reverse().map((v) => (
              <li key={v.i} className={v.i === newest.i ? "current" : "old"}>
                <label className="row" style={{ minHeight: 44 }}><input type="radio" name="copy" checked={shown === v.version} onChange={() => setShown(v.version)} />
                  <b className="v">Version {v.version} · {v.fields?.area ?? "removed"}{v.fields && " ha"}</b></label>
                <p><span className={`state ${v.i === newest.i ? "ok" : "review"}`}>{v.i === newest.i ? "Latest witnessed version" : v.i > newest.i ? "Awaiting witnesses" : "Outdated copy"}</span></p>
                <p className="small soft">{day(v.date)}, log entry {v.i}, {v.previous === null ? "first entry" : `follows entry ${v.previous}`}. Fingerprint <code>{brief(v.fingerprint)}</code></p>
              </li>
            ))}</ol>
          </fieldset></div>
          {!newest.matches && <p className="note bad"><span className="state bad">The office database row is missing or changed.</span> Check the auditor’s findings.</p>}
          <p className="small soft">The signed proof links a record ID to its latest entry at that checkpoint. The survey lookup, history and displayed fields come from the server. Check the timestamp for stale answers and scan the QR to verify the fields.</p>
        </>}
      </div>
    </>
  );
}
