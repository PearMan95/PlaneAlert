// shared.js v1.5.0 — gedeelde logica tussen background.js en popup scripts
// v1.5.0: registratie matcht ook zonder streepje (PHBXA = PH-BXA); catchAircraft(),
//         releaseAircraft() en buildCaughtLabel() staan nu hier, voor melding, Live en History
// v1.4.0: matchingAlerts() en describeAlerts() toegevoegd, om te tonen waarop een vliegtuig matcht;
//         typeLabels en flagLabels verplaatst uit alerts.js
// v1.3.1: een alertwaarde die geen tekst is laat de poll niet meer mislukken
// v1.3.0: alertsAfterCatch() toegevoegd, bepaalt welke alerts overblijven na een vangst
// v1.2.0: isLadd() toegevoegd (verplaatst uit background.js), gebruikt door background.js en live.js
// v1.1.0: airline-matching valideert nu dat ac.flight eruitziet als een echte vluchtcode
//         (3 letters + cijfer), zodat registraties in het flight-veld (GA/militair) geen
//         valse airline-matches meer geven.

// ─── DB FLAGS ──────────────────────────────────────────────────────────────

const DB_FLAGS = {
  military:    1,
  interesting: 2,
  pia:         4,
  ladd:        8
};

function isLadd(ac) {
  return ((ac.dbFlags || 0) & DB_FLAGS.ladd) !== 0;
}

// ─── MATCH LOGICA ──────────────────────────────────────────────────────────

// Streepjes tellen niet mee: PHBXA en PH-BXA zijn dezelfde registratie
function normalizeRegistration(reg) {
  return (reg || '').toUpperCase().replace(/[\s-]/g, '');
}

// Twee alerts met dezelfde sleutel zijn dezelfde alert
function alertKey(type, value) {
  return `${type}:${type === 'registration' ? normalizeRegistration(value) : value.toUpperCase()}`;
}

/**
 * Controleert of een vliegtuig overeenkomt met een alert.
 * @param {object} ac    - Vliegtuigobject van de airplanes.live API
 * @param {object} alert - Alertobject met .type en .value
 * @returns {boolean}
 */
function matchesAlert(ac, alert) {
  const type  = alert.type;
  const value = String(alert.value ?? '').toUpperCase().trim();
  if (!value) return false;

  switch (type) {
    case 'registration':
      return !!ac.r && normalizeRegistration(ac.r) === normalizeRegistration(value);
    case 'icao':
      return (ac.hex    || '').toUpperCase().trim() === value;
    case 'flight':
      return (ac.flight || '').toUpperCase().trim().startsWith(value);
    case 'type':
      return (ac.t      || '').toUpperCase().trim() === value;
    case 'airline': {
      const flight = (ac.flight || '').toUpperCase().trim();
      // Alleen matchen als het flight-veld op een echte vluchtcode lijkt
      // (3 letters gevolgd door een cijfer). Sluit registraties uit die
      // toevallig in het flight-veld staan (GA/militair, geen vluchtcode).
      if (!/^[A-Z]{3}\d/.test(flight)) return false;
      return flight.startsWith(value.substring(0, 3));
    }
    case 'dbflag': {
      const bit = DB_FLAGS[value.toLowerCase()];
      if (!bit) return false;
      return ((ac.dbFlags || 0) & bit) !== 0;
    }
    default:
      return false;
  }
}

/**
 * Geeft alle actieve alerts waarop een vliegtuig matcht.
 * @param {object}   ac     - Vliegtuigobject van de airplanes.live API
 * @param {object[]} alerts - Alle alerts
 * @returns {object[]}
 */
function matchingAlerts(ac, alerts) {
  return alerts.filter(alert => alert.active && matchesAlert(ac, alert));
}

// ─── LABELS ────────────────────────────────────────────────────────────────

const typeLabels = {
  registration: 'Registration',
  flight:       'Flight no.',
  type:         'Type',
  airline:      'Airline',
  icao:         'ICAO hex',
  dbflag:       'DB Flag'
};

const flagLabels = {
  military:    '🪖 Military',
  interesting: '⭐ Interesting',
  pia:         '🔒 PIA',
  ladd:        '📵 LADD'
};

/**
 * Beschrijft alerts als leesbare tekst, met de notitie erbij als die er is.
 * Bijvoorbeeld: "Type: B744 (jumbo) · Airline: KLM"
 * @param {object[]} alerts
 * @returns {string}
 */
function describeAlerts(alerts) {
  return alerts.map(({ type, value, note }) => {
    const text = type === 'dbflag' ? (flagLabels[value.toLowerCase()] || value) : value;
    return `${typeLabels[type] || type}: ${text}${note ? ` (${note})` : ''}`;
  }).join(' · ');
}

// ─── ALERTS OPRUIMEN NA EEN VANGST ─────────────────────────────────────────

// Alleen deze types horen bij precies één vliegtuig. Alle andere types
// (flight, type, airline, dbflag) kunnen meerdere vliegtuigen raken.
const SINGLE_AIRCRAFT_ALERT_TYPES = ['registration', 'icao'];

/**
 * Geeft de alerts terug die overblijven nadat een vliegtuig is gevangen.
 * @param {object[]} alerts - Alle alerts
 * @param {object}   ac     - Het gevangen vliegtuig, met .hex en (indien bekend) .r
 * @returns {object[]}
 */
function alertsAfterCatch(alerts, ac) {
  return alerts.filter(alert =>
    !(SINGLE_AIRCRAFT_ALERT_TYPES.includes(alert.type) && matchesAlert(ac, alert)));
}

// ─── VANGEN EN VRIJGEVEN ───────────────────────────────────────────────────

function buildCaughtLabel(ac) {
  const callsign = ac.flight?.trim() || '';
  const reg      = ac.r || '';
  if (callsign && reg && callsign !== reg) return `${callsign} (${reg})`;
  return callsign || reg || ac.hex;
}

/**
 * Zet een vliegtuig op de vangstlijst en ruimt zo nodig de bijbehorende alert op.
 * @param {object} ac - Vliegtuig met .hex en (indien bekend) .flight en .r
 * @returns {Promise<boolean>} true als er een alert is verwijderd
 */
async function catchAircraft(ac) {
  const { caughtAircraft = [], caughtAircraftLabels = {}, alerts = [], removeAlertOnCatch = false } =
    await chrome.storage.local.get(['caughtAircraft', 'caughtAircraftLabels', 'alerts', 'removeAlertOnCatch']);
  if (caughtAircraft.includes(ac.hex)) return false;

  caughtAircraft.push(ac.hex);
  caughtAircraftLabels[ac.hex] = buildCaughtLabel(ac);
  const update = { caughtAircraft, caughtAircraftLabels };

  const remaining    = removeAlertOnCatch ? alertsAfterCatch(alerts, ac) : alerts;
  const alertRemoved = remaining.length < alerts.length;
  if (alertRemoved) update.alerts = remaining;

  await chrome.storage.local.set(update);
  return alertRemoved;
}

async function releaseAircraft(hex) {
  const { caughtAircraft = [], caughtAircraftLabels = {} } =
    await chrome.storage.local.get(['caughtAircraft', 'caughtAircraftLabels']);
  delete caughtAircraftLabels[hex];
  await chrome.storage.local.set({
    caughtAircraft: caughtAircraft.filter(h => h !== hex),
    caughtAircraftLabels
  });
}
