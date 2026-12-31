"use client";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

export function PhoneCode({ path, title, about }: { path: string; title: string; about: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => { QRCode.toString(location.origin + path, { type: "svg", margin: 4, color: { dark: "#112d2bff" } }).then(setSrc); }, [path]);
  return (
    <div className="stack">
      <h3>{title}</h3>
      <p className="small soft">{about}</p>
      <div className="qr" role="img" aria-label={`QR code: ${title}`} dangerouslySetInnerHTML={{ __html: src }} />
      <a className="btn small-btn" href={path}>Open on this device</a>
    </div>
  );
}
