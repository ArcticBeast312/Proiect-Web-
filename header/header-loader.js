(function(){
  try{
    if(document.querySelector('.navbar')) return; // header already present
    fetch('/header/header.html').then(r=>r.text()).then(html=>{
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      // move first child (expected <nav>) to body top
      const nav = tmp.firstElementChild;
      if(nav){ document.body.insertBefore(nav, document.body.firstChild); }
      // execute inline scripts
      const scripts = tmp.querySelectorAll('script');
      scripts.forEach(s=>{
        const ns = document.createElement('script');
        if(s.src){ ns.src = s.src; ns.async = false; document.head.appendChild(ns); }
        else { ns.textContent = s.textContent; document.head.appendChild(ns); }
      });
    }).catch(e=>console.warn('header-loader fetch failed', e));
  }catch(e){ console.warn('header-loader error', e); }
})();