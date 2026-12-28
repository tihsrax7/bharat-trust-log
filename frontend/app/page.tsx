"use client";
import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { Hero } from "@/components/Hero";
import { SurveyMap } from "@/components/SurveyMap";
import { api, brief, clock, NAMES, useWorld, type Finding, type View } from "@/lib/api";

const OTHER: [string, string][] = [
  ["edit-owner", "Change the owner's name"], ["delete", "Delete the row"], ["change-date", "Backdate it by 120 days"],
  ["backdated-record", "Add a new record with an old date"], ["one-key", "Correct it with one stolen key"],
  ["mass-corrections", "Push through 12 corrections"], ["rewrite-history", "Rewrite the public log"], ["split-view", "Show two different histories"],
];

function PhoneCode({ path, label }: { path: string; label: string }) {
  const [src, setSrc] = useState("");
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = location.origin + path;
    setUrl(u);
    QRCode.toString(u, { type: "svg", margin: 2, color: { dark: "#171233ff" } }).then(setSrc);
  }, [path]);
  return (
    <div>
      <div className="qr" dangerouslySetInnerHTML={{ __html: src }} />
      <p className="small"><a href={url}>{label}</a></p>
    </div>
  );
}

function Mismatch({ f }: { f: Finding }) {
  const c = f.changed?.[0];
  if (f.kind === "missing") return <p className="note bad"><b>Entry {f.leaf} is in the log, but its row is gone from the database.</b></p>;
  if (f.kind === "late") return <p className="note bad"><b>Entry {f.leaf} is dated {f.claimed_date}, but it entered the log after {clock(f.logged_after)}.</b></p>;
  if (f.kind === "duplicate") return <p className="note bad"><b>Survey {f.survey} has two separate histories.</b></p>;
  if (f.kind === "unlogged") return <p className="note bad"><b>The database holds a row that was never logged.</b></p>;
  return (
    <div className={`versus ${c?.field === "area" ? "" : "words"}`}>
      <div>First logged<strong>{c ? c.logged || "blank" : "Unknown"}{c?.field === "area" && " ha"}</strong>
        <span className="small">{c ? NAMES[c.field] : ""}</span><br /><code>{brief(f.logged_fingerprint ?? "")}</code></div>
      <div>Database says now<strong>{c ? c.now || "blank" : "Unknown"}{c?.field === "area" && " ha"}</strong>
        <span className="small">Fingerprint does not match</span><br /><code>{brief(f.observed_fingerprint ?? "")}</code></div>
    </div>
  );
}

