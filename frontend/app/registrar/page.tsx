"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, brief, clock, day, loadTrust, useWorld, type LatestAnswer, type Version } from "@/lib/api";
import { checkLatest, type Latest } from "@/lib/btl";

const VILLAGES = ["वडगाव", "पिंपळे", "आंबेगाव", "निमगाव"];
type Found = { survey: string; village: string; record: string; history: Version[]; latest: LatestAnswer };

export default function Registrar() {
  const { view, error } = useWorld();
  const [survey, setSurvey] = useState("45/2");
  const [village, setVillage] = useState(VILLAGES[0]);
  const [found, setFound] = useState<Found | null>(null);
  const [proof, setProof] = useState<Latest | null>(null);
  const [shown, setShown] = useState(1);
  const [message, setMessage] = useState("");
  useEffect(() => { setFound(null); setMessage(""); }, [survey, village]);

  const search = async () => {
    setMessage("");
    setProof(null);
    try {
      const f = await api<Found>(`/w/${view!.id}/registrar?survey=${encodeURIComponent(survey)}&village=${encodeURIComponent(village)}`);
      const { trust } = await loadTrust();
      setFound(f);
      setShown(1);
      setProof(checkLatest(f.latest, f.record, f.history[0].i, trust));
    } catch (e) { setMessage((e as Error).message); }
  };
  const newest = found && proof && found.history.find((v) => v.i === proof.index);
  return (
    <>
      <h1>Is this 7/12 the newest version?</h1>
      <p className="lede">Before registering a sale, look up the survey number. An old signed copy can still look perfect, so the answer comes from the log and is checked again in this browser.</p>
      <form className="row section" style={{ alignItems: "end" }} onSubmit={(e) => { e.preventDefault(); search(); }}>
        <label className="field">Village<select value={village} onChange={(e) => setVillage(e.target.value)}>{VILLAGES.map((v) => <option key={v}>{v}</option>)}</select></label>
        <label className="field">Survey number, in any digits<input value={survey} maxLength={30} onChange={(e) => setSurvey(e.target.value)} /></label>
        <button className="btn main" disabled={!view}>Look up</button>
      </form>
      {(message || error) && <p className="note bad section" role="alert">{message || error}. {/^No record/.test(message) && <>Issue it first on the <Link href="/">live demo</Link>.</>}</p>}
      {found && (
        <div className="section stack">
          <h2>Survey {found.survey}, {found.village}</h2>
          <div className="scroll sheet"><table>
            <thead><tr><th>Version</th><th>Area</th><th>Owner</th><th>Issued</th><th>Log entry</th><th>Links to</th><th>Status</th><th>Copy handed in</th></tr></thead>
            <tbody>{found.history.map((v) => {
              const top = newest?.i === v.i;
              return (
                <tr key={v.i}>
                  <td><b>v{v.version}</b></td><td><b>{v.fields?.area ?? "Removed"} {v.fields && "ha"}</b></td><td>{v.fields?.owner}</td><td>{day(v.date)}</td>
                  <td>{v.i}<br /><code>{brief(v.fingerprint)}</code></td><td>{v.previous === null ? "First entry" : `Entry ${v.previous}`}</td>
                  <td><span className={`tag ${top ? (v.action === "revoked" ? "bad" : "good") : ""}`}>{v.action === "revoked" ? "Cancelled" : top ? "Newest" : "Superseded"}</span>{!v.matches && <><br /><span className="bad">Database row was changed</span></>}</td>
                  <td><label><input type="radio" name="copy" checked={shown === v.version} onChange={() => setShown(v.version)} /> v{v.version}</label></td>
                </tr>
              );
            })}</tbody>
          </table></div>
          {newest && proof && (
            newest.action === "revoked" ? <div className="verdict bad"><strong>Do not register the sale</strong>This record was cancelled on {day(newest.date)}.</div>
              : shown !== newest.version ? <div className="verdict old"><strong>Ask for version {newest.version} before registering the sale</strong>The copy handed in is genuine, but it is out of date.</div>
                : <div className="verdict"><strong>This is the newest version in the log</strong>Still check the paper&apos;s details against this table.</div>
          )}
          {proof && <p className="note good">Proof checked in this browser against the checkpoint of {clock(proof.time)}, signed by the log and its witnesses. The server cannot fake this answer. It could only show an old checkpoint, so make sure that time is recent.</p>}
          <p className="small soft">This shows what was logged. It does not decide whether an entry was true or legally valid.</p>
        </div>
      )}
    </>
  );
}
