// -----------------------------------------------------------------------------
// The integration, wired on a Gladys client (the real one in index.js, the
// SDK's fake Gladys in the tests).
//
// Place: the first located house of Gladys (getHouses(), manifest
// `location: true`) and a radius around it, for the discovery list only. The
// stations followed are the ones the user adds in Gladys.
//
// Refresh: no core polling (should_poll false); the container ticks every
// 5 minutes on its own timer and calls the API when due:
//   - the prices of the stations added in Gladys, every `interval_minutes`
//     (30 at least, fair use), in one bulk request;
//   - the stations around the house, once a day, and at once when the house,
//     the radius, the companies or the fuels change (discovery);
//   - after a failure: 30 minutes, an hour after a 429, 6 hours after a
//     refused key (or as soon as the configuration changes).
// Every tick publishes the states that changed, each value sent again at least
// every 12 hours (heartbeat). A lower price on a device added in Gladys fires
// the "Fuel price drop" trigger, and "Fuel price below a value" when it falls
// under one of the round values of the trigger.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { ApiError, FuelpricesClient } from './api.js';
import { companyMatches, normalizeConfig } from './config.js';
import {
  CHEAPEST,
  STATION,
  buildCheapestDevice,
  buildStationDevice,
  cheapestIds,
  cheapestOf,
  cheapestStates,
  parseDeviceId,
  stationIds,
  stationStates,
} from './devices.js';
import { CHARGING_KEYS, familyPrices } from './fuels.js';
import { boxAround, distanceKm } from './geo.js';
import { MESSAGES, TEXT, fuelName, parseUpdate, stationLabel } from './i18n.js';
import { createIssueLog } from './issues.js';
import { Store } from './store.js';
import { WIDGET_KEY, buildWidgetContent, normalizeSettings } from './widgets.js';

const logger = createLogger({ name: 'fuelprices-dk' });

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
export const TICK_MS = 5 * MINUTE_MS;
export const AREA_MS = 24 * HOUR_MS;
export const RETRY_MS = {
  network: 30 * MINUTE_MS,
  server: 30 * MINUTE_MS,
  answer: 30 * MINUTE_MS,
  rate: HOUR_MS,
  auth: 6 * HOUR_MS,
};
export const HEARTBEAT_MS = 12 * HOUR_MS;
/** The house of Gladys is read again every hour (no update event). */
export const LOCATE_MS = HOUR_MS;
/** The discovery list: the nearest stations. */
export const MAX_DISCOVERED = 50;

export const ACTION_KEY = 'test_api';
export const PRICE_DROP = 'price_drop';
export const PRICE_BELOW = 'price_below';
export const TRIGGER_KEYS = [PRICE_DROP, PRICE_BELOW];

/** The round values of "Fuel price below a value": 1.00 to 20.00 kr, every 0.50. */
export const THRESHOLDS = Array.from({ length: 39 }, (_, i) => (1 + i / 2).toFixed(2));
/** At most this many values crossed by one price change are announced. */
export const MAX_CROSSINGS = 10;

/** The size classes of a drop, in øre: a multi_select filter keeps several. */
export const DROP_SIZES = [
  { key: 'lt_10', min: 1 },
  { key: '10_24', min: 10 },
  { key: '25_49', min: 25 },
  { key: '50_99', min: 50 },
  { key: '100_plus', min: 100 },
];
export const dropSize = (ore) => [...DROP_SIZES].reverse().find((s) => ore >= s.min)?.key ?? null;

/** A failed action: red in Gladys, with the message in the four languages. */
export class ActionFailure extends Error {
  constructor(text) {
    super(text.en);
    this.message = text;
  }
}

const FAILURE_TEXT = {
  auth: TEXT.badKey,
  rate: TEXT.rateLimited,
  network: TEXT.unreachable,
  server: TEXT.unreachable,
  answer: TEXT.unreachable,
};

