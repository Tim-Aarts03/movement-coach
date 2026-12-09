// Strength coach rules: pure functions, no AI, no network, no storage.
// Sources for the numbers: knowledge/strength_principles.md

import { addDays, daysBetween, estimateFitness, formatKm, formatPace, habitProfile, painActive, trainingPaces, weekday, weekRoles } from "./engine.js";
import { exercise } from "./exercises.js";
import { circuit } from "./hyrox.js";
import { t, tr } from "./i18n.js";

// Hinges with a heavy weight in the hands; good mornings and pull-throughs spare the grip.
const GRIP = ["deadlift", "sumodeadlift", "trapbar", "stiffdeadlift", "rdl", "dbrdl", "singlerdl"];
const PULLS = ["hpull", "vpull"];
const LEGS = ["squat", "hinge", "glute", "legcurl", "legextension", "adductor", "calf"];
const BIG = ["squat", "hinge", "glute", "hpush", "vpush", "hpull", "vpull"];
const REGIONS = { hpush: "push", fly: "push", vpush: "push", hpull: "pull", vpull: "pull", traps: "pull" };
export const isLeg = (x) => LEGS.includes(x.pattern);
const DEFAULTS = {
  squat: ["legpress", "goblet"], hinge: ["rdl"], hpush: ["chestpress", "dbbench"], vpush: ["shoulderpress"], hpull: ["row"], vpull: ["pulldown"],
  legcurl: ["legcurl"], legextension: ["legextension"], calf: ["calf"], lateral: ["lateral"], biceps: ["curl"], triceps: ["pushdown"], core: ["crunch"],
};
// Hyrox: lifts that look like the stations: lunges and swings (own choice).
const HYROX_DEFAULTS = { squat: ["lunge", "legpress"], hinge: ["kbswing", "rdl"] };

// Two versions of each session, so every pattern gets its turn early in the session.
const TEMPLATES = {
  full: {
    title: "Hele lichaam",
    // Fixed: quads, hamstrings, chest and back. Deadlift days keep one place free for the exercise that waited longest.
    core: [5, 4, 5, 4],
    // One heavy leg exercise per day, with a lighter one for the other side of the leg.
    fits: (x) => !["squat", "hinge", "legcurl", "legextension"].includes(x.pattern),
    // Leg curl days train both pulls, so the back gets a bit more work than the chest.
    // Deadlift days have one pull, alternating: a deadlift already asks a lot of the forearms.
    versions: [
      ["squat", "hpush", "hpull", "legcurl", "vpull", "core", "vpush", "biceps", "triceps", "calf"],
      ["hinge", "hpush", "hpull", "legextension", "core", "vpush", "lateral", "calf", "triceps"],
      ["squat", "hpush", "vpull", "legcurl", "hpull", "core", "vpush", "triceps", "biceps", "calf"],
      ["hinge", "hpush", "vpull", "legextension", "core", "vpush", "lateral", "calf", "triceps"],
    ],
  },
  upper: {
    title: "Bovenlichaam",
    // Press and pull in both directions; the rest of the hour goes to the group furthest behind.
    core: 4,
    fits: (x) => !isLeg(x),
    versions: [
      ["hpush", "hpull", "vpush", "vpull", "hpush", "biceps", "triceps", "lateral", "core"],
      ["vpull", "hpush", "hpull", "vpush", "hpush", "triceps", "biceps", "lateral", "core"],
    ],
  },
  lower: {
    title: "Benen en buik",
    core: 4,
    fits: (x) => isLeg(x) || ["core", "lowback"].includes(x.pattern),
    versions: [
      ["squat", "hinge", "legcurl", "legextension", "calf", "core"],
      ["hinge", "squat", "legextension", "legcurl", "core", "calf"],
    ],
  },
};

export const GOALS = { strength: "Sterker worden", muscle: "Spiergroei", running: "Sterker voor hardlopen", fit: "Fit blijven", hyrox: "Hyrox" };

const NOVICE_SESSIONS = 8;
const BLOCK_DAYS = 42;
// About 10 weekly sets per muscle group for growth (ACSM 2026); used to see which group is furthest behind.
const WEEKLY_SETS = 10;
// Abs count with the big groups: Tim, as a trainer, puts them in every full body session.
const MAIN_GROUPS = ["benen voor", "benen achter", "billen", "borst", "rug", "schouders", "buik"];
const SMALL_GROUPS = ["biceps", "triceps", "kuiten", "binnenbenen", "onderarmen", "onderrug"];
const isNovice = (state) => !state.strength.exercises.length && state.lifts.length < NOVICE_SESSIONS;

