"use client";
import { useState } from "react";
import { squareMetres } from "@/lib/area";
import { NAMES, useWorld } from "@/lib/api";

export default function Clerk() {
  const { view, error, busy, act } = useWorld(2500);
  const [area, setArea] = useState("3.50");
  const [owner, setOwner] = useState("विक्रम देशमुख");
  if (!view) return error ? <div className="stack">
    <h1>Clerk link unavailable</h1><p role="alert">{error}.</p><a href="/">Return to the demo</a>
  </div> : <p role="status">Opening the office database…</p>;
  const v = view.story?.history.at(-1);
  const hits = view.findings.filter((f) => f.leaf === v?.i);
  return (
    <div className="phone stack-l">
      <div className="pagehead"><p className="eyebrow">Phone simulation</p><h1>Play the clerk</h1></div>
      <p>Change the office copy of survey 45/2. Watch the auditor on the main screen compare your edit with the public log.</p>
      {!v ? <p className="note">Issue the 7/12 for survey 45/2 on the big screen first.</p>
        : v.i >= view.checkpoint.size ? <p className="note review" role="status">Wait for two witnesses to sign on the main screen before editing the office row.</p> : <>
        <div className="doc"><h2>Row in the database</h2>
          {v.database ? <dl className="facts">{["survey", "area", "owner"].map((k) => <div key={k} style={{ display: "contents" }}><dt>{NAMES[k]}</dt><dd>{v.database![k]}</dd></div>)}</dl> : <p>The row is gone.</p>}</div>
        {hits.length > 0 && <div className="verdict bad" role="status"><strong>Caught</strong>{hits[0].kind === "missing" ? "The log still has the entry you deleted." : hits[0].changed?.map((c) => `${NAMES[c.field]} was logged as ${c.logged}.`).join(" ")}</div>}
        {error && <p className="note bad" role="alert">{error}.</p>}
        <form className="row" style={{alignItems:"end"}} onSubmit={(e) => { e.preventDefault(); act("attack/edit-area", { value: area }); }}>
          <label className="field" style={{ flex: "1 1 150px" }}>New area (ha)<input className="input" inputMode="decimal" value={area} onChange={(e) => setArea(e.target.value)} /></label><button className="btn" disabled={busy || !Number.isFinite(squareMetres(area))}>Change the area</button></form>
        <form className="row" style={{alignItems:"end"}} onSubmit={(e) => { e.preventDefault(); act("attack/edit-owner", { value: owner }); }}>
          <label className="field" style={{ flex: "1 1 150px" }}>New owner<input className="input" aria-label="New owner" maxLength={60} value={owner} onChange={(e) => setOwner(e.target.value)} /></label><button className="btn" disabled={busy || !owner.trim()}>Change the owner</button></form>
        <div className="row">
          {[["change-date", "Backdate it"], ["delete", "Delete the row"], ["one-key", "Use one stolen key"], ["rewrite-history", "Rewrite the public log"]].map(([k, t]) => <button key={k} className="btn" disabled={busy} onClick={() => act(`attack/${k}`)}>{t}</button>)}
        </div>
        {view.refusals.length > 0 && <p className="note bad">The witnesses refused: {view.refusals[0].reason.toLowerCase()}.</p>}
        <button className="btn" disabled={busy} onClick={() => act("restore")}>Put everything back</button>
      </>}
    </div>
  );
}
