// -----------------------------------------------------------------------------
// Consistency checks between `gladys-assistant-integration.json` and the code.
// The manifest is validated by the store indexer, but nothing there can know
// which handlers the code actually registers — these tests keep both in sync.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  ACTION_KEY,
  DROP_SIZES,
  PRICE_BELOW,
  PRICE_DROP,
  THRESHOLDS,
  TRIGGER_KEYS,
} from '../src/app.js';
import {
  COMPANIES,
  DEFAULT_CONFIG,
  INTERVAL_MAX_MINUTES,
  INTERVAL_MIN_MINUTES,
  LANGUAGES,
  RADIUS_MAX_KM,
  RADIUS_MIN_KM,
} from '../src/config.js';
import { FUELS, FUEL_KEYS } from '../src/fuels.js';
import { WIDGET_KEY } from '../src/widgets.js';
import { HOUR, createStations, createWorld } from './helpers/world.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));

const keysOf = (list) => (list ?? []).map((entry) => entry.key);
const field = (key) => manifest.config_schema.find((f) => f.key === key);
const trigger = (key) => manifest.scene_triggers.find((t) => t.key === key);

test('identity: name, image, cover, cloud transport, categories, Denmark, location', () => {
  assert.equal(manifest.name, 'Fuelprices.dk');
  assert.equal(manifest.type, 'device');
  assert.match(manifest.docker_image, /^ghcr\.io\/guim31\/gladys-fuelprices-dk:/);
  assert.equal(
    manifest.cover_image,
    'https://raw.githubusercontent.com/guim31/gladys-fuelprices-dk/main/cover.png',
  );
  assert.deepEqual(manifest.transports, ['cloud']);
  assert.deepEqual(manifest.categories, ['transport', 'energy']);
  assert.deepEqual(manifest.countries, ['DK']);
  // getHouses() needs it (403 otherwise).
  assert.equal(manifest.location, true);
  // `countries` needs Gladys 5.3.0 (and covers the 5.1.0 of the triggers and widget).
  assert.equal(manifest.gladys_version, '>=5.3.0');
});

test('the manifest version is the package version, and the image is tagged with it', () => {
  assert.equal(manifest.version, pkg.version, 'manifest version must match package.json');
  assert.ok(manifest.docker_image.endsWith(`:${manifest.version}`));
});

test('two triggers, a widget, an action, no scene action', () => {
  assert.deepEqual(keysOf(manifest.scene_triggers), TRIGGER_KEYS);
  assert.deepEqual(keysOf(manifest.widgets), [WIDGET_KEY]);
  assert.deepEqual(keysOf(manifest.actions), [ACTION_KEY]);
  // An action applies no `default` and cannot fill a secret (Gladys#3154, #3155).
  assert.equal(manifest.actions[0].fields, undefined);
  assert.equal(manifest.scene_actions, undefined);
});

test('config_schema defaults stay consistent with DEFAULT_CONFIG', () => {
  const valued = manifest.config_schema.filter((f) => f.type !== 'section');
  assert.deepEqual(keysOf(valued).sort(), Object.keys(DEFAULT_CONFIG).sort());
  for (const f of valued) {
    if (f.default !== undefined) {
      assert.deepEqual(DEFAULT_CONFIG[f.key], f.default, f.key);
    }
  }
  assert.equal(field('api_key').type, 'secret');
  assert.equal(field('api_key').required, true);
  assert.deepEqual(
    field('language').options.map((o) => o.value),
    LANGUAGES,
  );
  assert.deepEqual(
    field('companies').options.map((o) => [o.value, o.label.en]),
    Object.entries(COMPANIES),
  );
  // Number fields are rendered without `step`: integers only.
  assert.equal(field('radius_km').min, RADIUS_MIN_KM);
  assert.equal(field('radius_km').max, RADIUS_MAX_KM);
  assert.equal(field('interval_minutes').min, INTERVAL_MIN_MINUTES);
  assert.equal(field('interval_minutes').max, INTERVAL_MAX_MINUTES);
  for (const key of ['radius_km', 'interval_minutes']) {
    assert.ok(Number.isInteger(field(key).default), key);
  }
});

test('every fuel option is a fuel of the code, named like the code', () => {
  for (const options of [
    field('fuels').options,
    trigger(PRICE_DROP).fields.find((f) => f.key === 'fuel').options,
    trigger(PRICE_BELOW).fields.find((f) => f.key === 'fuel').options,
  ]) {
    assert.deepEqual(
      options.map((o) => o.value),
      FUEL_KEYS,
    );
    for (const option of options) {
      assert.deepEqual(option.label, FUELS[option.value].name);
    }
  }
});

test('the drop sizes and the round values of the triggers are the ones of the code', () => {
  assert.deepEqual(
    trigger(PRICE_DROP)
      .fields.find((f) => f.key === 'drop_size')
      .options.map((o) => o.value),
    DROP_SIZES.map((s) => s.key),
  );
  const threshold = trigger(PRICE_BELOW).fields.find((f) => f.key === 'threshold');
  assert.deepEqual(
    threshold.options.map((o) => o.value),
    THRESHOLDS,
  );
  assert.equal(threshold.type, 'select');
});

test('the widget settings: a device of the integration, and the details hidden by a setting', () => {
  const settings = manifest.widgets[0].settings;
  assert.deepEqual(keysOf(settings), ['device', 'show_details']);
  assert.equal(settings[0].source, 'devices');
  assert.equal(settings[1].default, true);
});

test('the configuration links the key registration and the API, and says not affiliated', () => {
  const intro = field('intro');
  assert.match(intro.description.en, /Not affiliated with Fuelprices\.dk/);
  assert.match(intro.description.fr, /Sans lien avec Fuelprices\.dk/);
  assert.deepEqual(
    intro.links.map((l) => l.url),
    ['https://fuelprices.dk/registrer', 'https://fuelprices.dk/api/docs'],
  );
});

test('the catalog description holds 10 to 100 characters per language', () => {
  for (const [lang, text] of Object.entries(manifest.description)) {
    assert.ok(text.length >= 10 && text.length <= 100, `description.${lang}: ${text.length}`);
  }
});

test('the triggers send exactly their declared fields and variables, with their types', async (t) => {
  const world = await createWorld();
  t.after(() => world.app.stop());
  await createStations(world, [1234, 2102]);
  world.api.setPrice(1234, 'Diesel', '11.95');
  world.api.setPrice(2102, 'Blyfri 95', '13.95');
  world.clock.advance(HOUR);
  await world.app.tick();
  for (const key of TRIGGER_KEYS) {
    const declaration = trigger(key);
    const events = world.fake.sceneEvents.filter((e) => e.key === key);
    assert.ok(events.length >= 2, key);
    const declared = [...keysOf(declaration.fields), ...keysOf(declaration.variables)];
    for (const { data } of events) {
      assert.deepEqual(Object.keys(data).sort(), [...new Set(declared)].sort(), key);
      for (const variable of declaration.variables) {
        assert.equal(typeof data[variable.key], variable.type, `${key}.${variable.key}`);
      }
      // The filters compare with the event value of the same key.
      for (const filter of declaration.fields.filter((f) => f.options)) {
        assert.ok(
          filter.options.some((o) => o.value === data[filter.key]),
          `${key}.${filter.key} = ${data[filter.key]}`,
        );
      }
      assert.ok(world.gladys.devices.some((d) => d.external_id === data.device));
    }
  }
});