export default function Demo() {
  const { view, error, busy, act, restart } = useWorld(2000);
  const [chosen, setChosen] = useState<number | null>(null);
  const [area, setArea] = useState("1.75");
  const [fixed, setFixed] = useState("1.30");
  const [phones, setPhones] = useState(false);
  const [fork, setFork] = useState<Record<string, { svg: string; size: number; root: string; cosigned: number }> | null>(null);

  if (!view) return <p>{error || "Drawing the survey sheet…"}</p>;
  const story = view.story?.history ?? [];
  const newest = story.at(-1);
  const findings = view.findings.filter((f) => f.kind === "changed" || f.kind === "missing");
  const alarms = view.findings;
  const tampered = findings.length > 0;
  const step = !newest ? 1 : alarms.length ? 3 : newest.version > 1 ? 5 : 2;
  const cls = (n: number) => (step === n ? "now" : step < n ? "wait" : "");
  const same = view.observed_root === view.checkpoint.root;

  const correct = async () => {
    if (alarms.length) await act("restore");
    await act("correct", { record: view.story!.record, changes: { area: fixed }, reason: "RE-SURVEY" });
    setChosen(null);
  };
  const showFork = async () => { if (await act("attack/split-view")) setFork(await api(`/w/${view.id}/fork`)); };

  return (
    <>
      <Hero view={view} busy={busy} area={area}
        onIssue={() => act("story")}
        onChange={() => { setChosen(null); act("attack/edit-area", { value: area }); }}
        onCorrect={correct}
        onRestart={() => { setChosen(null); setFork(null); restart(); }} />
      {error && <p className="note bad" role="alert">{error}.</p>}
      <h2 className="band" id="steps">The whole log, step by step</h2>
      <p className="lede">Each plot on this sheet is one government record in the public log.</p>
      <div className="demo">
        <div>
          <div className="map">
            <SurveyMap view={view} chosen={chosen} onChoose={setChosen} />
            <div className="titleblock">
              <div>Entries<b>{view.size}</b></div>
              <div>Last checkpoint<b>{clock(view.checkpoint.time)}</b></div>
              <div>Signed root<b className="mono">{brief(view.checkpoint.root)}</b></div>
              <div>Witnesses<b className={view.pending ? "bad" : "good"}>{view.pending ? `${view.pending.signed} of 3, not trusted` : `${view.witnesses.filter((w) => w.signed).length} of 3 signed`}</b></div>
            </div>
          </div>
          <p className="legend">
            <span style={{ ["--c" as string]: "var(--land)" }}>7/12 extracts</span><span style={{ ["--c" as string]: "var(--rti)" }}>RTI</span>
            <span style={{ ["--c" as string]: "var(--cert)" }}>Certificates</span><span style={{ ["--c" as string]: "var(--key)" }}>Officer keys</span>
            <span style={{ ["--c" as string]: "var(--bad)" }}>Does not match the log</span>
          </p>
          {chosen !== null && !tampered && (
            <p className="note good" style={{ marginTop: ".7rem" }}>To prove entry {chosen} is in the log, a phone needs only the numbered green blocks: one hash for each. The other plots stay out of it.</p>
          )}
          <div className="roots" aria-live="polite">
            <div>Root signed by the witnesses<span className="mono">{brief(view.checkpoint.root)}</span></div>
            <div className={same ? "" : "bad-side"}>Root rebuilt from the department&apos;s database<span className={`mono ${same ? "good" : "bad"}`}>{brief(view.observed_root)}</span></div>
          </div>
          <div className="section">
            <h2>Three outside witnesses. Any two must agree.</h2>
            <div className="wits">
              {view.witnesses.map((w, n) => (
                <div key={w.id} className={`wit ${w.up ? "" : "off"}`}>
                  <h3>{w.name}</h3>
                  <span className="small">{!w.up ? "Switched off" : view.pending ? (w.signed_pending ? "Signed the new checkpoint" : "Waiting") : `Signed ${clock(w.signed)}`}</span>
                  <button className="btn" disabled={busy} onClick={() => act(`witness/${n}`)}>{w.up ? "Switch off" : "Switch on"}</button>
                </div>
              ))}
            </div>
            {view.pending && <p className="note bad" style={{ marginTop: ".7rem" }}>The newest entries have {view.pending.signed} signature{view.pending.signed === 1 ? "" : "s"}. No phone will trust them until a second witness signs.</p>}
          </div>
          <div className="cols">
            <div className="sheet pad stack">
              <h2>Use your own phone</h2>
              {phones ? <div className="phones">
                <PhoneCode path={`/verify/?w=${view.id}`} label="Check a paper copy" />
                <PhoneCode path={`/clerk/?w=${view.id}`} label="Play the corrupt clerk" />
              </div> : <><p>Scan a paper copy, or try to cheat the log yourself.</p><button className="btn" onClick={() => setPhones(true)}>Show the codes to scan</button></>}
            </div>
            <Alerts view={view} />
          </div>
          {view.refusals.length > 0 && (
            <div className="section stack">
              <h2>What the witnesses refused</h2>
              <p className="note bad">{view.refusals[0].reason}. {new Set(view.refusals.filter((r) => r.reason === view.refusals[0].reason).map((r) => r.witness)).size} witnesses refused to sign and kept both signed checkpoints as evidence.</p>
              {(view.fork || fork) && !fork && <button className="btn" onClick={async () => setFork(await api(`/w/${view.id}/fork`))}>Show both checkpoints as codes</button>}
              {fork && (
                <div className="stack">
                  <p>On two phones, open Citizen check, then &quot;Compare two phones&quot;. Scan the left code with one and the right code with the other, then let them scan each other.</p>
                  <div className="phones">
                    {[["shown_to_all", "What everyone else sees"], ["shown_to_one", "What one citizen is shown"]].map(([k, t]) => fork[k] && (
                      <div key={k} className="sheet pad"><h3>{t}</h3><div className="qr" dangerouslySetInnerHTML={{ __html: fork[k].svg }} />
                        <p className="small">Size {fork[k].size}, root <code>{brief(fork[k].root)}</code>, {fork[k].cosigned} witness signatures</p></div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="stack">
          <ol className="steps">
            <li className={cls(1)}><div className="stack">
              <h2><span>1</span>Issue</h2>
              {!newest ? <>
                <p>Survey 45/2, area 1.25 ha. Two officers sign, the log adds a fingerprint, and the witnesses co-sign.</p>
                <button className="btn main" disabled={busy} onClick={() => act("story")}>Issue the 7/12 for survey 45/2</button>
              </> : <>
                <p>Survey 45/2 is entry {story[0].i}, signed by two officers.</p>
                <div className="row">
                  <Link className="btn" href={`/print/?w=${view.id}&leaf=${newest.i}`} target="_blank">Print the paper copy</Link>
                  <button className="btn" onClick={() => setChosen(chosen === newest.i ? null : newest.i)}>{chosen === newest.i ? "Hide its proof" : "Show its proof"}</button>
                </div>
              </>}
            </div></li>
            <li className={cls(2)}><div className="stack">
              <h2><span>2</span>Change it silently</h2>
              <p>An insider opens the department&apos;s own database and edits the area. Nothing is sent to the log.</p>
              {newest && !tampered && (
                <form className="row" onSubmit={(e) => { e.preventDefault(); setChosen(null); act("attack/edit-area", { value: area }); }}>
                  <input className="inline" style={{ width: "6.5rem" }} aria-label="New area in hectares" inputMode="decimal" value={area} onChange={(e) => setArea(e.target.value)} />
                  <button className="btn danger" disabled={busy}>Change the area</button>
                </form>
              )}
              {newest && (
                <details><summary>Try another attack</summary>
                  <div className="attacks">
                    {OTHER.map(([k, t]) => <button key={k} className="btn danger" disabled={busy} onClick={() => { setChosen(null); k === "split-view" ? showFork() : act(`attack/${k}`); }}>{t}</button>)}
                  </div>
                </details>
              )}
            </div></li>
            <li className={cls(3)}><div className="stack" aria-live="polite">
              <h2><span>3</span>Detect</h2>
              {alarms.length ? <>
                {alarms.slice(0, 3).map((f) => <Mismatch key={`${f.kind}${f.leaf}`} f={f} />)}
                <p>The auditor found this at {clock(alarms[0].detected_at)}. The public log holds no area at all, only the fingerprint that proves which value is original.</p>
                {alarms[0].leaf !== null && <a className="btn" href={`/api/w/${view.id}/evidence/${alarms[0].leaf}`}>Download the evidence file</a>}
              </> : <p>The auditor compares every row with the log. {newest ? "Right now they all match." : ""}</p>}
            </div></li>
            <li className={cls(4) || (step === 3 ? "now" : "")}><div className="stack">
              <h2><span>4</span>Correct it properly</h2>
              {newest && newest.version > 1 && !alarms.length ? (
                <p className="note good">Version {newest.version} is now the newest. Version {newest.version - 1} stays in the log, marked as superseded.</p>
              ) : <p>A real correction needs two officers and becomes a new entry linked to the old one.</p>}
              {newest && <form className="row" onSubmit={(e) => { e.preventDefault(); correct(); }}>
                <input className="inline" style={{ width: "6.5rem" }} aria-label="Corrected area in hectares" inputMode="decimal" value={fixed} onChange={(e) => setFixed(e.target.value)} />
                <button className="btn main" disabled={busy}>{alarms.length ? "Restore, then log the correction" : "Log a correction"}</button>
              </form>}
              {alarms.length > 0 && <button className="btn" disabled={busy} onClick={() => act("restore")}>Only restore the original</button>}
              {newest && newest.version > 1 && <Link href={`/registrar/?w=${view.id}`}>See what a registrar sees</Link>}
            </div></li>
          </ol>
          <button className="btn" disabled={busy} onClick={() => { setChosen(null); setFork(null); restart(); }}>Start again with a clean log</button>
        </div>
      </div>
    </>
  );
}

function Alerts({ view }: { view: View }) {
  const a = view.alerts[0];
  if (!a) return null;
  const what: Record<string, string> = { new: "नवीन नोंद झाली", correction: "नोंदीत बदल झाला", attempt: "दुसरी नोंद करण्याचा प्रयत्न झाला", revoked: "नोंद रद्द झाली" };
  return (
    <div className="sheet pad stack">
      <h2>Message to the owner</h2>
      <p lang="mr">गट क्र. {a.survey}: {what[a.kind]}. ही माहिती तुमची नसल्यास तलाठी कार्यालयात संपर्क करा.</p>
      <p className="small soft">Simulated SMS, {clock(a.time)}. It never carries a link or asks for an OTP.</p>
    </div>
  );
}
