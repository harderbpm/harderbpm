/* V2 device-only station preference. Never starts audio or sends data. */
(() => {
  const KEY = 'harderbpm-v2-last-station';
  const DAYS = 90, TTL = DAYS * 24 * 60 * 60 * 1000;
  let attached = false;
  function getStorage() { try { return globalThis.localStorage; } catch { return null; } }
  function remove(storage) { try { storage?.removeItem(KEY); return true; } catch { return false; } }
  function read(storage) {
    try {
      const raw = storage?.getItem(KEY);
      if (!raw) return null;
      const saved = JSON.parse(raw);
      if (!saved || saved.version !== 1 || typeof saved.expiresAt !== 'number' ||
          !Number.isFinite(saved.expiresAt) || saved.expiresAt <= Date.now() ||
          saved.expiresAt > Date.now() + TTL + 60000 ||
          !(saved.station === null || typeof saved.station === 'string')) {
        remove(storage); return null;
      }
      return saved;
    } catch { remove(storage); return null; }
  }
  function attach(controller) {
    if (attached || !controller || typeof controller.onReady !== 'function') return;
    attached = true;
    controller.onReady(api => {
      // The chooser is created before the controller becomes ready.
      const picker = document.getElementById('station-picker');
      if (!picker || picker.querySelector('.station-memory')) return;
      const storage = getStorage();
      const saved = read(storage);
      const stations = api.getStations();
      let enabled = !!saved;
      let savedName = saved?.station || null;
      const match = station => stations.find(item => item.name === station);
      if (savedName && !match(savedName)) {
        // Old station names cannot be played; don't silently pick a different one.
        remove(storage); enabled = false; savedName = null;
      }
      const label = document.createElement('label');
      label.className = 'station-memory';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox'; checkbox.id = 'remember-station'; checkbox.checked = enabled;
      const text = document.createElement('span');
      text.textContent = 'Remember last station on this device';
      const note = document.createElement('span');
      note.className = 'station-memory-note';
      note.setAttribute('role','status');
      note.textContent = 'Optional • no tracking';
      label.append(checkbox, text, note);
      const filter = picker.querySelector('.station-picker-filters');
      if (filter) filter.before(label); else picker.append(label);
      function write(station) {
        try {
          if (!storage) throw Error('Storage unavailable');
          storage.setItem(KEY, JSON.stringify({version:1,station,expiresAt:Date.now()+TTL}));
          savedName = station;
          return true;
        } catch {
          enabled = false; checkbox.checked = false;
          note.textContent = 'This browser cannot save your preference.';
          return false;
        }
      }
      // Restoring is display-only, never autoplay. It does not extend the saved expiry.
      if (enabled && savedName && !api.getSelected()) {
        api.selectWithoutPlayback(match(savedName));
      }
      checkbox.addEventListener('change', () => {
        if (checkbox.checked) {
          enabled = true;
          if (write(api.getSelected()?.name || null)) note.textContent = 'Saved only on this device.';
        } else {
          enabled = false; savedName = null;
          note.textContent = remove(storage) ? 'Optional • no tracking' : 'Clear site data in your browser.';
        }
      });
      api.onSelectionChange(station => {
        if (!enabled || !station || station.name === savedName) return;
        if (write(station.name)) note.textContent = 'Saved only on this device.';
      });
    });
  }
  globalThis.HarderBPMRadioPreference = {attach};
  attach(globalThis.HarderBPMRadio);
})();
