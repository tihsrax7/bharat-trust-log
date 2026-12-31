"use client";
import QRCode from "qrcode";
import { useCallback, useEffect, useRef, useState } from "react";
import { Breakdown, Readiness } from "@/components/VerificationDetails";
import { readEntry } from "@/lib/evidence";
import { Scanner } from "@/components/Scanner";
import { LANG_EVENT } from "@/components/Top";
import { api, loadTrust, store } from "@/lib/api";
import * as btl from "@/lib/btl";
import { FIELD_NAMES, LANG_NAMES, WORDS, type Lang } from "@/lib/words";

const LOCALE: Record<Lang, string> = { en: "en-IN", mr: "mr-IN", hi: "hi-IN" };
type Newer = btl.Latest | "unavailable" | "bad" | null;

export default function Verify() {
  const [lang, setLang] = useState<Lang>("en");
  const [trust, setTrust] = useState<btl.Trust | null>(null);
  const [online, setOnline] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  const scan = useRef(0);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    addEventListener("online", update);
    addEventListener("offline", update);
    return () => { removeEventListener("online", update); removeEventListener("offline", update); };
  }, []);
  const [changed, setChanged] = useState(false);
  const [mode, setMode] = useState<"one" | "two">("one");
  const [result, setResult] = useState<btl.Result | null>(null);
  const [newer, setNewer] = useState<Newer>(null);
  const [fingerprint, setFingerprint] = useState<btl.Check>("skipped");
  const [mine, setMine] = useState<btl.Checkpoint | null>(null);
  const [comparison, setComparison] = useState<btl.Comparison | null>(null);
  const t = WORDS[lang];
  const when = (s: number) => new Date(s * 1000).toLocaleString(LOCALE[lang], { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata", numberingSystem: "latn" });

  const keepMine = useCallback((c: btl.Checkpoint) => {
    setMine(c);
    store.set("btl-checkpoint", btl.b64(btl.encodeCheckpoint(c)));
  }, []);

  const refresh = useCallback((r: btl.Result, keys: btl.Trust) => {
    const current = ++scan.current;
    setNewer(null);
    setFingerprint("skipped");
    if (r.status !== "ok") return;
    const { leaf, index, checkpoint } = r.payload!;
    const world = checkpoint!.origin.slice(keys.origin_prefix.length);
    const base = "/w/" + encodeURIComponent(world);
    // Only request a public leaf. Never transmit QR fields or the salt.
    api<{start: number; entries: string[]}>(`${base}/log/entries?start=${index}&end=${index + 1}`).then(answer => {
      if (scan.current !== current) return;
      try {
        const {start, entries} = answer;
        if (!entries.length) return setFingerprint("unavailable");
        const bytes = btl.unhex(entries[0]);
        const match = start === index && btl.equal(readEntry(bytes).fingerprint, r.payload!.fingerprint)
          && btl.equal(btl.leafHash(bytes), r.payload!.leafHash);
        setFingerprint(match ? "passed" : "failed");
      } catch { setFingerprint("failed"); }
    }, () => { if (scan.current === current) setFingerprint("unavailable"); });
    api<btl.LatestAnswer>(`${base}/latest/${leaf.recordId}`).then(answer => {
      if (scan.current !== current) return;
      try {
        const latest = btl.checkLatest(answer, leaf.recordId, index, keys);
        if (latest.checkpoint.origin !== checkpoint!.origin || latest.checkpoint.size < checkpoint!.size ||
            latest.status === "absent") throw new Error("wrong log or stale answer");
        setNewer(latest);
      } catch { setNewer("bad"); }
    }, () => { if (scan.current === current) setNewer("unavailable"); });
  }, []);

  const check = useCallback((data: Uint8Array, keys: btl.Trust) => {
    const r = btl.verifyRecord(data, keys);
    setResult(r);
    if (r.status === "ok") keepMine(r.payload!.checkpoint!);
    refresh(r, keys);
  }, [keepMine, refresh]);

  useEffect(() => {
    const saved = store.get("btl-lang") as Lang | null;
    if (saved && WORDS[saved]) setLang(saved);
    loadTrust().then(({ trust: k, changed: c }) => {
      setTrust(k);
      setChanged(c);
      const old = store.get("btl-checkpoint");
      if (old) { try { setMine(btl.decodeCheckpoint(btl.unb64(old))); } catch { /* ignore a damaged copy */ } }
    }, () => {
      setFailed(true);
      if (store.get("btl-trust") !== null) setChanged(true);
    });
  }, []);

  useEffect(() => {
    if (!trust) return;
    const readLink = () => {
      const code = new URLSearchParams(location.hash.slice(1)).get("c");
      scan.current++;
      setResult(null);
      setNewer(null);
      if (code === null) return;
      setMode("one");
      try { check(btl.unb64(decodeURIComponent(code)), trust); }
      catch { check(new Uint8Array(), trust); }
    };
    readLink();
    addEventListener("hashchange", readLink);
    return () => { scan.current++; removeEventListener("hashchange", readLink); };
  }, [trust, check]);

  useEffect(() => { document.documentElement.lang = lang; return () => { document.documentElement.lang = "en"; }; }, [lang]);

  const choose = (l: Lang) => { setLang(l); store.set("btl-lang", l); dispatchEvent(new Event(LANG_EVENT)); };
  const onCompare = (data: Uint8Array) => {
    if (!trust) return;
    let c: btl.Checkpoint | null = null;
    try { c = btl.isCheckpointCode(data) ? btl.decodeCheckpoint(data) : btl.decodePayload(data).checkpoint; } catch { /* handled below */ }
    if (!c || !btl.logSigned(c, trust)) { setComparison("not_signed"); return; }
    if (!mine) { keepMine(c); setComparison(null); } else setComparison(btl.compare(mine, c, trust));
  };

  return (
    <div className="phone citizen stack-l">
      <div className="row between">
      <fieldset className="noprint" style={{ borderTop: 0, padding: 0 }}>
        <legend className="sr">Language, भाषा</legend>
        <div className="choice">
          {(["mr", "hi", "en"] as Lang[]).map((l) => <label key={l} lang={l}><input type="radio" name="lang" value={l} checked={lang === l} onChange={() => choose(l)} />{LANG_NAMES[l]}</label>)}
        </div>
      </fieldset>
      {online !== null && <span role="status" className={`state ${online ? "ok" : "wait"}`}>{online ? t.online : t.disconnected}</span>}
      </div>
      <Readiness lang={lang} trust={trust} changed={changed} offline={online === false}/>
      {changed && <div className="alert-box stack"><p role="alert">{!trust ? t.damaged : t.keys}</p><button type="button" className="btn" onClick={() => loadTrust(true).then((x) => { setTrust(x.trust); setChanged(false); setResult(null); setFailed(false); }, () => setFailed(true))}>{t.useKeys}</button></div>}
      {failed && changed && <p className="small soft">{t.noKeys}</p>}
      {failed && !changed && <div className="note review stack" role="alert"><p>{t.noKeys}</p><button className="btn" onClick={() => location.reload()}>{t.retry}</button></div>}
      {!trust && !failed && <><p className="soft" role="status">{t.starting}</p><div className="busybar" /></>}

      {mode === "one" ? <>
        {!result && <div className="stack"><h1>{t.title}</h1><p className="lede">{t.intro}</p></div>}
        {!result && trust && <Scanner key="one" t={t} onData={(d) => check(d, trust)} />}
        {result && <Outcome fingerprint={fingerprint} retry={() => trust && refresh(result, trust)} r={result} newer={newer} lang={lang} when={when} again={() => { scan.current++; setResult(null); setNewer(null); history.replaceState(null, "", location.pathname + location.search); }} />}
        {!result && <div style={{ borderTop: "1px solid var(--rule)", paddingTop: 12 }}>
          <button type="button" className="btn quiet" onClick={() => { setMode("two"); setComparison(null); }}>{t.compare}</button>
          <p className="small soft">{t.compareHelp}</p>
        </div>}
      </> : <>
        <div className="stack"><button type="button" className="btn small-btn" onClick={() => { setMode("one"); setComparison(null); }}>← {t.single}</button><h1>{t.compare}</h1><p className="lede">{t.cmpIntro}</p></div>
        {comparison && (
          <div className={`verdict ${comparison === "same" ? "" : comparison === "conflict" || comparison === "not_signed" ? "bad" : "old"}`} role="alert">
            <strong>{t[comparison]}</strong>{comparison === "conflict" && t.conflictText}
          </div>
        )}
        {trust && <Scanner key="two" art={false} t={mine ? { ...t, scan: t.scanOther } : t} onData={onCompare} />}
        {mine ? <Mine c={mine} trust={trust} t={t} when={when} clear={() => { setMine(null); setComparison(null); store.set("btl-checkpoint", ""); }} /> : <p className="note">{t.cmpFirst}</p>}
      </>}
    </div>
  );
}

function Mine({ c, trust, t, when, clear }: { c: btl.Checkpoint; trust: btl.Trust | null; t: (typeof WORDS)["en"]; when: (s: number) => string; clear: () => void }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    QRCode.toString([{ data: btl.encodeCheckpoint(c), mode: "byte" }], { type: "svg", errorCorrectionLevel: "L", margin: 3 }).then(setSvg);
  }, [c]);
  const good = trust ? btl.validCosigners(c, trust) : new Map<string, number>();
  return (
    <div className="doc stack">
      <h2>{t.mine}</h2>
      <p>{c.size} {t.entries}, <code>{btl.hex(c.root).slice(0, 12)}…</code>{good.size > 0 && <>, {when(Math.max(...good.values()))}</>}</p>
      {trust && good.size < trust.quorum && <p className="note bad">{t.unwitnessed}</p>}
      <div className="qr" role="img" aria-label={t.mine} dangerouslySetInnerHTML={{ __html: svg }} />
      <p>{t.mineText}</p>
      <button className="btn" onClick={clear}>{t.clear}</button>
    </div>
  );
}

