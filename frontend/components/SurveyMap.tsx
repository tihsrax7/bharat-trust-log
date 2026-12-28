"use client";
import { useMemo } from "react";
import type { View } from "@/lib/api";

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

export function SurveyMap({ view, chosen, onChoose }: { view: View; chosen: number | null; onChoose: (i: number | null) => void }) {
  const size = view.size;
  const blocks = useMemo(() => {
    const out: Block[] = [];
    survey(0, size, [[0, 0], [W, 0], [W, H], [0, H]], out);
    return out;
  }, [size]);
  const plots = useMemo(() => new Map(blocks.filter((b) => b.hi - b.lo === 1).map((b) => [b.lo, b])), [blocks]);

  const broken = view.entries.filter((e) => e[5] === "changed" || e[5] === "missing").map((e) => e[0]);
  const rings = blocks.filter((b) => b.hi - b.lo > 1 && broken.some((i) => b.lo <= i && i < b.hi));
  // The blocks whose hashes make up the inclusion proof: the sibling at every split.
  const siblings = chosen === null ? [] : blocks.filter((b) => b.cut && b.lo <= chosen && chosen < b.hi).map((b) => {
    const mid = split(b.lo, b.hi);
    return blocks.find((x) => (chosen < mid ? x.lo === mid && x.hi === b.hi : x.lo === b.lo && x.hi === mid))!;
  }).reverse();

  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Map of ${size} log entries. ${broken.length ? `Entry ${broken.join(", ")} does not match the log.` : "Every entry matches the log."}`}>
      {view.entries.map(([i, type, , , head, bad]) => {
        const q = plots.get(i)!.quad, [x, y] = centre(q);
        const marked = bad === "changed" || bad === "missing";
        return (
          <g key={i} onClick={() => onChoose(chosen === i ? null : i)}>
            <polygon className={`plot t${type} ${head ? "" : "old"} ${marked ? "bad" : ""} ${i >= 250 ? "new" : ""}`} points={points(q)}>
              <title>{`Entry ${i}`}</title>
            </polygon>
            <text className={`no ${marked ? "bad" : ""}`} x={x} y={y + 3.5}>{i}</text>
          </g>
        );
      })}
      {blocks.filter((b) => b.cut).map((b) => (
        <line key={`${b.lo}-${b.hi}`} className="cut" x1={b.cut![0][0]} y1={b.cut![0][1]} x2={b.cut![1][0]} y2={b.cut![1][1]}
          strokeWidth={Math.max(0.6, Math.log2(b.hi - b.lo) * 0.52)} />
      ))}
      {!broken.length && siblings.map((b, n) => {
        const [x, y] = centre(b.quad);
        return <g key={n}><polygon className="sib" points={points(b.quad)} /><text className="sibn" x={x} y={y + 6}>{n + 1}</text></g>;
      })}
      {rings.map((b, n) => (
        <polygon key={`r${b.lo}-${b.hi}`} className="broken" points={points(b.quad)} strokeWidth={b.hi - b.lo === size ? 9 : 3.2}
          style={{ animationDelay: `${(rings.length - 1 - n) * 0.13}s` }} />
      ))}
      {chosen !== null && plots.get(chosen) && <polygon className="chosen" points={points(plots.get(chosen)!.quad)} />}
    </svg>
  );
}
