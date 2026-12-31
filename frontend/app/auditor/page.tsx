"use client";
import { ReportLink } from "@/components/ReportLink";
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { difference } from "@/lib/area";
import { RESTORABLE } from "@/lib/story";
import { Confirm } from "@/components/Confirm";
import { api, clock, NAMES, useWorld, type Finding } from "@/lib/api";

type Radar = { officer: string; name: string; role: string; office: string; entries: number; corrections: number; late: number; active: boolean; flags: { rule: string; value: number; limit: number; usual?: number }[] };
type Officer = { slug: string; name: string; role: string; office: string; active: boolean };
const WITNESS: Record<string, string> = { sic: "information commission witness", iit: "university witness", press: "newspaper witness" };
const pct = (n: number) => `${Math.round(n * 100)}%`;
const RULE: Record<string, (f: Radar["flags"][0]) => string> = {
  share: (f) => `${pct(f.value)} of this officer's entries are corrections. Colleagues: ${pct(f.usual ?? 0)}. Limit: ${pct(f.limit)}`,
  burst: (f) => `${f.value} corrections between two checkpoints. Limit: ${f.limit}`,
  night: (f) => `${f.value} corrections logged between 10 pm and 6 am. Limit: ${f.limit}`,
  volume: (f) => `${f.value} entries between two checkpoints. Limit: ${f.limit}`,
};
const KIND: Record<Finding["kind"], string> = { changed: "Row changed", missing: "Row deleted", unlogged: "Row never logged", late: "Late entry", duplicate: "Two histories" };

function detail(f: Finding) {
  if (f.kind === "changed") return f.changed?.length ? f.changed.map(c => {
    const diff = c.field === "area" ? difference(c.logged, c.now) : null;
    return `${NAMES[c.field] ?? c.field} · logged ${c.logged || "blank"}, now ${c.now || "blank"}${diff ? " (" + diff.ha + " ha · " + diff.equivalent + ")" : ""}`;
  }).join(". ") : "The stored salt or values no longer give the logged fingerprint";
  if (f.kind === "missing") return "The log has this entry, the database does not";
  if (f.kind === "late") return `Dated ${f.claimed_date}, but logged after ${clock(f.logged_after)}`;
  if (f.kind === "duplicate") return `Survey ${f.survey} was registered twice`;
  return `A row dated ${f.claimed_date} has no log entry`;
}

