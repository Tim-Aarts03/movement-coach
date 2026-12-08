// Hyrox: the race stations and the weekly circuit that practises them. Pure functions, no storage.
// Sources: knowledge/running_principles.md §9 (official rulebook, season 26/27).

import { lang, t } from "./i18n.js";

export const DIVISIONS = { wo: "Vrouwen Open", wp: "Vrouwen Pro", mo: "Mannen Open", mp: "Mannen Pro" };
// Women Pro races with the weights of Men Open.
const CLASS = { wo: 0, wp: 1, mo: 1, mp: 2 };

// unit: m (metres), reps or sec. load: kg per division class; each = per hand.
// Same shape as an exercise, so the strength screens can show and log a station.
const S = (id, name, unit, cue, extra = {}) => ({ id, name, pattern: "station", unit, step: 1, cue, main: [], help: [], ...extra });
export const STATIONS = [
  S("skierg", "SkiErg", "m", "Trek met je hele lichaam: eerst heupen, dan armen.", { noWeight: true }),
  S("sledpush", "Sled push", "m", "Armen bijna gestrekt, laag blijven en kleine snelle passen.", { load: [102, 152, 202] }),
  S("sledpull", "Sled pull", "m", "Loop achteruit en trek hand over hand aan het touw.", { load: [78, 103, 153] }),
  S("bbj", "Burpee broad jump", "m", "Borst op de grond, dan met twee voeten tegelijk vooruit springen.", { noWeight: true }),
  S("rowing", "Rowing", "m", "Duw eerst met je benen, trek daarna pas met je armen.", { noWeight: true }),
  S("farmers", "Farmers carry", "m", "Schouders laag, rechtop en vlot doorlopen.", { load: [16, 24, 32], each: true }),
  S("sandbaglunge", "Sandbag lunges", "m", "Zandzak op je schouders, je achterste knie raakt kort de grond. Geen zandzak? Neem een dumbbell.", { load: [10, 20, 30] }),
  S("wallball", "Wall balls", "reps", "Zak in een squat en gooi de bal bij het omhoogkomen tegen het doel.", { load: [4, 6, 9] }),
  // Stand-ins for a gym without a sled, SkiErg or rowing machine (own choice). Pushing has no safe stand-in: it is left out.
  S("ropepull", "Heavy cable row", "reps", "Kies een zwaar gewicht en trek krachtig, net als aan het touw van de slee.", { noWeight: true }),
  S("kbswings", "Kettlebell swings", "reps", "De kracht komt uit je heupen. Kies een kettlebell die je 20 keer vlot zwaait.", { noWeight: true }),
];
const RACE = [["skierg", 1000, 50], ["sledpush", 50, 5], ["sledpull", 50, 5], ["bbj", 80, 10], ["rowing", 1000, 50], ["farmers", 200, 10], ["sandbaglunge", 100, 10], ["wallball", 100, 5]];
// Minutes per station at race distance for a recreational athlete (own estimate), plus 1 km running.
const MINUTES = { skierg: 5, sledpush: 3, sledpull: 4, bbj: 5, rowing: 5, farmers: 2, sandbaglunge: 5, wallball: 6 };
const RUN_MINUTES = 6;

const station = (id) => STATIONS.find((x) => x.id === id);
const round = (value, step) => Math.max(step, Math.round(value / step) * step);

/** The wall ball target: 2.70 m for women, 3.00 m for men. */
export const target = (division) => (division?.[0] === "w" ? "2.70" : "3.00").replace(".", lang === "nl" ? "," : ".");

/** The station as someone can do it in their own gym; null when it cannot be done there. */
function swap(id, amount, gear) {
  if (id === "skierg" && !gear.ski) return gear.row ? ["rowing", amount, t`In plaats van de SkiErg`] : ["kbswings", Math.min(100, round((amount * 60) / 1000, 5)), t`In plaats van de SkiErg`];
  if (id === "rowing" && !gear.row) return gear.ski ? ["skierg", amount, t`In plaats van roeien`] : ["kbswings", Math.min(100, round((amount * 60) / 1000, 5)), t`In plaats van roeien`];
  if (id === "sledpush" && !gear.sled) return null;
  if (id === "sledpull" && !gear.sled) return ["ropepull", round(amount * 0.4, 1), t`In plaats van de slee`];
  return [id, amount, ""];
}

/**
 * The circuit: rounds of 1 km running plus one station.
 * `level` = how far it has grown, `count` = circuits done before; `left` = days until the race, or null.
 * It grows from 3 rounds at half the race distance to 6 at full distance.
 * About three weeks out: a rehearsal of the second half of the race, where runs slow down most.
 */
export function circuit(hyrox, level, left = null, checkin = null, count = level) {
  let rounds = Math.min(6, 3 + Math.floor(level / 2));
  let share = Math.min(1, 0.5 + 0.1 * level);
  // The stations move on with every circuit done, whatever its size.
  let start = (count * 3) % RACE.length;
  let kind = "build";
  if (left !== null && left >= 15 && left <= 21) [rounds, share, start, kind] = [4, 1, 4, "rehearsal"];
  else if (left !== null && left <= 7) [rounds, share, kind] = [2, 0.5, "sharpen"];
  else if (left !== null && left <= 14) rounds = Math.min(rounds, 4);
  if (checkin === "heavy") [rounds, share] = [Math.max(2, rounds - 2), Math.min(share, 0.6)];
  if (checkin === "time") rounds = Math.min(rounds, 3);

  const c = CLASS[hyrox.division] ?? 0;
  const items = [];
  let minutes = 10; // warm-up
  for (let i = 0; i < RACE.length && items.length < rounds; i++) {
    const [raceId, full, step] = RACE[(start + i) % RACE.length];
    const done = swap(raceId, round(full * share, step), hyrox);
    if (!done || items.some((x) => x.id === done[0])) continue;
    const [id, amount, instead] = done;
    const x = station(id);
    const weight = x.load ? x.load[c] : null;
    const notes = [t`Ronde ${items.length + 1}: eerst 1 km lopen`, instead, id === "wallball" ? t`Doel op ${target(hyrox.division)} m` : ""];
    items.push({ id, name: x.name, sets: 1, reps: amount, target: amount, lo: amount, hi: amount, weight, note: notes.filter(Boolean).join(". ") });
    minutes += RUN_MINUTES + MINUTES[raceId] * share;
  }
  return { kind, items, minutes: Math.round(minutes / 5) * 5 };
}
