import * as coach from "./engine.js";
import * as lift from "./strength-view.js";
import { countVisit } from "./counter.js";
import { choiceRings, enter, openingView, startRings } from "./opening.js";
import { privacyView } from "./privacy-view.js";
import { batteryHtml } from "./recovery-view.js";
import { mergeRuns, readExport } from "./strava.js";
import { cleanState, clear, estimateRuns, focusOn, load, resume, save } from "./state.js";
import { lang, t, tr } from "./i18n.js";
import { chips, dayChips, dayName, decimal, longDate, runDate, shortDate, today } from "./ui.js";

const main = document.querySelector("#main");
const nav = document.querySelector("#nav");
const statusBar = document.querySelector("#status");
const { addDays, formatKm, formatTime } = coach;
// The page itself is written in Dutch; texts marked data-tr follow the visitor's language.
document.documentElement.lang = lang;
document.title = t`Movement Coach van T.A Intelligence`;
document.querySelector('meta[name="description"]').content = t`Een gratis coach die je hardlooptraining en krachttraining klaarzet, passend bij wat je kunt.`;
nav.setAttribute("aria-label", t`Hoofdmenu`);
for (const el of document.querySelectorAll("[data-tr]")) el.textContent = tr(el.textContent);

let state = load();
let imported = null; // Strava result waiting in the setup form
let choice = "running"; // welcome screen: running, strength, both or hyrox (both, aimed at the race)
let sport = null; // tab on screen for someone who does both

const runs = () => Boolean(state?.profile.runDays.length);
const lifts = () => Boolean(state?.strength);

const isIphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const onHomeScreen = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;

let statusTimer;
function say(text) {
  statusBar.textContent = text;
  statusBar.classList.add("show");
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => statusBar.classList.remove("show"), 3500);
}

function store() {
  try {
    save(state);
    return true;
  } catch {
    say(t`Opslaan lukt niet. Staat je browser op privé?`);
    return false;
  }
}

// ---------- shared pieces ----------

const minutesText = ([low, high]) => (low === high ? t`${low} minuten` : t`${low} tot ${high} minuten`);
const sessionFacts = (s) => [s.km ? `${formatKm(s.km)} km` : "", s.minutes[1] ? minutesText(s.minutes) : ""].filter(Boolean).join(", ");

/** Width is time, height is effort: the whole session in one look. */
function profileFigure(session) {
  if (!session.segments.length) return "";
  const total = session.segments.reduce((t, s) => t + s.min, 0);
  const gap = 0.35;
  let x = 0;
  const bars = session.segments.map((s) => {
    const width = (s.min / total) * 100;
    const height = [0, 22, 42, 60, 80, 100][s.zone];
    const bar = `<rect class="z${s.zone}" x="${x.toFixed(2)}" y="${100 - height}" width="${Math.max(0.3, width - gap).toFixed(2)}" height="${height}"/>`;
    x += width;
    return bar;
  });
  // An easy session has no high blocks: leave out the empty space, keep the same scale.
  const low = session.segments.every((s) => s.zone <= 3);
  return `<figure class="profile${low ? " low" : ""}">
    <svg viewBox="0 ${low ? 40 : 0} 100 ${low ? 60 : 100}" preserveAspectRatio="none" role="img" aria-label="${t`Verloop van de training: hoe hoger het blok, hoe harder je loopt`}">${bars.join("")}</svg>
    <figcaption><span>${t`Hoe hoger, hoe harder`}</span><span>${Math.round(total)} min</span></figcaption>
  </figure>`;
}

const blocksList = (session) => `<dl class="blocks">${session.blocks.map((b) => `
  <div><dt>${b.name}</dt><dd>${b.what}</dd><dd class="how">${t`Tempo: ${b.pace}. Inspanning: ${b.hr}.`}</dd></div>`).join("")}</dl>`;

// The file input keeps the id "strava": it reads Strava and Garmin exports alike.
// Waiting hours or days for an export made people give up: they can start right away.
const waitNote = `<p class="hint">${t`Op een iPhone staat de zip daarna in de app Bestanden, bij Downloads. Een groot bestand is geen probleem: alles blijft op je telefoon.`}</p>
  <p class="hint">${t`Niet wachten? Kies nu 'Zelf invullen' en voeg je bestand later toe in Instellingen, bij 'Strava of Garmin bijwerken'.`}</p>`;
const stravaHelp = `<details class="export-help">
  <summary>${t`Hoe kom ik aan mijn Strava-bestand?`}</summary>
  <ol>
    <li>${t`Open <a href="https://www.strava.com/account" target="_blank" rel="noreferrer">strava.com</a> in je browser en log in. In de Strava-app kan het niet.`}</li>
    <li>${t`Ga naar Instellingen en dan Mijn account. Zoek 'Download your account' (je account downloaden) en kies Aan de slag.`}</li>
    <li>${t`Vraag alleen de download aan. Op dezelfde pagina kun je ook je account verwijderen: doe dat niet.`}</li>
    <li>${t`Je krijgt een mail met een downloadlink. Dat kan een paar uur duren.`}</li>
    <li>${t`Kies hier de zip. Is hij al uitgepakt, kies dan het bestand activities.csv.`}</li>
  </ol>
  ${waitNote}
</details>
<details class="export-help">
  <summary>${t`Hoe kom ik aan mijn Garmin-bestand?`}</summary>
  <ol>
    <li>${t`Log in op <a href="https://www.garmin.com/account/datamanagement/" target="_blank" rel="noreferrer">garmin.com</a> en open Gegevensbeheer (Data Management). In de app kan het niet.`}</li>
    <li>${t`Kies 'Exporteer je gegevens' (Export Your Data) en vraag de export aan. Op dezelfde pagina kun je ook je account verwijderen: doe dat niet.`}</li>
    <li>${t`Je krijgt een mail met een downloadlink. Dat duurt meestal een paar dagen.`}</li>
    <li>${t`Kies hier de zip. Is hij al uitgepakt, kies dan het bestand dat eindigt op summarizedActivities.json.`}</li>
  </ol>
  ${waitNote}
</details>`;


