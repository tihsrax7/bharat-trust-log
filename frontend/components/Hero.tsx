"use client";
/** The first screen: one button drives the story, and survey 45/2 stands up out of the land when it changes. */
import Link from "next/link";
import type { View } from "@/lib/api";

type Props = { view: View; busy: boolean; area: string; onIssue: () => void; onChange: () => void; onCorrect: () => void; onRestart: () => void };

const DX = 66, DY = 33, THICK = 22;
const CELLS = [0, 1, 2, 3].flatMap((i) => [0, 1, 2].map((j) => [i, j] as const)).sort((a, b) => a[0] + a[1] - (b[0] + b[1]));

function Block({ x, y, lift, tone }: { x: number; y: number; lift: number; tone: string }) {
  const h = THICK + lift, top = y - lift;
  return (
    <g className={`block ${tone}`}>
      <path className="left" d={`M${x - DX} ${top}L${x} ${top + DY}v${h}L${x - DX} ${top + h}Z`} />
      <path className="right" d={`M${x + DX} ${top}L${x} ${top + DY}v${h}L${x + DX} ${top + h}Z`} />
      <path className="face" d={`M${x} ${top - DY}L${x + DX} ${top}L${x} ${top + DY}L${x - DX} ${top}Z`} />
    </g>
  );
}

export function Hero({ view, busy, area, onIssue, onChange, onCorrect, onRestart }: Props) {
  const history = view.story?.history ?? [];
  const newest = history.at(-1);
  const alarm = view.findings[0];
  const refused = !alarm && view.refusals.length > 0;
  const field = alarm?.changed?.[0];
  const corrected = !!newest && newest.version > 1 && !alarm && !refused;
  const caught = !!alarm || refused;
  const tone = caught ? "red" : newest ? "live" : "plain";
  const lift = caught ? 62 : newest ? 30 : 10;
  const shown = newest?.fields?.area;
  const title = caught
    ? field ? `${field.logged || "blank"} → ${field.now || "blank"}` : refused ? "Two histories" : "Mismatch"
    : newest ? `${shown ?? ""} ha` : "Survey 45/2";
  const sub = refused ? "Witnesses refused" : caught ? "Does not match the log" : corrected ? `Version ${newest!.version}, logged` : newest ? "Matches the log" : "Not issued yet";

  return (
    <section className="hero">
      <div className="hero-text">
        <h1>One plot moves. <span>The log shows it.</span></h1>
        <p className="lede">If an office changes a land record, an independent auditor can show what was first logged. Try it on survey 45/2. All data is synthetic.</p>
        <div className="row">
          {!newest ? <button className="btn main big" disabled={busy} onClick={onIssue}>Issue the 7/12</button>
            : caught ? <button className="btn main big" disabled={busy} onClick={onCorrect}>Restore and correct it properly</button>
              : corrected ? <button className="btn main big" disabled={busy} onClick={onRestart}>Start again</button>
                : <button className="btn alert big" disabled={busy} onClick={onChange}>Secretly change it to {area} ha</button>}
          {newest && !caught && <Link className="btn big" href={`/print/?w=${view.id}&leaf=${newest.i}`} target="_blank">Print the paper copy</Link>}
          {caught && <a className="btn big" href="#steps">See the proof</a>}
        </div>
      </div>
      <svg className="land" viewBox="0 0 520 370" role="img" aria-label={`Survey 45/2: ${title}. ${sub}.`}>
        <g transform="translate(228 128)">
          {CELLS.map(([i, j]) => {
            const x = (i - j) * (DX + 4), y = (i + j) * (DY + 2);
            const mine = i === 1 && j === 1;
            return mine
              ? <g key={`${i}${j}${tone}`} className="rise"><Block x={x} y={y} lift={lift} tone={tone} /></g>
              : <Block key={`${i}${j}`} x={x} y={y} lift={0} tone={(i + 2 * j) % 3 === 0 ? "pale" : "green"} />;
          })}
        </g>
        <g aria-hidden="true">
          <path className="lead" d={`M228 ${198 - lift}V34H300`} />
          <rect className={`flag ${tone}`} x="300" y="8" width="212" height="70" />
          <text className="flag-title" x="316" y="40">{title}</text>
          <text className="flag-sub" x="316" y="64">{sub}</text>
        </g>
      </svg>
    </section>
  );
}
