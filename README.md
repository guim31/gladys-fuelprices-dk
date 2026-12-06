# Fuelprices.dk for Gladys Assistant

An external integration for [Gladys Assistant](https://gladysassistant.com): fuel and charging
prices at the stations of **Denmark**, from the [Fuelprices.dk](https://fuelprices.dk) API. User
documentation: [English](docs/en.md), [français](docs/fr.md), [Deutsch](docs/de.md),
[español](docs/es.md).

Developed without an API key: feedback welcome. The code follows the public OpenAPI document of
the API and is tested against a faithful fake of it.

## Features

- The stations within a radius of the house located in Gladys listed in Discovery (company filter):
  each station added becomes a device with the price of each fuel followed and the last price
  update.
- Fuels: unleaded 92, 95 and 98-100, diesel, premium diesel, HVO diesel, AC and DC charging. The
  product names of each company ("Blyfri 95", "95 E10", "GoEasy Diesel Extra", "BIO100 DIESEL"...)
  are grouped like on the fuelprices.dk map; a fuel is worth the lowest price of its group at the
  station.
- A **Cheapest fuel – followed stations** device: per fuel, the lowest price among the stations
  added, and the station.
- Scene triggers **Fuel price drop** (device, fuel and drop-size filters; station, prices and drop
  in øre as variables) and **Fuel price below a value** (round values from 1.00 to 20.00 kr), a
  **Fuel prices** dashboard widget and a **Test the API key** action.
- Texts in English, French, German and Spanish.

## Requirements

- Gladys Assistant 5.3.0 or later, with Internet access.
- A free Fuelprices.dk API key: register on https://fuelprices.dk/registrer, the key comes by
  e-mail.
- The house located in Gladys (the integration declares `location: true`).

## Installation

In Gladys, **Integrations → Install from GitHub**, address
`https://github.com/guim31/gladys-fuelprices-dk`.

## Limits

- The API is free under a fair-use policy: prices are read every 60 minutes by default (30 at
  least), in one request for all the stations followed; the stations around the house once a day.
  A 429 waits an hour, a refused key 6 hours.
- The prices are the ones the companies publish; the sign at the station shows the price that
  applies.
- Gladys has no Danish krone unit: the unit (kr/l, kr/kWh) is in the feature name.
- A product name no group recognises is not shown: open an issue with its name.

## Development

```bash
npm ci
npm run format:check && npm run lint && npm test
npx -y github:GladysAssistant/integration-store --skip-image-check .
```

The tests run against the SDK's fake Gladys and a fake Fuelprices.dk (`test/helpers/world.js`);
they never touch the network.

## Credits

- Prices: [Fuelprices.dk](https://fuelprices.dk).
- The Home Assistant integration
  [fuelprices_dk](https://www.home-assistant.io/integrations/fuelprices_dk/) (Apache-2.0) and the
  [pybraendstofpriser](https://github.com/MTrab/pybraendstofpriser) library (GPL-3.0, read, not
  copied), by MTrab, for the use of the API; the test station records follow the Home Assistant
  test fixture.
- Started from the official
  [integration template](https://github.com/GladysAssistant/integration-template-js).

Not affiliated with Fuelprices.dk nor with the Danish fuel companies.

## License

[Apache-2.0](LICENSE).