// The "i" opens the two help texts below the field: people missed them as plain links.
const exportLabel = `<span class="label-row"><label for="strava">${t`Je export van Strava of Garmin`}</label>
  <button type="button" class="info" data-action="export-help" aria-expanded="false" aria-label="${t`Hoe kom ik aan mijn bestand?`}">i</button></span>`;

// ---------- welcome ----------

function choiceView() {
  return `
  <section class="split lead"><h1>${t`Zo werkt het`}</h1>
    <ol>
      <li>${t`Kies onderaan deze pagina wat je wilt doen: hardlopen, kracht, allebei of Hyrox.`}</li>
      <li>${t`Vertel wat je nu doet: je loopjes van Strava of Garmin, of je oefeningen met gewichten.`}</li>
      <li>${t`Kies je dagen en je doel.`}</li>
      <li>${t`Kijk op je trainingsdag wat er klaarstaat en vul na afloop in hoe het ging.`}</li>
    </ol>
  </section>
  <section class="split"><h2>${t`Je gegevens blijven van jou`}</h2>
    <p>${t`Alles staat op je eigen telefoon of computer. Wij kunnen je trainingen, hartslag en pijntjes niet zien.`}</p>
  </section>
  <section class="choice"><h2>${t`Wat wil je doen?`}</h2>
    <p>${t`Tik op Hardlopen, Kracht of Allebei om je schema te maken.`}</p>${choiceRings}
    <div class="also"><p>${t`Train je voor een Hyrox? Dan krijg je allebei, afgestemd op je wedstrijd.`}</p>
      <a class="button" href="#start" data-choice="hyrox">${t`Hyrox`}</a></div></section>
  <section class="split"><h2>${t`Was je hier al?`}</h2><div>
    <p>${t`Zet je schema terug met het back-upbestand dat je eerder hebt bewaard.`}</p>
    ${restoreField()}</div>
  </section>`;
}

const restoreField = () => `<div class="field"><label for="restore">${t`Back-upbestand`}</label><input type="file" id="restore" accept=".json,application/json"><p class="error" id="restore-error" role="alert"></p></div>`;

// ---------- setup and settings ----------

function profileFields(p) {
  const dayOptions = (selected) => `<option value="">${t`Kies voor mij`}</option>${[1, 2, 3, 4, 5, 6, 7].map(dayName).map((d, i) => `<option value="${i + 1}" ${selected === i + 1 ? "selected" : ""}>${d}</option>`).join("")}`;
  return `
  <fieldset><legend>${t`Op welke dagen wil je lopen?`}</legend>${dayChips("runDays", p.runDays)}
    <p class="hint">${t`Begin je net? Kies dan 2 of 3 dagen met rust ertussen.`}</p></fieldset>
  <fieldset><legend>${t`Wat is je doel?`}</legend>
    ${chips("goal", [["fit", t`Fit blijven`], ["10k", t`Snellere 10 km`], ["half", t`Halve marathon`], ["marathon", t`Marathon`], ["hyrox", t`Hyrox`]], p.goal)}
    <div class="field" id="goal-date" ${p.goal === "fit" ? "hidden" : ""}><label for="goalDate">${t`Datum van je wedstrijd`} <span class="hint">${t`(mag leeg)`}</span></label>
      <input type="date" id="goalDate" name="goalDate" min="${today()}" value="${p.goalDate ?? ""}"></div>
  </fieldset>
  <details ${p.race || p.gymDays.length ? "open" : ""}><summary>${t`Nog persoonlijker maken`}</summary>
    <div class="stack">
      <div class="fields">
        <div class="field"><label for="longDay">${t`Lange duurloop op`}</label><select id="longDay" name="longDay">${dayOptions(p.longDay)}</select></div>
        <div class="field"><label for="qualityDay">${t`Zware training op`}</label><select id="qualityDay" name="qualityDay">${dayOptions(p.qualityDay)}</select></div>
        <div class="field"><label for="maxHr">${t`Hoogste hartslag`}</label><input id="maxHr" name="maxHr" inputmode="numeric" value="${p.maxHr ?? ""}"></div>
      </div>
      ${lifts() ? "" : `<fieldset><legend>${t`Wanneer doe je krachttraining?`}</legend>${dayChips("gymDays", p.gymDays)}</fieldset>`}
      <fieldset><legend>${t`Recente wedstrijd of test`}</legend>
        <div class="fields">
          <div class="field"><label for="raceKm">${t`Afstand in km`}</label><input id="raceKm" name="raceKm" inputmode="decimal" value="${p.race ? formatKm(p.race.km) : ""}"></div>
          <div class="field"><label for="raceTime">${t`Tijd`}</label><input id="raceTime" name="raceTime" placeholder="28:30" value="${p.race ? formatTime(p.race.time_s) : ""}"></div>
          <div class="field"><label for="raceDay">${t`Datum`}</label><input type="date" id="raceDay" name="raceDay" max="${today()}" value="${p.race?.day ?? ""}"></div>
        </div>
      </fieldset>
    </div>
  </details>`;
}

