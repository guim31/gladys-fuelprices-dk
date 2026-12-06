// -----------------------------------------------------------------------------
// Quiet logs: a normal cycle writes nothing at the info level, a failure that
// lasts writes one line when it starts and one when it ends, and the API key
// never appears.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { API_KEY, HOUR, createStations, createWorld } from './helpers/world.js';

/** Capture what the loggers write, at a given LOG_LEVEL. */
function captureLogs(t, level) {
  const previous = process.env.LOG_LEVEL;
  process.env.LOG_LEVEL = level;
  t.after(() => {
    process.env.LOG_LEVEL = previous;
  });
  const lines = [];
  for (const stream of ['log', 'error', 'warn', 'info', 'debug']) {
    t.mock.method(console, stream, (...args) => lines.push(args.map(String).join(' ')));
  }
  return lines;
}

test('a normal cycle writes nothing at the info level', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createStations(world, [1234, 2102]);
  const lines = captureLogs(t, 'info');
  for (let i = 0; i < 6; i += 1) {
    world.clock.advance(HOUR);
    world.api.setPrice(1234, 'Diesel', String(12.99 - i / 10));
    await world.app.tick();
    await world.fake.widgetGet('fuel_prices', { settings: {}, language: 'fr', units: 'metric' });
  }
  assert.ok(world.api.count() >= 6);
  assert.ok(world.fake.sceneEvents.length > 0);
  assert.deepEqual(lines, []);
});

test('a lasting failure: one line when it starts, one when it ends, never the key', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createStations(world, [1234]);
  await world.app.tick({ force: true });
  const lines = captureLogs(t, 'debug');
  world.api.status = 503;
  for (let i = 0; i < 4; i += 1) {
    world.clock.advance(HOUR);
    await world.app.tick();
  }
  const visible = () => lines.filter((l) => !l.includes('[DEBUG]'));
  assert.equal(visible().length, 1);
  assert.match(
    visible()[0],
    /\[WARN\].*Fuelprices\.dk cannot be read: Fuelprices\.dk answered HTTP 503/,
  );
  world.api.status = null;
  world.clock.advance(HOUR);
  await world.app.tick();
  assert.equal(visible().length, 2);
  assert.match(visible()[1], /\[INFO\].*Fuelprices\.dk answers again/);
  assert.ok(lines.every((l) => !l.includes(API_KEY)));
});

test('a refused key is said once, without the key', async (t) => {
  const lines = captureLogs(t, 'debug');
  const world = await createWorld({ config: { api_key: 'wrong-key-9999' } });
  t.after(() => world.app.stop());
  for (let i = 0; i < 3; i += 1) {
    world.clock.advance(6 * HOUR);
    await world.app.tick();
  }
  assert.equal(lines.filter((l) => l.includes('[WARN]')).length, 1);
  assert.ok(lines.every((l) => !l.includes('wrong-key-9999')));
});
