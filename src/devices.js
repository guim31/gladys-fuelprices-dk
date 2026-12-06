// -----------------------------------------------------------------------------
// The devices and their states (names of guim31/gladys-fuel-es-it).
//
// A station added from the discovery list ("station", key = the station id
// of Fuelprices.dk):
//   currency/decimal   <fuel>_price   per fuel followed it sells (lowest
//                                     price of its products of that family)
//   text/text          updated        last price update (time zone of Gladys)
//
// "Cheapest fuel – followed stations" ("cheapest", key "followed"), per fuel
// followed: the lowest price among the stations added in Gladys, and the
// station that sells it:
//   currency/decimal   <fuel>_price
//   text/text          <fuel>_station
//
// Gladys has no Danish krone unit: the prices carry no unit, "kr/l" or
// "kr/kWh" is in the feature name. No core polling: the container reads the
// API on its own timer (src/app.js). Ids must never change.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { unitOf } from './fuels.js';
import { NAMES, formatDate, fuelName, stationDeviceName, stationLabel } from './i18n.js';

export const STATION = 'station';
export const CHEAPEST = 'cheapest';
export const CHEAPEST_KEY = 'followed';

/** Display bounds of a price, kr/l or kr/kWh (Danish petrol is about 13-16 kr/l). */
export const PRICE_MAX = 40;

export const stationIds = (gladys, id) => gladys.externalIds(STATION, String(id));
export const cheapestIds = (gladys) => gladys.externalIds(CHEAPEST, CHEAPEST_KEY);

/**
 * The kind and key of a device external id: { kind: 'station', key: '1234' }
 * or { kind: 'cheapest', key: 'followed' }, else null.
 */
export function parseDeviceId(gladys, externalId) {
  const prefix = gladys.externalId('');
  const text = String(externalId ?? '');
  if (!text.startsWith(prefix)) {
    return null;
  }
  const match = /^(?:(station):(\d+)|(cheapest):(followed))$/.exec(text.slice(prefix.length));
  if (!match) {
    return null;
  }
  return match[1] ? { kind: STATION, key: match[2] } : { kind: CHEAPEST, key: match[4] };
}

const base = { read_only: true, has_feedback: false, keep_history: true };

const feature = (ids, key, name, definition) => ({
  ...base,
  ...definition,
  name,
  external_id: ids.feature(key),
});

const money = {
  category: DEVICE_FEATURE_CATEGORIES.CURRENCY,
  type: DEVICE_FEATURE_TYPES.CURRENCY.DECIMAL,
  min: 0,
  max: PRICE_MAX,
};

// A text: no history, min/max NOT NULL in the core.
const text = {
  category: DEVICE_FEATURE_CATEGORIES.TEXT,
  type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
  keep_history: false,
  min: 0,
  max: 0,
};

const namesOf = (config) => NAMES[config.language] ?? NAMES.fr;

const priceFeature = (ids, config, fuel) =>
  feature(
    ids,
    `${fuel}_price`,
    namesOf(config).price(fuelName(fuel, config.language), unitOf(fuel)),
    money,
  );

/**
 * A station device: the fuels followed it sells.
 * @param {object} station { id, record, prices: { fuel: price } }
 */
export function buildStationDevice(gladys, config, station) {
  const ids = stationIds(gladys, station.id);
  return {
    name: stationDeviceName(station.record),
    external_id: ids.device,
    should_poll: false,
    features: [
      ...config.fuels
        .filter((fuel) => station.prices[fuel] !== undefined)
        .map((fuel) => priceFeature(ids, config, fuel)),
      feature(ids, 'updated', namesOf(config).updated, text),
    ],
  };
}

/** The cheapest device. */
export function buildCheapestDevice(gladys, config) {
  const ids = cheapestIds(gladys);
  return {
    name: namesOf(config).cheapest,
    external_id: ids.device,
    should_poll: false,
    features: config.fuels.flatMap((fuel) => [
      priceFeature(ids, config, fuel),
      feature(
        ids,
        `${fuel}_station`,
        namesOf(config).station(fuelName(fuel, config.language)),
        text,
      ),
    ]),
  };
}

/**
 * The cheapest station per fuel among the given stations; equal prices: the
 * lowest id (stable).
 * @param {Array<{ id: number, prices: object }>} stations
 * @returns {Record<string, { price: number, station: object }>}
 */
export function cheapestOf(stations, fuels) {
  const result = {};
  for (const fuel of fuels) {
    for (const station of stations) {
      const price = station.prices[fuel];
      if (price === undefined) {
        continue;
      }
      const best = result[fuel];
      if (!best || price < best.price || (price === best.price && station.id < best.station.id)) {
        result[fuel] = { price, station };
      }
    }
  }
  return result;
}

/** The states of a station device. */
export function stationStates(gladys, config, station) {
  const ids = stationIds(gladys, station.id);
  const states = config.fuels
    .filter((fuel) => station.prices[fuel] !== undefined)
    .map((fuel) => ({
      device_feature_external_id: ids.feature(`${fuel}_price`),
      state: station.prices[fuel],
    }));
  if (station.updated) {
    states.push({
      device_feature_external_id: ids.feature('updated'),
      text: formatDate(station.updated, config.language),
    });
  }
  return states;
}

/** The states of the cheapest device. */
export function cheapestStates(gladys, config, cheapest) {
  const ids = cheapestIds(gladys);
  const states = [];
  for (const fuel of config.fuels) {
    const best = cheapest[fuel];
    if (!best) {
      continue;
    }
    states.push(
      { device_feature_external_id: ids.feature(`${fuel}_price`), state: best.price },
      {
        device_feature_external_id: ids.feature(`${fuel}_station`),
        text: stationLabel(best.station.record).slice(0, 200),
      },
    );
  }
  return states;
}