/** Sets, repetitions, reserve and rest for one exercise under one goal. */
export function scheme(goal, x, novice = false) {
  const big = BIG.includes(x.pattern);
  if (x.range) return { sets: goal === "muscle" || goal === "fit" ? 3 : 2, lo: x.range[0], hi: x.range[1], reserve: goal === "muscle" && !novice ? 1 : 2, rest: 90 };
  const heavy = big && !novice && (goal === "strength" || (goal === "running" && isLeg(x)));
  if (heavy) return { sets: 3, lo: 3, hi: 6, reserve: 2, rest: 150 };
  // Hyrox asks for strength you can repeat, not a maximum: grip and strength showed no link with race time (Brandt 2025).
  if (goal === "hyrox") return { sets: 3, lo: big ? 8 : 12, hi: big ? 12 : 20, reserve: 2, rest: 90 };
  if (goal === "muscle") return { sets: 3, lo: big ? 8 : 10, hi: big ? 12 : 15, reserve: novice ? 2 : 1, rest: 90 };
  return { sets: goal === "fit" ? 3 : 2, lo: big ? 8 : 10, hi: big ? 12 : 15, reserve: 2, rest: 90 };
}

// ---------- week layout ----------

/** The hard and long run days, as someone really runs them. */
const runRoles = (state) => weekRoles(habitProfile(state, state.runs.reduce((last, r) => (r.day > last ? r.day : last), "")));

/** Session type per gym day; legs stay away from the day before a hard or long run. */
export function weekPlan(state) {
  const days = [...state.strength.days].sort((a, b) => a - b);
  const roles = runRoles(state);
  const tomorrow = (d) => roles[(d % 7) + 1];
  let blocked = days.filter((d) => ["quality", "long"].includes(tomorrow(d)));
  // Legs need one normal session a week; the day before the (slow) long run is then the best choice.
  if (blocked.length === days.length) {
    const legDay = blocked.find((d) => tomorrow(d) === "long") ?? blocked[0];
    blocked = blocked.filter((d) => d !== legDay);
  }
  const free = days.filter((d) => !blocked.includes(d));
  const plan = {};
  let previousLower = false;
  for (const d of days) {
    if (blocked.includes(d)) {
      plan[d] = free.length >= 2 ? { type: "upper" } : { type: days.length >= 4 ? "upper" : "full", lightLegs: true };
      previousLower = false;
    } else if (days.length <= 3) plan[d] = { type: "full" };
    else {
      plan[d] = { type: previousLower ? "upper" : "lower" };
      previousLower = !previousLower;
    }
  }
  // Hyrox: one gym day a week becomes the circuit, on a day with fresh legs for the next run.
  if (state.strength.goal === "hyrox") plan[free.at(-1)] = { type: "hyrox" };
  return plan;
}

// ---------- weights and progression ----------

const floorTo = (value, step) => Math.max(step, Math.floor(value / step + 1e-9) * step);

/** A weight for another repetition range, from an estimated maximum (Epley). */
function convert(weight, reps, s, x) {
  if (!weight) return { weight, reps: Math.max(reps, s.lo) };
  const max = weight * (1 + reps / 30);
  const target = Math.min(max / (1 + (s.lo + s.reserve) / 30), weight * 1.25);
  const rounded = floorTo(target, x.step);
  // Rounding down can make it far too easy: make up for that with repetitions.
  const possible = Math.floor((max / rounded - 1) * 30 - s.reserve + 1e-9);
  return { weight: rounded, reps: Math.min(Math.max(possible, s.lo), s.hi) };
}

const within = (reps, s) => reps >= s.lo && reps <= s.hi;
const sameRange = (log, s) => log.lo === s.lo && log.hi === s.hi;

/** All serious results of one exercise, oldest first. Deliberately light sessions do not count. */
function results(state, id, before) {
  return state.lifts.filter((l) => l.day < before)
    .flatMap((l) => l.items.filter((i) => i.id === id && !i.light && i.weight !== null).map((i) => ({ ...i, day: l.day, easy: l.easy, hard: l.hard })))
    .sort((a, b) => a.day.localeCompare(b.day));
}
export const lastResult = (state, id) => results(state, id, "9999").pop() ?? null;

