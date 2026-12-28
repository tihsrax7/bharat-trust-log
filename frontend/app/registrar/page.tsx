"use client";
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
      setProof(checkLatest(f.latest, f.record, f.history[0].i, trust));
      setFound(f);
      setShown(f.history.at(-1)!.version);
    } catch (e) {
      const status = e instanceof ApiError ? e.status : -1;
      setProblem(status === 404 ? { kind: "none", text: (e as Error).message } : status === 0 ? { kind: "offline", text: (e as Error).message }
        : f ? { kind: "invalid", text: "Do not rely on this answer. The proof sent with it failed in this browser." } : { kind: "other", text: (e as Error).message });
    }
    setBusy(false);
  };
  const newest = found && proof && found.history.find((v) => v.i === proof.index);
  const notIssued = view && !view.story;
  return (
    <>
      <div className="pagehead">
        <h1>Is this the latest 7/12?</h1>
        <p className="lede">An old signed copy can still look perfect. Look up the survey number before registering a sale; the answer is checked again in this browser.</p>
      </div>
      <form className="row" style={{ alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); search(); }}>
        <label className="field">Village<select value={village} onChange={(e) => setVillage(e.target.value)}>{VILLAGES.map((v) => <option key={v}>{v}</option>)}</select></label>
        <label className="field">Survey number<input value={survey} maxLength={30} onChange={(e) => setSurvey(e.target.value)} /></label>
        <button className="btn primary" disabled={!view || busy}>{busy ? "Checking…" : "Look up"}</button>
      </form>
      <p className="small soft row" style={{ marginTop: 8 }}>Any digits work, for example
        {["45/2", "४५/२"].map((x) => <button key={x} type="button" className="btn small-btn" onClick={() => setSurvey(x)}>{x}</button>)}</p>
      <div className="section stack-l">
        {busy && <><p role="status">Waiting for the proof and checking it…</p><div className="busybar" /></>}
        {error && !problem && <p className="note bad" role="alert">{error}.</p>}
        {!found && !busy && !problem && notIssued && <div className="doc stack"><h2>Survey 45/2 is not issued yet</h2><p>Issue the sample record first, then look it up here.</p><div><Link className="btn" href="/#steps">Go to the demo&apos;s issue step</Link></div></div>}
        {problem && <div className="alert-box stack" role="alert"><p><span className={`state ${problem.kind === "none" ? "info" : "bad"}`}>{PROBLEM[problem.kind]}</span></p><p>{problem.text}.</p>
          {problem.kind === "none" ? <div><Link className="btn small-btn" href="/#steps">Issue it on the demo</Link></div> : <div><button type="button" className="btn small-btn" onClick={search}>Try again</button></div>}</div>}
        {found && proof && newest && <>
          <div className={`verdict appear ${newest.action === "revoked" ? "bad" : shown !== newest.version ? "old" : ""}`} role="alert">
            <strong>{newest.action === "revoked" ? "Do not register the sale" : shown !== newest.version ? `Ask for version ${newest.version} before registering` : "This is the latest version in the log"}</strong>
            <p>{newest.action === "revoked" ? `This record was cancelled on ${day(newest.date)}.` : shown !== newest.version ? "The copy handed in was signed, but it is out of date." : "Still compare the paper's details with the values below."}</p>
          </div>
          <dl className="facts">
            <dt>Current version</dt><dd className="big">Version {newest.version}</dd>
            <dt>Area</dt><dd className="big">{newest.fields?.area ? `${newest.fields.area} ha` : "Removed"}</dd>
            <dt>Owner</dt><dd>{newest.fields?.owner ?? "Not available"}</dd>
            <dt>Issued</dt><dd>{day(newest.date)}</dd>
            <dt>Survey</dt><dd>{found.survey}, {found.village}</dd>
            <dt>Verified</dt><dd>In this browser, against the checkpoint of {clock(proof.time)}</dd>
          </dl>
          {!newest.matches && <p className="note bad"><span className="state bad">The office database row was changed</span> The values here come from the auditor&apos;s verified copy.</p>}
          <fieldset><legend>Which version is on the paper you were handed?</legend>
            <ol className="timeline">{[...found.history].reverse().map((v) => (
              <li key={v.i} className={v.i === newest.i ? "current" : "old"}>
                <label className="row" style={{ minHeight: 44 }}><input type="radio" name="copy" checked={shown === v.version} onChange={() => setShown(v.version)} />
                  <b className="v">Version {v.version} · {v.fields?.area ?? "removed"}{v.fields && " ha"}</b></label>
                <p><span className={`state ${v.i === newest.i ? "ok" : "review"}`}>{v.i === newest.i ? "Current now" : "Signed previously"}</span></p>
                <p className="small soft">{day(v.date)}, log entry {v.i}, {v.previous === null ? "first entry" : `follows entry ${v.previous}`}. Fingerprint <code>{brief(v.fingerprint)}</code></p>
              </li>
            ))}</ol>
          </fieldset>
          <p className="small soft">The server cannot invent this proof. It could only show an old checkpoint, so make sure the time above is recent. This shows what was logged, not whether an entry was true or legally valid.</p>
        </>}
      </div>
    </>
  );
}