function Outcome({ r, newer, lang, when, again, fingerprint, retry }: { fingerprint: btl.Check; retry: () => void; r: btl.Result; newer: Newer; lang: Lang; when: (s: number) => string; again: () => void }) {
  const t = WORDS[lang], names = FIELD_NAMES[lang];
  const [voice, setVoice] = useState<SpeechSynthesisVoice | null>(null);
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const find = () => {
      const all = speechSynthesis.getVoices(), has = (p: string) => all.find((v) => v.lang.toLowerCase().replace("_", "-").startsWith(p));
      setVoice(has(LOCALE[lang].toLowerCase()) ?? has(lang) ?? (lang === "mr" ? has("hi") : undefined) ?? null);
    };
    find();
    speechSynthesis.addEventListener("voiceschanged", find);
    return () => { speechSynthesis.removeEventListener("voiceschanged", find); speechSynthesis.cancel(); };
  }, [lang]);

  const live = newer && typeof newer === "object" ? newer : null;
  const old = live && live.status !== "current" && live.status !== "absent" ? live : null;
  const ok = r.status === "ok";
  const uncertain = r.status === "format" || r.status === "origin" || r.status === "witnesses";
  const head = ok ? t.ok : r.status === "witnesses" ? t.insufficient : uncertain ? t.unable : t.invalid;
  const text = ok ? "" : t[r.status as "format"];
  const latest = !ok ? "" : newer === null ? t.checking : newer === "unavailable" ? t.unavailable : newer === "bad" ? t.latestBad :
    old?.status === "superseded" ? `${t.superseded} · ${t.supersededText} ${old.version}.` :
    old?.status === "revoked" ? `${t.revokedText} ${old.date}.` : old?.status === "erased" ? t.erased : t.current;
  const p = r.payload;
  const speak = () => {
    const main = ok && p ? ["survey", "area", "owner", "reference", "holder"].filter((f) => p.fields[f]).map((f) => `${names[f]}: ${p.fields[f]}`).join(". ") : "";
    const u = new SpeechSynthesisUtterance(`${head}. ${text} ${latest} ${ok ? t.comparePaper : ""} ${main}`);
    u.voice = voice;
    u.lang = voice?.lang ?? LOCALE[lang];
    u.rate = 0.92;
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  };
  return (
    <div className="stack">
      <div className={`verdict appear ${ok ? "" : uncertain ? "old" : "bad"}`} role="alert">
        <h1><strong>{head}</strong></h1>{text && <p>{text}</p>}
        <div className="row" style={{ marginTop: 12 }}>
          <button type="button" className="btn primary" onClick={again}>{t.again}</button>
          {voice && <button type="button" className="btn" onClick={speak}>{t.listen}</button>}
        </div>
      </div>
      {ok && p && <>
        <div className={`note ${newer === "bad" ? "bad" : live?.status === "current" ? "good" : "review"}`} role="status">
          <span className={`state ${newer === "bad" ? "bad" : live?.status === "current" ? "ok" : "review"}`}>{latest}</span>
          {live && <p className="small">{when(live.time)}</p>}
        </div>
      </>}
      {fingerprint === "failed" && <p className="note bad" role="alert">{t.entryMismatch}</p>}
      <Breakdown lang={lang} checks={r.checks} fingerprint={fingerprint}
        latest={live ? "passed" : newer === "bad" ? "failed" : newer === "unavailable" ? "unavailable" : "skipped"}
        retry={ok && newer !== null ? retry : undefined}/>
      {ok && p && <>
        <h2>{t.paper}</h2><p>{t.comparePaper}</p>
        <dl className="facts">
          {btl.FIELDS[p.leaf.rtype].filter((f) => p.fields[f]).map((f) => (
            <div key={f} style={{ display: "contents" }}><dt>{names[f]}</dt><dd className={f === "area" || f === "survey" ? "big" : ""}>{p.fields[f]}</dd></div>
          ))}
          <dt>{t.issued}</dt><dd>{p.leaf.date}</dd><dt>{t.version}</dt><dd>{p.leaf.version}</dd><dt>{t.code}</dt><dd>{btl.shortCode(p.leafHash)}</dd>
        </dl>
        <p className="note">{t.asof} {when(r.time!)}. {r.signers!.length} {t.signed}.</p>
        <p className="small soft">{t.checked}</p>
        <p className="small soft">{t.not}</p>
      </>}
    </div>
  );
}
