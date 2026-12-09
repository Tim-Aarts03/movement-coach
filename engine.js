// Running coach rules: pure functions, no AI, no network, no storage.
// Shared by the website and its tests.
// Sources for the numbers: knowledge/running_principles.md

import { lang, t } from "./i18n.js";

const DAY_MS = 86_400_000;
export const MARATHON_KM = 42.195;
export const HALF_KM = 21.0975;
const SPIKE_LIMIT = 1.1;
const SPIKE_DAYS = 30;
const BREAK_DAYS = 10;
const RESTART_DAYS = 56;
const ZONE_PCT = [50, 60, 70, 80, 90, 100];
// Weekly km above which the coach stops adding volume (our own choice, not research).
const VOLUME_CEILING = { fit: 25, "10k": 40, half: 50, marathon: 65, hyrox: 40 };
// Weekly growth, normal and when the last runs felt good. Own choice; research sees more injuries above 20%.
const GROWTH = { fit: [1.07, 1.1], "10k": [1.07, 1.1], half: [1.07, 1.1], marathon: [1.1, 1.15], hyrox: [1.07, 1.1] };
// Distance per week before the race, last week first. Studies: 41 to 60% less, step by step.
// Hyrox: 60% then 80%, the hard session stays (own choice within the same studies).
const TAPER = { "10k": [0.5], half: [0.5, 0.7], marathon: [0.45, 0.6, 0.8], hyrox: [0.6, 0.8] };
// Longest long run while building up: half marathon 21 km (Fokkema 2020), marathon 32 km (coaching),
// Hyrox 16 km: twice the 8 km of running in the race (own choice; a good engine matters most, Brandt 2025).
const LONG_LIMIT = { half: 21, marathon: 32, hyrox: 16 };
// Below this longest run before the taper a warning follows (marathon: Fokkema 2020; half: own choice).
const ENOUGH_LONG = { half: { km: 16, minutes: 120 }, marathon: { km: 25, minutes: 165 } };
// Days of easy running after the race.
const RECOVERY_DAYS = { half: 7, marathon: 14, hyrox: 7 };

// Minutes run, minutes walk, repetitions. Own progression in the style of start-to-run schemes.
export const WALK_RUN_STEPS = [
  { run: 1, walk: 1.5, reps: 8 },
  { run: 1.5, walk: 1.5, reps: 8 },
  { run: 2, walk: 1.5, reps: 7 },
  { run: 3, walk: 1, reps: 6 },
  { run: 5, walk: 2, reps: 4 },
  { run: 8, walk: 2, reps: 3 },
  { run: 12, walk: 2, reps: 2 },
  { run: 15, walk: 1, reps: 2 },
  { run: 25, walk: 0, reps: 1 },
  { run: 30, walk: 0, reps: 1 },
];
const EXPERIENCED_STEP = 3;

// ---------- dates (always 'YYYY-MM-DD', computed in UTC so DST cannot shift a day) ----------

const ms = (iso) => Date.parse(iso + "T00:00:00Z");
export const addDays = (iso, n) => new Date(ms(iso) + n * DAY_MS).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((ms(to) - ms(from)) / DAY_MS);
export const weekday = (iso) => new Date(ms(iso)).getUTCDay() || 7; // Monday = 1
export const mondayOf = (iso) => addDays(iso, 1 - weekday(iso));
export const DAY_NAMES = ["", "maandag", "dinsdag", "woensdag", "donderdag", "vrijdag", "zaterdag", "zondag"];

// ---------- formatting ----------