function heavier(weight, x) {
  return Math.round((weight + x.step) * 100) / 100;
}

/** Weight and repetitions for next time, learned from what this person really did. */
export function nextTarget(state, x, s, date) {
  const logs = results(state, x.id, date);
  const last = logs[logs.length - 1];
  if (!last) {
    const own = state.strength.exercises.find((e) => e.id === x.id);
    if (!own || own.weight === null) return { weight: x.body ? 0 : null, reps: s.lo, note: x.body ? t`Nieuw voor jou` : t`Nieuw: zoek een passend gewicht` };
    if (within(own.reps, s) || !own.weight) return { weight: own.weight, reps: own.reps, note: t`Wat je nu ook doet` };
    return { ...convert(own.weight, own.reps, s, x), note: t`Omgerekend naar je doel` };
  }
  if (!sameRange(last, s)) return { ...convert(last.weight, last.reps, s, x), note: t`Omgerekend naar je doel` };

  const previous = logs[logs.length - 2];
  const hit = last.reps >= last.target;
  if (last.back && hit) {
    // Strength returns quickly after a break: climb back to the old weight in bigger steps.
    const old = Math.max(0, ...logs.filter((l) => !l.back && sameRange(l, s)).map((l) => l.weight));
    if (last.weight < old) return { weight: Math.min(old, Math.max(heavier(last.weight, x), floorTo(last.weight * 1.1, x.step))), reps: s.lo, back: true, note: t`Terug naar je oude gewicht` };
  }
  if (!hit) {
    const failedTwice = last.reps < s.lo && previous && previous.reps < s.lo && previous.weight <= last.weight;
    if (failedTwice && last.weight) return { weight: floorTo(last.weight * 0.9, x.step), reps: s.lo, note: t`Iets lichter, dit was twee keer te zwaar` };
    if (last.hard) return { weight: last.weight, reps: Math.max(s.lo, last.reps), note: t`Zelfde gewicht, je vond het zwaar` };
    return { weight: last.weight, reps: Math.max(s.lo, Math.min(last.target, last.reps + 1)), note: t`Zelfde gewicht, nog een keer proberen` };
  }
  // Too heavy: no step up yet. Too light: someone has more in reserve than asked, so a bigger step at once.
  // Adjusting the weight to how it felt works at least as well as a fixed plan (Hickmott 2022, Zhang 2021).
  if (last.hard) return { weight: last.weight, reps: last.target, note: t`Zelfde gewicht, je vond het zwaar` };
  if (last.easy && !(x.body && x.range && last.reps >= s.hi)) {
    if (x.timed) return { weight: last.weight, reps: Math.min(s.hi, last.reps + 10), note: t`Langer, je vond het te licht` };
    if (last.weight && x.step / last.weight <= 0.1) return { weight: heavier(last.weight, x), reps: Math.min(s.hi, last.reps), note: t`${formatKm(x.step)} kg erbij, je vond het te licht` };
    return { weight: last.weight, reps: last.reps + 2, note: t`2 herhalingen meer, je vond het te licht` };
  }
  // One step a week keeps the pace realistic for months; doing more than asked earns the next step at once.
  const same = (l) => l.weight === last.weight && l.target === last.target && sameRange(l, s);
  let first = logs.length - 1;
  while (first > 0 && same(logs[first - 1])) first--;
  const eager = last.easy || last.reps > last.target;
  if (!eager && daysBetween(logs[first].day, date) < 7) return { weight: last.weight, reps: last.target, note: t`Zelfde als vorige keer` };

  // Extra weight makes little sense for a push-up or plank.
  if (x.body && x.range && last.reps >= s.hi) return { weight: last.weight, reps: last.reps, note: t`Mooi, houd dit vast` };
  // A step above 10% is too big at once: earn it with extra repetitions first.
  const top = last.weight && x.step / last.weight <= 0.1 ? s.hi : s.hi + 3;
  if (last.reps >= top) return { weight: heavier(last.weight, x), reps: s.lo, note: t`${formatKm(x.step)} kg erbij` };
  if (x.timed) return { weight: last.weight, reps: Math.min(s.hi, last.reps + 5), note: t`Iets langer` };
  return { weight: last.weight, reps: last.reps + 1, note: t`1 herhaling meer` };
}

