// -----------------------------------------------------------------------------
// The API client and the fuel families, against the fake Fuelprices.dk.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, FuelpricesClient } from '../src/api.js';
import { companyMatches } from '../src/config.js';
import { familyOf, familyPrices, parsePrice } from '../src/fuels.js';
import { API_KEY, createFakeApi } from './helpers/world.js';

test('the product names of the companies fall in the families of the fuelprices.dk map', () => {
  const cases = {
    'Blyfri 95': 'octane_95',
    '95 E10': 'octane_95',
    'GoEasy 95 E10': 'octane_95',
    'Shell FuelSave Blyfri 95': 'octane_95',
    'miles+ 95': 'octane_95',
    'Oktan 95': 'octane_95',
    'Blyfri 92': 'octane_92',
    'Blyfri 98': 'octane_100',
    'Oktan 100': 'octane_100',
    'Shell V-Power': 'octane_100',
    Diesel: 'diesel',
    'Shell FuelSave Diesel': 'diesel',
    'Diesel +': 'diesel_plus',
    'miles+ Diesel': 'diesel_plus',
    'GoEasy Diesel Extra': 'diesel_plus',
    'Shell V-Power Diesel': 'diesel_plus',
    'BIO100 DIESEL': 'hvo',
    HVO100: 'hvo',
    'Bio Diesel (HVO)': 'hvo',
    'V-Power 95': 'octane_95',
    'Blyfri 95 E10 (100% bio)': 'octane_95',
    '95E10': 'octane_95',
    Blyfri95: 'octane_95',
    Blyfri98: 'octane_100',
    Blyfri100: 'octane_100',
    Super98: 'octane_100',
    AdBlue: null,
    '': null,
  };
  for (const [product, family] of Object.entries(cases)) {
    assert.equal(familyOf(product), family, product);
  }
  const charging = {
    'AC • 22 kW': 'charging_ac',
    'DC • 150 kW': 'charging_dc',
    Lynlader: 'charging_dc',
    HPC: 'charging_dc',
    '11 kW': 'charging_ac',
    '50 kW': 'charging_dc',
    Standard: null,
  };
  for (const [product, family] of Object.entries(charging)) {
    assert.equal(familyOf(product, { charging: true }), family, product);
  }
  // A kWh price is charging, whatever the station category.
  assert.equal(familyOf('DC 75 kW', { unit: 'kr/kWh' }), 'charging_dc');
});

test('prices: strings with a dot or a comma, the lowest of a family, nothing else', () => {
  assert.equal(parsePrice('14.29'), 14.29);
  assert.equal(parsePrice('13,05'), 13.05);
  assert.equal(parsePrice('14.29 kr'), 14.29);
  assert.equal(parsePrice(12.99), 12.99);
  for (const wrong of ['', 'n/a', null, undefined, 0, '-', Number.NaN]) {
    assert.equal(parsePrice(wrong), null, String(wrong));
  }
  assert.deepEqual(
    familyPrices(
      {
        prices: { 'Blyfri 95': '14.29', 'miles+ 95': '14.69', 'Blyfri 98': '', AdBlue: '6.95' },
        price_units: {},
      },
      false,
    ),
    { octane_95: 14.29 },
  );
});

test('companies: none selected is all of them; names match without punctuation', () => {
  assert.equal(companyMatches('Circle K', []), true);
  assert.equal(companyMatches('Circle K', ['circlek']), true);
  assert.equal(companyMatches('OIL! tank & go', ['oil']), true);
  assert.equal(companyMatches("Go'on", ['goon']), true);
  assert.equal(companyMatches('Uno-X', ['unox']), true);
  assert.equal(companyMatches('OK', ['ok']), true);
  assert.equal(companyMatches('OKQ8', ['ok']), false);
  assert.equal(companyMatches('Shell', ['circlek', 'q8']), false);
});

test('the client sends the key in X-API-KEY and reads the area and the bulk prices', async () => {
  const api = createFakeApi();
  const client = new FuelpricesClient({ apiKey: API_KEY, fetch: api.fetch });
  const area = await client.stationsIn([10.1, 56.1, 10.3, 56.2], 'fuel');
  assert.ok(area.length >= 8);
  assert.equal(api.calls[0].key, API_KEY);
  assert.equal(api.calls[0].url.searchParams.get('bbox'), '10.10000,56.10000,10.30000,56.20000');
  assert.equal(api.calls[0].url.searchParams.get('station_category'), 'fuel');
  const charging = await client.stationsIn([10.1, 56.1, 10.3, 56.2], 'charging');
  assert.deepEqual(
    charging.map((r) => r.station.id),
    [9001, 9002],
  );

  api.inactive.add(4321);
  const items = await client.pricesOf([1234, 4321, 1234, 777777]);
  assert.deepEqual(
    items.map((r) => [r.station.id, r.inactive]),
    [
      [1234, false],
      [4321, true],
    ],
  );
  assert.equal(api.calls.at(-1).url.searchParams.get('station_ids'), '1234,4321,777777');
});

test('more than 1000 stations: groups of 1000, every page read', async () => {
  const api = createFakeApi();
  const client = new FuelpricesClient({ apiKey: API_KEY, fetch: api.fetch });
  const ids = Array.from({ length: 1500 }, (_, i) => i + 1);
  ids.push(1234);
  await client.pricesOf(ids);
  const groups = api.calls.map((c) => c.url.searchParams.get('station_ids').split(',').length);
  // 1234 twice: asked once.
  assert.deepEqual(groups, [1000, 500]);
  assert.ok(api.calls.every((c) => c.url.searchParams.get('page_size') === '1000'));
});

test('a wrong key, a missing key, a 429, a 500 and a network failure: typed errors, no key in them', async () => {
  const api = createFakeApi();
  const attempt = (apiKey) =>
    new FuelpricesClient({ apiKey, fetch: api.fetch }).pricesOf([1234]).then(
      () => assert.fail('no error'),
      (err) => err,
    );
  const wrong = await attempt('wrong-key-1234');
  assert.ok(wrong instanceof ApiError);
  assert.equal(wrong.kind, 'auth');
  assert.equal(wrong.status, 401);
  assert.ok(!wrong.message.includes('wrong-key-1234'));
  assert.equal((await attempt('')).kind, 'auth');

  api.status = 429;
  assert.equal((await attempt(API_KEY)).kind, 'rate');
  api.status = 503;
  const server = await attempt(API_KEY);
  assert.equal(server.kind, 'server');
  assert.match(server.message, /HTTP 503/);
  api.status = null;
  api.down = true;
  const network = await attempt(API_KEY);
  assert.equal(network.kind, 'network');
  assert.match(network.message, /ECONNREFUSED/);
});

test('an answer of the wrong shape is an error, not a crash', async () => {
  const fetchImpl = async () => new Response('<html>', { status: 200 });
  const client = new FuelpricesClient({ apiKey: API_KEY, fetch: fetchImpl });
  await assert.rejects(client.stationsIn([0, 0, 1, 1], 'fuel'), { kind: 'answer' });
  const object = async () => Response.json({ items: 'no' });
  await assert.rejects(new FuelpricesClient({ apiKey: API_KEY, fetch: object }).pricesOf([1]), {
    kind: 'answer',
  });
});
