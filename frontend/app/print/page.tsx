"use client";
import { Icon } from "@/components/Icon";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, day } from "@/lib/api";
import { hectares, squareMetres } from "@/lib/area";
import { FIELD_NAMES } from "@/lib/words";

type Copy = { leaf: { type: string; office: string; date: string; version: number; i: number }; fields: Record<string, string>; code: string; size: number; bytes: number; svg: string; payload: string };
const TITLE: Record<string, [string, string]> = {
  land: ["जमिनीचा उतारा ७/१२", "7/12 land extract"], rti_application: ["माहिती अधिकार अर्ज", "RTI application"], rti_reply: ["माहिती अधिकार उत्तर", "RTI reply"], certificate: ["दाखला", "Certificate"],
};

export default function Print() {
  const [copy, setCopy] = useState<Copy | null>(null);
  const [error, setError] = useState("");
  const [forged, setForged] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    api<Copy>(`/w/${q.get("w")}/copy/${q.get("leaf")}`).then(setCopy, (e) => setError(e.message));
  }, []);
  if (!copy) return error ? <div className="stack"><p className="note bad" role="alert">{error}.</p><button type="button" className="btn" onClick={() => location.reload()}>Try again</button></div> : <><p role="status">Preparing the copy…</p><div className="busybar" /></>;
  const [mr, en] = TITLE[copy.leaf.type];
  const area = copy.fields.area;
  return (
    <>
      <div className="row noprint print-actions">
        <button type="button" className="btn primary" onClick={() => window.print()}><Icon name="print"/>Print</button>
        <Link className="btn" href={`/verify/#c=${encodeURIComponent(copy.payload)}`}>Check this code without a camera</Link>
        {area && <button type="button" className="btn warn" onClick={() => setForged(!forged)}>{forged ? "Undo the forgery" : "Forge the paper: change the area"}</button>}
      </div>
      {forged && <p role="status" className="note review noprint print-actions">Only the printed area changed. Verify the QR and compare the two areas.</p>}
      <article className="paper">
        <div className="row paper-brand"><Icon name="doc"/>Bharat Trust Log · {copy.leaf.office}</div>
        <div className="row between" style={{ alignItems: "start" }}>
          <div><h1 lang="mr">{mr}</h1><p>{en}, synthetic sample for a student prototype</p></div>
          <span className="sample">SAMPLE</span>
        </div>
        <table><tbody>
          {Object.entries(copy.fields).filter(([, v]) => v).map(([k, v]) => (
            <tr key={k}><th lang="mr">{FIELD_NAMES.mr[k]}<br /><span className="small" lang="en">{FIELD_NAMES.en[k]}</span></th>
              <td style={{ fontWeight: 650, fontSize: k === "area" || k === "survey" ? "1.5rem" : undefined }}>{k === "area" && forged ? hectares(squareMetres(v) + 5000) : v}</td></tr>
          ))}
        </tbody></table>
        <div className="row proof" style={{ gap: "1.4rem", alignItems: "center", flexWrap: "nowrap" }}>
          <div className="qr" role="img" aria-label="Offline record verification QR" dangerouslySetInnerHTML={{ __html: copy.svg }} />
          <div className="stack" style={{ minWidth: 0 }}>
            <p><b style={{ fontSize: "1.25rem" }}>{copy.code}</b></p>
            <p>Version {copy.leaf.version}, issued {day(copy.leaf.date)}<br />Office {copy.leaf.office}<br />Log entry {copy.leaf.i} of {copy.size}</p>
            <p className="small">Scan only inside the Bharat Trust Log app. The code holds the proof itself ({copy.bytes} bytes), not a link.</p>
          </div>
        </div>
        <p className="small" style={{ marginTop: "1rem" }}>Not a government document. All names, places and numbers are invented.</p>
      </article>
    </>
  );
}
