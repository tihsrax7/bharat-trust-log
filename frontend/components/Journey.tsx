"use client";
import Link from "next/link";
import { useState } from "react";
import { PARCEL_ICON } from "@/components/SurveySheet";
import { api, brief, clock, day, NAMES, type Finding, type View } from "@/lib/api";
import { leading, RESTORABLE, signed, toNumber, type Incident, type Stage } from "@/lib/story";

const OTHER: [string, string][] = [
  ["edit-owner", "Change the owner's name"], ["delete", "Delete the row"], ["change-date", "Backdate it by 120 days"],
  ["backdated-record", "Add a new record with an old date"], ["one-key", "Correct it with one stolen key"],
  ["mass-corrections", "Push through 12 corrections"], ["rewrite-history", "Rewrite the public log"], ["split-view", "Show two different histories"],
];
const STEPS = ["Issue", "Change", "Detect", "Correct"];
const NEXT: Record<Stage, string> = {
  issue: "Two officers sign a sample 7/12 for survey 45/2.",
  change: "Now edit the area in the office's own database. Nothing is sent to the log.",
  detect: "The auditor compared the office row with the log. Read the difference, then review the correction.",
  correct: "Check what will be recorded before you commit.",
  done: "Both versions stay in the log. See how a registrar reads them.",
};
type Fork = Record<string, { svg: string; size: number; root: string; cosigned: number }>;

export type JourneyProps = {
  view: View; stage: Stage; busy: boolean; heroHasStart: boolean; incident: Incident | null; restored: boolean;
  onIssue: () => void; onEdit: (value: string) => void; onScenario: (name: string) => void;
  onReview: (on: boolean) => void; onRestore: () => void; onCorrect: (value: string, restoreFirst: boolean) => void;
  onProof: (leaf: number) => void; onAgain: () => void; onReset: () => void;
};

export function Journey(p: JourneyProps) {
  const { view, stage } = p;
  const [peek, setPeek] = useState<number | null>(null);
  const at = { issue: 0, change: 1, detect: 2, correct: 3, done: 3 }[stage];
  const show = peek !== null && peek < at ? peek : null;
  return (
    <section className="journey" id="steps" aria-labelledby="steps-title">
      <h2 id="steps-title" className="sr">Walkthrough for survey 45/2</h2>
      <ol className="rail">
        {STEPS.map((name, n) => {
          const done = n < at || (stage === "done" && n === 3);
          return (
            <li key={name} className={done ? "done" : n === at ? "now" : ""} aria-current={n === at ? "step" : undefined}>
              <button type="button" disabled={n > at} onClick={() => setPeek(n === at ? null : n)} aria-label={`${name}${done ? ", completed" : n === at ? ", current step" : ", not reached"}`}>
                <b aria-hidden="true">{done ? "✓" : n + 1}</b>{name}
              </button>
            </li>
          );
        })}
      </ol>
      <p className="rail-next" aria-live="polite">{show !== null ? "Looking back. Nothing is sent again." : NEXT[stage]}</p>
      {show !== null ? <Peek {...p} step={show} back={() => setPeek(null)} />
        : stage === "issue" ? <Issue {...p} />
          : stage === "change" ? <Change key="change" {...p} />
            : stage === "detect" ? <Detect {...p} />
              : stage === "correct" ? <Correct {...p} />
                : <Done {...p} />}
    </section>
  );
}

const Parcel = ({ bad }: { bad?: boolean }) => (
  <svg width="33" height="31" viewBox="0 0 33 31" aria-hidden="true"><path d={PARCEL_ICON} fill={bad ? "#fbeeec" : "#d9e9dd"} stroke={bad ? "#b32c21" : "#07594e"} strokeWidth="2.4" /></svg>
);

function Record({ view }: { view: View }) {
  const h = view.story!.history, v = h.at(-1)!, f = v.fields ?? {};
  const onCheckpoint = view.witnesses.filter((w) => w.signed).length;
  return (
    <article className="doc appear">
      <div className="doc-head">
        <div className="row"><Parcel /><div><h3>Survey {f.survey}, {f.village}</h3><span className="small soft">Sample 7/12 land extract · entry {v.i} · issued {day(v.date)}</span></div></div>
        <span className="state ok">Logged</span>
      </div>
      <dl className="pairs">
        <dt>Area</dt><dd>{f.area} ha</dd>
        <dt>Owner (synthetic)</dt><dd>{f.owner}</dd>
        <dt>Officer signatures</dt><dd>{v.signers.length} of 2: {v.signers.join(", ")}</dd>
        <dt>Witnesses</dt><dd>{view.pending ? <span className="state wait">{view.pending.signed} signature on the newest entries, {view.quorum} needed</span> : `${onCheckpoint} of 3 signed the last checkpoint (${view.quorum} required)`}</dd>
      </dl>
      <p className="small soft" style={{ marginTop: 12 }}>Made public: a salted fingerprint, the record type, office, date, version and signing key IDs. The names and the area stay in the office.</p>
    </article>
  );
}

