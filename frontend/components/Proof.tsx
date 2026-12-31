"use client";
import { useEffect, useState } from "react";
import { api, loadTrust, type View } from "@/lib/api";
import { equal, hex, leafHash, logSigned, parseNote, rootFromInclusion, unhex, validCosigners } from "@/lib/btl";

type Inspection = { path: string[]; leaf: string; signatures: number };

async function inspect(id: string, index: number, size: number, note: string): Promise<Inspection> {
  const base = `/w/${id}/log`;
  const [{ trust }, { entries }, { path }] = await Promise.all([
    loadTrust(),
    api<{ entries: string[] }>(`${base}/entries?start=${index}&end=${index+1}`),
    api<{ path: string[] }>(`${base}/inclusion?index=${index}&size=${size}`),
  ]);
  const cp = parseNote(note, trust);
  const signatures = validCosigners(cp, trust).size;
  if (cp.origin !== trust.origin_prefix + id || cp.size !== size || !logSigned(cp, trust) || signatures < trust.quorum)
    throw new Error("The signed checkpoint did not pass verification.");
  const leaf = leafHash(unhex(entries[0]));
  const root = rootFromInclusion(index, size, leaf, path.map(unhex));
  if (!root || !equal(cp.root, root)) throw new Error("This path did not reproduce the signed root.");
  return { path, leaf: hex(leaf), signatures };
}

export function Proof({ view, index }: { view: View; index: number }) {
  const { id, checkpoint: { size, note } } = view;
  const [result, setResult] = useState<Inspection | string | null>(null);
  useEffect(() => {
    if (index >= size) return;
    let active = true;
    setResult(null);
    inspect(id, index, size, note).then(
      r => { if (active) setResult(r); },
      e => { if (active) setResult(e.message || "Proof unavailable"); }
    );
    return () => { active = false; };
  }, [id, index, size, note]);
  return <div className="doc stack inspection">
    <div className="row between"><h3>Inclusion proof · Entry {index}</h3><a href="#steps">Return to demo</a></div>
    {index >= size ? <p className="state wait">This entry is outside the last witnessed checkpoint.</p>
      : typeof result === "string" ? <p className="state review" role="alert">Unable to verify. {result}</p>
      : result ? <>
        <p className="state ok" role="status">Inclusion verified in this browser · {result.path.length} hashes · {result.signatures} witness signatures</p>
        <details><summary>View hash path and signed checkpoint</summary>
          <p className="small">The browser combined this entry’s hash with each sibling hash and matched the signed root at size {size}.</p>
          <dl className="pairs small">
            <dt>Entry hash</dt><dd><code>{result.leaf}</code></dd>
            {result.path.map((hash, i) => <div key={i} style={{display:"contents"}}><dt>Sibling {i+1}</dt><dd><code>{hash}</code></dd></div>)}
            <dt>Signed checkpoint</dt><dd><code style={{whiteSpace:"pre-wrap"}}>{note}</code></dd>
          </dl>
        </details>
      </> : <p role="status">Checking the path and signatures…</p>}
  </div>;
}