const breakFactor = (days) => (days >= 70 ? 0.7 : days >= 28 ? 0.8 : days >= 14 ? 0.9 : 1);

// ---------- the session ----------

// Walking over, setting up and light warm-up sets. Own estimate, checked against real gym sessions.
const SETUP_MINUTES = 3;
const minutesFor = (item, paired) => (item.sets * (0.75 + item.rest / 60)) * (paired ? 0.65 : 1) + SETUP_MINUTES;

const restDay = (title, why) => ({ type: "rest", title, why, items: [], minutes: 0, notes: [] });

/** The strength session for `date`, using everything known on `today`. Same data, same session. */
export function planLift(state, date, today = date) {
  const { strength } = state;
  const day = weekPlan(state)[weekday(date)];
  const checkin = state.checkins[date];
  if (!day) return restDay(t`Rustdag`, t`Vandaag hoef je niet naar de sportschool. Je spieren groeien als je rust.`);
  // A session done early on a free day replaces this one: never the same session two days running.
  const plan = weekPlan(state);
  const early = state.lifts.find((l) => l.day < date && !plan[weekday(l.day)] && daysBetween(l.day, date) < 7
    && ![...Array(daysBetween(l.day, date) - 1)].some((_, i) => plan[weekday(addDays(l.day, i + 1))]));
  if (early) return restDay(t`Rustdag`, t`Deze training deed je al eerder. Vandaag rust je, zodat je spieren kunnen herstellen.`);
  if (checkin === "sick") return restDay(t`Rust, je bent ziek`, t`Sla deze training over. Je hoeft hem niet in te halen.`);
  const left = raceDays(state, date);
  if (left === 0) return restDay(t`Hyrox`, t`Vandaag is je wedstrijd. Succes!`);
  if (left > 0 && left <= 2) return restDay(t`Rustdag`, t`Je Hyrox is bijna. Rust nu, dan start je fris.`);
  if (left < 0 && left >= -3) return restDay(t`Rustdag`, t`Je herstelt van je Hyrox. Over een paar dagen train je weer.`);

  const done = state.lifts.filter((l) => l.day < date);
  let version = done.filter((l) => l.type === day.type).length;
  let planned = 0;
  for (let d = today; d < date; d = addDays(d, 1)) {
    if (weekPlan(state)[weekday(d)]?.type === day.type && !done.some((l) => l.day === d)) planned++;
  }
  version += planned;
  if (day.type === "hyrox") return circuitSession(state, date, today, { count: version, level: circuitLevel(done) + planned }, left);
  const template = TEMPLATES[day.type];
  const novice = isNovice(state);
  const gap = done.length ? daysBetween(done.reduce((m, l) => (l.day > m ? l.day : m), ""), today) : 0;
  const factor = breakFactor(gap);
  const tired = checkin === "heavy";
  const legPain = painActive(state, today);
  const notes = [];
  if (legPain) notes.push(t`Je gaf bij hardlopen pijn aan. Daarom vandaag geen beenoefeningen.`);
  const soreMuscles = Object.keys(state.sore).flatMap((id) => exercise(id).main);
  const available = checkin === "time" ? Math.min(30, strength.minutes) : strength.minutes;
  const paired = available <= (strength.goal === "strength" ? 30 : 45);
  // Light sessions with short rests would otherwise fill up with more exercises than anyone gets through.
  const most = Math.max(4, Math.round(available / 10));
  let used = 5; // warm-up
  const items = [];

  const allowed = (x) => !items.some((i) => i.id === x.id) && !x.main.some((m) => soreMuscles.includes(m)) && !(legPain && isLeg(x));
  const own = strength.exercises.map((e) => exercise(e.id));
  // Changing exercises often holds back progress: each training day keeps its exercises for a block of six weeks.
  // With two options for a movement, neighbouring training days get different ones; the next block swaps them.
  // The coach only adds an exercise for a movement someone does not train.
  const block = Math.floor(Math.max(0, daysBetween(strength.startedOn, date)) / BLOCK_DAYS);
  // Starting at the second option: an upper body day early in the week then differs from the full body day after it.
  const position = [...strength.days].sort((a, b) => a - b).indexOf(weekday(date)) + 1;
  const pick = (pattern) => {
    const mine = own.filter((x) => x.pattern === pattern);
    let start = mine.length ? (block + position) % mine.length : 0;
    // Abs take turns per session (Tim): a small exercise, so changing it does not hold back progress.
    if (pattern === "core" && mine.length > 1) {
      const last = done.filter((l) => l.items.some((i) => mine.some((x) => x.id === i.id))).at(-1);
      const previous = last && mine.findIndex((x) => last.items.some((i) => i.id === x.id));
      if (last) start = (previous + 1) % mine.length;
    }
    const defaults = (strength.goal === "hyrox" && HYROX_DEFAULTS[pattern]) || DEFAULTS[pattern];
    return [...mine.slice(start), ...mine.slice(0, start)].find(allowed) ?? defaults?.map(exercise).find(allowed);
  };

  function add(x) {
    if (!x || items.length >= most) return;
    // Tim's rule as a trainer: after a deadlift, one pull is enough for the forearms.
    if (PULLS.includes(x.pattern) && items.some((i) => GRIP.includes(i.id)) && items.some((i) => PULLS.includes(exercise(i.id).pattern))) return;
    const s = scheme(strength.goal, x, novice);
    const light = tired || (day.lightLegs && isLeg(x));
    const item = { id: x.id, name: x.name, ...s, ...nextTarget(state, x, s, date) };
    // The first four cover legs, push and pull: they always fit, if needed with fewer sets and less rest.
    const essential = items.length < 4;
    if (available <= 45) item.rest = Math.min(item.rest, 120);
    // The last week before a Hyrox: fewer sets, same weights, so the legs are fresh.
    if (light || factor < 1 || (essential && available <= 30) || (left !== null && left <= 7)) item.sets = Math.min(item.sets, 2);
    if (light && item.weight) {
      Object.assign(item, { weight: floorTo(item.weight * 0.8, x.step), reps: s.lo, light: true, note: tired ? t`Lichter, omdat je moe bent` : t`Licht, want morgen is een zware looptraining` });
    } else if (factor < 1 && item.weight) {
      Object.assign(item, { weight: floorTo(item.weight * factor, x.step), reps: s.lo, back: true, note: t`Lichter na je pauze` });
    }
    let cost = minutesFor(item, paired);
    // An extra heavy exercise still gets its turn, with fewer sets.
    if (!essential && used + cost > available && item.rest > 120) {
      Object.assign(item, { sets: 2, rest: 120 });
      cost = minutesFor(item, paired);
    }
    if (!essential && used + cost > available) return;
    used += cost;
    item.target = item.reps;
    items.push(item);
  }

  const patterns = template.versions[version % template.versions.length];
  const core = [template.core].flat()[version % template.versions.length] ?? template.core;
  for (const pattern of patterns.slice(0, core)) add(pick(pattern));

  // Time left goes to the muscle group that is furthest behind this week: sets count per muscle, not per exercise.
  const lastWeek = done.filter((l) => l.day > addDays(date, -7)).flatMap((l) => l.items);
  const gain = (x, groups, week) => [...x.main.map((m) => [m, 1]), ...x.help.map((m) => [m, 0.5])]
    .filter(([m]) => groups.includes(m)).reduce((sum, [m, w]) => sum + w * Math.max(0, WEEKLY_SETS - (week[m] ?? 0)), 0);
  const region = (x) => (isLeg(x) ? "legs" : REGIONS[x.pattern] ?? x.pattern);
  const sameRegion = (x) => items.filter((i) => region(exercise(i.id)) === region(x)).length;
  // A full body day has at most three leg exercises, or half of a long session.
  const balanced = (x) => day.type !== "full" || !isLeg(x) || sameRegion(x) + 1 <= Math.max(3, (items.length + 1) / 2);
  // Full body: one exercise per movement; a second press or row waits for the next session.
  const perPattern = day.type === "full" ? 1 : 2;
  // One core exercise, and one squat and one hinge: a second heavy leg lift adds fatigue more than growth (own choice).
  const room = (x) => items.filter((i) => exercise(i.id).pattern === x.pattern).length < (["core", "squat", "hinge"].includes(x.pattern) ? 1 : perPattern);
  const options = [...new Set([...patterns.slice(core), ...own.filter((x) => template.fits(x) && !(day.lightLegs && isLeg(x))).map((x) => x.pattern)])];
  for (const tried = new Set(); ;) {
    const week = setsPerMuscle([...lastWeek, ...items]);
    const [next] = options.map(pick).filter((x) => x && !tried.has(x.id) && balanced(x) && room(x))
      // The big muscle groups first, then arms and calves; ties go to the exercise that trains most.
      .sort((x, y) => gain(y, MAIN_GROUPS, week) - gain(x, MAIN_GROUPS, week) || gain(y, SMALL_GROUPS, week) - gain(x, SMALL_GROUPS, week)
        || BIG.includes(y.pattern) - BIG.includes(x.pattern));
    if (!next) break;
    tried.add(next.id);
    add(next);
  }
  // Big lifts first: the exercise done first gains most strength.
  const small = (i) => Number(!BIG.includes(exercise(i.id).pattern));
  items.sort((i, j) => small(i) - small(j));
  const push = items.find((i) => ["hpush", "vpush"].includes(exercise(i.id).pattern));
  const pull = items.find((i) => PULLS.includes(exercise(i.id).pattern));
  if (!paired && push && pull) notes.push(t`Wil je tijd winnen? Doe ${push.name} en ${pull.name} om en om: een set van de een, dan meteen een set van de ander.`);

  let why;
  if (factor < 1) why = t`Welkom terug. Je trainde ${gap} dagen niet, dus je begint lichter. Je kracht komt snel terug.`;
  else if (tired) why = t`Je bent moe, dus vandaag lichter en korter.`;
  else if (checkin === "time") why = t`Weinig tijd, dus alleen de belangrijkste oefeningen.`;
  else if (novice) why = t`Leer eerst de bewegingen. Daarna worden de gewichten zwaarder.`;
  else if (day.type === "upper" && runRoles(state)[(weekday(date) % 7) + 1] && strength.days.length <= 3) why = t`Geen benen vandaag, want morgen is een zware of lange looptraining.`;
  else if (left !== null && left <= 7) why = t`Je Hyrox komt eraan: minder sets, zodat je fris start.`;
  else why = { hyrox: t`Sterke benen en een sterke rug maken de onderdelen lichter. Je conditie bouw je vooral met hardlopen op.`, strength: t`Zwaar en weinig herhalingen. Neem de tijd tussen je sets.`, muscle: t`Genoeg sets met een stevig gewicht: daar groeien je spieren van.`, running: t`Sterke benen maken je hardlopen zuiniger.`, fit: t`Je hele week telt. Regelmaat is belangrijker dan zwaar.` }[strength.goal];
  return { type: day.type, title: tr(template.title), why, items, paired, minutes: Math.round(used / 5) * 5, notes };
}

