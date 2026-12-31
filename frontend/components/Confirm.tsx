"use client";
import { useEffect, useRef } from "react";

/** A real dialog: focus moves in, Escape closes, focus returns to the button that opened it. */
export function Confirm({ open, title, children, yes, primary, onYes, onClose }: { open: boolean; title: string; children: React.ReactNode; yes: string; primary?: boolean; onYes: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="confirm-title">
      <div className="stack">
        <h2 id="confirm-title">{title}</h2>
        {children}
        <div className="row">
          <button className="btn" onClick={onClose} autoFocus>Cancel</button>
          <button className={primary ? "btn primary" : "btn warn"} onClick={() => { onClose(); onYes(); }}>{yes}</button>
        </div>
      </div>
    </dialog>
  );
}
