// settings.js v1.8.0 — injecteert Settings tab HTML en beheert alle instellingen
// v1.8.0: coördinaten zelf invoeren of plakken als Detect niet werkt, en een nieuwe radius
//         haalt meteen verse data op
// showSaved() is beschikbaar via popup.js
// v1.7.0: schakelaar "Matched alert" bij de inhoud van de melding (notifShow.match, default aan)
// v1.6.1: backup import controleert elke waarde en toont weer een bevestiging, geluidsvoorbeeld
//         speelt via background.js (eigen kopie van de tonen verwijderd), radius max. 460 km
// v1.6.0: nieuwe "🎯 Catching" kaart met 'removeAlertOnCatch' (default uit),
//         meegenomen in backup export/import
// v1.5.2: testmelding speelt nu het ingestelde geluid af via background.js
// v1.5.1: "Hide LADD aircraft" toggle hersteld (per ongeluk verwijderd in v1.5.0),
//         incl. 'hideLadd' in backup export/import
// v1.5.0: nieuwe 12h/24h tijdformaat-toggle in de Units-kaart (los van browser/OS-locale),
//         default 24h, opgeslagen als 'timeFormat' en meegenomen in backup export/import
// v1.4.0: nieuwe "🕓 History" kaart voor instelbare history-limiet (50/100/200/500)
// v1.3.0: "Hide ground traffic" instelling verwijderd (nu altijd gefilterd voor notificaties,
//         de "Airborne only" knop in de Live tab regelt de weergave)

// ─── HTML INJECTIE ──────────────────────────────────────────────────────────

