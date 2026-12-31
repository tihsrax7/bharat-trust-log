"use client";
import { ReportLink } from "@/components/ReportLink";
import Link from "next/link";
import { Fragment, useState } from "react";
import { Icon } from "./Icon";
import { JudgeChange, OriginalCheck } from "./Judge";
import { PhoneCode } from "./PhoneCode";
import { api, brief, clock, day, NAMES, type Finding, type View } from "@/lib/api";
import { squareMetres, hectares, difference } from "@/lib/area";
import { leading, RESTORABLE, type Incident, type Stage } from "@/lib/story";

const OTHER: [string, string][] = [
  ["edit-owner", "Change the owner's name"], ["delete", "Delete the row"], ["change-date", "Backdate it by 120 days"],
  ["backdated-record", "Add a new record with an old date"], ["one-key", "Correct it with one stolen key"],
  ["mass-corrections", "Push through 12 corrections"], ["rewrite-history", "Rewrite the public log"], ["split-view", "Show two different histories"],
];
const STEPS = ["Issue", "Change", "Detect", "Correct"];
const NEXT: Record<Stage, string> = {
  issue: "Two officers sign a sample 7/12 for survey 45/2.",
  change: "Now edit the area in the office's own database. Nothing is sent to the log.",
  detect: "Review the finding and save any available evidence before making a correction.",
  correct: "Check what will be recorded before you commit.",
  done: "Both versions stay in the log. See how a registrar reads them.",
};
type Fork = Record<string, { svg: string; size: number; root: string; cosigned: number }>;

export type JourneyProps = {
  judge: boolean; original?: string; view: View; stage: Stage; busy: boolean; error: string; incident: Incident | null; restored: boolean;
  onIssue: () => void; onEdit: (value: string) => void; onScenario: (name: string, value?: string) => void;
  onReview: (on: boolean) => void; onRestore: () => void; onCorrect: (value: string, restoreFirst: boolean) => void;
  onProof: (leaf: number) => void; onAgain: () => void; onReset: () => void;
};

