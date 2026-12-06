// -----------------------------------------------------------------------------
// The integration end to end, on the SDK's fake Gladys and the fake
// Fuelprices.dk: discovery, states, cadence, triggers, failures (wrong key,
// 429, network), the action, the widget and the container's own timer.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { PRICE_BELOW, PRICE_DROP, TICK_MS, dropSize } from '../src/app.js';
import { Store } from '../src/store.js';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { API_KEY, HOUR, MINUTE, createStations, createWorld, house } from './helpers/world.js';

const ID = (gladys, id) => `${gladys.externalId('')}station:${id}`;
const CHEAP = (gladys) => `${gladys.externalId('')}cheapest:followed`;
const widget = (world, settings = {}) =>
  world.fake.widgetGet('fuel_prices', { settings, language: 'fr', units: 'metric' });

test('discovery: the cheapest device and the stations around the house, nearest first, no price read yet', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const devices = world.fake.discoveredDevices;
  assert.equal(devices[0].external_id, CHEAP(world.gladys));
  assert.equal(devices[1].external_id, ID(world.gladys, 1234));
  // Outside the radius (2104, 2107), without a position (2108): not listed.
  for (const id of [2104, 2107, 2108]) {
    assert.ok(!devices.some((d) => d.external_id === ID(world.gladys, id)), String(id));
  }
  assert.ok(devices.every((d) => d.should_poll === false));
  // Nothing followed: the area only, no bulk request.
  assert.deepEqual(world.api.paths(), ['/api/v1/stations/all']);
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
});

test('a station added: its prices at once, the cheapest among the followed ones', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createStations(world, [1234, 2102]);
  const { gladys, fake } = world;
  assert.equal(fake.lastState(`${ID(gladys, 1234)}:octane_95_price`), 14.29);
  assert.equal(fake.lastState(`${ID(gladys, 1234)}:diesel_price`), 12.99);
  assert.match(String(fake.lastState(`${ID(gladys, 1234)}:updated`)), /2026/);
  assert.equal(fake.lastState(`${CHEAP(gladys)}:diesel_price`), 12.89);
  assert.equal(fake.lastState(`${CHEAP(gladys)}:diesel_station`), 'OK Aarhus Syd');
  assert.equal(fake.lastState(`${CHEAP(gladys)}:octane_95_price`), 14.19);
  assert.ok(fake.widgetRefreshes.includes('fuel_prices'));
});

test('cadence: the prices every interval in one bulk request, the area once a day', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createStations(world, [1234, 4321]);
  const bulk = () => world.api.paths().filter((p) => p.endsWith('/bulk')).length;
  const area = () => world.api.paths().filter((p) => p.endsWith('/all')).length;
  assert.equal(bulk(), 0);
  world.clock.advance(TICK_MS);
  await world.app.tick();
  assert.equal(bulk(), 1, 'new stations followed: their prices on the next tick');
  for (let i = 0; i < 12; i += 1) {
    world.clock.advance(TICK_MS);
    await world.app.tick();
  }
  assert.equal(bulk(), 2, 'one more read after 60 minutes');
  assert.equal(world.api.calls.at(-1).url.searchParams.get('station_ids'), '1234,4321');
  world.clock.advance(24 * HOUR);
  await world.app.tick();
  assert.equal(area(), 2);
});

test('the interval of the configuration, never under 30 minutes', async (t) => {
  const world = await createWorld({
    config: { api_key: API_KEY, interval_minutes: 5 },
  });
  t.after(() => world.app.stop());
  await createStations(world, [1234]);
  await world.app.tick({ force: true });
  const before = world.api.count();
  world.clock.advance(25 * MINUTE);
  await world.app.tick();
  assert.equal(world.api.count(), before);
  world.clock.advance(5 * MINUTE);
  await world.app.tick();
  assert.equal(world.api.count(), before + 1);
});