function PaperActions({ view, leaf, onProof, label = "Print copy" }: { view: View; leaf: number; onProof: (n: number) => void; label?: string }) {
  return (
    <div className="row">
      <Link className="btn" href={`/print/?w=${view.id}&leaf=${leaf}`} target="_blank">{label}</Link>
      <button type="button" className="btn" onClick={() => onProof(leaf)}>View inclusion proof</button>
    </div>
  );
}

function Issue({ busy, heroHasStart, onIssue }: JourneyProps) {
  return (
    <div className="stage">
      <div className="stage-main">
        <div className="doc">
          <div className="doc-head"><div className="row"><Parcel /><div><h3>Survey 45/2, वडगाव</h3><span className="small soft">Sample 7/12 land extract</span></div></div><span className="state wait">Not issued</span></div>
          <dl className="pairs"><dt>Area to be recorded</dt><dd>1.25 ha</dd><dt>Signatures needed</dt><dd>Two officers</dd><dt>Then</dt><dd>Witnesses co-sign the log&apos;s checkpoint</dd></dl>
        </div>
      </div>
      <div className="stage-side stack">
        <h3>Start with a signed record</h3>
        <p className="soft">The log keeps a fingerprint of what was issued. That is what a later edit is compared with.</p>
        {heroHasStart ? <p className="note">Press <b>Issue sample 7/12</b> at the top of the page.</p>
          : <button type="button" className="btn primary" disabled={busy} onClick={onIssue}>{busy ? "Issuing…" : "Issue sample 7/12"}</button>}
      </div>
    </div>
  );
}

