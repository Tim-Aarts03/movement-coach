// Screens of the strength coach. The rules live in strength.js.

import { addDays, emptyState, formatKm, weekday } from "./engine.js";
import { clearDraft, loadDraft, saveDraft } from "./state.js";
import { EXERCISES, exercise } from "./exercises.js";
import { GOALS, lastResult, liftEntry, liftProgress, planLift, unanswered } from "./strength.js";
import { lang, t, tr } from "./i18n.js";
import { chips, dayChips, decimal, longDate, runDate, today, weekdayOf } from "./ui.js";

// Set by app.js: { state, store(), render(focus), say(text) }
let app;
export const connect = (object) => { app = object; };

let open = null; // another day's session: { plan: planned day, log: day it counts for }
export const closeSession = () => { open = null; };

// ---------- shared pieces ----------

const kg = (item) => {
  const x = exercise(item.id);
  if (item.weight === null) return "";
  if (x.body && !item.weight) return x.range ? "" : t`zonder extra gewicht`;
  return `${x.body ? "+ " : ""}${number(item.weight)} kg${x.each ? t` per hand` : ""}`;
};
const repsLabel = (x) => (x.timed ? t`Seconden` : t`Herhalingen`);
const work = (item) => `${item.sets} × ${item.reps}${exercise(item.id).timed ? " sec" : ""}${kg(item) && `, ${kg(item)}`}`;
const weightLabel = (x) => (x.body ? t`Extra gewicht in kg` : x.each ? t`Kg per hand` : t`Gewicht in kg`);
const number = (value) => (value === null || value === undefined ? "" : lang === "nl" ? String(value).replace(".", ",") : String(value));
const minutes = (seconds) => formatKm(seconds / 60);

function restText(items) {
  const rest = items.map((i) => i.rest);
  const [low, high] = [Math.min(...rest), Math.max(...rest)];
  return high > low ? t`Rust ${minutes(low)} tot ${minutes(high)} minuten tussen je sets.` : t`Rust ${minutes(low)} minuten tussen je sets.`;
}

const planList = (items) => `<ul class="coming">${items.map((i) => `<li><span>${i.name}</span><span>${work(i)}<br><span class="hint">${i.note}</span></span></li>`).join("")}</ul>`;

export function demoLift(kind) {
  const day = "2026-12-08";
  const demo = emptyState("2026-10-01");
  demo.profile.runDays = [];
  demo.strength = {
    startedOn: "2026-10-01", goal: "muscle", days: [2, 5], minutes: 60,
    exercises: [["legpress", 100, 10], ["bench", 50, 9], ["row", 45, 11], ["rdl", 50, 10], ["pulldown", 45, 9]].map(([id, weight, reps]) => ({ id, weight, reps })),
  };
  demo.lifts = [liftEntry(planLift(demo, "2026-11-13"), kind === "away" ? "2026-11-17" : "2026-12-01")];
  if (kind === "heavy") demo.checkins[day] = "heavy";
  const session = planLift(demo, day);
  return `${planList(session.items.slice(0, 4))}<div class="demo-text"><h3>${session.title}</h3><p>${session.why}</p></div>`;
}

// ---------- setup and settings ----------

const GROUPS = {
  "Benen en billen": ["squat", "legextension", "hinge", "glute", "adductor", "legcurl", "calf"],
  Borst: ["hpush", "fly"],
  Rug: ["hpull", "vpull", "traps"],
  Schouders: ["vpush", "lateral", "reardelt"],
  Armen: ["biceps", "triceps", "forearm"],
  "Buik en onderrug": ["core", "lowback"],
};
const chosen = (n) => (n === 1 ? t`1 oefening gekozen` : n ? t`${n} oefeningen gekozen` : t`Nog geen oefeningen gekozen`);

function exerciseRow(x, own, state) {
  const known = state?.strength ? lastResult(state, x.id) : null;
  return `<div class="pick" data-find="${`${x.name} ${x.main.map(tr).join(" ")}`.toLowerCase()}"><label class="check"><input type="checkbox" name="exercise" value="${x.id}" ${own ? "checked" : ""}> ${x.name}${known ? ` <span class="hint">${t`nu ${work(known)}`}</span>` : ""}</label>
    ${known ? "" : `<div class="fields">
      <div class="field"><label for="w-${x.id}">${weightLabel(x)}</label><input id="w-${x.id}" name="w-${x.id}" inputmode="decimal" value="${number(own?.weight)}"></div>
      <div class="field"><label for="r-${x.id}">${repsLabel(x)}</label><input id="r-${x.id}" name="r-${x.id}" inputmode="numeric" value="${own?.reps ?? (x.timed ? 30 : 10)}"></div></div>`}</div>`;
}

