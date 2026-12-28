"use client";
import { useState } from "react";
import { NAMES, useWorld } from "@/lib/api";

export default function Clerk() {
  const { view, error, busy, act } = useWorld(2500);
  const [area, setArea] = useState("3.50");
  const [owner, setOwner] = useState("विक्रम देशमुख");
  if (!view) return <p>{error || "Opening the office database…"}</p>;
  const v = view.story?.history.at(-1);
  const hits = view.findings.filter((f) => f.leaf === v?.i);
  return (
    <div className="phone stack">
      <h1>You are the corrupt clerk</h1>
      <p>You have full access to the office database. Change survey 45/2 so that nobody notices. Watch the big screen.</p>
      {!v ? <p className="note">Issue the 7/12 for survey 45/2 on the big screen first.</p> : <>
        <div className="sheet pad"><h2>Row in the database</h2>
          {v.database ? <dl className="facts">{["survey", "area", "owner"].map((k) => <div key={k} style={{ display: "contents" }}><dt>{NAMES[k]}</dt><dd>{v.database![k]}</dd></div>)}</dl> : <p>The row is gone.</p>}</div>
        {hits.length > 0 && <div className="verdict bad" role="status"><strong>Caught</strong>{hits[0].kind === "missing" ? "The log still has the entry you deleted." : hits[0].changed?.map((c) => `${NAMES[c.field]} was logged as ${c.logged}.`).join(" ")}</div>}
        {error && <p className="note bad" role="alert">{error}.</p>}
        <form className="row" onSubmit={(e) => { e.preventDefault(); act("attack/edit-area", { value: area }); }}>
          <input className="inline" style={{ flex: 1, minWidth: 0 }} aria-label="New area" inputMode="decimal" value={area} onChange={(e) => setArea(e.target.value)} /><button className="btn danger" disabled={busy}>Change the area</button></form>
        <form className="row" onSubmit={(e) => { e.preventDefault(); act("attack/edit-owner", { value: owner }); }}>
          <input className="inline" style={{ flex: 1, minWidth: 0 }} aria-label="New owner" maxLength={60} value={owner} onChange={(e) => setOwner(e.target.value)} /><button className="btn danger" disabled={busy}>Change the owner</button></form>
        <div className="attacks">
          {[["change-date", "Backdate it"], ["delete", "Delete the row"], ["one-key", "Use one stolen key"], ["rewrite-history", "Rewrite the public log"]].map(([k, t]) => <button key={k} className="btn danger" disabled={busy} onClick={() => act(`attack/${k}`)}>{t}</button>)}
        </div>
        {view.refusals.length > 0 && <p className="note bad">The witnesses refused: {view.refusals[0].reason.toLowerCase()}.</p>}
        <button className="btn" disabled={busy} onClick={() => act("restore")}>Put everything back</button>
      </>}
    </div>
  );
}
