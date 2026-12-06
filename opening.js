// The first screens: the moving rings, then the same rings as the choice between running and strength.

import { t } from "./i18n.js";

const ENTER = 'dur="2.6s" calcMode="spline" keyTimes="0;1" keySplines="0.19 1 0.22 1" fill="freeze"';
const BREATHE = 'dur="10s" begin="2.6s" repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines="0.45 0 0.55 1;0.45 0 0.55 1" additive="sum"';

/** Same movement as the T.A Vitality site: the circles drift together, then breathe. */
const drift = (side) => `
  <animateTransform attributeName="transform" type="translate" values="${side * 26} 0;0 0" ${ENTER}/>
  <animateTransform attributeName="transform" type="translate" values="0 0;${side * 3} 0;0 0" ${BREATHE}/>`;

export const openingView = (known) => `
  <section class="cover">
    <svg class="rings" viewBox="0 0 240 160" aria-hidden="true">
      <defs><clipPath id="cover-lens"><circle cx="88" cy="80" r="56">${drift(-1)}</circle></clipPath></defs>
      <g class="lens" clip-path="url(#cover-lens)"><circle cx="152" cy="80" r="56" opacity="0">
        <animate attributeName="opacity" values="0;1" dur="1.6s" begin="1.1s" fill="freeze"/>${drift(1)}</circle></g>
      <g class="ring left"><circle cx="88" cy="80" r="56">${drift(-1)}</circle></g>
      <g class="ring right"><circle cx="152" cy="80" r="56">${drift(1)}</circle></g>
    </svg>
    <div class="cover-text">
      <h1>movement coach<span class="dot">.</span></h1>
      <p>${t`Je training staat elke keer klaar. Gratis en zonder account.`}</p>
      <a class="button" href="${known ? "#vandaag" : "#kies"}" data-enter>${known ? t`Naar mijn training` : t`Begin`}</a>
    </div>
    <p class="cover-foot"><span>${t`Gemaakt door T.A Intelligence`}</span> <a href="#privacy">${t`Privacy`}</a></p>
  </section>`;

/** Left ring running, right ring strength, the overlap both. */
export const choiceRings = `
  <svg class="choose" viewBox="0 0 184 120" role="group" aria-label="${t`Kies wat je wilt doen`}">
    <a href="#start" data-choice="running" aria-label="${t`Hardlopen`}"><circle cx="60" cy="60" r="56"/><text x="36" y="60">${t`Hardlopen`}</text></a>
    <a href="#krachtstart" data-choice="strength" aria-label="${t`Kracht`}"><circle cx="124" cy="60" r="56"/><text x="148" y="60">${t`Kracht`}</text></a>
    <a href="#start" data-choice="both" aria-label="${t`Allebei`}"><path d="M92 14.04A56 56 0 0 1 92 105.96A56 56 0 0 1 92 14.04Z"/><text x="92" y="60">${t`Allebei`}</text></a>
  </svg>`;

const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** Show the rings standing still for people who prefer less motion. */
export function startRings() {
  const rings = document.querySelector(".rings");
  if (!rings || !calm.matches) return;
  rings.setCurrentTime(2.7);
  rings.pauseAnimations();
}

/** The rings slide out of the screen, then the next screen opens through the middle. */
export function enter(event, link) {
  if (calm.matches || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  const cover = document.querySelector(".cover");
  if (cover.classList.contains("leaving")) return;
  cover.classList.add("leaving");
  const open = () => new Promise((done) => {
    addEventListener("hashchange", done, { once: true });
    location.hash = link.hash;
  });
  setTimeout(() => {
    if (!document.startViewTransition) return open();
    document.documentElement.classList.add("through");
    document.startViewTransition(open).finished.finally(() => document.documentElement.classList.remove("through"));
  }, 850);
}
