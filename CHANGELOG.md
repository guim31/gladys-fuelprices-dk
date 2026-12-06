# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.0.0] - 2026-12-06

### Added

- Fuel and charging prices of the Danish stations, from the Fuelprices.dk API
  (free personal key): the stations around the house located in Gladys are
  listed in Discovery, each station added becomes a device with one price per
  fuel followed (unleaded 92, 95 and 98-100, diesel, premium diesel, HVO, AC
  and DC charging) and its last update.
- A "Cheapest fuel – followed stations" device: the lowest price of each fuel
  among the stations added, and the station.
- Company filter, search radius and refresh interval (30 minutes at least,
  fair use), names in English, French, German or Spanish.
- Scene triggers "Fuel price drop" (filtered by the size of the drop) and
  "Fuel price below a value"; a "Fuel prices" dashboard widget; a "Test the API
  key" action.

[Unreleased]: https://github.com/guim31/gladys-fuelprices-dk/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/guim31/gladys-fuelprices-dk/releases/tag/v1.0.0