function fields(state) {
  const s = state?.strength ?? { goal: "strength", days: state?.profile.gymDays ?? [], minutes: 60, exercises: [] };
  const own = Object.fromEntries(s.exercises.map((e) => [e.id, e]));
  return `
  <fieldset><legend>${t`Wat is je doel?`}</legend>${chips("liftGoal", Object.entries(GOALS).map(([key, label]) => [key, tr(label)]), s.goal)}</fieldset>
  <fieldset><legend>${t`Op welke dagen ga je naar de sportschool?`}</legend>${dayChips("liftDays", s.days)}
    <p class="hint">${t`Twee keer per week is genoeg om sterker te worden.`}</p></fieldset>
  <fieldset><legend>${t`Hoeveel tijd heb je per keer?`}</legend>${chips("minutes", [30, 45, 60, 75, 90].map((m) => [m, `${m} min`]), s.minutes)}</fieldset>
  <fieldset><legend>${t`Welke oefeningen doe je nu?`}</legend>
    <p class="hint">${t`Vink alles aan wat je doet. De coach kiest hieruit per training de oefeningen die je spieren het best trainen, en houdt ze zes weken vast. Begin je net? Sla dit over, dan kiest de coach.`}</p>
    <div class="field"><label for="find">${t`Zoek op naam of spiergroep`}</label><input type="search" id="find" placeholder="leg press" autocomplete="off"></div>
    <p id="chosen" role="status">${chosen(s.exercises.length)}</p>
    ${Object.entries(GROUPS).map(([name, patterns]) => {
      const list = EXERCISES.filter((x) => patterns.includes(x.pattern));
      return `<details ${list.some((x) => own[x.id]) ? "open" : ""}><summary>${tr(name)}</summary>${list.map((x) => exerciseRow(x, own[x.id], state)).join("")}</details>`;
    }).join("")}
    <p class="hint">${t`Staat je oefening er niet bij? Kies de oefening die er het meest op lijkt.`}</p>
  </fieldset>`;
}

export const setupView = (state) => `<div class="page"><h1>${t`Je krachtschema`}</h1>
  <form id="lift-setup" novalidate>${fields(state)}
    <div class="notice"><p>${t`Heb je een hart- of vaatziekte, ben je zwanger of heb je een blessure? Overleg eerst met je huisarts of fysiotherapeut.`}</p></div>
    <p class="error" id="form-error" role="alert"></p>
    <div class="row"><button class="primary">${t`Maak mijn schema`}</button></div></form></div>`;

export const settingsForm = (state) => `<form id="lift-settings" novalidate>${fields(state)}
  <p class="error" id="form-error" role="alert"></p>
  <div class="row"><button class="primary">${t`Bewaar wijzigingen`}</button></div></form>`;

export function readSetup(form, state) {
  const data = new FormData(form);
  const days = data.getAll("liftDays").map(Number);
  if (!days.length) throw new Error(t`Kies minstens één dag.`);
  const exercises = data.getAll("exercise").map((id) => {
    const known = state?.strength ? lastResult(state, id) : null;
    if (known) return { id, weight: known.weight, reps: known.reps };
    const x = exercise(id);
    const text = data.get(`w-${id}`).trim();
    const weight = text ? decimal(text) : x.body ? 0 : null;
    const reps = Number(data.get(`r-${id}`));
    if (text && !(weight >= 0 && weight <= 500)) throw new Error(t`Controleer het gewicht bij ${x.name}.`);
    if (!(Number.isInteger(reps) && reps >= 1 && reps <= 100)) throw new Error(t`Vul bij ${x.name} 1 tot 100 ${repsLabel(x).toLowerCase()} in.`);
    return { id, weight, reps };
  });
  return { startedOn: state?.strength?.startedOn ?? today(), goal: data.get("liftGoal"), days, minutes: Number(data.get("minutes")), exercises };
}