function initSettingsTab() {
  document.getElementById('tab-settings').innerHTML = `
    <div id="settingsError"></div>

    <!-- 📍 Location (open by default) -->
    <div class="settings-card">
      <button class="settings-card-toggle" data-target="cardLocation">
        <span>📍 Location</span>
        <span class="settings-chevron open">▼</span>
      </button>
      <div class="settings-card-body" id="cardLocation">
        <div class="location-row">
          <div class="coord-display empty" id="coordDisplay">Not set</div>
          <button class="btn-location" id="btnLocation">📍 Detect</button>
        </div>
        <div class="location-row">
          <input type="text" id="coordInput" placeholder="Or paste: 52.3105, 4.7683">
          <button class="btn-location" id="btnSetCoords">Set</button>
        </div>
        <div class="settings-sublabel">Radius</div>
        <div class="btn-group" id="radiusPresetBtns">
          <button class="btn-option" data-radius="25">25 km</button>
          <button class="btn-option active" data-radius="50">50 km</button>
          <button class="btn-option" data-radius="100">100 km</button>
          <button class="btn-option" data-radius="custom">Custom</button>
        </div>
        <div class="custom-slider-row" id="radiusCustomRow">
          <div class="slider-header">
            <span style="font-size:10px;color:#3a4560">Custom radius</span>
            <span class="radius-value"><span id="radiusValue">50</span> <span id="radiusUnit">km</span></span>
          </div>
          <input type="range" id="radiusSlider" min="10" max="460" step="10" value="50">
        </div>
      </div>
    </div>

    <!-- 📐 Units -->
    <div class="settings-card">
      <button class="settings-card-toggle" data-target="cardUnits">
        <span>📐 Units</span>
        <span class="settings-chevron">▼</span>
      </button>
      <div class="settings-card-body" id="cardUnits" style="display:none">
        <div class="btn-group">
          <button class="btn-option active" data-units="metric">📏 Metric</button>
          <button class="btn-option" data-units="imperial">✈️ Imperial</button>
        </div>
        <p style="font-family:'Space Mono',monospace;font-size:9px;color:#4b5680;margin:6px 0 0">Metric: km · m · km/h &nbsp;·&nbsp; Imperial: nm · ft · kts</p>

        <div class="settings-sublabel" style="margin-top:14px">Time format</div>
        <div class="btn-group">
          <button class="btn-option active" data-timeformat="24h">🕐 24-hour</button>
          <button class="btn-option" data-timeformat="12h">🕐 12-hour</button>
        </div>
        <p style="font-family:'Space Mono',monospace;font-size:9px;color:#4b5680;margin:6px 0 0">Applies to notification history timestamps, independent of your browser/OS locale.</p>
      </div>
    </div>

    <!-- 🔔 Notifications -->
    <div class="settings-card">
      <button class="settings-card-toggle" data-target="cardNotifications">
        <span>🔔 Notifications</span>
        <span class="settings-chevron">▼</span>
      </button>
      <div class="settings-card-body" id="cardNotifications" style="display:none">
        <div class="settings-toggle-row" style="margin-bottom:14px">
          <div class="settings-toggle-info">
            <div class="settings-toggle-label">Desktop notifications</div>
            <div class="settings-toggle-sub">Polling continues when off</div>
          </div>
          <button class="alert-toggle on" id="toggleNotifications"></button>
        </div>

        <div class="settings-toggle-row" style="margin-bottom:14px">
          <div class="settings-toggle-info">
            <div class="settings-toggle-label">Hide LADD aircraft</div>
            <div class="settings-toggle-sub">Skip LADD aircraft when matching alerts</div>
          </div>
          <button class="alert-toggle" id="toggleHideLadd"></button>
        </div>

        <div class="settings-sublabel">Content</div>
        <div class="notif-builder" id="notifBuilder">
          <div class="notif-os-preview" id="notifPreview">
            <img src="../icons/icon48.png" class="notif-os-icon" alt="">
            <div class="notif-os-body">
              <div class="notif-preview-title" id="previewTitle">✈️ PH-BXA (B744) spotted!</div>
              <div class="notif-preview-body" id="previewBody">8500m · 850 km/h · AMS→JFK · from the west</div>
            </div>
          </div>
          <div class="notif-toggle-list">
            <div class="notif-toggle-row">
              <span class="notif-toggle-label">Show registration instead of callsign</span>
              <button class="alert-toggle" id="notifToggleReg"></button>
            </div>
            <div class="notif-toggle-row">
              <span class="notif-toggle-label">Aircraft type in title</span>
              <button class="alert-toggle on" id="notifToggleType"></button>
            </div>
            <div class="notif-toggle-row">
              <span class="notif-toggle-label">Altitude</span>
              <button class="alert-toggle on" id="notifToggleAlt"></button>
            </div>
            <div class="notif-toggle-row">
              <span class="notif-toggle-label">Speed</span>
              <button class="alert-toggle on" id="notifToggleSpeed"></button>
            </div>
            <div class="notif-toggle-row">
              <span class="notif-toggle-label">Route (AMS→JFK)</span>
              <button class="alert-toggle on" id="notifToggleRoute"></button>
            </div>
            <div class="notif-toggle-row">
              <span class="notif-toggle-label">Direction (from the west)</span>
              <button class="alert-toggle on" id="notifToggleDir"></button>
            </div>
            <div class="notif-toggle-row">
              <span class="notif-toggle-label">Matched alert (Type: B744)</span>
              <button class="alert-toggle on" id="notifToggleMatch"></button>
            </div>
          </div>
        </div>

        <button class="btn-add" id="btnTestNotification" style="background:#1a2a4a;border:1px solid #2a4a8a;color:#60a5fa;margin-top:10px">🔔 Send test notification</button>
      </div>
    </div>

    <!-- 🎯 Catching -->
    <div class="settings-card">
      <button class="settings-card-toggle" data-target="cardCatching">
        <span>🎯 Catching</span>
        <span class="settings-chevron">▼</span>
      </button>
      <div class="settings-card-body" id="cardCatching" style="display:none">
        <div class="settings-toggle-row">
          <div class="settings-toggle-info">
            <div class="settings-toggle-label">Remove alert on catch</div>
            <div class="settings-toggle-sub">Only exact registration and ICAO hex alerts</div>
          </div>
          <button class="alert-toggle" id="toggleRemoveAlertOnCatch"></button>
        </div>
      </div>
    </div>

    <!-- 🔊 Sound -->
    <div class="settings-card">
      <button class="settings-card-toggle" data-target="cardSound">
        <span>🔊 Sound</span>
        <span class="settings-chevron">▼</span>
      </button>
      <div class="settings-card-body" id="cardSound" style="display:none">
        <div class="btn-group" style="margin-bottom:6px">
          <button class="btn-option" data-sound="off">🔕 Off</button>
          <button class="btn-option active" data-sound="ping">🔔 Ping</button>
          <button class="btn-option" data-sound="radar">📡 Radar</button>
          <button class="btn-option" data-sound="alert">🚨 Alert</button>
          <button class="btn-option" data-sound="chime">🎵 Chime</button>
        </div>
        <div class="btn-group" id="volumeRow">
          <button class="btn-option" data-volume="0.2">🔈 Soft</button>
          <button class="btn-option active" data-volume="0.5">🔉 Medium</button>
          <button class="btn-option" data-volume="1.0">🔊 Loud</button>
          <button class="btn-option" id="btnPreviewSound" style="flex:0.8">▶ Test</button>
        </div>
      </div>
    </div>

    <!-- 🚀 Startup tab -->
    <div class="settings-card">
      <button class="settings-card-toggle" data-target="cardStartup">
        <span>🚀 Startup tab</span>
        <span class="settings-chevron">▼</span>
      </button>
      <div class="settings-card-body" id="cardStartup" style="display:none">
        <p style="font-family:'Space Mono',monospace;font-size:9px;color:#4b5680;margin:0 0 10px">Which tab opens when you launch the extension?</p>
        <div class="btn-group" id="startupTabBtns">
          <button class="btn-option" data-startup="last">Last used</button>
          <button class="btn-option" data-startup="alerts">Alerts</button>
          <button class="btn-option" data-startup="live">Live</button>
          <button class="btn-option" data-startup="history">History</button>
          <button class="btn-option" data-startup="settings">Settings</button>
        </div>
      </div>
    </div>

    <!-- 🕓 History -->
    <div class="settings-card">
      <button class="settings-card-toggle" data-target="cardHistory">
        <span>🕓 History</span>
        <span class="settings-chevron">▼</span>
      </button>
      <div class="settings-card-body" id="cardHistory" style="display:none">
        <p style="font-family:'Space Mono',monospace;font-size:9px;color:#4b5680;margin:0 0 10px">Maximum number of notifications kept in history.</p>
        <div class="btn-group" id="historyLimitBtns">
          <button class="btn-option" data-limit="50">50</button>
          <button class="btn-option active" data-limit="100">100</button>
          <button class="btn-option" data-limit="200">200</button>
          <button class="btn-option" data-limit="500">500</button>
        </div>
      </div>
    </div>

    <!-- 💾 Backup -->
    <div class="settings-card">
      <button class="settings-card-toggle" data-target="cardBackup">
        <span>💾 Backup</span>
        <span class="settings-chevron">▼</span>
      </button>
      <div class="settings-card-body" id="cardBackup" style="display:none">
        <p style="font-family:'Space Mono',monospace;font-size:9px;color:#4b5680;margin:0 0 10px">Exports all settings including alerts, location and notifications.</p>
        <div class="btn-group">
          <button class="btn-option" id="btnExportAlerts" style="padding:9px">⬆️ Export backup</button>
          <button class="btn-option" id="btnImportAlerts" style="padding:9px">⬇️ Import backup</button>
        </div>
        <input type="file" id="importFileInput" accept=".json" style="display:none">
      </div>
    </div>
  `;
  setupSettingsEvents();
}

