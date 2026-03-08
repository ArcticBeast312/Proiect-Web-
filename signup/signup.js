(function(){
  const form = document.getElementById('signup-form');
  const err = document.getElementById('err');
  const ok = document.getElementById('ok');
  const drop = document.getElementById('avatar-drop');
  const inputFile = document.getElementById('avatar-input');
  const previewBox = document.getElementById('avatar-preview');
  const cancelBtn = document.getElementById('btn-cancel');

  const apiBase = window.citybeatApiBase || 'http://localhost:3000';

  function showError(msg){ err.textContent = msg; err.style.display='block'; ok.style.display='none'; }
  function showSuccess(msg){ ok.textContent = msg; ok.style.display='block'; err.style.display='none'; }

  function toBase64(file){ return new Promise((res,rej)=>{ const r=new FileReader(); r.onload=()=>res(r.result); r.onerror=rej; r.readAsDataURL(file); }); }

  drop.addEventListener('click',()=> inputFile.click());
  drop.addEventListener('dragenter', e=>{ e.preventDefault(); drop.classList.add('drag'); });
  drop.addEventListener('dragover', e=>{ e.preventDefault(); });
  drop.addEventListener('dragleave', e=>{ drop.classList.remove('drag'); });
  drop.addEventListener('drop', async e=>{ e.preventDefault(); drop.classList.remove('drag'); const f = e.dataTransfer.files && e.dataTransfer.files[0]; if(f){ await handleFile(f); } });
  inputFile.addEventListener('change', async e=>{ const f=e.target.files && e.target.files[0]; if(f){ await handleFile(f); }});

  async function handleFile(f){ try{ const b64 = await toBase64(f); previewBox.style.display='block'; previewBox.innerHTML='<img src="'+b64+'"/>'; previewBox.dataset.avatar=b64; }catch(e){ console.error(e); }}

  cancelBtn.addEventListener('click',()=>{ window.location.href='/'; });

  form.addEventListener('submit', async e=>{
    e.preventDefault();
    const username = document.getElementById('su-username').value.trim();
    const name = document.getElementById('su-name').value.trim();
    const email = document.getElementById('su-email').value.trim();
    const pass = document.getElementById('su-pass').value;
    const pass2 = document.getElementById('su-pass2').value;
    const country = document.getElementById('su-country').value.trim();
    const city = document.getElementById('su-city').value.trim();
    const summary = ''; // removed field
    const avatarDataUrl = previewBox.dataset.avatar || '';

    if(!username || !email || !pass){ return showError('Completează username, email și parola'); }
    if(pass.length < 6){ return showError('Parola trebuie să aibă minim 6 caractere'); }
    if(pass !== pass2){ return showError('Parolele nu se potrivesc'); }

    const payload = { username, email, password: pass, name, country, city, avatarDataUrl };
    try{
      const res = await fetch(apiBase + '/api/auth/signup',{ method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(payload) });
      if(res.ok){ showSuccess('Cont creat. Redirecționare...'); setTimeout(()=>{ window.location.href='/logIn/index.html'; },1200); }
      else { const j = await res.json().catch(()=>({})); showError(j.error || 'Eroare la creare cont'); }
    }catch(err){ showError('Eroare rețea'); }
  });
})();
