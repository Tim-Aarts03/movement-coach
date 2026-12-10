// Recovery estimates for the progress pages: a battery for running and a colour per muscle group for strength.
// Display only: the plan already adapts to what was really done.
// No study gives a "battery percentage"; studies give recovery in hours. The hours below follow:
// - Morán-Navarro 2017 (Eur J Appl Physiol): sets to failure slow recovery by 24–48 h.
// - Doma, Schumann & Leicht 2017: heavy leg training blunts easy running for about 48 h.
// - Long runs of 90–120 min deplete muscle glycogen strongly (Burke et al.), so 48–72 h.
// The exact costs per session type are our own estimate within those ranges.

import { exercise } from "./exercises.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** A day log has no time of day: we count every session as ending at noon. */
export const sessionEnd = (day) => new Date(day + "T12:00:00").getTime();

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// ---------- running battery ----------

/** What one run costs: share of the battery (0–100) and hours until that share is back. */
export function runCost(run, maxHr = null) {
  const minutes = run.time_s / 60;
  const hard = run.hr && maxHr && run.hr / maxHr >= 0.85;
  let kind = "easy";
  if (run.plannedType === "race") kind = "race";
  else if (run.plannedType === "quality" || hard) kind = "quality";
  else if (run.plannedType === "long" || minutes >= 75) kind = "long";
  let cost;
  let hours;
  if (kind === "race") {
    [cost, hours] = run.km >= 40 ? [100, 168] : run.km >= 20 ? [75, 84] : run.km >= 9 ? [55, 48] : [40, 36];
  } else if (kind === "quality") {
    cost = clamp(35 + minutes * 0.2, 40, 55);
    hours = clamp(24 + minutes * 0.3, 24, 48);
  } else if (kind === "long") {
    cost = clamp(30 + minutes * 0.25, 50, 75);
    hours = clamp(minutes * 0.5, 48, 96);
  } else {
    cost = clamp(10 + minutes * 0.2, 10, 25);
    hours = clamp(12 + minutes * 0.25, 12, 30);
    if (run.plannedType === "walkrun") cost *= 0.7;
  }
  // How it felt shifts the estimate a little: a run that felt very heavy took more out of you.
  const feel = { 1: [1.2, 1.25], 2: [1.1, 1.1], 5: [0.9, 0.9] }[run.feel] ?? [1, 1];
  return { kind, cost: Math.min(100, cost * feel[0]), hours: hours * feel[1] };
}

const LEG_MUSCLES = ["benen voor", "benen achter", "billen"];

/** What a gym workout takes from the running battery: only heavy leg work counts (Doma 2017). */
export function liftCost(lift) {
  if (lift.type === "hyrox") return { kind: "hyrox", cost: 40, hours: 36 };
  const legSets = lift.items
    .filter((i) => !i.light && exercise(i.id)?.main.some((m) => LEG_MUSCLES.includes(m)))
    .reduce((n, i) => n + i.sets, 0);
  if (!legSets) return null;
  if (legSets < 4) return { kind: "legs", cost: 15, hours: 24 };
  return { kind: "legs", cost: lift.hard ? 35 : 30, hours: 48 };
}

/**
 * Battery now (0–100) and when it is full again. Every session takes its cost at noon of its day,
 * which comes back evenly over its hours; sessions close together add up.
 */
export function battery(state, now) {
  const sessions = [
    ...state.runs.filter((r) => r.source !== "estimate").map((r) => ({ day: r.day, ...runCost(r, state.profile.maxHr) })),
    ...state.lifts.map((l) => ({ day: l.day, ...liftCost(l) })).filter((s) => s.cost),
  ];
  let used = 0;
  let fullAt = null;
  const draining = [];
  for (const s of sessions) {
    const end = Math.min(sessionEnd(s.day), now);
    const back = end + s.hours * HOUR;
    if (back <= now) continue;
    const left = s.cost * (1 - (now - end) / (s.hours * HOUR));
    used += left;
    fullAt = Math.max(fullAt ?? 0, back);
    draining.push({ day: s.day, kind: s.kind, left: Math.round(left) });
  }
  return { percent: Math.round(clamp(100 - used, 0, 100)), fullAt, draining: draining.sort((a, b) => b.day.localeCompare(a.day)) };
}

