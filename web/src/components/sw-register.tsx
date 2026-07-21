"use client";

import { useEffect } from "react";

/** Registers the service worker (PWA shell). Silent no-op where unsupported. */
export default function SwRegister() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);
  return null;
}
