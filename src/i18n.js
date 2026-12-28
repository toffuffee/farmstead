import ru from "./locales/ru.json";
import en from "./locales/en.json";

const messages = { ru, en };
const legacyCategories = new Map(
  [
    "buildings",
    "machines",
    "plants",
    "paths",
    "decor",
    "markers",
    "furniture",
  ].map((key) => [ru[key], key]),
);
export function categoryId(value) {
  return legacyCategories.get(value) ?? value;
}

const base = import.meta.env.BASE_URL;
const route = location.pathname.slice(base.length).match(/^(ru|en)(?:\/|$)/)?.[1];
const saved = localStorage.getItem("farm-language");
const preferred =
  navigator.languages?.find((lang) => /^(ru|en)(-|$)/i.test(lang)) ??
  navigator.language;
export let language =
  route ||
  (["ru", "en"].includes(saved)
    ? saved
    : /^ru(-|$)/i.test(preferred)
      ? "ru"
      : "en");
function syncLink() {
  const url = new URL(location.href);
  url.pathname = base + language + "/";
  window.history.replaceState(null, "", url);
}
syncLink();
export function setLanguage(next) {
  language = next;
  localStorage.setItem("farm-language", language);
  syncLink();
}
export function t(key, locale = language) {
  return messages[locale][key];
}
