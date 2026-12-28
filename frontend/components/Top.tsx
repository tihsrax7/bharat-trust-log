"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Mark } from "@/components/Mark";
import { store } from "@/lib/api";
import { NAV, type Lang } from "@/lib/words";

/** The citizen screen announces its language so the header speaks it too. */
export const LANG_EVENT = "btl-lang";
const trim = (p: string) => (p.length > 1 ? p.replace(/\/$/, "") : p);

export function Top() {
  const path = trim(usePathname());
  const [open, setOpen] = useState(false);
  const [lang, setLang] = useState<Lang>("en");
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const read = () => { const l = store.get("btl-lang") as Lang | null; if (l && NAV[l]) setLang(l); };
    read();
    addEventListener(LANG_EVENT, read);
    return () => removeEventListener(LANG_EVENT, read);
  }, []);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); button.current?.focus(); } };
    addEventListener("pointerdown", away); addEventListener("keydown", esc); addEventListener("focusin", away);
    return () => { removeEventListener("pointerdown", away); removeEventListener("keydown", esc); removeEventListener("focusin", away); };
  }, [open]);

  const t = NAV[path === "/verify" ? lang : "en"];
  const current = (p: string) => (path === p ? "page" as const : undefined);
  const spaces = [["/office", t.office, t.officeNote], ["/registrar", t.registrar, t.registrarNote], ["/auditor", t.auditor, t.auditorNote]];
  const item = ([href, name, note]: string[], cls = "") => (
    <li key={href} className={cls}><Link href={href === "/" ? "/" : `${href}/`} aria-current={current(href)} onClick={() => setOpen(false)}><b>{name}</b><span>{note}</span></Link></li>
  );
  return (
    <>
      <a className="skip" href="#main">{t.skip}</a>
      <header className="top">
        <nav className="wrap" aria-label={t.main}>
          <Link href="/" className="brand"><Mark /><span lang="en">Bharat Trust Log</span></Link>
          <span className="demo-tag">{t.demo}</span>
          <Link className="navlink desk-only" href="/" aria-current={current("/")}>{t.live}</Link>
          <Link className="navlink" href="/verify/" aria-current={current("/verify")}>{t.check}</Link>
          <div className="menu" ref={box}>
            <button ref={button} type="button" aria-expanded={open} aria-controls="menu" className={spaces.some(([h]) => h === path) ? "active" : ""} onClick={() => setOpen(!open)}>
              <span className="desk-only">{t.spaces}</span><span className="only-phone">{t.menu}</span><span aria-hidden="true">▾</span>
            </button>
            <ul id="menu" className="menu-panel" hidden={!open}>
              {item(["/", t.live, t.liveNote], "only-phone-li")}
              {spaces.map((s) => item(s))}
              {item(["/tests", t.tests, t.testsNote], "only-phone-li")}
            </ul>
          </div>
          <Link className="navlink desk-only" href="/tests/" aria-current={current("/tests")}>{t.tests}</Link>
        </nav>
      </header>
      <p className="demo-strip">{t.demo}</p>
    </>
  );
}
