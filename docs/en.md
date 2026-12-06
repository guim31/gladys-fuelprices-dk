# Fuelprices.dk

Fuel and charging prices at the stations of **Denmark**, from the
[Fuelprices.dk](https://fuelprices.dk) API, which gathers the prices of the
Danish fuel companies (Circle K, F24, Go'on, Ingo, OIL!, OK, Q8, Shell,
Uno-X...). Not affiliated with Fuelprices.dk nor with the companies.

Developed without an API key: feedback welcome. The integration was written
from the public API documentation and tested against a faithful fake of the
API: tell us on the forum if a product of your station is missing.

## What you get

- The stations around your house listed in the **Discovery** tab: add the
  ones you use, each becomes a device with its prices.
- A **Cheapest fuel – followed stations** device: for each fuel followed, the
  lowest price among the stations added in Gladys, and the station.
- Two scene triggers, **Fuel price drop** and **Fuel price below a value**,
  and a **Fuel prices** dashboard widget.

## Requirements

- Gladys Assistant 5.3.0 or later.
- Internet access from Gladys.
- A free Fuelprices.dk account: register on
  [https://fuelprices.dk/registrer](https://fuelprices.dk/registrer), the API
  key is sent by e-mail.
- Your house located in Gladys (**Settings → Houses**). On install, Gladys asks
  your permission to share the house location with the integration: it is used
  only to search the stations around it.

## Installation

In Gladys, **Integrations → Install from GitHub**, address
`https://github.com/guim31/gladys-fuelprices-dk`.

## Configuration

- **API key**: the key received by e-mail (stored as a secret).
- **Fuels to follow**: unleaded 92, unleaded 95, unleaded 98-100, diesel,
  premium diesel, HVO diesel, AC charging and DC fast charging. Each company
  names its products its own way ("Blyfri 95", "95 E10", "GoEasy Diesel
  Extra", "BIO100 DIESEL"...): they are grouped like on the fuelprices.dk map,
  and a fuel is worth the lowest price of the station's products of that
  group. The charging fuels list the charging stations too (kr/kWh).
- **Companies**: the fuel stations listed in Discovery; none selected means
  all of them. The charging operators are not filtered.
- **Search radius**: 1 to 30 km around the first located house of Gladys
  (5 km by default).
- **Refresh interval**: 30 to 1440 minutes (60 by default).
- **Language of the names**: device and feature names (fixed when a device is
  added), and the texts of the triggers and of the action.

## Devices

### Station

One device per station added from Discovery (the 50 nearest are listed), named
after the company, the station and its address:

- one price per fuel followed that the station sells, in kr per litre (kr per
  kWh for charging);
- **Last price update**, in the time zone of Gladys.

### Cheapest fuel

For each fuel followed: the lowest price among the stations added in Gladys,
and the name of that station. It needs at least one station added.

## Scenes

### Fuel price drop

Fires when a price falls on a station added in Gladys, or on the cheapest
device. Filters: the device, the fuels, and the **size of the drop** (1 to
9 øre, 10 to 24, 25 to 49, 50 to 99, 1 krone or more: tick every size you
want, for instance the last three for drops of 25 øre or more). The actions
can use the station, the fuel, the new and previous prices and the drop in
øre. The first price seen is only remembered, and another station becoming
the cheapest because you added it is not a drop.

### Fuel price below a value

Fires once when a price goes from the chosen value or more to less (values
from 1.00 to 20.00 kr, every 0.50 kr), on a station or on the cheapest device.
For any other threshold, a plain Gladys scene on the price feature works too.

## Dashboard

### Fuel prices widget

The prices of one station, or by default the cheapest of the followed
stations, one tile per fuel (six at most), with the station of each cheapest
price (a setting hides them) and the last update.

## Actions

**Test the API key** reads Fuelprices.dk at once and tells how many stations
are around the house, how many are followed and the cheapest price. It turns
red with the reason when the key is refused, the API limits the requests or
cannot be reached.

## Data and limits

- Source: the [Fuelprices.dk API](https://fuelprices.dk/api/docs), free under
  a fair-use policy: access can be limited or disabled in case of abnormal
  use. The prices are the ones the companies publish, gathered several times a
  day; the sign at the station shows the price that applies.
- Requests: one per refresh for all the stations followed, and one a day (two
  with charging) for the stations around the house, plus one when you change
  the configuration or open Discovery.
- After a failure: a new try after 30 minutes, after an hour when the API
  answers 429, after 6 hours when the key is refused (at once when you save the
  configuration).
- After changing the fuels followed, use **Update** on the stations in
  Discovery: a device only gets the prices of the features it has. A station
  that stops being priced keeps its last value (the widget says it).
- Gladys has no Danish krone unit: the prices carry the unit in their name.
- Nothing is sent to Fuelprices.dk but the key, the area searched and the ids
  of the stations followed. The last prices seen are kept in the container's
  data volume, for the triggers.

## Troubleshooting

- **"Fuelprices.dk refuses the API key"**: check the key in the
  configuration; it can be renewed on fuelprices.dk (log in).
- **No station in Discovery**: locate your house in Gladys, widen the radius
  or select no company.
- **A station shows no price for a fuel**: its products of that group have no
  price on fuelprices.dk right now, or a product name is not recognised: tell
  us its name.
- More details in the logs with `LOG_LEVEL=debug`.

## Credits

- Prices: [Fuelprices.dk](https://fuelprices.dk).
- The Home Assistant integration
  [fuelprices_dk](https://www.home-assistant.io/integrations/fuelprices_dk/)
  and the [pybraendstofpriser](https://github.com/MTrab/pybraendstofpriser)
  library, by MTrab, showed the way to the API.

Not affiliated with Fuelprices.dk.
