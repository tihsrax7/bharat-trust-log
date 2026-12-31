"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";
import { api, loadTrust, NAMES, TYPES, type Finding, type View } from "@/lib/api";
import { difference } from "@/lib/area";
import { inspectEvidence, type Evidence } from "@/lib/evidence";

const documents = ["", "land", "rti_application", "rti_reply", "certificate"];
const describe = {
  changed: "Office record changed", missing: "Office record missing", unlogged: "Unlogged office row",
  duplicate: "Multiple histories for one plot", late: "Late entry for review",
};
const timestamp = (time: number) => new Date(time * 1000).toLocaleString("en-IN", {
  dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Kolkata",
}) + " IST";

async function loadReport() {
  const q = new URLSearchParams(location.search), world = q.get("w");
  const leaf = q.get("leaf"), row = q.get("row");
  if (!world || !/^[a-zA-Z0-9]{6,24}$/.test(world) || !/^\d+$/.test(leaf ?? row ?? ""))
    throw new Error("Open a report from a current finding.");
  const base = `/w/${world}`;
  const pack = leaf === null ? null : await api<Evidence>(`${base}/evidence/${leaf}`);
  const finding = pack ? pack.finding : (await api<View>(base)).findings.find(f => f.leaf === null && f.row === Number(row));
  if (!finding || finding.kind !== q.get("kind") || String(finding.detected_at) !== q.get("at"))
    throw new Error("The finding has changed or been resolved. Return to the auditor for the current status.");
  const reference = `BTL-${world}-${leaf ?? "R"+row}-${finding.detected_at}`;
  const checked = pack ? inspectEvidence(pack, (await loadTrust()).trust, world, Number(leaf)) : null;
  return { reference, checked, pack, finding };
}

function Observation({ finding, checked }: Pick<Awaited<ReturnType<typeof loadReport>>, "finding" | "checked">) {
  if (finding.kind === "unlogged") return <p>The auditor found office row {finding.row} without a corresponding log entry. Its reported issue date is {finding.claimed_date ?? "unavailable"}.</p>;
  if (finding.kind === "missing") return <div className="stack">
    <p>The auditor did not find the office row. There is no observed value to subtract from the original.</p>
    {checked?.fields && <p>Verified original · {Object.entries(checked.fields).filter(([,v]) => v).map(([name, value]) =>
      (NAMES[name] ?? name) + " " + value).join(" · ")}</p>}
  </div>;
  if (!finding.changed?.length) return <p>{finding.kind === "changed" ? "No field-level comparison is available." :
    finding.kind === "duplicate" ? `The auditor reported more than one history for survey ${finding.survey}.` :
    `Reported issue date · ${finding.claimed_date ?? "Unavailable"}${finding.logged_after ? " · Logged after " + timestamp(finding.logged_after) : ""}`}</p>;
  return <table><thead><tr><th>Field</th><th>Verified original</th><th>Observed by auditor</th><th>Difference</th></tr></thead>
    <tbody>{finding.changed.map(c => {
      const value = c.field === "issue_date" && checked?.verified ? checked.date : checked?.fields?.[c.field];
      const area = c.field === "area", unit = area ? " ha" : "";
      const diff = area && value ? difference(value, c.now) : null;
      return <tr key={c.field}>
        <th scope="row">{NAMES[c.field] ?? c.field}</th>
        <td>{value === undefined ? "Unavailable" : (value || "Blank") + unit}</td>
        <td>{(c.now || "Blank") + unit}</td>
        <td>{diff ? <><b>{diff.ha} ha</b><br/>{diff.equivalent}</> : value === undefined ? "Unavailable" : c.now === value ? "Same" : "Changed"}</td>
      </tr>;
    })}</tbody>
  </table>;
}

export default function Report() {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadReport>>>();
  const [error, setError] = useState("");
  useEffect(() => {
    loadReport().then(r => { setData(r); document.title = r.reference + " · Audit report"; }, e => setError(e.message));
  }, []);
  if (error) return <div className="stack"><h1>Report unavailable</h1><p role="alert">{error}</p><a href="/auditor/">Return to auditor</a></div>;
  if (!data) return <p role="status">Checking evidence against this browser’s public keys…</p>;
  const { reference, finding, pack, checked: v } = data;
  const verified = v?.verified;
  const unavailable = "Unavailable";
  const outcome = (ok?: boolean | null) => ok == null ? unavailable : ok ? "Passed" : "Failed";
  const saveJSON = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(pack, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = reference + ".json"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <div className="report-wrap stack-l">
    <div className="row noprint">
      <button className="btn primary" onClick={() => window.print()}><Icon name="print"/>Print or save PDF</button>
      {pack && <button className="btn" onClick={saveJSON}><Icon name="download"/>Download JSON evidence</button>}
    </div>
    <article className="report stack">
      <header className="row between"><b>Bharat Trust Log</b><code>{reference}</code></header>
      <h1>Audit report</h1>
      <p>{describe[finding.kind]} · First detected {timestamp(finding.detected_at)}{pack && <> · Inspected {timestamp(pack.made_at)}</>}</p>
      <dl className="pairs">
        <dt>Document</dt><dd>{verified ? TYPES[documents[v.type]] : finding.record_type ? TYPES[finding.record_type] + " (reported)" : unavailable}</dd>
        <dt>Survey number</dt><dd>{v?.fields?.survey ?? (finding.survey ? finding.survey+" (reported)" : unavailable)}</dd>
        <dt>Issuing office</dt><dd>{verified ? v.office : unavailable}</dd>
        <dt>Log entry</dt><dd>{pack ? `${pack.leaf_index} · Checkpoint size ${pack.tree_size}` : unavailable}</dd>
      </dl>
      <h2>Evidence checks</h2>
      <p className={`state ${verified && v.matches !== false ? "ok" : "review"}`}>
        {verified ? "Entry included in a witnessed checkpoint" : "No verified entry available"}
      </p>
      <dl className="pairs">
        <dt>Log signature</dt><dd>{outcome(v?.signature)}</dd>
        <dt>Witness signatures</dt><dd>{outcome(v?.quorum)}{v && ` · ${v.witnessCount} valid, ${v.needed} required`}{v?.witnessedAt && ` · Earliest signature ${timestamp(v.witnessedAt)}`}</dd>
        <dt>Merkle inclusion</dt><dd>{outcome(v?.inclusion)}{pack && ` · ${pack.inclusion_path.length} sibling hashes`}</dd>
        <dt>Original fields match</dt><dd>{outcome(v?.matches)}</dd>
        <dt>Checkpoint root</dt><dd><code>{v?.root ?? unavailable}</code></dd>
        <dt>Original fingerprint</dt><dd><code>{verified ? v.fingerprint : unavailable}</code></dd>
      </dl>
      <h2>Auditor’s observation</h2>
      <Observation finding={finding} checked={v}/>
      <p>Observed fingerprint · <code>{finding.observed_fingerprint ?? unavailable}</code></p>
      <p className="soft">The inspection time and office observations come from the auditor. The signatures cover the checkpoint. They cannot establish what the office database showed at inspection time.</p>
      <p className="note"><b>Recommended action</b><br/>{!verified || v.matches !== true ? "Request the original QR and an independent review before relying on this record." :
        finding.kind === "changed" || finding.kind === "missing" ? "Preserve the JSON evidence. Ask the issuing office to restore the original and log any authorized correction as a linked version." : "Preserve the evidence and ask an auditor to review the timing and record history."}</p>
      <footer>Student prototype · Synthetic data · No government certification or claim of legal admissibility.</footer>
    </article>
  </div>;
}