// ─── LOCATIE ───────────────────────────────────────────────────────────────

function updateCoordDisplay(lat, lon) {
  const el     = document.getElementById('coordDisplay');
  const latVal = parseFloat(lat);
  const lonVal = parseFloat(lon);
  const latDir = latVal >= 0 ? 'N' : 'S';
  const lonDir = lonVal >= 0 ? 'E' : 'W';
  el.textContent = `${Math.abs(latVal).toFixed(3)}°${latDir}  ${Math.abs(lonVal).toFixed(3)}°${lonDir}`;
  el.classList.remove('empty');
}

// Leest "52.3105, 4.7683", zoals Google Maps het kopieert. Decimalen zijn verplicht, anders
// wordt een breedtegraad met een decimale komma ("52,31") gelezen als twee coördinaten.
function parseCoordinates(text) {
  const match = text.trim().match(/^(-?\d{1,2}\.\d+)[\s,;]+(-?\d{1,3}\.\d+)$/);
  if (!match) return null;
  const [lat, lon] = [Number(match[1]), Number(match[2])];
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon } : null;
}

async function saveLocation(latNum, lonNum) {
  const lat = latNum.toFixed(5);
  const lon = lonNum.toFixed(5);
  await chrome.storage.local.set({ lat, lon });
  updateCoordDisplay(lat, lon);
  showSaved('Location');
  updateStatus();
  chrome.runtime.sendMessage({ type: 'pollNow' }).catch(() => {});
}