/** Days until the Hyrox (negative after it), or null when there is no Hyrox date. */
function raceDays(state, date) {
  const { goal, goalDate } = state.profile;
  return state.strength.goal === "hyrox" && goal === "hyrox" && goalDate ? daysBetween(date, goalDate) : null;
}

/**
 * How far the circuit has grown. The stations always move on, so each gets its turn;
 * how heavy it felt only sets the size: too heavy = one step lighter than that one, too light = two steps up.
 */
function circuitLevel(done) {
  return done.filter((l) => l.type === "hyrox").reduce((level, l) => (l.hard ? Math.max(0, level - 1) : level + (l.easy ? 2 : 1)), 0);
}

/** The weekly Hyrox circuit: rounds of 1 km running and one station. */
function circuitSession(state, date, today, { count, level }, left) {
  const checkin = state.checkins[date];
  if (painActive(state, today)) return restDay(t`Rustdag`, t`Je gaf bij hardlopen pijn aan. Daarom vandaag geen circuit, want daarin loop je ook.`);
  const plan = circuit(state.strength.hyrox ?? {}, level, left, checkin, count);
  const fitness = estimateFitness(state, today);
  // About half marathon pace: hard, but every round the same (own choice).
  const pace = fitness ? t`Loop elke kilometer op ongeveer ${formatPace(trainingPaces(fitness.value).half)}, elke ronde even snel.` : t`Loop elke kilometer stevig, maar zo dat je elke ronde even snel kunt.`;
  const why = {
    rehearsal: t`Generale repetitie: de tweede helft van de wedstrijd, op wedstrijdafstand. Daar lopen de meeste mensen het meest tijd in.`,
    sharpen: t`Je Hyrox is bijna. Een kort circuit om scherp te blijven, zonder moe te worden.`,
  }[plan.kind] ?? (checkin === "heavy" ? t`Je bent moe, dus vandaag minder en korter.` : t`Hier oefen je wat de wedstrijd zwaar maakt: meteen weer goed lopen na een onderdeel.`);
  const notes = [
    t`Begin met 10 minuten rustig inlopen. Daarna zonder pauze: na elk onderdeel loop je meteen weer weg.`,
    pace,
    state.strength.hyrox?.sled ? t`De slee of het gewicht te zwaar? Neem wat lichter, zodat je kunt blijven bewegen.` : t`Het gewicht te zwaar? Neem wat lichter, zodat je kunt blijven bewegen.`,
  ];
  return { type: "hyrox", title: t`Hyrox-circuit`, why, items: plan.items, circuit: true, minutes: plan.minutes, notes };
}