export default function Auditor() {
  const { view, error, busy, act } = useWorld(3000);
  const [radar, setRadar] = useState<Radar[] | null>(null);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [radarFailed, setRadarFailed] = useState(false);
  const [keysFailed, setKeysFailed] = useState(false);
  const [kind, setKind] = useState("");
  const [open, setOpen] = useState(-1);
  const [revoke, setRevoke] = useState<Officer | null>(null);
  const [asked, setAsked] = useState<Officer | null>(null);
  const id = view?.id, size = view?.size;
  useEffect(() => {
    if (!id) return;
    api<Radar[]>(`/w/${id}/radar`).then(r => {setRadar(r); setRadarFailed(false);}, () => setRadarFailed(true));
    api<Officer[]>(`/w/${id}/officers`).then(r => {setOfficers(r); setKeysFailed(false);}, () => setKeysFailed(true));
  }, [id, size, view?.checkpoint.time]);
  if (!view) return <div className="stack" style={{ minHeight: "60vh" }}><h1>Auditor</h1>{error ? <><p className="note bad" role="alert">{error}.</p><button type="button" className="btn" onClick={() => location.reload()}>Try again</button></> : <><p className="soft" role="status">Reading the log…</p><div className="busybar" /></>}</div>;
  const flagged = (radar ?? []).filter((r) => r.flags.length);
  const mismatches = view.findings.filter(f => RESTORABLE.includes(f.kind));
  const rows = view.entries.slice(0,view.checkpoint.size).filter((e) => e[1] !== 5).length;
  const list = view.findings.filter((f) => !kind || f.kind === kind);
  const refused = [...view.refusals.map((r) => ({ t: r.time, s: `${r.reason}. Refused by the ${WITNESS[r.witness.split(".")[0]] ?? "witness"}` })), ...view.attempts.map((a) => ({ t: a.time, s: a.text }))].sort((a, b) => b.t - a.t);
  return (
    <>
      <div className="pagehead">
        <p className="eyebrow">Workspace · Auditor</p>
        <h1>Record integrity</h1>
        <p className="lede">Office records compared with the witnessed log at {clock(view.now)}.</p>
        <nav aria-label="Investigation sections" className="row jump">
          <a href="#findings">Findings</a><a href="#monitor">Witnesses</a><a href="#refused">Refusals</a><a href="#patterns">Correction patterns</a><a href="#keys">Officer keys</a>
        </nav>
      </div>
      <div className="figures">
        <p><b>{rows}</b>Records checked</p><p><b>{view.findings.length}</b>Findings</p><p><b>{mismatches.length}</b>Mismatches</p>
        <p><b>{refused.length}</b>Recent refusals</p><p><b>{radarFailed || !radar ? "—" : flagged.length}</b>Officers to review</p>
      </div>
      <div className="section-head section"><h2 id="findings">Findings</h2>
        <span className={`state ${mismatches.length ? "bad" : view.findings.length || view.pending ? "review" : "ok"}`}>{mismatches.length ? "Mismatch detected" : view.findings.length ? "Needs review" : view.pending ? "New entries awaiting witnesses" : "All checked records match"}</span>
      </div>
      {error && <p className="note bad" role="alert">{error}.</p>}
      {view.findings.length > 0 ? <section className="stack" aria-label="Affected records">
        <div className="row between">
          <label className="field">Show<select value={kind} onChange={(e) => { setKind(e.target.value); setOpen(-1); }}><option value="">All findings</option>{[...new Set(view.findings.map((f) => f.kind))].map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</select></label>
          {!!mismatches.length && <button type="button" className="btn primary" disabled={busy} onClick={() => act("restore")}>Restore changed and deleted rows</button>}
        </div>
        <div className="scroll"><table className="cards">
          <thead><tr><th>Entry</th><th>Finding</th><th>What was found</th><th>Found</th><th><span className="sr">Details</span></th></tr></thead>
          <tbody>{list.map((f, n) => (
            <Fragment key={n}>
              <tr className={RESTORABLE.includes(f.kind) ? "flag" : "review-row"}>
                <td data-label="Entry" className="num">{f.leaf ?? "None"}</td>
                <td data-label="Finding"><span className={`state ${f.kind === "late" || f.kind === "duplicate" ? "review" : "bad"}`}>{KIND[f.kind]}</span></td>
                <td data-label="What">{detail(f)}</td><td data-label="Found">{clock(f.detected_at)}</td>
                <td data-label="More"><button type="button" className="btn small-btn" aria-expanded={open === n} onClick={() => setOpen(open === n ? -1 : n)}>{open === n ? "Hide" : "Evidence"}</button></td>
              </tr>
              {open === n && <tr><td colSpan={5}><div className="stack">
                {f.logged_fingerprint ? <dl className="pairs small"><dt>Logged fingerprint</dt><dd><code>{f.logged_fingerprint}</code></dd><dt>Office copy now</dt><dd><code>{f.observed_fingerprint}</code></dd></dl> : <p>There is no pair of fingerprints for this kind of finding.</p>}
                <ReportLink world={view.id} finding={f}/>
                {f.leaf !== null && <div><a className="btn small-btn" href={`/api/w/${view.id}/evidence/${f.leaf}`}>Download evidence for entry {f.leaf}</a></div>}
              </div></td></tr>}
            </Fragment>
          ))}</tbody></table></div>
        <p className="small soft">Each evidence file holds the original entry, its inclusion proof and the signed checkpoint, and can be checked without this server. Late entries stay in the log for good and need a person to look into them.</p>
      </section> : <p>Nothing to report. <Link href="/#steps">Change a record on the demo</Link> and come back.</p>}

      <section className="section" aria-labelledby="monitor">
        <div className="section-head"><h2 id="monitor">Public monitoring</h2><p className="soft">Needs no private data, so anyone can run it</p></div>
        <p className="small soft">These are simulated witness roles. All three share infrastructure with the hosted log.</p>
        <ul className="witnesses">
          {view.witnesses.map(w => <li key={w.id}><b>{w.name}</b><span className={`state ${w.up ? "ok" : "wait"}`}>{w.up ? "Available" : "Switched off"}</span>
            <span>{w.signed ? `Last trusted signature · ${clock(w.signed)}` : "Did not sign last checkpoint"}</span></li>)}
        </ul>
        {view.pending && <p className="note review">Pending checkpoint · {view.pending.signed} of {view.quorum} required signatures.</p>}
        <div className="stack" style={{marginTop:16}}>
          <p><span className={`state ${view.monitor.fresh ? "ok" : "bad"}`}>{view.monitor.fresh ? `The log is publishing. Last checkpoint ${clock(view.monitor.last)}` : "No new checkpoint for more than 26 hours"}</span></p>
          <p><span className={`state ${view.monitor.consistent ? "ok" : "bad"}`}>{view.monitor.consistent ? "Recent checkpoints all extend each other" : "Recent checkpoints contradict each other"}</span></p>
        </div>
      </section>
      <section className="section" aria-labelledby="refused">
        <div className="section-head"><h2 id="refused">Refused attempts</h2><p className="soft">{refused.length || "None"} so far</p></div>
        {refused.length ? <ul className="witnesses">{refused.map((x, n) => <li key={n}><span>{x.s}.</span><span className="small soft">{clock(x.t)}</span></li>)}</ul> : <p className="soft">No attempt has been refused.</p>}
      </section>
      <section className="section" aria-labelledby="patterns">
        <div className="section-head"><h2 id="patterns">Correction patterns</h2><p className="soft">{radarFailed ? "Unavailable" : radar === null ? "Loading" : flagged.length ? `${flagged.length} officer${flagged.length > 1 ? "s" : ""} to review` : "Nothing unusual"}</p></div>
        <p className="note review">A flag asks a person to look. It does not establish wrongdoing. Two real keys can still sign a bad change, and no signature can stop that.</p>
        <details><summary>Inspect officer activity and thresholds</summary>
        {radarFailed ? <p role="alert">Could not load patterns. Refresh to retry.</p> : <div className="scroll"><table className="cards">
          <thead><tr><th>Officer</th><th>Office</th><th>Entries</th><th>Corrections</th><th>Late</th><th>Why flagged</th></tr></thead>
          <tbody>{(radar ?? []).map((r) => (
            <tr key={r.officer}><td data-label="Officer"><b>{r.name}</b><br /><span className="small soft">{r.role}{!r.active && ", key revoked"}</span></td><td data-label="Office">{r.office}</td><td data-label="Entries" className="num">{r.entries}</td><td data-label="Corrections" className="num">{r.corrections}</td><td data-label="Late" className="num">{r.late}</td>
              <td data-label="Why">{r.flags.length ? r.flags.map((f) => <p key={f.rule}><span className="state review">Review</span> {RULE[f.rule](f)}</p>) : <span className="soft">Nothing unusual</span>}</td></tr>
          ))}</tbody></table></div>}</details>
      </section>
      <section className="section" aria-labelledby="keys">
        <div className="section-head"><h2 id="keys">Officer keys</h2><p className="soft">Changes are logged and signed by two administrators</p></div>
        <p className="lede">After a revocation the key cannot sign anything new. Records it signed earlier still verify.</p>
        {keysFailed && <p role="alert">Key status unavailable. Refresh to retry.</p>}
        <div className="scroll" style={{ marginTop: 12 }}><table className="cards"><thead><tr><th>Officer</th><th>Office</th><th>Key</th><th><span className="sr">Action</span></th></tr></thead>
          <tbody>{officers.map((o) => (
            <tr key={o.slug}><td data-label="Officer"><b>{o.name}</b>, {o.role}</td><td data-label="Office">{o.office}</td><td data-label="Key"><span className={`state ${o.active ? "ok" : "review"}`}>{o.active ? "Active" : "Revoked"}</span></td>
              <td data-label="Action"><button type="button" className={`btn small-btn ${o.active ? "warn" : ""}`} disabled={busy || keysFailed} onClick={() => { if (o.active) { setAsked(o); setRevoke(o); } else act("key/add", { officer: o.slug }); }}>{o.active ? "Revoke key" : "Add key again"}</button></td></tr>
          ))}</tbody></table></div>
      </section>
      <Confirm open={!!revoke} title={`Revoke the key of ${asked?.name ?? ""}?`} yes="Revoke key" onClose={() => setRevoke(null)} onYes={() => act("key/revoke", { officer: asked!.slug })}>
        <p>{asked?.name} ({asked?.role}, {asked?.office}) will not be able to sign anything new. The revocation is written to the log. Earlier records still verify.</p>
      </Confirm>
    </>
  );
}
