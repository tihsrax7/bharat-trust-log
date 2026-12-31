"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usableTrust } from "./btl";
import type { LatestAnswer, Trust } from "./btl";

export type Finding = {
  kind: "changed" | "missing" | "unlogged" | "late" | "duplicate"; leaf: number | null; detected_at: number;
  row?: number; record_type?: string; changed?: { field: string; logged: string; now: string }[]; logged_fingerprint?: string; observed_fingerprint?: string;
  claimed_date?: string; logged_after?: number; survey?: string; copy?: Record<string, string> | null;
};
export type Version = {
  i: number; office: string; type: string; action: string; version: number; previous: number | null; date: string; record: string; hash: string; fingerprint: string;
  note: string; signers: string[]; fields: Record<string, string> | null; database: Record<string, string> | null; matches: boolean; logged_after: number | null; logged_before: number | null;
};
export type View = {
  id: string; now: number; size: number; entries: [number, number, number, number, number, string][];
  checkpoint: { size: number; time: number; root: string; map_root: string; note: string };
  pending: { size: number; time: number; signed: number } | null; observed_root: string; quorum: number;
  witnesses: { id: string; name: string; up: boolean; signed: number | null; signed_pending: boolean }[];
  findings: Finding[]; story: { record: string; history: Version[] } | null;
  refusals: { witness: string; reason: string; time: number; evidence: object | null }[];
  attempts: { kind: string; text: string; time: number }[]; alerts: { kind: string; survey: string; time: number; to: string }[];
  monitor: { fresh: boolean; consistent: boolean; last: number; size: number }; fork: boolean;
};

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}
export async function api<T>(path: string, body?: object | true): Promise<T> {
  let r: Response;
  try {
    r = await fetch("/api" + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: body === true ? "{}" : JSON.stringify(body) } : undefined);
  } catch { throw new ApiError("No connection to the server. Check the network and try again", 0); }
  if (!r.ok) {
    const detail = await r.json().then((j) => j.detail, () => null);
    throw new ApiError(typeof detail === "string" ? detail : "That did not work. Check what you entered and try again", r.status);
  }
  return r.json();
}

const KEY = "btl-world";
export const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode: fine */ } },
};

/** One sandbox per visitor. `?w=` joins an existing one, so a phone can act on the big screen's data. */
export function useWorld(poll = 0) {
  const [view, setView] = useState<View | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const id = useRef<string>(""), working = useRef(false);

  const load = useCallback(async (fresh = false) => {
    const asked = new URLSearchParams(location.search).get("w");
    const known = fresh ? null : asked ?? store.get(KEY);
    let v: View;
    try {
      if (!known) throw new ApiError("", 404);
      v = await api<View>(`/w/${known}`);
    } catch (e) {
      if ((e as ApiError).status !== 404) { setError((e as Error).message); return; }
      if (asked !== null && !fresh) {
        setError("This sandbox link is invalid or has expired. Ask for a new link from the main screen");
        return;
      }
      v = await api<View>("/worlds", true);
    }
    if (asked && asked !== v.id) history.replaceState(null, "", location.pathname);
    id.current = v.id;
    store.set(KEY, v.id);
    setView(v);
    setError("");
  }, []);

  useEffect(() => { load().catch((e) => setError(e.message)); }, [load]);
  useEffect(() => {
    if (!poll) return;
    const t = setInterval(() => {
      if (!document.hidden && !working.current && id.current)
        api<View>(`/w/${id.current}`).then((v) => { if (!working.current && v.id === id.current) setView(v); }, () => {});
    }, poll);
    return () => clearInterval(t);
  }, [poll]);

  /** Runs one action in this sandbox and shows the new state. Returns null if it was refused. */
  const act = useCallback(async <T = View>(path: string, body: object | true = true): Promise<T | null> => {
    working.current = true;
    setBusy(true);
    setError("");
    try {
      const r = await api<T & { view?: View; entries?: unknown }>(`/w/${id.current}/${path}`, body);
      setView(r.view ?? (r.entries ? (r as unknown as View) : await api<View>(`/w/${id.current}`)));
      return r;
    } catch (e) {
      setError((e as Error).message);
      api<View>(`/w/${id.current}`).then(setView, () => {});
      return null;
    } finally { working.current = false; setBusy(false); }
  }, []);
  return { view, error, busy, act, restart: () => load(true).catch((e) => setError(e.message)), setError };
}

export const clock = (t: number | null | undefined) =>
  t ? new Date(t * 1000).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }) : "not yet";
export const day = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
export const brief = (h: string) => `${h.slice(0, 8)}…${h.slice(-6)}`;
export const NAMES: Record<string, string> = {
  district: "District", taluka: "Taluka", village: "Village", survey: "Survey number", area: "Area (hectares)", owner: "Owner", crop: "Crop", remarks: "Remarks",
  reference: "Reference", applicant: "Applicant", subject: "Subject", application: "Application", reply: "Reply", kind: "Certificate", holder: "Holder", details: "Details", issue_date: "Issue date",
};
export const TYPES: Record<string, string> = { land: "7/12 land extract", rti_application: "RTI application", rti_reply: "RTI reply", certificate: "Certificate", key_event: "Officer key" };

/** The keys this device trusts. Saved on first use, so later answers from the server cannot swap them. */
export async function loadTrust(replace = false): Promise<{ trust: Trust; changed: boolean }> {
  const saved = replace ? null : store.get("btl-trust");
  let live: Trust | null = null;
  try { live = await api<Trust>("/trust"); } catch { /* offline: use the saved keys */ }
  if (saved !== null) {
    const trust = JSON.parse(saved);
    if (!usableTrust(trust)) throw new Error("Saved verification keys are damaged.");
    return { trust, changed: !!live && JSON.stringify(live) !== saved };
  }
  if (!usableTrust(live)) throw new Error("no keys");
  store.set("btl-trust", JSON.stringify(live));
  return { trust: live, changed: false };
}
export type { LatestAnswer, Trust };
