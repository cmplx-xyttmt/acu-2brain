import type { Metadata } from "next";
import "./globals.css";

import Organics from "@/components/organics";
import SiteNav from "@/components/site-nav";
import SwRegister from "@/components/sw-register";

// System font stacks for now (design-system.md §3 — webfont choice still open),
// so no next/font setup yet; the stacks live in globals.css @theme.

export const metadata: Metadata = {
  title: "2brain",
  description: "A second brain that trains the first one.",
};

// Runs synchronously before anything paints: saved choice wins, otherwise
// follow the OS. Keeping it inline (not a component) is what prevents the
// flash-of-wrong-theme.
const themeBoot = `try{var t=localStorage.getItem("tb_theme");var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;if(d)document.documentElement.classList.add("dark")}catch(e){}`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: the boot script may add .dark before React
    // hydrates <html>, and that mismatch is intentional
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body className="min-h-full flex flex-col">
        <script dangerouslySetInnerHTML={{ __html: themeBoot }} />
        <SwRegister />
        <Organics />
        <SiteNav />
        {children}
      </body>
    </html>
  );
}