/**
 * @param {object} gladys GladysIntegration, or the SDK's fake Gladys
 * @param {object} [options]
 * @param {typeof fetch} [options.fetch]
 * @param {Store} [options.store]
 * @param {() => number} [options.now]
 * @param {boolean} [options.timers] run the timer
 */
export function registerHandlers(
  gladys,
  {
    fetch: fetchImpl = globalThis.fetch,
    store = new Store(),
    now = () => Date.now(),
    timers = true,
  } = {},
) {
  let config = normalizeConfig(gladys.config ?? {});
  /** The first located house: { lat, lon } or null. */
  let home = null;
  /** What /data keeps: the last price seen per device and fuel (the triggers). */
  let persisted = { followed: null, prices: {} };
  /** Every station read, by id: { id, record, prices, updated, inactive, distanceKm }. */
  const stations = new Map();
  /** The ids of the stations around the house, nearest first, and their place. */
  let area = null;
  let areaAt = -Infinity;
  let pricesAt = -Infinity;
  /** The stations of the last price read: another set is read on the next tick. */
  let pricesKey = null;
  let pricesRead = false;
  /** The last failure: { kind, retryAt }. */
  let failure = null;
  let lastStatus = null;
  let locatedAt = -Infinity;
  let located = false;
  let firstArea = true;
  const gone = new Set();
  let timer = null;
  let stopped = false;
  let ticking = null;

  const apiIssues = createIssueLog(logger);
  const gladysIssues = createIssueLog(logger);

  const ready = store.load().then((data) => {
    persisted = {
      followed: typeof data.followed === 'string' ? data.followed : null,
      prices: data.prices && typeof data.prices === 'object' ? data.prices : {},
    };
  });

  const client = () => new FuelpricesClient({ apiKey: config.apiKey, fetch: fetchImpl });

  // --- What is followed -------------------------------------------------------

  /** The devices added in Gladys, parsed: [{ kind, key, device }]. */
  const created = () =>
    (gladys.devices ?? [])
      .map((device) => ({ ...parseDeviceId(gladys, device.external_id), device }))
      .filter((entry) => entry.kind);

  const followedIds = () =>
    created()
      .filter((e) => e.kind === STATION)
      .map((e) => Number(e.key))
      .sort((a, b) => a - b);

  const followedStations = () =>
    followedIds()
      .map((id) => stations.get(id))
      .filter((s) => s && !s.inactive);

  const categories = () => {
    const charging = config.fuels.some((f) => CHARGING_KEYS.includes(f));
    const fuel = config.fuels.some((f) => !CHARGING_KEYS.includes(f));
    return [...(fuel ? ['fuel'] : []), ...(charging ? ['charging'] : [])];
  };

  const placeKey = () =>
    JSON.stringify([home, config.radiusKm, config.companies, categories(), config.apiKey]);

  const cheapest = () => cheapestOf(followedStations(), config.fuels);

  /** A station record of the API, as the integration keeps it. */
  function remember(record, charging) {
    const id = record.station.id;
    const position =
      typeof record.station.latitude === 'number' && typeof record.station.longitude === 'number'
        ? { lat: record.station.latitude, lon: record.station.longitude }
        : null;
    const station = {
      id,
      record,
      charging,
      prices: record.inactive ? {} : familyPrices(record, charging),
      updated: parseUpdate(record.station.last_update),
      inactive: record.inactive === true,
      distanceKm: home && position ? distanceKm(home, position) : null,
    };
    stations.set(id, station);
    return station;
  }

  // --- Reading the API --------------------------------------------------------

  function failed(err) {
    const error = err instanceof ApiError ? err : new ApiError('network', err.message);
    failure = { kind: error.kind, retryAt: now() + RETRY_MS[error.kind] };
    apiIssues.fail('api', `Fuelprices.dk cannot be read: ${error.message}`);
  }

  function succeeded() {
    failure = null;
    apiIssues.ok('api', 'Fuelprices.dk answers again');
  }

  /** The stations around the house: the discovery list. */
  async function readArea() {
    areaAt = now();
    const key = placeKey();
    if (!home) {
      area = { key, ids: [] };
      return true;
    }
    const box = boxAround(home, config.radiusKm);
    const found = [];
    for (const category of categories()) {
      const records = await client().stationsIn(box, category);
      for (const record of records) {
        const charging = category === 'charging';
        if (!charging && !companyMatches(record.company?.company, config.companies)) {
          continue;
        }
        const station = remember(record, charging);
        if (station.distanceKm !== null && station.distanceKm <= config.radiusKm) {
          found.push(station);
        }
      }
    }
    // The configuration changed during the read: the forced tick reads again.
    if (placeKey() !== key) {
      return false;
    }
    found.sort((a, b) => a.distanceKm - b.distanceKm || a.id - b.id);
    area = { key, ids: found.map((s) => s.id) };
    if (firstArea) {
      firstArea = false;
      logger.info(`${found.length} station(s) within ${config.radiusKm} km of the house`);
    }
    return true;
  }

  /** The prices of the stations added in Gladys. */
  async function readPrices() {
    pricesAt = now();
    const ids = followedIds();
    pricesKey = JSON.stringify(ids);
    if (ids.length === 0) {
      return false;
    }
    const items = await client().pricesOf(ids);
    const seen = new Set();
    for (const record of items) {
      const known = stations.get(record.station.id);
      const charging = record.station.station_category === 'charging' || Boolean(known?.charging);
      const station = remember(record, charging);
      seen.add(station.id);
      if (station.inactive && !gone.has(station.id)) {
        gone.add(station.id);
        logger.info(`Station ${station.id} is no longer active on Fuelprices.dk`);
      } else if (!station.inactive) {
        gone.delete(station.id);
      }
    }
    for (const id of ids) {
      if (!seen.has(id) && !gone.has(id)) {
        gone.add(id);
        logger.info(`Station ${id} is unknown to Fuelprices.dk (no price)`);
        const known = stations.get(id);
        if (known) {
          stations.set(id, { ...known, inactive: true, prices: {} });
        }
      }
    }
    logger.debug(`Prices read for ${items.length} station(s)`);
    const first = !pricesRead;
    pricesRead = true;
    if (first) {
      await publishDiscovery();
    }
    return true;
  }

  // --- Discovery --------------------------------------------------------------

  function discoveredDevices() {
    if (!config.apiKey) {
      return [];
    }
    const devices = [buildCheapestDevice(gladys, config)];
    const followed = new Set(followedIds());
    for (const id of followed) {
      const station = stations.get(id);
      if (station && !station.inactive) {
        devices.push(buildStationDevice(gladys, config, station));
      }
    }
    if (area && area.key === placeKey()) {
      const listed = area.ids
        .filter((id) => !followed.has(id))
        .map((id) => stations.get(id))
        .filter((s) => s && config.fuels.some((fuel) => s.prices[fuel] !== undefined))
        .slice(0, MAX_DISCOVERED);
      for (const station of listed) {
        devices.push(buildStationDevice(gladys, config, station));
      }
    }
    return devices;
  }

  async function publishDiscovery() {
    try {
      await gladys.publishDiscoveredDevices(discoveredDevices());
      gladysIssues.ok('discovery', 'Discovered stations accepted by Gladys again');
    } catch (err) {
      gladysIssues.fail('discovery', `Discovered stations not accepted by Gladys: ${err.message}`);
    }
  }

  // --- States and the triggers ------------------------------------------------

  /** Current prices of each device added: [{ device, prices: { fuel: { price, station } } }]. */
  function currentPrices() {
    const best = cheapest();
    return created().flatMap(({ kind, key, device }) => {
      if (kind === CHEAPEST) {
        return [{ device, prices: best, cheapest: true }];
      }
      const station = stations.get(Number(key));
      if (!station || station.inactive) {
        return [];
      }
      const prices = {};
      for (const fuel of config.fuels) {
        if (station.prices[fuel] !== undefined) {
          prices[fuel] = { price: station.prices[fuel], station };
        }
      }
      return [{ device, prices, cheapest: false }];
    });
  }

  /**
   * A lower price than the last one seen on a device added in Gladys: a drop
   * event, and one event per round value it fell under. The first price seen
   * is only remembered, and so is the cheapest one after the stations
   * followed changed (another station is not a drop).
   */
  function priceEvents() {
    const events = [];
    // The active stations: one coming back from inactive is not a drop either.
    const followed = JSON.stringify(followedStations().map((s) => s.id));
    const sameStations = persisted.followed === followed;
    const seen = {};
    for (const { device, prices, cheapest: isCheapest } of currentPrices()) {
      const id = device.external_id;
      const before = persisted.prices[id] ?? {};
      seen[id] = {};
      for (const [fuel, { price, station }] of Object.entries(prices)) {
        seen[id][fuel] = price;
        const previous = before[fuel];
        if (typeof previous !== 'number' || (isCheapest && !sameStations)) {
          continue;
        }
        const ore = Math.round((previous - price) * 100);
        if (ore < 1) {
          continue;
        }
        const common = {
          device: id,
          fuel,
          station: nameOf(station),
          fuel_name: fuelName(fuel, config.language),
          price,
          previous_price: previous,
        };
        events.push({
          key: PRICE_DROP,
          data: { ...common, drop_size: dropSize(ore), drop_ore: ore },
        });
        const crossed = THRESHOLDS.filter((t) => previous >= Number(t) && price < Number(t));
        for (const threshold of crossed.reverse().slice(0, MAX_CROSSINGS)) {
          events.push({
            key: PRICE_BELOW,
            data: { ...common, threshold, threshold_price: Number(threshold) },
          });
        }
      }
    }
    // Devices deleted from Gladys: forgotten.
    const prices = { ...persisted.prices, ...seen };
    for (const id of Object.keys(prices)) {
      if (!(gladys.devices ?? []).some((device) => device.external_id === id)) {
        delete prices[id];
      }
    }
    if (
      followed !== persisted.followed ||
      JSON.stringify(prices) !== JSON.stringify(persisted.prices)
    ) {
      persisted = { followed, prices };
      store.save(persisted);
    }
    return events;
  }

  /** Remembered even when Gladys refuses the event: never fired in a loop. */
  async function sendEvents(events) {
    for (const { key, data } of events) {
      try {
        await gladys.publishSceneEvent(key, data);
        logger.debug(`Trigger ${key}: ${JSON.stringify(data)}`);
      } catch (err) {
        gladysIssues.fail('scene-event', `Trigger ${key} not sent to Gladys: ${err.message}`);
      }
    }
  }

  async function publishStates() {
    const states = created().flatMap(({ kind, key }) => {
      if (kind === CHEAPEST) {
        return cheapestStates(gladys, config, cheapest());
      }
      const station = stations.get(Number(key));
      return station && !station.inactive ? stationStates(gladys, config, station) : [];
    });
    if (states.length === 0) {
      return;
    }
    try {
      const { count } = await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
      if (count > 0) {
        logger.debug(`${count} state(s) published`);
      }
      gladysIssues.ok('states', 'States accepted by Gladys again');
    } catch (err) {
      gladysIssues.fail('states', `States not accepted by Gladys: ${err.message}`);
    }
  }

  /** The name of a station: the one given in Gladys when it is added. */
  function nameOf(station) {
    const device = (gladys.devices ?? []).find(
      (d) => d.external_id === stationIds(gladys, station.id).device,
    );
    return device?.name || stationLabel(station.record);
  }

  const status = () => {
    if (!config.apiKey) {
      return 'noKey';
    }
    if (failure) {
      return { auth: 'badKey', rate: 'rate' }[failure.kind] ?? 'failing';
    }
    if (!home && followedIds().length === 0) {
      return 'noHouse';
    }
    return pricesRead || area ? 'ok' : 'waiting';
  };

  /** The application status of the Configuration screen, sent on change only. */
  async function reportStatus() {
    const message = {
      noKey: TEXT.noKey,
      badKey: TEXT.badKey,
      rate: TEXT.rateLimited,
      failing: TEXT.unreachable,
      noHouse: TEXT.noHouse,
    }[status()];
    const value = message ? { connected: false, message } : { connected: true };
    const key = JSON.stringify(value);
    if (key === lastStatus) {
      return;
    }
    try {
      // The four languages: the core 5.2+ refuses a plain string.
      await gladys.setConnectionStatus(value.connected, value.message);
      lastStatus = key;
    } catch (err) {
      logger.debug(`Connection status not sent: ${err.message}`);
    }
  }

  // --- The tick ---------------------------------------------------------------

  const areaDue = () => !area || area.key !== placeKey() || now() - areaAt >= AREA_MS;
  const pricesDue = () =>
    pricesKey !== JSON.stringify(followedIds()) ||
    now() - pricesAt >= config.intervalMinutes * MINUTE_MS;

  /**
   * Call the API when due, publish what changed. One tick at a time: a
   * second caller waits for the one in progress.
   * @param {object} [options]
   * @param {boolean} [options.force] read now, failure or not
   */
  async function tick({ force = false } = {}) {
    while (force && ticking) {
      await ticking.catch(() => {});
    }
    if (ticking) {
      return ticking;
    }
    ticking = (async () => {
      if (gladys.connected === false) {
        logger.debug('Gladys unreachable: tick skipped');
        return;
      }
      // The house may have been located or moved in Gladys since.
      if (now() - locatedAt >= LOCATE_MS) {
        await locate();
      }
      let read = false;
      const waiting = failure && now() < failure.retryAt && !force;
      if (config.apiKey && !waiting) {
        try {
          if (force || areaDue()) {
            if (await readArea()) {
              await publishDiscovery();
            }
          }
          if (force || pricesDue()) {
            read = await readPrices();
          }
          succeeded();
        } catch (err) {
          failed(err);
        }
      }
      await publishStates();
      if (read) {
        await sendEvents(priceEvents());
        gladys.requestWidgetRefresh(WIDGET_KEY);
      }
      await reportStatus();
    })().finally(() => {
      ticking = null;
    });
    return ticking;
  }

  function schedule() {
    clearTimeout(timer);
    timer = null;
    if (!timers || stopped) {
      return;
    }
    timer = setTimeout(async () => {
      timer = null;
      try {
        await tick();
      } catch (err) {
        logger.error(`Refresh failed (${err.message})`);
      } finally {
        schedule();
      }
    }, TICK_MS);
  }

  /** The first located house of Gladys; a change is logged once. */
  async function locate() {
    locatedAt = now();
    let found;
    try {
      const house = (await gladys.getHouses()).find(
        (h) => typeof h.latitude === 'number' && typeof h.longitude === 'number',
      );
      found = house ? { lat: house.latitude, lon: house.longitude } : null;
      gladysIssues.ok('houses', 'Houses of Gladys readable again');
    } catch (err) {
      gladysIssues.fail('houses', `Houses of Gladys not readable (${err.message})`);
      return;
    }
    if (!located || JSON.stringify(found) !== JSON.stringify(home)) {
      logger.info(found ? 'House located in Gladys' : 'No located house in Gladys');
    }
    located = true;
    home = found;
  }

  /**
   * (Re)start: locate the house, publish the cheapest device, read, then tick.
   * A reconnection to Gladys keeps the back-off of a refused key or a 429;
   * a new configuration tries again at once.
   */
  async function start({ configChanged = false } = {}) {
    await ready;
    stopped = false;
    lastStatus = null;
    if (configChanged) {
      failure = null;
    }
    firstArea = true;
    await locate();
    await publishDiscovery();
    schedule();
    await tick({ force: !failure || now() >= failure.retryAt });
  }

  // --- Handlers ---------------------------------------------------------------

  gladys.onScanRequest(async () => {
    await locate();
    if (config.apiKey && (areaDue() || failure)) {
      await tick({ force: true });
    }
    await gladys.publishDiscoveredDevices(discoveredDevices());
  });

  // A device just added: its states again now (the core dropped the ones it
  // received before the feature existed), and its first prices remembered.
  const onDeviceAdded = async () => {
    await ticking?.catch(() => {});
    await publishStates();
    await sendEvents(priceEvents());
    gladys.requestWidgetRefresh(WIDGET_KEY);
  };
  gladys.onDeviceCreated(onDeviceAdded);
  gladys.onDeviceUpdated(onDeviceAdded);
  gladys.onDeviceDeleted(() => gladys.requestWidgetRefresh(WIDGET_KEY));

  gladys.onAction(ACTION_KEY, async () => {
    logger.info('Action: test the API key');
    if (!config.apiKey) {
      throw new ActionFailure(TEXT.noKey);
    }
    await locate();
    failure = null;
    await tick({ force: true });
    if (failure) {
      throw new ActionFailure(FAILURE_TEXT[failure.kind]);
    }
    const best = cheapest();
    const fuel = config.fuels.find((f) => best[f]);
    return MESSAGES.testOk({
      around: home && area ? area.ids.length : null,
      radiusKm: config.radiusKm,
      followed: followedIds().length,
      cheapest: fuel ? { fuel, price: best[fuel].price, record: best[fuel].station.record } : null,
    });
  });

  gladys.onWidgetGet(WIDGET_KEY, async ({ settings, language }) => {
    const normalized = normalizeSettings(settings);
    const parsed = normalized.device ? parseDeviceId(gladys, normalized.device) : null;
    let target;
    if (parsed?.kind === STATION) {
      const device = (gladys.devices ?? []).find((d) => d.external_id === normalized.device);
      const station = stations.get(Number(parsed.key)) ?? null;
      target = {
        kind: 'station',
        station,
        title: device?.name ?? (station && stationLabel(station.record)),
      };
    } else {
      const followed = followedStations();
      const dates = followed.map((s) => s.updated).filter(Boolean);
      target = {
        kind: 'cheapest',
        cheapest: cheapest(),
        followed: followedIds().length,
        updated: dates.length > 0 ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null,
        nameOf,
      };
    }
    const current = status();
    return buildWidgetContent({
      target,
      fuels: config.fuels,
      showDetails: normalized.showDetails,
      status: current === 'noHouse' ? 'ok' : current,
      language,
    });
  });

  gladys.onConfigUpdated(async (raw) => {
    config = normalizeConfig(raw);
    logger.info('New configuration received');
    await start({ configChanged: true });
  });

  gladys.on('connected', async () => {
    try {
      config = normalizeConfig(await gladys.getConfig());
      await start();
    } catch (err) {
      logger.error(`Post-connection initialization failed: ${err.message}`);
      await gladys.setConnectionStatus(false, TEXT.initFailed).catch(() => {});
    }
  });

  return {
    ready,
    tick,
    /** For the tests: what the integration holds. */
    get stations() {
      return stations;
    },
    get prices() {
      return persisted.prices;
    },
    get failure() {
      return failure;
    },
    /** Stop the timer and wait for the last write under /data. */
    async stop() {
      stopped = true;
      clearTimeout(timer);
      timer = null;
      await ticking?.catch(() => {});
      await store.flush();
    },
  };
}

export { cheapestIds, stationIds };
