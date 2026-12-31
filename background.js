// background.js v1.8.0 — runs in the background and polls the API
// v1.8.0: klikken op de melding zelf opent de kaart; de geschiedenis bewaart de registratie en
//         waarop het vliegtuig matchte; vangen loopt via catchAircraft() in shared.js
// v1.7.0: de melding toont op welke alerts het vliegtuig matcht (uit te zetten via notifShow.match)
// v1.6.1: het nummertje bij het icoon klopt direct na vangen, vrijgeven, een alertwijziging of
//         LADD verbergen, in plaats van pas na de volgende poll (updateBadge)
// v1.6.0: een vliegtuig wordt pas vergeten als het 5 minuten niet is gezien, zodat één gemiste
//         poll geen nieuwe melding geeft; inRange bewaart daarvoor het tijdstip i.p.v. true
// v1.5.1: gelijktijdige polls delen nu één verzoek (geen dubbele meldingen of tellingen meer),
//         een poll die nog loopt bij pauzeren of een locatiewissel wordt niet meer verwerkt,
//         verzoek heeft een time-out, radius begrensd op het API-maximum, één geluid per poll
// v1.5.0: vangen via de notificatie verwijdert de exacte registration/icao-alert als
//         'removeAlertOnCatch' aan staat; registratie zit nu in het notificatie-id
// v1.4.2: testmelding speelt nu ook geluid af (playTestSound), via dezelfde functie als echte meldingen
// v1.4.1: isLadd() verplaatst naar shared.js en gebruikt nu DB_FLAGS.ladd i.p.v. het losse getal 8
// v1.4.0: historyLimit instelbaar (default 100, uit storage i.p.v. hardcoded);
//         recordStats() airline-telling nu consistent met matchesAlert() in shared.js
//         (3 letters + cijfer vereist, sluit registraties in flight-veld uit)
// background.js v1.3.0 — runs in the background and polls the API
// Depends on shared.js (loaded via manifest.json background.scripts)
// v1.2.0: ground traffic is now always filtered out of notifications (hideGround setting removed)
// v1.3.0: pollAircraft() is now the single source of truth for API polling. It no longer
//         requires active alerts to run (needed so the Live tab can request polls via
//         pollNow without its own fetch), and always returns a status object so callers
//         (e.g. live.js) know what happened.

// ─── OFFSCREEN DOCUMENT ────────────────────────────────────────────────────
importScripts('shared.js');

// Gedeeld tussen gelijktijdige aanroepen: Chrome staat maar één offscreen document toe
let offscreenReady = null;

function ensureOffscreenDocument() {
  offscreenReady ??= createOffscreenDocument().finally(() => { offscreenReady = null; });
  return offscreenReady;
}

async function createOffscreenDocument() {
  const existing = await chrome.offscreen.hasDocument().catch(() => false);
  if (!existing) {
    await chrome.offscreen.createDocument({
      url:    'offscreen.html',
      reasons: ['AUDIO_PLAYBACK'],
      justification: 'Play alert sound when aircraft is detected'
    });
  }
}

async function playAlertSound(sound, volume) {
  if (!sound || sound === 'off') return;
  try {
    await ensureOffscreenDocument();
    await chrome.runtime.sendMessage({ type: 'playSound', sound, volume }).catch(() => {});
  } catch (err) {
    console.warn('[FlightAlert] Could not play sound:', err);
  }
}

// Speelt het ingestelde geluid af; gebruikt door echte meldingen en de testmelding
async function playConfiguredAlertSound() {
  const { alertSound = 'ping', alertVolume = 0.5 } =
    await chrome.storage.local.get(['alertSound', 'alertVolume']);
  await playAlertSound(alertSound, alertVolume);
}

const API_BASE = 'https://api.airplanes.live/v2/point';
const POLL_INTERVAL_MINUTES = 1;
const FORGET_AFTER_MS = 5 * 60 * 1000; // zo lang mag een vliegtuig wegvallen zonder nieuwe melding
const FETCH_TIMEOUT_MS = 20000;
const MAX_RADIUS_NM = 250; // maximum van het /point endpoint van airplanes.live

chrome.runtime.setUninstallURL('https://pearman95.github.io/plane-alert/uninstall.html');

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get('enabled', ({ enabled }) => {
    if (enabled !== false) {
      chrome.alarms.create('poll', { periodInMinutes: POLL_INTERVAL_MINUTES });
    }
  });
  console.log('[FlightAlert] Installed, polling started');
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'poll') pollAircraft();
});

