"use client";
import Link from "next/link";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { Confirm } from "@/components/Confirm";
import { Journey } from "@/components/Journey";
import { LogIndex, Roots } from "@/components/LogIndex";
import { SurveySheet } from "@/components/SurveySheet";
import { clock, useWorld, type View } from "@/lib/api";
import { leading, readIncident, saveIncident, stageOf, type Incident } from "@/lib/story";

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const go = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" }));

export default function Demo() {
  const { view, error, busy, act, restart } = useWorld(2000);
  const [chosen, setChosen] = useState<number | null>(null);
  const [proof, setProof] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [again, setAgain] = useState(false);
  const [restored, setRestored] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [incident, setIncident] = useState<Incident | null>(null);
  const [heroSeen, setHeroSeen] = useState(true);
  const hero = useRef<HTMLButtonElement>(null);
  const anchored = useRef(false);

  const story = view?.story?.history ?? [];
  const newest = story.at(-1);

  useEffect(() => {
    const el = hero.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => setHeroSeen(e.isIntersecting));
    o.observe(el);
    return () => o.disconnect();
  }, [!!view, !!newest]); // eslint-disable-line react-hooks/exhaustive-deps

  // A direct visit to /#steps arrives before the content exists, so go there once it does.
  useEffect(() => {
    if (!view || anchored.current) return;
    anchored.current = true;
    if (location.hash === "#steps") requestAnimationFrame(() => document.getElementById("steps")?.scrollIntoView());
  }, [view]);

  useEffect(() => {
    if (!view) return;
    const f = view.findings.find((x) => x.kind === "changed" && x.changed?.length);
    if (f && view.story) {
      const c = f.changed!.find((x) => x.field === "area") ?? f.changed![0];
      if (f.leaf === view.story.history.at(-1)?.i) saveIncident(view.id, { record: view.story.record, field: c.field, logged: c.logged, now: c.now, at: f.detected_at });
    }
    setIncident(readIncident(view.id));
  }, [view]);

  if (!view) return (
    <div className="stack" style={{ minHeight: "70vh" }}>
      <h1>A land record changed. Can you prove it?</h1>
      {error ? <><p className="note bad" role="alert">{error}.</p><button className="btn" onClick={() => location.reload()}>Try again</button></>
        : <><p className="soft" role="status">Preparing your own sample log…</p><div className="busybar" /></>}
    </div>
  );

  const stage = stageOf(view, reviewing && !!newest, again);
  const bad = view.findings.length > 0;
  const changed = bad ? leading(view.findings).changed?.find((x) => x.field === "area") : undefined;
  const reset = () => { setChosen(null); setProof(false); setReviewing(false); setAgain(false); setRestored(false); setIncident(null); restart(); window.scrollTo({ top: 0 }); };
  const issue = async () => { if (await act("story")) go("steps"); };

  return (
    <>
      <div className="opening">
        <div className="opening-copy">
          <p className="eyebrow">INTERACTIVE DEMO / SURVEY 45/2</p>
          <h1><span>A land record changed.</span> <span>Can you prove it?</span></h1>
          <p className="lede">Issue a sample 7/12 land extract, change its area in the office database and see how an independent auditor finds the original.</p>
          <div className="row">
            {!newest ? <button ref={hero} type="button" className="btn primary" disabled={busy} onClick={issue}>{busy ? "Issuing…" : "Issue sample 7/12"}</button>
              : <a className="btn" href="#steps">Continue the walkthrough</a>}
            <Link className="btn" href="/verify/">Check a paper copy</Link>
          </div>
        </div>
        <div className="opening-art">
          <SurveySheet state={bad ? "bad" : newest ? "logged" : "plain"} />
          <div className="leader-label" aria-live="polite">
            {bad ? <><small>SURVEY 45/2, OFFICE COPY</small><b>{changed ? `${changed.now} ha` : "Changed"}</b><span className="state bad">Does not match the log</span></>
              : <><small>SURVEY 45/2</small><b>{newest ? `${newest.fields?.area} ha` : "1.25 ha"}</b><span className="small soft">{newest ? "Sample • Logged" : "Sample • Not issued"}</span></>}
          </div>
        </div>
      </div>

      {error && <div className="alert-box row" role="alert"><p>{error}.</p><button type="button" className="btn small-btn" onClick={() => location.reload()}>Retry</button></div>}

      <Journey view={view} stage={stage} busy={busy} heroHasStart={heroSeen} incident={incident} restored={restored}
        onIssue={issue}
        onEdit={async (value) => { setRestored(false); setAgain(false); setChosen(null); if (await act("attack/edit-area", { value })) go("steps"); }}
        onScenario={async (name) => { setRestored(false); setAgain(false); if (await act(`attack/${name}`)) go("steps"); }}
        onReview={(on) => { setReviewing(on); setRestored(false); go("steps"); }}
        onRestore={async () => { if (await act("restore")) { setReviewing(false); setAgain(true); setRestored(true); go("steps"); } }}
        onCorrect={async (value, restoreFirst) => {
          if (restoreFirst && !(await act("restore"))) return;
          if (await act("correct", { record: view.story!.record, changes: { area: value }, reason: "RE-SURVEY" })) { setReviewing(false); setAgain(false); setRestored(false); setChosen(null); go("steps"); }
        }}
        onProof={(leaf) => { setChosen(leaf); setProof(true); go("log"); }}
        onAgain={() => { setAgain(true); go("steps"); }}
        onReset={() => setConfirming(true)} />

      <section className="section" id="log" aria-labelledby="log-title">
        <div className="section-head">
          <h2 id="log-title">The whole public log</h2>
          {(stage === "change" || stage === "correct") && <button type="button" className="btn quiet" onClick={() => setConfirming(true)}>Reset demo</button>}
        </div>
        <LogIndex view={view} chosen={chosen} proof={proof} onChoose={(i) => { setChosen(i); if (i === null) setProof(false); }} onProof={setProof} />
        <Roots view={view} />
      </section>

      <section className="section" aria-labelledby="witness-title">
        <div className="section-head"><h2 id="witness-title">Independent witnesses</h2><p className="soft">{view.quorum} signatures required</p></div>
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
      </section>

      <section className="section cols" aria-label="Phone and owner message">
        <Phones world={view.id} />
        <Alerts view={view} />
      </section>

      <Confirm open={confirming} title="Reset the demo?" yes="Reset demo" onYes={reset} onClose={() => setConfirming(false)}>
        <p>This browser moves to a new, empty sample log. The current survey 45/2, its versions and any edits will no longer be shown here.</p>
      </Confirm>
    </>
  );
}

function PhoneCode({ path, title, about }: { path: string; title: string; about: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => { QRCode.toString(location.origin + path, { type: "svg", margin: 4, color: { dark: "#112d2bff" } }).then(setSrc); }, [path]);
  return (
    <div className="stack">
      <h3>{title}</h3>
      <p className="small soft">{about}</p>
      <div className="qr" role="img" aria-label={`QR code: ${title}`} dangerouslySetInnerHTML={{ __html: src }} />
      <a className="btn small-btn" href={path}>Open on this device</a>
    </div>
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