// ---------- logging ----------

/** Turns a planned session plus someone's changes into a log entry. */
export function liftEntry(session, day, edits = {}) {
  const items = session.items.filter((i) => !edits[i.id]?.skip && !edits[i.id]?.sore).map((i) => {
    const e = edits[i.id] ?? {};
    const item = { id: i.id, sets: i.sets, weight: e.weight ?? i.weight, reps: e.reps ?? i.reps, target: i.target, lo: i.lo, hi: i.hi };
    if (i.light) item.light = true;
    if (i.back) item.back = true;
    return item;
  });
  return { day, type: session.type, items };
}

/**
 * An exercise someone did on top of the plan. Its own repetitions are the range,
 * so the next planned session converts it to the goal like any other own result.
 */
export const extraItem = ({ id, sets, weight, reps }) => ({ id, sets, weight, reps, target: reps, lo: reps, hi: reps, extra: true });

/** Where each exercise of a workout goes next time: the first planned session with it, within two weeks. */
export function nextUp(state, lift) {
  const want = lift.items.filter((i) => !i.light && i.weight !== null && exercise(i.id).pattern !== "station").map((i) => i.id);
  const found = {};
  for (let d = addDays(lift.day, 1); d <= addDays(lift.day, 14) && Object.keys(found).length < want.length; d = addDays(d, 1)) {
    for (const item of planLift(state, d, lift.day).items) if (want.includes(item.id) && !found[item.id]) found[item.id] = { ...item, day: d };
  }
  return want.map((id) => found[id]).filter(Boolean);
}