chrome.runtime.onStartup.addListener(async () => {
  const { enabled = true } = await chrome.storage.local.get('enabled');
  if (enabled) {
    chrome.alarms.create('poll', { periodInMinutes: POLL_INTERVAL_MINUTES });
    pollAircraft();
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'pollNow') {
    pollAircraft()
      .then((result) => sendResponse(result))
      .catch((err) => sendResponse({ ok: false, status: 'error', message: err.message }));
    return true; // houdt het message-kanaal open voor het async antwoord
  }
  if (msg.type === 'playTestSound') {
    playConfiguredAlertSound();
  }
  if (msg.type === 'setEnabled') {
    if (msg.enabled) {
      chrome.alarms.create('poll', { periodInMinutes: POLL_INTERVAL_MINUTES });
      pollAircraft();
    } else {
      chrome.alarms.clear('poll');
      chrome.action.setBadgeText({ text: '' });
      chrome.storage.local.set({ inRange: {} });
    }
  }
});

// ─── NUMMERTJE BIJ HET ICOON ───────────────────────────────────────────────

// Geeft de alerts waarvoor dit vliegtuig meetelt als match (leeg als het geen match is)
function findMatchingAlerts(ac, { alerts = [], caughtAircraft = [], hideLadd = false }) {
  if (!ac.hex || caughtAircraft.includes(ac.hex)) return [];
  if (isOnGround(ac)) return []; // grondverkeer geeft nooit een melding
  if (hideLadd && isLadd(ac)) return [];
  return matchingAlerts(ac, alerts);
}

// Telt de matches in de laatst opgehaalde vliegtuigen, zonder nieuw API-verzoek
async function updateBadge() {
  const { enabled = true, cachedAircraft = [], ...settings } =
    await chrome.storage.local.get(['enabled', 'cachedAircraft', 'alerts', 'caughtAircraft', 'hideLadd']);
  const count = enabled ? cachedAircraft.filter(ac => findMatchingAlerts(ac, settings).length > 0).length : 0;
  chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
  chrome.action.setBadgeBackgroundColor({ color: '#0052cc' });
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.caughtAircraft || changes.alerts || changes.hideLadd) updateBadge();
});

// ─── STATISTIEKEN BIJHOUDEN ────────────────────────────────────────────────

async function recordStats(ac) {
  const keys = ['statsTotalCount', 'statsFirstDetection', 'statsTypeCounts', 'statsAirlineCounts'];
  const data = await chrome.storage.local.get(keys);

  const totalCount    = (data.statsTotalCount    || 0) + 1;
  const firstDetect   = data.statsFirstDetection || new Date().toISOString();
  const typeCounts    = data.statsTypeCounts     || {};
  const airlineCounts = data.statsAirlineCounts  || {};

  // Type tellen (alleen als bekend)
  if (ac.t) {
    const t = ac.t.toUpperCase().trim();
    typeCounts[t] = (typeCounts[t] || 0) + 1;
  }

  const flight = (ac.flight || '').toUpperCase().trim();
  if (/^[A-Z]{3}\d/.test(flight)) {
    const prefix = flight.substring(0, 3);
    airlineCounts[prefix] = (airlineCounts[prefix] || 0) + 1;
  }

  await chrome.storage.local.set({
    statsTotalCount:    totalCount,
    statsFirstDetection: firstDetect,
    statsTypeCounts:    typeCounts,
    statsAirlineCounts: airlineCounts
  });
}

// ─── POLLEN ────────────────────────────────────────────────────────────────
// Enige fetch-pad naar de API. Wordt aangeroepen door de minuut-alarm én door
// live.js via een pollNow-bericht. Vereist geen actieve alerts meer, zodat de
// Live tab altijd verse data kan opvragen ook zonder dat er alerts zijn ingesteld.
// Geeft altijd een statusobject terug: { ok: true } of { ok: false, status, message? }

// Loopt er al een poll, dan krijgt elke volgende aanroeper het resultaat daarvan.
// Twee polls naast elkaar zouden hetzelfde vliegtuig allebei als nieuw zien.
let activePoll = null;

function pollAircraft() {
  activePoll ??= runPoll().finally(() => { activePoll = null; });
  return activePoll;
}

