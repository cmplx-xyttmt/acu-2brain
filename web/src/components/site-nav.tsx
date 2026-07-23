"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import ThemeToggle from "@/components/theme-toggle";

const TABS = [
  { href: "/", label: "Home" },
  { href: "/interests", label: "Interests" },
  { href: "/journeys", label: "Journeys" },
  { href: "/search", label: "Search" },
] as const;

export default function SiteNav() {
  const pathname = usePathname();
  if (pathname === "/login") return null;

  return (
    <nav className="glass rounded-full! sticky top-3 z-40 mx-auto mt-3 flex w-fit items-center gap-1 px-2 py-1.5">
      <span className="font-serif px-3 text-sm font-semibold text-heading">2brain</span>
      {TABS.map((t) => {
        const active = t.href === "/" ? pathname === "/" : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`rounded-full px-3.5 py-1.5 font-mono text-[0.72rem] ${
              active ? "gel-green" : "text-muted hover:bg-rule hover:text-heading"
            }`}
          >
            {t.label}
          </Link>
        );
      })}
      <ThemeToggle />
    </nav>
  );
}