/** Shows only matching exercises; without a search term, only the groups with a choice stay open. */
document.addEventListener("input", ({ target }) => {
  if (target.id !== "find") return;
  const words = target.value.toLowerCase().split(/[\s-]+/).filter(Boolean);
  for (const row of document.querySelectorAll(".pick")) row.hidden = !words.every((w) => row.dataset.find.includes(w));
  for (const group of new Set([...document.querySelectorAll(".pick")].map((row) => row.parentElement))) {
    group.hidden = !group.querySelector(".pick:not([hidden])");
    group.open = words.length > 0 || Boolean(group.querySelector(":checked"));
  }
});
document.addEventListener("keydown", (event) => {
  if (event.target.id === "find" && event.key === "Enter") event.preventDefault(); // would save the form
});

// ---------- today ----------

/** The session on screen: today's, a missed one, or the next one done early. */
function shown(now) {
  const { plan, log } = open ?? { plan: now, log: now };
  return { session: planLift(app.state, plan, plan > now ? now : plan), log };
}

function nextSession(state, now) {
  for (let i = 1; i < 15; i++) {
    const day = addDays(now, i);
    const session = planLift(state, day, now);
    if (session.items.length) return { day, session };
  }
  return null;
}

function didText(item, edit = {}) {
  if (edit.sore) return t`Overgeslagen door pijn`;
  if (edit.skip) return t`Overgeslagen`;
  return work({ ...item, weight: edit.weight ?? item.weight, reps: edit.reps ?? item.reps });
}

function liftRow(item, draft) {
  const x = exercise(item.id);
  const edit = draft.edits[x.id] ?? {};
  const weight = `<div class="field"><label for="did-w-${x.id}">${weightLabel(x)}</label><input id="did-w-${x.id}" data-edit="weight" inputmode="decimal" value="${number(edit.weight ?? item.weight)}"></div>`;
  const unknown = item.weight === null;
  return `<li class="lift" data-id="${x.id}">
    <label class="tick"><input type="checkbox" data-tick ${draft.done.includes(x.id) ? "checked" : ""}>
      <span><strong>${x.name}</strong><span class="did">${didText(item, edit)}</span><span class="hint">${item.note}</span></span></label>
    <details><summary>${t`Aanpassen`}<span class="sr">${t` van ${x.name}`}</span></summary><div class="stack">
      <p class="hint">${tr(x.cue)}</p>
      <div class="fields">${unknown ? "" : weight}
        <div class="field"><label for="did-r-${x.id}">${repsLabel(x)}</label><input id="did-r-${x.id}" data-edit="reps" inputmode="numeric" value="${edit.reps ?? item.reps}"></div></div>
      <div class="row"><label class="check"><input type="checkbox" data-edit="skip" ${edit.skip ? "checked" : ""}>${t` Niet gedaan`}</label>
        <label class="check"><input type="checkbox" data-edit="sore" ${edit.sore ? "checked" : ""}>${t` Dit deed pijn`}</label></div>
    </div></details>${unknown ? weight : ""}</li>`;
}

function actions(total, ticked) {
  const some = ticked > 0 && ticked < total;
  return some
    ? `<button class="primary" data-action="lift-save" data-only="ticked">${t`Bewaar ${ticked} van ${total}`}</button><button data-action="lift-save">${t`Alles gedaan`}</button>`
    : `<button class="primary" data-action="lift-save">${t`Alles gedaan`}</button>`;
}

function sessionHtml(session, log, now) {
  const draft = loadDraft(log);
  const ticked = session.items.filter((i) => draft.done.includes(i.id)).length;
  return `<p class="hint">${t`Ging alles zoals het er staat? Tik na afloop op 'Alles gedaan'. Afvinken hoeft niet.`}</p>
    <ul class="lifts" data-day="${log}">${session.items.map((i) => liftRow(i, draft)).join("")}</ul>
    <p class="error" id="lift-error" role="alert"></p>
    <div class="row" id="lift-actions">${actions(session.items.length, ticked)}</div>
    ${open ? `<button class="link" data-action="lift-close">${t`Terug naar vandaag`}</button>` : ""}`;
}

const soreHtml = (state) => Object.keys(state.sore).map((id) => `<div class="notice"><p>${t`${exercise(id).name} deed pijn. Deze oefening en oefeningen die erop lijken staan uit. Duurt de pijn langer dan een paar dagen? Ga naar een fysiotherapeut of je huisarts.`}</p>
  <div class="row"><button data-action="sore-gone" data-id="${id}">${t`Mijn pijn is weg`}</button></div></div>`).join("");

