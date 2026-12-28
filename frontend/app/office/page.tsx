"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, day, NAMES, TYPES, useWorld } from "@/lib/api";

type Row = { row: number; leaf: number | null; record: string; version: number; type: number; date: string; fields: Record<string, string> };
type Officer = { slug: string; name: string; role: string; office: string; active: boolean };
const FORMS: Record<string, { office: string; fields: Record<string, string>; groups: [string, string[]][] }> = {
  land: { office: "REV-SHIVPUR", fields: { district: "नमुना", taluka: "शिवपूर", village: "वडगाव", survey: "46/1", area: "0.80", owner: "रमेश जाधव", crop: "कांदा", remarks: "" },
    groups: [["Location", ["district", "taluka", "village", "survey"]], ["Record details", ["area", "owner", "crop", "remarks"]]] },
  rti_reply: { office: "RTI-SHIVPUR", fields: { reference: "RPL/2026/0901", application: "RTI/2026/0900", applicant: "मीना काळे", reply: "रस्ता दुरुस्तीचा खर्च सोबत जोडला आहे" },
    groups: [["Reference", ["reference", "application"]], ["Reply details", ["applicant", "reply"]]] },
  rti_application: { office: "RTI-SHIVPUR", fields: { reference: "RTI/2026/0900", applicant: "मीना काळे", subject: "रस्ता दुरुस्ती खर्च" },
    groups: [["Reference", ["reference"]], ["Application details", ["applicant", "subject"]]] },
  certificate: { office: "CSC-SHIVPUR", fields: { reference: "CRT/2026/0901", kind: "उत्पन्न दाखला", holder: "गणेश मोरे", details: "वार्षिक उत्पन्न नोंद" },
    groups: [["Reference", ["reference", "kind"]], ["Certificate details", ["holder", "details"]]] },
};
const TYPE_OF = ["", "land", "rti_application", "rti_reply", "certificate"];
const WIDE = ["remarks", "reply", "subject", "details"];

