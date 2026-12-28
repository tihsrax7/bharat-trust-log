"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";

prepareZXingModule({ overrides: { locateFile: (file: string) => `/scan/${file}` } });
const OPTIONS = { formats: ["QRCode" as const], tryHarder: true, maxNumberOfSymbols: 1 };

type Text = { scan: string; photo: string; stop: string; point: string; noCamera: string; noCode: string };

/** Reads raw bytes from a QR code. The codes hold binary data, so ordinary camera apps cannot read them. */
export function Scanner({ onData, t }: { onData: (data: Uint8Array) => void; t: Text }) {
  const [on, setOn] = useState(false);
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const done = useRef(onData);
  done.current = onData;

  useEffect(() => {
    if (!on) return;
    let live = true, stream: MediaStream | undefined;
    const canvas = document.createElement("canvas");
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } } });
      } catch { if (live) { setError(t.noCamera); setOn(false); } return; }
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
  }, [on, t.noCamera]);

  const photo = useCallback(async (file: File | undefined) => {
    if (!file) return;
    setError("");
    const [hit] = await readBarcodes(file, OPTIONS).catch(() => []);
    if (hit?.isValid) done.current(hit.bytes); else setError(t.noCode);
  }, [t.noCode]);

  return (
    <div className="stack">
      {on && <div className="finder"><video ref={video} playsInline muted /><p>{t.point}</p></div>}
      <div className={on ? "row" : "row scanbox"}>
        {!on && <svg viewBox="0 0 136 92" width="136" height="92" aria-hidden="true">
          <g className="block green"><path className="left" d="M2 46L68 79v11L2 57Z" /><path className="right" d="M134 46L68 79v11l66-33Z" /><path className="face" d="M68 13l66 33-66 33L2 46Z" /></g>
          <g className="block live"><path className="left" d="M35 29l33 17v17L35 46Z" /><path className="right" d="M101 29L68 46v17l33-17Z" /><path className="face" d="M68 12l33 17-33 17-33-17Z" /></g>
        </svg>}
        <button className="btn main" onClick={() => { setError(""); setOn(!on); }}>{on ? t.stop : t.scan}</button>
        <label className="btn">{t.photo}<input type="file" accept="image/*" hidden onChange={(e) => { photo(e.target.files?.[0]); e.target.value = ""; }} /></label>
      </div>
      {error && <p className="note bad" role="alert">{error}</p>}
    </div>
  );
}