/** The last gym day that passed without an answer, at most a week ago. */
export function unanswered(state, today) {
  const plan = weekPlan(state);
  for (let d = addDays(today, -1); d > addDays(today, -7) && d >= state.strength.startedOn; d = addDays(d, -1)) {
    if (state.lifts.some((l) => l.day >= d) || state.liftAnswered >= d) return null;
    if (plan[weekday(d)] && state.checkins[d] !== "sick") return d;
  }
  return null;
}

// ---------- progress ----------

/** The coming sessions as log entries, as if every session succeeds. */
function simulate(state, today, days) {
  const test = { ...state, lifts: [...state.lifts], checkins: {} };
  const start = test.lifts.some((l) => l.day === today) ? addDays(today, 1) : today;
  for (let d = start; d < addDays(start, days); d = addDays(d, 1)) {
    const session = planLift(test, d);
    if (session.items.length) test.lifts.push(liftEntry(session, d));
  }
  return test.lifts;
}

export function liftProgress(state, today) {
  // Hyrox stations change distance every week: they are no lifts to follow.
  const ids = [...new Set(state.lifts.flatMap((l) => l.items.map((i) => i.id)))].filter((id) => exercise(id).pattern !== "station");
  const ahead = { lifts: simulate(state, today, 28) };
  const rows = ids.map((id) => {
    const own = results(state, id, addDays(today, 1));
    return own.length ? { id, name: exercise(id).name, first: own[0], now: own[own.length - 1], later: lastResult(ahead, id) } : null;
  }).filter(Boolean);
  return { rows, sets: weeklySets(state, today) };
}

/** Sets per muscle group in the coming seven days; a helping muscle counts half. */
export function weeklySets(state, today) {
  return setsPerMuscle(simulate(state, today, 7).slice(state.lifts.length).flatMap((l) => l.items));
}

function setsPerMuscle(items) {
  const total = {};
  for (const item of items) {
    const x = exercise(item.id);
    for (const m of x.main) total[m] = (total[m] ?? 0) + item.sets;
    for (const m of x.help) total[m] = (total[m] ?? 0) + item.sets / 2;
  }
  return total;
}
