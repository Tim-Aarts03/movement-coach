// The visitor's data: kept in this browser only, and checked when a backup is loaded.

import { addDays, emptyState } from "./engine.js";
import { exercise } from "./exercises.js";
import { GOALS } from "./strength.js";
import { DIVISIONS } from "./hyrox.js";
import { t } from "./i18n.js";

const KEY = "loopcoach";
const DRAFT = "loopcoach-draft";
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (v) => typeof v === "string" && DAY.test(v) && !Number.isNaN(Date.parse(v));
const num = (v, min, max) => (typeof v === "number" && v >= min && v <= max ? v : null);
const days = (list) => (Array.isArray(list) ? [...new Set(list.filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))] : []);

const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const known = (id) => typeof id === "string" && Boolean(exercise(id));

function cleanStrength(s) {
  if (!s || !days(s.days).length || !isDay(s.startedOn)) return null;
  return {
    startedOn: s.startedOn,
    goal: Object.hasOwn(GOALS, s.goal) ? s.goal : "fit",
    days: days(s.days),
    minutes: [30, 45, 60, 75, 90].includes(s.minutes) ? s.minutes : 60,
    exercises: (Array.isArray(s.exercises) ? s.exercises : [])
      .filter((e) => known(e?.id) && whole(e.reps, 1, 100))
      .map((e) => ({ id: e.id, weight: num(e.weight, 0, 500), reps: e.reps })),
    ...(s.goal === "hyrox" && Object.hasOwn(DIVISIONS, s.hyrox?.division) && {
      hyrox: { division: s.hyrox.division, sled: s.hyrox.sled === true, ski: s.hyrox.ski === true, row: s.hyrox.row === true },
    }),
  };
}
// Hyrox stations go up to 1000 metres; exercises up to 100 repetitions.
const most = (id) => (exercise(id).unit ? 2000 : 100);

function cleanLift(lift) {
  if (!isDay(lift?.day) || !["full", "upper", "lower", "hyrox"].includes(lift.type) || !Array.isArray(lift.items)) return null;
  const items = lift.items
    .filter((i) => known(i?.id) && whole(i.sets, 1, 10) && [i.reps, i.target, i.lo, i.hi].every((v) => whole(v, 1, most(i.id))))
    .map((i) => {
      const item = { id: i.id, sets: i.sets, weight: num(i.weight, 0, 500), reps: i.reps, target: i.target, lo: i.lo, hi: i.hi };
      if (i.light === true) item.light = true;
      if (i.back === true) item.back = true;
      if (i.extra === true) item.extra = true;
      return item;
    });
  if (!items.length) return null;
  const entry = { day: lift.day, type: lift.type, items };
  if (lift.easy === true) entry.easy = true;
  if (lift.hard === true) entry.hard = true;
  if (lift.rated === true) entry.rated = true;
  if (num(lift.time_s, 60, 36_000)) entry.time_s = lift.time_s;
  return entry;
}

/** Copies only known fields with valid values, so a broken or tampered backup cannot do harm. */
export function cleanState(data) {
  const p = data?.profile;
  if (!p || !Array.isArray(data.runs) || !isDay(data.startedOn) || !(days(p.runDays).length || cleanStrength(data.strength))) {
    throw new Error(t`Dit is geen back-up van Movement Coach.`);
  }
  const state = emptyState(data.startedOn);
  const race = p.race && num(p.race.km, 1, 100) && num(p.race.time_s, 120, 86400) && isDay(p.race.day)
    ? { km: p.race.km, time_s: p.race.time_s, day: p.race.day }
    : null;
  state.profile = {
    goal: ["fit", "10k", "half", "marathon", "hyrox"].includes(p.goal) ? p.goal : "fit",
    goalDate: isDay(p.goalDate) ? p.goalDate : null,
    runDays: days(p.runDays),
    longDay: num(p.longDay, 1, 7),
    qualityDay: num(p.qualityDay, 1, 7),
    gymDays: days(p.gymDays),
    maxHr: num(p.maxHr, 100, 230),
    race,
  };
  state.runs = data.runs
    .filter((r) => r && isDay(r.day) && num(r.km, 0.1, 300) && num(r.time_s, 30, 200_000))
    .map((r) => {
      const run = { day: r.day, km: r.km, time_s: r.time_s, hr: num(r.hr, 40, 230), source: ["strava", "garmin", "estimate"].includes(r.source) ? r.source : "log" };
      if (num(r.feel, 1, 5)) run.feel = r.feel;
      if (r.pain === true) run.pain = true;
      if (Number.isInteger(r.step) && r.step >= 0 && r.step <= 9) run.step = r.step;
      if (["easy", "long", "quality", "walkrun", "race", "rest"].includes(r.plannedType)) run.plannedType = r.plannedType;
      return run;
    })
    .sort((a, b) => a.day.localeCompare(b.day));
  for (const [day, value] of Object.entries(data.checkins ?? {})) {
    if (isDay(day) && ["heavy", "time", "pain", "sick"].includes(value)) state.checkins[day] = value;
  }
  state.painClearedOn = isDay(data.painClearedOn) ? data.painClearedOn : null;
  state.strength = cleanStrength(data.strength);
  state.lifts = (Array.isArray(data.lifts) ? data.lifts : []).map(cleanLift).filter(Boolean).sort((a, b) => a.day.localeCompare(b.day));
  for (const [id, day] of Object.entries(data.sore ?? {})) if (known(id) && isDay(day)) state.sore[id] = day;
  state.liftAnswered = isDay(data.liftAnswered) ? data.liftAnswered : null;
  const paused = cleanStrength(data.paused?.strength);
  const runDays = days(data.paused?.runDays);
  if (paused && !state.strength) state.paused = { strength: paused };
  else if (runDays.length && !state.profile.runDays.length) state.paused = { runDays };
  return state;
}