function readProfile(form) {
  const data = new FormData(form);
  const runDays = data.getAll("runDays").map(Number);
  if (!runDays.length) throw bad(t`Kies minstens één loopdag.`, "runDays");
  const goal = data.get("goal");
  const maxHr = data.get("maxHr").trim() ? Number(data.get("maxHr")) : null;
  if (maxHr !== null && !(maxHr >= 120 && maxHr <= 230)) throw bad(t`Vul een hoogste hartslag tussen 120 en 230 in, of laat het leeg.`, "maxHr");
  let race = null;
  const raceFields = ["raceKm", "raceTime", "raceDay"].map((name) => data.get(name).trim());
  if (raceFields.some(Boolean)) {
    const km = decimal(raceFields[0]);
    const time_s = coach.parseTime(raceFields[1]);
    const pace = time_s / km;
    // Without a date the race counts as recent: asking for it made people give up on the field.
    if (!(km >= 1 && km <= 100) || !time_s || pace < 140 || pace > 900) {
      throw bad(t`Vul bij je wedstrijd de afstand en de tijd (zoals 28:30) in, of laat alles leeg.`, km >= 1 && km <= 100 ? "raceTime" : "raceKm");
    }
    race = { km, time_s, day: raceFields[2] || today() };
  }
  const longDay = Number(data.get("longDay")) || null;
  const qualityDay = Number(data.get("qualityDay")) || null;
  if (longDay && !runDays.includes(longDay)) throw bad(t`Kies voor je lange duurloop een van je loopdagen, of 'Kies voor mij'.`, "longDay");
  if (qualityDay && !runDays.includes(qualityDay)) throw bad(t`Kies voor je zware training een van je loopdagen, of 'Kies voor mij'.`, "qualityDay");
  return {
    goal, runDays, maxHr, race,
    goalDate: goal === "fit" ? null : data.get("goalDate") || null,
    longDay,
    qualityDay,
    gymDays: lifts() ? state.strength.days : data.getAll("gymDays").map(Number),
  };
}

const homeScreenNotice = () => (isIphone && !onHomeScreen ? `<div class="notice"><h3>${t`Zet Movement Coach eerst op je beginscherm`}</h3>
      <p>${t`Tik op de deelknop en kies 'Zet op beginscherm'. Open Movement Coach daarna vanaf je beginscherm en maak dáár je schema. Anders kan je iPhone je gegevens na een week wissen.`}</p></div>` : "");

function startView() {
  const empty = coach.emptyState(today());
  return `<div class="page">
    <h1>${t`Je hardloopschema`}</h1>
    ${homeScreenNotice()}
    <form id="setup" novalidate>
      <fieldset><legend>${t`Hoe leer ik je kennen?`}</legend>
        ${chips("source", [["strava", t`Strava of Garmin`], ["manual", t`Zelf invullen`], ["new", t`Ik begin net`]], "strava")}
        <div data-source="strava" class="stack">
          <div class="field">${exportLabel}<input type="file" id="strava" accept=".zip,.csv,.json">
            <p class="hint" id="strava-result" role="status">${t`Het bestand blijft op dit apparaat.`}</p></div>
          ${stravaHelp}
        </div>
        <div data-source="manual" class="fields" hidden>
          <div class="field"><label for="perWeek">${t`Keer per week`}</label><input id="perWeek" name="perWeek" inputmode="numeric" placeholder="2"></div>
          <div class="field"><label for="km">${t`Km per keer`}</label><input id="km" name="km" inputmode="decimal" placeholder="5"></div>
          <div class="field"><label for="time">${t`Tijd per keer`}</label><input id="time" name="time" placeholder="32:00"></div>
          <div class="field"><label for="lastDay">${t`Laatste keer gelopen`}</label><input type="date" id="lastDay" name="lastDay" max="${today()}"></div>
        </div>
        <p data-source="new" hidden>${t`Je begint met lopen en wandelen door elkaar, en werkt toe naar een half uur aan één stuk.`}</p>
      </fieldset>
      ${profileFields({ ...empty.profile, runDays: [], ...(choice === "hyrox" && { goal: "hyrox" }) })}
      <div class="notice"><p>${t`Heb je een hart- of longziekte, ben je zwanger of twijfel je over je gezondheid? Overleg eerst met je huisarts.`}</p></div>
      <p class="error" id="form-error" role="alert"></p>
      <div class="row"><button class="primary">${t`Maak mijn schema`}</button></div>
    </form>
  </div>`;
}

