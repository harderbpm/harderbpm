/* V2 event maps: local, privacy-friendly, progressive enhancement. */
(() => {
  if (globalThis.HarderBPMEventMapsLoaded) return;
  globalThis.HarderBPMEventMapsLoaded = true;
  const src = document.currentScript?.src;
  if (!src) return;
  const base = new URL('./', src);
  const SVG_NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attributes = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [name,value] of Object.entries(attributes)) node.setAttribute(name, String(value));
    return node;
  }
  function html(tag, className, value) {
    const node = document.createElement(tag); node.className = className; node.textContent = value; return node;
  }
  function slugFrom(href) {
    if (!href) return '';
    try {const u = new URL(href,location.href); return u.pathname.split('/').filter(Boolean).pop() || '';} catch {return '';}
  }
  function eventId(tile) {
    const card = tile.closest('.calendar-card');
    if (card) return card.dataset.eventId || slugFrom(card.querySelector('h4 a')?.getAttribute('href'));
    if (tile.closest('.detail-art')) return slugFrom(document.querySelector('link[rel="canonical"]')?.getAttribute('href') || location.href);
    return '';
  }
  function addPin(image, x, y) {
    const group = svg('g', {transform:'translate(' + x + ' ' + y + ')'});
    const pin = svg('path', {d:'M0 0 C-3 -7 -16 -12 -16 -21 A16 16 0 1 1 16 -21 C16 -12 3 -7 0 0Z',fill:'#161616',stroke:'#ffda00','stroke-width':'2.3'});
    const fallback = svg('circle',{cx:'0',cy:'-21',r:'7',fill:'#ffda00'});
    const mascot = svg('image',{x:'-14.5',y:'-35.5',width:'29',height:'29',preserveAspectRatio:'xMidYMid meet'});
    mascot.addEventListener('load', () => fallback.remove(), {once:true});
    mascot.addEventListener('error', () => mascot.remove(), {once:true});
    mascot.setAttribute('href',new URL('maps/bumpy-pin.png',base).href);
    group.append(pin,fallback,mascot); image.append(group);
  }
  function renderTile(tile, event, data) {
    if (!event || tile.querySelector('img') || tile.classList.contains('has-event-map')) return false;
    const country = data.countries?.[event.country];
    if (!country || typeof country.path !== 'string' || !/^[MLZ\d .-]+$/.test(country.path)) return false;
    const locationData = event.city ? data.cities?.[event.country]?.[event.city] : null;
    const verified = !!locationData && Number.isFinite(locationData.x) && Number.isFinite(locationData.y) &&
      locationData.x >= 0 && locationData.x <= 240 && locationData.y >= 10 && locationData.y <= 200;
    const label = country.scope || country.name;
    const city = event.city || '';
    const graphic = svg('svg',{viewBox:'0 -8 240 206',preserveAspectRatio:'xMidYMid meet','aria-hidden':'true',focusable:'false'});
    graphic.classList.add('event-map-graphic');
    const outline = svg('path',{d:country.path,'fill-rule':'evenodd',fill:'#d9a900',stroke:'#ffdd33','stroke-width':'1.4','stroke-linejoin':'round'});
    graphic.append(outline);
    if (verified) addPin(graphic,locationData.x,locationData.y);
    const wrapper = html('div','event-map','');
    wrapper.setAttribute('role','img');
    wrapper.setAttribute('aria-label',verified ? 'Map of ' + label + ', approximate city location of ' + city : 'Map of ' + label + '; event location not mapped');
    wrapper.append(html('span','map-country-label',country.name === 'United States of America' ? 'United States' : country.name === 'Czech Republic' ? 'Czechia' : country.name),graphic,html('span','map-location-label',verified ? city : 'Location not mapped'));
    wrapper.title = (country.scope ? country.scope + ' • ' : '') + (verified ? 'Approximate city location • Map: Natural Earth • Location: GeoNames (CC BY 4.0)' : 'Map: Natural Earth • City coordinates not verified');
    tile.classList.add('has-event-map');
    tile.append(wrapper);
    return true;
  }
  async function load(url) {
    const response = await fetch(url);
    if (!response.ok) throw Error('Map data unavailable');
    return response.json();
  }
  async function enhance() {
    // All map data and marker artwork are served on HarderBPM, no external map API or visitor tracking.
    const main = document.querySelector('main');
    if (!main) return;
    try {
      const maps = await load(new URL('maps/map-data.json',base).href);
      if (!maps || maps.version !== 1) return;
      // Existing generated pages use event IDs. Newly generated pages carry the country/city attributes.
      let events = null, eventLoad = null;
      let pending = false;
      async function decorate() {
        pending = false;
        const tiles = [...main.querySelectorAll('.card-art')].filter(tile=>!tile.querySelector('img')&&!tile.classList.contains('has-event-map'));
        if (!tiles.length) return;
        if (tiles.some(tile=>!tile.dataset.mapCountry) && !events) {
          if (!eventLoad) eventLoad = load(new URL('events.json',base).href);
          const records = await eventLoad;
          if (!Array.isArray(records)) return;
          events = new Map(records.map(event=>[event.id,event]));
        }
        let rendered = 0;
        for (const tile of tiles) {
          const event = tile.dataset.mapCountry ? {country:tile.dataset.mapCountry,city:tile.dataset.mapCity} : events?.get(eventId(tile));
          if (renderTile(tile,event,maps)) rendered++;
        }
        if (rendered && !document.querySelector('.map-attribution')) {
          const note = html('p','map-attribution','Maps: ');
          const a = html('a','','Natural Earth');a.href='https://www.naturalearthdata.com/';a.rel='noopener';
          const b = html('a','','GeoNames (CC BY 4.0)');b.href='https://www.geonames.org/';b.rel='noopener';
          note.append(a,document.createTextNode(' • approximate city coordinates: '),b,document.createTextNode('. Not a navigation map.'));
          main.append(note);
        }
      }
      function schedule() {
        if (pending) return;
        pending = true;
        queueMicrotask(() => {void decorate().catch(()=>{pending=false;});});
      }
      // Calendar filters detach/reinsert cards; late-added cards need the same enhancement.
      // Only unenhanced tiles are visited, so the observer's own additions cannot loop.
      if (typeof MutationObserver === 'function') {
        const observer = new MutationObserver(schedule);
        observer.observe(main,{childList:true,subtree:true});
      }
      schedule();
    } catch (error) {
      // If local data could not be loaded, retain the original card artwork.
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',enhance,{once:true});
  else void enhance();
})();