function showSettingsError(...lines) {
  const box = document.createElement('div');
  box.className = 'error-message';
  box.style.whiteSpace = 'pre-line';
  box.textContent = lines.join('\n');
  document.getElementById('settingsError').replaceChildren(box);
  box.scrollIntoView({ block: 'nearest' });
}

// ─── RADIUS ────────────────────────────────────────────────────────────────

let radiusSlider;
let radiusValueEl;

function kmToDisplayRadius(km, units) {
  if (units === 'imperial') return `${Math.round(km * 0.53996)} nm`;
  return `${km} km`;
}

function updateRadiusLabels(units) {
  document.querySelectorAll('[data-radius]').forEach(btn => {
    const val = btn.dataset.radius;
    if (val !== 'custom') {
      btn.textContent = kmToDisplayRadius(parseInt(val), units);
    }
  });
  const unitEl = document.getElementById('radiusUnit');
  if (unitEl) unitEl.textContent = units === 'imperial' ? 'nm' : 'km';
  const valEl = document.getElementById('radiusValue');
  if (valEl && radiusSlider) {
    valEl.textContent = units === 'imperial'
      ? Math.round(parseInt(radiusSlider.value) * 0.53996)
      : radiusSlider.value;
  }
}

// Kort wachten, zodat schuiven met de pijltjestoetsen niet per stap een verzoek stuurt
let radiusPollTimer = null;

async function saveRadius(radius) {
  await chrome.storage.local.set({ radius });
  showSaved('Radius');
  clearTimeout(radiusPollTimer);
  radiusPollTimer = setTimeout(() => {
    chrome.runtime.sendMessage({ type: 'pollNow' }).catch(() => {});
  }, 600);
}

function initRadiusButtons(currentRadius, units = 'metric') {
  radiusSlider  = document.getElementById('radiusSlider');
  radiusValueEl = document.getElementById('radiusValue');

  const presets  = [25, 50, 100];
  const isCustom = !presets.includes(currentRadius);

  document.querySelectorAll('[data-radius]').forEach(btn => {
    const val = btn.dataset.radius;
    btn.classList.toggle('active', val === 'custom' ? isCustom : parseInt(val) === currentRadius);
  });

  document.getElementById('radiusCustomRow').classList.toggle('visible', isCustom);
  if (isCustom) {
    radiusSlider.value = currentRadius;
    radiusValueEl.textContent = units === 'imperial'
      ? Math.round(currentRadius * 0.53996)
      : currentRadius;
  }

  updateRadiusLabels(units);
}

// ─── EVENTS ────────────────────────────────────────────────────────────────

