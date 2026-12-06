// -----------------------------------------------------------------------------
// The fuels followed, and how a product of Fuelprices.dk belongs to one.
//
// The API keys the prices of a station by the product name each company uses
// ("Blyfri 95", "95 E10", "GoEasy Diesel Extra", "BIO100 DIESEL"...), and these
// names change from one company to the next. The integration follows fuel
// families instead, with the same grouping as the fuelprices.dk map: a family
// is worth the lowest price among the station's products of that family.
// Charging stations (category "charging", prices in kr/kWh) split into AC and
// DC charging.
//
// The keys are stored by the users (configuration, scenes, feature ids):
// they never change.
// -----------------------------------------------------------------------------

export const FUELS = {
  octane_92: {
    unit: 'kr/l',
    name: { en: 'Unleaded 92', fr: 'Sans plomb 92', de: 'Benzin 92', es: 'Gasolina 92' },
  },
  octane_95: {
    unit: 'kr/l',
    name: { en: 'Unleaded 95', fr: 'Sans plomb 95', de: 'Super 95', es: 'Gasolina 95' },
  },
  octane_100: {
    unit: 'kr/l',
    name: {
      en: 'Unleaded 98-100',
      fr: 'Sans plomb 98-100',
      de: 'Super Plus 98-100',
      es: 'Gasolina 98-100',
    },
  },
  diesel: {
    unit: 'kr/l',
    name: { en: 'Diesel', fr: 'Gazole', de: 'Diesel', es: 'Gasóleo' },
  },
  diesel_plus: {
    unit: 'kr/l',
    name: {
      en: 'Premium diesel',
      fr: 'Gazole premium',
      de: 'Premium-Diesel',
      es: 'Gasóleo premium',
    },
  },
  hvo: {
    unit: 'kr/l',
    name: { en: 'HVO diesel', fr: 'Gazole HVO', de: 'HVO-Diesel', es: 'Gasóleo HVO' },
  },
  charging_ac: {
    unit: 'kr/kWh',
    name: { en: 'AC charging', fr: 'Recharge AC', de: 'AC-Laden', es: 'Carga AC' },
  },
  charging_dc: {
    unit: 'kr/kWh',
    name: {
      en: 'DC fast charging',
      fr: 'Recharge rapide DC',
      de: 'DC-Schnellladen',
      es: 'Carga rápida DC',
    },
  },
};

export const FUEL_KEYS = Object.keys(FUELS);
export const CHARGING_KEYS = ['charging_ac', 'charging_dc'];

export const unitOf = (fuel) => FUELS[fuel].unit;

/**
 * A price as the API gives it ("14.29", "14,29", "14.29 kr", or a number),
 * in kroner; null when it is not a positive number.
 * @param {unknown} value
 * @returns {number | null}
 */
export function parsePrice(value) {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value !== 'string') {
    return null;
  }
  const digits = value.trim().replace(/[^\d.,]/g, '');
  if (!digits) {
    return null;
  }
  // "14,29": a decimal comma; "1,234.5": a thousands separator.
  const text =
    digits.includes(',') && !digits.includes('.')
      ? digits.replace(',', '.')
      : digits.replace(/,/g, '');
  const price = Number.parseFloat(text);
  return Number.isFinite(price) && price > 0 ? price : null;
}

/**
 * The family of a charging product: "DC 150 kW", "HPC", "Lynlader" -> DC;
 * "AC 22 kW", "Normal" -> AC; else by its power (50 kW and more is DC).
 */
function chargingFamily(product) {
  const text = product.toLowerCase();
  if (/\b(dc|hpc|ccs|chademo)\b|lyn|hurtig|fast|rapid|ultra/.test(text)) {
    return 'charging_dc';
  }
  if (/\bac\b|normal|type ?2/.test(text)) {
    return 'charging_ac';
  }
  const power = /(\d+(?:[.,]\d+)?)\s*kw\b/.exec(text);
  if (power) {
    return Number(power[1].replace(',', '.')) >= 50 ? 'charging_dc' : 'charging_ac';
  }
  return null;
}

/**
 * The family of a product of a station, or null when it belongs to none.
 * @param {string} product the API's product name
 * @param {object} [options]
 * @param {string} [options.unit] its price unit ("kr/l", "kr/kWh")
 * @param {boolean} [options.charging] the station is a charging station
 * @returns {string | null}
 */
export function familyOf(product, { unit = '', charging = false } = {}) {
  const name = String(product ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
  if (!name) {
    return null;
  }
  if (charging || /kwh/i.test(String(unit))) {
    return chargingFamily(name);
  }
  const compact = name.replace(/[^a-z0-9+]/g, '');
  if (name.includes('diesel') || /\bhvo/.test(name)) {
    if (/hvo|hydrotreated|paraffin|\bbio/.test(name)) {
      return 'hvo';
    }
    if (/\+|plus|premium|extra|v-?power|ultimate|milesplus/.test(name)) {
      return 'diesel_plus';
    }
    return 'diesel';
  }
  // Whole numbers only: "95 E10" or "100% bio" are no octane 100; "Blyfri98" is.
  const octane = (n) => new RegExp(`(^|[^0-9])(oktan |octane )?${n}(?![0-9%])`).test(name);
  if (octane(95)) {
    return 'octane_95';
  }
  if (octane(98) || octane(100) || /v-?power|ultimate/.test(name)) {
    return 'octane_100';
  }
  if (compact.includes('92')) {
    return 'octane_92';
  }
  if (compact.includes('95') || /blyfri|benzin|goeasy|oktan|octane|\be5\b|\be10\b/.test(name)) {
    return 'octane_95';
  }
  return null;
}

/**
 * The lowest price per family of a station record of the API.
 * @param {object} record { prices, price_units } of the API
 * @param {boolean} charging a charging station
 * @returns {Record<string, number>}
 */
export function familyPrices(record, charging) {
  const result = {};
  const units =
    record.price_units && typeof record.price_units === 'object' ? record.price_units : {};
  for (const [product, raw] of Object.entries(record.prices ?? {})) {
    const family = familyOf(product, { unit: units[product], charging });
    const price = parsePrice(raw);
    if (family && price !== null && (result[family] === undefined || price < result[family])) {
      result[family] = price;
    }
  }
  return result;
}
