// alerts.js v1.2.0 — injecteert Alerts tab HTML en beheert alert logica
// v1.2.0: meerdere waarden tegelijk toevoegen (met komma's), waarschuwing bij een code die
//         waarschijnlijk nooit matcht, duidelijkere bevestiging bij verwijderen
// v1.1.2: typeLabels en flagLabels verplaatst naar shared.js
// v1.1.1: Escape annuleert een notitie nu echt, een alert die al bestaat geeft zichtbare feedback
//         (voor alle types), voorbeeld vluchtnummer is nu de callsign die de API gebruikt

// ─── HTML INJECTIE ──────────────────────────────────────────────────────────

function initAlertsTab() {
  document.getElementById('tab-alerts').innerHTML = `
    <div class="section-label">New alert</div>
    <div class="alert-form">
      <div class="form-row">
        <select id="alertType">
          <option value="registration">Registration</option>
          <option value="flight">Flight no.</option>
          <option value="type">Aircraft type</option>
          <option value="airline">Airline</option>
          <option value="icao">ICAO hex</option>
          <option value="dbflag">DB Flag</option>
        </select>
        <input type="text" id="alertValue" placeholder="e.g. PH-BXA" />
        <select id="alertFlagSelect" style="display:none;flex:1">
          <option value="military">🪖 Military</option>
          <option value="interesting">⭐ Interesting</option>
          <option value="pia">🔒 PIA (hidden)</option>
          <option value="ladd">📵 LADD (blocked)</option>
        </select>
      </div>
      <input type="text" id="alertNote" placeholder="Note (optional)" class="alert-note-input" />
      <div class="alert-hint" id="alertHint" style="display:none"></div>
      <button class="btn-add" id="btnAdd">+ Add alert</button>
    </div>
    <div class="section-label">Active alerts</div>
    <div class="alert-list" id="alertList">
      <div class="empty-state">No alerts set.<br>Add an aircraft above.</div>
    </div>
  `;
  setupAlertsEvents();
}

// ─── PLACEHOLDERS ────────────────────────────────────────────────────────────

const placeholders = {
  registration: 'e.g. PH-BXA',
  flight:       'e.g. KLM1234',
  type:         'e.g. B744, F16',
  airline:      'e.g. KLM, TRA',
  icao:         'e.g. 484506'
};

// ─── INVOER CONTROLEREN ─────────────────────────────────────────────────────

// Splitst "B744, F16" in losse waarden, zonder spaties en dubbelen
function parseAlertValues(text) {
  const values = text.toUpperCase().split(/[,;]/).map(v => v.replace(/\s/g, '')).filter(Boolean);
  return [...new Set(values)];
}

// Geeft een hint als een waarde waarschijnlijk nooit een vliegtuig oplevert, anders null.
// Alleen een waarschuwing: een registratie als RA12345 kan ook als callsign voorkomen.
function alertValueHint(type, value) {
  if (type === 'airline' && !/^[A-Z]{3}$/.test(value)) {
    return `"${value}" is not a 3-letter airline code. Use the ICAO code, e.g. KLM instead of KL.`;
  }
  if (type === 'flight' && /^[A-Z]{2}\d/.test(value)) {
    return `"${value}" looks like a ticket number. Callsigns use the 3-letter airline code, e.g. KLM1234 instead of KL1234.`;
  }
  if (type === 'type' && !/^[A-Z0-9]{2,4}$/.test(value)) {
    return `"${value}" is not an ICAO type code. These have 2 to 4 characters, e.g. B744 for a Boeing 747-400.`;
  }
  if (type === 'icao' && !/^~?[0-9A-F]{6}$/.test(value)) {
    return `"${value}" is not an ICAO hex address. These have 6 characters (0-9, A-F), e.g. 484506.`;
  }
  return null;
}

// De invoer waarvoor de hint al is getoond; nog een keer toevoegen mag dan
let hintedInput = null;

function clearAlertHint() {
  hintedInput = null;
  document.getElementById('alertHint').style.display = 'none';
  document.getElementById('btnAdd').textContent = '+ Add alert';
}

function showAlertHint(text, input) {
  hintedInput = input;
  const el = document.getElementById('alertHint');
  el.textContent = text;
  el.style.display = '';
  document.getElementById('btnAdd').textContent = 'Add anyway';
}

// ─── EVENTS ────────────────────────────────────────────────────────────────

function setNoteDisplay(el, noteText) {
  el.innerHTML = '';
  el.dataset.note = noteText || '';
  if (noteText) {
    el.textContent = noteText;
  } else {
    const emptySpan = document.createElement('span');
    emptySpan.className = 'alert-note-empty';
    emptySpan.textContent = '+ add note';
    el.appendChild(emptySpan);
  }
}

