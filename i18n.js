// Language of the visitor's phone or browser: Dutch for Dutch, English for every other language.
// The Dutch text is the key: a missing translation shows Dutch, and the tests catch it.
// Another language later = one more file like lang-en.js, added to DICTS.

import en from "./lang-en.js";

const DICTS = { en };

function detect() {
  if (typeof document === "undefined") return "nl"; // tests and tools read the Dutch source text
  // ?lang=en shows another language on this device, for testing; it is not remembered.
  const wanted = new URLSearchParams(location.search).get("lang") ?? navigator.languages?.[0] ?? navigator.language ?? "";
  const code = wanted.toLowerCase().slice(0, 2);
  return code === "nl" ? "nl" : DICTS[code] ? code : "en";
}

export let lang = detect();
/** For tests only. */
export const setLang = (code) => { lang = code; };
export const locale = () => ({ nl: "nl-NL", en: "en-GB" })[lang] ?? lang;

/** Translated text from a tagged template: t`Nog ${n} dagen` looks up "Nog {0} dagen". */
export function t(strings, ...values) {
  const key = strings.reduce((text, part, i) => `${text}{${i - 1}}${part}`);
  const text = lang === "nl" ? key : DICTS[lang]?.[key] ?? key;
  return text.replace(/\{(\d+)\}/g, (_, i) => values[i]);
}

/** Translated text that comes from data, such as an exercise's instructions or a muscle group. */
export const tr = (text) => (lang === "nl" || !text ? text : DICTS[lang]?.[text] ?? text);
