// -----------------------------------------------------------------------------
// Every text the integration shows, in the four languages of the Gladys
// interface (en, fr, de, es). German says "du", Spanish says "usted", like the
// rest of guim31's integrations. Brands and station names stay as they are.
//
//   - NAMES    : device and feature names, written once in the language of
//                the configuration (Gladys freezes them when a device is added);
//   - TEXT     : the fixed texts (widget, configuration screen, actions);
//   - MESSAGES : the texts built from a value, numbers in the local format.
//
// test/i18n.test.js checks that every entry carries exactly the four
// languages, with no empty text and no polite German.
// -----------------------------------------------------------------------------

import { LANGUAGES } from './config.js';
import { FUELS, unitOf } from './fuels.js';

export { LANGUAGES };

/** Device and feature names, by language then key. */
export const NAMES = {
  en: {
    cheapest: 'Cheapest fuel – followed stations',
    price: (fuel, unit) => `${fuel} (${unit})`,
    station: (fuel) => `${fuel}, station`,
    updated: 'Last price update',
  },
  fr: {
    cheapest: 'Carburant le moins cher – stations suivies',
    price: (fuel, unit) => `${fuel} (${unit})`,
    station: (fuel) => `${fuel}, station`,
    updated: 'Dernière mise à jour des prix',
  },
  de: {
    cheapest: 'Günstigster Kraftstoff – verfolgte Tankstellen',
    price: (fuel, unit) => `${fuel} (${unit})`,
    station: (fuel) => `${fuel}, Tankstelle`,
    updated: 'Letzte Preisänderung',
  },
  es: {
    cheapest: 'Carburante más barato – gasolineras seguidas',
    price: (fuel, unit) => `${fuel} (${unit})`,
    station: (fuel) => `${fuel}, gasolinera`,
    updated: 'Última actualización de precios',
  },
};

/** Fixed texts. */
export const TEXT = {
  waiting: {
    en: 'Waiting for the first prices…',
    fr: 'En attente des premiers prix…',
    de: 'Warte auf die ersten Preise …',
    es: 'Esperando los primeros precios…',
  },
  noKey: {
    en: 'Enter your Fuelprices.dk API key in the configuration.',
    fr: 'Saisissez votre clé d’API Fuelprices.dk dans la configuration.',
    de: 'Gib deinen Fuelprices.dk-API-Schlüssel in der Konfiguration ein.',
    es: 'Introduzca su clave de API de Fuelprices.dk en la configuración.',
  },
  badKey: {
    en: 'Fuelprices.dk refuses the API key: check it in the configuration.',
    fr: 'Fuelprices.dk refuse la clé d’API : vérifiez-la dans la configuration.',
    de: 'Fuelprices.dk lehnt den API-Schlüssel ab: prüfe ihn in der Konfiguration.',
    es: 'Fuelprices.dk rechaza la clave de API: verifíquela en la configuración.',
  },
  rateLimited: {
    en: 'Fuelprices.dk limits the requests (fair use): new try in an hour.',
    fr: 'Fuelprices.dk limite les requêtes (usage raisonnable) : nouvel essai dans une heure.',
    de: 'Fuelprices.dk begrenzt die Anfragen (Fair Use): neuer Versuch in einer Stunde.',
    es: 'Fuelprices.dk limita las peticiones (uso razonable): nuevo intento en una hora.',
  },
  unreachable: {
    en: 'Fuelprices.dk cannot be reached right now.',
    fr: 'Fuelprices.dk est injoignable pour le moment.',
    de: 'Fuelprices.dk ist gerade nicht erreichbar.',
    es: 'No se puede contactar con Fuelprices.dk en este momento.',
  },
  noHouse: {
    en: 'Locate your house in Gladys to list the stations around it.',
    fr: 'Placez votre maison dans Gladys pour lister les stations autour.',
    de: 'Lege den Standort deines Hauses in Gladys fest, um die Tankstellen in der Nähe aufzulisten.',
    es: 'Ubique su casa en Gladys para listar las gasolineras cercanas.',
  },
  noStation: {
    en: 'No station followed yet: add one from the Discovery tab.',
    fr: 'Aucune station suivie : ajoutez-en une depuis l’onglet Découverte.',
    de: 'Noch keine verfolgte Tankstelle: füge eine im Tab Erkennung hinzu.',
    es: 'Ninguna gasolinera seguida: añada una desde la pestaña Descubrimiento.',
  },
  noPrice: {
    en: 'No price for the fuels followed.',
    fr: 'Aucun prix pour les carburants suivis.',
    de: 'Kein Preis für die verfolgten Kraftstoffe.',
    es: 'Ningún precio para los carburantes seguidos.',
  },
  inactive: {
    en: 'Fuelprices.dk no longer gives prices for this station (closed?).',
    fr: 'Fuelprices.dk ne donne plus de prix pour cette station (fermée ?).',
    de: 'Fuelprices.dk liefert keine Preise mehr für diese Tankstelle (geschlossen?).',
    es: 'Fuelprices.dk ya no da precios para esta gasolinera (¿cerrada?).',
  },
  initFailed: {
    en: 'The integration could not start: see its logs.',
    fr: 'L’intégration n’a pas pu démarrer : voir ses journaux.',
    de: 'Die Integration konnte nicht starten: siehe ihre Protokolle.',
    es: 'La integración no pudo iniciarse: consulte sus registros.',
  },
};

