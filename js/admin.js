// 게임 방법 팝업 + 호스트 모드 (기록 관리, 모든 라운드 체험, 게임 설정)
(() => {
  const $ = id => document.getElementById(id);
  const MAX_ROUND = window.PUZZLES.length;

  function open(id) { $(id).classList.remove('hidden'); }
  function close(id) { $(id).classList.add('hidden'); }
  // [data-close] 버튼과 바깥 배경을 누르면 닫기
  for (const id of ['howto', 'admin']) {
    const el = $(id);
    el.addEventListener('click', e => {
      if (e.target === el || e.target.closest('[data-close]')) close(id);
    });
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { close('howto'); close('admin'); }
  });

  $('btn-howto').onclick = () => open('howto');

  // ---------- 호스트 모드 ----------
  function renderHost() { $('host-badge').classList.toggle('hidden', !Host.isOn()); }
  function openPanel() {
    $('admin-login').classList.add('hidden');
    $('admin-panel').classList.remove('hidden');
    showTab('records');
    renderList();
    renderSettings();
    open('admin');
  }
  $('host-off').onclick = () => { Host.set(false); renderHost(); };
  $('host-play').onclick = () => { close('admin'); window.Game.enterAsHost(); };
  renderHost();

  $('btn-admin').onclick = () => {
    if (Host.isOn()) { openPanel(); return; }
    $('admin-login').classList.remove('hidden');
    $('admin-panel').classList.add('hidden');
    $('admin-pin').value = '';
    $('admin-error').textContent = '';
    open('admin');
    setTimeout(() => $('admin-pin').focus(), 50);
  };

  $('admin-login').addEventListener('submit', e => {
    e.preventDefault();
    if ($('admin-pin').value !== Settings.get().pin) {
      $('admin-error').textContent = '비밀번호가 달라요';
      return;
    }
    Host.set(true);
    renderHost();
    openPanel();
  });

  function showTab(name) {
    document.querySelectorAll('#admin .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
    document.querySelectorAll('#admin .tab-page').forEach(p => p.classList.toggle('hidden', p.dataset.page !== name));
  }
  document.querySelectorAll('#admin .tab').forEach(t => { t.onclick = () => showTab(t.dataset.tab); });

  // 위험한 버튼은 두 번 눌러야 실행 (첫 번째는 확인 문구로 바뀜)
  function confirmTap(btn, label, action) {
    if (btn.dataset.armed) { action(); return; }
    const orig = btn.textContent;
    btn.dataset.armed = '1';
    btn.textContent = label;
    btn.classList.add('armed');
    setTimeout(() => { delete btn.dataset.armed; btn.textContent = orig; btn.classList.remove('armed'); }, 2500);
  }

  function changed() { window.Game && window.Game.refreshTitle(); }

  // ----- 기록 관리 -----
  function renderList() {
    const list = Progress.all();
    const ul = $('admin-list');
    ul.innerHTML = '';
    if (!list.length) { ul.innerHTML = '<li class="empty">저장된 기록이 없어요</li>'; return; }
    for (const r of list) {
      const li = document.createElement('li');
      li.innerHTML = `<span class="who"></span>
        <div class="stepper"><button type="button" data-d="-1" aria-label="라운드 내리기">−</button><output></output><button type="button" data-d="1" aria-label="라운드 올리기">+</button></div>
        <button type="button" class="btn small danger del">삭제</button>`;
      li.querySelector('.who').textContent = r.name;
      li.querySelector('output').textContent = r.best;
      li.querySelectorAll('[data-d]').forEach(b => {
        b.onclick = () => {
          const v = Math.max(0, Math.min(MAX_ROUND, r.best + Number(b.dataset.d)));
          if (v === 0) return; // 0으로 내려 지우는 대신 삭제 버튼을 쓴다
          Progress.setBest(r.name, v);
          renderList(); changed();
        };
      });
      const del = li.querySelector('.del');
      del.onclick = () => confirmTap(del, '정말?', () => { Progress.remove(r.name); renderList(); changed(); });
      ul.appendChild(li);
    }
  }
  $('admin-clear').onclick = () => confirmTap($('admin-clear'), '한 번 더 누르면 모두 지워져요', () => {
    Progress.removeAll(); renderList(); changed();
  });

  // ----- 게임 설정 -----
  function renderSettings() {
    const s = Settings.get();
    $('set-hints').textContent = s.hints + '번';
    $('set-time').textContent = s.timePct + '%';
    $('set-ranking').checked = s.showRanking;
    $('pin-msg').textContent = '숫자 4자리 이상';
    $('new-pin').value = '';
  }
  document.querySelectorAll('#admin [data-step]').forEach(b => {
    b.onclick = () => {
      const s = Settings.get(), d = Number(b.dataset.d);
      if (b.dataset.step === 'hints') Settings.set({ hints: Math.max(0, Math.min(10, s.hints + d)) });
      else Settings.set({ timePct: Math.max(50, Math.min(200, s.timePct + d)) });
      renderSettings();
    };
  });
  $('set-ranking').onchange = e => { Settings.set({ showRanking: e.target.checked }); changed(); };
  $('pin-form').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('new-pin').value.trim();
    if (!/^\d{4,}$/.test(v)) { $('pin-msg').textContent = '숫자 4자리 이상으로 넣어주세요'; return; }
    Settings.set({ pin: v });
    $('new-pin').value = '';
    $('pin-msg').textContent = '비밀번호를 바꿨어요';
  });
  $('set-reset').onclick = () => confirmTap($('set-reset'), '한 번 더 누르면 기본값으로', () => {
    Settings.reset(); renderSettings(); changed();
  });
})();
