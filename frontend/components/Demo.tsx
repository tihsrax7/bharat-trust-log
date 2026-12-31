"use client";

import { PhoneCode } from "@/components/PhoneCode";
import { useEffect, useRef, useState } from "react";
import { Confirm } from "@/components/Confirm";
import { Journey } from "@/components/Journey";
import { LogIndex, Roots } from "@/components/LogIndex";
import { Overview, Guide } from "@/components/Overview";
import { api, clock, useWorld, type View } from "@/lib/api";
import { readIncident, saveIncident, stageOf, type Incident } from "@/lib/story";

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const go = (id: string) => requestAnimationFrame(() => {
  const target = document.getElementById(id);
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
});

export function Demo({ judge = false }: { judge?: boolean }) {
  const { view, error, busy, act, restart } = useWorld(2000);
  const [chosen, setChosen] = useState<number | null>(null);
  const [proof, setProof] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [again, setAgain] = useState(false);
  const [restored, setRestored] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [incident, setIncident] = useState<Incident | null>(null);
  const [original, setOriginal] = useState<{ id: string; payload: string } | null>(null);
  const [resetting, setResetting] = useState(false);
  const anchored = useRef(false);

  const story = view?.story?.history ?? [];
  const newest = story.at(-1);

  // A direct visit to /#steps arrives before the content exists, so go there once it does.
  useEffect(() => {
    if (!view || anchored.current) return;
    anchored.current = true;
    if (["#steps", "#trust"].includes(location.hash)) {
      const target = document.getElementById(location.hash.slice(1));
      target?.scrollIntoView();
      if (document.activeElement === document.body) target?.focus({ preventScroll: true });
    }
  }, [view]);

  useEffect(() => {
    if (!view) return;
    const f = view.findings.find((x) => x.kind === "changed" && x.changed?.length);
    if (f && view.story) {
      const c = f.changed!.find((x) => x.field === "area") ?? f.changed![0];
      if (f.leaf === view.story.history.at(-1)?.i) saveIncident(view.id, { record: view.story.record, leaf: f.leaf, field: c.field, logged: c.logged, now: c.now, at: f.detected_at });
    }
    setIncident(readIncident(view.id));
  }, [view]);

  if (!view) return (
    <>{judge ? <h1>Judge mode</h1> : <Overview started={false}/>}<div className="section stack" id="steps">
      {error ? <><p className="note bad" role="alert">{error}.</p><button className="btn" onClick={() => location.reload()}>Try again</button></>
        : <><p className="soft" role="status">Preparing your own sample log…</p><div className="busybar" /></>}
    </div></>
  );

  const stage = stageOf(view, reviewing && !!newest, again);
  const reset = async () => { setResetting(true); setChosen(null); setProof(false); setReviewing(false); setAgain(false); setRestored(false); setIncident(null); setOriginal(null); await restart(); setResetting(false); window.scrollTo({ top: 0 }); };
  const issue = async () => {
    const receipt = await act<{ leaf: number; trusted: boolean }>("story");
    if (judge && receipt?.trusted) {
      // Keep the original QR in memory. After reload the server can issue a fresh proof for that same entry.
      api<{payload: string}>(`/w/${view.id}/copy/${receipt.leaf}`)
        .then(({payload}) => setOriginal({id: view.id, payload}), () => {});
    }
    go("steps");
  };

  return (
    <>
      {judge ? <header className="judge-head row between">
        <div><p className="eyebrow">Judge mode · About 90 seconds</p><h1>Follow a land record</h1></div>
        <button type="button" className="btn small-btn" disabled={busy || resetting} onClick={() => setConfirming(true)}>Reset walkthrough</button>
      </header> : <Overview started={!!newest}/>}
      <Journey key={view.id} judge={judge} original={original?.id === view.id ? original.payload : undefined} view={view} stage={stage} busy={busy || resetting} error={error} incident={incident} restored={restored}
        onIssue={issue}
        onEdit={async (value) => { setRestored(false); setAgain(false); setChosen(null); await act("attack/edit-area", { value }); go("steps"); }}
        onScenario={async (name, value) => { setRestored(false); setAgain(false); await act(`attack/${name}`, value === undefined ? true : { value }); go("steps"); }}
        onReview={(on) => { setReviewing(on); setRestored(false); go("steps"); }}
        onRestore={async () => { if (await act("restore")) { setReviewing(false); setAgain(true); setRestored(true); go("steps"); } }}
        onCorrect={async (value, restoreFirst) => {
          if (restoreFirst && !(await act("restore"))) return;
          if (await act("correct", { record: view.story!.record, changes: { area: value }, reason: "RE-SURVEY" })) { setReviewing(false); setAgain(false); setRestored(false); setChosen(null); go("steps"); }
        }}
        onProof={(leaf) => { setChosen(leaf); setProof(true); go("log"); }}
        onAgain={() => { setAgain(true); go("steps"); }}
        onReset={() => setConfirming(true)} />

      {judge && <p className="judge-foot soft small">This walkthrough uses the same synthetic log as your workspaces. <a href="/#steps">Open the full demo</a> · <a href="/#trust">Trust and limitations</a></p>}
      {(!judge || proof) && <section className="section" id="log" tabIndex={-1} aria-labelledby="log-title">
        <div className="section-head">
          <h2 id="log-title">Village survey · Public log</h2>
          {(stage === "change" || stage === "correct") && <button type="button" className="btn quiet" onClick={() => setConfirming(true)}>Reset demo</button>}
        </div>
        <LogIndex view={view} chosen={chosen} proof={proof} onChoose={(i) => { setChosen(i); if (i === null) setProof(false); }} onProof={setProof} />
        <Roots view={view} />
      </section>}

      {(!judge || view.pending) && <section className="section" id="witnesses" aria-labelledby="witness-title">
        <div className="section-head"><h2 id="witness-title">Checkpoint witnesses</h2><p className="soft">{view.quorum} signatures required</p></div>
        <p><b>{view.witnesses.filter((w) => w.signed).length} of 3</b> signed the last trusted checkpoint. <b>{view.witnesses.filter((w) => w.up).length} of 3</b> are available now.</p>
        {view.pending && <p className="note review" role="status">The newest entries have {view.pending.signed} signature{view.pending.signed === 1 ? "" : "s"}. They wait, and phones will not trust them, until {view.quorum} witnesses have signed.</p>}
        <ul className="witnesses" style={{ marginTop: 12 }}>
          {view.witnesses.map((w) => (
            <li key={w.id}>
              <b>{w.name}</b>
              <span className={`state ${!w.up ? "review" : view.pending ? (w.signed_pending ? "ok" : "wait") : w.signed ? "ok" : "wait"}`}>
                {!w.up ? "Switched off" : view.pending ? (w.signed_pending ? "Signed the new checkpoint" : "Waiting") : w.signed ? `Signed ${clock(w.signed)}` : "On, not on the last checkpoint"}
              </span>
            </li>
          ))}
        </ul>
        <details>
          <summary>Simulation controls: switch a witness off or on</summary>
          <div className="row">
            {view.witnesses.map((w, n) => <button key={w.id} type="button" className="btn small-btn" disabled={busy} onClick={() => act(`witness/${n}`)}>{w.up ? "Switch off" : "Switch on"}: {w.name}</button>)}
          </div>
        </details>
      </section>}

      {!judge && <p className="small soft">These witnesses share the hosted server with the log. <a href="#trust">Trust and limitations</a></p>}
      {!judge && <section className="section cols" id="phones" aria-label="Phone and owner message">
        <Phones world={view.id} />
        <Alerts view={view} />
      </section>}

      {!judge && <Guide />}
      <Confirm open={confirming} title="Reset the demo?" yes="Reset demo" onYes={reset} onClose={() => setConfirming(false)}>
        <p>This browser moves to a fresh sample log. The current survey 45/2, its versions and any edits will no longer be shown here.</p>
      </Confirm>
    </>
  );
}