function setupRuns(form) {
  const data = new FormData(form);
  const source = data.get("source");
  if (source === "new") return [];
  if (source === "strava") {
    if (!imported) throw new Error(t`Kies eerst je bestand van Strava of Garmin, of kies 'Zelf invullen'.`);
    return imported.runs;
  }
  const perWeek = Number(data.get("perWeek"));
  const km = decimal(data.get("km"));
  const time_s = coach.parseTime(data.get("time"));
  const lastDay = data.get("lastDay");
  if (!(Number.isInteger(perWeek) && perWeek >= 1 && perWeek <= 7)) throw bad(t`Vul in hoe vaak je per week loopt, van 1 tot 7.`, "perWeek");
  if (!(km >= 0.5 && km <= 60)) throw bad(t`Vul in hoeveel kilometer je per keer loopt.`, "km");
  if (!time_s || time_s / km < 140 || time_s / km > 1200) throw bad(t`Vul de tijd per keer in als minuten en seconden, zoals 32:00.`, "time");
  if (!lastDay || lastDay > today()) throw bad(t`Vul in wanneer je voor het laatst liep.`, "lastDay");
  return estimateRuns({ perWeek, km, time_s, lastDay });
}

// Both sports: focus on one. One sport: bring the other back, or make it for the first time.
function sportsCard() {
  if (lifts() && runs()) {
    return `<section class="card"><h2>${t`Even één sport?`}</h2>
      <p>${t`Het schema van de andere sport stopt. Je trainingen blijven bewaard en je zet het later met één tik weer aan.`}</p>
      <div class="row"><button data-action="focus" data-sport="running">${t`Focus op hardlopen`}</button>
        <button data-action="focus" data-sport="strength">${t`Focus op kracht`}</button></div></section>`;
  }
  const back = lifts() ? "start" : "krachtstart";
  if (state.paused) {
    return `<section class="card"><h2>${t`Weer beide sporten?`}</h2>
      <p>${lifts() ? t`Je hardloopschema staat klaar zoals je het had. Je twee schema's houden weer rekening met elkaar.` : t`Je krachtschema staat klaar zoals je het had. Je twee schema's houden weer rekening met elkaar.`}</p>
      <div class="row"><button class="primary" data-action="resume">${lifts() ? t`Zet hardlopen weer aan` : t`Zet krachttraining weer aan`}</button>
        <a class="button" href="#${back}">${t`Begin een nieuw schema`}</a></div></section>`;
  }
  return `<section class="card"><h2>${lifts() ? t`Ook hardlopen?` : t`Ook krachttraining?`}</h2>
      <p>${t`Je twee schema's houden dan rekening met elkaar.`}</p>
      <div class="row"><a class="button" href="#${back}">${lifts() ? t`Maak een hardloopschema` : t`Maak een krachtschema`}</a></div></section>`;
}

function settingsView() {
  return `<div class="page">
    <h1>${t`Instellingen`}</h1>
    ${strengthShown() ? lift.settingsForm(state) : `<form id="settings" novalidate>${profileFields(state.profile)}
      <p class="error" id="form-error" role="alert"></p>
      <div class="row"><button class="primary">${t`Bewaar wijzigingen`}</button></div>
    </form>`}
    ${sportsCard()}
    <section class="card"><h2>${t`Back-up`}</h2>
      <p>${t`Je schema staat alleen op dit apparaat. Bewaar af en toe een back-up, zeker voordat je van telefoon wisselt.`}</p>
      <div class="row"><button data-action="backup">${t`Bewaar een back-up`}</button></div>
      <details><summary>${t`Back-up terugzetten`}</summary>${restoreField()}</details>
    </section>
    ${strengthShown() ? "" : `<section class="card"><h2>${t`Strava of Garmin bijwerken`}</h2>
      <p>${t`Kies een nieuwe export om loopjes toe te voegen die je hier niet hebt ingevuld.`}</p>
      <div class="field">${exportLabel}<input type="file" id="strava" accept=".zip,.csv,.json"><p class="hint" id="strava-result" role="status"></p></div>
      ${stravaHelp}
    </section>`}
    <section><button class="link" data-action="delete">${t`Wis al mijn gegevens van dit apparaat`}</button></section>
  </div>`;
}

// ---------- today ----------

function logForm(session, day) {
  const planned = session.type !== "rest";
  const walk = session.type === "walkrun";
  return `<form id="log" class="card" novalidate>
    ${planned ? `<h2>${t`Hoe ging het?`}</h2>` : ""}
    <div class="fields">
      <div class="field"><label for="log-km">${t`Afstand in km`}${walk ? ` <span class="hint">${t`(mag leeg)`}</span>` : ""}</label><input id="log-km" name="km" inputmode="decimal" value="${planned && session.km ? formatKm(session.km) : ""}"></div>
      <div class="field"><label for="log-time">${t`Tijd`} <span class="hint">${t`(minuten:seconden)`}</span></label><input id="log-time" name="time" placeholder="${session.minutes?.[1] ? `${Math.round((session.minutes[0] + session.minutes[1]) / 2)}:00` : "30:00"}" value="${walk ? `${session.minutes[0]}:00` : ""}"></div>
      <div class="field"><label for="log-hr">${t`Hartslag`} <span class="hint">${t`(mag leeg)`}</span></label><input id="log-hr" name="hr" inputmode="numeric"></div>
      <div class="field"><label for="log-day">${t`Dag`}</label><input type="date" id="log-day" name="day" max="${day}" value="${day}"></div>
    </div>
    <fieldset><legend>${t`Hoe voelde het?`}</legend>${chips("feel", [[1, t`Heel zwaar`], [2, t`Zwaar`], [3, t`Oké`], [4, t`Goed`], [5, t`Heerlijk`]], [])}</fieldset>
    <label class="check"><input type="checkbox" name="pain"> ${t`Ik heb pijn die ik niet vertrouw`}</label>
    <p class="error" id="form-error" role="alert"></p>
    <div class="row"><button class="primary">${t`Bewaar mijn loopje`}</button></div>
  </form>`;
}

function comingList(from, now) {
  const items = [];
  for (let d = from; items.length < 3 && coach.daysBetween(from, d) < 15; d = addDays(d, 1)) {
    const s = coach.planSession(state, d, now);
    if (s.type !== "rest") items.push(`<li><strong>${longDate(d)}</strong><span>${s.title}${s.km ? `, ${formatKm(s.km)} km` : ""}</span></li>`);
  }
  return items.length ? `<section class="stack"><h2>${t`Je volgende trainingen`}</h2><ul class="next">${items.join("")}</ul>
    <p class="hint">${t`Dit verandert mee met hoe het gaat.`}</p></section>` : "";
}

function todayView() {
  const now = today();
  const done = state.runs.find((r) => r.day === now && r.source !== "estimate");
  const advice = coach.goalAdvice(state, now);
  const adviceHtml = advice ? `<div class="notice"><p>${advice}</p></div>` : "";
  if (done) {
    const next = coach.nextRunDay(state, addDays(now, 1));
    const pain = coach.painActive(state, now);
    const s = coach.planSession(state, next, now);
    return `<div class="today"><div class="session">
      <div class="intro"><p class="date">${longDate(now)}</p><h1>${t`Klaar voor vandaag`}</h1>
        <p class="facts">${formatKm(done.km)} km in ${formatTime(done.time_s)}</p></div>
      ${pain ? painNotice(s) : `<div class="stack"><h2>${t`Volgende training: ${longDate(next)}`}</h2>
        <p><strong>${s.title}</strong>${sessionFacts(s) ? `, ${sessionFacts(s)}` : ""}. ${s.why}</p>${profileFigure(s)}${blocksList(s)}</div>`}
      </div><div class="side">${adviceHtml}${pain ? "" : comingList(addDays(next, 1), now)}
        <button class="link" data-action="remove-run" data-day="${now}">${t`Loopje van vandaag wissen`}</button></div></div>`;
  }
  const s = coach.planSession(state, now);
  const checkin = state.checkins[now];
  const canAdjust = !s.pain && s.type !== "race" && s.type !== "rest";
  // On a rest day only being ill or in pain matters; people looked for the check-in there too.
  const restCheck = !s.pain && s.type === "rest";
  return `<div class="today"><div class="session">
    <div class="intro"><p class="date">${longDate(now)}</p><h1>${s.title}</h1>
      ${sessionFacts(s) ? `<p class="facts">${sessionFacts(s)}</p>` : ""}<p>${s.pain ? "" : s.why}</p></div>
    ${s.pain ? painNotice(s) : ""}
    ${profileFigure(s)}${s.blocks.length ? blocksList(s) : ""}
    ${s.pain ? "" : s.notes.map((n) => `<div class="notice"><p>${n}</p></div>`).join("")}
    ${canAdjust ? `<fieldset><legend>${t`Past het vandaag niet?`}</legend>
      ${chips("checkin", [["", t`Het past`], ["heavy", t`Zware benen`], ["time", t`Weinig tijd`], ["sick", t`Ziek`], ["pain", t`Pijn`]], checkin ?? "")}</fieldset>` : ""}
    ${restCheck ? `<fieldset><legend>${t`Ziek of pijn?`}</legend>
      ${chips("checkin", [["", t`Het gaat goed`], ["sick", t`Ziek`], ["pain", t`Pijn`]], checkin ?? "")}</fieldset>` : ""}
  </div><div class="side">${adviceHtml}${s.pain ? "" : s.type === "rest" ? ranAnyway(s, now) : logForm(s, now)}${s.pain ? "" : comingList(addDays(now, 1), now)}</div></div>`;
}

/** A rest day stays calm: the log form only opens for someone who ran anyway. */
const ranAnyway = (s, day) => `<details class="ran"><summary class="button">${t`Toch gelopen? Vul het in`}</summary>${logForm(s, day)}</details>`;

const painNotice = (s) => `<div class="notice"><p>${s.why}</p>${s.notes.map((n) => `<p>${n}</p>`).join("")}
  <div class="row"><button data-action="pain-gone">${t`Mijn pijn is weg`}</button></div></div>`;

// ---------- progress ----------

function weekChart(weeks) {
  const W = Math.min(640, main.clientWidth); // drawn at real size, so labels stay readable on a phone
  const H = 220;
  const base = H - 28;
  const max = Math.max(10, ...weeks.map((w) => w.km));
  const step = [5, 10, 20, 25, 50, 100].find((s) => max / s <= 4) ?? 200;
  const top = Math.ceil(max / step) * step;
  const y = (km) => base - (km / top) * (base - 22);
  const slot = (W - 36) / weeks.length;
  const thick = Math.min(24, slot * 0.65);
  const grid = [];
  for (let v = 0; v <= top; v += step) grid.push(`<line class="grid" x1="36" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="28" y="${y(v) + 4}" text-anchor="end">${v}</text>`);
  const bars = weeks.map((w, i) => {
    const x = 36 + i * slot + (slot - thick) / 2;
    const h = base - y(w.km);
    const r = Math.min(4, h);
    const label = t`Week van ${shortDate(w.monday)}: ${formatKm(w.km)} km`;
    const path = h > 0 ? `<path class="bar" d="M${x} ${base}v${-(h - r)}q0 ${-r} ${r} ${-r}h${thick - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>` : "";
    const show = i === weeks.length - 1;
    return `<g><rect class="hit" x="${36 + i * slot}" y="0" width="${slot}" height="${base}" tabindex="0" role="img" aria-label="${label}" data-label="${label}"/>${path}
      ${show ? `<text class="value" x="${x + thick / 2}" y="${y(w.km) - 7}" text-anchor="middle">${formatKm(w.km)}</text>` : ""}
      ${i % 3 === 2 || weeks.length < 6 ? `<text x="${x + thick / 2}" y="${H - 8}" text-anchor="middle">${show ? t`nu` : shortDate(w.monday)}</text>` : ""}</g>`;
  });
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}">${grid.join("")}${bars.join("")}</svg><output id="chart-label">${t`Wijs een week aan voor het aantal kilometers.`}</output></div>`;
}