function missedHtml(state, now) {
  const day = open ? null : unanswered(state, now);
  if (!day) return "";
  const title = planLift(state, day).title;
  return `<div class="notice"><h3>${t`Heb je ${weekdayOf(day)} getraind?`}</h3><p>${t`${title} stond toen klaar.`}</p>
    <div class="row"><button class="primary" data-action="missed-yes" data-day="${day}">${t`Ja, alles gedaan`}</button>
    <button data-action="missed-edit" data-day="${day}">${t`Ja, maar anders`}</button><button data-action="missed-no" data-day="${day}">${t`Nee`}</button></div></div>`;
}

const nextHtml = (next) => (next ? `<section class="stack"><h2>${t`Volgende keer: ${longDate(next.day)}`}</h2>${planList(next.session.items)}
  <p class="hint">${t`Deze gewichten passen zich aan op wat je echt hebt gedaan.`}</p></section>` : "");

export function todayView(state, now) {
  const done = open ? null : state.lifts.find((l) => l.day === now);
  const next = nextSession(state, now);
  if (done) {
    return `<div class="today"><div class="session">
      <div class="intro"><p class="date">${longDate(now)}</p><h1>${t`Klaar voor vandaag`}</h1>
        <p class="facts">${done.items.length === 1 ? t`1 oefening gedaan` : t`${done.items.length} oefeningen gedaan`}</p></div>
      <fieldset><legend>${t`Waren de gewichten goed?`}</legend>${chips("easy", [["", t`Ja, precies goed`], ["1", t`Te licht`]], done.easy ? "1" : "")}</fieldset>
      ${soreHtml(state)}</div>
      <div class="side">${nextHtml(next)}<button class="link" data-action="lift-undo" data-day="${now}">${t`Niet goed ingevuld? Opnieuw`}</button></div></div>`;
  }
  const { session, log } = shown(now);
  const checkin = state.checkins[now];
  const trains = session.items.length > 0;
  return `<div class="today"><div class="session">
    ${missedHtml(state, now)}
    <div class="intro"><p class="date">${longDate(log)}</p><h1>${session.title}</h1>
      ${trains ? `<p class="facts">${t`${session.minutes} minuten`}</p>` : ""}<p>${session.why}</p>
      ${trains ? `<p>${session.items[0].reserve === 1 ? t`Stop elke set als je nog ongeveer 1 herhaling over hebt.` : t`Stop elke set als je nog ongeveer ${session.items[0].reserve} herhalingen over hebt.`} ${restText(session.items)}${session.paired ? ` ${t`Doe steeds twee oefeningen om en om, dan ben je op tijd klaar.`}` : ""}</p>` : ""}</div>
    ${session.notes.map((n) => `<div class="notice"><p>${n}</p></div>`).join("")}${soreHtml(state)}
    ${trains ? sessionHtml(session, log, now) : ""}
    ${!trains && next && checkin !== "sick" ? `<div class="row"><button data-action="lift-early" data-day="${next.day}">${t`Toch vandaag trainen`}</button></div>` : ""}
  </div><div class="side">
    ${!open && (trains || checkin) ? `<fieldset><legend>${t`Past het vandaag niet?`}</legend>
      ${chips("checkin", [["", t`Het past`], ["heavy", t`Moe`], ["time", t`Weinig tijd`], ["sick", t`Ziek`]], checkin ?? "")}</fieldset>` : ""}
    ${trains ? "" : nextHtml(next)}</div></div>`;
}

// ---------- saving ----------

function saveLift(session, day, edits) {
  const { state } = app;
  const entry = liftEntry(session, day, edits);
  if (!entry.items.length) throw new Error(t`Vink minstens één oefening aan, of vul in wat je wel deed.`);
  for (const [id, e] of Object.entries(edits)) if (e.sore) state.sore[id] = day;
  state.lifts = [...state.lifts.filter((l) => l.day !== day), entry].sort((a, b) => a.day.localeCompare(b.day));
  if (!app.store()) return;
  clearDraft();
  open = null;
  app.render(true);
  app.say(day === today() ? t`Training bewaard` : t`Training van ${weekdayOf(day)} bewaard`);
}

