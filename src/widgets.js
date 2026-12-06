// -----------------------------------------------------------------------------
// The "Fuel prices" dashboard widget: the prices of a station added in Gladys,
// or of the cheapest device (the default), one tile per fuel followed; as
// details (a setting hides them), the station of each cheapest price; a
// caption with the station name or the number of stations followed, and the
// last update.
//
// Budget (core): 8 components, 2 texts — at most 6 tiles, 1 status and 1
// caption here.
// -----------------------------------------------------------------------------

import { MESSAGES, TEXT, formatDate, fuelName, pick } from './i18n.js';
import { unitOf } from './fuels.js';

export const WIDGET_KEY = 'fuel_prices';
export const MAX_TILES = 6;

/** The content is cached by the core: prices change a few times a day. */
export const WIDGET_TTL_SECONDS = 900;

const short = (value, max = 40) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);

/** The widget settings, normalized. */
export function normalizeSettings(settings = {}) {
  return {
    device: typeof settings.device === 'string' && settings.device ? settings.device : null,
    showDetails: settings.show_details !== false,
  };
}

/**
 * Build the widget content.
 * @param {object} options
 * @param {{ kind: 'cheapest', cheapest: object, followed: number, updated: Date | null,
 *   nameOf: (station: object) => string } | { kind: 'station', station: object | null,
 *   title: string }} options.target
 * @param {string[]} options.fuels the fuels followed
 * @param {boolean} options.showDetails
 * @param {'ok' | 'waiting' | 'failing' | 'noKey' | 'badKey' | 'rate'} options.status
 * @param {string} options.language
 */
export function buildWidgetContent({ target, fuels, showDetails, status, language }) {
  const components = [];
  const message = (text) => {
    components.push({ type: 'text', variant: 'body', text: pick(text, language) });
    return { ttl_seconds: WIDGET_TTL_SECONDS, components };
  };
  const problem = {
    waiting: TEXT.waiting,
    failing: TEXT.unreachable,
    noKey: TEXT.noKey,
    badKey: TEXT.badKey,
    rate: TEXT.rateLimited,
  }[status];
  if (problem) {
    return message(problem);
  }
  if (target.kind === 'cheapest' && target.followed === 0) {
    return message(TEXT.noStation);
  }
  if (target.kind === 'station' && !target.station) {
    return message(TEXT.waiting);
  }
  if (target.kind === 'station' && target.station.inactive) {
    return message(TEXT.inactive);
  }
  const priceOf =
    target.kind === 'station'
      ? (fuel) => target.station.prices[fuel]
      : (fuel) => target.cheapest[fuel]?.price;
  const shown = fuels.filter((fuel) => priceOf(fuel) !== undefined).slice(0, MAX_TILES);
  if (shown.length === 0) {
    return message(TEXT.noPrice);
  }
  for (const fuel of shown) {
    components.push({
      type: 'value',
      label: fuelName(fuel, language),
      value: Number(priceOf(fuel).toFixed(2)),
      unit: unitOf(fuel),
      icon: fuel.startsWith('charging') ? 'zap' : 'droplet',
    });
  }
  if (showDetails && target.kind === 'cheapest') {
    components.push({
      type: 'status',
      items: shown.map((fuel) => ({
        label: fuelName(fuel, language),
        value: short(target.nameOf(target.cheapest[fuel].station)),
      })),
    });
  }
  const caption =
    target.kind === 'station'
      ? [target.title, target.station.updated && formatDate(target.station.updated, language)]
          .filter(Boolean)
          .join(' · ')
      : pick(MESSAGES.followed(target.followed, target.updated), language);
  components.push({ type: 'text', variant: 'caption', text: short(caption, 200) });
  return { ttl_seconds: WIDGET_TTL_SECONDS, components };
}