/** Expected race time now, so a goal runner sees where they stand from day one. */
function forecastHtml(now) {
  const f = coach.raceForecast(state, now);
  if (!f) return "";
  const race = { 10: t`10 km`, [coach.HALF_KM]: t`halve marathon`, [coach.MARATHON_KM]: t`marathon` }[f.km];
  const from = f.source.fromRace ? t`je ${coach.formatKm(f.source.km)} km in ${formatTime(f.source.time_s)}` : t`je snelste loopje van de laatste tijd`;
  return `<section class="stack"><h2>${t`Verwachte tijd op je ${race}`}</h2>
    <p class="forecast">${formatTime(Math.round(f.time_s / 60) * 60)}</p>
    <p class="hint">${t`Als je hem nu zou lopen, berekend uit ${from}. Door te trainen wordt dit sneller.`}${f.km > 40 ? ` ${t`Voor een marathon geldt dit alleen als je je lange duurlopen hebt gedaan.`}` : ""}</p></section>`;
}

function progressView() {
  const now = today();
  const p = coach.progress(state, now);
  const weeks = coach.weeklyKm(state.runs, now);
  const recent = [...state.runs].reverse().slice(0, 12);
  const feel = ["", t`heel zwaar`, t`zwaar`, t`oké`, t`goed`, t`heerlijk`];
  return `<div class="page">
    <div class="intro"><h1>${p.title}</h1>${p.reasons.length ? `<ul>${p.reasons.map((r) => `<li>${r}</li>`).join("")}</ul>` : `<p>${t`Vul na je eerste loopje in hoe het ging. Dan zie je hier hoe je ervoor staat.`}</p>`}</div>
    ${batteryHtml(state)}
    ${forecastHtml(now)}
    <section class="stack"><h2>${t`Kilometers per week`}</h2>${weekChart(weeks)}
      <details><summary>${t`Bekijk als tabel`}</summary><table><thead><tr><th>${t`Week van`}</th><th>${t`Km`}</th></tr></thead><tbody>
      ${weeks.map((w) => `<tr><td>${shortDate(w.monday)}</td><td>${formatKm(w.km)}</td></tr>`).join("")}</tbody></table></details></section>
    ${recent.length ? `<section class="stack"><h2>${t`Laatste loopjes`}</h2><div class="scroll"><table><thead><tr><th>${t`Dag`}</th><th>${t`Km`}</th><th>${t`Tijd`}</th><th>${t`Hartslag`}</th><th>${t`Gevoel`}</th></tr></thead><tbody>
      ${recent.map((r) => `<tr><td>${runDate(r.day)}</td><td>${formatKm(r.km)}</td><td>${formatTime(r.time_s)}</td><td>${r.hr ? Math.round(r.hr) : ""}</td><td>${r.source === "estimate" ? t`geschat` : feel[r.feel ?? 0]}</td></tr>`).join("")}
      </tbody></table></div></section>` : ""}
  </div>`;
}