/** Pick a language in a multi-language object, English as a fallback. */
export const pick = (texts, language) => texts[language] ?? texts.en;

export const fuelName = (fuel, language) => pick(FUELS[fuel].name, language);

/** "14.29 kr/l" / "14,29 kr/l": two decimals, as the companies publish them. */
export const formatPrice = (value, fuel, language) =>
  `${new Intl.NumberFormat(language, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)} ${unitOf(fuel)}`;

/**
 * The date of a price update in the time zone of Gladys (TZ), or null.
 * The API writes `last_update` without an offset ("2026-12-05T14:20:00"):
 * read as UTC, the timestamps of the API being UTC (see CLAUDE.md).
 * @param {string} value
 * @returns {Date | null}
 */
export function parseUpdate(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    return null;
  }
  const text = value.trim().replace(' ', 'T');
  const iso = /[zZ]|[+-]\d{2}:?\d{2}$/.test(text) ? text : `${text}Z`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "5 déc. 2026, 15:20": short date and time in the time zone of Gladys. */
export const formatDate = (date, language) =>
  new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' }).format(date);

/** The name of a station: "Circle K Aarhus C" (the company is not repeated). */
export function stationLabel(record) {
  const company = String(record.company?.company ?? '').trim();
  const name = String(record.station?.name ?? '').trim() || `#${record.station?.id}`;
  return company && !name.toLowerCase().startsWith(company.toLowerCase())
    ? `${company} ${name}`
    : name;
}

/** "Circle K Aarhus C – Randersvej 1, 8200 Aarhus N", at most 80 characters. */
export function stationDeviceName(record) {
  const address = String(record.station?.address ?? '').trim();
  const text = [stationLabel(record), address].filter(Boolean).join(' – ');
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}

const each = (build) =>
  Object.fromEntries(LANGUAGES.map((language) => [language, build(language)]));

/** Texts built from values, in the four languages. */
export const MESSAGES = {
  /** Widget caption of the cheapest device: "3 stations followed · 5 Dec 2026, 15:20". */
  followed: (count, date) =>
    each((l) => {
      const what = pick(
        {
          en: `${count} station(s) followed`,
          fr: `${count} station(s) suivie(s)`,
          de: `${count} verfolgte Tankstelle(n)`,
          es: `${count} gasolinera(s) seguida(s)`,
        },
        l,
      );
      return date ? `${what} · ${formatDate(date, l)}` : what;
    }),

  /** The answer of the "Test the API key" action. */
  testOk: ({ around, radiusKm, followed, cheapest }) =>
    each((l) => {
      const parts = [
        pick(
          {
            en: 'Key accepted',
            fr: 'Clé acceptée',
            de: 'Schlüssel akzeptiert',
            es: 'Clave aceptada',
          },
          l,
        ),
      ];
      if (around !== null) {
        parts.push(
          pick(
            {
              en: `${around} station(s) within ${radiusKm} km of the house`,
              fr: `${around} station(s) à ${radiusKm} km de la maison`,
              de: `${around} Tankstelle(n) im Umkreis von ${radiusKm} km ums Haus`,
              es: `${around} gasolinera(s) a ${radiusKm} km de la casa`,
            },
            l,
          ),
        );
      }
      parts.push(
        pick(
          {
            en: `${followed} followed`,
            fr: `${followed} suivie(s)`,
            de: `${followed} verfolgt`,
            es: `${followed} seguida(s)`,
          },
          l,
        ),
      );
      const best = cheapest
        ? ` ${fuelName(cheapest.fuel, l)} ${pick(
            { en: 'cheapest:', fr: 'le moins cher :', de: 'am günstigsten:', es: 'más barato:' },
            l,
          )} ${formatPrice(cheapest.price, cheapest.fuel, l)} (${stationLabel(cheapest.record)}).`
        : '';
      return `${parts.join(', ')}.${best}`.slice(0, 200);
    }),
};
