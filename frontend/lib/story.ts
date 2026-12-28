"use client";
import type { Finding, View } from "./api";
import { store } from "./api";

export type Stage = "issue" | "change" | "detect" | "correct" | "done";
export const RESTORABLE = ["changed", "missing", "unlogged"];
/** The finding to lead with: a changed row first, then a missing one, then the rest. */
export const leading = (f: Finding[]) => f.find((x) => x.kind === "changed") ?? f.find((x) => x.kind === "missing") ?? f[0];

export function stageOf(view: View, reviewing: boolean, again: boolean): Stage {
  const newest = view.story?.history.at(-1);
  if (!newest) return "issue";
  if (reviewing) return "correct";
  if (view.findings.length) return "detect";
  return newest.version > 1 && !again ? "done" : "change";
}

/** What this browser saw go wrong, kept so the finished story can still show it. It is never a signed version. */
export type Incident = { record: string; field: string; logged: string; now: string; at: number };
export const readIncident = (world: string): Incident | null => {
  try { return JSON.parse(store.get(`btl-incident-${world}`) ?? "null"); } catch { return null; }
};
export const saveIncident = (world: string, i: Incident) => store.set(`btl-incident-${world}`, JSON.stringify(i));

/** Reads an area typed in Latin or Devanagari digits, for the live preview only. The server validates the real value. */
export const toNumber = (s: string) => {
  const latin = s.trim().replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x0966));
  return /^\d+(\.\d+)?$/.test(latin) ? Number(latin) : NaN;
};
export const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n).toFixed(2)}`;
