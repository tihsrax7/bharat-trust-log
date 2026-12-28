import "@fontsource-variable/anek-devanagari/standard.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { Top } from "@/components/Top";

export const metadata: Metadata = {
  title: "Bharat Trust Log",
  description: "A public log for government records. If an office changes a land record, an independent auditor can show what was first logged. Synthetic data only.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
};
export const viewport: Viewport = { themeColor: "#d9e7e3" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Top />
        <main>{children}</main>
      </body>
    </html>
  );
}
