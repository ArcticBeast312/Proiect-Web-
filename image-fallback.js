// Global image + background-image fallback & lazy enhancer
(function(){
  if(window.__imageFallbackInit) return; window.__imageFallbackInit = true;
  // Use a colorful gradient as fallback instead of external placeholder
  const imgPlaceholder = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="320" height="180"%3E%3Crect fill="%234E8A5D" width="320" height="180"/%3E%3Ctext fill="white" font-family="Arial" font-size="18" x="50%25" y="50%25" text-anchor="middle" dy=".3em"%3EEvent Image%3C/text%3E%3C/svg%3E';
  const bgPlaceholder = 'linear-gradient(135deg,#4E8A5D,#3a6b47)';

  // Preload an URL; resolve(true) if loads, false if fails
  function preload(url){
    return new Promise(res=>{
      if(!url) return res(false);
      const i = new Image();
      i.onload = ()=> res(true);
      i.onerror = ()=> res(false);
      i.src = url;
    });
  }

  function enhanceImg(img){
    if(!img.getAttribute('data-fallback-bound')){
      img.setAttribute('data-fallback-bound','1');
      img.addEventListener('error', function(){ if(!img.dataset.failed){ img.dataset.failed='1'; img.src = imgPlaceholder; } });
    }
    // Make images visible immediately
    img.style.opacity = '1';
    img.style.display = 'block';
    if(!img.loading) img.loading = 'lazy';
    // Avoid forcing width/height on avatar/profile small icons; only if not set and not data-skip-dimensions
    if(!img.hasAttribute('data-skip-dimensions') && (!img.width || !img.height)){
      img.width = img.width || 320;
      img.height = img.height || 180;
    }
  }

  // Background-image fallback: scan elements with inline style or computed style containing url(...)
  async function enhanceBackgrounds(){
    const all = document.querySelectorAll('[style*="background"], .hero-image, .login-bg, .bg-city, .event-thumb, .avatar-preview');
    const toCheck = [];
    
    // First pass: collect elements that need checking (read phase)
    for(const el of all){
      if(el.getAttribute('data-bg-checked') === '1') continue;
      if(el.hasAttribute('data-bg-protect')) continue;
      
      let style = el.getAttribute('style') || '';
      let match = style.match(/background[^;]*url\(([^)]+)\)/i);
      let url = '';
      if(match){ url = match[1].replace(/['"]/g,'').trim(); }
      
      if(!url){
        try {
          const cs = getComputedStyle(el);
          const bg = cs.backgroundImage;
          if(bg && bg.startsWith('url(')){
            url = bg.substring(4,bg.length-1).replace(/['"]/g,'').trim();
          }
        }catch(e){ /* ignore */ }
      }
      
      if(url && !url.startsWith('data:')){
        toCheck.push({ el, url, style });
      } else {
        el.setAttribute('data-bg-checked','1');
      }
    }
    
    // Second pass: preload and update (write phase batched)
    // Disconnect observer temporarily to prevent infinite loop
    if(window.__bgObserver) window.__bgObserver.disconnect();
    
    for(const item of toCheck){
      item.el.setAttribute('data-bg-checked','1');
      const ok = await preload(item.url);
      if(!ok){
        item.el.setAttribute('data-bg-failed','1');
        if(item.style.includes('url(')){
          item.el.setAttribute('style', item.style.replace(/url\(([^)]+)\)/i, bgPlaceholder));
        } else {
          item.el.style.backgroundImage = bgPlaceholder;
        }
      }
    }
    
    // Reconnect observer after DOM updates
    if(window.__bgObserver) window.__bgObserver.observe(document.documentElement,{ childList:true, subtree:true });
  }

  function scan(){
    document.querySelectorAll('img').forEach(enhanceImg);
    enhanceBackgrounds();
  }

  scan();
  
  // Throttle mutations to prevent excessive re-scanning
  let mutationPending = false;
  const obs = new MutationObserver(()=> {
    if(mutationPending) return;
    mutationPending = true;
    requestAnimationFrame(()=>{
      mutationPending = false;
      scan();
    });
  });
  window.__bgObserver = obs; // Store globally for disconnect/reconnect
  obs.observe(document.documentElement,{ childList:true, subtree:true });
})();
