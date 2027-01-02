/* HarderBPM advertising inventory: six approved placements, preview only.
   This module never loads a provider, tracks visitors, or renders advertisements on production. */
(() => {
  if (globalThis.HarderBPMAdSlots) return;
  const previewHosts = new Set(['homepage-v2.harderbpm.pages.dev','localhost','127.0.0.1']);
  const isPreview = () => {
    try {const host = new URL(location.href).hostname; return previewHosts.has(host);}
    catch {return false;}
  };
  // Central inventory. Future provider activation requires a separate integration/release.
  // "reserved" is the optional secondary home premium placement; it is not an active ad.
  const slots = Object.freeze({
    'home-radio': {format:'rectangle',preview:true},
    'home-premium': {format:'banner',preview:true,reserved:true},
    'events-calendar': {format:'banner',preview:true},
    'genres-directory': {format:'banner',preview:true},
    'genre-detail': {format:'banner',preview:true},
    'event-detail': {format:'banner',preview:true}
  });
  const available = id => isPreview() && slots[id]?.preview === true;
  const mobile = () => typeof globalThis.matchMedia === 'function'
    ? globalThis.matchMedia('(max-width: 700px)').matches
    : (Number(globalThis.innerWidth) || 1280) <= 700;
  const make = id => {
    const cfg = slots[id];
    const slot = document.createElement('aside');
    slot.className = 'ad-slot ad-slot-'+cfg.format+(cfg.reserved?' ad-slot-reserved':'');
    slot.dataset.adSlot = id;
    slot.dataset.adMode = 'preview';
    slot.setAttribute('aria-label','Advertisements (layout preview)');
    const label = document.createElement('p');
    label.className = 'ad-slot-label'; label.textContent = 'Advertisements';
    const body = document.createElement('div'); body.className = 'ad-slot-placeholder';
    const title = document.createElement('strong');
    title.textContent = cfg.reserved ? 'Premium banner' : cfg.format==='rectangle' ? 'Responsive display ad' : 'Responsive banner';
    const note = document.createElement('span');
    note.textContent = cfg.reserved ? 'Optional direct sponsorship • reserved' : cfg.format==='rectangle' ? '300 × 250 example size' : 'AdSense or direct sponsorship';
    const preview = document.createElement('small'); preview.textContent = 'Layout preview • no active advert';
    body.append(title,note,preview); slot.append(label,body);
    return slot;
  };
  const existing = (root,id) => root?.querySelector('[data-ad-slot="'+id+'"]') || null;
  function place(anchor,id,side='after',root=anchor?.parentElement) {
    if (!root || !available(id) || !anchor) return null;
    const slot=existing(root,id)||make(id);
    if (side==='after') {if(anchor.nextElementSibling!==slot)anchor.after(slot);}
    else if (anchor.previousElementSibling!==slot)anchor.before(slot);
    return slot;
  }
  function radioLimit(list,cards,filtered=false) {
    const id='home-radio';
    if (!available(id) || filtered || !list.closest('main#page-content #live-radio') || cards.length<6) {
      existing(list,id)?.remove(); return 6;
    }
    const limit=mobile()?4:5;
    place(cards[limit-1],id,'after',list);
    return limit;
  }
  function mountCalendar() {
    const groups = document.querySelector('#upcoming-groups');
    if (!groups) return;
    const id='events-calendar', cards=[...groups.querySelectorAll('.calendar-card[data-event-id]')];
    if (!available(id)||cards.length<=6) {existing(groups,id)?.remove();return;}
    // Count only upcoming event cards: spotlight, archive, and advertisements are excluded.
    // Reinsert the inert preview after calendar filtering/regrouping. No ad requests ever occur.
    place(cards[5],id,'after',groups);
  }
  function mountPage() {
    const main=document.querySelector('main');
    if (!main || !isPreview()) return;
    if (main.matches('#page-content') && main.querySelector('#genres')) {
      place(main.querySelector('#upcoming-events'),'home-premium','before',main);
    }
    if (main.matches('.genre-index')) {
      const directory=main.querySelector('.genre-directory');
      const cards=directory?[...directory.querySelectorAll('.genre-directory-card')]:[];
      if (cards.length>6) place(cards[5],'genres-directory','after',directory);
    }
    if (main.matches('.genre-detail')) {
      const release=main.querySelector('section[aria-labelledby="releases-heading"]');
      const editorialCount=main.querySelectorAll('.station-card, .calendar-card, .release-card').length;
      // Do not display ads on nearly empty genre pages.
      if (editorialCount>=3) place(release,'genre-detail','before',main);
    }
    if (main.matches('.event-detail') && main.querySelector('.detail-main')) {
      place(main.querySelector('.related'),'event-detail','before',main);
    }
    mountCalendar();
  }
  globalThis.HarderBPMAdSlots={isPreview,mobile,radioLimit,mountPage,mountCalendar};
})();
/* V2 shared radio shell. The player and audio node stay mounted across internal navigation. */
(() => {
  if (globalThis.HarderBPMRadio) return;
  const byId = id => document.getElementById(id);
  const textElement = (tag, cls, value) => {
    const node = document.createElement(tag); if (cls) node.className = cls;
    if (value !== undefined) node.textContent = value; return node;
  };
  // Privacy is also a valid direct-entry page. Create its player without touching page content.
  if (!byId('radio-player')) {
    const shell = textElement('div','radio-player');
    shell.id = 'radio-player';
    shell.innerHTML = '<div class="player-container"><div class="player-station"><div class="player-artwork" id="player-artwork">BPM</div><div class="player-station-info" aria-live="polite"><span class="player-label">RADIO PLAYER</span><strong id="player-station-name">Select a station</strong><span id="player-station-genre">HarderBPM Radio</span><span id="player-state">Choose a station to listen</span></div></div><div class="player-controls"><button id="player-button" class="player-play-button" type="button" aria-label="Play radio" disabled>▶</button></div><div class="player-volume"><label for="volume-slider">Volume</label><input id="volume-slider" type="range" min="0" max="1" step=".01" value=".5"></div></div>';
    document.body.append(shell);
  }
  if (!byId('audio-player')) {
    const audio = textElement('audio'); audio.id = 'audio-player'; audio.preload = 'none'; document.body.append(audio);
  }
  const player = byId('radio-player'), playerButton = byId('player-button'), volume = byId('volume-slider');
  const playerState = byId('player-state'), playerInfo = player.querySelector('.player-station-info');
  let select = byId('radio-select'), title = byId('player-station-name'), genre = byId('player-station-genre'), report = byId('player-report');
  if (!select) {
    select = textElement('select', 'radio-select');
    select.id = 'radio-select'; select.setAttribute('aria-label','Radio station');
    const option = textElement('option','', 'Select a station'); option.value = ''; select.append(option);
    select.disabled = true; playerState.before(select);
  }
  if (!title) {title = textElement('strong','', 'Select a station'); title.id = 'player-station-name'; select.before(title);}
  if (!genre) {genre = textElement('span','', 'HarderBPM Radio'); genre.id = 'player-station-genre'; select.before(genre);}
  if (!report) {report = textElement('button','station-report','⚑ Report a problem'); report.id = 'player-report'; report.type='button'; report.disabled=true; report.dataset.reportStation=''; playerInfo.append(report);}
  const label = player.querySelector('.player-label');
  if (label?.tagName === 'LABEL') {
    const span = textElement('span','player-label',label.textContent); label.replaceWith(span);
  }
  const statusEndpoint = '/V2/api/station-status';
  const warningLabel = '⚠ Reported issues';
  const popularityEndpoint = '/V2/api/station-popularity';
  const PAGE_SIZE = 6;
  // Editorial picks are separate from popularity and never sold placements.
  const editorialPicks = ['Hardcore Power Radio','Real Hardstyle Radio','HardBase.FM','Frenchcore Radio','Terrorpiet 1 Radio'];
  const countedStations = new Set();
  let popularNames = [], expandedStations = false;
  const selectedWarning = textElement('span','player-reported-issues',warningLabel);
  selectedWarning.hidden = true; playerState.after(selectedWarning);
  let stations = [], reportedIssues = new Set(), filter = '', selected = null, active = null, state = 'idle', picker = null;
  let ready = false, stationsFailed = false;
  const readyCallbacks = new Set(), selectionCallbacks = new Set();
  const notify = (callbacks, value) => callbacks.forEach(callback => {
    try { callback(value); } catch (error) { console.error('HarderBPM callback failed',error); }
  });
  const api = {
    getSelected: () => selected,
    getStations: () => stations.slice(),
    onSelectionChange(callback) {selectionCallbacks.add(callback); return () => selectionCallbacks.delete(callback);},
    onReady(callback) { if (ready) callback(api); else readyCallbacks.add(callback); return () => readyCallbacks.delete(callback); },
    selectWithoutPlayback(station) {
      // Only a valid catalog entry may be restored, and never replace a listener's playing station.
      if (isActive()) return false;
      const desired = stations.find(item => item.name === (typeof station === 'string' ? station : station?.name));
      if (!desired) return false;
      setSelectedStation(desired); updatePlayer('idle','Ready to play'); return true;
    }
  };
  globalThis.HarderBPMRadio = api;
  function setMenu(open) {
    const button = byId('mobile-menu-button'), nav = byId('main-navigation');
    if (!button || !nav) return;
    nav.classList.toggle('open', open);
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }
  // Delegated listeners are installed once and work with the current page's DOM.
  document.addEventListener('keydown', event => {
    const button = byId('mobile-menu-button');
    if (event.key === 'Escape' && button?.getAttribute('aria-expanded') === 'true') {setMenu(false); button.focus();}
  });
  function mountPage() {
    const menuButton = byId('mobile-menu-button'), navigation = byId('main-navigation');
    // Keep the new directory reachable from existing generated preview pages without regenerating their content.
    if (navigation && typeof location !== 'undefined' && ![...navigation.querySelectorAll('a[href]')].some(a=>new URL(a.getAttribute('href'),location.href).pathname==='/V2/sets/')) {
      const link=textElement('a','nav-link','Sets');link.href='/V2/sets/';navigation.append(link);
    }
    const foot=document.querySelector('.footer-links');
    if (foot && typeof location !== 'undefined' && ![...foot.querySelectorAll('a[href]')].some(a=>new URL(a.getAttribute('href'),location.href).pathname==='/V2/sets/')) {
      const link=textElement('a','','Sets');link.href='/V2/sets/';foot.append(link);
    }
    menuButton?.addEventListener('click', () => setMenu(menuButton.getAttribute('aria-expanded') !== 'true'));
    navigation?.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setMenu(false)));
    const pageFilter = byId('station-list')?.dataset.stationGenre || '';
    filter = pageFilter; expandedStations = false;
    // Regenerated pages use real genre routes; upgrade older static preview links too.
    if (typeof location !== 'undefined') {
      const known = new Set(['Hardstyle','Rawstyle','Euphoric Hardstyle','Hardstyle Classics','Hardcore','Mainstream Hardcore','Early Hardcore','Millennium Hardcore','Uptempo','Frenchcore','Terror','Speedcore','Industrial Hardcore','Crossbreed','Hard Dance','Hard Techno','Other Harder Styles']);
      document.querySelectorAll('a[href$="#genres"]').forEach(link => {
        const name = link.textContent.trim();
        if (known.has(name) || name.toLowerCase() === 'genres') link.href = new URL('/V2/genres/' + (known.has(name) ? name.toLowerCase().replace(/[^a-z0-9]+/g,'-') + '/' : ''), location.href).href;
      });
    }
    document.querySelectorAll('a[data-genre]').forEach(link => {
      link.addEventListener('click', () => { filter = link.dataset.genre; expandedStations = false; renderStations(); });
    });
    byId('clear-filter')?.addEventListener('click', () => {filter = pageFilter; expandedStations = false; renderStations();});
    document.querySelector('.primary-button')?.addEventListener('click', () => {filter = pageFilter; expandedStations = false; renderStations();});
    const oldLink = document.querySelector('.calendar-footer a[href$="privacy.html"]');
    if (oldLink && typeof location !== 'undefined') oldLink.href = new URL('/V2/privacy.html', location.href).href;
    player.classList.toggle('calendar-player', !!document.querySelector('.calendar-footer'));
    if (ready || stationsFailed) renderStations();
    globalThis.HarderBPMAdSlots.mountPage();
    refreshButtons();
  }
  const stationStatus = station => reportedIssues.has(station.name);
  function updateWarnings() {
    for (const card of document.querySelectorAll('#station-list .station-card')) {
      const station = stations[Number(card.dataset.index)];
      if (station) card.querySelector('.station-status').hidden = !stationStatus(station);
    }
    selectedWarning.hidden = !selected || !stationStatus(selected);
    picker?.refreshStatus();
  }
  const isActive = () => ['playing','connecting','buffering'].includes(state);
  function refreshButtons() {
    document.querySelectorAll('#station-list .station-card').forEach(card => {
      const station = stations[Number(card.dataset.index)];
      if (!station) return;
      const current = station === selected; card.classList.toggle('active', current);
      const button = card.querySelector('button'), stop = current && isActive();
      button.textContent = stop ? 'Pause' : 'Listen live';
      button.setAttribute('aria-label', (stop ? 'Pause ' : 'Listen to ') + station.name);
    });
    picker?.setSelected(selected);
    selectedWarning.hidden = !selected || !stationStatus(selected);
    playerButton.disabled = !selected;
    report.disabled = !selected; report.dataset.reportStation = selected?.name || '';
    playerButton.textContent = isActive() ? '❚❚' : '▶';
    playerButton.setAttribute('aria-label', isActive() ? 'Pause radio' : 'Play radio');
  }
  function updatePlayer(nextState, message) {state = nextState; playerState.textContent = message; refreshButtons();}
  function matchesGenre(station, name) {
    if (!name || station.genre === name || (Array.isArray(station.genres) && station.genres.includes(name))) return true;
    const desc = typeof station.description === 'string' ? station.description : '';
    // Genre names are fixed catalogue labels (letters and spaces).
    return new RegExp('(^|[^\\w-])' + name + '(?=$|[^\\w-])','i').test(desc);
  }
  function highlightOrder(shown) {
    if (!shown.length) return [];
    const ranked = popularNames.map(name=>shown.find(station=>station.name===name)).filter(Boolean);
    const good = shown.filter(station=>station.linkVerification==='https-audio-head');
    const first = ranked[0] || good[0] || shown[0];
    const remaining = shown.filter(station=>station!==first);
    const featured = editorialPicks.map(name=>remaining.find(station=>station.name===name)).find(Boolean)
      || remaining.find(station=>station.linkVerification==='https-audio-head') || remaining[0];
    return [{station:first,highlight:ranked.length?'most-played':'discover'},
      ...(featured?[{station:featured,highlight:'featured'}]:[]),
      ...remaining.filter(station=>station!==featured).map(station=>({station,highlight:''}))];
  }
  function showStationPage(list, toggle) {
    const cards = [...list.querySelectorAll('.station-card')];
    const pageSize = globalThis.HarderBPMAdSlots.radioLimit(list,cards,!!filter) || PAGE_SIZE;
    cards.forEach((card,index)=>{card.hidden = !expandedStations && index>=pageSize;});
    toggle.hidden = cards.length<=pageSize;
    toggle.textContent = expandedStations ? 'Show less' : 'Show more ('+Math.max(0,cards.length-pageSize)+')';
    toggle.setAttribute('aria-expanded',String(expandedStations));
  }
  function bumpyArtNumber(station) {
    if (Number.isInteger(station.bumpyArt) && station.bumpyArt >= 1 && station.bumpyArt <= 15) return station.bumpyArt;
    // Keep an unassigned future station stable across filtering, rankings and revisits.
    let hash=0;
    for (const character of station.name) hash=(Math.imul(hash,31)+character.codePointAt(0))>>>0;
    return hash%15+1;
  }
  function renderStations() {
    const list = byId('station-list'), filterBar = byId('station-filter');
    if (!list) return;
    list.replaceChildren();
    let toggle = list.nextElementSibling;
    if (!toggle?.classList.contains('station-more')) {
      toggle = textElement('button','catalogue-more station-more');toggle.type='button';
      toggle.setAttribute('aria-controls','station-list');list.after(toggle);
      toggle.addEventListener('click',()=>{expandedStations=!expandedStations;showStationPage(list,toggle);});
    }
    toggle.hidden=true;
    if (stationsFailed) {list.append(textElement('p','','Radio stations could not be loaded. Please reload to try again.'));return;}
    const shown = stations.filter(station => matchesGenre(station,filter));
    if (filterBar) filterBar.hidden = !filter;
    const filterLabel = byId('station-filter-label');
    if (filterLabel) filterLabel.textContent = filter ? filter + ' · ' + shown.length + ' stations' : '';
    if (!shown.length) {list.append(textElement('p','genre-empty',filter ? 'No verified ' + filter + ' radio stations in our catalogue yet.' : 'No radio stations in our catalogue yet.'));return;}
    for (const {station,highlight} of highlightOrder(shown)) {
      const card = textElement('article','station-card'); card.dataset.index = String(stations.indexOf(station));
      const button = textElement('button','station-play-button','Listen live'); button.type = 'button';
      button.addEventListener('click', () => toggleStation(station));
      const problem = textElement('button','station-report','⚑ Report a problem'); problem.type = 'button'; problem.dataset.reportStation = station.name;
      const warning = textElement('p','station-status reported',warningLabel);
      warning.hidden = !stationStatus(station);
      const artwork = textElement('div','station-artwork');
      const mascot = textElement('img','station-mascot');
      mascot.src = '/V2/station-art/bumpy-'+String(bumpyArtNumber(station)).padStart(2,'0')+'.webp';
      mascot.alt = ''; // decorative HarderBPM mascot, not a station logo
      mascot.width=300;mascot.height=334;mascot.loading='lazy';mascot.decoding='async';
      artwork.append(mascot);
      if (highlight) {
        card.classList.add('station-highlight',highlight);
        const badge = textElement('span','station-highlight-badge',highlight==='most-played'?'★ Most played':highlight==='featured'?'✦ Featured':'♫ Discover');
        artwork.append(badge);
        if(highlight==='most-played') badge.title='Based on qualified listening starts on HarderBPM';
        if(highlight==='discover') badge.title='Most-played ranking is still collecting listening data';
      }
      const actions = textElement('div','station-actions');actions.append(button,problem);
      card.append(artwork,textElement('h3','',station.name),
        textElement('p','station-genre',station.genre + (filter && station.genre !== filter ? ' • also ' + filter : '')),warning);
      // A scheduled or mixed-format station is not a promise of 24/7 genre-specific playback.
      const genreNote=filter&&station.genreNotes?.[filter];
      if (typeof genreNote==='string' && genreNote) {
        const note=textElement('p','station-genre-note',genreNote);
        const source=station.genreSources?.[filter];
        try {
          const u=new URL(source);
          if(u.protocol==='https:') {
            const link=textElement('a','','Station schedule ↗');
            link.href=u.href;link.target='_blank';link.rel='noopener noreferrer';
            note.append(' ',link);
          }
        } catch {}
        card.append(note);
      }
      card.append(actions);list.append(card);
    }
    showStationPage(list,toggle);
    refreshButtons();
  }
  async function loadPopularity() {
    try {
      const reply=await fetch(popularityEndpoint,{signal:AbortSignal.timeout(6000)});
      if(!reply.ok)return;
      const data=await reply.json();
      if(!Array.isArray(data.ranked))return;
      const incoming=data.ranked.filter(name=>typeof name==='string'&&stations.some(station=>station.name===name));
      if(JSON.stringify(incoming)!==JSON.stringify(popularNames)){popularNames=incoming;renderStations();}
    }catch{ /* No invented popularity on failure. */ }
  }
  function stopListeningTimer(attempt) {clearTimeout(attempt.listenTimer);attempt.listenTimer=null;}
  function beginListeningTimer(attempt,station) {
    if(attempt.listenTimer || countedStations.has(station.name) || Number(volume.value)<=0 || attempt.element.muted) return;
    attempt.listenTimer=setTimeout(()=>{
      attempt.listenTimer=null;
      if(active!==attempt || state!=='playing' || Number(volume.value)<=0 || attempt.element.muted || countedStations.has(station.name))return;
      countedStations.add(station.name);
      void fetch(popularityEndpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({station:station.name}),signal:AbortSignal.timeout(6000)}).catch(()=>{});
    },30000);
    attempt.listenTimer?.unref?.(); // keep synthetic Node tests from waiting on a live session
  }
  function disposeAudio() {
    if (!active) return;
    const previous = active; active = null;
    previous.controller.abort(); clearTimeout(previous.timer); stopListeningTimer(previous);
    previous.element.pause(); previous.element.removeAttribute('src'); previous.element.load();
  }
  function setSelectedStation(station) {
    const changed = selected !== station;
    selected = station;
    title.textContent = station?.name || 'Select a station';
    genre.textContent = station?.genre || 'HarderBPM Radio';
    byId('player-artwork').textContent = station?.shortName || 'BPM';
    select.value = station ? String(stations.indexOf(station)) : '';
    if (changed) notify(selectionCallbacks, station);
  }
  function chooseStation(station) {
    if (station === selected && isActive()) return;
    if (!station) {disposeAudio(); setSelectedStation(null); updatePlayer('idle','Choose a station'); return;}
    startStation(station);
  }
  function startStation(station) {
    disposeAudio(); setSelectedStation(station);
    // New audio node only for an intentional station change/retry, never page navigation.
    const previous = byId('audio-player'), element = previous.cloneNode(false);
    element.removeAttribute('src'); element.preload = 'none'; element.volume = Number(volume.value); element.muted = false;
    previous.replaceWith(element);
    const attempt = {element, controller:new AbortController(), timer:null,listenTimer:null}; active = attempt;
    const current = () => active === attempt;
    const on = (event, fn) => element.addEventListener(event, () => {if(current()) fn();},{signal:attempt.controller.signal});
    const fail = () => {if (!current()) return; disposeAudio(); updatePlayer('error','Could not start stream. Try again.');};
    on('playing', () => {clearTimeout(attempt.timer);updatePlayer('playing','Playing on this device');beginListeningTimer(attempt,station);});
    on('waiting', () => {stopListeningTimer(attempt);updatePlayer('buffering','Buffering…');});
    on('stalled', () => {stopListeningTimer(attempt);updatePlayer('buffering','Waiting for stream…');});
    on('error', fail);
    on('ended', () => {disposeAudio();updatePlayer('paused','Stream ended');});
    updatePlayer('connecting','Connecting…');
    attempt.timer = setTimeout(fail,15000);
    try {element.src = station.stream; Promise.resolve(element.play()).catch(fail);} catch {fail();}
  }
  function toggleStation(station) {
    if (station === selected && isActive()) {disposeAudio();updatePlayer('paused','Paused');}
    else startStation(station);
  }
  playerButton.addEventListener('click', () => {if(selected) toggleStation(selected);});
  volume.addEventListener('input', () => {if(active){active.element.volume = Number(volume.value);if(active.element.volume===0)stopListeningTimer(active);else if(state==='playing'&&selected)beginListeningTimer(active,selected);}});
  select.addEventListener('change', () => chooseStation(select.value === '' ? null : stations[Number(select.value)] || null));
  let lastStatusAttempt = 0, statusInFlight = false, lastStatusSuccess = 0;
  async function loadReportedIssues(force = false) {
    if (statusInFlight || (!force && Date.now() - lastStatusAttempt < 30000)) return;
    if (document.visibilityState === 'hidden') return;
    statusInFlight = true; lastStatusAttempt = Date.now();
    try {
      const response = await fetch(statusEndpoint,{signal:AbortSignal.timeout(6000),cache:force?'reload':'default'});
      if (!response.ok) throw Error('Reports unavailable');
      const data = await response.json();
      if (!Array.isArray(data.reportedIssues)) throw Error('Invalid status response');
      reportedIssues = new Set(data.reportedIssues.filter(name => typeof name === 'string' && stations.some(station => station.name === name)));
      lastStatusSuccess = Date.now();
      updateWarnings();
    } catch {
      // No negative claim from a failed lookup. Never keep stale warnings indefinitely.
      if (Date.now() - lastStatusSuccess >= 5 * 60 * 1000) {
        reportedIssues.clear(); updateWarnings();
      }
    } finally {statusInFlight = false;}
  }
  document.addEventListener('harderbpm:report-received',()=>void loadReportedIssues(true));
  document.addEventListener('visibilitychange',()=>{if(ready)void loadReportedIssues();});
  if (typeof setInterval === 'function') setInterval(()=>{if(ready)void loadReportedIssues();},5*60*1000);
  async function init() {
    try {
      const response = await fetch('/stations.json');
      if(!response.ok) throw Error('Station list unavailable');
      const data = await response.json(); if(!Array.isArray(data)) throw Error('Invalid station list');
      stations = data.filter(s=>s && typeof s.name==='string' && typeof s.genre==='string' && typeof s.stream==='string' && s.stream.startsWith('https://'));
      for(const [i,station] of stations.entries()) {const option=textElement('option','',station.name);option.value=String(i);select.append(option);}
      select.disabled = !stations.length;
      picker = globalThis.HarderBPMStationPicker?.createPicker({stations,selected,onChoose:chooseStation,statusFor:stationStatus}) || null;
      select.hidden = !!picker; title.hidden = !picker; genre.hidden = !picker;
      ready = true; updatePlayer('idle',stations.length?'Choose a station':'No radio stations available');renderStations();
      notify(readyCallbacks,api);readyCallbacks.clear();
      void loadReportedIssues();void loadPopularity();
    } catch {stationsFailed=true;updatePlayer('error','Station list unavailable');renderStations();}
  }

  // Partial navigation progressively enhances normal static hrefs; only page regions are replaced.
  // Never clone, move, replace, pause or call play on the persistent player when navigating.
  function enableNavigation() {
    if (typeof location === 'undefined' || typeof history === 'undefined' || typeof DOMParser !== 'function' || typeof addEventListener !== 'function') return;
    const origin = location.origin;
    const allowed = u => u.origin === origin && /^\/V2(?:\/?|\/(?:index\.html|privacy(?:\.html)?|(?:events|genres|sets)(?:\/?|\/(?:index\.html|[a-z0-9-]+(?:\/?|\/index\.html))))?)$/.test(u.pathname);
    if(!allowed(new URL(location.href))) return;
    let displayedURL = new URL(location.href), request = null, serial = 0, scrollTimer = null;
    const notice = textElement('p','navigation-notice'); notice.hidden = true; notice.setAttribute('role','status');
    document.body.append(notice);
    function saveScroll() {
      if (displayedURL.pathname !== location.pathname || displayedURL.search !== location.search) return;
      try {history.replaceState({...history.state,harderBPM:true,scrollX:globalThis.scrollX||0,scrollY:globalThis.scrollY||0},'',location.href);} catch {}
    }
    try {history.scrollRestoration='manual';saveScroll();} catch {}
    addEventListener('scroll',()=>{clearTimeout(scrollTimer);scrollTimer=setTimeout(saveScroll,120);},{passive:true});
    addEventListener('hashchange',()=> {if(displayedURL.pathname===location.pathname && displayedURL.search===location.search) {displayedURL=new URL(location.href);saveScroll();}});
    document.addEventListener('harderbpm:routechange',()=>{displayedURL=new URL(location.href);saveScroll();});
    const absolute = (value,base) => {try{return new URL(value,base).href;}catch{return value;}};
    // Relative asset URLs on the initial document must keep their original base after pushState.
    for(const node of document.querySelectorAll('link[href]')) node.setAttribute('href',absolute(node.getAttribute('href'),displayedURL));
    const css = new Map([...document.querySelectorAll('link[rel="stylesheet"]')].map(link=>[link.href,Promise.resolve()]));
    function loadCSS(doc,target) {
      const wanted=[...doc.querySelectorAll('link[rel="stylesheet"][href]')].map(link=>absolute(link.getAttribute('href'),target));
      return Promise.all(wanted.filter(href=>new URL(href).origin===origin).map(href=>{
        if (!css.has(href)) css.set(href,new Promise(resolve=>{
          const link=document.createElement('link');link.rel='stylesheet';link.href=href;
          link.onload=resolve; link.onerror=resolve;
          document.head.append(link);setTimeout(resolve,3000);
        }));
        return css.get(href);
      }));
    }
    const scripts=new Map();
    function loadScript(path) {
      if(scripts.has(path))return scripts.get(path);
      const promise=new Promise(resolve=>{
        const script=document.createElement('script');script.src=new URL(path,origin).href;script.onload=()=>resolve(true);script.onerror=()=>resolve(false);
        document.head.append(script);
      });scripts.set(path,promise);return promise;
    }
    // Preference is a separate, optional local module; no third-party tracking.
    void loadScript('/V2/radio-preference.js');
    function mountFeatures() {
      const pageMain=document.querySelector('main');
      if(pageMain?.classList.contains('sets-page')) {
        if(globalThis.HarderBPMSets)globalThis.HarderBPMSets.mount();
        else void loadScript('/V2/sets/sets.js').then(()=>globalThis.HarderBPMSets?.mount());
      }
      if(pageMain?.querySelector('#event-filters')) {
        if(globalThis.HarderBPMCalendar) globalThis.HarderBPMCalendar.mount();
        else void loadScript('/V2/events/calendar.js').then(()=>globalThis.HarderBPMCalendar?.mount());
      }
      if(pageMain?.querySelector('.card-art, #event-filters')) {
        if(globalThis.HarderBPMEventMaps) globalThis.HarderBPMEventMaps.mount();
        else void loadScript('/V2/events/maps.js').then(()=>globalThis.HarderBPMEventMaps?.mount());
      }
    }
    function prepare(doc,target) {
      const pieces=['header','main','footer'].map(tag=>{
        const source=doc.querySelector(tag);if(!source)throw Error('Missing page region');
        for(const node of source.querySelectorAll('script')) node.remove();
        for(const node of source.querySelectorAll('[href],[src]')) for(const attr of ['href','src']) {
          if(node.hasAttribute(attr)) node.setAttribute(attr,absolute(node.getAttribute(attr),target));
        }
        // Older event pages still link to the legacy privacy policy until regenerated.
        const old=source.querySelector('.calendar-footer a[href$="/privacy.html"]');
        if(old) old.href=new URL('/V2/privacy.html',target).href;
        return [tag,document.importNode(source,true)];
      });
      return pieces;
    }
    function metadata(doc,target) {
      document.title=doc.title;
      for(const selector of ['meta[name="description"]','meta[name="robots"]','link[rel="canonical"]','script[type="application/ld+json"]']) {
        document.head.querySelectorAll(selector).forEach(n=>n.remove());
        for(const node of doc.head.querySelectorAll(selector)) {
          const clone=document.importNode(node,true);
          if(clone.hasAttribute('href')) clone.setAttribute('href',absolute(clone.getAttribute('href'),target));
          document.head.append(clone);
        }
      }
    }
    function moveTo(target,fromHistory,position) {
      const move=()=>{
        if(fromHistory && position && Number.isFinite(position.scrollY)) {globalThis.scrollTo?.(position.scrollX||0,position.scrollY);return;}
        let anchor;
        if(target.hash) {try{anchor=byId(decodeURIComponent(target.hash.slice(1)));}catch{}}
        if(anchor){anchor.scrollIntoView?.();return;}
        globalThis.scrollTo?.(0,0);
        if(!fromHistory){const main=document.querySelector('main');if(main){main.setAttribute('tabindex','-1');main.focus?.({preventScroll:true});}}
      };
      if(typeof requestAnimationFrame==='function')requestAnimationFrame(move);else move();
    }
    async function navigate(url,{fromHistory=false,position=null}={}) {
      const token=++serial;
      request?.abort();request=new AbortController();
      notice.hidden=true;
      try {
        const response=await fetch(url.href,{signal:request.signal,headers:{Accept:'text/html'}});
        if(!response.ok)throw Error('Page unavailable');
        const target=new URL(response.url||url.href);
        if(!allowed(target))throw Error('Unexpected page redirect');
        target.hash=url.hash; // fetch strips the fragment
        if(!target.search && url.search)target.search=url.search;
        const doc=new DOMParser().parseFromString(await response.text(),'text/html');
        const expected = /^\/V2\/privacy/.test(target.pathname) ? '.privacy-page'
          : /^\/V2\/genres(?:\/|$)/.test(target.pathname) ? '.genre-page'
          : /^\/V2\/sets(?:\/|$)/.test(target.pathname) ? '.sets-page'
          : /^\/V2\/events(?:\/?|\/index\.html)$/.test(target.pathname) ? '#event-filters'
          : /^\/V2\/events\//.test(target.pathname) ? '.event-detail' : '#page-content';
        if(!doc.title || !doc.querySelector(expected)) throw Error('Unexpected page document');
        const pieces=prepare(doc,target);
        await loadCSS(doc,target);
        if(token!==serial)return;
        // Only now mutate the route. An unsuccessful click keeps the page and audio intact.
        clearTimeout(scrollTimer);
        globalThis.HarderBPMCalendar?.unmount();
        globalThis.HarderBPMSets?.unmount();
        globalThis.HarderBPMEventMaps?.unmount();
        if(!fromHistory) {
          saveScroll();history.pushState({harderBPM:true,scrollX:0,scrollY:0},'',target.href);
        } else if(target.href!==location.href) {
          history.replaceState(position||{},'',target.href);
        }
        displayedURL=new URL(location.href);
        for(const [tag,node] of pieces) document.querySelector(tag)?.replaceWith(node);
        document.body.className=doc.body.className;
        metadata(doc,target);
        mountPage(); mountFeatures();
        request=null;
        moveTo(target,fromHistory,position);
      } catch(error) {
        if(token!==serial || error.name==='AbortError')return;
        if(fromHistory)try{history.replaceState({harderBPM:true},'',displayedURL.href);}catch{}
        request=null;
        notice.textContent='This page could not be loaded. Please try the link again. Your radio stays connected.';
        notice.hidden=false;
      }
    }
    document.addEventListener('click',event=>{
      if(event.defaultPrevented || (event.button!=null && event.button!==0) || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
      const link=event.target.closest?.('a[href]');
      if(!link || (link.target && link.target!=='_self') || link.hasAttribute('download'))return;
      let url;try{url=new URL(link.getAttribute('href'),location.href);}catch{return;}
      if(!allowed(url))return;
      if(url.pathname===location.pathname && url.search===location.search) {
        // Anchor jumps stay native and never touch audio.
        if(request){++serial;request.abort();request=null;}
        displayedURL=new URL(location.href);saveScroll();
        if(url.href===location.href || !url.hash){
          event.preventDefault();
          if(url.href!==location.href){history.pushState({harderBPM:true,scrollX:0,scrollY:0},'',url.href);displayedURL=url;}
          moveTo(url,false,null);
        }
        return;
      }
      event.preventDefault();void navigate(url);
    });
    addEventListener('popstate',event=>{
      const target=new URL(location.href);
      if(!allowed(target))return;
      if(target.pathname===displayedURL.pathname && target.search===displayedURL.search) {++serial;request?.abort();displayedURL=target;moveTo(target,true,event.state);return;}
      void navigate(target,{fromHistory:true,position:event.state});
    });
    mountFeatures();
  }
  // Only react when crossing the mobile breakpoint; keep the same audio and selection.
  let wasMobile=globalThis.HarderBPMAdSlots.mobile();
  globalThis.addEventListener?.('resize',()=>{
    const nowMobile=globalThis.HarderBPMAdSlots.mobile();
    if (wasMobile===nowMobile) return;
    wasMobile=nowMobile;
    const list=byId('station-list'), toggle=list?.nextElementSibling;
    if (globalThis.HarderBPMAdSlots.isPreview() && list && toggle?.classList.contains('station-more'))
      showStationPage(list,toggle);
  });
  mountPage();enableNavigation();void init();
})();