export function Journey(p: JourneyProps) {
  const { view, stage } = p;
  const [peek, setPeek] = useState<number | null>(null);
  const steps = p.judge ? [...STEPS, "Verify"] : STEPS;
  const at = { issue: 0, change: 1, detect: 2, correct: 3, done: steps.length - 1 }[stage];
  const show = peek !== null && peek < at ? peek : null;
  return (
    <section className="journey" id="steps" tabIndex={-1} aria-labelledby="steps-title">
      <div className="row between"><h2 id="steps-title">{p.judge ? "Survey 45/2" : "Interactive demo"}</h2><span className="eyebrow">{p.judge ? `Step 0${at + 1} of 05` : stage === "done" ? "Complete" : `Survey 45/2 · Step 0${at + 1} of 04`}</span></div>
      {p.error && <p className="alert-box" role="alert">{p.error}. <button className="btn small-btn" onClick={() => location.reload()}>Reload</button></p>}
      <ol className={p.judge ? "rail five" : "rail"}>
        {steps.map((name, n) => {
          const done = n < at || (stage === "done" && n === 3);
          return (
            <li key={name} className={done ? "done" : n === at ? "now" : ""} aria-current={n === at ? "step" : undefined}>
              <button type="button" disabled={n > at} onClick={() => setPeek(n === at ? null : n)}>
                <b>{done ? <Icon name="check" size={16}/> : `0${n + 1}`}</b>{name}<span className="sr">{done ? ", completed" : n === at ? ", current step" : ", not reached"}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="rail-next" aria-live="polite">{show !== null ? "Looking back. Nothing is sent again." : p.judge && stage === "done" ? "Compare the first copy with the signed correction." : p.judge && stage === "change" ? "Choose an edit below or hand the clerk’s role to a second person." : NEXT[stage]}</p>
      {show !== null ? <Peek {...p} step={show} back={() => setPeek(null)} />
        : stage === "issue" ? <Issue {...p} />
          : stage === "change" ? <Change key="change" {...p} />
            : stage === "detect" ? <Detect {...p} />
              : stage === "correct" ? <Correct {...p} />
                : <Done {...p} />}
    </section>
  );
}

function Record({ view, first = false }: { view: View; first?: boolean }) {
  const v = view.story?.history.at(first ? 0 : -1);
  const fields = v?.fields;
  const signed = v && v.i < view.checkpoint.size;
  const witnesses = signed ? view.witnesses.filter(w => w.signed).length : view.pending?.signed ?? 0;
  return (
    <article className="doc record appear">
      <div className="doc-head">
        <div className="row"><Icon name="doc" size={32}/><div><h3>7/12 Land Extract</h3><span className="small soft">Maharashtra · <span lang="mr">सातबारा उतारा</span> · Sample</span></div></div>
        <span className={`state ${signed ? "ok" : "wait"}`}>{signed ? "Witnessed" : v ? "Awaiting witnesses" : "Not issued"}</span>
      </div>
      <div className="record-data">
        <div>Survey no.<b>{fields?.survey ?? "45/2"}</b></div>
        <div>Village<b lang="mr">{fields?.village ?? "वडगाव"}</b></div>
        <div>Area<b>{fields?.area ?? (v ? "—" : "1.25")} ha</b></div>
      </div>
      <dl className="pairs">
        <dt>Version</dt><dd>{v ? `${v.version} · Entry ${v.i} · ${day(v.date)}` : "1 · Draft"}</dd>
        <dt>Owner</dt><dd lang="mr">{fields?.owner ?? (v ? "—" : "सुनीता पाटील")}</dd>
        <dt>Issuing office</dt><dd>{v?.office ?? "REV-SHIVPUR"}</dd>
        <dt>Officer signatures</dt><dd>{v ? <>{v.signers.length} of 2 · <code>{v.signers.join(", ")}</code></> : "Two required"}</dd>
        <dt>Witnesses</dt><dd>{v ? `${witnesses} of ${view.witnesses.length} signed` : `${view.quorum} of ${view.witnesses.length} required`}</dd>
        <dt>Inclusion proof</dt><dd>{signed ? "Available in the QR" : "Available after witnessing"}</dd>
      </dl>
    </article>
  );
}

function PaperActions({ view, leaf, onProof, label = "Print copy" }: { view: View; leaf: number; onProof: (n: number) => void; label?: string }) {
  return (
    <div className="row">
      {leaf < view.checkpoint.size ? <Link className="btn" href={`/print/?w=${view.id}&leaf=${leaf}`} target="_blank"><Icon name="print"/>{label}</Link> : <a href="#witnesses">Check witness availability</a>}
      <button type="button" className="btn" onClick={() => onProof(leaf)}>View inclusion proof</button>
    </div>
  );
}

function Issue({ view, busy, onIssue }: JourneyProps) {
  return (
    <div className="stage">
      <div className="stage-main"><Record view={view}/></div>
      <div className="stage-side stack">
        <h3>Start with a signed record</h3>
        <p className="soft">The log keeps a fingerprint of what was issued. That is what a later edit is compared with.</p>
        <p className="soft">The public log holds a fingerprint, metadata and signing key IDs. Anyone with this demo link can see the synthetic office fields.</p>
        <button type="button" className="btn primary" disabled={busy} onClick={onIssue}>{busy ? "Issuing…" : "Issue sample 7/12"}<Icon name="arrow"/></button>
      </div>
    </div>
  );
}

function Change(p: JourneyProps) {
  const { view, busy } = p;
  const v = view.story!.history.at(-1)!, was = v.fields?.area ?? "";
  const [value, setValue] = useState(squareMetres(was) === 17500 ? "2.00" : "1.75");
  const diff = difference(was, value);
  const attempt = view.attempts[0];
  // The auditor can restore a row only after saving a witnessed original.
  if (v.i >= view.checkpoint.size) return <div className="stack">
    <Record view={view}/>
    <p className="note review" role="status">Wait for the auditor to save the witnessed original before editing. <a href="#witnesses">Restore witness availability</a></p>
  </div>;
  return (
    <div className="stack-l">
      {p.restored && <p className="note appear" role="status">The original value is back in the office database. No new version was recorded.</p>}
      <Refusals view={view} />
      {view.pending && <p className="note review" role="status">Other entries are awaiting witnesses. <a href="#witnesses">Check witness availability</a>.</p>}
      {attempt && <p className="note review">Refused: {attempt.text}.</p>}
      {p.judge ? <JudgeChange {...p}/> : <div className="stage">
        <div className="stage-main stack"><Record view={view} /><PaperActions view={view} leaf={v.i} onProof={p.onProof} /></div>
        <form className="stage-side stack" onSubmit={(e) => { e.preventDefault(); p.onEdit(value); }}>
          <h3>Edit the office copy</h3>
          <p className="soft">Recorded area · {was} ha</p>
          <label className="field">New area in hectares
            <input className="input" style={{ fontSize: 26 }} inputMode="decimal" maxLength={12} value={value} onChange={(e) => setValue(e.target.value)} />
          </label>
          <p className="num" aria-live="polite">{diff ? <>Difference <b>{diff.ha} ha · {diff.equivalent}</b></> : "Use up to 5 whole digits and 4 decimal places."}</p>
          <button className="btn primary" disabled={busy || !diff?.metres}>{busy ? "Editing…" : "Simulate office edit"}</button>
          <p className="small soft">This changes only the synthetic office copy.{diff?.metres === 0 && " Enter a different area."}</p>
          <details className="scenario">
            <summary><Icon name="phone"/>Play the clerk on a phone</summary>
            <PhoneCode path={`/clerk/?w=${view.id}`} title="Office simulation" about="Scan with a phone on the same network to edit this sandbox. A localhost link only works on this device."/>
          </details>
          <details className="scenario">
            <summary><Icon name="lab"/>Other scenarios ({OTHER.length})</summary>
            <div className="stack">
              {OTHER.map(([k, t]) => <button type="button" key={k} className="btn small-btn" style={{ width: "100%" }} disabled={busy} onClick={() => p.onScenario(k)}>{t}</button>)}
              <p className="small soft">Some of these show up in the <Link href={`/auditor/?w=${view.id}`}>Auditor</Link> as a pattern to review.</p>
            </div>
          </details>
          <button type="button" className="btn quiet" onClick={() => p.onReview(true)}>Record a genuine correction instead</button>
        </form>
      </div>}
    </div>
  );
}

function Refusals({ view }: { view: View }) {
  const [fork, setFork] = useState<Fork | null>(null);
  const r = view.refusals[0];
  if (!r) return null;
  const n = new Set(view.refusals.filter((x) => x.reason === r.reason).map((x) => x.witness)).size;
  return (
    <div className="alert-box stack appear">
      <p><span className="state bad">Witnesses refused to sign</span></p>
      <p>{r.reason}. {n} witness{n > 1 ? "es" : ""} kept both signed checkpoints as evidence.</p>
      {view.fork && !fork && <button type="button" className="btn small-btn" onClick={() => api<Fork>(`/w/${view.id}/fork`).then(setFork, () => {})}>Show both checkpoints as codes</button>}
      {fork && <>
        <p className="small">On two phones, open Citizen check, then &quot;Compare two phones&quot;. Scan one code with each, then let them scan each other.</p>
        <div className="phones">
          {[["shown_to_all", "What everyone else sees"], ["shown_to_one", "What one citizen is shown"]].map(([k, t]) => fork[k] && (
            <div key={k} className="stack"><h3>{t}</h3><div className="qr" role="img" aria-label={`Checkpoint code: ${t}`} dangerouslySetInnerHTML={{ __html: fork[k].svg }} />
              <p className="small">Size {fork[k].size}, root <code>{brief(fork[k].root)}</code>, {fork[k].cosigned} witness signatures</p></div>
          ))}
        </div>
      </>}
    </div>
  );
}

/** Align graphemes so unchanged suffixes and Devanagari clusters stay intact. */
function Marked({ was, now }: { was: string; now: string }) {
  const split = (s: string) => typeof Intl.Segmenter === "function"
    ? Array.from(new Intl.Segmenter().segment(s), x => x.segment) : Array.from(s);
  const a = split(was), b = split(now);
  const lengths = Array.from({length: a.length + 1}, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      lengths[i][j] = a[i] === b[j] ? 1 + lengths[i+1][j+1] : Math.max(lengths[i+1][j], lengths[i][j+1]);
  let i = 0;
  return <>{b.map((char, j) => {
    while (i < a.length && a[i] !== char && lengths[i+1][j] > lengths[i][j+1]) i++;
    if (a[i] === char) { i++; return char; }
    return <mark key={j}>{char}</mark>;
  })}</>;
}

const HEADLINE: Record<Finding["kind"], string> = {
  changed: "The office copy changed.", missing: "The office row is gone.", unlogged: "A row was never logged.",
  late: "A late entry needs review.", duplicate: "One plot has two histories.",
};

function Detect(p: JourneyProps) {
  const { view, busy } = p;
  const f = leading(view.findings), newest = view.story!.history.at(-1)!;
  const c = f.changed?.find((x) => x.field === "area") ?? f.changed?.[0];
  const survey = f.survey ?? (f.leaf === newest.i ? newest.fields?.survey : f.copy?.survey);
  const area = c?.field === "area";
  const diff = area ? difference(c.logged, c.now) : null;
  const long = area && Math.max(c.now.length, c.logged.length) > 5;
  const review = f.kind === "late" || f.kind === "duplicate";
  const fixable = view.findings.some((x) => RESTORABLE.includes(x.kind));
  return (
    <div className="stack-l">
      <article className="compare appear" aria-live="assertive">
        <header className="compare-head">
          <p><span className={`state ${review ? "review" : "bad"}`}>{review ? "Needs review" : "Does not match the log"}</span></p>
          <h2>{HEADLINE[f.kind]}</h2>
          <p className="soft">{survey ? `Survey ${survey}` : "Office record"}{f.leaf !== null && ` · log entry ${f.leaf}`}{c && ` · field: ${NAMES[c.field] ?? c.field}`} · found {clock(f.detected_at)}</p>
        </header>
        {c ? (
          <div className="cells">
            <div><span className="label">Witnessed record</span><span className={`fig ${area ? (long ? "long-value" : "") : "words"}`}><Marked was={c.now} now={c.logged || "blank"}/>{area && <em>ha</em>}</span></div>
            <div className="changed"><span className="label">Current office copy</span><span className={`fig ${area ? (long ? "long-value" : "") : "words"}`}><Marked was={c.logged} now={c.now || "blank"} />{area && <em>ha</em>}</span></div>
            <div><span className="label">Difference</span><span className={`fig ${diff ? (long ? "long-value" : "") : "words"}`}>{diff ? <>{diff.ha}<em>ha</em></> : "Value differs"}</span>
              {diff && <b>{diff.equivalent}</b>}
            </div>
          </div>
        ) : (
          <div className="compare-foot"><p>{f.kind === "missing" ? "The log still holds this entry, but the office database no longer has the row."
            : f.kind === "late" ? `The entry is dated ${f.claimed_date}, but it entered the log after ${clock(f.logged_after)}.`
              : f.kind === "duplicate" ? `Survey ${f.survey} was registered twice.`
                : f.kind === "unlogged" ? "The office database holds a row that the log has never seen."
                  : "The stored values no longer give the fingerprint that was logged."}</p></div>
        )}
        <div className="compare-foot">
          {f.changed?.filter(x => x !== c).map(x => <p key={x.field}><b>{NAMES[x.field] ?? x.field}</b> · {x.logged} → <Marked was={x.logged} now={x.now}/></p>)}
          {f.kind === "changed" && f.logged_fingerprint && f.observed_fingerprint && <details><summary>Inspect fingerprints</summary>
            <p>The auditor kept the earlier copy. Its fingerprint matches the witnessed log. {f.logged_fingerprint !== f.observed_fingerprint ? "The current office copy has a different fingerprint." : "The record fields still match. Check the issue date and metadata."}</p>
            <dl className="pairs small"><dt>Logged fingerprint</dt><dd><code>{f.logged_fingerprint}</code></dd><dt>Office copy now</dt><dd><code>{f.observed_fingerprint}</code></dd></dl>
          </details>}
          {view.findings.length > 1 && <p className="small soft">{view.findings.length - 1} more finding{view.findings.length > 2 ? "s" : ""} in the <Link href={`/auditor/?w=${view.id}`}>Auditor</Link>.</p>}
          <div className="row">
            {fixable ? <button type="button" className="btn primary" disabled={busy} onClick={() => p.onReview(true)}>Review correction</button>
              : <Link className="btn primary" href={`/auditor/?w=${view.id}`}>Open the Auditor</Link>}
            <ReportLink world={view.id} finding={f}/>
            {f.leaf !== null && <a className="btn" href={`/api/w/${view.id}/evidence/${f.leaf}`}><Icon name="download"/>Download evidence</a>}
            {f.leaf !== null && <button type="button" className="btn" onClick={() => p.onProof(f.leaf!)}>Inspect proof</button>}
            {!fixable && <button type="button" className="btn quiet" onClick={p.onReset}>Reset demo</button>}
          </div>
        </div>
      </article>
      <Refusals view={view} />
    </div>
  );
}

function Correct(p: JourneyProps) {
  const { view, busy } = p;
  const v = view.story!.history.at(-1)!, logged = v.fields?.area ?? "";
  const bad = view.findings.some((x) => RESTORABLE.includes(x.kind));
  const [value, setValue] = useState(squareMetres(logged) === 13000 ? "1.35" : "1.30");
  const next = squareMetres(value), same = next === squareMetres(logged);
  return (
    <form className="stage" onSubmit={(e) => { e.preventDefault(); p.onCorrect(value, bad); }}>
      <div className="stage-main doc appear">
        <div className="doc-head"><div className="row"><Icon name="sign"/><h3>What will be recorded</h3></div><span className="state info">Not recorded yet</span></div>
        <dl className="pairs">
          <dt>New version</dt><dd>Version {v.version + 1}, survey {v.fields?.survey}</dd>
          <dt>Area</dt><dd>{logged} ha <span aria-label="becomes">→</span> {Number.isFinite(next) ? hectares(next) : "—"} ha</dd>
          <dt>Links to</dt><dd>Entry {v.i}, version {v.version}. It stays in the log.</dd>
          <dt>Signed by</dt><dd>Two officers</dd>
          <dt>Reason code</dt><dd>Re-survey</dd>
        </dl>
      </div>
      <div className="stage-side stack">
        <label className="field">Corrected area in hectares<input className="input" inputMode="decimal" maxLength={12} value={value} onChange={(e) => setValue(e.target.value)} /></label>
        {bad && <p className="small soft">First restore the original office row. A separate re-survey then records the corrected area as a new version.</p>}
        <button className="btn primary" disabled={busy || !Number.isFinite(next) || same}>{busy ? "Recording…" : bad ? "Restore and record correction" : "Record correction"}</button>
        {!Number.isFinite(next) && <p role="status">Use up to 5 whole digits and 4 decimal places.</p>}
        {same && <p className="small soft">Enter an area different from {logged} ha.</p>}
        {bad && <button type="button" className="btn" disabled={busy} onClick={p.onRestore}>Only restore the original</button>}
        <button type="button" className="btn quiet" onClick={() => p.onReview(false)}>Back</button>
      </div>
    </form>
  );
}

export function Versions({ view, incident }: { view: View; incident: Incident | null }) {
  const h = view.story!.history, newest = h.at(-1)!;
  const mine = incident?.record === view.story!.record ? incident : null;
  return (
    <ol className="timeline">
      {h.map((v) => (
        <Fragment key={v.i}>
          <li className={v.i === newest.i ? "current appear" : "old"}>
            <b className="v">Version {v.version} · {v.fields?.area ?? "removed"}{v.fields && " ha"}</b>
            <p>{v.version === 1 ? "Original preserved" : "Authorized correction"} · {v.i >= view.checkpoint.size ? "Pending witnesses" : v.i === newest.i ? "Current" : "Superseded"}</p>
            <p className="small soft">Entry {v.i}{v.previous !== null && ` links to entry ${v.previous}`} · {day(v.date)} · Signed by <code>{v.signers.join(", ")}</code></p>
          </li>
          {mine && (mine.leaf ?? h[0].i) === v.i && <li className="incident">
            <b>Unauthorized office edit · {mine.now}{mine.field === "area" && " ha"}</b>
            <p className="small">Separate audit incident seen at {clock(mine.at)}. No signed version was created.</p>
          </li>}
        </Fragment>
      ))}
    </ol>
  );
}

function Done(p: JourneyProps) {
  const { view } = p;
  const v = view.story!.history.at(-1)!;
  return (
    <div className="stack-l">
      <Refusals view={view} />
      <div className="stage">
        <div className="stage-main doc appear">
          <div className="doc-head"><h2>Correction recorded</h2>{v.i < view.checkpoint.size ? <span className="state ok">Matches the log</span> : <span className="state wait">Awaiting witnesses</span>}</div>
          <Versions view={view} incident={p.incident} />
        </div>
        <div className="stage-side stack">
          {p.judge && <OriginalCheck key={v.i} view={view} original={p.original}/>}
          <Link className={p.judge ? "btn" : "btn primary"} style={{ width: "100%" }} href={`/registrar/?w=${view.id}`}>View as registrar</Link>
          <PaperActions view={view} leaf={v.i} onProof={p.onProof} label="Print current copy" />
          <button type="button" className="btn quiet" onClick={p.onAgain}>Make another office edit</button>
          <button type="button" className="btn quiet" onClick={p.onReset}>{p.judge ? "Restart walkthrough" : "Reset demo"}</button>
        </div>
      </div>
    </div>
  );
}

function Peek({ step, back, ...p }: JourneyProps & { step: number; back: () => void }) {
  const { view, incident } = p;
  const v = view.story!.history[0];
  return (
    <div className="stack">
      {step === 0 && <Record view={view} first />}
      {step === 1 && <div className="doc"><h3>The office edit</h3><p>{incident ? `${NAMES[incident.field] ?? incident.field} was changed from ${incident.logged} to ${incident.now} in the office database only.` : `This browser has no note of an office edit. Version 1 was logged with ${v.fields?.area} ha.`}</p></div>}
      {step === 3 && <Versions view={view} incident={incident}/>}
      {step === 2 && <div className="doc"><h3>The detection</h3><p>{incident ? `The auditor compared ${incident.now} with the logged ${incident.logged} at ${clock(incident.at)}.` : "This browser has no note of a mismatch."}</p></div>}
      <div><button type="button" className="btn" onClick={back}>Back to the current step</button></div>
    </div>
  );
}
