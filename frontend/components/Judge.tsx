"use client";
import { useState } from "react";
import { api, loadTrust, type View } from "@/lib/api";
import { checkLatest, unb64, verifyRecord, type LatestAnswer } from "@/lib/btl";
import { PhoneCode } from "./PhoneCode";
import { Icon } from "./Icon";
import { squareMetres } from "@/lib/area";
import type { JourneyProps } from "./Journey";

export function JudgeChange({ view, busy, onScenario }: JourneyProps) {
  const record = view.story!.history.at(-1)!;
  const [scenario, select] = useState("edit-area");
  const [area, setArea] = useState(record.fields?.area === "1.75" ? "2.00" : "1.75");
  const [owner, setOwner] = useState("");
  const editingArea = scenario === "edit-area";
  const editingOwner = scenario === "edit-owner";
  const value = editingArea ? area : editingOwner ? owner.trim() : undefined;
  const problem = editingArea && !Number.isFinite(squareMetres(area)) ? "Use up to five whole digits and four decimal places."
    : editingArea && squareMetres(area) === squareMetres(record.fields?.area ?? "") ? "Choose a different area."
    : editingOwner && (!value || value === record.fields?.owner) ? "Enter a different invented name." : "";
  return <div className="judge-change">
    <form className="doc stack" onSubmit={e => {
      e.preventDefault();
      if (!busy && !problem) onScenario(scenario, value);
    }}>
      <h3>Change the office copy</h3>
      <p className="soft">Survey {record.fields?.survey} · {record.fields?.owner} · {record.fields?.area} ha</p>
      <label className="field">Choose a scenario
        <select value={scenario} onChange={e => select(e.target.value)}>
          <option value="edit-area">Change the area</option>
          <option value="edit-owner">Replace the owner</option>
          <option value="change-date">Backdate by 120 days</option>
          <option value="delete">Delete the office row</option>
        </select>
      </label>
      {editingArea && <label className="field">New area in hectares
        <input inputMode="decimal" maxLength={12} value={area} onChange={e => setArea(e.target.value)}/>
      </label>}
      {editingOwner && <label className="field">Invented owner name
        <input maxLength={60} value={owner} onChange={e => setOwner(e.target.value)}/>
      </label>}
      <p role="status" className="small soft">{problem || "This edit bypasses the officers. The signed log stays unchanged."}</p>
      <button className="btn primary" disabled={busy || !!problem}>{busy ? "Checking the edit…" : "Simulate office edit"}<Icon name="arrow"/></button>
    </form>
    <aside className="doc">
      <PhoneCode title="Or play the clerk on a phone" path={`/clerk/?w=${view.id}`}
        about="Scan this link with a phone camera. Make an edit there and watch this screen update. A localhost link works only on this device."/>
    </aside>
  </div>;
}

export function OriginalCheck({ view, original }: { view: View; original?: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [verified, setVerified] = useState<{ payload: string; version: number } | null>(null);
  const first = view.story!.history[0];
  const check = async () => {
    setBusy(true);
    setMessage("");
    try {
      const payload = original ?? (await api<{ payload: string }>(`/w/${view.id}/copy/${first.i}`)).payload;
      const { trust } = await loadTrust();
      const result = verifyRecord(unb64(payload), trust);
      const qr = result.payload;
      if (result.status !== "ok" || !qr?.checkpoint || qr.index !== first.i || qr.leaf.recordId !== first.record ||
          qr.checkpoint.origin !== trust.origin_prefix + view.id) throw new Error("Could not verify the original QR.");
      const answer = await api<LatestAnswer>(`/w/${view.id}/latest/${first.record}`);
      const latest = checkLatest(answer, first.record, first.i, trust);
      if (latest.checkpoint.origin !== qr.checkpoint.origin || latest.checkpoint.size < qr.checkpoint.size ||
          latest.status !== "superseded" || !latest.version || latest.version <= qr.leaf.version) {
        throw new Error("No newer signed version confirmed. Check witness availability and try again.");
      }
      setVerified({ payload, version: latest.version });
    } catch (e) { setMessage((e as Error).message); }
    finally { setBusy(false); }
  };
  return <div className="stack">
    {verified ? <div className="verdict old" role="status">
      <strong>Genuine but outdated</strong>
      <p>Version 1 still passes its QR checks. The signed latest-version proof points to version {verified.version}. Ask for the newer copy.</p>
      <a className="btn small-btn" href={`/verify/#c=${encodeURIComponent(verified.payload)}`}>See the citizen’s result</a>
    </div> : <>
      <h3>Is the original still current?</h3>
      <p>{original ? "Check the QR saved at issuance" : "Check a QR for the original log entry"} against the latest witnessed version.</p>
      <button className="btn primary" disabled={busy} onClick={check}><Icon name="scan"/>{busy ? "Checking…" : "Verify original copy"}</button>
      {message && <p className="note review" role="alert">{message}</p>}
    </>}
  </div>;
}