function setupSettingsEvents() {

  // ── Card dropdowns ────────────────────────────────────────────────────────
  document.querySelectorAll('.settings-card-toggle').forEach(btn => {
    btn.addEventListener('click', () => {
      const body    = document.getElementById(btn.dataset.target);
      const chevron = btn.querySelector('.settings-chevron');
      const isOpen  = body.style.display !== 'none';
      body.style.display      = isOpen ? 'none' : 'block';
      chevron.style.transform = isOpen ? '' : 'rotate(180deg)';
      chevron.classList.toggle('open', !isOpen);
    });
  });

  // Locatie detecteren
  document.getElementById('btnLocation').addEventListener('click', () => {
    const errorEl = document.getElementById('settingsError');
    errorEl.innerHTML = '';

    if (!navigator.geolocation) {
      showSettingsError('Geolocation is not available in this browser.', 'Enter your coordinates below instead.');
      return;
    }

    const btn = document.getElementById('btnLocation');
    btn.textContent = '⏳ Detecting...';

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        btn.textContent = '📍 Detect';
        await saveLocation(pos.coords.latitude, pos.coords.longitude);
      },
      (err) => {
        btn.textContent = '📍 Detect';
        showSettingsError(`Failed to get location: ${err.message}`,
          'Check the location permission, or enter your coordinates below.');
      },
      { timeout: 10000 }
    );
  });

  // Locatie zelf invoeren
  const coordInput = document.getElementById('coordInput');
  document.getElementById('btnSetCoords').addEventListener('click', async () => {
    const coords = parseCoordinates(coordInput.value);
    if (!coords) {
      showSettingsError('Enter latitude and longitude with a decimal point, e.g. 52.3105, 4.7683.',
        'In Google Maps: right-click your location and click the coordinates to copy them.');
      return;
    }
    document.getElementById('settingsError').replaceChildren();
    coordInput.value = '';
    await saveLocation(coords.lat, coords.lon);
  });
  coordInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('btnSetCoords').click();
  });

  // Radius knoppen
  document.querySelectorAll('[data-radius]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const val = btn.dataset.radius;
      document.querySelectorAll('[data-radius]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      if (val === 'custom') {
        const { radius = 50 } = await chrome.storage.local.get('radius');
        document.getElementById('radiusCustomRow').classList.add('visible');
        radiusSlider.value = radius;
        const { units = 'metric' } = await chrome.storage.local.get('units');
        radiusValueEl.textContent = units === 'imperial'
          ? Math.round(radius * 0.53996)
          : radius;
      } else {
        document.getElementById('radiusCustomRow').classList.remove('visible');
        await saveRadius(parseInt(val));
      }
    });
  });

  document.getElementById('radiusSlider').addEventListener('input', async () => {
    const { units = 'metric' } = await chrome.storage.local.get('units');
    radiusValueEl.textContent = units === 'imperial'
      ? Math.round(parseInt(radiusSlider.value) * 0.53996)
      : radiusSlider.value;
  });
  document.getElementById('radiusSlider').addEventListener('change', () => {
    saveRadius(parseInt(radiusSlider.value));
  });
}

// ─── INSTELLINGEN HERLADEN (na backup import) ──────────────────────────────

async function loadSettings() {
  const openCards = [];
  document.querySelectorAll('.settings-card-body').forEach(body => {
    if (body.style.display !== 'none') openCards.push(body.id);
  });

  initSettingsTab();

  const { lat, lon, radius = 50, units = 'metric' } =
    await chrome.storage.local.get(['lat', 'lon', 'radius', 'units']);
  if (lat && lon) updateCoordDisplay(lat, lon);
  initRadiusButtons(radius, units);
  await initSettings();

  openCards.forEach(id => {
    const body = document.getElementById(id);
    if (body) {
      body.style.display = 'block';
      const toggle = body.previousElementSibling;
      if (toggle) {
        const chevron = toggle.querySelector('.settings-chevron');
        if (chevron) chevron.style.transform = 'rotate(180deg)';
      }
    }
  });
}

// ─── BACKUP CONTROLE ───────────────────────────────────────────────────────