function Phones({ world }: { world: string }) {
  const [on, setOn] = useState(false);
  return (
    <div className="stack">
      <h2>Use your own phone</h2>
      {on ? <div className="phones">
        <PhoneCode path={`/verify/?w=${world}`} title="Check a paper copy" about="For the citizen holding the paper." />
        <PhoneCode path={`/clerk/?w=${world}`} title="Play the corrupt clerk" about="Edit the office copy and watch this screen." />
      </div> : <><p className="soft">Hand the demo to a phone: one code to check a paper copy, one to try cheating the log.</p><button type="button" className="btn" onClick={() => setOn(true)}>Show the codes to scan</button></>}
    </div>
  );
}

function Alerts({ view }: { view: View }) {
  const a = view.alerts[0];
  const what: Record<string, string> = { new: "नवीन नोंद झाली", correction: "नोंदीत बदल झाला", attempt: "दुसरी नोंद करण्याचा प्रयत्न झाला", revoked: "नोंद रद्द झाली" };
  return (
    <div className="stack">
      <h2>Message to the owner</h2>
      {a ? <div className="sms stack">
        <p className="state info">Simulated SMS</p>
        <p lang="mr">गट क्र. {a.survey}: {what[a.kind]}. ही माहिती तुमची नसल्यास तलाठी कार्यालयात संपर्क करा.</p>
        <p className="small soft">{clock(a.time)}. A real message would never carry a link or ask for an OTP.</p>
      </div> : <p className="soft">When a record is logged for an owner, the simulated SMS appears here.</p>}
    </div>
  );
}
