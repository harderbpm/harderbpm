/* Calendar radio UI. Streams start only after an explicit user interaction. */
(() => {
  const scriptURL = document.currentScript.src;
  // Until the next calendar regeneration, older static detail pages still link to
  // the legacy policy. Use the V2 draft on all interactive event pages.
  const privacyLink = document.querySelector('.calendar-footer a[href$="privacy.html"]');
  if (privacyLink) privacyLink.href = new URL('../privacy.html', scriptURL).href;
  const byId = id => document.getElementById(id);
  const select = byId('radio-select'), button = byId('player-button'), nav = byId('main-navigation'), menu = byId('mobile-menu-button'), volume = byId('volume-slider');
  if (menu && nav) {
    const close = () => { nav.classList.remove('open'); menu.setAttribute('aria-expanded', 'false'); menu.setAttribute('aria-label', 'Open menu'); };
    menu.addEventListener('click', () => {
      if (nav.classList.contains('open')) close();
      else { nav.classList.add('open'); menu.setAttribute('aria-expanded', 'true'); menu.setAttribute('aria-label', 'Close menu'); }
    });
    nav.querySelectorAll('a').forEach(a => a.addEventListener('click', close));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  }
  if (!select) return;
  let stations = [], active = null, state = 'idle', picker = null, selected = null;
  const report = document.createElement('button');
  report.type = 'button';
  report.className = 'station-report';
  report.textContent = '⚑ Report a problem';
  report.disabled = true;
  report.dataset.reportStation = '';
  byId('player-state').after(report);
  const loadScript = name => new Promise(resolve => {
    const script = document.createElement('script');
    script.src = new URL('../' + name, scriptURL).href;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.append(script);
  });
  void loadScript('report.js');
  // Older generated event pages load maps here; regenerated pages include maps.js directly.
  if (!document.querySelector('script[src$="maps.js"]')) void loadScript('events/maps.js');
  const pickerReady = loadScript('station-picker.js');

  // Native select is deliberately retained as a fallback if the chooser cannot load.
  const title = document.createElement('strong');
  title.id = 'player-station-name';
  title.textContent = 'Select a station';
  title.hidden = true;
  const genre = document.createElement('span');
  genre.id = 'player-station-genre';
  genre.textContent = 'HarderBPM Radio';
  genre.hidden = true;
  select.before(title, genre);

  const update = (s, msg) => {
    state = s;
    byId('player-state').textContent = msg;
    const busy = ['playing', 'buffering', 'connecting'].includes(s);
    button.textContent = busy ? '❚❚' : '▶';
    button.setAttribute('aria-label', busy ? 'Pause radio' : 'Play radio');
  };
  const dispose = () => {
    if (!active) return;
    const old = active; active = null;
    clearTimeout(old.timer); old.controller.abort();
    old.audio.pause(); old.audio.removeAttribute('src'); old.audio.load();
  };
  const isActive = () => ['playing', 'connecting', 'buffering'].includes(state);
  const setSelection = station => {
    selected = station;
    select.value = station ? String(stations.indexOf(station)) : '';
    report.disabled = !station;
    report.dataset.reportStation = station?.name || '';
    byId('player-artwork').textContent = station?.shortName || 'BPM';
    title.textContent = station?.name || 'Select a station';
    genre.textContent = station?.genre || 'HarderBPM Radio';
    picker?.setSelected(station);
    button.disabled = !station;
  };
  const start = () => {
    if (!selected) return;
    dispose();
    const old = byId('audio-player'), audio = old.cloneNode(false);
    audio.removeAttribute('src');
    old.replaceWith(audio);
    audio.volume = Number(volume.value);
    audio.muted = false;
    const controller = new AbortController();
    const attempt = {audio, controller, timer: null};
    active = attempt;
    const current = () => active === attempt;
    const on = (e, fn) => audio.addEventListener(e, () => { if (current()) fn(); }, {signal: controller.signal});
    const fail = () => { if (current()) { dispose(); update('error', 'Could not play stream. Try again.'); } };
    on('playing', () => { clearTimeout(attempt.timer); update('playing', 'Playing on this device'); });
    on('waiting', () => update('buffering', 'Buffering…'));
    on('stalled', () => update('buffering', 'Waiting for stream…'));
    on('error', fail);
    on('ended', () => { dispose(); update('paused', 'Stream ended'); });
    update('connecting', 'Connecting…');
    attempt.timer = setTimeout(fail, 15000);
    try { audio.src = selected.stream; Promise.resolve(audio.play()).catch(fail); }
    catch (_) { fail(); }
  };
  const choose = station => {
    // The user's tile or fallback select gesture is enough to start playback.
    if (station === selected && isActive()) return;
    if (!station) {
      dispose();
      setSelection(null);
      update('idle', 'Choose a station');
      return;
    }
    setSelection(station);
    start();
  };
  select.addEventListener('change', () => choose(select.value === '' ? null : stations[Number(select.value)] || null));
  button.addEventListener('click', () => {
    if (isActive()) { dispose(); update('paused', 'Paused'); return; }
    start();
  });
  volume.addEventListener('input', () => { if (active) active.audio.volume = Number(volume.value); });
  fetch(select.dataset.stations, {cache:'no-store'}).then(r => {
    if (!r.ok) throw Error('Station data unavailable');
    return r.json();
  }).then(async data => {
    if (!Array.isArray(data)) throw Error('Invalid station list');
    stations = data.filter(s => s && typeof s.name === 'string' && typeof s.genre === 'string' && typeof s.stream === 'string' && s.stream.startsWith('https://'));
    for (const [i, station] of stations.entries()) {
      const option = document.createElement('option');
      option.value = String(i);
      option.textContent = station.name;
      select.append(option);
    }
    select.disabled = !stations.length;
    update('idle', stations.length ? 'Choose a station' : 'No radio stations available');
    if (await pickerReady) {
      picker = globalThis.HarderBPMStationPicker?.createPicker({stations, selected, onChoose: choose});
      if (picker) {
        select.hidden = true;
        title.hidden = false;
        genre.hidden = false;
        const label = byId('radio-player').querySelector('.player-label');
        if (label?.tagName === 'LABEL') {
          const text = document.createElement('span');
          text.className = 'player-label'; text.textContent = label.textContent;
          label.replaceWith(text);
        }
      }
    }
  }).catch(() => update('error', 'Station list unavailable'));
})();