const isBoolean     = v => typeof v === 'boolean';
const isPlainObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount       = v => Number.isInteger(v) && v >= 0;
const isCountMap    = v => isPlainObject(v) && Object.values(v).every(isCount);
const isOneOf       = (...options) => v => options.includes(v);
const isCoordinate  = max => v =>
  (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Math.abs(Number(v)) <= max;

function isValidAlert(alert) {
  return isPlainObject(alert) && Object.hasOwn(typeLabels, alert.type) &&
    typeof alert.value === 'string' && alert.value.trim() !== '';
}

// Alle sleutels die in een backup zitten, met de controle bij het importeren
const BACKUP_VALIDATORS = {
  alerts:               Array.isArray,
  lat:                  isCoordinate(90),
  lon:                  isCoordinate(180),
  radius:               v => Number.isFinite(v) && v > 0 && v <= 500,
  units:                isOneOf('metric', 'imperial'),
  timeFormat:           isOneOf('24h', '12h'),
  notificationsEnabled: isBoolean,
  notifShow:            isPlainObject,
  alertSound:           isOneOf('off', 'ping', 'radar', 'alert', 'chime'),
  alertVolume:          v => Number.isFinite(v) && v > 0 && v <= 1,
  startupTab:           isOneOf('last', 'alerts', 'live', 'history', 'settings'),
  lastTab:              isOneOf('alerts', 'live', 'history', 'settings'),
  caughtAircraft:       v => Array.isArray(v) && v.every(hex => typeof hex === 'string'),
  caughtAircraftLabels: isPlainObject,
  removeAlertOnCatch:   isBoolean,
  statsTotalCount:      isCount,
  statsFirstDetection:  v => typeof v === 'string' && !Number.isNaN(Date.parse(v)),
  statsTypeCounts:      isCountMap,
  statsAirlineCounts:   isCountMap,
  historyLimit:         isOneOf(50, 100, 200, 500),
  hideLadd:             isBoolean
};

// ─── INSTELLINGEN LADEN (geroepen vanuit popup.js) ─────────────────────────

async function initSettings() {
  const { notificationsEnabled = true, notifShow, units = 'metric', timeFormat = '24h' } =
    await chrome.storage.local.get(['notificationsEnabled', 'notifShow', 'units', 'timeFormat']);

  // Units knoppen
  document.querySelectorAll('[data-units]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.units === units);
  });

  document.querySelectorAll('[data-units]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const newUnits = btn.dataset.units;
      await chrome.storage.local.set({ units: newUnits });
      document.querySelectorAll('[data-units]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      updateRadiusLabels(newUnits);
      updateNotifPreview();
      showSaved('Units');
    });
  });

  // Tijdformaat knoppen (12h/24h, los van browser/OS-locale)
  document.querySelectorAll('[data-timeformat]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.timeformat === timeFormat);
  });

  document.querySelectorAll('[data-timeformat]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const newFormat = btn.dataset.timeformat;
      await chrome.storage.local.set({ timeFormat: newFormat });
      document.querySelectorAll('[data-timeformat]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      showSaved('Time format');
    });
  });

  // Notificaties toggle
  const toggleNotifications = document.getElementById('toggleNotifications');

  function applyNotifEnabled(val) {
    toggleNotifications.className = `alert-toggle ${val ? 'on' : ''}`;
  }

  applyNotifEnabled(notificationsEnabled);
  toggleNotifications.addEventListener('click', async () => {
    const { notificationsEnabled: cur = true } = await chrome.storage.local.get('notificationsEnabled');
    const newVal = !cur;
    await chrome.storage.local.set({ notificationsEnabled: newVal });
    applyNotifEnabled(newVal);
    showSaved('Notifications');
  });

  // Alert verwijderen na een vangst (default uit)
  const toggleRemoveAlert = document.getElementById('toggleRemoveAlertOnCatch');
  const { removeAlertOnCatch = false } = await chrome.storage.local.get('removeAlertOnCatch');
  toggleRemoveAlert.classList.toggle('on', removeAlertOnCatch);
  toggleRemoveAlert.addEventListener('click', async () => {
    const { removeAlertOnCatch: cur = false } = await chrome.storage.local.get('removeAlertOnCatch');
    await chrome.storage.local.set({ removeAlertOnCatch: !cur });
    toggleRemoveAlert.classList.toggle('on', !cur);
    showSaved('Catching');
  });

  // Hide LADD aircraft toggle (default off)
  const { hideLadd = false } = await chrome.storage.local.get('hideLadd');
  const toggleHideLadd = document.getElementById('toggleHideLadd');
  toggleHideLadd.className = `alert-toggle ${hideLadd ? 'on' : ''}`;
  toggleHideLadd.addEventListener('click', async () => {
    const { hideLadd: cur = false } = await chrome.storage.local.get('hideLadd');
    const newVal = !cur;
    await chrome.storage.local.set({ hideLadd: newVal });
    toggleHideLadd.className = `alert-toggle ${newVal ? 'on' : ''}`;
    showSaved('LADD filter');
  });

  // Geluid knoppen
  const { alertSound = 'ping', alertVolume = 0.5 } =
    await chrome.storage.local.get(['alertSound', 'alertVolume']);

  function initSoundButtons(currentSound, currentVolume) {
    document.querySelectorAll('[data-sound]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.sound === currentSound);
    });
    const volumeRow = document.getElementById('volumeRow');
    volumeRow.style.opacity       = currentSound === 'off' ? '0.35' : '1';
    volumeRow.style.pointerEvents = currentSound === 'off' ? 'none'  : '';
    document.querySelectorAll('[data-volume]').forEach(btn => {
      btn.classList.toggle('active', parseFloat(btn.dataset.volume) === currentVolume);
    });
  }

  initSoundButtons(alertSound, alertVolume);

  document.querySelectorAll('[data-sound]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const sound = btn.dataset.sound;
      await chrome.storage.local.set({ alertSound: sound });
      document.querySelectorAll('[data-sound]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const volumeRow = document.getElementById('volumeRow');
      volumeRow.style.opacity       = sound === 'off' ? '0.35' : '1';
      volumeRow.style.pointerEvents = sound === 'off' ? 'none'  : '';
      showSaved('Sound');
      previewSound();
    });
  });

  document.querySelectorAll('[data-volume]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const vol = parseFloat(btn.dataset.volume);
      await chrome.storage.local.set({ alertVolume: vol });
      document.querySelectorAll('[data-volume]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      showSaved('Volume');
      previewSound();
    });
  });

  document.getElementById('btnPreviewSound').addEventListener('click', previewSound);

  // Notificatie content builder
  const defaultShow = { reg: false, type: true, alt: true, speed: true, route: true, dir: true, match: true };
  const show = Object.assign({}, defaultShow, notifShow);

  // Voorbeeldtekst voor de preview en de testmelding, zelfde opbouw als buildMessage() in background.js
  function exampleMessage(s, u) {
    const parts = [];
    if (s.alt)   parts.push(u === 'imperial' ? '27900 ft' : '8500 m');
    if (s.speed) parts.push(u === 'imperial' ? '459 kts'  : '850 km/h');
    if (s.route) parts.push('AMS→JFK');
    if (s.dir)   parts.push('from the west');
    const lines = [];
    if (parts.length > 0) lines.push(parts.join(' · '));
    if (s.match) lines.push('Match: Type: B744');
    return lines.join('\n');
  }

  async function updateNotifPreview() {
    const { units: u = 'metric' } = await chrome.storage.local.get('units');
    const id    = show.reg ? 'PH-BXA' : 'KL1234';
    const type  = show.type ? ` (B744)` : '';
    const title = `✈️ ${id}${type} spotted!`;
    document.getElementById('previewTitle').textContent = title;
    document.getElementById('previewBody').textContent  = exampleMessage(show, u) || '(no details)';
  }

  function makeNotifToggle(id, key) {
    const btn = document.getElementById(id);
    btn.className = `alert-toggle ${show[key] ? 'on' : ''}`;
    btn.addEventListener('click', async () => {
      show[key] = !show[key];
      btn.className = `alert-toggle ${show[key] ? 'on' : ''}`;
      await chrome.storage.local.set({ notifShow: { ...show } });
      updateNotifPreview();
      showSaved('Notification content');
    });
  }

  makeNotifToggle('notifToggleReg',   'reg');
  makeNotifToggle('notifToggleType',  'type');
  makeNotifToggle('notifToggleAlt',   'alt');
  makeNotifToggle('notifToggleSpeed', 'speed');
  makeNotifToggle('notifToggleRoute', 'route');
  makeNotifToggle('notifToggleDir',   'dir');
  makeNotifToggle('notifToggleMatch', 'match');
  updateNotifPreview();

  // ── Startup tab ──────────────────────────────────────────────────────────

  const { startupTab = 'last' } = await chrome.storage.local.get('startupTab');

  document.querySelectorAll('[data-startup]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.startup === startupTab);
  });

  document.querySelectorAll('[data-startup]').forEach(btn => {
    btn.addEventListener('click', async () => {
      await chrome.storage.local.set({ startupTab: btn.dataset.startup });
      document.querySelectorAll('[data-startup]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      showSaved('Startup tab');
    });
  });

  // ── History limit ────────────────────────────────────────────────────────

  const { historyLimit = 100 } = await chrome.storage.local.get('historyLimit');

  document.querySelectorAll('[data-limit]').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.limit) === historyLimit);
  });

  document.querySelectorAll('[data-limit]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const newLimit = parseInt(btn.dataset.limit);
      await chrome.storage.local.set({ historyLimit: newLimit });
      document.querySelectorAll('[data-limit]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      // Bestaande geschiedenis meteen afkappen als de nieuwe limiet lager is
      const { notifHistory = [] } = await chrome.storage.local.get('notifHistory');
      if (notifHistory.length > newLimit) {
        const trimmed = notifHistory.slice(notifHistory.length - newLimit);
        await chrome.storage.local.set({ notifHistory: trimmed });
        if (typeof loadHistory === 'function') loadHistory();
      }

      showSaved('History limit');
    });
  });

  // ── Backup export / import ───────────────────────────────────────────────

  const BACKUP_KEYS = Object.keys(BACKUP_VALIDATORS);

  document.getElementById('btnExportAlerts').addEventListener('click', async () => {
    const data   = await chrome.storage.local.get(BACKUP_KEYS);
    const backup = { version: 2, exportedAt: new Date().toISOString(), ...data };
    const blob   = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url    = URL.createObjectURL(blob);
    const a      = document.createElement('a');
    a.href       = url;
    a.download   = `planealert-backup-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('btnImportAlerts').addEventListener('click', () => {
    document.getElementById('importFileInput').click();
  });

  document.getElementById('importFileInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    let resultText;
    try {
      const backup   = JSON.parse(await file.text());
      const isLegacy = Array.isArray(backup);
      const data     = isLegacy ? { alerts: backup } : backup;
      if (!isLegacy && typeof data !== 'object') throw new Error('Invalid format');

      // Ongeldige waarden overslaan: één kapotte alert zou anders elke poll laten mislukken
      const toStore = {};
      for (const key of BACKUP_KEYS) {
        if (data[key] !== undefined && BACKUP_VALIDATORS[key](data[key])) toStore[key] = data[key];
      }
      if (toStore.lat === undefined || toStore.lon === undefined) {
        delete toStore.lat;
        delete toStore.lon;
      }
      if (toStore.alerts) {
        const valid = toStore.alerts.filter(isValidAlert);
        // Bestaande alerts niet wissen als er in de backup geen enkele bruikbare staat
        if (toStore.alerts.length > 0 && valid.length === 0) delete toStore.alerts;
        else toStore.alerts = valid.map(a => ({ ...a, id: Date.now().toString() + Math.random() }));
      }
      if (Object.keys(toStore).length === 0) throw new Error('Invalid format');

      await chrome.storage.local.set(toStore);
      if (typeof renderAlerts === 'function') {
        const { alerts = [] } = await chrome.storage.local.get('alerts');
        renderAlerts(alerts);
      }
      await loadSettings();

      resultText = isLegacy ? `✓ ${toStore.alerts?.length ?? 0} alerts` : '✓ Backup loaded';
    } catch {
      resultText = '✗ Invalid file';
    }
    // Pas hier opzoeken: loadSettings() bouwt de tab opnieuw op, inclusief deze knop
    const btn = document.getElementById('btnImportAlerts');
    btn.textContent = resultText;
    setTimeout(() => { btn.textContent = '⬇️ Import backup'; }, 2500);
    e.target.value = '';
  });

  // ── Test notificatie
  document.getElementById('btnTestNotification').addEventListener('click', async () => {
    const btn = document.getElementById('btnTestNotification');
    btn.textContent = '✓ Sent!';
    setTimeout(() => { btn.textContent = '🔔 Send test notification'; }, 2000);

    const { notifShow: ns, units: u = 'metric' } =
      await chrome.storage.local.get(['notifShow', 'units']);
    const s = Object.assign({}, defaultShow, ns);

    chrome.notifications.create(`test_${Date.now()}`, {
      type:    'basic',
      iconUrl: '../icons/icon128.png',
      title:   `✈️ ${s.reg ? 'PH-TEST' : 'PHTEST1'}${s.type ? ' (B744)' : ''} spotted!`,
      message: exampleMessage(s, u) || '—',
      buttons: [{ title: '🗺️ View on map' }]
    });

    previewSound();
  });
}

// ─── GELUID PREVIEW ────────────────────────────────────────────────────────

// Via background.js, zodat een voorbeeld exact klinkt als een echte melding.
// Speelt het geluid en volume af die in storage staan.
function previewSound() {
  chrome.runtime.sendMessage({ type: 'playTestSound' }).catch(() => {});
}
