// Load inline header globally
(function(){
  if(window.__globalHeaderLoaded) return;
  window.__globalHeaderLoaded = true;
  
  const container = document.getElementById('site-header');
  if(!container) return;
  
  fetch('/header/header-inline.html')
    .then(r => r.text())
    .then(html => {
      container.innerHTML = html;
      
      // Wire up notifications
      const notifBtn = document.querySelector('.btn-notif');
      if(notifBtn) {
        notifBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          // Create notification panel if doesn't exist
          let panel = document.querySelector('.notif-panel');
          if(!panel) {
            panel = document.createElement('div');
            panel.className = 'notif-panel';
            panel.style.cssText = 'position:absolute;right:20px;top:74px;width:360px;background:#fff;border-radius:12px;box-shadow:0 30px 60px rgba(0,0,0,0.2);display:none;z-index:2000;color:#111;';
            panel.innerHTML = '<div style="padding:12px 14px;border-bottom:1px solid #f2f2f2;font-weight:600;">Notifications</div><div class="np-list" style="padding:6px;max-height:400px;overflow-y:auto;"></div>';
            document.body.appendChild(panel);
          }
          panel.style.display = panel.style.display === 'block' ? 'none' : 'block';
        });
      }
      
      // Wire up profile menu
      const profileBtn = document.querySelector('.btn-profile-image');
      if(profileBtn) {
        profileBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          let menu = document.querySelector('.profile-menu');
          if(!menu) {
            menu = document.createElement('div');
            menu.className = 'profile-menu';
            menu.style.cssText = 'position:absolute;right:20px;top:74px;width:260px;background:#fff;border-radius:10px;box-shadow:0 24px 60px rgba(0,0,0,0.18);padding:12px;z-index:2000;display:none;color:#111;';
            const userName = localStorage.getItem('userName') || 'Milo James';
            const userEmail = localStorage.getItem('userEmail') || 'milo.james@example.com';
            const userAvatar = localStorage.getItem('userAvatar') || 'https://randomuser.me/api/portraits/men/75.jpg';
            menu.innerHTML = `
              <div style="display:flex;gap:12px;padding:8px;border-bottom:1px solid #f0f0f0;margin-bottom:8px;">
                <img src="${userAvatar}" style="width:48px;height:48px;border-radius:50%;object-fit:cover;">
                <div style="flex:1;">
                  <div style="font-weight:600;font-size:14px;">${userName}</div>
                  <div style="font-size:12px;color:#666;">${userEmail}</div>
                </div>
              </div>
              <ul style="list-style:none;padding:0;margin:0;">
                <li data-action="profile" style="padding:10px;cursor:pointer;border-radius:6px;font-size:14px;">👤 Profile</li>
                <li data-action="settings" style="padding:10px;cursor:pointer;border-radius:6px;font-size:14px;">⚙️ Settings</li>
                <li data-action="logout" style="padding:10px;cursor:pointer;border-radius:6px;font-size:14px;">📖 Logout</li>
              </ul>
            `;
            document.body.appendChild(menu);
            
            // Wire menu actions
            menu.querySelectorAll('li[data-action]').forEach(li => {
              li.addEventListener('mouseover', () => li.style.background = '#f6f6f8');
              li.addEventListener('mouseout', () => li.style.background = 'transparent');
              li.addEventListener('click', () => {
                const action = li.getAttribute('data-action');
                if(action === 'profile') location.href = '/profile/index.html';
                else if(action === 'settings') location.href = '/settings/index.html';
                else if(action === 'logout') {
                  if(confirm('Log out?')) {
                    localStorage.removeItem('isLoggedIn');
                    localStorage.removeItem('userName');
                    localStorage.removeItem('userEmail');
                    location.href = '/landingPage/landingPage.html';
                  }
                }
              });
            });
          }
          menu.style.display = menu.style.display === 'block' ? 'none' : 'block';
        });
      }
      
      // Close panels on outside click
      document.addEventListener('click', () => {
        const panel = document.querySelector('.notif-panel');
        const menu = document.querySelector('.profile-menu');
        if(panel) panel.style.display = 'none';
        if(menu) menu.style.display = 'none';
      });
    })
    .catch(e => console.error('Header load failed:', e));
})();