test('triggers: a drop with its size, the round values crossed, the first price only remembered', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createStations(world, [1234, 2102]);
  assert.equal(world.fake.sceneEvents.length, 0);
  world.api.setPrice(1234, 'Diesel', '12.45');
  world.clock.advance(HOUR);
  await world.app.tick();
  const events = world.fake.sceneEvents;
  const drop = events.find((e) => e.key === PRICE_DROP && e.data.device === ID(world.gladys, 1234));
  assert.deepEqual(drop.data, {
    device: ID(world.gladys, 1234),
    fuel: 'diesel',
    station: 'Circle K Aarhus C – Testvej 1, 8000 Aarhus C',
    fuel_name: 'Gazole',
    price: 12.45,
    previous_price: 12.99,
    drop_size: '50_99',
    drop_ore: 54,
  });
  const below = events.filter(
    (e) => e.key === PRICE_BELOW && e.data.device === ID(world.gladys, 1234),
  );
  assert.deepEqual(
    below.map((e) => e.data.threshold),
    ['12.50'],
  );
  assert.equal(below[0].data.threshold_price, 12.5);
  // The cheapest diesel went from 12.89 (OK) to 12.45 (Circle K): a drop too.
  const cheapest = events.find(
    (e) => e.key === PRICE_DROP && e.data.device === CHEAP(world.gladys),
  );
  assert.equal(cheapest.data.drop_ore, 44);
  assert.equal(cheapest.data.drop_size, '25_49');
  assert.equal(cheapest.data.station, 'Circle K Aarhus C – Testvej 1, 8000 Aarhus C');
  // Same price again: nothing more. A rise: nothing.
  const count = events.length;
  world.api.setPrice(1234, 'Diesel', '13.45');
  world.clock.advance(HOUR);
  await world.app.tick();
  assert.equal(world.fake.sceneEvents.length, count);
});

test('another station followed is not a drop of the cheapest price', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createStations(world, [1234]);
  world.clock.advance(HOUR);
  await world.app.tick();
  // OK Aarhus Syd sells diesel at 12.89, less than Circle K (12.99).
  await createStations(world, [2102], { cheapest: false });
  world.clock.advance(HOUR);
  await world.app.tick();
  assert.equal(
    world.fake.sceneEvents.filter((e) => e.data.device === CHEAP(world.gladys)).length,
    0,
  );
});

test('a station back from inactive is not a drop of the cheapest price', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createStations(world, [1234, 2102]);
  world.api.inactive.add(2102);
  world.clock.advance(HOUR);
  await world.app.tick();
  world.api.inactive.delete(2102);
  world.clock.advance(HOUR);
  await world.app.tick();
  assert.deepEqual(world.fake.sceneEvents, []);
});

test('a reconnection to Gladys keeps the back-off of a refused key', async (t) => {
  const world = await createWorld({ config: { api_key: 'wrong-key-9999' } });
  t.after(() => world.app.stop());
  const calls = world.api.count();
  world.clock.advance(HOUR);
  world.gladys.emit('connected');
  await new Promise((resolve) => setTimeout(resolve, 50));
  await world.app.tick();
  assert.equal(world.api.count(), calls);
  assert.match(world.fake.connectionStatus.message.fr, /refuse la clé/);
});

test('the drop sizes', () => {
  assert.equal(dropSize(0), null);
  assert.equal(dropSize(1), 'lt_10');
  assert.equal(dropSize(9), 'lt_10');
  assert.equal(dropSize(10), '10_24');
  assert.equal(dropSize(25), '25_49');
  assert.equal(dropSize(99), '50_99');
  assert.equal(dropSize(250), '100_plus');
});

test('a restart neither repeats nor misses a drop (/data)', async (t) => {
  const first = await createWorld();
  await createStations(first, [1234]);
  await first.app.stop();
  const devices = first.gladys.devices;
  const second = await createWorld({ api: first.api, devices, dataDir: first.dataDir });
  t.after(() => second.app.stop());
  await second.app.tick({ force: true });
  assert.equal(second.fake.sceneEvents.length, 0);
  first.api.setPrice(1234, 'Blyfri 95', '14.19');
  second.clock.advance(HOUR);
  await second.app.tick();
  assert.deepEqual(
    second.fake.sceneEvents.filter((e) => e.key === PRICE_DROP).map((e) => e.data.drop_ore),
    [10, 10],
    'the station and the cheapest device',
  );
});

