// Small helpers shared by the running and strength screens.

import { DAY_NAMES } from "./engine.js";

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const longDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });
export const shortDate = (iso) => new Date(iso + "T12:00:00").toLocaleDateString("nl-NL", { day: "numeric", month: "short" });
export const runDate = (iso) => shortDate(iso) + (iso.slice(0, 4) === today().slice(0, 4) ? "" : ` ${iso.slice(0, 4)}`);
export const decimal = (text) => {
  const value = Number(String(text).trim().replace(",", "."));
  return String(text).trim() && Number.isFinite(value) ? value : null;
};

export const chips = (name, options, selected, type = "radio") => `<div class="chips">${options.map(([value, label]) => `
  <label class="chip"><input type="${type}" name="${name}" value="${value}" ${[].concat(selected).includes(value) ? "checked" : ""}><span>${label}</span></label>`).join("")}</div>`;

export const dayChips = (name, selected) => `<div class="days">${DAY_NAMES.slice(1).map((day, i) => `
  <label class="chip"><input type="checkbox" name="${name}" value="${i + 1}" aria-label="${day}" ${selected.includes(i + 1) ? "checked" : ""}><span>${day.slice(0, 2)}</span></label>`).join("")}</div>`;
