// -----------------------------------------------------------------------------
// The Fuelprices.dk API (https://fuelprices.dk/api/docs, OpenAPI 1.0.0).
//
// Free under a fair-use policy, with a personal key sent in the `X-API-KEY`
// header (issued by e-mail after registering on https://fuelprices.dk/registrer).
// Two endpoints are used:
//   - GET /v1/stations/all?bbox=minLng,minLat,maxLng,maxLat&station_category=
//     fuel|charging : the stations of an area with their prices (discovery,
//     once a day);
//   - GET /v1/stations/bulk?station_ids=1,2&page_size=1000 : the prices of the
//     stations added in Gladys, in one request (every refresh). Inactive
//     stations come back with `inactive: true` and no price; unknown ids are
//     omitted.
// A wrong key is a 401 (`{"detail":"Unauthorized - User not found"}`), a
// missing one a 401 too (`{"detail":"Not authenticated"}`); abuse may be
// refused with 429. The key is never logged nor put in an error message.
// -----------------------------------------------------------------------------

export const API_URL = 'https://fuelprices.dk/api';
export const TIMEOUT_MS = 20 * 1000;
/** The bulk endpoint takes 1000 ids per request and per page. */
export const BULK_MAX = 1000;

/** A failed request: `kind` is 'auth', 'rate', 'server', 'answer' or 'network'. */
export class ApiError extends Error {
  constructor(kind, message, status = null) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
  }
}

export class FuelpricesClient {
  /**
   * @param {object} options
   * @param {string} options.apiKey
   * @param {typeof fetch} [options.fetch]
   * @param {string} [options.userAgent]
   */
  constructor({ apiKey, fetch: fetchImpl = globalThis.fetch, userAgent = 'gladys-fuelprices-dk' }) {
    this.apiKey = apiKey;
    this.fetch = fetchImpl;
    this.userAgent = userAgent;
  }

  async get(path, params) {
    const url = new URL(`${API_URL}${path}`);
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
    }
    let response;
    try {
      response = await this.fetch(url, {
        headers: {
          'X-API-KEY': this.apiKey,
          Accept: 'application/json',
          'User-Agent': this.userAgent,
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      const code = err?.cause?.code ?? err?.name ?? 'error';
      throw new ApiError('network', `Fuelprices.dk unreachable (${code})`);
    }
    if (response.status === 401 || response.status === 403) {
      throw new ApiError(
        'auth',
        `Fuelprices.dk refused the API key (HTTP ${response.status})`,
        response.status,
      );
    }
    if (response.status === 429) {
      throw new ApiError('rate', 'Fuelprices.dk limits the requests (HTTP 429)', 429);
    }
    if (!response.ok) {
      throw new ApiError(
        response.status >= 500 ? 'server' : 'answer',
        `Fuelprices.dk answered HTTP ${response.status}`,
        response.status,
      );
    }
    try {
      return await response.json();
    } catch {
      throw new ApiError('answer', 'Fuelprices.dk answered something else than JSON');
    }
  }

  /**
   * The stations of an area with their current prices.
   * @param {[number, number, number, number]} bbox minLng, minLat, maxLng, maxLat
   * @param {'fuel' | 'charging'} category
   * @returns {Promise<object[]>}
   */
  async stationsIn(bbox, category) {
    const data = await this.get('/v1/stations/all', {
      bbox: bbox.map((n) => n.toFixed(5)).join(','),
      station_category: category,
    });
    if (!Array.isArray(data)) {
      throw new ApiError('answer', 'Fuelprices.dk answered an unexpected station list');
    }
    return data.filter(isRecord);
  }

  /**
   * The current prices of stations, by id: every page of every group of 1000.
   * @param {number[]} ids
   * @returns {Promise<object[]>}
   */
  async pricesOf(ids) {
    const unique = [...new Set(ids)];
    const items = [];
    for (let start = 0; start < unique.length; start += BULK_MAX) {
      const group = unique.slice(start, start + BULK_MAX).join(',');
      for (let page = 1, pages = 1; page <= pages; page += 1) {
        const data = await this.get('/v1/stations/bulk', {
          station_ids: group,
          page,
          page_size: BULK_MAX,
        });
        if (!data || !Array.isArray(data.items)) {
          throw new ApiError('answer', 'Fuelprices.dk answered an unexpected price list');
        }
        items.push(...data.items.filter(isRecord));
        pages = Number.isInteger(data.total_pages) ? Math.min(data.total_pages, 50) : 1;
      }
    }
    return items;
  }
}

/** A station record with an integer id. */
function isRecord(item) {
  return Boolean(item && item.station && Number.isInteger(item.station.id));
}