// ---------- routing ----------

function strengthShown() {
  if (!lifts() || !runs()) return lifts();
  // Open on the sport that is planned today; running goes first when both are.
  sport ??= lift.isGymDay(state, today()) && !state.profile.runDays.includes(coach.weekday(today())) ? "strength" : "running";
  return sport === "strength";
}

const views = {
  vandaag: () => (strengthShown() ? lift.todayView(state, today()) : todayView()),
  voortgang: () => (strengthShown() ? lift.progressView(state, today()) : progressView()),
  instellingen: settingsView,
  welkom: () => openingView(Boolean(state)),
  kies: choiceView,
  start: startView,
  privacy: privacyView,
  krachtstart: () => lift.setupView(state).replace("<form", `${homeScreenNotice()}<form`),
};

function render(focus = false) {
  let name = location.hash.slice(1);
  if (!state && !["kies", "start", "krachtstart", "privacy"].includes(name)) name = "welkom";
  // Returning visitors also start at the opening, with a button to their training.
  if (state && !name) name = "welkom";
  if (state && (!views[name] || (name === "start" && runs()) || (name === "krachtstart" && lifts()))) name = "vandaag";
  const tabs = runs() && lifts() && !["privacy", "welkom", "kies"].includes(name) ? `<div class="tabs" role="group" aria-label="${t`Kies je sport`}">${chips("sport", [["running", t`Hardlopen`], ["strength", t`Kracht`]], strengthShown() ? "strength" : "running")}</div>` : "";
  main.innerHTML = tabs + views[name]();
  document.body.classList.toggle("opening", name === "welkom");
  startRings();
  countVisit(name);
  nav.hidden = !state;
  document.body.classList.toggle("in-app", Boolean(state));
  for (const link of nav.children) {
    if (link.hash === `#${name}`) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (focus) {
    scrollTo(0, 0);
    main.focus({ preventScroll: true });
  }
}

function go(name) {
  if (location.hash === `#${name}`) render(true);
  else location.hash = name;
}

addEventListener("hashchange", () => { if (location.hash !== "#main") render(true); });
// A phone keeps the page open overnight: show the new day's session in the morning.
let shownDay = today();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && shownDay !== today()) {
    shownDay = today();
    sport = null;
    lift.closeSession();
    render();
  }
});

