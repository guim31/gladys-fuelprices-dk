// -----------------------------------------------------------------------------
// Distances around the house of Gladys.
// -----------------------------------------------------------------------------

const EARTH_RADIUS_KM = 6371;
const rad = (deg) => (deg * Math.PI) / 180;

/** Great-circle distance in km. */
export function distanceKm(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * The box around a point: [minLng, minLat, maxLng, maxLat], the order of the
 * `bbox` parameter of the API.
 */
export function boxAround({ lat, lon }, radiusKm) {
  const dLat = radiusKm / 111.32;
  const dLon = radiusKm / (111.32 * Math.max(0.01, Math.cos(rad(lat))));
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat];
}
