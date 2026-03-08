// Idempotent header initialization to enable location (city) suggestions across all pages
(function(){
  const CITY_ENDPOINT = '/api/events/cities';
  let initialized = false;

  function debounce(fn, ms){ let t; return function(...args){ clearTimeout(t); t = setTimeout(()=>fn.apply(this,args), ms); }; }

  async function fetchCities(q){
    if(!q || q.length < 1) return [];
    const bases = [ window.citybeatApiBase || '', '', 'http://localhost:3000', 'http://127.0.0.1:3000' ];
    for(const b of bases){
      try{
        const r = await fetch((b||'') + CITY_ENDPOINT + '?page=1&pageSize=8&q=' + encodeURIComponent(q));
        if(r.ok){ const j = await r.json(); window.citybeatApiBase = b || window.citybeatApiBase || ''; return j.items || []; }
      }catch(e){ /* try next */ }
    }
    return [];
  }

  function ensureLocationSuggestionContainer(searchGroup){
    const locInputWrap = searchGroup.querySelector('.location-input');
    if(!locInputWrap) return null;
    let box = locInputWrap.querySelector('.location-suggestions');
    if(!box){
      box = document.createElement('div');
      box.className = 'location-suggestions';
      box.style.cssText = 'position:absolute;display:none;background:#fff;border:1px solid #e0e0e0;border-radius:8px;box-shadow:0 4px 12px rgba(0,0,0,0.1);max-height:320px;overflow-y:auto;z-index:1000;width:100%;top:calc(100% + 4px);left:0;';
      locInputWrap.style.position = locInputWrap.style.position || 'relative';
      locInputWrap.appendChild(box);
    }
    return box;
  }

  function performSearch(textInput, locInput){
    const q = (textInput && textInput.value || '').trim();
    const loc = (locInput && locInput.value || '').trim();
    const params = new URLSearchParams(); if(q) params.set('q', q); if(loc) params.set('loc', loc);
    const qs = params.toString();
    window.location.href = '/events/index.html' + (qs ? ('?' + qs) : '');
  }

  function wire(){
    if(initialized) return; // guard
    const searchGroup = document.querySelector('.search-group');
    if(!searchGroup) return; // header not yet present
    const textInput = searchGroup.querySelector('.search-input input[type="search"]');
    const searchBtn = searchGroup.querySelector('.search-button');
    const locInput = searchGroup.querySelector('.location-input input[type="text"]');
    const locBox = ensureLocationSuggestionContainer(searchGroup);
    if(!locInput || !locBox){ initialized = true; return; }

    const deb = debounce(async (q)=>{
      const items = await fetchCities(q.trim());
      if(!items.length){ locBox.innerHTML = '<div style="padding:12px;color:#888;text-align:center;">Nu s-au găsit orașe</div>'; locBox.style.display = q ? 'block':'none'; return; }
      locBox.innerHTML = '';
      items.forEach(it=>{
        const row = document.createElement('div');
        row.style.cssText = 'padding:10px 14px;cursor:pointer;display:flex;align-items:center;border-bottom:1px solid #f5f5f5;';
        row.innerHTML = `<div style="flex:1"><div style="font-weight:500;color:#333;">${it.name||''}</div><div style="font-size:12px;color:#888;margin-top:2px;">${it.count||0} evenimente</div></div>`;
        row.addEventListener('click', ()=>{ locInput.value = it.name || ''; locBox.style.display='none'; performSearch(textInput, locInput); });
        row.addEventListener('mouseover', ()=> row.style.background = '#f6f6f8');
        row.addEventListener('mouseout', ()=> row.style.background = 'transparent');
        locBox.appendChild(row);
      });
      locBox.style.display = 'block';
    }, 250);

    locInput.addEventListener('input', ev=> deb(ev.target.value));
    locInput.addEventListener('focus', ev=> { if(ev.target.value.trim()) deb(ev.target.value.trim()); });
    locInput.addEventListener('keydown', ev=>{ if(ev.key==='Enter'){ ev.preventDefault(); locBox.style.display='none'; performSearch(textInput, locInput); } if(ev.key==='Escape'){ locBox.style.display='none'; } });

    if(searchBtn) searchBtn.addEventListener('click', ()=> performSearch(textInput, locInput));
    if(textInput) textInput.addEventListener('keydown', ev=>{ if(ev.key==='Enter'){ ev.preventDefault(); performSearch(textInput, locInput); } });

    document.addEventListener('click', ev=>{ if(!searchGroup.contains(ev.target)) locBox.style.display='none'; });

    initialized = true;
    window.reinitCityBeatHeader = ()=>{ initialized=false; wire(); };
  }

  function waitForHeader(){
    if(document.querySelector('.navbar')) { wire(); return; }
    const obs = new MutationObserver(()=>{ if(document.querySelector('.navbar')){ wire(); obs.disconnect(); }});
    obs.observe(document.body,{childList:true,subtree:true});
  }

  waitForHeader();
})();