/** '28:30' or '1:02:03' -> seconds; null when it is not a time. */
export function parseTime(text) {
  const parts = String(text).trim().split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  return parts.reduce((total, p) => total * 60 + Number(p), 0);
}
export function formatTime(seconds) {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${rest}` : `${m}:${rest}`;
}
export const formatPace = (secPerKm) => t`${formatTime(secPerKm)} per km`;
// A decimal comma in Dutch, a point in English.
export const formatKm = (km) => String(Math.round(km * 10) / 10).replace(".", lang === "nl" ? "," : ".");
const sum = (list) => list.reduce((a, b) => a + b, 0);
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const floorKm = (km) => (km >= 5 ? Math.floor(km * 2 + 1e-9) / 2 : Math.floor(km * 10 + 1e-9) / 10);
/** Nearest half kilometre, but never above the limit. */
const roundKm = (km, limit) => {
  const near = km >= 5 ? Math.round(km * 2) / 2 : Math.round(km * 10) / 10;
  return near <= limit ? near : floorKm(Math.min(km, limit));
};

// ---------- Daniels / Gilbert VDOT ----------

const vo2AtSpeed = (v) => -4.6 + 0.182258 * v + 0.000104 * v * v;
const sustainable = (t) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
export const vdot = (km, seconds) => vo2AtSpeed((km * 1000) / (seconds / 60)) / sustainable(seconds / 60);

function paceAtFraction(v, fraction) {
  const a = 0.000104;
  const b = 0.182258;
  const c = -4.6 - v * fraction;
  return 60_000 / ((-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a));
}
export function predictTime(v, km) {
  let lo = 60;
  let hi = 12 * 3600;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (vdot(km, mid) > v) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
export function trainingPaces(v) {
  return {
    easySlow: paceAtFraction(v, 0.62),
    easyFast: paceAtFraction(v, 0.7),
    marathon: predictTime(v, MARATHON_KM) / MARATHON_KM,
    half: predictTime(v, HALF_KM) / HALF_KM,
    threshold: paceAtFraction(v, 0.88),
    interval: paceAtFraction(v, 0.975),
  };
}

/** Share of fitness left after days without running (VDOT table, no cross-training). */
export function fitnessAfterBreak(days) {
  const points = [[5, 1], [7, 0.994], [10, 0.985], [14, 0.973], [28, 0.931], [42, 0.889], [56, 0.847], [70, 0.805], [72, 0.8]];
  if (days <= 5) return 1;
  for (let i = 1; i < points.length; i++) {
    const [d0, f0] = points[i - 1];
    const [d1, f1] = points[i];
    if (days <= d1) return f0 + ((f1 - f0) * (days - d0)) / (d1 - d0);
  }
  return 0.8;
}

// ---------- history ----------

export function emptyState(today) {
  return {
    version: 1,
    startedOn: today,
    profile: {
      goal: "fit", goalDate: null, runDays: [1, 3, 6], longDay: null, qualityDay: null,
      gymDays: [], maxHr: null, race: null,
    },
    runs: [],
    checkins: {},
    painClearedOn: null,
    // Strength coach: null until someone sets it up.
    strength: null,
    lifts: [],
    sore: {},
    liftAnswered: null,
  };
}

const sorted = (runs) => [...runs].sort((a, b) => a.day.localeCompare(b.day));
const between = (runs, from, to) => runs.filter((r) => r.day >= from && r.day < to);
const kmOf = (runs) => sum(runs.map((r) => r.km));

/** Runs since the last very long break; older runs say little about today's load. */
export function currentHistory(runs, today) {
  const list = sorted(runs).filter((r) => r.day <= today);
  if (!list.length || daysBetween(list[list.length - 1].day, today) >= RESTART_DAYS) return [];
  let start = 0;
  for (let i = 1; i < list.length; i++) {
    if (daysBetween(list[i - 1].day, list[i].day) >= RESTART_DAYS) start = i;
  }
  return list.slice(start);
}

export function weeklyKm(runs, today, weeks = 12) {
  const thisMonday = mondayOf(today);
  return Array.from({ length: weeks }, (_, i) => {
    const monday = addDays(thisMonday, -7 * (weeks - 1 - i));
    return { monday, km: Math.round(kmOf(between(runs, monday, addDays(monday, 7))) * 10) / 10 };
  });
}

/** Where someone is in the rebuild after a break of 10 to 55 days; null when there is none. */
export function returnPhase(history, today) {
  if (!history.length) return null;
  const days = [...new Set(history.map((r) => r.day))];
  const last = days[days.length - 1];
  let before = null;
  let restart = null;
  if (daysBetween(last, today) >= BREAK_DAYS) before = last;
  else {
    for (let i = days.length - 1; i > 0 && !before; i--) {
      if (daysBetween(days[i - 1], days[i]) >= BREAK_DAYS) {
        before = days[i - 1];
        restart = days[i];
      }
    }
  }
  if (!before) return null;
  const length = daysBetween(before, restart ?? today);
  const since = restart ? daysBetween(restart, today) : 0;
  if (since >= length) return null;
  const prior = between(history, addDays(before, -27), addDays(before, 1));
  const weeks = Math.max(1, Math.min(4, Math.ceil((daysBetween(history[0].day, before) + 1) / 7)));
  return {
    length,
    waiting: !restart,
    factor: since < length / 2 ? 0.5 : 0.75,
    walkBreaks: length >= 28 && since < 14,
    weeklyKm: kmOf(prior) / weeks,
    longestKm: Math.max(...prior.map((r) => r.km)),
  };
}

function easyWeekDue(history, monday) {
  // Filled-in averages are four copies of one week: no real build-up to recover from yet.
  const real = history.filter((r) => r.source !== "estimate");
  const weeks = [4, 3, 2, 1].map((i) => kmOf(between(real, addDays(monday, -7 * i), addDays(monday, -7 * (i - 1)))));
  return weeks.every((km) => km > 0) && weeks.slice(1).every((km, i) => km >= weeks[i] * 0.9);
}

/** Usual weekly km: the two fullest of the last four weeks, so an easy week does not shrink the plan. */
function baseVolume(history, date) {
  const runs = history.filter((r) => r.day < date);
  if (!runs.length) return kmOf(history);
  const weeks = [1, 2, 3, 4].map((i) => kmOf(between(runs, addDays(date, -7 * i), addDays(date, -7 * (i - 1)))));
  weeks.sort((x, y) => y - x);
  return daysBetween(runs[0].day, date) <= 7 ? weeks[0] : (weeks[0] + weeks[1]) / 2;
}

/** Fitness (VDOT) from a recent race, else from the best recent training run. */
export function estimateFitness(state, today) {
  const efforts = sorted(state.runs)
    .filter((r) => r.day <= today && r.km >= 3 && r.time_s / r.km > 165)
    .map((r) => ({ km: r.km, time_s: r.time_s, day: r.day, value: vdot(r.km, r.time_s), fromRace: false }));
  const race = state.profile.race && { ...state.profile.race, value: vdot(state.profile.race.km, state.profile.race.time_s), fromRace: true };
  const recent = (e) => daysBetween(e.day, today) <= 180;
  let best = race && recent(race) ? race : null;
  if (!best) {
    const pool = (efforts.some(recent) ? efforts.filter(recent) : efforts.slice(-10)).sort((a, b) => b.value - a.value);
    // A run far better than all others is almost always a GPS error.
    best = pool.length > 1 && pool[0].value > pool[1].value * 1.12 ? pool[1] : pool[0] ?? race;
  }
  if (!best) return null;
  const marks = [best.day, ...sorted(state.runs).map((r) => r.day).filter((d) => d > best.day && d < today), today];
  // A break counts until someone has trained for as long as the break lasted.
  const open = marks.slice(1)
    .map((end, i) => ({ end, length: daysBetween(marks[i], end) }))
    .filter((gap) => daysBetween(gap.end, today) < gap.length);
  const value = best.value * fitnessAfterBreak(Math.max(0, ...open.map((gap) => gap.length)));
  return { value, source: best };
}

const RACE_KM = { "10k": 10, half: HALF_KM, marathon: MARATHON_KM };
/** What someone could run on their race distance now, from their fitness. Only for running races. */
export function raceForecast(state, today) {
  const km = RACE_KM[state.profile.goal];
  const fitness = km && estimateFitness(state, today);
  if (!fitness) return null;
  return { km, time_s: predictTime(fitness.value, km), source: fitness.source };
}

export function heartZones(maxHr) {
  if (!maxHr) return null;
  const b = ZONE_PCT.map((p) => Math.floor((maxHr * p) / 100 + 0.5));
  return [1, 2, 3, 4, 5].map((z) => ({ zone: z, low: b[z - 1], high: z < 5 ? b[z] - 1 : b[z] }));
}

// ---------- week layout ----------

const circular = (a, b) => Math.min(Math.abs(a - b), 7 - Math.abs(a - b));

/** Which run day is long, which is hard, which are easy. At most one hard day per week. */
export function weekRoles(profile) {
  const days = [...profile.runDays].sort((a, b) => a - b);
  const roles = Object.fromEntries(days.map((d) => [d, "easy"]));
  if (days.length < 2) return roles;
  const long = days.includes(profile.longDay) ? profile.longDay : days.includes(7) ? 7 : days.includes(6) ? 6 : days[days.length - 1];
  roles[long] = "long";
  if (days.length >= 3) {
    const others = days.filter((d) => d !== long);
    const chosen = others.includes(profile.qualityDay)
      ? profile.qualityDay
      : others.reduce((best, d) => (circular(d, long) > circular(best, long) ? d : best));
    roles[chosen] = "quality";
  }
  return roles;
}

/** The profile with 'choose for me' filled in from someone's own habits: their long and their fast day. */
export function habitProfile(state, today) {
  const { profile } = state;
  const recent = state.runs.filter((r) => r.km && r.time_s && r.day <= today && daysBetween(r.day, today) <= 42);
  const days = profile.runDays
    .map((day) => ({ day, runs: recent.filter((r) => weekday(r.day) === day) }))
    .filter((d) => d.runs.length >= 3)
    .map((d) => ({ day: d.day, km: median(d.runs.map((r) => r.km)), pace: median(d.runs.map((r) => r.time_s / r.km)) }));
  const [fast, nextFast] = [...days].sort((a, b) => a.pace - b.pace);
  const hard = profile.qualityDay ?? (nextFast && fast.pace <= nextFast.pace * 0.93 && fast.day !== profile.longDay ? fast.day : null);
  const [far, nextFar] = days.filter((d) => d.day !== hard).sort((a, b) => b.km - a.km);
  const long = profile.longDay ?? (nextFar && far.km >= nextFar.km * 1.15 ? far.day : null);
  return { ...profile, longDay: long, qualityDay: hard };
}

// ---------- pain, feel and walk-run progress ----------

export function painActive(state, today) {
  const events = [
    ...state.runs.filter((r) => r.pain).map((r) => r.day),
    ...Object.entries(state.checkins).filter(([, v]) => v === "pain").map(([d]) => d),
  ].filter((d) => d <= today).sort();
  const last = events[events.length - 1];
  return Boolean(last && (!state.painClearedOn || state.painClearedOn < last));
}

function tired(history) {
  const feels = history.filter((r) => r.feel).slice(-2);
  return feels.length === 2 && feels.every((r) => r.feel <= 2);
}

/** The last three rated runs all felt good. */
function feelsGood(history) {
  const feels = history.filter((r) => r.feel).slice(-3);
  return feels.length === 3 && feels.every((r) => r.feel >= 4);
}

/** Step in the walk-run programme, or null for someone who can already run continuously. */
export function walkRunStep(state, today) {
  const history = currentHistory(state.runs, today);
  if (!history.length) return state.runs.some((r) => r.km >= 5) ? EXPERIENCED_STEP : 0;
  const last = history[history.length - 1];
  if (last.step == null) return history.some((r) => r.km >= 3 && r.time_s >= 20 * 60) ? null : EXPERIENCED_STEP;
  const gap = daysBetween(last.day, today);
  if (gap >= 21) return 0;
  if (gap >= BREAK_DAYS) return Math.max(0, last.step - 2);
  if (last.feel && last.feel <= 2) return Math.max(0, last.step - 1);
  const previous = history[history.length - 2];
  if (!(previous && previous.step === last.step && previous.feel >= 3 && last.feel >= 3)) return last.step;
  return last.step + 1 < WALK_RUN_STEPS.length ? last.step + 1 : null;
}

/** Seconds per km someone really runs lately, hard sessions left out; null when unknown. */
function usualPace(runs, today) {
  const recent = runs.filter((r) => r.km >= 3 && r.time_s && r.plannedType !== "quality" && daysBetween(r.day, today) <= 60);
  return recent.length ? median(recent.map((r) => r.time_s / r.km)) : null;
}

// ---------- session building ----------

function context(state, today, fitness) {
  const paces = trainingPaces(fitness.value);
  const zones = heartZones(state.profile.maxHr);
  const easyMax = zones ? zones[1].high : null;
  const calm = easyMax
    ? state.runs.filter((r) => r.hr && r.hr <= easyMax && r.km >= 2 && daysBetween(r.day, today) <= 90).map((r) => r.time_s / r.km)
    : [];
  return { goal: state.profile.goal, paces, zones, easyMax, slow: Math.max(paces.easySlow, calm.length ? median(calm) : 0) };
}

const talk = () => t`je kunt in hele zinnen praten`;
// Talking comes first: fixed heart rate zones fit many people badly.
const easyHr = (ctx) => talk() + (ctx.easyMax ? t` (hartslag meestal onder ${ctx.easyMax})` : "");
const hardHr = (ctx, from, to) => (from === to ? t`je kunt een paar woorden per keer zeggen` : t`je kunt alleen losse woorden zeggen`)
  + (ctx.zones ? t` (hartslag meestal ${ctx.zones[from - 1].low} tot ${ctx.zones[to - 1].high})` : "");

function easySession(type, km, ctx, { walkBreaks = false, strides = false } = {}) {
  const minutes = [(km * ctx.paces.easyFast) / 60, (km * ctx.slow) / 60];
  const total = (minutes[0] + minutes[1]) / 2;
  const warm = Math.min(8, total * 0.2);
  const blocks = [
    { name: t`Warming-up`, what: t`De eerste minuten extra rustig`, pace: t`heel rustig`, hr: easyHr(ctx) },
    {
      name: t`Kern`,
      what: walkBreaks ? t`${formatKm(km)} km: steeds 3 minuten lopen, 1 minuut wandelen` : t`${formatKm(km)} km rustig doorlopen`,
      pace: t`niet sneller dan ${formatPace(ctx.paces.easyFast)}`,
      hr: easyHr(ctx),
    },
  ];
  const segments = [{ min: warm, zone: 1 }, { min: total - warm, zone: 2 }];
  if (strides) {
    blocks.push({ name: t`Versnellen`, what: t`4 keer 20 seconden soepel versnellen, steeds 1 minuut wandelen`, pace: t`vlot, niet sprinten`, hr: t`soepel` });
    for (let i = 0; i < 4; i++) segments.push({ min: 0.4, zone: 4 }, { min: 1, zone: 1 });
  }
  blocks.push({ name: t`Cooling-down`, what: t`5 minuten uitwandelen`, pace: t`wandelen`, hr: t`heel licht` });
  segments.push({ min: 5, zone: 1 });
  return {
    type, km, blocks, segments,
    minutes: minutes.map((m) => Math.round(m + 5 + (strides ? 6 : 0))),
    title: type === "long" ? t`Lange duurloop` : strides ? t`Rustig, met versnellingen` : t`Rustige duurloop`,
  };
}

// Repetitions, minutes hard, minutes easy between. Research: at least 2 minutes each, 11 to 15+ in total.
const INTERVALS = [[5, 4, 3], [4, 4, 3], [5, 3, 2], [6, 2, 1.5]];
const TEMPO_BLOCKS = [[3, 10, 2], [3, 8, 2], [2, 8, 2], [2, 5, 2]];
// Longer blocks a little slower than tempo, at the pace of the race itself (coaching).
const HALF_BLOCKS = [[3, 12, 2], [3, 10, 2], [2, 12, 2], [2, 8, 2]];

/** Which hard session this week: half marathon runners get tempo and race pace twice as often. */
function qualityKind(date, goal) {
  const week = Math.floor(daysBetween("2024-01-01", date) / 7);
  if (goal === "half") return ["interval", "tempo", "half"][week % 3];
  return week % 2 === 0 ? "interval" : "tempo";
}

/** The hard session of the week; `limit` is the longest safe distance, `share` this day's part of the week. */
function qualitySession(date, target, ctx, { extraWarmup = false, short = false, limit = Infinity, share = 0 } = {}) {
  const kind = qualityKind(date, ctx.goal);
  const intervals = kind === "interval";
  const pace = { interval: ctx.paces.interval, tempo: ctx.paces.threshold, half: ctx.paces.half }[kind];
  // A small share of the weekly distance, so the rest of the week stays easy (own choice).
  const budget = (target * 0.12 * pace) / 60;
  const fits = (list) => list.find(([n, m]) => n * m <= budget);
  let option = intervals ? fits(INTERVALS) ?? INTERVALS.at(-1) : fits(kind === "half" ? HALF_BLOCKS : TEMPO_BLOCKS);
  if (short) option = intervals ? [5, 2, 1] : [2, 5, 1];
  if (!option) return null;
  const [reps, min, rest] = option;
  const coreKm = (reps * min * 60) / pace + ((reps - 1) * rest * 60) / ctx.slow;
  let warmKm = extraWarmup ? 3 : 2;
  let coolKm = 1;
  if (warmKm + coolKm + coreKm > limit) [warmKm, coolKm] = [extraWarmup ? 2 : 1, 0.5];
  if (warmKm + coolKm + coreKm > limit) return null;
  // Easy kilometres around the hard part keep this day growing with the rest of the week.
  const extra = Math.max(0, Math.min(4, Math.min(share, limit) - warmKm - coolKm - coreKm));
  if (!short) {
    warmKm += Math.floor(extra) / 2;
    coolKm += Math.floor(extra) / 2;
  }
  const warmMin = short ? 8 : (warmKm * ctx.slow) / 60;
  const coolMin = short ? 4 : (coolKm * ctx.slow) / 60;
  const zone = intervals ? 5 : 4;
  const segments = [{ min: warmMin, zone: 2 }];
  for (let i = 0; i < reps; i++) {
    segments.push({ min, zone });
    if (i < reps - 1) segments.push({ min: rest, zone: 1 });
  }
  segments.push({ min: coolMin, zone: 1 });
  const total = Math.round(sum(segments.map((s) => s.min)));
  const km = coreKm + ((warmMin + coolMin) * 60) / ctx.slow;
  return {
    type: "quality", title: { interval: t`Intervallen`, tempo: t`Tempoblokken`, half: t`Halvemarathontempo` }[kind], segments, minutes: [total, total],
    km: Math.round(km * 10) / 10,
    blocks: [
      { name: t`Warming-up`, what: short ? t`8 minuten rustig` : t`${formatKm(warmKm)} km rustig, daarna 4 korte versnellingen`, pace: t`rustig`, hr: easyHr(ctx) },
      { name: t`Kern`, what: { interval: t`${reps} keer ${min} minuten hard`, tempo: t`${reps} keer ${min} minuten stevig doorlopen`, half: t`${reps} keer ${min} minuten op het tempo van je halve marathon` }[kind], pace: t`ongeveer ${formatPace(pace)}`, hr: hardHr(ctx, 4, zone) },
      { name: t`Herstel`, what: rest === 1 ? t`1 minuut dribbelen tussen de herhalingen` : t`${formatKm(rest)} minuten dribbelen tussen de herhalingen`, pace: t`heel rustig`, hr: t`tot je weer rustig ademt` },
      { name: t`Cooling-down`, what: short ? t`4 minuten uitlopen` : t`${formatKm(coolKm)} km rustig uitlopen`, pace: t`rustig`, hr: easyHr(ctx) },
    ],
  };
}

function walkRunSession(step, scale) {
  const s = WALK_RUN_STEPS[step];
  const reps = Math.max(1, Math.round(s.reps * scale));
  const run = s.reps === 1 ? Math.round(s.run * scale) : s.run;
  const segments = [{ min: 5, zone: 1 }];
  for (let i = 0; i < reps; i++) {
    segments.push({ min: run, zone: 3 });
    if (s.walk && i < reps - 1) segments.push({ min: s.walk, zone: 1 });
  }
  segments.push({ min: 5, zone: 1 });
  const total = Math.round(sum(segments.map((x) => x.min)));
  return {
    type: "walkrun", step, km: null, minutes: [total, total], segments,
    title: s.walk ? t`Lopen en wandelen` : t`Aan één stuk lopen`,
    blocks: [
      { name: t`Warming-up`, what: t`5 minuten stevig wandelen`, pace: t`wandelen`, hr: t`licht` },
      {
        name: t`Kern`,
        what: s.walk && reps > 1
          ? t`${reps} keer ${formatKm(run)} min lopen, met ${formatKm(s.walk)} min wandelen ertussen`
          : t`${formatKm(run)} minuten rustig achter elkaar lopen`,
        pace: t`zo langzaam als je wilt`, hr: talk(),
      },
      { name: t`Cooling-down`, what: t`5 minuten uitwandelen`, pace: t`wandelen`, hr: t`heel licht` },
    ],
  };
}

const restDay = (title, why, extra = {}) => ({ type: "rest", title, why, km: 0, minutes: [0, 0], blocks: [], segments: [], notes: [], ...extra });

function racePhase(profile, date) {
  if (!profile.goalDate || profile.goal === "fit") return { factor: 1 };
  const left = daysBetween(date, profile.goalDate);
  const steps = TAPER[profile.goal];
  const taper = steps.length * 7;
  const baseDate = addDays(profile.goalDate, -taper);
  if (left === 0) return { race: true, factor: 1 };
  if (left > 0 && left <= taper) return { factor: steps[Math.ceil(left / 7) - 1], tapering: true, close: left <= 3, baseDate };
  if (left < 0 && left >= -(RECOVERY_DAYS[profile.goal] ?? 0)) return { factor: 0.5, recovering: true, baseDate };
  return { factor: 1 };
}

/**
 * The session for `date`, using everything known on `today`.
 * Deterministic: the same data always gives the same session.
 */
export function planSession(state, date, today = date) {
  const profile = habitProfile(state, today);
  const role = weekRoles(profile)[weekday(date)];
  const checkin = state.checkins[date];
  const race = racePhase(profile, date);
  if (painActive(state, today)) {
    return restDay(t`Rust door pijn`, t`Je gaf aan dat je pijn hebt. Loop pas weer als die weg is.`, {
      pain: true,
      notes: [t`Duurt de pijn langer dan een paar dagen? Ga naar een fysiotherapeut of je huisarts.`],
    });
  }
  // Pain reported and 'gone' on the same day: that day stays a rest day.
  const painToday = state.checkins[date] === "pain" || state.runs.some((r) => r.day === date && r.pain);
  if (date === today && state.painClearedOn === today && painToday) {
    return restDay(t`Nog even rust`, t`Fijn dat de pijn weg is. Vandaag rust je nog; je volgende loop is kort en rustig.`);
  }
  if (race.race) {
    return {
      ...restDay(
        { marathon: t`Marathon`, half: t`Halve marathon`, hyrox: t`Hyrox` }[profile.goal] ?? t`10 kilometer`,
        profile.goal === "hyrox"
          // Runs 5 to 8 slow down most, and wall balls come last and are the hardest (HyroxDataLab, Brandt 2025).
          ? t`Dit is je Hyrox. Loop de eerste kilometers rustiger dan je wilt: de laatste vier zijn het zwaarst. Doe de wall balls in blokjes, bijvoorbeeld 10 keer 10.`
          : t`Dit is je wedstrijd. Start rustiger dan je wilt en versnel pas in de tweede helft.`,
      ),
      type: "race", km: { marathon: 42.2, half: 21.1, hyrox: 8 }[profile.goal] ?? 10,
    };
  }
  if (!role) return restDay(t`Rustdag`, t`Vandaag hoef je niet te lopen. Herstel hoort bij de training.`);
  if (checkin === "sick") return restDay(t`Rust, je bent ziek`, t`Sla deze training over. Je hoeft hem niet in te halen.`);

  const known = sorted(state.runs.filter((r) => r.day < date && r.day <= today));
  const view = { ...state, runs: known };
  const history = currentHistory(known, today);
  const last = history[history.length - 1];
  const lastDay = last?.day ?? "";
  const daysOff = known.length ? daysBetween(known[known.length - 1].day, today) : 0;
  const notes = [];
  const recentlySick = Object.entries(state.checkins).some(([d, v]) => v === "sick" && d > lastDay && d < date && daysBetween(d, date) <= 10);
  // Careful until the first run without pain.
  const cleared = state.painClearedOn;
  const backFromPain = Boolean(cleared && (cleared > lastDay || (cleared === lastDay && last.pain)) && daysBetween(cleared, date) <= 14);
  const careful = recentlySick || backFromPain;
  let scale = careful ? 0.6 : 1;
  if (checkin === "heavy") scale *= 0.7;

  const fitness = estimateFitness(view, today);
  const step = walkRunStep(view, today) ?? (fitness ? null : WALK_RUN_STEPS.length - 1);
  if (step !== null) {
    const session = walkRunSession(step, checkin === "time" ? Math.min(scale, 0.6) : scale);
    if (daysOff >= BREAK_DAYS) session.why = t`Welkom terug. Je liep ${daysOff} dagen niet, dus je begint rustig opnieuw.`;
    else if (careful) session.why = t`Vandaag korter, omdat je net terug bent van pijn of ziekte.`;
    else if (last?.step != null && last.feel <= 2) session.why = t`Vorige keer was zwaar, dus vandaag een stapje terug.`;
    else session.why = t`Stap ${step + 1} van ${WALK_RUN_STEPS.length} naar een half uur aan één stuk lopen.`;
    return { ...session, notes };
  }

  const ctx = context(view, today, fitness);
  const back = returnPhase(history, today);
  const base = back ? back.weeklyKm : baseVolume(history, race.baseDate ?? mondayOf(date < today ? date : today));
  const isTired = tired(history);
  const good = feelsGood(history);
  const hardLast = last?.feel <= 2 && last.plannedType !== "quality";
  const easyWeek = !back && !race.baseDate && easyWeekDue(history, mondayOf(date));
  const growing = base < VOLUME_CEILING[profile.goal];
  const target = base * (back ? back.factor : race.baseDate ? race.factor : easyWeek ? 0.75 : isTired ? 0.85 : growing && !hardLast ? GROWTH[profile.goal][good ? 1 : 0] : 1);

  const recent = between(history, addDays(today, -SPIKE_DAYS), addDays(today, 1));
  const longest = Math.max(0, ...recent.map((r) => r.km));
  // After 30+ days off there is no recent run to compare with; the pre-break run then sets the limit.
  let cap = longest ? longest * SPIKE_LIMIT : Infinity;
  if (back) cap = Math.min(cap, back.longestKm * back.factor);

  const weight = { easy: 1, quality: 1, long: 1.5 };
  const roles = Object.values(weekRoles(profile));
  const unit = target / sum(roles.map((r) => weight[r]));
  let km = unit * weight[role];
  if (roles.includes("long") && !back) {
    // Build on the long run someone already does, not only on an even share of the week.
    const building = LONG_LIMIT[profile.goal] && !race.baseDate && !easyWeek && !isTired;
    const own = building ? Math.min(longest * SPIKE_LIMIT, target * 0.5, LONG_LIMIT[profile.goal]) : Math.min((longest * target) / base, target * 0.4);
    const long = Math.max(unit * weight.long, own);
    km = role === "long" ? long : (target - long) / (roles.length - 1);
  }
  const maxMinutes = profile.goal === "marathon" ? 180 : 150;
  const maxKm = (maxMinutes * 60) / (usualPace(history, today) ?? ctx.slow);
  const limit = Math.min(cap, maxKm, checkin === "time" ? (25 * 60) / ctx.slow : Infinity);
  // Back from pain or illness: no long run yet, only an easy one.
  if (careful && role === "long") km = Math.min(km, unit);
  km = Math.min(Math.max(km, 3), limit) * scale;
  // Half kilometres would cost a (half) marathon build-up several kilometres on the long run.
  const exact = role === "long" && LONG_LIMIT[profile.goal] && !back && !race.baseDate;
  km = Math.max(1, exact ? Math.floor(km * 10 + 1e-9) / 10 : roundKm(km, limit));

  const short = checkin === "time";
  const fresh = role === "quality" && !back && !careful && !isTired && (!checkin || short) && !race.recovering && !race.close;
  const steady = between(history, addDays(today, -28), addDays(today, 1)).length >= 6;
  const gymYesterday = profile.gymDays.includes(weekday(addDays(date, -1)));
  let session = fresh && steady && target >= 15
    ? qualitySession(date, target, ctx, { extraWarmup: gymYesterday, short, limit: cap, share: km })
    : null;
  session ??= easySession(role === "long" && !careful ? "long" : "easy", km, ctx, { walkBreaks: back?.walkBreaks, strides: fresh && !short });

  if (backFromPain) {
    session.why = t`Je pijn is weg. Vandaag kort en rustig, om te voelen hoe het gaat.`;
    notes.push(t`Komt de pijn terug? Stop, wandel rustig naar huis en tik op 'Pijn'.`);
  }
  else if (recentlySick) session.why = t`Je was ziek. Vandaag kort en rustig, om weer op gang te komen.`;
  else if (back?.waiting) session.why = t`Welkom terug. Je liep ${back.length} dagen niet, dus we beginnen op de helft.`;
  else if (checkin === "heavy") session.why = t`Je benen zijn zwaar, dus vandaag korter en rustig.`;
  else if (short && session.type === "quality") session.why = t`Weinig tijd, dus kort maar wel hard. Zo houd je je conditie vast.`;
  else if (checkin === "time") session.why = t`Weinig tijd, dus maximaal een half uur. Dat telt ook.`;
  else if (back) session.why = t`Je bouwt op na ${back.length} dagen pauze. Alles blijft nog rustig.`;
  else if (race.tapering) session.why = t`Je wedstrijd komt eraan. Minder kilometers, zodat je fris start.`;
  else if (race.recovering) session.why = { half: t`Je herstelt van je halve marathon. Rustig en kort.`, hyrox: t`Je herstelt van je Hyrox. Rustig en kort.` }[profile.goal] ?? t`Je herstelt van je marathon. Rustig en kort.`;
  else if (isTired) session.why = t`De laatste twee keer waren zwaar, dus we doen het rustiger aan.`;
  else if (easyWeek && session.type === "quality") session.why = t`Een rustige week: je loopt minder kilometers, maar wel een stukje hard.`;
  else if (easyWeek) session.why = t`Dit is een rustige week, zodat je lichaam de vorige weken kan verwerken.`;
  else if (session.type === "quality") session.why = t`De enige zware training van deze week. Hier word je sneller van.`;
  else if (growing && hardLast) session.why = t`De vorige keer was zwaar, dus je doet er nu niets bij.`;
  else if (growing && good) session.why = t`De laatste trainingen gingen goed, dus je mag iets meer.`;
  else if (role === "long") session.why = t`Een langere, rustige loop. Hiermee bouw je uithoudingsvermogen op.`;
  else session.why = t`Rustig lopen is de basis. Het moet makkelijk voelen.`;

  if (last?.hr && ctx.easyMax && last.hr > ctx.easyMax && last.plannedType !== "quality" && session.type !== "quality") {
    notes.push(t`Vorige keer was je hartslag gemiddeld ${Math.round(last.hr)}. Loop vandaag zo rustig dat je in hele zinnen kunt praten, ook als dat langzaam voelt.`);
  }
  if (gymYesterday && session.type === "quality") notes.push(t`Gisteren deed je krachttraining. Zijn je benen zwaar? Kies dan 'Zware benen'.`);
  return { ...session, notes };
}

export function nextRunDay(state, from) {
  for (let i = 0; i < 8; i++) {
    const day = addDays(from, i);
    if (state.profile.runDays.includes(weekday(day)) || (state.profile.goal !== "fit" && day === state.profile.goalDate)) return day;
  }
  return from;
}

/** Honest warning when a (half) marathon date is too close: follows the plan to see how far it gets. */
export function goalAdvice(state, today) {
  const { goal, goalDate } = state.profile;
  const enough = ENOUGH_LONG[goal];
  if (!enough || !goalDate || goalDate <= today || daysBetween(today, goalDate) > 400) return null;
  const test = { ...state, runs: [...state.runs], checkins: {}, painClearedOn: today };
  const pace = usualPace(state.runs, today) ?? 400;
  let longest = 0;
  for (let d = today; d < addDays(goalDate, -7 * TAPER[goal].length); d = addDays(d, 1)) {
    const s = planSession(test, d);
    if (s.type === "rest") continue;
    const km = s.km || 3;
    longest = Math.max(longest, km);
    // Studies: slower marathons below 25 km. Close to three hours is long enough, however slow.
    if (km >= enough.km || km * pace >= enough.minutes * 60) return null;
    test.runs.push({ day: d, km, time_s: km * pace, feel: 3, step: s.step, plannedType: s.type });
  }
  return longest < 5
    ? goal === "half" ? t`Je halve marathon is te dichtbij voor een veilige opbouw. Kies een latere datum.` : t`Je marathon is te dichtbij voor een veilige opbouw. Kies een latere datum.`
    // The forecast assumes average sessions; good sessions build up faster, so say so.
    : t`Als je trainingen gemiddeld gaan, wordt je langste duurloop ongeveer ${Math.round(longest)} km. Gaat het goed, dan kan het meer worden. Wil je zeker genoeg opbouwen, kies dan een latere datum.`;
}

// ---------- progress ----------

export function progress(state, today) {
  const start = state.startedOn > addDays(today, -28) ? state.startedOn : addDays(today, -28);
  const runs = sorted(state.runs);
  const ran = new Set(between(runs, start, addDays(today, 1)).map((r) => r.day));
  let planned = 0;
  for (let d = start; d <= today; d = addDays(d, 1)) {
    if (state.profile.runDays.includes(weekday(d)) && (d < today || ran.has(d))) planned++;
  }
  const last = runs[runs.length - 1];
  const feels = runs.filter((r) => r.feel && r.day >= start).map((r) => r.feel);
  const done = Math.min(ran.size, planned);
  const reasons = [];
  if (planned) reasons.push(t`Je deed ${done} van de ${planned} geplande trainingen.`);
  if (feels.length) reasons.push(t`Je gevoel was gemiddeld ${formatKm(sum(feels) / feels.length)} van de 5.`);

  // Metres per heartbeat: a higher value means better endurance.
  const perBeat = (from, to) => between(runs, from, to).filter((r) => r.hr && r.km >= 3).map((r) => (r.km * 1000) / ((r.time_s / 60) * r.hr));
  const now = perBeat(addDays(today, -28), addDays(today, 1));
  const before = perBeat(addDays(today, -56), addDays(today, -28));
  let change = null;
  if (now.length >= 3 && before.length >= 3) {
    change = Math.round((median(now) / median(before) - 1) * 100);
    if (Math.abs(change) < 2) reasons.push(t`Je komt per hartslag even ver als een maand geleden.`);
    else if (change > 0) reasons.push(t`Je komt per hartslag ${change}% verder dan een maand geleden.`);
    else reasons.push(t`Je komt per hartslag ${-change}% minder ver dan een maand geleden.`);
  }

  let verdict;
  if (!last) verdict = ["new", t`Nog geen loopjes`];
  else if (painActive(state, today)) verdict = ["attention", t`Eerst herstellen`];
  else if (daysBetween(last.day, today) >= BREAK_DAYS) verdict = ["attention", t`Al ${daysBetween(last.day, today)} dagen niet gelopen`];
  else if (tired(runs)) verdict = ["attention", t`Het valt je zwaar`];
  else if (planned < 3) verdict = ["new", t`Nog te vroeg om te zeggen`];
  else if (done / planned < 0.5) verdict = ["attention", t`Je mist veel trainingen`];
  else if (done / planned >= 0.75 && (change === null || change > -5)) verdict = ["good", t`Het gaat goed`];
  else verdict = ["steady", t`Het gaat redelijk`];
  return { status: verdict[0], title: verdict[1], reasons };
}