test('a refused key: red status, no new try for 6 hours, at once with a new key', async (t) => {
  const world = await createWorld({ config: { api_key: 'wrong-key-9999' } });
  t.after(() => world.app.stop());
  assert.equal(world.fake.connectionStatus.connected, false);
  assert.match(world.fake.connectionStatus.message.fr, /refuse la clé/);
  assert.deepEqual(Object.keys(world.fake.connectionStatus.message).sort(), [
    'de',
    'en',
    'es',
    'fr',
  ]);
  const calls = world.api.count();
  world.clock.advance(5 * HOUR);
  await world.app.tick();
  assert.equal(world.api.count(), calls);
  world.clock.advance(HOUR);
  await world.app.tick();
  assert.equal(world.api.count(), calls + 1);
  await world.fake.configUpdated({ api_key: API_KEY, language: 'fr' });
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.ok(world.fake.discoveredDevices.length > 1);
});

test('no key: nothing is read, the configuration asks for it', async (t) => {
  const world = await createWorld({ config: { language: 'fr' } });
  t.after(() => world.app.stop());
  assert.equal(world.api.count(), 0);
  assert.match(world.fake.connectionStatus.message.fr, /Saisissez votre clé/);
  assert.deepEqual(world.fake.discoveredDevices, []);
});

test('a 429: said once, a new try after an hour, the states of before kept', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createStations(world, [1234]);
  await world.app.tick({ force: true });
  world.api.status = 429;
  world.clock.advance(HOUR);
  await world.app.tick();
  assert.match(world.fake.connectionStatus.message.en, /limits the requests/);
  const calls = world.api.count();
  world.clock.advance(55 * MINUTE);
  await world.app.tick();
  assert.equal(world.api.count(), calls);
  world.api.status = null;
  world.clock.advance(5 * MINUTE);
  await world.app.tick();
  assert.equal(world.api.count(), calls + 1);
  assert.deepEqual(world.fake.connectionStatus, { connected: true });
  assert.equal(world.fake.lastState(`${ID(world.gladys, 1234)}:octane_95_price`), 14.29);
});

test('an inactive station: no more states, said in the widget, kept out of the cheapest', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createStations(world, [1234, 2102]);
  world.api.inactive.add(2102);
  world.clock.advance(HOUR);
  await world.app.tick();
  assert.equal(world.fake.lastState(`${CHEAP(world.gladys)}:diesel_price`), 12.99);
  const ack = await widget(world, { device: ID(world.gladys, 2102) });
  assert.match(ack.data.content.components[0].text, /ne donne plus de prix/);
});

test('no located house: only the cheapest device, and the configuration says why', async (t) => {
  const world = await createWorld({ houses: [] });
  t.after(() => world.app.stop());
  assert.equal(world.fake.discoveredDevices.length, 1);
  assert.match(world.fake.connectionStatus.message.fr, /Placez votre maison/);
  assert.equal(world.api.count(), 0);
});

test('the house moved: the area is read again on the next tick', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  world.gladys.fake.houses = [house({ latitude: 55.6761, longitude: 12.5683 })];
  world.clock.advance(HOUR);
  await world.app.tick();
  assert.equal(world.api.paths().filter((p) => p.endsWith('/all')).length, 2);
  assert.equal(world.fake.discoveredDevices.length, 1, 'no fixture station in Copenhagen');
});

