// The recovery battery (running progress) and the muscle figure (strength progress). Rules in recovery.js.

import { t, tr, locale } from "./i18n.js";
import { battery, muscleStatus, MUSCLE_GROUPS, GREY_AFTER_DAYS } from "./recovery.js";
import { runDate, today } from "./ui.js";

const HOUR = 3_600_000;
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const upper = (s) => s[0].toUpperCase() + s.slice(1);

/** "morgen 14:00", rounded up to the whole hour: an estimate should not look more precise than it is. */
function when(ms) {
  const d = new Date(Math.ceil(ms / HOUR) * HOUR);
  const day = isoOf(d);
  const tomorrow = new Date(Date.now() + 24 * HOUR);
  const name = day === today() ? t`vandaag` : day === isoOf(tomorrow) ? t`morgen`
    : d.toLocaleDateString(locale(), ms - Date.now() > 6 * 24 * HOUR ? { weekday: "long", day: "numeric", month: "short" } : { weekday: "long" });
  return `${name} ${d.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" })}`;
}

const KIND = () => ({ easy: t`rustige run`, quality: t`tempo of intervallen`, long: t`lange duurloop`, race: t`wedstrijd`, legs: t`beentraining`, hyrox: t`Hyrox-circuit` });

/** Colour runs from red (empty) through orange to green (full), like a phone battery charging. */
const charge = (percent) => `hsl(${Math.round(percent * 1.2)} 62% 44%)`;

/** An upright battery with one solid fill that rises from the bottom. */
function batterySvg(percent) {
  // Inside of the shell runs from 7.5 to 131.5; the fill keeps the same 5.5 gap at the top as at the bottom and sides.
  const h = (113 * percent) / 100;
  return `<svg viewBox="0 0 60 136" role="img" aria-label="${t`Batterij ${percent}%`}">
    <rect class="cap" x="20" y="0" width="20" height="8" rx="3"/><rect class="shell" x="3" y="6" width="54" height="127" rx="9"/>
    ${percent ? `<rect x="10" y="${126 - h}" width="40" height="${h}" rx="5" fill="${charge(percent)}"/>` : ""}</svg>`;
}

export function batteryHtml(state, now = Date.now()) {
  const b = battery(state, now);
  const kinds = KIND();
  return `<section class="stack battery-section"><h2>${t`Je batterij`}</h2>
    <div class="battery">
      <div class="battery-text"><p>${b.fullAt ? t`Weer vol op ${when(b.fullAt)}` : t`Vol: klaar voor elke training`}</p>
        ${b.draining.length ? `<ul class="coming">${b.draining.map((d) => `<li><span>${runDate(d.day)}, ${kinds[d.kind]}</span><span>${t`nog ${d.left}%`}</span></li>`).join("")}</ul>` : ""}</div>
      <div class="battery-gauge">${batterySvg(b.percent)}<p class="forecast">${b.percent}%</p></div>
    </div>
    <p class="hint">${t`Een schatting op basis van onderzoek naar herstel na hardlopen en zware beentraining. We rekenen alsof je om 12:00 trainde. Je schema houdt hier al rekening mee.`}</p></section>`;
}

// Own anatomical drawing, front and back. Each path is the left half of the figure (seen from the viewer);
// the right half is the same path mirrored around x = 100.
const MIRROR = `transform="matrix(-1 0 0 1 200 0)"`;
const SILHOUETTE = `M100 50 L91 50 C91 58 91 64 90 68 C88 74 80 79 66 82 C52 85 44 94 43 110 C42 122 45 130 48 136
  C43 150 42 166 44 180 C39 198 37 220 37 240 C34 248 34 256 38 262 C42 266 48 262 49 254 L49 244
  C54 226 59 206 62 188 C64 178 66 164 66 152 C67 174 70 196 67 214 C60 240 60 278 64 302
  C66 318 69 330 69 342 C64 362 64 386 68 406 C66 414 60 420 62 426 L84 426 C85 418 83 410 82 402
  C85 382 88 360 88 342 C90 330 94 316 96 300 C98 280 98 258 100 240 Z`;