export default function Office() {
  const { view, error, busy, act } = useWorld();
  const [type, setType] = useState("land");
  const [fields, setFields] = useState(FORMS.land.fields);
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [pair, setPair] = useState<string[]>(["rev1", "rev2"]);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState("");
  const [tab, setTab] = useState<"new" | "list">("new");
  const [done, setDone] = useState<{ leaf: number; trusted: boolean; receipt: { signature: string } } | null>(null);
  const id = view?.id;
  const refresh = useCallback(() => { if (id) api<Row[]>(`/w/${id}/records?limit=40`).then(setRows, () => setRows([])); }, [id]);
  useEffect(refresh, [refresh, view?.size, view?.findings.length]);
  useEffect(() => { if (id) api<Officer[]>(`/w/${id}/officers`).then(setOfficers, () => {}); }, [id]);
  const form = FORMS[type];
  const staff = officers.filter((o) => o.office === form.office);
  const pick = (t: string) => { setType(t); setFields(FORMS[t].fields); setDone(null); setPair(officers.filter((o) => o.office === FORMS[t].office && o.active).slice(0, 2).map((o) => o.slug)); };
  const heads = new Set(view?.entries.filter((e) => e[4]).map((e) => e[0]));
  const bad = new Set(view?.entries.filter((e) => e[5]).map((e) => e[0]));
  const why = !view ? "Waiting for the sample log to load." : pair.length < 2 ? "This office needs two active officers." : pair[0] === pair[1] ? "Choose two different officers." : "";
  const shown = (rows ?? []).filter((r) => (!only || TYPE_OF[r.type] === only) && (!query || Object.values(r.fields).join(" ").toLowerCase().includes(query.toLowerCase()) || String(r.leaf) === query));

  return (
    <>
      <div className="pagehead">
        <h1>Office desk</h1>
        <p className="lede">Issue a record with two officers. Three sample offices share one public log, and all data here is invented.</p>
      </div>
      <div className="tabs" role="group" aria-label="Show">
        <button type="button" className="btn" aria-pressed={tab === "new"} onClick={() => setTab("new")}>New record</button>
        <button type="button" className="btn" aria-pressed={tab === "list"} onClick={() => setTab("list")}>Recent records</button>
      </div>
      <div className="office">
        <form className={`stack-l ${tab === "new" ? "" : "off"}`} onSubmit={async (e) => { e.preventDefault(); setDone(null); setDone(await act("issue", { type, fields, officers: pair })); }}>
          <label className="field">Record type<select value={type} onChange={(e) => pick(e.target.value)}>{Object.keys(FORMS).map((k) => <option key={k} value={k}>{TYPES[k]}</option>)}</select></label>
          {form.groups.map(([title, keys]) => (
            <fieldset key={title}><legend>{title}</legend><div className="fields">
              {keys.map((f) => <label key={f} className={`field ${WIDE.includes(f) ? "wide" : ""}`}>{NAMES[f]}<input maxLength={150} value={fields[f] ?? ""} onChange={(e) => setFields({ ...fields, [f]: e.target.value })} /></label>)}
            </div></fieldset>
          ))}
          <fieldset><legend>Two signatories</legend><div className="fields">
            {[0, 1].map((n) => <label key={n} className="field">{n ? "Second officer" : "First officer"}<select value={pair[n] ?? ""} onChange={(e) => setPair(n ? [pair[0], e.target.value] : [e.target.value, pair[1]])}>
              {staff.map((o) => <option key={o.slug} value={o.slug}>{o.name}, {o.role}{o.active ? "" : " (key revoked)"}</option>)}</select></label>)}
          </div></fieldset>
          <div className="split">
            <div><h3>Stays in the office</h3><ul>{Object.keys(form.fields).map((f) => <li key={f}>{NAMES[f]}</li>)}</ul></div>
            <div><h3>Appears in the public log</h3><ul><li>Salted fingerprint of the record</li><li>Record type and office</li><li>Issue date and version</li><li>Random record ID and officer key IDs</li></ul></div>
          </div>
          {error && <p className="note bad" role="alert">{error}. Your entries are kept.</p>}
          {done && <p className={`note ${done.trusted ? "" : "review"}`} role="status"><span className={`state ${done.trusted ? "ok" : "wait"}`}>Logged as entry {done.leaf}</span><br />{done.trusted ? <>The witnesses signed. <Link href={`/print/?w=${id}&leaf=${done.leaf}`} target="_blank">Print paper copy of entry {done.leaf}</Link></> : "It waits for a second witness before phones will trust it."}<br /><span className="small soft">Receipt <code>{done.receipt.signature.slice(0, 24)}…</code></span></p>}
          <div className="stack"><button className="btn primary" disabled={busy || !!why}>{busy ? "Signing…" : "Sign and issue"}</button>{why && <p className="small soft">{why}</p>}</div>
        </form>
        <section className={`stack ${tab === "list" ? "" : "off"}`} aria-labelledby="recent">
          <h2 id="recent">Recent records</h2>
          <div className="fields">
            <label className="field">Search<input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, survey or entry number" /></label>
            <label className="field">Record type<select value={only} onChange={(e) => setOnly(e.target.value)}><option value="">All types</option>{Object.keys(FORMS).map((k) => <option key={k} value={k}>{TYPES[k]}</option>)}</select></label>
          </div>
          {rows === null ? <><p className="soft" role="status">Loading records…</p><div className="busybar" /></>
            : !shown.length ? <p className="note">No recent record matches. Clear the search or issue a new one.</p>
              : <div className="scroll"><table className="cards">
                <thead><tr><th>Entry</th><th>Record</th><th>Details</th><th>Date</th><th><span className="sr">Paper copy</span></th></tr></thead>
                <tbody>{shown.slice(0, 14).map((r) => {
                  const wrong = r.leaf === null || bad.has(r.leaf);
                  const old = r.leaf !== null && !heads.has(r.leaf);
                  return (
                    <tr key={r.row} className={wrong ? "flag" : done?.leaf === r.leaf ? "hit appear" : ""}>
                      <td data-label="Entry" className="num">{r.leaf ?? "None"}</td>
                      <td data-label="Record">{TYPES[TYPE_OF[r.type]]}{r.version > 1 && ` v${r.version}`}{old && <><br /><span className="small soft">Superseded</span></>}{wrong && <><br /><span className="state bad">Does not match</span></>}</td>
                      <td data-label="Details">{r.type === 1 ? <>{r.fields.village} {r.fields.survey}, <b>{r.fields.area} ha</b><br />{r.fields.owner}</> : <>{r.fields.reference}<br />{r.fields.applicant ?? r.fields.holder}</>}</td>
                      <td data-label="Date">{day(r.date)}</td>
                      <td data-label="Copy">{r.leaf !== null && <Link className="btn small-btn" href={`/print/?w=${id}&leaf=${r.leaf}`} target="_blank" aria-label={`Print paper copy of entry ${r.leaf}`}>Print copy</Link>}</td>
                    </tr>
                  );
                })}</tbody></table></div>}
        </section>
      </div>
    </>
  );
}
