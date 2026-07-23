"use client";

import { useEffect, useState } from "react";

/**
 * Light/dark toggle. The class on <html> is set before paint by the inline
 * script in layout.tsx (no flash of the wrong theme); this button just
 * flips it and persists the choice. Until the user chooses, we follow
 * prefers-color-scheme.
 */
export default function ThemeToggle() {
  // initialized from the DOM (the boot script has already decided)
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("tb_theme", next ? "dark" : "light");
  }

  return (
    <button
      onClick={toggle}
      title={dark ? "switch to light mode" : "switch to dark mode"}
      aria-label="toggle dark mode"
      className="grid size-7 place-items-center rounded-full font-mono text-[0.8rem] text-muted hover:bg-rule hover:text-heading"
    >
      {dark ? "☀" : "☾"}
    </button>
  );
}
