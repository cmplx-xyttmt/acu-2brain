// Thin route shim. The real screen lives in src/screens/ because
// Tailwind v4's source scanner skips bracket directories ([id] is a
// glob character class) — classes defined only in files under them are
// silently never generated. Keeping UI out of the router tree also
// lets other shells (Tauri desktop, Phase 1) import the same screens.
export { default } from "@/screens/interest-detail";