// ---------- muscle figure ----------

export const MUSCLE_GROUPS = [
  "borst", "schouders", "rug", "biceps", "triceps", "onderarmen", "buik",
  "onderrug", "billen", "benen voor", "benen achter", "binnenbenen", "kuiten",
];
const SMALL = ["biceps", "triceps", "onderarmen", "kuiten", "buik"];
/** After this many days without training a muscle group turns grey. */
export const GREY_AFTER_DAYS = 14;

// Hyrox stations have no muscles in the exercise list; own estimate of what each one loads most.
const STATION_MUSCLES = {
  skierg: ["rug", "schouders", "triceps", "buik"],
  sledpush: ["benen voor", "billen", "kuiten"],
  sledpull: ["rug", "biceps", "benen achter"],
  bbj: ["benen voor", "billen", "borst"],
  rowing: ["rug", "benen voor", "biceps"],
  farmers: ["onderarmen", "rug", "buik"],
  sandbaglunge: ["benen voor", "billen"],
  wallball: ["benen voor", "billen", "schouders"],
  ropepull: ["rug", "biceps"],
  kbswings: ["billen", "benen achter", "onderrug"],
};

/** Sets per muscle group in one workout (main = full set, help = half), and whether it went near failure. */
function loadPerMuscle(lift) {
  const load = {};
  for (const item of lift.items) {
    const x = exercise(item.id);
    if (!x) continue;
    const near = lift.hard || item.reps < item.target;
    const add = (m, sets) => {
      load[m] ??= { sets: 0, near: false };
      load[m].sets += sets;
      load[m].near ||= near;
    };
    if (x.pattern === "station") for (const m of STATION_MUSCLES[x.id] ?? []) add(m, item.sets);
    else {
      for (const m of x.main) add(m, item.sets);
      for (const m of x.help) add(m, item.sets / 2);
    }
  }
  return load;
}

/** Hours until a muscle group is ready again after one workout: 48 h normally, 72 h near failure, less for little work. */
export function muscleHours(muscle, { sets, near }) {
  let hours = sets <= 2 ? 24 : 48;
  if (near) hours += 24;
  if (SMALL.includes(muscle)) hours = Math.max(24, hours - 12);
  return hours;
}

/**
 * Per muscle group: status red (just trained hard), orange (recovering), green (ready) or grey
 * (not trained for 14 days, or never), with the moment it is ready and the last training day.
 */
export function muscleStatus(state, now) {
  const result = Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, { status: "grey", readyAt: null, lastDay: null }]));
  for (const lift of state.lifts) {
    const end = Math.min(sessionEnd(lift.day), now);
    for (const [m, load] of Object.entries(loadPerMuscle(lift))) {
      const r = result[m];
      if (!r) continue;
      if (!r.lastDay || lift.day > r.lastDay) r.lastDay = lift.day;
      const hours = muscleHours(m, load);
      const readyAt = end + hours * HOUR;
      if (readyAt <= now) continue;
      // Red only for heavy work (3+ sets, or near failure). Light work (2 sets or less, reps in reserve) stays orange,
      // so a red muscle is never "ready tomorrow".
      const size = load.near || load.sets >= 3 ? 1 : 0.45;
      const fatigue = size * (1 - (now - end) / (hours * HOUR));
      if (fatigue > (r.fatigue ?? 0)) r.fatigue = fatigue;
      r.readyAt = Math.max(r.readyAt ?? 0, readyAt);
    }
  }
  for (const r of Object.values(result)) {
    if (r.fatigue) r.status = r.fatigue >= 0.5 ? "red" : "orange";
    else if (r.lastDay && now - sessionEnd(r.lastDay) < GREY_AFTER_DAYS * DAY) r.status = "green";
    if (r.status === "green" || r.status === "grey") r.readyAt = null;
    delete r.fatigue;
  }
  return result;
}
