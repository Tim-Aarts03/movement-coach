// Reads a Strava bulk export on the user's own device. Nothing is uploaded.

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

/** Finds activities.csv through the zip index, so a huge export is never loaded whole. */
async function activitiesFromZip(file) {
  const problem = new Error(t`Deze zip kan ik niet lezen. Pak hem uit en kies het bestand activities.csv.`);
  const tail = new DataView(await file.slice(Math.max(0, file.size - 65_557)).arrayBuffer());
  let end = tail.byteLength - 22;
  while (end >= 0 && tail.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw problem;
  const size = tail.getUint32(end + 12, true);
  const offset = tail.getUint32(end + 16, true);
  if (offset === 0xffffffff) throw problem;
  const dir = new DataView(await file.slice(offset, offset + size).arrayBuffer());
  let p = 0;
  while (p + 46 <= dir.byteLength && dir.getUint32(p, true) === 0x02014b50) {
    const nameLength = dir.getUint16(p + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(dir.buffer, p + 46, nameLength));
    if (/(^|\/)activities\.csv$/.test(name) && !name.startsWith("__MACOSX")) {
      const method = dir.getUint16(p + 10, true);
      const packed = dir.getUint32(p + 20, true);
      const start = dir.getUint32(p + 42, true);
      const local = new DataView(await file.slice(start, start + 30).arrayBuffer());
      const from = start + 30 + local.getUint16(26, true) + local.getUint16(28, true);
      const data = file.slice(from, from + packed);
      if (method === 0) return data.text();
      if (method !== 8 || typeof DecompressionStream === "undefined") throw problem;
      return new Response(data.stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }
    p += 46 + nameLength + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
  }
  throw new Error(t`In deze zip zit geen activities.csv. Kies de zip die je via de mail van Strava kreeg.`);
}

export async function readExport(file) {
  const magic = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  const isZip = magic[0] === 0x50 && magic[1] === 0x4b;
  return parseActivities(isZip ? await activitiesFromZip(file) : await file.text());
}

/** A run the user logged here wins over Strava on the same day, because it holds feel and pain. */
export function mergeRuns(existing, imported) {
  const own = existing.filter((r) => r.source === "log");
  const logged = new Set(own.map((r) => r.day));
  return [...own, ...imported.filter((r) => !logged.has(r.day))].sort((a, b) => a.day.localeCompare(b.day));
}