async function runPoll() {
  let config = await getConfig();
  if (config.enabled === false) {
    return { ok: false, status: 'disabled' };
  }
  if (!config.lat || !config.lon) {
    return { ok: false, status: 'no_location' };
  }

  const radiusNM = Math.min(kmToNM(config.radius || 50), MAX_RADIUS_NM);
  const url = `${API_BASE}/${config.lat}/${config.lon}/${radiusNM}`;

  let data;
  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (resp.status === 429) {
      console.warn('[FlightAlert] API rate limit reached (429)');
      return { ok: false, status: 'rate_limited' };
    }
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    data = await resp.json();
  } catch (err) {
    console.error('[FlightAlert] API error:', err);
    return { ok: false, status: 'error', message: err.message };
  }

  // Instellingen kunnen tijdens het verzoek zijn gewijzigd
  const requested = config;
  config = await getConfig();
  if (config.enabled === false) {
    return { ok: false, status: 'disabled' };
  }
  if (['lat', 'lon', 'radius'].some(key => config[key] !== requested[key])) {
    return runPoll();
  }

  const now = Date.now();
  const { inRange = {}, caughtAircraft = [] } = await chrome.storage.local.get(['inRange', 'caughtAircraft']);

  // Per hex het tijdstip waarop het vliegtuig voor het laatst een match was.
  // Versies vóór 1.6.0 bewaarden true, dat telt als net gezien.
  const lastSeen = {};
  for (const [hex, seen] of Object.entries(inRange)) {
    const seenAt = seen === true ? now : seen;
    if (now - seenAt <= FORGET_AFTER_MS) lastSeen[hex] = seenAt;
  }

  let hasNewMatch = false;

  for (const ac of data.ac || []) {
    const matches = findMatchingAlerts(ac, { ...config, caughtAircraft });
    if (matches.length === 0) continue;

    const key = ac.hex;
    const isKnown = key in lastSeen;
    lastSeen[key] = now;
    if (isKnown) continue;

    hasNewMatch = true;
    await chrome.storage.local.set({ inRange: lastSeen });

    // Statistieken bijhouden voor elke nieuwe match
    await recordStats(ac);

    const { notificationsEnabled = true, notifShow = {} } =
      await chrome.storage.local.get(['notificationsEnabled', 'notifShow']);
    const show = Object.assign({ reg: false, type: true, alt: true, speed: true, route: true, dir: true, match: true }, notifShow);

    if (notificationsEnabled) {
      // Registratie zit in het id, zodat de vangknop die nog kent als het
      // vliegtuig inmiddels uit cachedAircraft is verdwenen.
      const notifId = `notif_${key}_${now}_${ac.r || ''}`;
      chrome.notifications.create(notifId, {
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title:   buildTitle(ac, matches[0], show),
        message: buildMessage(ac, config, show, matches),
        buttons: [{ title: '🗺️ View on map' }, { title: '🎯 Mark as caught' }]
      });
    }

    const callsign = show.reg ? (ac.r || ac.flight?.trim() || ac.hex) : (ac.flight?.trim() || ac.r || ac.hex);
    const imperial = config.units === 'imperial';
    const parts = [];
    if (ac.alt_baro && ac.alt_baro !== 'ground') {
      parts.push(imperial
        ? `${Math.round(ac.alt_baro)} ft`
        : `${Math.round(ac.alt_baro * 0.3048)} m`);
    }
    if (ac.gs) {
      parts.push(imperial
        ? `${Math.round(ac.gs)} kts`
        : `${Math.round(ac.gs * 1.852)} km/h`);
    }
    const from = ac.orig_iata || ac.orig_icao;
    const to   = ac.dest_iata || ac.dest_icao;
    if (from && to) parts.push(`${from}→${to}`);
    if (ac.t) parts.push(ac.t);

    const { notifHistory = [], historyLimit = 100 } =
      await chrome.storage.local.get(['notifHistory', 'historyLimit']);
    notifHistory.push({ ts: now, callsign, detail: parts.join(' · ') || '—', hex: ac.hex, reg: ac.r || '', match: describeAlerts(matches) });
    if (notifHistory.length > historyLimit) notifHistory.splice(0, notifHistory.length - historyLimit);
    await chrome.storage.local.set({ notifHistory });

    console.log(`[FlightAlert] New in range: ${ac.flight || ac.hex} for ${describeAlerts(matches)}`);
  }

  if (hasNewMatch) await playConfiguredAlertSound();

  // cachedAircraft blijft de volledige, ongefilterde lijst (incl. grondverkeer) —
  // de Live tab heeft die ruwe data nodig voor de "In range" en "Airborne" tiles.
  await chrome.storage.local.set({ inRange: lastSeen, lastPoll: now, cachedAircraft: data.ac || [] });
  await updateBadge();

  return { ok: true };
}

