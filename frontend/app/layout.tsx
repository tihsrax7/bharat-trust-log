import "./globals.css";
import "./overview.css";
import "./workspaces.css";
import "./product.css";
import type { Metadata, Viewport } from "next";
import { Top } from "@/components/Top";

export const metadata: Metadata = {
  title: { default: "Bharat Trust Log", template: "%s · Bharat Trust Log" },
  description: "A public log for government records. If an office changes a land record, an independent auditor can show what was first logged. Synthetic data only.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon-192.png" },
};
export const viewport: Viewport = { themeColor: "#f8f9f7" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Top />
        <main id="main" className="wrap" tabIndex={-1}>{children}</main>
      </body>
    </html>
  );
}