// ---------- events ----------

/** An error about one field: the message then appears right under that field. */
const bad = (message, field) => Object.assign(new Error(message), { field });

function fail(form, error) {
  const line = form.querySelector("#form-error");
  line.textContent = error.message;
  const field = error.field && form.querySelector(`[name="${error.field}"]`);
  if (field) {
    field.closest(".field, fieldset").after(line);
    field.focus({ preventScroll: true });
  }
  line.scrollIntoView({ block: "center" });
}

const submit = {
  setup(form) {
    const profile = readProfile(form);
    const history = setupRuns(form);
    // Someone coming back to running keeps the runs they logged before.
    state = { ...(state ?? coach.emptyState(today())), startedOn: today(), profile, runs: mergeRuns(state?.runs ?? [], history) };
    delete state.paused;
    if (!store()) return;
    navigator.storage?.persist?.();
    imported = null;
    const more = ["both", "hyrox"].includes(choice);
    go(more ? "krachtstart" : "vandaag");
    say(more ? t`Je hardloopschema staat klaar. Nu je krachtschema` : t`Je schema staat klaar`);
  },
  "lift-setup"(form) {
    const strength = lift.readSetup(form, state);
    if (!state) {
      state = coach.emptyState(today());
      state.profile.runDays = [];
    }
    state.strength = strength;
    state.profile.gymDays = strength.days;
    delete state.paused;
    if (!store()) return;
    navigator.storage?.persist?.();
    choice = "strength";
    sport = null;
    go("vandaag");
    say(t`Je schema staat klaar`);
  },
  "lift-settings"(form) {
    state.strength = lift.readSetup(form, state);
    state.profile.gymDays = state.strength.days;
    if (store()) say(t`Wijzigingen bewaard`);
  },
  "lift-extra": (form) => lift.addExtra(form),
  settings(form) {
    state.profile = readProfile(form);
    if (store()) say(t`Wijzigingen bewaard`);
  },
  log(form) {
    const data = new FormData(form);
    const day = data.get("day");
    if (!day || day > today()) throw new Error(t`Kies de dag waarop je liep.`);
    const session = coach.planSession(state, day);
    const time_s = coach.parseTime(data.get("time"));
    if (!time_s) throw bad(t`Vul je tijd in als minuten en seconden, zoals 42:30.`, "time");
    let km = decimal(data.get("km"));
    // Walking and running without a watch: about 9 minutes per km.
    if (km === null && session.type === "walkrun") km = Math.round((time_s / 540) * 10) / 10;
    if (!(km >= 0.1 && km <= 200)) throw bad(t`Vul in hoeveel kilometer je liep.`, "km");
    if (time_s / km < 140 || time_s / km > 1800) throw new Error(t`Deze afstand en tijd passen niet bij elkaar. Controleer ze nog even.`);
    const hr = data.get("hr").trim() ? Number(data.get("hr")) : null;
    if (hr !== null && !(hr >= 40 && hr <= 230)) throw bad(t`Vul een hartslag tussen 40 en 230 in, of laat het leeg.`, "hr");
    const feel = Number(data.get("feel"));
    if (!feel) throw bad(t`Kies hoe het voelde. Daar past de coach je volgende training op aan.`, "feel");
    const run = { day, km, time_s, hr, feel, source: "log", plannedType: session.type };
    if (session.type === "walkrun") run.step = session.step;
    if (data.get("pain")) {
      run.pain = true;
      state.painClearedOn = null;
    }
    state.runs = [...state.runs.filter((r) => r.day !== day), run].sort((a, b) => a.day.localeCompare(b.day));
    if (!store()) return;
    render(true);
    say(t`Loopje bewaard, je schema is aangepast`);
  },
};

