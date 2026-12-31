"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";
import { SurveySheet } from "./SurveySheet";
import { api } from "@/lib/api";
type Benchmark = { machine: string; python: string; full_offline_check_ms: number; measured_on: string; records: number };

const process = [
  ["sign", "Issue", "Two officers sign the record and log its fingerprint."],
  ["people", "Witness", "At least two of three witnesses sign the checkpoint."],
  ["scan", "Verify", "Citizens scan the QR and compare the paper, even offline."],
  ["search", "Audit", "An auditor checks office records against the log and flags edits."],
] as const;

export function Overview({ started }: { started: boolean }) {
  const [edit, setEdit] = useState(true);
  return <>
    <section className="opening" aria-labelledby="question">
      <div className="opening-copy">
        <p className="eyebrow">Public record verification</p>
        <h1 id="question">Who protects a record when the office itself <em>changes it?</em></h1>
        <p className="lede">Bharat Trust Log gives citizens independently verifiable evidence of what was originally recorded, even offline.</p>
        <div className="row">
          <a className="btn primary" href="#steps">{started ? "Continue the demo" : "Try the interactive demo"}<Icon name="arrow"/></a>
          <Link className="btn" href="/verify/"><Icon name="scan"/>Verify a document</Link>
          <Link className="judge-link" href="/judge/"><Icon name="play"/>Judge mode · 90-second walkthrough</Link>
        </div>
      </div>
      <article className="extract" aria-label="Illustrative example of a 7/12 land record">
        <div className="extract-top">
          <span className="file-icon"><Icon name="doc" size={26}/></span>
          <div><h2>7/12 Land Extract</h2><span lang="mr">सातबारा उतारा</span></div>
          <span className="stamp">Sample</span>
        </div>
        <div className="parcel">
          <dl><dt>Survey no.</dt><dd>45/2</dd><dt>Village</dt><dd>Vadgaon <span lang="mr">· वडगाव</span></dd><dt>State</dt><dd>Maharashtra</dd></dl>
          <SurveySheet state={edit ? "bad" : "logged"}/>
        </div>
        <div className="values" aria-live="polite">
          <div><span><Icon name="shield" size={17}/>Witnessed area</span><b>1.25 <small>ha</small></b></div>
          <div className={edit ? "mismatch" : ""}><span><Icon name="office" size={17}/>Office copy</span><b>{edit ? "1.75" : "1.25"} <small>ha</small></b></div>
        </div>
        <div className="sample-state">
          <span className={edit ? "mismatch" : ""} role="status"><Icon name={edit ? "alert" : "check"} size={17}/>{edit ? "Mismatch · +0.50 ha" : "Areas match"}</span>
          <button role="switch" aria-checked={edit} onClick={() => setEdit(!edit)}>Simulate edit<span/></button>
        </div>
      </article>
    </section>
    <section className="process" aria-labelledby="how">
      <h2 id="how">How it works</h2>
      <ol>{process.map(([name, title, text]) => <li key={name}><span><Icon name={name} size={25}/></span><div><h3>{title}</h3><p>{text}</p></div></li>)}</ol>
    </section>
  </>;
}

const repo = "https://github.com/tihsrax7/bharat-trust-log";
export function Guide() {
  const [benchmark, setBenchmark] = useState<Benchmark | null>(null);
  useEffect(() => { api<Benchmark>("/results").then(b => { if (b.records) setBenchmark(b); }, () => {}); }, []);
  return <section className="section guide stack-l">
    <div className="cols">
      <div className="stack"><h2>Verify offline</h2>
        <p>Open the verifier once online to save the public keys and scanner. The paper QR holds the record, proof and signed checkpoint. Compare each printed value yourself. Reconnect to look for newer versions.</p>
        <Link href="/verify/">Open the verifier</Link>
      </div>
      <div className="stack"><h2>{benchmark ? `${benchmark.full_offline_check_ms} ms · recorded offline verification` : "Technical performance"}</h2>
        <p>{benchmark && `Recorded on ${benchmark.measured_on} with ${benchmark.records.toLocaleString("en-IN")} entries in Python ${benchmark.python} on ${benchmark.machine}. `}The offline cryptographic check includes proof verification and three signatures. Camera capture, QR image decoding and total user time were not measured.</p>
        <Link href="/tests/">See methodology and run tests</Link>
      </div>
    </div>
    <section className="trust" id="trust" aria-labelledby="trust-title" tabIndex={-1}>
      <h2 id="trust-title">Trust and limitations</h2>
      <p>The hosted prototype runs all three witnesses and the log on the same server, in one process. They share infrastructure and control.</p>
      {topics.map(([question, answer]) => <details key={question}>
        <summary>{question}</summary><p>{answer}</p>
      </details>)}
    </section>
    <footer className="row between"><span>Student prototype · Team -0degree, NMIMS Shirpur</span><div className="row"><a href={repo+"#how-it-works"}>Technical documentation</a><a href={repo}>GitHub</a></div></footer>
  </section>;
}

const topics = [
  ["What does a successful check prove?", "The QR fields reproduce a fingerprint in a specific log entry. The phone reconstructs a summary of the log called a checkpoint and checks its signatures against saved public keys. The auditor can compare a saved original with that fingerprint."],
  ["What can still go wrong?", "People must compare the paper with the phone. Two officers or someone with their keys could log false details. Signatures cannot establish ownership or legal validity. A colluding log and two witnesses could mislead a phone. An auditor’s observation of the office database is separate from the signed evidence."],
  ["What do witnesses check?", "Each witness checks that earlier entries are preserved, replays new entries and checks the index of latest versions before signing. Witnesses can refuse conflicting histories. They do not visit the plot or check ownership."],
  ["What works offline?", "Open Citizen Check online first. Once the scanner, app and public keys are saved, the QR is enough to verify inclusion and signatures at its checkpoint. Without a connection you cannot retrieve later changes or compare the fingerprint with a separately fetched entry."],
  ["How can a genuine copy be outdated?", "Corrections add linked versions. The first QR still verifies at its original checkpoint. Reconnect to check the latest signed index for corrections, cancellations or removal. Check the time too. A server could replay an older signed answer."],
  ["What if a witness is offline?", "Two of three signatures are required. With one witness down the other two can still sign. With fewer than two, new entries wait. The last witnessed checkpoint remains usable for earlier copies."],
  ["Which parts are simulated?", "Each sandbox starts with 30 days of generated records and times. Officer roles, office edits and SMS alerts are simulated. There are no staff logins. Anyone with the link can make edits. Use invented data only. Docker Compose runs the witnesses in separate processes with their own storage, under common administration with a shared key seed."],
  ["What would deployment require?", "Independent witness operators with separately managed keys and infrastructure, a trusted way to distribute public keys, staff authentication, protected signing devices and key rotation. A real service also needs privacy review, monitoring, recovery plans, integration with official records and a process to dispute and correct errors."],
];
