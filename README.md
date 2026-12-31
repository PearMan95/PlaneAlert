# ✈️ Plane Alert

A Chrome extension that notifies you when a tracked aircraft enters your radius — powered by the [airplanes.live](https://airplanes.live) API.

![Version](https://img.shields.io/badge/version-1.7.0-blue)
![Manifest](https://img.shields.io/badge/manifest-v3-green)
![License](https://img.shields.io/badge/license-GPL%20v3-lightgrey)

---

## Features

- **Custom alerts** — track aircraft by registration, flight number, aircraft type, airline, ICAO hex address, or category (military, interesting, PIA, LADD). Add several at once by separating them with commas, and get a hint when a code will probably never match
- **Desktop notifications** — get notified the moment a match enters your radius, with configurable content (altitude, speed, route, direction, matched alert). Click a notification to open the aircraft on the map. Notifications persist in your OS notification centre.
- **Catch aircraft** — mark an aircraft as caught directly from the notification, the Live tab detail panel or the History tab. Caught aircraft won't trigger future notifications. Manage your caught list in the History tab. Optionally, catching an aircraft also removes the registration or ICAO hex alert for exactly that aircraft (Settings → Catching, off by default).
- **Alert sound** — choose from Ping, Radar, Alert or Chime with adjustable volume (soft, medium, loud)
- **Live tab** — see all aircraft in your radius in real time, with sorting and filtering options. Matches show which of your alerts they match
- **Detail dropdown** — click any aircraft to expand its details inline: registration, type, altitude, speed, route, squawk and heading. Use the 🔔/🔕 bell buttons to toggle alerts for that registration or type directly from the dropdown.
- **Notification history** — a log of every triggered alert with callsign, time, flight details and the alert it matched. Keeps the last 50, 100 (default), 200 or 500 entries.
- **Statistics** — total notifications, first detection, and your most seen aircraft types and airlines, in the History tab
- **Settings** — organised into collapsible cards: Location, Units (including 12-hour or 24-hour time), Notifications, Catching, Sound, Startup tab, History, and Backup
- **Startup tab** — choose which tab opens on launch, or always return to the last tab you were on
- **Full backup** — export and import all your settings and alerts as a JSON file
- **Master toggle** — pause and resume tracking instantly from the header

---

## Installation

Plane Alert is not *yet* available on the Chrome Web Store. You can load it manually as an unpacked extension.

**1. Download the source**

Clone the repository or download it as a ZIP and extract it:

```bash
git clone https://github.com/PearMan95/PlaneAlert.git
```

**2. Open Chrome extensions**

Go to `chrome://extensions` in your browser.

**3. Enable Developer Mode**

Toggle **Developer mode** on in the top right corner.

**4. Load the extension**

Click **Load unpacked** and select the `PlaneAlert/` folder (the one containing `manifest.json`).

**5. Set your location**

Open the extension, go to `⚙️ Settings` and click `📍 Detect` to set your location, or paste your coordinates. Then add your first alert in the `🔔 Alerts` tab.

---

## How it works

Plane Alert polls the airplanes.live API in the background every minute. When an aircraft matching one of your active alerts enters your configured radius for the first time, you receive a desktop notification. Aircraft on the ground never trigger a notification. Once the aircraft has been out of your radius for more than 5 minutes it is forgotten — so you'll get a fresh notification if it returns.

---

## Data & privacy

All data is stored locally on your device. The only external call is to the airplanes.live API, which receives your precise coordinates and radius with each poll.

**What is included in a backup export:** alerts, location, radius, units, time format, notification preferences, sound settings, startup tab, history limit, caught aircraft, catch preference, and statistics.

**What is intentionally excluded from backups:** notification history (`notifHistory`). This log is ephemeral by design — it reflects what happened on your device and is not meaningful to restore on another machine or after a reinstall.

See [PRIVACY.md](PRIVACY.md) for the full privacy policy.

---

## File structure

```
PlaneAlert/
├── manifest.json
├── background.js       — background service worker, polling & notifications
├── shared.js           — shared match logic (used by background & popup)
├── offscreen.html      — offscreen document for audio playback
├── offscreen.js        — Web Audio API sound engine
├── uninstall.html      — goodbye page shown after uninstalling
├── fonts/              — bundled Outfit and Space Mono fonts
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   ├── icon128.png
│   └── airplanes-live-logo.png
└── popup/
    ├── popup.html      — extension UI skeleton
    ├── popup.css       — all styles
    ├── popup.js        — init, tab switching, master toggle, status
    ├── alerts.js       — alerts tab
    ├── live.js         — live tab
    ├── history.js      — history tab
    └── settings.js     — settings tab
```

---

## Roadmap

- Multiple locations (e.g. home and work)
- Chrome Web Store release (?)

---

## Credits

Flight data provided by [airplanes.live](https://airplanes.live) — a community-driven ADS-B network.

---

## License

This project is licensed under the **GNU General Public License v3.0**.

You are free to view, modify and redistribute the source code, but any derivative work must also be open source under the same license.

**Publishing this extension or any derivative to a browser extension store (Chrome, Firefox, Edge, etc.) requires explicit written permission from the author.** See the [LICENSE](LICENSE) file for full details.