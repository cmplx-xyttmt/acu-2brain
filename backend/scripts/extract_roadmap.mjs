/**
 * One-off extractor: reads dist-sys-interview-prep/roadmap.html, evaluates
 * its data arrays in a sandbox, replays renderSchedule's distribution
 * algorithm, and emits backend/core/fixtures/prep_plan.json with the full
 * month → week → day → task tree (dates + urls), plus per-month thematic
 * tasks that aren't covered by the weekly schedule.
 *
 * Usage: node scripts/extract_roadmap.mjs ../../dist-sys-interview-prep/roadmap.html
 */

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(process.argv[2] ?? "../../dist-sys-interview-prep/roadmap.html", "utf8");
const SHIFT_DAYS = Number(process.argv[3] ?? 0); // shift the whole plan (keeps weekdays aligned in 7-day steps)

// slice the main <script>: from 'use strict' up to (not including) the DOM
// wiring that starts at the first document.addEventListener
const start = src.indexOf("'use strict'");
const end = src.indexOf("document.addEventListener('change'");
if (start < 0 || end < 0) throw new Error("expected markers not found in roadmap.html");
const code = src.slice(start, end);

// sandbox with just enough environment for the data + helper definitions
const sandbox = {
  localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  location: { reload: () => {} },
  confirm: () => false,
  document: { getElementById: () => null, querySelectorAll: () => [], createElement: () => ({}) },
  console,
};
vm.createContext(sandbox);
// AUTO (+ monthProbIds) is defined after the cut, in the timeline section
const autoStart = src.indexOf("const monthProbIds");
const autoEnd = src.indexOf("const taskDone");
if (autoStart < 0 || autoEnd < 0) throw new Error("AUTO block markers not found");
// consts are script-scoped in a vm — collect what we need explicitly
let collected;
sandbox.__collect = (x) => (collected = x);
vm.runInContext(
  code +
    "\n" +
    src.slice(autoStart, autoEnd) +
    "\n;__collect({DSA_GROUPS,DDIA_CH,GLOMERS,DESIGNS,MOCKS,COURSE,COURSE_URL,MONTHS,AUTO,LC,HI,distribute});",
  sandbox,
);
// helpers defined after the cut — reimplemented here (verbatim semantics)
const DAY_MS = 864e5;
const fmtD = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
const shift = (iso) => new Date(new Date(iso).getTime() + SHIFT_DAYS * DAY_MS);
const monthWeeks = (m) => {
  const out = [];
  let d = shift(m.start);
  const endD = shift(m.end);
  while (d <= endD) {
    out.push(new Date(d));
    d = new Date(d.getTime() + 7 * DAY_MS);
  }
  return out;
};

const { DSA_GROUPS, DDIA_CH, GLOMERS, DESIGNS, MOCKS, COURSE, COURSE_URL, MONTHS, AUTO, LC, HI, distribute } =
  collected;
if (!MONTHS || !distribute) throw new Error("data consts missing from sandbox");

const ymd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dayDate = (wk, offset) => new Date(wk.getTime() + offset * DAY_MS);