test('the action: green with the stations and the cheapest price, red with the reason', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createStations(world, [1234, 2102]);
  const ok = await world.fake.action('test_api');
  assert.equal(ok.success, true);
  assert.match(
    ok.data.message.fr,
    /Clé acceptée, 8 station\(s\) à 5 km de la maison, 2 suivie\(s\)/,
  );
  assert.match(ok.data.message.fr, /Sans plomb 95 le moins cher : 14,19 kr\/l \(OK Aarhus Syd\)/);

  world.api.status = 429;
  const limited = await world.fake.action('test_api');
  assert.equal(limited.success, false);
  assert.match(limited.error.fr, /limite les requêtes/);

  world.api.status = null;
  world.api.down = true;
  const down = await world.fake.action('test_api');
  assert.equal(down.success, false);
  assert.match(down.error.fr, /injoignable/);
  world.api.down = false;

  await world.fake.configUpdated({ api_key: 'wrong-key-9999', language: 'fr' });
  const refused = await world.fake.action('test_api');
  assert.equal(refused.success, false);
  assert.match(refused.error.fr, /refuse la clé/);
  assert.match(refused.error.de, /prüfe ihn/);

  await world.fake.configUpdated({ language: 'fr' });
  const missing = await world.fake.action('test_api');
  assert.equal(missing.success, false);
  assert.match(missing.error.fr, /Saisissez votre clé/);
});

test('the widget: the cheapest of the followed stations, or one station, within the core budget', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  const empty = await widget(world);
  assert.match(empty.data.content.components[0].text, /Aucune station suivie/);
  await createStations(world, [1234, 2102]);
  const devices = world.gladys.devices;
  // The name given in Gladys, not the one of the API.
  devices.find((d) => d.external_id === ID(world.gladys, 2102)).name = 'OK près de chez moi';
  const cheapest = (await widget(world)).data.content;
  assert.deepEqual(validateWidgetContent(cheapest).errors ?? [], []);
  const tiles = cheapest.components.filter((c) => c.type === 'value');
  assert.deepEqual(
    tiles.map((c) => [c.label, c.value, c.unit]),
    [
      ['Sans plomb 95', 14.19, 'kr/l'],
      ['Gazole', 12.89, 'kr/l'],
    ],
  );
  const status = cheapest.components.find((c) => c.type === 'status');
  assert.equal(status.items[0].value, 'OK près de chez moi');
  assert.match(cheapest.components.at(-1).text, /2 station\(s\) suivie\(s\)/);

  const hidden = (await widget(world, { show_details: false })).data.content;
  assert.ok(!hidden.components.some((c) => c.type === 'status'));

  const one = (await widget(world, { device: ID(world.gladys, 1234) })).data.content;
  assert.deepEqual(validateWidgetContent(one).errors ?? [], []);
  assert.equal(one.components.filter((c) => c.type === 'value').length, 2);
  assert.match(one.components.at(-1).text, /^Circle K Aarhus C/);
});

test('the container reads on its own timer, without any core poll', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let clock = Date.UTC(2026, 11, 5, 15);
  const world = await createWorld({ timers: true, clock: { now: () => clock } });
  t.after(() => world.app.stop());
  await createStations(world, [1234]);
  const before = world.api.count();
  for (let i = 0; i < 13; i += 1) {
    clock += TICK_MS;
    t.mock.timers.tick(TICK_MS);
    // Let the tick's promises settle.
    for (let j = 0; j < 20; j += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }
  }
  assert.ok(world.api.count() >= before + 2, `${world.api.count() - before} read(s)`);
  assert.equal(world.fake.lastState(`${ID(world.gladys, 1234)}:octane_95_price`), 14.29);
});

test('a write under /data that fails is not fatal', async (t) => {
  // A file in place of the directory: every write fails.
  const file = join(mkdtempSync(join(tmpdir(), 'gladys-fuelprices-dk-')), 'file');
  writeFileSync(file, '');
  const world = await createWorld({ dataDir: file });
  t.after(() => world.app.stop());
  await createStations(world, [1234]);
  assert.ok(world.app.prices[ID(world.gladys, 1234)]);
  await new Store(file).save({ prices: {} });
});