const FRONT = {
  rug: [`M100 70 L92 70 C88 76 80 80 68 83 C80 84 92 86 100 88 Z`],
  schouders: [`M66 83 C54 84 46 94 46 110 C46 120 49 128 53 133 C56 120 61 104 74 92 C72 88 70 85 66 83 Z`],
  borst: [`M98 90 C90 88 82 88 76 92 C66 100 61 112 62 126 C70 134 86 136 98 132 Z`],
  biceps: [`M55 135 C49 146 47 162 49 176 C53 181 59 181 62 175 C64 160 64 146 60 132 Z`],
  onderarmen: [`M49 182 C43 196 40 218 40 238 L48 242 C54 224 60 204 63 182 C59 186 53 186 49 182 Z`],
  buik: [`M98 136 L86 138 C84 160 84 186 88 208 C92 214 96 216 98 216 Z`, `M82 138 C72 140 66 152 68 170 C70 186 76 200 85 210 C81 186 80 160 82 138 Z`],
  "benen voor": [`M70 216 C62 238 62 272 66 298 C69 312 75 322 84 328 L93 322 C95 298 94 264 90 242 C85 230 78 222 70 216 Z`],
  binnenbenen: [`M99 234 L93 240 C96 260 97 280 96 300 C98 284 99 262 99 234 Z`],
  kuiten: [`M71 344 C66 360 66 382 70 400 L78 402 C81 382 84 360 83 344 C79 340 75 340 71 344 Z`],
};
const BACK = {
  rug: [`M100 66 L91 68 C86 76 76 81 64 85 C76 92 88 108 100 132 Z`, `M64 100 C62 120 66 146 76 170 C82 180 88 186 92 188 L92 130 C84 122 74 110 70 98 Z`],
  schouders: [`M64 85 C53 86 46 95 46 110 C46 120 49 128 53 133 C56 120 60 106 70 97 Z`],
  triceps: [`M55 135 C49 146 47 162 49 176 C53 181 59 181 62 175 C64 160 64 146 60 132 Z`],
  onderarmen: [`M49 182 C43 196 40 218 40 238 L48 242 C54 224 60 204 63 182 C59 186 53 186 49 182 Z`],
  onderrug: [`M100 138 L94 138 C93 164 92 190 88 208 C92 213 96 214 100 214 Z`],
  billen: [`M100 218 C90 213 77 215 69 225 C63 239 64 256 72 266 C82 273 94 271 100 262 Z`],
  "benen achter": [`M70 272 C64 292 66 316 72 334 L85 336 C89 318 93 296 97 274 C88 278 78 277 70 272 Z`],
  kuiten: [`M70 344 C62 358 62 380 68 396 C74 400 80 398 82 392 C86 376 86 358 83 344 C79 340 74 340 70 344 Z`],
};

function label(muscle, s) {
  const name = upper(tr(muscle));
  if (s.status === "red" || s.status === "orange") return t`${name}: klaar op ${when(s.readyAt)}`;
  if (s.status === "green") return t`${name}: klaar voor een training`;
  return s.lastDay ? t`${name}: al ${GREY_AFTER_DAYS} dagen of langer niet getraind` : t`${name}: nog niet getraind`;
}

function view(shapes, status, title) {
  const both = (d) => `<path d="${d}"/><path d="${d}" ${MIRROR}/>`;
  const groups = Object.entries(shapes).map(([m, parts]) => {
    const text = label(m, status[m]);
    return `<g class="muscle s-${status[m].status}" tabindex="0" role="img" aria-label="${text}" data-label="${text}">${parts.map(both).join("")}</g>`;
  });
  return `<figure><svg viewBox="30 0 140 432"><g class="body"><ellipse cx="100" cy="36" rx="17" ry="22"/>${both(SILHOUETTE)}</g>${groups.join("")}</svg><figcaption>${title}</figcaption></figure>`;
}

export function figureHtml(state, now = Date.now()) {
  const status = muscleStatus(state, now);
  const legend = [["red", t`net zwaar getraind`], ["orange", t`herstellende`], ["green", t`klaar`], ["grey", t`lang niet getraind`]];
  return `<section class="stack"><h2>${t`Hoe je spieren ervoor staan`}</h2>
    <div class="chart"><div class="figures">${view(FRONT, status, t`Voorkant`)}${view(BACK, status, t`Achterkant`)}</div>
      <output id="chart-label">${t`Wijs een spiergroep aan.`}</output></div>
    <ul class="legend">${legend.map(([s, text]) => `<li><span class="dot s-${s}"></span>${text}</li>`).join("")}</ul>
    <details><summary>${t`Bekijk als lijst`}</summary><ul class="coming">
      ${MUSCLE_GROUPS.map((m) => `<li><span>${label(m, status[m])}</span></li>`).join("")}</ul></details>
    <p class="hint">${t`Een schatting op basis van onderzoek naar spierherstel: ongeveer 2 dagen, 3 als je dicht bij falen kwam. We rekenen alsof je om 12:00 trainde.`}</p></section>`;
}
