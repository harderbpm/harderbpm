/* Shared, V2-only station chooser. Tile clicks request playback directly. */
(() => {
  function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value !== undefined) node.textContent = value;
    return node;
  }

  function createPicker({stations, onChoose, selected = null, statusFor = null}) {
    const player = document.getElementById('radio-player');
    const controls = player?.querySelector('.player-controls');
    if (!controls || !stations.length || typeof onChoose !== 'function') return null;
    const dialog = element('dialog', 'station-picker');
    // Keep the existing native select/Listen live controls as fallback.
    if (typeof dialog.showModal !== 'function') return null;
    let current = selected;
    let genre = '';
    let query = '';
    const supported = ['Hardstyle','Rawstyle','Euphoric Hardstyle','Hardstyle Classics','Hardcore','Mainstream Hardcore','Early Hardcore','Millennium Hardcore','Uptempo','Frenchcore','Terror','Speedcore','Industrial Hardcore','Crossbreed','Hard Dance','Hard Techno','Other Harder Styles'];
    const matchesGenre = (station, name) => !name || station.genre === name ||
      (Array.isArray(station.genres) && station.genres.includes(name)) ||
      new RegExp('(^|[^\\w-])' + name + '(?=$|[^\\w-])','i').test(station.description || '');
    const matchesQuery = station => !query || [station.name,station.genre,...(station.genres || []),station.description,station.countryName].filter(Boolean).join(' ').toLowerCase().includes(query);
    const trigger = element('button', 'station-picker-trigger');
    trigger.id = 'station-picker-trigger';
    trigger.type = 'button';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', 'station-picker');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.append(element('span', 'station-picker-trigger-icon', '▦'), element('span', '', 'Stations'));
    trigger.firstElementChild.setAttribute('aria-hidden', 'true');
    trigger.setAttribute('aria-label', 'Choose a station');
    controls.prepend(trigger);

    dialog.id = 'station-picker';
    dialog.setAttribute('aria-labelledby', 'station-picker-title');
    dialog.setAttribute('aria-describedby', 'station-picker-description');
    const header = element('div', 'station-picker-header');
    const heading = element('div', 'station-picker-heading');
    const title = element('h2', '', 'Choose a station');
    title.id = 'station-picker-title';
    const subtitle = element('p', '', 'Select a station to listen live.');
    subtitle.id = 'station-picker-description';
    heading.append(title, subtitle);
    const close = element('button', 'station-picker-close', '×');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close station chooser');
    close.autofocus = true;
    header.append(heading, close);

    const search = element('input', 'station-picker-search');
    search.type = 'search'; search.placeholder = 'Search stations or genres';
    search.setAttribute('aria-label','Search stations or genres');
    search.addEventListener('input', () => {query = search.value.trim().toLowerCase();renderTiles();grid.scrollTop=0;});
    const filter = element('div', 'station-picker-filters');
    filter.setAttribute('role', 'group');
    filter.setAttribute('aria-label', 'Filter stations by genre');
    const result = element('p', 'station-picker-count');
    result.setAttribute('role', 'status');
    result.setAttribute('aria-live', 'polite');
    const grid = element('div', 'station-picker-grid');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'Radio stations');
    const genres = ['',...supported.filter(name => stations.some(station => matchesGenre(station,name)))];
    for (const name of genres) {
      const chip = element('button', 'station-picker-chip', name || 'All');
      chip.type = 'button';
      chip.dataset.pickerGenre = name;
      chip.setAttribute('aria-pressed', String(name === genre));
      chip.addEventListener('click', () => {
        genre = name;
        filter.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.pickerGenre === genre)));
        renderTiles();
      });
      filter.append(chip);
    }
    const grip = element('div', 'station-picker-grip');
    grip.setAttribute('aria-hidden', 'true');
    dialog.append(grip, header, search, filter, result, grid);
    document.body.append(dialog);

    const same = (left, right) => !!left && !!right && left.name === right.name;
    function assignSelection() {
      trigger.setAttribute('aria-label', current ? 'Change station' : 'Choose a station');
      grid.querySelectorAll('.station-picker-tile').forEach(tile => {
        const station = stations[Number(tile.dataset.pickerIndex)];
        const active = same(station, current);
        tile.setAttribute('aria-pressed', String(active));
        tile.querySelector('.station-picker-check').hidden = !active;
      });
    }
    function updateTileMonitor(tile, station) {
      let indicator = tile.querySelector('.station-picker-monitor');
      const status = statusFor ? statusFor(station) : null;
      if (!['online', 'unstable', 'offline'].includes(status)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(station.lastVerified || '') || station.linkVerification !== 'https-audio-head') {indicator?.remove();return;}
        if (!indicator) {indicator=element('span','station-picker-monitor');tile.append(indicator);}
        indicator.className='station-picker-monitor';
        indicator.textContent='Link checked: '+station.lastVerified;
        return;
      }
      if (!indicator) {
        indicator = element('span', 'station-picker-monitor');
        tile.append(indicator);
      }
      indicator.className = 'station-picker-monitor ' + status;
      indicator.textContent = 'Monitor: ' + status;
    }
    function renderTiles() {
      grid.replaceChildren();
      const shown = stations.filter(station => matchesGenre(station,genre) && matchesQuery(station));
      result.textContent = `${shown.length} ${shown.length === 1 ? 'station' : 'stations'}`;
      if (!shown.length) grid.append(element('p','station-picker-empty','No matching stations. Try another search or genre.'));
      for (const station of shown) {
        const tile = element('button', 'station-picker-tile');
        tile.type = 'button';
        tile.dataset.pickerIndex = String(stations.indexOf(station));
        // Original neutral equalizer symbol, not a purported broadcaster logo.
        const icon = element('span', 'station-picker-wave');
        icon.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < 5; i++) icon.append(element('span'));
        const check = element('span', 'station-picker-check', '✓');
        check.setAttribute('aria-hidden', 'true');
        tile.append(icon, element('strong', 'station-picker-name', station.name), element('span', 'station-picker-genre', (station.genre || 'Radio')+(genre && station.genre !== genre ? ' • also '+genre : '')), check);
        updateTileMonitor(tile, station);
        tile.addEventListener('click', () => {
          // Synchronous dispatch preserves the user gesture for audio playback.
          // The player handles already-playing stations, pause, and retries.
          onChoose(station);
          current = station;
          assignSelection();
          dialog.close();
        });
        grid.append(tile);
      }
      assignSelection();
    }
    function sizeToPlayer() {
      const height = Math.ceil(player.getBoundingClientRect().height);
      if (height > 0) {
        document.body.style.setProperty('--picker-bar-height', height + 'px');
        dialog.style.setProperty('--picker-bar-offset', height + 'px');
      }
    }
    trigger.addEventListener('click', () => {
      if (dialog.open) return;
      genre = ''; query=''; search.value='';
      filter.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.pickerGenre === genre)));
      renderTiles();
      grid.scrollTop = 0;
      sizeToPlayer();
      dialog.showModal();
      trigger.setAttribute('aria-expanded', 'true');
      close.focus();
    });
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      trigger.setAttribute('aria-expanded', 'false');
      trigger.focus();
    });
    dialog.addEventListener('click', event => {
      const {left, top, right, bottom} = dialog.getBoundingClientRect();
      if (event.target === dialog && (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom)) dialog.close();
    });
    player.classList.add('has-station-picker');
    sizeToPlayer();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(sizeToPlayer);
      observer.observe(player);
    }
    renderTiles();
    return {
      setSelected(station) { current = station; assignSelection(); },
      refreshStatus() {
        grid.querySelectorAll('.station-picker-tile').forEach(tile => updateTileMonitor(tile, stations[Number(tile.dataset.pickerIndex)]));
      }
    };
  }
  globalThis.HarderBPMStationPicker = {createPicker};
})();
