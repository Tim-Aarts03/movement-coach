// Anonymous visit counter (GoatCounter). Sends only which screen was opened and, once, the site
// the visitor came from. Off until a site code is set in config.json.

const SCREENS = ["welkom", "kies", "start", "krachtstart", "vandaag", "voortgang", "instellingen"];

export function visitUrl(host, screen, referrer = "") {
  if (!host || !SCREENS.includes(screen)) return null;
  const query = new URLSearchParams({ p: `/${screen}`, rnd: Math.random().toString(36).slice(2) });
  if (referrer) query.set("r", referrer);
  return `${host}/count?${query}`;
}

let previous = null;
export function countVisit(screen) {
  // Only the live site counts, not previews; redrawing the same screen is not a new visit.
  if (location.protocol !== "https:" || screen === previous) return;
  const outside = document.referrer && new URL(document.referrer).host !== location.host;
  const url = visitUrl(document.querySelector('meta[name="counter"]')?.content, screen, previous === null && outside ? document.referrer : "");
  previous = screen;
  if (url) new Image().src = url;
}
