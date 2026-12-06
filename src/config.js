// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys from the `config_schema` of
// `gladys-assistant-integration.json`. This module provides the defaults and
// normalizes the received object, so the rest of the code never deals with
// `undefined` or with a value typed by hand with stray spaces. The home
// location is not here: it is the one of the Gladys house (getHouses()).
// -----------------------------------------------------------------------------

import { FUEL_KEYS } from './fuels.js';

/** The languages of the Gladys interface, every text exists in all four. */
export const LANGUAGES = ['en', 'fr', 'de', 'es'];

export const RADIUS_MIN_KM = 1;
export const RADIUS_MAX_KM = 30;
/** Fair use: never more often than every 30 minutes. */
export const INTERVAL_MIN_MINUTES = 30;
export const INTERVAL_MAX_MINUTES = 1440;

/**
 * The fuel companies of fuelprices.dk (its "Selskaber" page, 12/2026), by the
 * key the configuration stores. A company matches when its name, lower case
 * and without punctuation, is the key or starts with it ("OIL! tank & go").
 */
export const COMPANIES = {
  circlek: 'Circle K',
  f24: 'F24',
  goon: "Go'on",
  ingo: 'Ingo',
  oil: 'OIL! tank & go',
  ok: 'OK',
  q8: 'Q8',
  shell: 'Shell',
  unox: 'Uno-X',
};
export const COMPANY_KEYS = Object.keys(COMPANIES);

export const companyKey = (name) =>
  String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** Whether a company name is one of the selected keys (none selected: every company). */
export function companyMatches(name, selected) {
  if (selected.length === 0) {
    return true;
  }
  const key = companyKey(name);
  return selected.some((s) => key === s || (s.length >= 3 && key.startsWith(s)));
}

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  // The personal key of the Fuelprices.dk API (secret).
  api_key: '',
  // Fuel families followed.
  fuels: ['octane_95', 'diesel'],
  // Fuel companies listed in Discovery: none selected means all of them.
  companies: [],
  // Radius around the house of Gladys, for the station list.
  radius_km: 5,
  // Minutes between two price reads (fair use: 30 at least).
  interval_minutes: 60,
  // Language of the device and feature names (frozen when a device is added)
  // and of the texts the container produces (dates, triggers, action).
  language: 'fr',
};

const integer = (raw, fallback, min, max) => {
  const text = String(raw ?? '').trim();
  const value = text === '' ? NaN : Math.round(Number(text.replace(',', '.')));
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
};

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const language = String(raw.language ?? DEFAULT_CONFIG.language);
  const fuels =
    raw.fuels === undefined || raw.fuels === null
      ? DEFAULT_CONFIG.fuels
      : normalizeList(raw.fuels, (id) => FUEL_KEYS.includes(id));
  return {
    apiKey: String(raw.api_key ?? '').trim(),
    // No fuel at all would leave devices without a price: the defaults then.
    fuels: FUEL_KEYS.filter((key) =>
      (fuels.length > 0 ? fuels : DEFAULT_CONFIG.fuels).includes(key),
    ),
    companies: normalizeList(raw.companies, (id) => COMPANY_KEYS.includes(id)),
    radiusKm: integer(raw.radius_km, DEFAULT_CONFIG.radius_km, RADIUS_MIN_KM, RADIUS_MAX_KM),
    intervalMinutes: integer(
      raw.interval_minutes,
      DEFAULT_CONFIG.interval_minutes,
      INTERVAL_MIN_MINUTES,
      INTERVAL_MAX_MINUTES,
    ),
    language: LANGUAGES.includes(language) ? language : DEFAULT_CONFIG.language,
  };
}

/**
 * A multi_select value: an array (a comma-separated string is accepted too),
 * unknown values dropped, without duplicates.
 * @param {unknown} raw
 * @param {(id: string) => boolean} known
 * @returns {string[]}
 */
function normalizeList(raw, known) {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [];
  return [...new Set(list.map((id) => String(id).trim()).filter(known))];
}
