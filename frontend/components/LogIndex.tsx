"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Proof } from "./Proof";
import { brief, clock, TYPES, type View } from "@/lib/api";

/**
 * The Merkle tree drawn as a village survey sheet.
 *
 * Every boundary is a real split of the RFC 6962 tree: the sheet is the root, each cut
 * divides a block into its left and right child, and each plot is one log entry.
 */
type P = [number, number];
type Block = { lo: number; hi: number; quad: P[]; cut?: [P, P] };
const W = 1000, H = 640;

const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const len = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function split(lo: number, hi: number): number {
  let k = 1;
  while (k * 2 < hi - lo) k *= 2;
  return lo + k;
}

function survey(lo: number, hi: number, quad: P[], out: Block[]) {
  const block: Block = { lo, hi, quad };
  out.push(block);
  if (hi - lo === 1) return;
  const mid = split(lo, hi), [a, b, c, d] = quad;
  const t = Math.min(0.94, Math.max(0.06, (mid - lo) / (hi - lo)));
  const j = ((((lo * 73 + hi * 151) % 17) / 16) - 0.5) * 0.13 * Math.min(t, 1 - t) * 2;
  if (len(a, b) + len(c, d) >= len(b, c) + len(d, a)) {
    const p = mix(a, b, t + j), q = mix(d, c, t - j);
    block.cut = [p, q];
    survey(lo, mid, [a, p, q, d], out);
    survey(mid, hi, [p, b, c, q], out);
  } else {
    const p = mix(a, d, t + j), q = mix(b, c, t - j);
    block.cut = [p, q];
    survey(lo, mid, [a, b, q, p], out);
    survey(mid, hi, [p, q, c, d], out);
  }
}

const points = (q: P[]) => q.map((p) => p.map((n) => n.toFixed(1)).join(",")).join(" ");
const centre = (q: P[]): P => [q.reduce((s, p) => s + p[0], 0) / 4, q.reduce((s, p) => s + p[1], 0) / 4];

const ZOOM = [1, 1.7, 2.8, 4.2];
const KIND = ["", "land", "rti_application", "rti_reply", "certificate", "key_event"];
export const typeName = (t: number) => TYPES[KIND[t]] ?? "Entry";

type Props = { view: View; chosen: number | null; proof: boolean; onChoose: (i: number | null) => void; onProof: (on: boolean) => void };

