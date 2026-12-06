// -----------------------------------------------------------------------------
// A complete test world: the SDK's fake Gladys (with a located house), a fake
// Fuelprices.dk behind a fake `fetch`, a temporary /data and a manual clock,
// with the integration wired on top through registerHandlers. No timer runs
// unless `timers: true`: the tests call `app.tick()`. No test touches the
// network.
//
// The fake API follows the OpenAPI document of https://fuelprices.dk/api/docs
// (12/2026): the X-API-KEY header, `/v1/stations/all` filtered by `bbox`
// (minLng,minLat,maxLng,maxLat) and `station_category`, `/v1/stations/bulk`
// by `station_ids` with pages, `inactive: true` and empty prices for an
// inactive station, unknown ids omitted. Its 401 bodies are the real ones
// (checked against the live API without a key and with a wrong one). The
// station records (test/fixtures/stations-*.json) follow the schemas and the
// Home Assistant fixture (prices as strings, "kr/l"); the product names are
// the ones of the companies, the stations and addresses are made up.
// -----------------------------------------------------------------------------

import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { registerHandlers } from '../../src/app.js';
import { Store } from '../../src/store.js';

// The integration logs its lifecycle; keep the test output readable.
process.env.LOG_LEVEL ??= 'silent';

export const fixture = (name) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8'));

export const START = Date.UTC(2026, 11, 5, 15, 0, 0);
export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;

export const API_KEY = 'test-key-0000';
export const AARHUS = { latitude: 56.1567, longitude: 10.2108 };
export const house = (position = AARHUS) => ({
  id: 'house-1',
  name: 'Maison',
  selector: 'maison',
  ...position,
});

/** A manual clock. */
export function createClock(start = START) {
  const clock = {
    time: start,
    now: () => clock.time,
    advance(ms) {
      clock.time += ms;
    },
  };
  return clock;
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

/**
 * The fake API. `fuel` and `charging` hold the station records (edited by the
 * tests), `inactive` the ids answered as inactive, `status` forces an HTTP
 * status on every call (429, 500...), `down` a network failure. Every call is
 * recorded.
 */
export function createFakeApi() {
  const api = {
    calls: [],
    fuel: fixture('stations-fuel.json'),
    charging: fixture('stations-charging.json'),
    inactive: new Set(),
    /** @type {number | null} */
    status: null,
    down: false,
    /** @type {typeof fetch} */
    fetch: async (input, init = {}) => {
      const url = new URL(String(input));
      const key = init.headers?.['X-API-KEY'];
      api.calls.push({ url, key });
      if (api.down) {
        throw new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } });
      }
      if (url.origin !== 'https://fuelprices.dk' || !url.pathname.startsWith('/api/v1/')) {
        return json({ detail: 'Not Found' }, 404);
      }
      if (!key) {
        return json({ detail: 'Not authenticated' }, 401);
      }
      if (key !== API_KEY) {
        return json({ detail: 'Unauthorized - User not found' }, 401);
      }
      if (api.status) {
        return json({ detail: 'error' }, api.status);
      }
      const all = [...api.fuel, ...api.charging];
      if (url.pathname === '/api/v1/stations/all') {
        const category = url.searchParams.get('station_category') ?? 'fuel';
        const bbox = url.searchParams.get('bbox');
        let list = category === 'charging' ? api.charging : api.fuel;
        if (bbox) {
          const [minLng, minLat, maxLng, maxLat] = bbox.split(',').map(Number);
          list = list.filter(
            ({ station: s }) =>
              typeof s.latitude === 'number' &&
              s.longitude >= minLng &&
              s.longitude <= maxLng &&
              s.latitude >= minLat &&
              s.latitude <= maxLat,
          );
        }
        return json(list);
      }
      if (url.pathname === '/api/v1/stations/bulk') {
        const ids = (url.searchParams.get('station_ids') ?? '').split(',').filter(Boolean);
        if (ids.length > 1000) {
          return json({ detail: [{ msg: 'too many ids' }] }, 422);
        }
        const page = Number(url.searchParams.get('page') ?? 1);
        const size = Number(url.searchParams.get('page_size') ?? 100);
        const items = all
          .filter((r) => ids.includes(String(r.station.id)))
          .sort((a, b) => a.station.id - b.station.id)
          .map((r) =>
            api.inactive.has(r.station.id)
              ? { ...r, prices: {}, price_units: {}, price_kinds: {}, inactive: true }
              : { ...r, inactive: false },
          );
        return json({
          items: items.slice((page - 1) * size, page * size),
          page,
          page_size: size,
          total: items.length,
          total_pages: Math.ceil(items.length / size),
        });
      }
      return json({ detail: 'Not Found' }, 404);
    },
    count: () => api.calls.length,
    paths: () => api.calls.map((c) => c.url.pathname),
    /** Change a price (a string, as the API gives it) of a station. */
    setPrice(id, product, value) {
      const record = [...api.fuel, ...api.charging].find((r) => r.station.id === id);
      record.prices[product] = value;
    },
  };
  return api;
}

/**
 * @param {object} [options]
 * @param {object} [options.config] raw integration config
 * @param {Array} [options.houses]
 * @param {Array} [options.devices] devices already created in Gladys
 */
export async function createWorld({
  clock = createClock(),
  api = createFakeApi(),
  config = { language: 'fr', api_key: API_KEY },
  houses = [house()],
  devices = [],
  connect = true,
  dataDir = mkdtempSync(join(tmpdir(), 'gladys-fuelprices-dk-')),
  timers = false,
} = {}) {
  const gladys = createFakeGladys({ config, devices, houses });
  const app = registerHandlers(gladys, {
    fetch: api.fetch,
    store: new Store(dataDir),
    now: clock.now,
    timers,
  });
  if (connect) {
    await gladys.connect();
  }
  return { gladys, fake: gladys.fake, api, app, clock, dataDir };
}

/** Add discovered devices in Gladys, as the user would (all, or the first `count`). */
export async function createAll(world, count = Infinity) {
  for (const device of world.fake.discoveredDevices.slice(0, count)) {
    await world.fake.deviceCreated(device);
  }
}

/** Add the discovered station devices of these ids (and the cheapest device). */
export async function createStations(world, ids, { cheapest = true } = {}) {
  for (const device of world.fake.discoveredDevices) {
    const id = /:station:(\d+)$/.exec(device.external_id)?.[1];
    if (
      (id && ids.includes(Number(id))) ||
      (cheapest && device.external_id.endsWith(':cheapest:followed'))
    ) {
      await world.fake.deviceCreated(device);
    }
  }
}

/** The discovered devices of a configuration. */
export async function discoveredDevices(options) {
  const world = await createWorld(options);
  const devices = world.fake.discoveredDevices;
  await world.app.stop();
  return devices;
}