function setupAlertsEvents() {

  document.getElementById('alertValue').addEventListener('input', clearAlertHint);

  document.getElementById('alertType').addEventListener('change', (e) => {
    clearAlertHint();
    const isFlag = e.target.value === 'dbflag';
    document.getElementById('alertValue').style.display      = isFlag ? 'none' : '';
    document.getElementById('alertFlagSelect').style.display = isFlag ? '' : 'none';
    if (!isFlag) document.getElementById('alertValue').placeholder = placeholders[e.target.value] || '';
  });

  // Enter in waarde-veld of notitieveld triggert toevoegen
  ['alertValue', 'alertNote'].forEach(id => {
    document.getElementById(id).addEventListener('keydown', (e) => {
      if (e.key === 'Enter') document.getElementById('btnAdd').click();
    });
  });

  document.getElementById('btnAdd').addEventListener('click', async () => {
    const type   = document.getElementById('alertType').value;
    const isFlag = type === 'dbflag';
    const values = isFlag
      ? [document.getElementById('alertFlagSelect').value]
      : parseAlertValues(document.getElementById('alertValue').value);
    if (values.length === 0) return;

    const input = `${type}:${values.join()}`;
    const hint  = values.map(v => alertValueHint(type, v)).find(Boolean);
    if (hint && hintedInput !== input) {
      showAlertHint(hint, input);
      return;
    }
    clearAlertHint();

    const note = document.getElementById('alertNote').value.trim();
    const { alerts = [] } = await chrome.storage.local.get('alerts');

    const known = new Set(alerts.map(a => alertKey(a.type, a.value)));
    let added = 0;
    for (const value of values) {
      const key = alertKey(type, value);
      if (known.has(key)) continue;
      known.add(key);
      added++;
      alerts.push({
        id: `${Date.now()}${Math.random()}`,
        type,
        value,
        label: `${typeLabels[type]}: ${isFlag ? flagLabels[value] || value : value}`,
        note,
        active: true
      });
    }

    if (added === 0) {
      showSaved('Already added');
      return;
    }

    await chrome.storage.local.set({ alerts });
    document.getElementById('alertValue').value = '';
    document.getElementById('alertNote').value  = '';
    renderAlerts(alerts);
    showSaved(added === 1 ? 'Alert added' : `${added} alerts added`);
  });
}

// ─── RENDER ────────────────────────────────────────────────────────────────

async function renderAlerts(alerts) {
  if (!alerts) {
    const result = await chrome.storage.local.get('alerts');
    alerts = result.alerts || [];
  }

  const list = document.getElementById('alertList');
  if (alerts.length === 0) {
    list.innerHTML = '<div class="empty-state">No alerts set.<br>Add an aircraft above.</div>';
    return;
  }

  list.innerHTML = '';
  for (const alert of alerts) {
    const item = document.createElement('div');
    item.className = 'alert-item';

    const toggleBtn = document.createElement('button');
    toggleBtn.className = `alert-toggle ${alert.active ? 'on' : ''}`;
    toggleBtn.dataset.id = alert.id;

    const info = document.createElement('div');
    info.className = 'alert-info';

    const valueDiv = document.createElement('div');
    valueDiv.className = 'alert-value';
    valueDiv.textContent = alert.type === 'dbflag' ? (flagLabels[alert.value] || alert.value) : alert.value;

    const typeDiv = document.createElement('div');
    typeDiv.className = 'alert-type-label';
    typeDiv.textContent = typeLabels[alert.type] || alert.type;

    const noteDiv = document.createElement('div');
    noteDiv.className = 'alert-note';
    noteDiv.dataset.id = alert.id;
    noteDiv.title = 'Click to edit note';
    setNoteDisplay(noteDiv, alert.note);

    info.appendChild(valueDiv);
    info.appendChild(typeDiv);
    info.appendChild(noteDiv);

    const removeBtn = document.createElement('button');
    removeBtn.className = 'btn-remove';
    removeBtn.dataset.id = alert.id;
    removeBtn.textContent = '✕';
    removeBtn.title = 'Remove alert';

    item.appendChild(toggleBtn);
    item.appendChild(info);
    item.appendChild(removeBtn);
    list.appendChild(item);
  }

  // Inline note bewerken
  list.querySelectorAll('.alert-note').forEach(el => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (el.querySelector('input')) return;

      const id          = el.dataset.id;
      const currentNote = el.dataset.note || '';

      const input = document.createElement('input');
      input.type        = 'text';
      input.value       = currentNote;
      input.placeholder = 'Add a note...';
      input.className   = 'alert-note-field';
      input.maxLength   = 60;

      el.innerHTML = '';
      el.appendChild(input);
      input.focus();

      let cancelled = false;

      async function saveNote() {
        if (cancelled) return;
        const newNote = input.value.trim();
        const { alerts = [] } = await chrome.storage.local.get('alerts');
        const alert = alerts.find(a => a.id === id);
        if (alert) {
          alert.note = newNote;
          await chrome.storage.local.set({ alerts });
        }
        setNoteDisplay(el, newNote);
      }

      input.addEventListener('blur', saveNote);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter')  { input.blur(); }
        if (e.key === 'Escape') {
          // Het invoerveld weghalen geeft ook een blur, die mag niet opslaan.
          // preventDefault voorkomt dat Chrome de hele popup sluit.
          e.preventDefault();
          cancelled = true;
          setNoteDisplay(el, currentNote);
        }
      });
    });
  });

  list.querySelectorAll('.alert-toggle').forEach(btn => {
    btn.addEventListener('click', async () => {
      const { alerts = [] } = await chrome.storage.local.get('alerts');
      const alert = alerts.find(a => a.id === btn.dataset.id);
      if (alert) {
        alert.active = !alert.active;
        await chrome.storage.local.set({ alerts });
        renderAlerts(alerts);
      }
    });
  });

  list.querySelectorAll('.btn-remove').forEach(btn => {
    confirmClick(btn, async () => {
      let { alerts = [] } = await chrome.storage.local.get('alerts');
      alerts = alerts.filter(a => a.id !== btn.dataset.id);
      await chrome.storage.local.set({ alerts });
      renderAlerts(alerts);
    }, 'Remove?');
  });
}