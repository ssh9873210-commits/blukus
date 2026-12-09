// 게임 방법 팝업 + 호스트 모드 (랭킹 삭제, 모든 라운드 체험)
// 호스트 모드 여는 법: 시작 화면 제목을 3초 안에 5번 누른 뒤 비밀번호 입력
(() => {
  const HOST_PIN = '1225'; // 호스트 비밀번호 (바꾸려면 여기를 수정)
  const $ = id => document.getElementById(id);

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

  // ---------- 숨은 입구: 제목 5번 연속 누르기 ----------
  let taps = [];
  $('logo').addEventListener('click', () => {
    const now = Date.now();
    taps = taps.filter(t => now - t < 3000);
    taps.push(now);
    if (taps.length >= 5) { taps = []; openHost(); }
  });

  // ---------- 호스트 모드 ----------
  function renderHost() { $('host-badge').classList.toggle('hidden', !Host.isOn()); }
  function showPanel() {
    $('admin-login').classList.add('hidden');
    $('admin-panel').classList.remove('hidden');
    renderList();
    open('admin');
  }
  function openHost() {
    if (Host.isOn()) { showPanel(); return; }
    $('admin-login').classList.remove('hidden');
    $('admin-panel').classList.add('hidden');
    $('admin-pin').value = '';
    $('admin-error').textContent = '';
    open('admin');
    setTimeout(() => $('admin-pin').focus(), 50);
  }
  function hostOff() { Host.set(false); renderHost(); close('admin'); }

  $('admin-login').addEventListener('submit', e => {
    e.preventDefault();
    if ($('admin-pin').value !== HOST_PIN) {
      $('admin-error').textContent = '비밀번호가 달라요';
      return;
    }
    Host.set(true);
    renderHost();
    showPanel();
  });
  $('host-off').onclick = hostOff;
  $('host-off-2').onclick = hostOff;
  $('host-play').onclick = () => { close('admin'); window.Game.enterAsHost(); };
  // 호스트 모드 중에는 작은 '호스트' 표시를 눌러도 패널이 열린다
  $('host-badge').addEventListener('click', e => { if (e.target === $('host-badge')) showPanel(); });
  renderHost();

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

  // ----- 랭킹 관리 -----
  function renderList() {
    const list = Progress.all();
    const ul = $('admin-list');
    ul.innerHTML = '';
    if (!list.length) { ul.innerHTML = '<li class="empty">랭킹 기록이 없어요</li>'; return; }
    for (const r of list) {
      const li = document.createElement('li');
      li.innerHTML = '<span class="who"></span><span class="lv"></span><button type="button" class="btn small danger del">삭제</button>';
      li.querySelector('.who').textContent = r.name;
      li.querySelector('.lv').textContent = r.best + '라운드';
      const del = li.querySelector('.del');
      del.onclick = () => confirmTap(del, '정말?', () => { Progress.remove(r.name); renderList(); changed(); });
      ul.appendChild(li);
    }
  }
  $('admin-clear').onclick = () => confirmTap($('admin-clear'), '한 번 더 누르면 모두 지워져요', () => {
    Progress.removeAll(); renderList(); changed();
  });
})();