// Notificatie-id's zien eruit als notif_<hex>_<tijd>_<registratie>. De testmelding
// (test_<tijd>) hoort niet bij een vliegtuig en geeft null.
function aircraftFromNotifId(notifId) {
  const [prefix, hex, , r = ''] = notifId.split('_');
  return prefix === 'notif' && hex ? { hex, r } : null;
}

function openMap(notifId) {
  const ac = aircraftFromNotifId(notifId);
  chrome.tabs.create({ url: `https://globe.airplanes.live${ac ? `/?icao=${encodeURIComponent(ac.hex)}` : ''}` });
}

// Op macOS zitten de knoppen verstopt achter een menu, daarom werkt de melding zelf ook
chrome.notifications.onClicked.addListener((notifId) => {
  openMap(notifId);
  chrome.notifications.clear(notifId);
});

chrome.notifications.onButtonClicked.addListener(async (notifId, btnIdx) => {
  if (btnIdx === 0) openMap(notifId);
  if (btnIdx === 1) {
    const ac = aircraftFromNotifId(notifId);
    if (ac) {
      const { cachedAircraft = [] } = await chrome.storage.local.get('cachedAircraft');
      const cached = cachedAircraft.find(a => a.hex === ac.hex);
      await catchAircraft({ hex: ac.hex, r: ac.r || cached?.r, flight: cached?.flight });
    }
    chrome.notifications.clear(notifId);
  }
});

function buildTitle(ac, alert, show = {}) {
  const id    = show.reg ? (ac.r || ac.flight?.trim() || ac.hex) : (ac.flight?.trim() || ac.r || ac.hex);
  const type  = (show.type !== false) && ac.t ? ` (${ac.t})` : '';
  const emoji = alert.type === 'dbflag' && alert.value.toLowerCase() === 'military' ? '🪖' : '✈️';
  return `${emoji} ${id}${type} spotted!`;
}

function calculateBearing(userLat, userLon, acLat, acLon) {
  const dLon = (acLon - userLon) * Math.PI / 180;
  const lat1 = userLat * Math.PI / 180;
  const lat2 = acLat  * Math.PI / 180;

  const x = Math.sin(dLon) * Math.cos(lat2);
  const y = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const angle = (Math.atan2(x, y) * 180 / Math.PI + 360) % 360;

  const directions = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  return directions[Math.round(angle / 45) % 8];
}

function buildMessage(ac, config, show = {}, matches = []) {
  const parts = [];
  const imperial = config.units === 'imperial';

  if (show.alt !== false) {
    if (ac.alt_baro && ac.alt_baro !== 'ground') {
      const altitude = imperial
        ? `${Math.round(ac.alt_baro).toLocaleString()} ft`
        : `${Math.round(ac.alt_baro * 0.3048)} m`;
      parts.push(altitude);
    }
  }

  if (show.speed !== false) {
    const speed = ac.gs
      ? (imperial ? `${Math.round(ac.gs)} kts` : `${Math.round(ac.gs * 1.852)} km/h`)
      : 'unknown';
    parts.push(speed);
  }

  if (show.route !== false) {
    const from = ac.orig_iata || ac.orig_icao || '?';
    const to   = ac.dest_iata || ac.dest_icao || '?';
    if (from !== '?' || to !== '?') parts.push(`${from}→${to}`);
  }

  if (show.dir !== false && ac.lat && ac.lon && config.lat && config.lon) {
    const bearing = calculateBearing(parseFloat(config.lat), parseFloat(config.lon), ac.lat, ac.lon);
    parts.push(`from the ${bearing}`);
  }

  const lines = [];
  if (parts.length > 0) lines.push(parts.join(' · '));
  if (show.match !== false && matches.length > 0) lines.push(`Match: ${describeAlerts(matches)}`);
  return lines.join('\n') || '—';
}

function kmToNM(km) {
  return Math.round(km / 1.852);
}

function isOnGround(ac) {
  return ac.alt_baro === 'ground' || ac.alt_baro === 0 || ac.onGnd === true;
}

async function getConfig() {
  const result = await chrome.storage.local.get(['enabled', 'lat', 'lon', 'radius', 'alerts', 'units', 'hideLadd']);
  return result;
}