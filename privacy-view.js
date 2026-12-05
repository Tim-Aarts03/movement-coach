// Privacy page. Check every sentence when something changes in what the site stores or loads.

const meta = (name) => document.querySelector(`meta[name="${name}"]`)?.content;

export function privacyView() {
  const contact = meta("contact");
  return `<div class="page">
    <div class="intro"><h1>Privacy</h1>
      <p>Wat je hier invult, blijft op je eigen telefoon of computer. T.A Vitality kan het niet zien.</p></div>
    <section class="stack"><h2>Wat er op je apparaat staat</h2>
      <p>Je schema, loopjes, hartslag, oefeningen en gewichten, en of je pijn had of ziek was. Ook een Strava-bestand wordt alleen op je apparaat gelezen.</p>
      <p>Iedereen die jouw browser gebruikt, kan deze gegevens zien. Een back-up heeft geen wachtwoord, dus bewaar hem op een veilige plek.</p></section>
    <section class="stack"><h2>Wat er naar buiten gaat</h2>
      <ul>
        <li>Deze site staat bij GitHub Pages van GitHub, een bedrijf van Microsoft. GitHub ontvangt bij elk bezoek technische gegevens, zoals je IP-adres. Dat is nodig om de site te tonen.</li>
        ${meta("counter") ? "<li>We tellen bezoeken met GoatCounter, zonder cookies. We zien welke schermen worden geopend en via welke site je komt. GoatCounter ontvangt daarbij technische gegevens, zoals je IP-adres.</li>" : ""}
      </ul>
      <p>We plaatsen geen cookies en verkopen geen gegevens.</p></section>
    <section class="stack"><h2>Je gegevens wissen</h2>
      <p>Ga naar Instellingen en kies 'Wis al mijn gegevens van dit apparaat'. Wis je de gegevens van je browser, dan is je schema ook weg. Maak dus eerst een back-up als je het wilt bewaren.</p></section>
    <section class="stack"><h2>Vragen of een klacht</h2>
      ${contact ? `<p>Mail T.A Vitality: <a href="mailto:${contact}">${contact}</a>.</p>` : ""}
      <p>Je kunt ook een klacht indienen bij de <a href="https://www.autoriteitpersoonsgegevens.nl" target="_blank" rel="noreferrer">Autoriteit Persoonsgegevens</a>.</p>
      <p class="hint">Laatst bijgewerkt op 5 december 2026.</p></section>
  </div>`;
}