const months = MONTHS.map((m, mi) => {
  const mNum = mi + 1;
  const weeks = monthWeeks(m);
  const probs = DSA_GROUPS.filter((g) => g.month === mNum).flatMap((g) =>
    g.items.map((it) => ({ name: `${g.g}: ${it[0]}`, url: LC(it[1]) })),
  );
  const chaps = DDIA_CH.filter((c) => c[2] === mNum);
  const gloms = GLOMERS.filter((g) => g[3] === mNum);
  const dsgn = DESIGNS.filter((d) => d[2] === mNum)
    .map((d) => ({ name: "Design: " + d[1], url: HI }))
    .concat(MOCKS.filter((x) => x[2] === mNum).map((x) => ({ name: x[1], url: "" })));

  const wProbs = distribute(probs, weeks.length);
  const wChaps = distribute(chaps, weeks.length);
  const wGloms = distribute(gloms, weeks.length);
  const wDsgn = distribute(dsgn, weeks.length);

  const weekNodes = weeks.map((wk, wi) => {
    const wkEnd = new Date(wk.getTime() + 6 * DAY_MS);
    const courseDay = shift("2026-07-20");
    const courseWeek = wk <= courseDay && courseDay <= wkEnd;
    const [mon, wed, fri] = distribute(wProbs[wi], 3);
    const probTasks = (arr) =>
      arr.length
        ? arr.map((p) => ({ title: p.name, url: p.url }))
        : [{ title: "Re-solve previously-failed problems", url: "" }];

    const days = [];
    const day = (offset, label, tasks) => {
      if (!tasks.length) return;
      const date = dayDate(wk, offset);
      days.push({ title: `${label} ${fmtD(date)}`, date: ymd(date), tasks });
    };

    day(0, "Mon", [...probTasks(mon), ...(courseWeek ? [{ title: COURSE[0][1], url: COURSE_URL }] : [])]);
    day(1, "Tue", [
      ...(wChaps[wi].length
        ? wChaps[wi].map((c) => ({ title: `DDIA Ch.${c[0]} — ${c[1]}`, url: "" }))
        : [{ title: "DDIA: continue / review notes", url: "" }]),
      ...(courseWeek ? [{ title: COURSE[1][1], url: COURSE_URL }] : []),
    ]);
    day(2, "Wed", [...probTasks(wed), ...(courseWeek ? [{ title: COURSE[2][1], url: COURSE_URL }] : [])]);
    const thu = [];
    if (mNum === 1 && wi === 0)
      thu.push({ title: "Set up Maelstrom (document in glomers/README.md)", url: "https://github.com/jepsen-io/maelstrom" });
    wGloms[wi].forEach((g) => {
      thu.push({ title: `Glomers ${g[1]} — Python`, url: g[2] });
      thu.push({ title: `Glomers ${g[1]} — Go`, url: g[2] });
    });
    if (mNum === 1 && wi < 2)
      thu.push({ title: wi === 0 ? "Tour of Go (first half)" : "Effective Go + Exercism exercises", url: "https://go.dev/tour/" });
    if (!thu.length) thu.push({ title: "Go practice / Glomers overflow", url: "" });
    if (courseWeek) thu.push({ title: COURSE[3][1], url: COURSE_URL });
    day(3, "Thu", thu);
    day(4, "Fri", [...probTasks(fri), ...(courseWeek ? [{ title: COURSE[4][1], url: COURSE_URL }] : [])]);
    day(5, "Sat", wDsgn[wi].length
      ? wDsgn[wi].map((d) => ({ title: d.name, url: d.url }))
      : [{ title: "Design practice / Glomers overflow / exploration", url: "" }]);
    day(6, "Sun", [{ title: "Behavioral 30 min · weekly review · export backup · plan next week", url: "" }]);

    return { title: `Week of ${fmtD(wk)} – ${fmtD(wkEnd)}`, date: ymd(wkEnd), days };
  });

  // month tasks NOT derived from scheduled items (stories, resume, retros…)
  const thematic = m.tasks.filter(([id]) => !AUTO[id]).map(([, txt]) => ({ title: txt }));

  return { title: m.name, start: ymd(shift(m.start)), end: ymd(shift(m.end)), weeks: weekNodes, thematic };
});

mkdirSync("core/fixtures", { recursive: true });
writeFileSync("core/fixtures/prep_plan.json", JSON.stringify({ source: "dist-sys-interview-prep/roadmap.html", months }, null, 1));
const nTasks = months.flatMap((m) => m.weeks.flatMap((w) => w.days.flatMap((d) => d.tasks))).length;
console.log(`months: ${months.length}, weeks: ${months.reduce((a, m) => a + m.weeks.length, 0)}, day-tasks: ${nTasks}, thematic: ${months.reduce((a, m) => a + m.thematic.length, 0)}`);