export const clicks = {
  "lift-save"({ only }) {
    const { session, log } = shown(today());
    const draft = loadDraft(log);
    const edits = { ...draft.edits };
    if (only) for (const i of session.items) if (!draft.done.includes(i.id)) edits[i.id] = { ...edits[i.id], skip: true };
    try {
      saveLift(session, log, edits);
    } catch (error) {
      document.querySelector("#lift-error").textContent = error.message;
    }
  },
  "lift-undo"({ day }) {
    app.state.lifts = app.state.lifts.filter((l) => l.day !== day);
    if (app.store()) app.render(true);
  },
  "lift-early"({ day }) {
    open = { plan: day, log: today() };
    app.render(true);
  },
  "lift-close"() {
    open = null;
    app.render(true);
  },
  "missed-yes"({ day }) {
    saveLift(planLift(app.state, day), day, {});
  },
  "missed-edit"({ day }) {
    open = { plan: day, log: day };
    app.render(true);
  },
  "missed-no"({ day }) {
    app.state.liftAnswered = day;
    if (app.store()) app.render();
  },
  "sore-gone"({ id }) {
    delete app.state.sore[id];
    if (app.store()) app.render();
  },
};

/** Ticks and changes are kept at once, so nothing is lost when the phone locks during training. */
export function change(target) {
  if (target.name === "easy") {
    const lift = app.state.lifts.find((l) => l.day === today());
    if (target.value) lift.easy = true;
    else delete lift.easy;
    if (app.store()) app.render();
    document.querySelector(`[name="easy"][value="${target.value}"]`)?.focus();
    return true;
  }
  if (target.name === "exercise") {
    document.querySelector("#chosen").textContent = chosen(document.querySelectorAll('[name="exercise"]:checked').length);
    return true;
  }
  const row = target.closest(".lift");
  if (!row) return false;
  const { id } = row.dataset;
  const day = row.parentElement.dataset.day;
  const draft = loadDraft(day);
  const { session } = shown(today());
  if ("tick" in target.dataset) draft.done = target.checked ? [...draft.done, id] : draft.done.filter((d) => d !== id);
  else {
    const edit = { ...draft.edits[id] };
    const field = target.dataset.edit;
    if (target.type === "checkbox") edit[field] = target.checked;
    else {
      const value = decimal(target.value);
      const valid = field === "reps" ? Number.isInteger(value) && value >= 1 && value <= 100 : value !== null && value >= 0 && value <= 500;
      if (valid) edit[field] = value;
      else delete edit[field];
      target.setAttribute("aria-invalid", String(!valid && target.value.trim() !== ""));
    }
    draft.edits[id] = edit;
    row.querySelector(".did").textContent = didText(session.items.find((i) => i.id === id), edit);
  }
  saveDraft(day, draft);
  document.querySelector("#lift-actions").innerHTML = actions(session.items.length, session.items.filter((i) => draft.done.includes(i.id)).length);
  return true;
}

// ---------- progress ----------

export function progressView(state, now) {
  const { rows, sets } = liftProgress(state, now);
  const recent = [...state.lifts].reverse().slice(0, 8);
  const short = (r) => {
    const count = exercise(r.id).timed ? `${r.reps} sec` : t`${r.reps} keer`;
    return r.weight ? `${number(r.weight)} kg<br><span class="hint">${count}</span>` : count;
  };
  return `<div class="page">
    <div class="intro"><h1>${rows.length ? t`Dit til je nu` : t`Nog geen trainingen`}</h1>
      <p>${rows.length ? t`Over 4 weken is een verwachting: zo ver kom je als je trainingen lukken.` : t`Na je eerste training zie je hier per oefening hoe je vooruitgaat.`}</p></div>
    ${rows.length ? `<table class="narrow"><thead><tr><th>${t`Oefening`}</th><th>${t`Begin`}</th><th>${t`Nu`}</th><th>${t`Over 4 weken`}</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${r.name}</td><td>${short(r.first)}</td><td><strong>${short(r.now)}</strong></td><td>${short(r.later)}</td></tr>`).join("")}</tbody></table>` : ""}
    <section class="stack"><h2>${t`Sets per spiergroep, komende week`}</h2>
      <p class="hint">${t`Vanaf 4 sets word je sterker. Voor spiergroei is ongeveer 10 een mooi doel.`}</p>
      <table><tbody>${Object.entries(sets).sort((a, b) => b[1] - a[1]).map(([m, n]) => `<tr><td>${tr(m)[0].toUpperCase()}${tr(m).slice(1)}</td><td>${formatKm(n)}</td></tr>`).join("")}</tbody></table></section>
    ${recent.length ? `<section class="stack"><h2>${t`Laatste trainingen`}</h2><ul class="coming">
      ${recent.map((l) => `<li><span>${runDate(l.day)}</span><span>${l.items.length === 1 ? t`1 oefening` : t`${l.items.length} oefeningen`}</span></li>`).join("")}</ul></section>` : ""}
  </div>`;
}

export const isGymDay = (state, day) => state.strength.days.includes(weekday(day));
