// Reads a Strava or Garmin export on the user's own device. Nothing is uploaded.

import { t } from "./i18n.js";

const MONTHS = { jan: 1, feb: 2, mrt: 3, mar: 3, maa: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, dec: 12 };
const COLUMNS = {
  date: ["Datum van activiteit", "Activity Date"],
  type: ["Activiteitstype", "Activity Type"],
  distance: ["Afstand", "Distance"],
  moving: ["Beweegtijd", "Moving Time"],
  hr: ["Gemiddelde hartslag", "Average Heart Rate"],
  maxHr: ["Max. hartslag", "Max Heart Rate"],
};

export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const endRow = () => {
    row.push(field);
    if (row.length > 1) rows.push(row);
    row = [];
    field = "";
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") endRow();
    else if (c !== "\r") field += c;
  }
  endRow();
  return rows;
}

function number(text) {
  const value = parseFloat(String(text ?? "").replace(",", "."));
  return Number.isFinite(value) ? value : null;
}

/** '2 dec 2026, 11:26:06' (Dutch) or 'Dec 2, 2026, 11:26:06 AM' (English). */
export function parseDate(text) {
  const [a, b, year] = text.replace(/,/g, " ").split(/\s+/);
  const [day, month] = /^\d/.test(a) ? [a, b] : [b, a];
  const m = MONTHS[String(month).slice(0, 3).toLowerCase()];
  if (!m || !/^\d{4}$/.test(year ?? "")) return null;
  return `${year}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseActivities(text) {
  const [header, ...rows] = parseCsv(text.replace(/^﻿/, ""));
  if (!header) throw new Error(t`Dit is geen Strava-export. Kies de zip van Strava, of het bestand activities.csv.`);
  // Strava repeats some column names; the last one holds metres and seconds.
  const at = {};
  for (const [key, names] of Object.entries(COLUMNS)) at[key] = Math.max(...names.map((n) => header.lastIndexOf(n)));
  if (at.date < 0 || at.type < 0 || at.distance < 0 || at.moving < 0) {
    throw new Error(t`Ik herken dit bestand niet. Kies activities.csv uit een Strava-export in het Nederlands of Engels.`);
  }
  const runs = [];
  const peaks = [];
  for (const row of rows) {
    if (!/^(run|hardloop|trail ?run|virtual run|virtuele? (hardloop|run))/i.test(row[at.type] ?? "")) continue;
    const day = parseDate(row[at.date] ?? "");
    const metres = number(row[at.distance]);
    const seconds = number(row[at.moving]);
    if (!day || !(metres >= 100) || !(seconds >= 30)) continue; // also skips a watch started by accident
    const peak = number(row[at.maxHr]);
    if (peak && peak < 225) peaks.push(peak);
    runs.push({ day, km: Math.round(metres / 10) / 100, time_s: Math.round(seconds), hr: number(row[at.hr]), source: "strava" });
  }
  runs.sort((a, b) => a.day.localeCompare(b.day)); // Strava does not guarantee an order
  peaks.sort((a, b) => b - a);
  // Second highest, because a wrist sensor sometimes records one false peak.
  return { runs, maxHr: peaks.length ? Math.round(peaks[Math.min(1, peaks.length - 1)]) : null };
}

// ---------- Garmin ----------

// Garmin activity types for running: running, treadmill_running, trail_running, track_running, indoor_running...
const GARMIN_RUN = /(^|_)run(ning)?($|_)/;

/** Runs from Garmin's summarizedActivities.json: distance in centimetres, times in milliseconds. */
export function parseGarmin(texts) {
  if (texts.every((text) => !text.includes("summarizedActivitiesExport"))) {
    throw new Error(t`Ik herken dit bestand niet. Kies de zip die je van Garmin of Strava kreeg.`);
  }
  const runs = [];
  const peaks = [];
  const seen = new Set();
  for (const text of texts) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(t`Ik herken dit bestand niet. Kies de zip die je van Garmin of Strava kreeg.`);
    }
    const list = (Array.isArray(data) ? data : [data]).flatMap((part) => part?.summarizedActivitiesExport ?? []);
    for (const a of list) {
      if (!GARMIN_RUN.test(String(a?.activityType ?? "")) || seen.has(a.activityId)) continue;
      seen.add(a.activityId);
      // startTimeLocal is the clock time where the run started, stored as if it were UTC.
      const day = Number.isFinite(a.startTimeLocal) ? new Date(a.startTimeLocal).toISOString().slice(0, 10) : null;
      const metres = a.distance / 100;
      const seconds = (a.movingDuration || a.duration) / 1000;
      if (!day || !(metres >= 100) || !(seconds >= 30)) continue; // also skips a watch started by accident
      if (a.maxHr && a.maxHr < 225) peaks.push(a.maxHr);
      runs.push({ day, km: Math.round(metres / 10) / 100, time_s: Math.round(seconds), hr: a.avgHr ? Math.round(a.avgHr) : null, source: "garmin" });
    }
  }
  runs.sort((a, b) => a.day.localeCompare(b.day));
  peaks.sort((a, b) => b - a);
  return { runs, maxHr: peaks.length ? Math.round(peaks[Math.min(1, peaks.length - 1)]) : null };
}

// ---------- zip ----------

/** Reads only the files we need through the zip index, so a huge export is never loaded whole. */
async function filesFromZip(file, wanted) {
  const problem = new Error(t`Deze zip kan ik niet lezen. Pak hem uit en kies het bestand activities.csv (Strava) of summarizedActivities.json (Garmin).`);
  const tail = new DataView(await file.slice(Math.max(0, file.size - 65_557)).arrayBuffer());
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw problem;
  const size = tail.getUint32(end + 12, true);
  const offset = tail.getUint32(end + 16, true);
  if (offset === 0xffffffff) throw problem;
  const dir = new DataView(await file.slice(offset, offset + size).arrayBuffer());
  const found = [];
  let p = 0;
  while (p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50) {
    const nameLength = dir.getUint16(p + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLength));
    if (wanted.test(name) && !name.startsWith("__MACOSX")) {
      const method = dir.getUint16(p + 10, true);
      const packed = dir.getUint32(p + 20, true);
      const start = dir.getUint32(p + 42, true);
      const local = new DataView(await file.slice(start, start + 30).arrayBuffer());
      const from = start + 30 + local.getUint16(26, true) + local.getUint16(28, true);
      const data = file.slice(from, from + packed);
      if (method === 0) found.push({ name, text: await data.text() });
      else if (method !== 8 || typeof DecompressionStream === "undefined") throw problem;
      else found.push({ name, text: await new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text() });
    }
    p += 46 + nameLength + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
  }
  return found;
}

const STRAVA_FILE = /(^|\/)activities\.csv$/;
// Garmin splits the list over several numbered files for big accounts: _1_, _2_...
const GARMIN_FILE = /(^|\/)[^/]*summarizedActivities\.json$/;

/** A Strava or Garmin export, as a zip or as the single file inside it. */
export async function readExport(file) {
  const magic = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  const isZip = magic[0] === 0x50 && magic[1] === 0x4b;
  if (!isZip) {
    const text = await file.text();
    return /^\s*[[{]/.test(text) ? parseGarmin([text]) : parseActivities(text);
  }
  const files = await filesFromZip(file, new RegExp(`${STRAVA_FILE.source}|${GARMIN_FILE.source}`));
  const strava = files.find((f) => STRAVA_FILE.test(f.name));
  if (strava) return parseActivities(strava.text);
  if (files.length) return parseGarmin(files.map((f) => f.text));
  throw new Error(t`In deze zip zitten geen loopjes van Strava of Garmin. Kies de zip die je via hun mail kreeg.`);
}

/**
 * A run the user logged here wins over an export on the same day, because it holds feel and pain.
 * A new export replaces the older one from the same app and the estimates; runs from the other app stay on other days.
 */
export function mergeRuns(existing, imported) {
  const own = existing.filter((r) => r.source === "log");
  const logged = new Set(own.map((r) => r.day));
  const fresh = imported.filter((r) => !logged.has(r.day));
  const covered = new Set([...logged, ...fresh.map((r) => r.day)]);
  const from = new Set(imported.map((r) => r.source));
  const other = existing.filter((r) => !["log", "estimate"].includes(r.source) && !from.has(r.source) && !covered.has(r.day));
  return [...own, ...fresh, ...other].sort((a, b) => a.day.localeCompare(b.day));
}
