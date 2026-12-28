"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const LINKS = [["/", "Live demo"], ["/office/", "Office desk"], ["/verify/", "Citizen check"], ["/registrar/", "Registrar"], ["/auditor/", "Auditor"], ["/tests/", "Attack tests"]];

export function Top() {
  const path = usePathname();
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return (
    <header className="top">
      <Link href="/" className="brand">Bharat Trust Log</Link>
      <nav aria-label="Main">
        {LINKS.map(([href, name]) => <Link key={href} href={href} aria-current={path === href ? "page" : undefined}>{name}</Link>)}
      </nav>
    </header>
  );
}
