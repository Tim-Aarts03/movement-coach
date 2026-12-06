// Small helpers shared by the running and strength screens.

import { locale } from "./i18n.js";

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const longDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
export const shortDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString(locale(), { day: "numeric", month: "short" });
export const runDate = (iso) => shortDate(iso) + (iso.slice(0, 4) === today().slice(0, 4) ? "" : ` ${iso.slice(0, 4)}`);
export const decimal = (text) => {
  const value = Number(String(text).trim().replace(",", "."));
  return String(text).trim() && Number.isFinite(value) ? value : null;
};

/** Day of the week by number, 1 is Monday, in the visitor's language. */
export const dayName = (n) => new Date(2024, 0, n, 12).toLocaleDateString(locale(), { weekday: "long" }); // 1 Jan 2024 was a Monday
/** Just the day of the week of a date, as in "Heb je dinsdag getraind?". */
export const weekdayOf = (iso) => new Date(iso + "T12:00:00").toLocaleDateString(locale(), { weekday: "long" });

export const chips = (name, options, selected, type = "radio") => `<div class="chips">${options.map(([value, label]) => `
  <label class="chip"><input type="${type}" name="${name}" value="${value}" ${[].concat(selected).includes(value) ? "checked" : ""}><span>${label}</span></label>`).join("")}</div>`;

export const dayChips = (name, selected) => `<div class="days">${[1, 2, 3, 4, 5, 6, 7].map(dayName).map((day, i) => `
  <label class="chip"><input type="checkbox" name="${name}" value="${i + 1}" aria-label="${day}" ${selected.includes(i + 1) ? "checked" : ""}><span>${day.slice(0, 2)}</span></label>`).join("")}</div>`;