/**
 * Keeps one of the two sports. The other one's schedule is set aside, not thrown away,
 * so `resume` brings it back in one tap; the logged runs and workouts stay as they are.
 */
export function focusOn(state, sport) {
  if (!state.strength || !state.profile.runDays.length) return state;
  const next = structuredClone(state);
  if (sport === "running") {
    next.paused = { strength: next.strength };
    next.strength = null;
    next.profile.gymDays = [];
  } else {
    next.paused = { runDays: next.profile.runDays };
    next.profile.runDays = [];
  }
  return next;
}

/** Brings back the sport `focusOn` set aside. */
export function resume(state) {
  if (!state.paused) return state;
  const next = structuredClone(state);
  const { strength, runDays } = next.paused;
  delete next.paused;
  if (strength) {
    next.strength = strength;
    next.profile.gymDays = strength.days;
  }
  if (runDays) next.profile.runDays = runDays;
  return next;
}

export function load() {
  try {
    const text = localStorage.getItem(KEY);
    return text ? cleanState(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}

export function save(state) {
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function clear() {
  localStorage.removeItem(KEY);
  clearDraft();
}

/** What someone ticked or changed during a workout that is not saved yet. */
export function loadDraft(day) {
  const draft = { done: [], edits: {}, extra: [] };
  try {
    const data = JSON.parse(localStorage.getItem(DRAFT));
    if (data.day !== day) return draft;
    draft.done = data.done.filter(known);
    for (const [id, e] of Object.entries(data.edits)) {
      if (!known(id)) continue;
      draft.edits[id] = { skip: e.skip === true, sore: e.sore === true };
      if (num(e.weight, 0, 500) !== null) draft.edits[id].weight = e.weight;
      if (whole(e.reps, 1, most(id))) draft.edits[id].reps = e.reps;
    }
    draft.extra = (Array.isArray(data.extra) ? data.extra : [])
      .filter((e) => known(e?.id) && whole(e.sets, 1, 10) && num(e.weight, 0, 500) !== null && whole(e.reps, 1, 100))
      .map((e) => ({ id: e.id, sets: e.sets, weight: e.weight, reps: e.reps }));
  } catch { /* nothing saved yet */ }
  return draft;
}
export function saveDraft(day, draft) {
  try {
    localStorage.setItem(DRAFT, JSON.stringify({ day, ...draft }));
  } catch { /* private mode: the ticks only last as long as the page */ }
}
export function clearDraft() {
  localStorage.removeItem(DRAFT);
}

/** Four typical weeks for someone who enters averages instead of a Strava export. */
export function estimateRuns({ perWeek, km, time_s, lastDay }) {
  const runs = [];
  for (let week = 0; week < 4; week++) {
    for (let i = 0; i < perWeek; i++) {
      runs.push({ day: addDays(lastDay, -7 * week - Math.floor((i * 7) / perWeek)), km, time_s, hr: null, source: "estimate" });
    }
  }
  return runs.sort((a, b) => a.day.localeCompare(b.day));
}
