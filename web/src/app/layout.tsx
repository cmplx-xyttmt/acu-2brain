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

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <SwRegister />
        <Organics />
        <SiteNav />
        {children}
      </body>
    </html>
  );
}
