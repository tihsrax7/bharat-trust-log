"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, day, NAMES, TYPES, useWorld } from "@/lib/api";

type Row = { row: number; leaf: number | null; record: string; version: number; type: number; date: string; fields: Record<string, string> };
type Officer = { slug: string; name: string; role: string; office: string; active: boolean };
const FORMS: Record<string, { office: string; fields: Record<string, string> }> = {
  land: { office: "REV-SHIVPUR", fields: { district: "नमुना", taluka: "शिवपूर", village: "वडगाव", survey: "46/1", area: "0.80", owner: "रमेश जाधव", crop: "कांदा", remarks: "" } },
  rti_reply: { office: "RTI-SHIVPUR", fields: { reference: "RPL/2026/0901", application: "RTI/2026/0900", applicant: "मीना काळे", reply: "रस्ता दुरुस्तीचा खर्च सोबत जोडला आहे" } },
  rti_application: { office: "RTI-SHIVPUR", fields: { reference: "RTI/2026/0900", applicant: "मीना काळे", subject: "रस्ता दुरुस्ती खर्च" } },
  certificate: { office: "CSC-SHIVPUR", fields: { reference: "CRT/2026/0901", kind: "उत्पन्न दाखला", holder: "गणेश मोरे", details: "वार्षिक उत्पन्न नोंद" } },
};
const TYPE_OF = ["", "land", "rti_application", "rti_reply", "certificate"];

export default function Office() {
  const { view, error, busy, act } = useWorld();
  const [type, setType] = useState("land");
  const [fields, setFields] = useState(FORMS.land.fields);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [pair, setPair] = useState<string[]>(["rev1", "rev2"]);
  const [rows, setRows] = useState<Row[]>([]);
  const [done, setDone] = useState<{ leaf: number; trusted: boolean; receipt: { signature: string } } | null>(null);
  const id = view?.id;
  const refresh = useCallback(() => { if (id) api<Row[]>(`/w/${id}/records?limit=40`).then(setRows, () => {}); }, [id]);
  useEffect(refresh, [refresh, view?.size, view?.findings.length]);
  useEffect(() => { if (id) api<Officer[]>(`/w/${id}/officers`).then(setOfficers, () => {}); }, [id]);
  const staff = officers.filter((o) => o.office === FORMS[type].office);
  const pick = (t: string) => { setType(t); setFields(FORMS[t].fields); setDone(null); setPair(officers.filter((o) => o.office === FORMS[t].office).slice(0, 2).map((o) => o.slug)); };
  const heads = new Set(view?.entries.filter((e) => e[4]).map((e) => e[0]));
  const bad = new Map(view?.entries.filter((e) => e[5]).map((e) => [e[0], e[5]]));
  return (
    <>
      <h1>Issue a record from a department</h1>
      <p className="lede">Three mock offices share one public log. The full record stays in the office. Only a salted fingerprint, the record type, the office and the date become public.</p>
      <div className="cols">
        <form className="sheet pad stack" onSubmit={async (e) => { e.preventDefault(); setDone(null); setDone(await act("issue", { type, fields, officers: pair })); }}>
          <label className="field">Record type<select value={type} onChange={(e) => pick(e.target.value)}>{Object.keys(FORMS).map((k) => <option key={k} value={k}>{TYPES[k]}</option>)}</select></label>
          {Object.keys(FORMS[type].fields).map((f) => <label key={f} className="field">{NAMES[f]}<input maxLength={150} value={fields[f] ?? ""} onChange={(e) => setFields({ ...fields, [f]: e.target.value })} /></label>)}
          {[0, 1].map((n) => <label key={n} className="field">{n ? "Second officer" : "First officer"}<select value={pair[n] ?? ""} onChange={(e) => setPair(n ? [pair[0], e.target.value] : [e.target.value, pair[1]])}>
            {staff.map((o) => <option key={o.slug} value={o.slug}>{o.name}, {o.role}{o.active ? "" : " (key revoked)"}</option>)}</select></label>)}
          {error && <p className="note bad" role="alert">{error}.</p>}
          {done && <p className={`note ${done.trusted ? "good" : "bad"}`}>Logged as entry {done.leaf}. {done.trusted ? <>The witnesses signed. <Link href={`/print/?w=${id}&leaf=${done.leaf}`} target="_blank">Print the copy</Link></> : "Waiting for a second witness."}<br /><span className="small">Receipt <code>{done.receipt.signature.slice(0, 24)}…</code></span></p>}
          <button className="btn main" disabled={busy || !view}>Sign and issue</button>
        </form>
        <section className="stack" style={{ gridColumn: "span 1", minWidth: 0 }}>
          <h2>The office&apos;s own database</h2>
          <div className="scroll sheet"><table>
            <thead><tr><th>Entry</th><th>Record</th><th>Details</th><th>Date</th><th></th></tr></thead>
            <tbody>{rows.slice(0, 14).map((r) => {
              const wrong = r.leaf === null || bad.has(r.leaf);
              const old = r.leaf !== null && !heads.has(r.leaf);
              return (
                <tr key={r.row}><td>{r.leaf ?? "None"}</td><td>{TYPES[TYPE_OF[r.type]]}{r.version > 1 && ` v${r.version}`}{old && <><br /><span className="small soft">Superseded</span></>}{wrong && <><br /><span className="tag bad">Does not match</span></>}</td>
                  <td>{r.type === 1 ? <>{r.fields.village} {r.fields.survey}, <b>{r.fields.area} ha</b><br />{r.fields.owner}</> : <>{r.fields.reference}<br />{r.fields.applicant ?? r.fields.holder}</>}</td>
                  <td>{day(r.date)}</td><td>{r.leaf !== null && <Link href={`/print/?w=${id}&leaf=${r.leaf}`} target="_blank">Print</Link>}</td></tr>
              );
            })}</tbody></table></div>
        </section>
      </div>
    </>
  );
}
