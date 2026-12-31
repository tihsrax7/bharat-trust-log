"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";

prepareZXingModule({ overrides: { locateFile: (file: string) => `/scan/${file}` } });
const OPTIONS = { formats: ["QRCode" as const], tryHarder: true, maxNumberOfSymbols: 1 };

type Text = { scan: string; photo: string; stop: string; point: string; noCamera: string; noCode: string; noDevice: string; badFile: string; where: string; paperAlt: string };

/** Reads raw bytes from a QR code. The camera starts only after a tap. */
export function Scanner({ onData, t, art = true }: { onData: (data: Uint8Array) => void; t: Text; art?: boolean }) {
  const [on, setOn] = useState(false);
  const [error, setError] = useState<"" | "noCamera" | "noDevice" | "noCode" | "badFile">("");
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const done = useRef(onData);
  done.current = onData;

  useEffect(() => {
    if (!on) return;
    let live = true, stream: MediaStream | undefined;
    const canvas = document.createElement("canvas");
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } } });
      } catch (e) {
        if (live) { setError((e as Error).name === "NotFoundError" || !navigator.mediaDevices ? "noDevice" : "noCamera"); setOn(false); }
        return;
      }
      if (!live || !video.current) { stream.getTracks().forEach((x) => x.stop()); return; }
      video.current.srcObject = stream;
      await video.current.play().catch(() => {});
      while (live) {
        const v = video.current;
        if (v && v.videoWidth) {
          // Only the square the person can see, at full camera resolution: dense codes need the detail.
          const side = Math.min(v.videoWidth, v.videoHeight);
          canvas.width = canvas.height = side;
          const g = canvas.getContext("2d", { willReadFrequently: true })!;
          g.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, side, side);
          const [hit] = await readBarcodes(g.getImageData(0, 0, side, side), OPTIONS).catch(() => []);
          if (live && hit?.isValid) { navigator.vibrate?.(60); setOn(false); done.current(hit.bytes); return; }
        }
        await new Promise((r) => setTimeout(r, 120));
      }
    })();
    return () => { live = false; stream?.getTracks().forEach((x) => x.stop()); };
  }, [on]);

  const photo = useCallback(async (f: File | undefined) => {
    if (!f) return;
    setError("");
    if (f.type && !f.type.startsWith("image/")) { setError("badFile"); return; }
    const [hit] = await readBarcodes(f, OPTIONS).catch(() => []);
    if (hit?.isValid) done.current(hit.bytes); else setError("noCode");
  }, []);

  return (
    <div className="scanbox">
      {on && <div className="finder"><video ref={video} playsInline muted /><p>{t.point}</p></div>}
      {!on && art && <>
        <div className="scan-art"><svg viewBox="0 0 200 190" role="img" aria-label={t.paperAlt}>
          <path d="M22 8h132l24 24v150H22Z" fill="#fff" stroke="#112d2b" strokeWidth="2" /><path d="M154 8v24h24" fill="none" stroke="#112d2b" strokeWidth="2" />
          <path d="M40 40h86M40 56h118M40 72h104" stroke="#70857e" strokeWidth="4" /><path d="M40 90h122v26H40ZM40 103h122M92 90v26" fill="none" stroke="#d7dfd9" strokeWidth="2" />
          <rect x="34" y="126" width="48" height="48" fill="#e8f1ec" stroke="#006650" strokeWidth="3" strokeDasharray="8 4" />
          <path d="M40 132h12v12H40ZM64 132h12v12H64ZM40 156h12v12H40ZM58 150h6v6h-6ZM68 160h8v8h-8Z" fill="#112d2b" />
          <path d="M96 140h62M96 154h46" stroke="#d7dfd9" strokeWidth="4" />
        </svg></div>
        <p className="small soft">{t.where}</p>
      </>}
      <button type="button" className={`btn ${on ? "" : "primary"}`} onClick={() => { setError(""); setOn(!on); }}><Icon name="camera" size={22}/>{on ? t.stop : t.scan}</button>
      <button type="button" className="btn" onClick={() => file.current?.click()}><Icon name="upload"/>{t.photo}</button>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { photo(e.target.files?.[0]); e.target.value = ""; }} />
      {error && <p className="note bad" role="alert">{t[error]}</p>}
    </div>
  );
}
