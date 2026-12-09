// 게임 방법 팝업 + 호스트 모드 (랭킹 삭제, 모든 라운드 체험)
// 호스트 모드 여는 법: 시작 화면 제목을 3초 안에 5번 누른 뒤 비밀번호 입력
(() => {
  // 온라인 랭킹을 쓰면 비밀번호는 서버(tools/supabase.sql 의 host_config)에서 확인한다.
  // 아래 값은 인터넷이 안 될 때 이 기기 기록만 관리하는 예비 비밀번호.
  const HOST_PIN = '1225';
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
  // 온라인이면 서버 비밀번호를 이번 접속에서 확인했어야 패널을 연다
  const online = () => Online.enabled && Online.hasHostPin();
  function openHost() {
    if (Host.isOn() && (!Online.enabled || online())) { showPanel(); return; }
    $('admin-login').classList.remove('hidden');
    $('admin-panel').classList.add('hidden');
    $('admin-pin').value = '';
    $('admin-error').textContent = '';
    open('admin');
    setTimeout(() => $('admin-pin').focus(), 50);
  }
  function hostOff() { Host.set(false); renderHost(); close('admin'); }

  $('admin-login').addEventListener('submit', async e => {
    e.preventDefault();
    const pin = $('admin-pin').value;
    let ok;
    if (Online.enabled) {
      $('admin-error').textContent = '확인 중…';
      try { ok = await Online.hostLogin(pin); }
      catch { ok = pin === HOST_PIN; } // 인터넷이 안 되면 이 기기 기록만 관리
    } else ok = pin === HOST_PIN;
    if (!ok) { $('admin-error').textContent = '비밀번호가 달라요'; return; }
    $('admin-error').textContent = '';
    Host.set(true);
    renderHost();
    showPanel();
  });
  $('host-off').onclick = hostOff;
  $('host-off-2').onclick = hostOff;
  $('host-play').onclick = () => { close('admin'); window.Game.enterAsHost(); };
  // 호스트 모드 중에는 작은 '호스트' 표시를 눌러도 패널이 열린다
  $('host-badge').addEventListener('click', e => { if (e.target === $('host-badge')) openHost(); });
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
  // 온라인이면 서버 랭킹을, 아니면 이 기기 기록을 관리한다
  async function renderList() {
    const ul = $('admin-list');
    let list;
    if (online()) {
      ul.innerHTML = '<li class="empty">불러오는 중…</li>';
      try { list = await Online.ranking(1000, true); }
      catch { ul.innerHTML = '<li class="empty">랭킹을 불러오지 못했어요</li>'; return; }
    } else list = Progress.all();
    ul.innerHTML = '';
    if (!list.length) { ul.innerHTML = '<li class="empty">랭킹 기록이 없어요</li>'; return; }
    for (const r of list) {
      const li = document.createElement('li');
      li.innerHTML = '<span class="who"></span><span class="lv"></span><button type="button" class="btn small danger del">삭제</button>';
      li.querySelector('.who').textContent = r.name;
      li.querySelector('.lv').textContent = r.best + '라운드';
      const del = li.querySelector('.del');
      del.onclick = () => confirmTap(del, '정말?', () => run(async () => {
        if (online()) await Online.hostDelete(r.name);
        Progress.remove(r.name);
      }));
      ul.appendChild(li);
    }
  }
  $('admin-clear').onclick = () => confirmTap($('admin-clear'), '한 번 더 누르면 모두 지워져요', () => run(async () => {
    if (online()) await Online.hostClear();
    Progress.removeAll();
  }));
  async function run(fn) {
    try { await fn(); } catch { alert('삭제하지 못했어요. 인터넷 연결을 확인해 주세요.'); }
    renderList(); changed();
  }
})();