document.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    submit[event.target.id]?.(event.target);
  } catch (error) {
    fail(event.target, error);
  }
});

async function loadStrava(input) {
  const result = document.querySelector("#strava-result");
  const file = input.files[0];
  if (!file) return;
  result.textContent = t`Bezig met lezen`;
  try {
    const found = await readExport(file);
    if (!found.runs.length) throw new Error(t`Er staan geen hardloopsessies in dit bestand.`);
    if (runs()) {
      state.runs = mergeRuns(state.runs, found.runs);
      if (!store()) return;
      result.textContent = t`${found.runs.length} loopjes gelezen. Je schema is bijgewerkt.`;
      return;
    }
    imported = found;
    const field = document.querySelector("#maxHr");
    if (found.maxHr && !field.value) field.value = found.maxHr;
    result.textContent = found.maxHr
      ? t`${found.runs.length} loopjes gevonden, hoogste hartslag ${found.maxHr}. Klopt dat niet? Pas het aan onder 'Nog persoonlijker maken'.`
      : t`${found.runs.length} loopjes gevonden.`;
  } catch (error) {
    imported = runs() ? imported : null;
    result.textContent = error.message;
  }
}

async function restore(input) {
  const line = document.querySelector("#restore-error");
  try {
    const data = cleanState(JSON.parse(await input.files[0].text()));
    if (state && !confirm(t`Je huidige schema wordt vervangen door de back-up. Doorgaan?`)) return;
    state = data;
    if (!store()) return;
    go("vandaag");
    say(t`Je schema is terug`);
  } catch (error) {
    line.textContent = error instanceof SyntaxError ? t`Dit is geen back-up van Movement Coach.` : error.message;
  }
}

document.addEventListener("change", (event) => {
  const { name, value, id } = event.target;
  if (lift.change(event.target)) return;
  if (name === "sport") {
    sport = value;
    lift.closeSession();
    render();
    document.querySelector(`[name="${name}"][value="${value}"]`).focus();
  } else if (id === "strava") loadStrava(event.target);
  else if (id === "restore" && event.target.files[0]) restore(event.target);
  else if (name === "source") document.querySelectorAll("[data-source]").forEach((el) => { el.hidden = el.dataset.source !== value; });
  else if (name === "goal") document.querySelector("#goal-date").hidden = value === "fit";
  else if (name === "checkin") {
    if (value) state.checkins[today()] = value;
    else delete state.checkins[today()];
    if (value === "pain") state.painClearedOn = null;
    if (!store()) return;
    render();
    document.querySelector(`[name="checkin"][value="${value}"]`)?.focus();
    say(t`Training aangepast`);
  }
});

async function backup() {
  const file = new File([JSON.stringify(state)], `movement-coach-${today()}.json`, { type: "application/json" });
  if (isIphone && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch { /* closed the share sheet */ }
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  say(t`Back-up gedownload`);
}

document.addEventListener("click", (event) => {
  const link = event.target.closest("a");
  if (link?.dataset.choice) choice = link.dataset.choice;
  if (link && "enter" in link.dataset) enter(event, link);
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const { action, day } = button.dataset;
  lift.clicks[action]?.(button.dataset);
  if (action === "backup") backup();
  if (action === "export-help") {
    const open = button.getAttribute("aria-expanded") !== "true";
    button.setAttribute("aria-expanded", String(open));
    const help = [...button.closest("[data-source], section").querySelectorAll(".export-help")];
    for (const details of help) details.open = open;
    if (open) help[0].scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  if (action === "pain-gone") {
    // The pain check-in stays: the engine then keeps today a rest day.
    state.painClearedOn = today();
    if (store()) render(true);
  }
  if (action === "focus") {
    const keep = button.dataset.sport;
    const ask = keep === "running"
      ? t`Je krachtschema stopt en je ziet alleen nog hardlopen. Je trainingen blijven bewaard en je zet het later met één tik weer aan in Instellingen. Doorgaan?`
      : t`Je hardloopschema stopt en je ziet alleen nog krachttraining. Je loopjes blijven bewaard en je zet het later met één tik weer aan in Instellingen. Doorgaan?`;
    if (confirm(ask)) {
      state = focusOn(state, keep);
      sport = null;
      if (store()) {
        render(true);
        say(keep === "running" ? t`Je focust nu op hardlopen` : t`Je focust nu op kracht`);
      }
    }
  }
  if (action === "resume") {
    state = resume(state);
    sport = null;
    if (store()) {
      go("vandaag");
      say(t`Je doet weer beide sporten`);
    }
  }
  if (action === "remove-run" && confirm(t`Loopje van vandaag wissen?`)) {
    state.runs = state.runs.filter((r) => r.day !== day);
    if (store()) render(true);
  }
  if (action === "delete" && confirm(t`Al je trainingen en je schema worden gewist. Dit kun je niet terugdraaien. Doorgaan?`)) {
    clear();
    state = null;
    go("");
    render(true);
  }
});

for (const type of ["pointerover", "focusin"]) {
  document.addEventListener(type, (event) => {
    const label = event.target.closest?.("[data-label]")?.dataset.label;
    if (label) document.querySelector("#chart-label").textContent = label;
  });
}

lift.connect({ get state() { return state; }, store, render, say });
render();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js");
