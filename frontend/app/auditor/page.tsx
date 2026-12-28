"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, brief, clock, NAMES, useWorld, type Finding } from "@/lib/api";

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
  if (f.kind === "changed") return f.changed?.length ? f.changed.map((c) => `${NAMES[c.field] ?? c.field}: logged ${c.logged || "blank"}, now ${c.now || "blank"}`).join(". ") : "The stored salt or values no longer give the logged fingerprint";
  if (f.kind === "missing") return "The log has this entry, the database does not";
  if (f.kind === "late") return `Dated ${f.claimed_date}, but logged after ${clock(f.logged_after)}`;
  if (f.kind === "duplicate") return `Survey ${f.survey} was registered twice`;
  return `A row dated ${f.claimed_date} has no log entry`;
}

export default function Auditor() {
  const { view, error, busy, act } = useWorld(3000);
  const [radar, setRadar] = useState<Radar[]>([]);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const id = view?.id, size = view?.size;
  useEffect(() => {
    if (!id) return;
    api<Radar[]>(`/w/${id}/radar`).then(setRadar, () => {});
    api<Officer[]>(`/w/${id}/officers`).then(setOfficers, () => {});
  }, [id, size, view?.checkpoint.time]);
  if (!view) return <p>{error || "Reading the log…"}</p>;
  const flagged = radar.filter((r) => r.flags.length);
  return (
    <>
      <h1>{view.findings.length ? `The auditor found ${view.findings.length} problem${view.findings.length > 1 ? "s" : ""}` : "Every row matches the log"}</h1>
      <p className="lede">The auditor reads the department&apos;s database and compares all {view.entries.filter((e) => e[1] !== 5).length} records with the witnessed log. It keeps its own copy of each record from the first time it matched.</p>
      {error && <p className="note bad section" role="alert">{error}</p>}
      <div className="section stack">
        {view.findings.length > 0 ? <>
          <div className="scroll sheet"><table>
            <thead><tr><th>Entry</th><th>Finding</th><th>What was found</th><th>Fingerprints</th><th>Found</th><th>Evidence</th></tr></thead>
            <tbody>{view.findings.map((f, n) => (
              <tr key={n}><td>{f.leaf ?? "None"}</td><td><span className={`tag ${f.kind === "late" || f.kind === "duplicate" ? "look" : "bad"}`}>{KIND[f.kind]}</span></td><td>{detail(f)}</td>
                <td>{f.logged_fingerprint && <><code>{brief(f.logged_fingerprint)}</code> logged<br /><code className="bad">{brief(f.observed_fingerprint!)}</code> now</>}</td>
                <td>{clock(f.detected_at)}</td><td>{f.leaf !== null && <a href={`/api/w/${view.id}/evidence/${f.leaf}`}>Download</a>}</td></tr>
            ))}</tbody></table></div>
          <p className="small soft">Each evidence file holds the original entry, its inclusion proof and the signed checkpoint. Anyone can check it without this server. Late entries stay in the log for good and need a person to look into them.</p>
          <button className="btn" disabled={busy} onClick={() => act("restore")}>Restore changed and deleted rows</button>
        </> : <p>Nothing to report. <Link href="/">Change a record on the live demo</Link> and come back.</p>}
      </div>
      <div className="cols">
        <section className="sheet pad stack">
          <h2>Public monitor</h2>
          <p>Needs no private data, so a citizen or newspaper can run it.</p>
          <p className={`note ${view.monitor.fresh ? "good" : "bad"}`}>{view.monitor.fresh ? `The log is publishing. Last checkpoint: ${clock(view.monitor.last)}.` : "The log has gone silent. No new checkpoint for more than 26 hours."}</p>
          <p className={`note ${view.monitor.consistent ? "good" : "bad"}`}>{view.monitor.consistent ? "Recent checkpoints all extend each other. No history was rewritten." : "Recent checkpoints contradict each other."}</p>
        </section>
        <section className="sheet pad stack">
          <h2>Refused attempts</h2>
          {[...view.refusals.map((r) => ({ t: r.time, s: `${r.reason}. Refused by the ${WITNESS[r.witness.split(".")[0]] ?? "witness"}` })), ...view.attempts.map((a) => ({ t: a.time, s: a.text }))]
            .sort((a, b) => b.t - a.t).slice(0, 6).map((x, n) => <p key={n} className="note">{x.s}. <span className="soft small">{clock(x.t)}</span></p>)}
          {!view.refusals.length && !view.attempts.length && <p>None yet.</p>}
        </section>
      </div>
      <div className="section stack">
        <h2>Radar: {flagged.length ? `${flagged.length} officer${flagged.length > 1 ? "s" : ""} to look at` : "no unusual correction patterns"}</h2>
        <p className="lede">Two real keys can still push through a bad change, and no signature can stop that. Radar uses public metadata to show which officers stand out. A flag asks a person to look. It is not proof of wrongdoing.</p>
        <div className="scroll sheet"><table>
          <thead><tr><th>Officer</th><th>Office</th><th>Entries</th><th>Corrections</th><th>Late</th><th>Why flagged</th></tr></thead>
          <tbody>{radar.map((r) => (
            <tr key={r.officer}><td><b>{r.name}</b><br /><span className="small soft">{r.role}{!r.active && ", key revoked"}</span></td><td>{r.office}</td><td>{r.entries}</td><td>{r.corrections}</td><td>{r.late}</td>
              <td>{r.flags.length ? r.flags.map((f) => <p key={f.rule}><span className="tag look">Review</span> {RULE[f.rule](f)}</p>) : <span className="soft">Nothing unusual</span>}</td></tr>
          ))}</tbody></table></div>
      </div>
      <div className="section stack">
        <h2>Officer keys</h2>
        <p className="lede">Keys are added and revoked as entries in the same log, signed by two administrators. After a revocation the key cannot sign anything new, and records it signed earlier still verify.</p>
        <div className="scroll sheet"><table><thead><tr><th>Officer</th><th>Office</th><th>Key</th><th></th></tr></thead>
          <tbody>{officers.map((o) => (
            <tr key={o.slug}><td><b>{o.name}</b>, {o.role}</td><td>{o.office}</td><td><span className={`tag ${o.active ? "" : "look"}`}>{o.active ? "Active" : "Revoked"}</span></td>
              <td><button className="btn" disabled={busy} onClick={() => act(`key/${o.active ? "revoke" : "add"}`, { officer: o.slug })}>{o.active ? "Revoke key" : "Add key again"}</button></td></tr>
          ))}</tbody></table></div>
      </div>
    </>
  );
}