/** The log drawn as an index sheet. Pointer users click a cell; keyboard users use the search list, so the cells are not tab stops. */
export function LogIndex({ view, chosen, proof, onChoose, onProof }: Props) {
  const size = view.size;
  const [zoom, setZoom] = useState(0);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const centreOn = useRef<number | null>(null);
  const blocks = useMemo(() => {
    const out: Block[] = [];
    survey(0, size, [[0, 0], [W, 0], [W, H], [0, H]], out);
    return out;
  }, [size]);
  const plots = useMemo(() => new Map(blocks.filter((b) => b.hi - b.lo === 1).map((b) => [b.lo, b])), [blocks]);

  const broken = view.entries.filter((e) => e[5] === "changed" || e[5] === "missing").map((e) => e[0]);
  const mine = view.story?.history.at(-1)?.i ?? null;
  const rings = blocks.filter((b) => b.hi - b.lo > 1 && broken.some((i) => b.lo <= i && i < b.hi));
  // The blocks whose hashes make up the inclusion proof: the sibling at every split.
  const siblings = chosen === null || !proof ? [] : blocks.filter((b) => b.cut && b.lo <= chosen && chosen < b.hi).map((b) => {
    const mid = split(b.lo, b.hi);
    return blocks.find((x) => (chosen < mid ? x.lo === mid && x.hi === b.hi : x.lo === b.lo && x.hi === mid))!;
  }).reverse();
  const inProof = (i: number) => i === chosen || siblings.some((b) => b.lo <= i && i < b.hi);

  const centre_ = () => {
    const el = scroller.current, i = centreOn.current;
    if (!el || i === null || !plots.get(i)) return;
    const [x, y] = centre(plots.get(i)!.quad), k = el.scrollWidth / W;
    el.scrollTo({ left: x * k - el.clientWidth / 2, top: y * k - el.clientHeight / 2 });
    centreOn.current = null;
  };
  useEffect(centre_, [zoom, chosen]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = view.entries.filter((e) => {
    const q = query.trim().toLowerCase();
    return !q || String(e[0]) === q || typeName(e[1]).toLowerCase().includes(q);
  }).slice().reverse();
  const entry = chosen === null ? null : view.entries[chosen];
  const signed = view.witnesses.filter((w) => w.signed).length;
  const mismatches = view.findings.some(f => f.kind !== "late" && f.kind !== "duplicate");
  const rows = view.entries.slice(0,view.checkpoint.size).filter((e) => e[1] !== 5).length;

  return (
    <div>
      <p className="status-line">
        <span><b>{size}</b> log entries</span>
        <span><b>{rows}</b> office records checked</span>
        <span>Last checkpoint <b>{clock(view.checkpoint.time)}</b></span>
        <span><b>{view.pending ? view.pending.signed : signed} of 3</b> witness signatures{view.pending && " on the newest entries"}</span>
        <span className={`state ${mismatches ? "bad" : view.findings.length ? "review" : view.pending ? "wait" : "ok"}`}>{mismatches ? "Office database does not match" : view.findings.length ? "Findings need review" : view.pending ? "Waiting for witnesses" : "Office database matches"}</span>
      </p>
      {chosen !== null && proof && <Proof key={`${view.id}-${chosen}-${view.checkpoint.size}`} view={view} index={chosen}/>}
      <div className="atlas">
        <div className="atlas-tools">
          <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom === 0} onClick={() => setZoom(zoom - 1)}>−</button>
          <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom === ZOOM.length - 1} onClick={() => setZoom(zoom + 1)}>+</button>
          {mine !== null && <button type="button" onClick={() => { centreOn.current = mine; onChoose(mine); if (zoom < 2) setZoom(2); else centre_(); }}>Find my entry</button>}
          <button type="button" onClick={() => { setZoom(0); onChoose(null); scroller.current?.scrollTo({ left: 0, top: 0 }); }}>Reset view</button>
        </div>
        <div className="atlas-scroll" ref={scroller} tabIndex={0} role="region" aria-label="Log index drawing. Use the entry list below for keyboard access.">
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: `${ZOOM[zoom] * 100}%`, maxHeight: zoom ? undefined : "min(70vh, 640px)" }} role="img" aria-label={`${size} log entries. ${broken.length ? `Entry ${broken.join(", ")} does not match the log.` : mismatches ? "Office database does not match." : view.findings.length ? "Findings need review." : view.pending ? "Waiting for witnesses." : "Checked records match the log."}`}>
            <defs><pattern id="hatch" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="9" stroke="#b32c21" strokeWidth="3" /></pattern></defs>
            {view.entries.map(([i, type, , , head]) => (
              <polygon key={i} className={`plot t${type} ${head ? "" : "old"} ${i >= 250 ? "new" : ""} ${siblings.length && !inProof(i) ? "fade" : ""}`} points={points(plots.get(i)!.quad)} onClick={() => onChoose(chosen === i ? null : i)}>
                <title>{`Entry ${i}, ${typeName(type)}`}</title>
              </polygon>
            ))}
            {blocks.filter((b) => b.cut).map((b) => (
              <line key={`${b.lo}-${b.hi}`} className="cut" x1={b.cut![0][0]} y1={b.cut![0][1]} x2={b.cut![1][0]} y2={b.cut![1][1]} strokeWidth={Math.max(0.5, Math.log2(b.hi - b.lo) * 0.4)} />
            ))}
            {siblings.map((b, n) => {
              const [x, y] = centre(b.quad), one = b.hi - b.lo === 1;
              return <g key={n}><polygon className="sib" points={points(b.quad)} /><text className="sibn" x={x} y={one ? y - 9 : y + 6}>{n + 1}</text></g>;
            })}
            {rings.map((b) => <polygon key={`r${b.lo}-${b.hi}`} className="broken" points={points(b.quad)} strokeWidth={b.hi - b.lo === size ? 6 : 2} />)}
            {broken.map((i) => {
              const q = plots.get(i)!.quad, [x, y] = centre(q);
              return <g key={`b${i}`} className="appear"><polygon className="hatch" points={points(q)} /><text className="tagno" x={x} y={y - 10}>✕ Entry {i}</text></g>;
            })}
            {view.entries.map(([i]) => {
              const [x, y] = centre(plots.get(i)!.quad);
              if (zoom >= 2) return <text key={i} className="no" x={x} y={y + 3}>{i}</text>;
              return i === mine && !broken.includes(i) ? <text key={i} className="tagno" x={x} y={y + 5}>45/2</text> : null;
            })}
            {chosen !== null && plots.get(chosen) && <polygon className="chosen" points={points(plots.get(chosen)!.quad)} />}
          </svg>
        </div>
      </div>
      <ul className="legend">
        <li style={{ ["--c" as string]: "var(--cat-land)" }}>7/12 extracts</li><li style={{ ["--c" as string]: "var(--cat-rti)" }}>RTI</li>
        <li style={{ ["--c" as string]: "var(--cat-cert)" }}>Certificates</li><li style={{ ["--c" as string]: "var(--cat-key)" }}>Officer keys</li>
        <li style={{ ["--c" as string]: "repeating-linear-gradient(45deg,#b32c21 0 3px,#fff 3px 6px)" }}>✕ Does not match the log</li>
      </ul>
      <p className="small soft" style={{ marginTop: 8 }}>Each cell is one entry in the public log. The lines follow the shape of the log&apos;s tree. It is a diagram, not a map of real land.</p>

      <div className="stack" style={{ marginTop: 16 }} aria-live="polite">
        {entry && (
          <div className="row">
            <p><b>Entry {entry[0]}</b>: {typeName(entry[1])}, version {entry[3]}{entry[0] === mine && " (your survey 45/2)"}{entry[5] && (broken.includes(entry[0]) ? ", does not match the office row" : ", needs review")}</p>
            <button type="button" className="btn small-btn" aria-pressed={proof} onClick={() => { if (!proof) document.getElementById("log")?.scrollIntoView(); onProof(!proof); }}>{proof ? "Hide inclusion proof" : "View inclusion proof"}</button>
          </div>
        )}
        {entry && proof && view.pending && <p className="note review">The diagram includes new entries. The proof inspector uses only the last witnessed checkpoint.</p>}
        {entry && proof && !view.pending && <p className="note">To prove entry {entry[0]} is in the log, a phone needs one fingerprint from each numbered block: {siblings.length} in all. The faded cells are not needed.</p>}
      </div>
      <details open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
        <summary>Find an entry in a list</summary>
        {open && <div className="stack">
          <label className="field" style={{ maxWidth: 320 }}>Entry number or record type<input className="input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="41 or certificate" /></label>
          <ul className="results">
            {list.slice(0, 40).map((e) => <li key={e[0]}><button type="button" aria-pressed={chosen === e[0]} onClick={() => { centreOn.current = e[0]; onChoose(e[0]); }}>Entry {e[0]}: {typeName(e[1])}, version {e[3]}{e[5] && (broken.includes(e[0]) ? " (mismatch)" : " (needs review)")}</button></li>)}
          </ul>
          <p className="small soft">{list.length > 40 ? `Showing the newest 40 of ${list.length}. Type to narrow the list.` : list.length ? `${list.length} found.` : "No entry matches."}</p>
        </div>}
      </details>
    </div>
  );
}

export function Roots({ view }: { view: View }) {
  const [copied, setCopied] = useState("");
  const same = view.observed_root === view.checkpoint.root;
  const copy = async (name: string, value: string) => {
    try { await navigator.clipboard.writeText(value); setCopied(`${name} copied`); }
    catch { setCopied("Copy is blocked here. Select the text instead."); }
  };
  return (
    <details>
      <summary>Compare database and log</summary>
      <div className="stack">
        <p className="state-row"><span className={`state ${same ? "ok" : "bad"}`}>{same ? "The two roots are identical" : "The two roots differ"}</span></p>
        {[["Root signed by the witnesses", view.checkpoint.root], ["Root rebuilt from the office database", view.observed_root ?? ""]].map(([name, value]) => (
          <div key={name} className="row between">
            <div style={{ minWidth: 0, flex: "1 1 260px" }}><span className="small soft">{name}</span><span className="hash" title={brief(value)}>{value}</span></div>
            <button type="button" className="btn small-btn" onClick={() => copy(name, value)} aria-label={`Copy: ${name}`}>Copy</button>
          </div>
        ))}
        <p className="small soft" role="status">{copied}</p>
      </div>
    </details>
  );
}
