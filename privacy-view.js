// Privacy page. Check every sentence when something changes in what the site stores or loads.

import { t } from "./i18n.js";

const meta = (name) => document.querySelector(`meta[name="${name}"]`)?.content;

export function privacyView() {
  const contact = meta("contact");
  return `<div class="page">
    <div class="intro"><h1>${t`Privacy`}</h1>
      <p>${t`Wat je hier invult, blijft op je eigen telefoon of computer. T.A Intelligence kan het niet zien.`}</p></div>
    <section class="stack"><h2>${t`Wat er op je apparaat staat`}</h2>
      <p>${t`Je schema, loopjes, hartslag, oefeningen en gewichten, en of je pijn had of ziek was. Ook een bestand van Strava of Garmin wordt alleen op je apparaat gelezen.`}</p>
      <p>${t`Iedereen die jouw browser gebruikt, kan deze gegevens zien. Een back-up heeft geen wachtwoord, dus bewaar hem op een veilige plek.`}</p></section>
    <section class="stack"><h2>${t`Wat er naar buiten gaat`}</h2>
      <ul>
        <li>${t`Deze site staat bij GitHub Pages van GitHub, een bedrijf van Microsoft. GitHub ontvangt bij elk bezoek technische gegevens, zoals je IP-adres. Dat is nodig om de site te tonen.`}</li>
        ${meta("counter") ? `<li>${t`We tellen bezoeken met GoatCounter, zonder cookies. We zien welke schermen worden geopend en via welke site je komt. GoatCounter ontvangt daarbij technische gegevens, zoals je IP-adres.`}</li>` : ""}
      </ul>
      <p>${t`We plaatsen geen cookies en verkopen geen gegevens.`}</p></section>
    <section class="stack"><h2>${t`Je gegevens wissen`}</h2>
      <p>${t`Ga naar Instellingen en kies 'Wis al mijn gegevens van dit apparaat'. Wis je de gegevens van je browser, dan is je schema ook weg. Maak dus eerst een back-up als je het wilt bewaren.`}</p></section>
    <section class="stack"><h2>${t`Vragen of een klacht`}</h2>
      ${contact ? `<p>${t`Mail T.A Intelligence:`} <a href="mailto:${contact}">${contact}</a>.</p>` : ""}
      <p>${t`Je kunt ook een klacht indienen bij de`} <a href="https://www.autoriteitpersoonsgegevens.nl" target="_blank" rel="noreferrer">${t`Autoriteit Persoonsgegevens`}</a>.</p>
      <p class="hint">${t`Laatst bijgewerkt op 6 december 2026.`}</p></section>
  </div>`;
}