function Change(p: JourneyProps) {
  const { view, busy } = p;
  const v = view.story!.history.at(-1)!, was = v.fields?.area ?? "";
  const [value, setValue] = useState(toNumber(was) === 1.75 ? "2.00" : "1.75");
  const next = toNumber(value), diff = next - toNumber(was);
  const attempt = view.attempts.at(-1);
  return (
    <div className="stack-l">
      {p.restored && <p className="note appear" role="status">The original value is back in the office database. No new version was recorded.</p>}
      <Refusals view={view} />
      {attempt && <p className="note review">Refused: {attempt.text}.</p>}
      <div className="stage">
        <div className="stage-main stack"><Record view={view} /><PaperActions view={view} leaf={v.i} onProof={p.onProof} /></div>
        <form className="stage-side stack" onSubmit={(e) => { e.preventDefault(); p.onEdit(value); }}>
          <p className="small soft">Previous area</p>
          <p style={{ fontFamily: "var(--serif)", fontSize: 34, lineHeight: 1 }}>{was} ha</p>
          <label className="field">New area in hectares
            <input className="input" style={{ fontSize: 34, fontFamily: "var(--serif)", minHeight: 68 }} inputMode="decimal" maxLength={12} value={value} onChange={(e) => setValue(e.target.value)} />
          </label>
          <p className="num" aria-live="polite">{Number.isFinite(diff) ? <>Difference <b>{signed(diff)} ha</b></> : "Enter an area such as 1.75"}</p>
          <button className="btn primary" disabled={busy || !Number.isFinite(next) || diff === 0}>{busy ? "Editing…" : "Simulate office edit"}</button>
          <p className="small soft">This changes only the synthetic office copy.{diff === 0 && " Enter a different area."}</p>
          <details>
            <summary>Other scenarios</summary>
            <div className="stack">
              {OTHER.map(([k, t]) => <button type="button" key={k} className="btn small-btn" style={{ width: "100%" }} disabled={busy} onClick={() => p.onScenario(k)}>{t}</button>)}
              <p className="small soft">Some of these show up in the <Link href={`/auditor/?w=${view.id}`}>Auditor</Link> as a pattern to review.</p>
            </div>
          </details>
          <button type="button" className="btn quiet" onClick={() => p.onReview(true)}>Record a genuine correction instead</button>
        </form>
      </div>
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

/** Underlines the part of the new value that differs from the old one. */
function Marked({ was, now }: { was: string; now: string }) {
  let i = 0;
  while (i < now.length && was[i] === now[i]) i++;
  return <>{now.slice(0, i)}<mark>{now.slice(i)}</mark></>;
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
  const diff = area ? toNumber(c.now) - toNumber(c.logged) : NaN;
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
            <div><span className="label">Original matched copy</span><span className={`fig ${area ? "" : "words"}`}>{c.logged || "blank"}{area && <em>ha</em>}</span></div>
            <div className="changed"><span className="label">Current office copy</span><span className={`fig ${area ? "" : "words"}`}><Marked was={c.logged} now={c.now || "blank"} />{area && <em>ha</em>}</span></div>
            <div><span className="label">Difference</span><span className={`fig ${Number.isFinite(diff) ? "" : "words"}`}>{Number.isFinite(diff) ? <>{signed(diff)}<em>ha</em></> : "Value differs"}</span></div>
          </div>
        ) : (
          <div className="compare-foot"><p>{f.kind === "missing" ? "The log still holds this entry, but the office database no longer has the row."
            : f.kind === "late" ? `The entry is dated ${f.claimed_date}, but it entered the log after ${clock(f.logged_after)}.`
              : f.kind === "duplicate" ? `Survey ${f.survey} was registered twice.`
                : f.kind === "unlogged" ? "The office database holds a row that the log has never seen."
                  : "The stored values no longer give the fingerprint that was logged."}</p></div>
        )}
        <div className="compare-foot">
          {f.kind === "changed" && f.logged_fingerprint && f.observed_fingerprint && <>
            <p>The auditor kept the earlier copy. Its fingerprint matches the witnessed log. The current office copy has a different fingerprint.</p>
            <dl className="pairs small"><dt>Logged fingerprint</dt><dd><code>{f.logged_fingerprint}</code></dd><dt>Office copy now</dt><dd><code>{f.observed_fingerprint}</code></dd></dl>
          </>}
          {view.findings.length > 1 && <p className="small soft">{view.findings.length - 1} more finding{view.findings.length > 2 ? "s" : ""} in the <Link href={`/auditor/?w=${view.id}`}>Auditor</Link>.</p>}
          <div className="row">
            {fixable ? <button type="button" className="btn primary" disabled={busy} onClick={() => p.onReview(true)}>Review correction</button>
              : <Link className="btn primary" href={`/auditor/?w=${view.id}`}>Open the Auditor</Link>}
            {f.leaf !== null && <a className="btn" href={`/api/w/${view.id}/evidence/${f.leaf}`}>Download evidence</a>}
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
  const [value, setValue] = useState(toNumber(logged) === 1.3 ? "1.35" : "1.30");
  const next = toNumber(value), same = next === toNumber(logged);
  return (
    <form className="stage" onSubmit={(e) => { e.preventDefault(); p.onCorrect(value, bad); }}>
      <div className="stage-main doc appear">
        <div className="doc-head"><div className="row"><Parcel /><h3>What will be recorded</h3></div><span className="state info">Not recorded yet</span></div>
        <dl className="pairs">
          <dt>New version</dt><dd>Version {v.version + 1}, survey {v.fields?.survey}</dd>
          <dt>Area</dt><dd>{logged} ha <span aria-label="becomes">→</span> {Number.isFinite(next) ? next.toFixed(2) : "—"} ha</dd>
          <dt>Links to</dt><dd>Entry {v.i}, version {v.version}. It stays in the log.</dd>
          <dt>Signed by</dt><dd>Two officers</dd>
          <dt>Reason code</dt><dd>Re-survey</dd>
        </dl>
      </div>
      <div className="stage-side stack">
        <label className="field">Corrected area in hectares<input className="input" inputMode="decimal" maxLength={12} value={value} onChange={(e) => setValue(e.target.value)} /></label>
        {bad && <p className="small soft">The office copy is altered. It must be restored first, so the correction starts from the original.</p>}
        <button className="btn primary" disabled={busy || !Number.isFinite(next) || same}>{busy ? "Recording…" : bad ? "Restore and record correction" : "Record correction"}</button>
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
        <li key={v.i} className={v.i === newest.i ? "current appear" : "old"}>
          <b className="v">Version {v.version} · {v.fields?.area ?? "removed"}{v.fields && " ha"} · {v.i === newest.i ? "Current" : "Superseded"}</b>
          <p className="small soft">Entry {v.i}, {day(v.date)}, signed by {v.signers.join(" and ")}</p>
        </li>
      ))}
      {mine && (
        <li className="incident">
          <b>Separate incident: {mine.field === "area" ? `${mine.now} ha` : mine.now} appeared only in the office database</b>
          <p className="small">Seen {clock(mine.at)} by this browser. It was never signed and is not a version.</p>
        </li>
      )}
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
          <div className="doc-head"><h2>Correction recorded</h2><span className="state ok">Matches the log</span></div>
          <Versions view={view} incident={p.incident} />
        </div>
        <div className="stage-side stack">
          <Link className="btn primary" style={{ width: "100%" }} href={`/registrar/?w=${view.id}`}>View as registrar</Link>
          <PaperActions view={view} leaf={v.i} onProof={p.onProof} label="Print current copy" />
          <button type="button" className="btn quiet" onClick={p.onAgain}>Make another office edit</button>
          <button type="button" className="btn quiet" onClick={p.onReset}>Reset demo</button>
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
      {step === 0 && <Record view={view} />}
      {step === 1 && <div className="doc"><h3>The office edit</h3><p>{incident ? `${NAMES[incident.field] ?? incident.field} was changed from ${incident.logged} to ${incident.now} in the office database only.` : `This browser has no note of an office edit. Version 1 was logged with ${v.fields?.area} ha.`}</p></div>}
      {step === 2 && <div className="doc"><h3>The detection</h3><p>{incident ? `The auditor compared ${incident.now} with the logged ${incident.logged} at ${clock(incident.at)}.` : "This browser has no note of a mismatch."}</p></div>}
      <div><button type="button" className="btn" onClick={back}>Back to the current step</button></div>
    </div>
  );
}
