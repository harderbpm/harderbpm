/* Filters operate on pre-rendered static HTML. No network request is required. */
(() => {
  if(globalThis.HarderBPMCalendar)return;
  let mountedForm=null,timer=null;
  function unmount(){if(timer!==null)clearInterval(timer);timer=null;mountedForm=null;}
  function mount(){
  const form=document.querySelector('#event-filters');
  if(!form || form===mountedForm)return;
  unmount();mountedForm=form;

  const cards=[...document.querySelectorAll('.calendar-card[data-event-id]')];
  const byId=id=>document.getElementById(id);
  const localToday=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  const normalize=s=>s.toLocaleLowerCase('en').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
  const selects=['genre','country','continent','month','year','type','sort'];
  const defaultYear=byId('filter-year').value;
  const genreSelect=byId('filter-genre');
  for(const name of ['Hardstyle','Rawstyle','Euphoric Hardstyle','Hardstyle Classics','Hardcore','Mainstream Hardcore','Early Hardcore','Millennium Hardcore','Uptempo','Frenchcore','Terror','Speedcore','Industrial Hardcore','Crossbreed','Hard Dance','Hard Techno','Other Harder Styles']){
    if(![...genreSelect.options].some(o=>o.value===name)){const o=document.createElement('option');o.value=name;o.textContent=name;genreSelect.append(o);}
  }
  const params=new URLSearchParams(location.search);
  for(const key of selects){const el=byId('filter-'+key);if(params.has(key)&&[...el.options].some(o=>o.value===params.get(key)))el.value=params.get(key)}
  if(params.has('q'))byId('filter-search').value=params.get('q');
  function timePeriodMatches(start,end,year,month){
    if(!year&&!month)return true;
    const years=year?[Number(year)]:Array.from({length:Number(end.slice(0,4))-Number(start.slice(0,4))+1},(_,i)=>Number(start.slice(0,4))+i);
    for(const y of years){
      const first=year&&!month?y+'-01-01':y+'-'+String(month||1).padStart(2,'0')+'-01';
      const last=month?y+'-'+String(month).padStart(2,'0')+'-'+String(new Date(y,Number(month),0).getDate()).padStart(2,'0'):y+'-12-31';
      if(start<=last&&end>=first)return true;
    }
    return false;
  }
  function status(card,today){
    const original=card.dataset.status;
    return ['Cancelled','Postponed'].includes(original)?original:(card.dataset.end<today?'Past':original);
  }
  function isPast(card,today){return card.dataset.end<today&&card.dataset.status!=='Postponed'||card.dataset.status==='Past'}
  function currentSpotlight(today) {
    return cards.filter(card=>card.dataset.featured==='true'&&!isPast(card,today)&&['Upcoming','Sold Out'].includes(card.dataset.status))
      .sort((a,b)=>a.dataset.start.localeCompare(b.dataset.start)||a.dataset.name.localeCompare(b.dataset.name,'en',{sensitivity:'base'})||a.dataset.eventId.localeCompare(b.dataset.eventId))[0]||null;
  }
  function render(){
    const today=localToday(), v=Object.fromEntries(selects.map(k=>[k,byId('filter-'+k).value]));
    const query=normalize(byId('filter-search').value.trim());
    const filtered=cards.filter(card=>{
      const d=card.dataset;
      return (!v.genre||JSON.parse(d.genres).includes(v.genre))&&(!v.country||d.country===v.country)&&(!v.continent||d.continent===v.continent)&&(!v.type||d.type===v.type)&&timePeriodMatches(d.start,d.end,v.year,v.month)&&(!query||normalize(d.search).includes(query));
    });
    filtered.sort((a,b)=>v.sort==='name'?a.dataset.name.localeCompare(b.dataset.name,'en',{sensitivity:'base'})||a.dataset.start.localeCompare(b.dataset.start):a.dataset.start.localeCompare(b.dataset.start)||a.dataset.name.localeCompare(b.dataset.name,'en',{sensitivity:'base'}));
    const spotlight=currentSpotlight(today);
    for(const c of cards){c.classList.remove('featured-spotlight');c.remove();}
    for(const k of ['featured','upcoming','past']){const body=byId(k+'-groups');body.replaceChildren();byId(k+'-section').hidden=true}
    const groups={featured:[],upcoming:[],past:[]};
    for(const card of filtered){
      const newStatus=status(card,today),badge=card.querySelector('.event-status');
      badge.textContent=newStatus;badge.className='event-status '+newStatus.toLowerCase().replaceAll(' ','-');
      const group=isPast(card,today)?'past':card===spotlight?'featured':'upcoming';
      groups[group].push(card);
    }
    for(const [section, items] of Object.entries(groups)){
      if(!items.length)continue;
      const body=byId(section+'-groups');byId(section+'-section').hidden=false;
      if(section==='featured'){items[0].classList.add('featured-spotlight');body.append(items[0]);continue;}
      const buckets=new Map();
      for(const card of items){const key=v.sort==='name'?'':card.dataset.start.slice(0,7);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(card)}
      for(const [period,items] of buckets){
        const wrap=document.createElement('div');wrap.className='month-group';
        if(period){
          const h=document.createElement('h3'), n=document.createElement('span');n.textContent=' ('+items.length+')';h.textContent=months[Number(period.slice(5,7))-1]+' '+period.slice(0,4);h.append(n);wrap.append(h)
        }
        const grid=document.createElement('div');grid.className='calendar-grid';grid.append(...items);wrap.append(grid);body.append(wrap)
      }
    }
    globalThis.HarderBPMAdSlots?.mountCalendar();
    byId('results-count').textContent=filtered.length+' '+(filtered.length===1?'event':'events')+' found';
    byId('empty-results').hidden=filtered.length>0;
    const activeCount=selects.filter(k=>k==='year'?v[k]!==defaultYear:k==='sort'?v[k]!=='date':!!v[k]).length+(query?1:0);
    const counter=byId('filter-active-count');
    if(counter){counter.hidden=activeCount===0;counter.textContent=activeCount?activeCount+' active':'';}

    const next=new URLSearchParams();
    for(const k of selects){if(v[k]&&!(k==='sort'&&v[k]==='date')&&!(k==='year'&&v[k]===defaultYear))next.set(k,v[k]);if(k==='year'&&!v[k])next.set('year','')}
    if(query)next.set('q',byId('filter-search').value.trim());
    const queryString=next.toString();try{history.replaceState(history.state,'',location.pathname+(queryString?'?'+queryString:'')+location.hash);document.dispatchEvent(new Event('harderbpm:routechange'))}catch(_){}
  }
  form.addEventListener('submit',e=>{e.preventDefault();render()});
  form.addEventListener('change',render);
  byId('filter-search').addEventListener('input',render);
  byId('reset-filters').addEventListener('click',()=>{form.reset();render()});
  render();timer=setInterval(()=>{if(mountedForm===form)render();},60000);
  }
  globalThis.HarderBPMCalendar={mount,unmount}; mount();
})();
