/* Static catalogue only. Anonymous thumbnail image requests; no video embeds, third-party scripts, audio or analytics. */
(() => {
  if (globalThis.HarderBPMSets) return;
  let active;
  const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  function unmount() { active?.abort(); active = null; }
  function mount() {
    unmount();
    const page=document.querySelector('.sets-page');
    if (!page) return;
    active=new AbortController();
    const signal=active.signal;
    for(const img of page.querySelectorAll('.sets-art img')) {
      const unavailable=()=>{img.hidden=true;};
      img.addEventListener('error', unavailable, {signal});
      if(img.complete && !img.naturalWidth) unavailable();
    }
    const search=page.querySelector('#sets-search'), artist=page.querySelector('#sets-artist'), sort=page.querySelector('#sets-sort');
    const groups=[...page.querySelectorAll('[data-set-group]')];
    const chips=[...page.querySelectorAll('[data-set-filter]')];
    const count=page.querySelector('#sets-count'), empty=page.querySelector('#sets-empty');
    const query=new URLSearchParams(location.search);
    let genre=chips.find(c=>c.dataset.setFilter.toLowerCase()===String(query.get('genre')||'').toLowerCase())?.dataset.setFilter||'';
    search.value=query.get('q')||'';
    const initialArtist=query.get('dj')||'';
    if([...artist.options].some(o=>o.value===initialArtist)) artist.value=initialArtist;
    sort.value=query.get('sort')==='artist'?'artist':'latest';
    function render(updateUrl=true) {
      const words=normalize(search.value).split(/\s+/).filter(Boolean);
      let total=0;
      for(const group of groups) {
        const grid=group.querySelector('.sets-grid');
        const items=[...grid.querySelectorAll('.sets-card')];
        items.sort((a,b)=>sort.value==='artist' ? a.dataset.artistSort.localeCompare(b.dataset.artistSort,'en',{sensitivity:'base'}) || b.dataset.published.localeCompare(a.dataset.published) : b.dataset.published.localeCompare(a.dataset.published) || a.dataset.artistSort.localeCompare(b.dataset.artistSort));
        let shown=0;
        for(const card of items) {
          const names=JSON.parse(card.dataset.artists);
          const matches=(!genre || genre===card.dataset.genre) && (!artist.value || names.includes(artist.value)) && words.every(word=>normalize(card.dataset.search).includes(word));
          card.hidden=!matches;
          if(matches) shown++;
          grid.append(card);
        }
        group.hidden=shown===0;
        group.querySelector('.sets-group-count').textContent='('+shown+')';
        total+=shown;
      }
      for(const chip of chips) {const selected=chip.dataset.setFilter===genre;chip.classList.toggle('active',selected);chip.setAttribute('aria-pressed',String(selected));}
      count.textContent=total===1?'1 set found':total+' sets found';
      empty.hidden=total!==0;
      if(updateUrl) {
        const url=new URL(location.href);
        for(const [key,value] of [['genre',genre],['q',search.value.trim()],['dj',artist.value],['sort',sort.value==='artist'?'artist':'']]) {if(value)url.searchParams.set(key,value);else url.searchParams.delete(key);}
        if(url.href!==location.href) {
          history.replaceState(history.state,'',url.href);
          document.dispatchEvent(new Event('harderbpm:routechange'));
        }
      }
    }
    function reset() {genre='';search.value='';artist.value='';sort.value='latest';render();}
    for(const chip of chips) chip.addEventListener('click',()=>{genre=chip.dataset.setFilter;render();},{signal});
    search.addEventListener('input',()=>render(),{signal});
    artist.addEventListener('change',()=>render(),{signal});
    sort.addEventListener('change',()=>render(),{signal});
    page.querySelector('#sets-reset').addEventListener('click',reset,{signal});
    page.querySelector('#sets-empty-reset').addEventListener('click',reset,{signal});
    render(false);
  }
  globalThis.HarderBPMSets={mount,unmount};
})();
